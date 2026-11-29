import { describe, expect, it } from "vitest"
import type { CliTelemetryEvent } from "@vexcms/telemetry"

import type { Doc, Id } from "../_generated/dataModel"
import { deriveTelemetryProject, safeDeriveTelemetryProject, type TelemetryProjectPatch } from "./deriveTelemetryProject"

function asExistingRow(patch: TelemetryProjectPatch): Doc<"telemetryProjects"> {
  const existingId = "scratch-project" as Id<"telemetryProjects">
  return { _id: existingId, _creationTime: 0, ...patch }
}

const baseEnvironment = {
  vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
  nodeVersion: "v20.11.0",
  os: "darwin",
  arch: "arm64",
  packageManager: "pnpm",
  framework: "next",
} satisfies CliTelemetryEvent["environment"]

const sampleConfig = {
  collectionCount: 1,
  globalCount: 0,
  mediaCollectionCount: 0,
  blockCount: 0,
  fieldCount: 2,
  truncated: false,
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
    auth: true,
    authAdapter: "betterAuth",
    hookCount: 0,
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
  },
  storageAdapterKinds: [],
} as unknown as CliTelemetryEvent["config"]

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

  it("increments counters relative to an existing row", () => {
    const existing = asExistingRow(deriveTelemetryProject({ event: baseEvent(), projectId: "project-1", existing: null }))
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

  it("reuses existing config columns when the event carries no config", () => {
    const existing = asExistingRow(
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

  it("reuses existing scaffold columns when the event carries no create", () => {
    const existing = asExistingRow(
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
