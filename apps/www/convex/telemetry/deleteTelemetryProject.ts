import { v } from "convex/values"

import { find, remove } from "~/vexcms/api"

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, TABLE_SLUG_TELEMETRY_PROJECTS } from "~/db/constants"

import type { MutationCtx } from "../_generated/server"

import { vexInternalMutation } from "../vex"

async function deleteTelemetryDeploymentDays(props: { ctx: MutationCtx; deploymentId: string }): Promise<void> {
  const days = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
    ctx: props.ctx,
    withIndex: { name: "by_deploymentId", range: (q) => q.eq("deploymentId", props.deploymentId) },
  })
  if (days.length > 0) {
    await remove({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
      ctx: props.ctx,
      ids: days.map((day) => day._id),
    })
  }
}

/**
 * Deletes every row this app stores for one `projectId`: its raw
 * `telemetryCliEvents` rows, its `telemetryProjects` row, every
 * `telemetryDeployments` row linked to it, and those deployments'
 * `telemetryDeploymentDays` rows. Runtime-only rows (a deployment that never
 * linked to this project) are untouched — {@link deleteTelemetryDeployment}
 * covers those.
 */
export const deleteTelemetryProject = vexInternalMutation({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    const events = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
      ctx,
      withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", args.projectId) },
    })
    if (events.length > 0) {
      await remove({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
        ctx,
        ids: events.map((event) => event._id),
      })
    }

    const projects = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_PROJECTS,
      ctx,
      withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", args.projectId) },
    })
    if (projects.length > 0) {
      await remove({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        ids: projects.map((project) => project._id),
      })
    }

    const deployments = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
      ctx,
      withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", args.projectId) },
    })
    for (const deployment of deployments) {
      await deleteTelemetryDeploymentDays({ ctx, deploymentId: deployment.deploymentId })
      await remove({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS, ctx, ids: [deployment._id] })
    }
  },
})

/**
 * Deletes a `telemetryDeployments` row and its `telemetryDeploymentDays`
 * rows for a `deploymentId` that carries no `projectId` link (e.g. a
 * deployment nobody ever ran a CLI `dev`/`deploy` event against from this
 * machine). Leaves `telemetryCliEvents`/`telemetryProjects` untouched —
 * {@link deleteTelemetryProject} covers those.
 */
export const deleteTelemetryDeployment = vexInternalMutation({
  args: { deploymentId: v.string() },
  handler: async (ctx, args) => {
    const deployments = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
      ctx,
      withIndex: { name: "by_deploymentId", range: (q) => q.eq("deploymentId", args.deploymentId) },
    })
    if (deployments.length === 0) return

    await deleteTelemetryDeploymentDays({ ctx, deploymentId: args.deploymentId })
    await remove({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
      ctx,
      ids: deployments.map((deployment) => deployment._id),
    })
  },
})
