// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { internal } from "../_generated/api"

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, TABLE_SLUG_TELEMETRY_PROJECTS } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"
import { create, find } from "~/vexcms/api"

describe("deleteTelemetryProject", () => {
  it("removes every row tied to a projectId: raw events, the project row, linked deployments and their day rows", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
        ctx,
        data: {
          event: ["dev"],
          schemaVersion: 2,
          machineId: "machine-1",
          projectId: "project-1",
          isCi: false,
          outcomeStatus: ["ok"],
          framework: ["next"],
          payload: {},
        },
      })
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        data: {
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
        },
      })
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
        ctx,
        data: {
          deploymentId: "deployment-1",
          projectId: "project-1",
          firstSeenAt: 1,
          lastSeenAt: 1,
        },
      })
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
        ctx,
        data: {
          deploymentId: "deployment-1",
          day: "2026-11-28",
          nodeEnv: "production",
          serverInitCount: 1,
          adminInitCount: 0,
          editorIds: [],
          editorCount: 0,
          hostKinds: ["custom"],
        },
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryProject, { projectId: "project-1" })

    const [events, projects, deployments, days] = await t.run((ctx) =>
      Promise.all([
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS, ctx }),
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_PROJECTS, ctx }),
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS, ctx }),
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, ctx }),
      ]),
    )

    expect(events).toHaveLength(0)
    expect(projects).toHaveLength(0)
    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
  })

  it("removes every telemetryProjects row for a projectId, even a duplicate one left behind by a data-integrity bug", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      for (let i = 0; i < 2; i++) {
        await create({
          access: { bypass: true },
          collection: TABLE_SLUG_TELEMETRY_PROJECTS,
          ctx,
          data: {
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
          },
        })
      }
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryProject, { projectId: "project-1" })

    const projects = await t.run((ctx) =>
      find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_PROJECTS, ctx }),
    )

    expect(projects).toHaveLength(0)
  })

  it("deleteTelemetryDeployment removes a deployment and its day rows but leaves unrelated projects untouched", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        data: {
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
        },
      })
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
        ctx,
        data: {
          deploymentId: "deployment-2",
          firstSeenAt: 1,
          lastSeenAt: 1,
        },
      })
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
        ctx,
        data: {
          deploymentId: "deployment-2",
          day: "2026-11-28",
          nodeEnv: "development",
          serverInitCount: 1,
          adminInitCount: 0,
          editorIds: [],
          editorCount: 0,
          hostKinds: ["localhost"],
        },
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryDeployment, {
      deploymentId: "deployment-2",
    })

    const [deployments, days, projects] = await t.run((ctx) =>
      Promise.all([
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS, ctx }),
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, ctx }),
        find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_PROJECTS, ctx }),
      ]),
    )

    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
    expect(projects).toHaveLength(1)
  })
})
