import { v } from "convex/values"
import type { PropertyValidators } from "convex/values"

import {
  TELEMETRY_ERROR_CODES,
  TELEMETRY_EVENTS,
  TELEMETRY_FAILURE_STAGES,
  TELEMETRY_RUNTIME_EVENTS,
  TELEMETRY_SCHEMA_VERSION,
} from "~/db/constants"

const TELEMETRY_FRAMEWORKS = ["next", "tanstack", "unknown"] as const
const TELEMETRY_PACKAGE_MANAGERS = ["pnpm", "npm", "yarn", "bun", "unknown"] as const
const TELEMETRY_CREATE_TEMPLATES = ["base", "marketing"] as const
const TELEMETRY_HOST_KINDS = ["localhost", "vercelPreview", "custom", "unknown"] as const

export const outcomeValidator = v.union(
  v.object({ status: v.literal("ok") }),
  v.object({
    status: v.literal("failed"),
    stage: v.union(...TELEMETRY_FAILURE_STAGES.map((stage) => v.literal(stage))),
    errorCode: v.union(...TELEMETRY_ERROR_CODES.map((code) => v.literal(code))),
  }),
)

export const environmentValidator = v.object({
  vexVersions: v.record(v.string(), v.string()),
  nodeVersion: v.string(),
  os: v.string(),
  arch: v.string(),
  packageManager: v.union(...TELEMETRY_PACKAGE_MANAGERS.map((packageManager) => v.literal(packageManager))),
  framework: v.union(...TELEMETRY_FRAMEWORKS.map((framework) => v.literal(framework))),
})

export const createValidator = v.object({
  framework: v.string(),
  template: v.union(...TELEMETRY_CREATE_TEMPLATES.map((template) => v.literal(template))),
  bare: v.boolean(),
  auth: v.object({
    emailPassword: v.boolean(),
    oauthProviderCount: v.number(),
    orgs: v.boolean(),
  }),
  monorepo: v.boolean(),
  initGit: v.boolean(),
  installDependencies: v.boolean(),
})

export const timingsValidator = v.object({
  configLoadMs: v.number(),
  schemaGenMs: v.number(),
  schemaChanged: v.boolean(),
})

export const hostKindValidator = v.union(...TELEMETRY_HOST_KINDS.map((kind) => v.literal(kind)))

/**
 * `ingestCliEvent`'s Convex args — every `CliTelemetryEvent` field.
 * `config`/`timings` stay deliberately unstructured (`v.optional(v.any())`):
 * they are the stable contract across `schemaVersion`s, so an old or skewed
 * CLI build's `config` shape is never pinned down at this layer. Every OTHER
 * key is strict — Convex's object validator rejects a body carrying a key
 * this shape does not name.
 */
export const cliEventArgs: PropertyValidators = {
  schemaVersion: v.literal(TELEMETRY_SCHEMA_VERSION),
  event: v.union(...TELEMETRY_EVENTS.map((name) => v.literal(name))),
  machineId: v.string(),
  projectId: v.optional(v.string()),
  deploymentId: v.optional(v.string()),
  isCi: v.boolean(),
  sentAt: v.string(),
  environment: environmentValidator,
  outcome: outcomeValidator,
  config: v.optional(v.any()),
  timings: v.optional(timingsValidator),
  create: v.optional(createValidator),
}

/**
 * `ingestRuntimeEvent`'s Convex args — every `RuntimeTelemetryEvent` field.
 * `config` stays `v.optional(v.any())` for the same reason as
 * {@link cliEventArgs} — a runtime snapshot is positional-only (no project
 * secret at runtime to hash slugs with), so its shape is validated by
 * `anonymizeConfig`'s own caller, not re-validated here.
 */
export const runtimeEventArgs: PropertyValidators = {
  schemaVersion: v.literal(TELEMETRY_SCHEMA_VERSION),
  event: v.union(...TELEMETRY_RUNTIME_EVENTS.map((name) => v.literal(name))),
  deploymentId: v.string(),
  sentAt: v.string(),
  nodeEnv: v.string(),
  nodeVersion: v.string(),
  framework: v.literal("next"),
  vexVersions: v.record(v.string(), v.string()),
  hostKind: hostKindValidator,
  editorId: v.optional(v.string()),
  config: v.optional(v.any()),
}
