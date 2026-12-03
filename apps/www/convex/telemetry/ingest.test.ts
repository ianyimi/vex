// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { internal } from "../_generated/api"

import { TABLE_SLUG_TELEMETRY_DEPLOYMENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, TABLE_SLUG_TELEMETRY_PROJECTS, TABLE_SLUG_TELEMETRY_CLI_EVENTS, TELEMETRY_DAY_EDITOR_CAP } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"
import { find } from "~/vexcms/api"

const baseEnvironment = {
  vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
  nodeVersion: "v20.11.0",
  os: "darwin",
  arch: "arm64",
  packageManager: "pnpm",
  framework: "next",
} as const

describe("ingestCliEvent", () => {
  it("creates a telemetryProjects row and a telemetryDeployments link for a v2 event carrying both ids", async () => {
    const t = createConvexTest()

    await t.mutation(internal.telemetry.ingest.ingestCliEvent, {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      deploymentId: "deployment-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
    })

    const [project] = await t.run((ctx) =>
      find({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_PROJECTS,
        ctx,
        limit: 1,
        withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", "project-1") },
      }),
    )
    const [deployment] = await t.run((ctx) =>
      find({
        access: { bypass: true },
        collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
        ctx,
        limit: 1,
        withIndex: { name: "by_deploymentId", range: (q) => q.eq("deploymentId", "deployment-1") },
      }),
    )

    expect(project?.devEventCount).toBe(1)
    expect(deployment?.projectId).toBe("project-1")
  })

  it("inserts the raw row but skips the project upsert when projectId is absent", async () => {
    const t = createConvexTest()

    await t.mutation(internal.telemetry.ingest.ingestCliEvent, {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
    })

    const events = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS, ctx }))
    const projects = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_PROJECTS, ctx }))

    expect(events).toHaveLength(1)
    expect(projects).toHaveLength(0)
  })
})

describe("ingestRuntimeEvent", () => {
  it("increments one telemetryDeploymentDays row across a server-init and two admin-inits", async () => {
    const t = createConvexTest()
    const sentAt = "2026-11-28T12:00:00.000Z"

    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "server-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: { "@vexcms/next": "0.1.0-alpha.41" },
      hostKind: "custom",
    })
    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "admin-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: {},
      hostKind: "custom",
      editorId: "editor-1",
    })
    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "admin-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: {},
      hostKind: "custom",
      editorId: "editor-2",
    })

    const days = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, ctx }))

    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({
      day: "2026-11-28",
      nodeEnv: "production",
      serverInitCount: 1,
      adminInitCount: 2,
      editorCount: 2,
    })
  })

  it("caps editorIds at TELEMETRY_DAY_EDITOR_CAP distinct editors", async () => {
    const t = createConvexTest()
    const sentAt = "2026-11-28T12:00:00.000Z"

    for (let i = 0; i < TELEMETRY_DAY_EDITOR_CAP + 1; i++) {
      await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
        schemaVersion: 2,
        event: "admin-init",
        deploymentId: "deployment-1",
        sentAt,
        nodeEnv: "production",
        nodeVersion: "v20.11.0",
        framework: "next",
        vexVersions: {},
        hostKind: "custom",
        editorId: `editor-${i}`,
      })
    }

    const days = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, ctx }))

    expect(days).toHaveLength(1)
    expect(days[0]?.editorCount).toBe(TELEMETRY_DAY_EDITOR_CAP)
    expect(days[0]?.adminInitCount).toBe(TELEMETRY_DAY_EDITOR_CAP + 1)
  })
})
