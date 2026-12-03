// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "./vex"

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS, TELEMETRY_SCHEMA_VERSION } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"
import { find } from "~/vexcms/api"

function cliEventBody(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    event: "dev",
    machineId: "machine-1",
    projectId: "project-1",
    isCi: false,
    sentAt: new Date().toISOString(),
    environment: {
      vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
      nodeVersion: "v20.11.0",
      os: "darwin",
      arch: "arm64",
      packageManager: "pnpm",
      framework: "next",
    },
    outcome: { status: "ok" },
    ...overrides,
  }
}

describe("POST /telemetry/events", () => {
  it("drops a v1 payload with a 204 and inserts nothing", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify({ ...cliEventBody(), schemaVersion: 1 }),
      method: "POST",
    })

    expect(response.status).toBe(204)
    const events = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS, ctx }))
    expect(events).toHaveLength(0)
  })

  it("413s a body over the byte cap without inserting anything", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody({ create: { padding: "x".repeat(600_000) } })),
      method: "POST",
    })

    expect(response.status).toBe(413)
    const events = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS, ctx }))
    expect(events).toHaveLength(0)
  })

  it("accepts a valid v2 CLI event with a 204 and stores the raw row", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody()),
      method: "POST",
    })

    expect(response.status).toBe(204)
    const events = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_CLI_EVENTS, ctx }))
    expect(events).toHaveLength(1)
    expect(events[0]?.projectId).toBe("project-1")
  })

  it("429s once the unattested bucket is exhausted", async () => {
    const t = createConvexTest()

    for (let i = 0; i < 60; i++) {
      const response = await t.fetch("/telemetry/events", {
        body: JSON.stringify(cliEventBody({ projectId: `project-${i}` })),
        method: "POST",
      })
      expect(response.status).toBe(204)
    }

    const limited = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody({ projectId: "project-last" })),
      method: "POST",
    })

    expect(limited.status).toBe(429)
  })
})
