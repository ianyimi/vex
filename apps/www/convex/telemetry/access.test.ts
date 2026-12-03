// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { api } from "../_generated/api"

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENTS, TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS, TABLE_SLUG_TELEMETRY_PROJECTS, USER_ROLES } from "~/db/constants"
import { createConvexTest, insertTestUser } from "~/testing/createConvexTest"
import { create } from "~/vexcms/api"

const TELEMETRY_COLLECTIONS = [
  "telemetryCliEvents",
  "telemetryProjects",
  "telemetryDeployments",
  "telemetryDeploymentDays",
] as const

async function insertTelemetryDoc(t: ReturnType<typeof createConvexTest>, collection: (typeof TELEMETRY_COLLECTIONS)[number]) {
  return t.run(async (ctx): Promise<string> => {
    switch (collection) {
      case "telemetryCliEvents":
        return create({
          access: { bypass: true },
          collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
          ctx,
          data: {
            event: ["dev"],
            schemaVersion: 2,
            machineId: "machine-1",
            isCi: false,
            outcomeStatus: ["ok"],
            framework: ["next"],
            payload: {},
          },
        })
      case "telemetryProjects":
        return create({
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
      case "telemetryDeployments":
        return create({
          access: { bypass: true },
          collection: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
          ctx,
          data: {
            deploymentId: "deployment-1",
            firstSeenAt: 1,
            lastSeenAt: 1,
          },
        })
      case "telemetryDeploymentDays":
        return create({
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
    }
  })
}

describe("telemetry resources access", () => {
  it.each(TELEMETRY_COLLECTIONS)("a user-role caller reads none of %s", async (collection) => {
    const t = createConvexTest()
    await insertTelemetryDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.user], email: "user@test.local" })

    const docs = await t.withIdentity(identity).query(api.vex.find, { collection })

    expect(docs).toHaveLength(0)
  })

  it.each(TELEMETRY_COLLECTIONS)("an admin-role caller reads %s but cannot create into it", async (collection) => {
    const t = createConvexTest()
    await insertTelemetryDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.admin], email: "admin@test.local" })

    const docs = await t.withIdentity(identity).query(api.vex.find, { collection })
    expect(docs).toHaveLength(1)

    await expect(t.withIdentity(identity).mutation(api.vex.create, { collection, data: {} })).rejects.toThrow()
  })
})
