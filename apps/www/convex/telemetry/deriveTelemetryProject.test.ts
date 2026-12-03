import type { CliTelemetryEvent } from "@vexcms/telemetry"

// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import { TABLE_SLUG_TELEMETRY_PROJECTS } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"
import { create, find } from "~/vexcms/api"

import type { Doc } from "../_generated/dataModel"

import { deriveTelemetryProject, safeDeriveTelemetryProject, type TelemetryProjectPatch } from "./deriveTelemetryProject"

/** Inserts `patch` into a fresh `telemetryProjects` row and reads it back through the
 * bound vex server API — a real `Doc<"telemetryProjects">` with a real
 * `Id<"telemetryProjects">`, not a hand-built fake needing a cast to supply one. */
async function asExistingRow(patch: TelemetryProjectPatch): Promise<Doc<"telemetryProjects">> {
  const t = createConvexTest()
  await t.run((ctx) =>
    create({ access: { bypass: true }, collection: TABLE_SLUG_TELEMETRY_PROJECTS, ctx, data: patch }),
  )
  const row = await t.run((ctx) =>
    find({
      access: { bypass: true },
      collection: TABLE_SLUG_TELEMETRY_PROJECTS,
      ctx,
      unique: true,
      withIndex: { name: "by_projectId", range: (q) => q.eq("projectId", patch.projectId) },
    }),
  )
  if (!row) {throw new Error("expected the just-inserted telemetryProjects row")}
  return row
}

const baseEnvironment = {
  vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
  nodeVersion: "v20.11.0",
  os: "darwin",
  arch: "arm64",
  packageManager: "pnpm",
  framework: "next",
} satisfies CliTelemetryEvent["environment"]

const sampleConfig: CliTelemetryEvent["config"] = {
  collectionCount: 1,
  globalCount: 0,
  mediaCollectionCount: 0,
  blockCount: 0,
  fieldCount: 2,
  resources: [],
  blocks: [],
  fields: [
    { type: "text", path: "c1.f1" },
    { type: "number", path: "c1.f2" },
  ],
  features: {
    drafts: false,
    livePreview: false,
    conditions: false,
    slots: false,
    inputMasks: false,
    localization: false,
    auth: true,
    authAdapter: "betterAuth",
    access: {
      enabled: false,
      roleCount: 0,
      ruleCount: 0,
      fieldPermissionRuleCount: 0,
      queryConstraintRuleCount: 0,
      callbackRuleCount: 0,
      customActionCount: 0,
      customResourceCount: 0,
      organizations: false,
    },
    hookCount: 0,
  },
  storageAdapterKinds: [],
  idKind: "hashed",
}

function baseEvent(overrides: Partial<CliTelemetryEvent> = {}): CliTelemetryEvent {
  return {
    schemaVersion: 2,
    event: "dev",
    machineId: "machine-1",
    projectId: "project-1",
    isCi: false,
    sentAt: new Date().toISOString(),
    environment: baseEnvironment,
    outcome: { status: "ok" },
    ...overrides,
  } as CliTelemetryEvent
}

describe("deriveTelemetryProject", () => {
  it("creates a fresh patch for a project's first event", () => {
    const patch = deriveTelemetryProject({ event: baseEvent(), projectId: "project-1", existing: null })

    expect(patch.devEventCount).toBe(1)
    expect(patch.deployEventCount).toBe(0)
    expect(patch.lastEvent).toEqual(["dev"])
    expect(patch.lastOutcomeStatus).toEqual(["ok"])
  })

  it("increments counters relative to an existing row", async () => {
    const existing = await asExistingRow(deriveTelemetryProject({ event: baseEvent(), projectId: "project-1", existing: null }))
    const patch = deriveTelemetryProject({
      event: baseEvent({ event: "deploy" }),
      projectId: "project-1",
      existing,
    })

    expect(patch.devEventCount).toBe(1)
    expect(patch.deployEventCount).toBe(1)
  })

  it("records failure columns only when outcome.status is failed", () => {
    const patch = deriveTelemetryProject({
      event: baseEvent({ outcome: { status: "failed", stage: "loadConfig", errorCode: "configError" } }),
      projectId: "project-1",
      existing: null,
    })

    expect(patch.failedEventCount).toBe(1)
    expect(patch.lastFailureStage).toEqual(["loadConfig"])
    expect(patch.lastErrorCode).toEqual(["configError"])
  })

  it("reuses existing config columns when the event carries no config", async () => {
    const existing = await asExistingRow(
      deriveTelemetryProject({
        event: baseEvent({ config: sampleConfig }),
        projectId: "project-1",
        existing: null,
      }),
    )
    const patch = deriveTelemetryProject({ event: baseEvent(), projectId: "project-1", existing })

    expect(patch.collectionCount).toBe(1)
    expect(patch.fieldCount).toBe(2)
  })

  it("reuses existing scaffold columns when the event carries no create", async () => {
    const existing = await asExistingRow(
      deriveTelemetryProject({
        event: baseEvent({
          create: {
            framework: "next",
            template: "base",
            bare: false,
            auth: { emailPassword: true, oauthProviderCount: 1, orgs: false },
            monorepo: false,
            initGit: true,
            installDependencies: true,
          },
        }),
        projectId: "project-1",
        existing: null,
      }),
    )
    const patch = deriveTelemetryProject({ event: baseEvent(), projectId: "project-1", existing })

    expect(patch.scaffoldTemplate).toEqual(["base"])
  })
})

describe("safeDeriveTelemetryProject", () => {
  it("returns undefined instead of throwing on malformed config", () => {
    const patch = safeDeriveTelemetryProject({
      event: baseEvent({ config: { fields: null } as unknown as CliTelemetryEvent["config"] }),
      projectId: "project-1",
      existing: null,
    })

    expect(patch).toBeUndefined()
  })
})
