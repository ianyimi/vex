import type { CliTelemetryEvent } from "@vexcms/telemetry"
import type { RuntimeTelemetryEvent } from "@vexcms/telemetry/runtime"

import { TELEMETRY_DAY_EDITOR_CAP } from "~/db/constants"

import type { MutationCtx } from "../_generated/server"

import { internalMutation } from "../_generated/server"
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
  const existing = await props.ctx.db
    .query("telemetryDeployments")
    .withIndex("by_deploymentId", (q) => q.eq("deploymentId", props.deploymentId))
    .unique()

  if (existing) {
    await props.ctx.db.patch(existing._id, {
      lastSeenAt: props.seenAt,
      projectId: props.projectId ?? existing.projectId,
    })
    return
  }

  await props.ctx.db.insert("telemetryDeployments", {
    deploymentId: props.deploymentId,
    firstSeenAt: props.seenAt,
    lastSeenAt: props.seenAt,
    projectId: props.projectId,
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
export const ingestCliEvent = internalMutation({
  args: cliEventArgs,
  handler: async (ctx, args) => {
    const event = args as CliTelemetryEvent
    const { outcome } = event
    const now = Date.now()

    await ctx.db.insert("telemetryCliEvents", {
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

    const existing = await ctx.db
      .query("telemetryProjects")
      .withIndex("by_projectId", (q) => q.eq("projectId", projectId))
      .unique()

    const patch = safeDeriveTelemetryProject({ event, projectId, existing })
    if (!patch) return

    if (existing) {
      await ctx.db.patch(existing._id, patch)
    } else {
      await ctx.db.insert("telemetryProjects", patch)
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
export const ingestRuntimeEvent = internalMutation({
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

    const existing = await ctx.db
      .query("telemetryDeploymentDays")
      .withIndex("by_deploymentId_day_nodeEnv", (q) =>
        q.eq("deploymentId", event.deploymentId).eq("day", day).eq("nodeEnv", event.nodeEnv),
      )
      .unique()

    const existingHostKinds = existing?.hostKinds ?? []
    const hostKinds = existingHostKinds.includes(event.hostKind) ? existingHostKinds : [...existingHostKinds, event.hostKind]

    const existingEditorIds = (existing?.editorIds as string[] | undefined) ?? []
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
      latestConfig: (event.event === "server-init" ? event.config : existing?.latestConfig) as unknown,
    }

    if (existing) {
      await ctx.db.patch(existing._id, patch)
    } else {
      await ctx.db.insert("telemetryDeploymentDays", patch)
    }
  },
})
