import { v } from "convex/values"

import type { MutationCtx } from "../_generated/server"

import { internalMutation } from "../_generated/server"

async function deleteTelemetryDeploymentDays(props: { ctx: MutationCtx; deploymentId: string }): Promise<void> {
  const days = await props.ctx.db
    .query("telemetryDeploymentDays")
    .withIndex("by_deploymentId", (q) => q.eq("deploymentId", props.deploymentId))
    .collect()
  for (const day of days) {
    await props.ctx.db.delete(day._id)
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
export const deleteTelemetryProject = internalMutation({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    const events = await ctx.db
      .query("telemetryCliEvents")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .collect()
    for (const event of events) {
      await ctx.db.delete(event._id)
    }

    const project = await ctx.db
      .query("telemetryProjects")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .unique()
    if (project) {
      await ctx.db.delete(project._id)
    }

    const deployments = await ctx.db
      .query("telemetryDeployments")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .collect()
    for (const deployment of deployments) {
      await deleteTelemetryDeploymentDays({ ctx, deploymentId: deployment.deploymentId })
      await ctx.db.delete(deployment._id)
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
export const deleteTelemetryDeployment = internalMutation({
  args: { deploymentId: v.string() },
  handler: async (ctx, args) => {
    const deployment = await ctx.db
      .query("telemetryDeployments")
      .withIndex("by_deploymentId", (q) => q.eq("deploymentId", args.deploymentId))
      .unique()
    if (!deployment) return

    await deleteTelemetryDeploymentDays({ ctx, deploymentId: args.deploymentId })
    await ctx.db.delete(deployment._id)
  },
})
