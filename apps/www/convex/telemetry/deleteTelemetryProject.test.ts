// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { internal } from "../_generated/api"

import { createConvexTest } from "~/testing/createConvexTest"

describe("deleteTelemetryProject", () => {
  it("removes every row tied to a projectId: raw events, the project row, linked deployments and their day rows", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await ctx.db.insert("telemetryCliEvents", {
        event: ["dev"],
        schemaVersion: 2,
        machineId: "machine-1",
        projectId: "project-1",
        isCi: false,
        outcomeStatus: ["ok"],
        framework: ["next"],
        payload: {},
      })
      await ctx.db.insert("telemetryProjects", {
        projectId: "project-1",
        firstSeenAt: 1,
        lastSeenAt: 1,
        devEventCount: 1,
        deployEventCount: 0,
        createEventCount: 0,
        failedEventCount: 0,
        lastEvent: ["dev"],
        lastOutcomeStatus: ["ok"],
        framework: ["next"],
        packageManager: ["pnpm"],
        os: "darwin",
        nodeMajor: 20,
      })
      await ctx.db.insert("telemetryDeployments", {
        deploymentId: "deployment-1",
        projectId: "project-1",
        firstSeenAt: 1,
        lastSeenAt: 1,
      })
      await ctx.db.insert("telemetryDeploymentDays", {
        deploymentId: "deployment-1",
        day: "2026-11-28",
        nodeEnv: "production",
        serverInitCount: 1,
        adminInitCount: 0,
        editorIds: [],
        editorCount: 0,
        hostKinds: ["custom"],
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryProject, { projectId: "project-1" })

    const [events, projects, deployments, days] = await t.run((ctx) =>
      Promise.all([
        ctx.db.query("telemetryCliEvents").collect(),
        ctx.db.query("telemetryProjects").collect(),
        ctx.db.query("telemetryDeployments").collect(),
        ctx.db.query("telemetryDeploymentDays").collect(),
      ]),
    )

    expect(events).toHaveLength(0)
    expect(projects).toHaveLength(0)
    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
  })

  it("deleteTelemetryDeployment removes a deployment and its day rows but leaves unrelated projects untouched", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await ctx.db.insert("telemetryProjects", {
        projectId: "project-2",
        firstSeenAt: 1,
        lastSeenAt: 1,
        devEventCount: 1,
        deployEventCount: 0,
        createEventCount: 0,
        failedEventCount: 0,
        lastEvent: ["dev"],
        lastOutcomeStatus: ["ok"],
        framework: ["next"],
        packageManager: ["pnpm"],
        os: "darwin",
        nodeMajor: 20,
      })
      await ctx.db.insert("telemetryDeployments", {
        deploymentId: "deployment-2",
        firstSeenAt: 1,
        lastSeenAt: 1,
      })
      await ctx.db.insert("telemetryDeploymentDays", {
        deploymentId: "deployment-2",
        day: "2026-11-28",
        nodeEnv: "development",
        serverInitCount: 1,
        adminInitCount: 0,
        editorIds: [],
        editorCount: 0,
        hostKinds: ["localhost"],
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryDeployment, {
      deploymentId: "deployment-2",
    })

    const [deployments, days, projects] = await t.run((ctx) =>
      Promise.all([
        ctx.db.query("telemetryDeployments").collect(),
        ctx.db.query("telemetryDeploymentDays").collect(),
        ctx.db.query("telemetryProjects").collect(),
      ]),
    )

    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
    expect(projects).toHaveLength(1)
  })
})
