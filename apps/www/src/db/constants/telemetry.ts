/**
 * Mirrors runtime constants from `@vexcms/telemetry` for use inside Convex
 * functions (`apps/www/convex/**`). Convex's default bundler can't import
 * `@vexcms/telemetry`'s root barrel at runtime — it pulls in `node:fs`/
 * `node:os` via `projectSecret.ts`, which breaks the bundle — so every value
 * below is a literal copy, not a re-export. `telemetry.test.ts` asserts each
 * one against the real package export so the two can't silently drift.
 */

export const TABLE_SLUG_TELEMETRY_CLI_EVENTS = "telemetryCliEvents" as const
export const TABLE_SLUG_TELEMETRY_PROJECTS = "telemetryProjects" as const
export const TABLE_SLUG_TELEMETRY_DEPLOYMENTS = "telemetryDeployments" as const
export const TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS = "telemetryDeploymentDays" as const

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_SCHEMA_VERSION`. */
export const TELEMETRY_SCHEMA_VERSION = 2

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_EVENTS`. */
export const TELEMETRY_EVENTS = ["dev", "deploy", "create"] as const

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_RUNTIME_EVENTS`. */
export const TELEMETRY_RUNTIME_EVENTS = ["server-init", "admin-init"] as const

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_FAILURE_STAGES`. */
export const TELEMETRY_FAILURE_STAGES = ["resolveConfig", "loadConfig", "generateSchema", "scaffold"] as const

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_ERROR_CODES`. */
export const TELEMETRY_ERROR_CODES = [
  "configError",
  "accessConfigError",
  "authConfigError",
  "componentConfigError",
  "storageConfigError",
  "unknown",
] as const

/** Mirrors `@vexcms/telemetry`'s `TELEMETRY_MAX_BODY_BYTES`. */
export const TELEMETRY_MAX_BODY_BYTES = 524_288

/**
 * `telemetryDeploymentDays.editorIds` cap: `ingestRuntimeEvent` stops adding
 * new distinct editor hashes to a day row once it holds this many, so one
 * busy deployment can never grow a day row past Convex's document size
 * limit. `editorCount` mirrors `editorIds.length`, so it is bounded by the
 * same cap.
 */
export const TELEMETRY_DAY_EDITOR_CAP = 500

/** `telemetryRateLimiter` limit names (`convex/telemetry/rateLimits.ts`). */
export const TELEMETRY_RATE_LIMIT_NAMES = {
  perIp: "telemetryPerIp",
  unattested: "telemetryUnattested",
  perResource: "telemetryPerResource",
  global: "telemetryGlobal",
} as const
