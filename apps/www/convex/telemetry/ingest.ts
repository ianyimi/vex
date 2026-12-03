import type { CliTelemetryEvent } from "@vexcms/telemetry"
import type { RuntimeTelemetryEvent } from "@vexcms/telemetry/runtime"

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, TABLE_SLUG_TELEMETRY_PROJECTS, TELEMETRY_DAY_EDITOR_CAP } from "~/db/constants"
import { create, find, update } from "~/vexcms/api"

import type { MutationCtx } from "../_generated/server"

import { vexInternalMutation } from "../vex"
import { safeDeriveTelemetryProject } from "./deriveTelemetryProject"
import { cliEventArgs, runtimeEventArgs } from "./validators"

/** Derives the UTC calendar day (`YYYY-MM-DD`) an event's `sentAt` falls on — the day half of `telemetryDeploymentDays`' natural key. */
function deriveTelemetryDay(props: { sentAt: string }): string {
  return new Date(props.sentAt).toISOString().slice(0, 10)
}

/** Upserts `telemetryDeployments`' first/last-seen row for one `deploymentId`, linking `projectId` when the caller has one. */
async function upsertTelemetryDeployment(props: {
  ctx: MutationCtx
  deploymentId: string
  projectId: string | undefined
  seenAt: number
}): Promise<void> {
  const existing = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
    ctx: props.ctx,
    unique: true,
    withIndex: { name: "by_deploymentId", range: (q) => q.eq("deploymentId", props.deploymentId) },
  })

  if (existing) {
    await update({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
      ctx: props.ctx,
      data: {
        lastSeenAt: props.seenAt,
        projectId: props.projectId ?? existing.projectId,
      },
      id: existing._id,
    })
    return
  }

  await create({
    access: { bypass: true },
    collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
    ctx: props.ctx,
    data: {
      deploymentId: props.deploymentId,
      firstSeenAt: props.seenAt,
      lastSeenAt: props.seenAt,
      projectId: props.projectId,
    },
  })
}

/**
 * Ingests one v2 CLI telemetry event: inserts the raw row into
 * `telemetryCliEvents` unconditionally, derives/upserts the `telemetryProjects`
 * row when `event.projectId` is present, and upserts the `telemetryDeployments`
 * link when `event.deploymentId` is present. Ported from apps/test's `ingest` —
 * `safeDeriveTelemetryProject` (never throws) keeps a malformed `config` from
 * rolling back the raw insert that already landed earlier in this same
 * (atomic) mutation.
 */
export const ingestCliEvent = vexInternalMutation({
  args: cliEventArgs,
  handler: async (ctx, args) => {
    const event = args as CliTelemetryEvent
    const { outcome } = event
    const now = Date.now()

    await create({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
      ctx,
      data: {
        event: [event.event],
        schemaVersion: event.schemaVersion,
        machineId: event.machineId,
        projectId: event.projectId,
        deploymentId: event.deploymentId,
        isCi: event.isCi,
        outcomeStatus: [outcome.status],
        failureStage: outcome.status === "failed" ? [outcome.stage] : undefined,
        errorCode: outcome.status === "failed" ? [outcome.errorCode] : undefined,
        framework: [event.environment.framework],
        vexCoreVersion: event.environment.vexVersions["@vexcms/core"],
        payload: event,
      },
    })

    if (event.deploymentId !== undefined) {
      await upsertTelemetryDeployment({
        ctx,
        deploymentId: event.deploymentId,
        projectId: event.projectId,
        seenAt: now,
      })
    }

    if (event.projectId === undefined) return
    const projectId = event.projectId

    const existing = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_PROJECTS,
      ctx,
      unique: true,
      withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", projectId) },
    })

    const patch = safeDeriveTelemetryProject({ event, projectId, existing: existing ?? null })
    if (!patch) return

    if (existing) {
      await update({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        data: patch,
        id: existing._id,
      })
    } else {
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        data: patch,
      })
    }
  },
})

/**
 * Ingests one v2 runtime telemetry event: upserts `telemetryDeployments`'
 * first/last-seen row for `event.deploymentId`, then upserts the
 * `telemetryDeploymentDays` row for (`deploymentId`, UTC day, `nodeEnv`) —
 * incrementing the matching counter, recording `hostKind`, and (for
 * `admin-init`) adding `event.editorId` to the capped, deduped `editorIds`
 * set. `server-init` additionally refreshes `vexVersions` and `latestConfig`.
 */
export const ingestRuntimeEvent = vexInternalMutation({
  args: runtimeEventArgs,
  handler: async (ctx, args) => {
    const event = args as RuntimeTelemetryEvent
    const now = Date.now()

    await upsertTelemetryDeployment({
      ctx,
      deploymentId: event.deploymentId,
      projectId: undefined,
      seenAt: now,
    })

    const day = deriveTelemetryDay({ sentAt: event.sentAt })

    const existing = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
      ctx,
      unique: true,
      withIndex: {
        name: "by_deploymentId_day_nodeEnv",
        range: (q) => q.eq("deploymentId", event.deploymentId).eq("day", day).eq("nodeEnv", event.nodeEnv),
      },
    })

    const existingHostKinds = existing?.hostKinds ?? []
    const hostKinds = existingHostKinds.includes(event.hostKind) ? existingHostKinds : [...existingHostKinds, event.hostKind]

    const existingEditorIds = Array.isArray(existing?.editorIds)
      ? existing.editorIds.filter((id): id is string => typeof id === "string")
      : []
    const editorIds =
      event.event === "admin-init" && event.editorId !== undefined && !existingEditorIds.includes(event.editorId)
        ? [...existingEditorIds, event.editorId].slice(0, TELEMETRY_DAY_EDITOR_CAP)
        : existingEditorIds

    const patch = {
      deploymentId: event.deploymentId,
      day,
      nodeEnv: event.nodeEnv,
      serverInitCount: (existing?.serverInitCount ?? 0) + (event.event === "server-init" ? 1 : 0),
      adminInitCount: (existing?.adminInitCount ?? 0) + (event.event === "admin-init" ? 1 : 0),
      editorIds,
      editorCount: editorIds.length,
      hostKinds,
      vexVersions: event.event === "server-init" ? event.vexVersions : (existing?.vexVersions as Record<string, string> | undefined),
      latestConfig: event.event === "server-init" ? event.config : existing?.latestConfig,
    }

    if (existing) {
      await update({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
        ctx,
        data: patch,
        id: existing._id,
      })
    } else {
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
        ctx,
        data: patch,
      })
    }
  },
})
