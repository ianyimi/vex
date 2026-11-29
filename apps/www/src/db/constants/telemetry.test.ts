import { describe, expect, it } from "vitest"

import {
  TELEMETRY_ERROR_CODES as REAL_TELEMETRY_ERROR_CODES,
  TELEMETRY_EVENTS as REAL_TELEMETRY_EVENTS,
  TELEMETRY_FAILURE_STAGES as REAL_TELEMETRY_FAILURE_STAGES,
  TELEMETRY_MAX_BODY_BYTES as REAL_TELEMETRY_MAX_BODY_BYTES,
  TELEMETRY_RUNTIME_EVENTS as REAL_TELEMETRY_RUNTIME_EVENTS,
  TELEMETRY_SCHEMA_VERSION as REAL_TELEMETRY_SCHEMA_VERSION,
} from "@vexcms/telemetry"

import {
  TELEMETRY_ERROR_CODES,
  TELEMETRY_EVENTS,
  TELEMETRY_FAILURE_STAGES,
  TELEMETRY_MAX_BODY_BYTES,
  TELEMETRY_RUNTIME_EVENTS,
  TELEMETRY_SCHEMA_VERSION,
} from "./telemetry"

/**
 * Convex functions (`apps/www/convex/**`) can't import `@vexcms/telemetry`'s
 * root barrel at runtime — it pulls `node:fs`/`node:os` via
 * `projectSecret.ts`, which breaks Convex's default-runtime bundle — so
 * `./telemetry.ts` mirrors the values it needs as literals instead. This
 * test is the only place the mirror is checked against the real package
 * export, so the two can't silently drift.
 */
describe("mirrored telemetry constants", () => {
  it("TELEMETRY_SCHEMA_VERSION matches @vexcms/telemetry", () => {
    expect(TELEMETRY_SCHEMA_VERSION).toBe(REAL_TELEMETRY_SCHEMA_VERSION)
  })

  it("TELEMETRY_EVENTS matches @vexcms/telemetry", () => {
    expect(TELEMETRY_EVENTS).toEqual(REAL_TELEMETRY_EVENTS)
  })

  it("TELEMETRY_RUNTIME_EVENTS matches @vexcms/telemetry", () => {
    expect(TELEMETRY_RUNTIME_EVENTS).toEqual(REAL_TELEMETRY_RUNTIME_EVENTS)
  })

  it("TELEMETRY_FAILURE_STAGES matches @vexcms/telemetry", () => {
    expect(TELEMETRY_FAILURE_STAGES).toEqual(REAL_TELEMETRY_FAILURE_STAGES)
  })

  it("TELEMETRY_ERROR_CODES matches @vexcms/telemetry", () => {
    expect(TELEMETRY_ERROR_CODES).toEqual(REAL_TELEMETRY_ERROR_CODES)
  })

  it("TELEMETRY_MAX_BODY_BYTES matches @vexcms/telemetry", () => {
    expect(TELEMETRY_MAX_BODY_BYTES).toBe(REAL_TELEMETRY_MAX_BODY_BYTES)
  })
})
