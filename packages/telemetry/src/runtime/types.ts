import type { TELEMETRY_RUNTIME_EVENTS, TELEMETRY_SCHEMA_VERSION } from "../constants";
import type { AnonymizedConfig } from "../types";

/** Derived from {@link TELEMETRY_RUNTIME_EVENTS}. */
export type RuntimeTelemetryEventName = (typeof TELEMETRY_RUNTIME_EVENTS)[number];

/**
 * Coarse bucket for the host a runtime event was recorded on — never the
 * domain itself, since domains are guessable and would make the receiver a
 * reverse-lookup of a project's real hostnames.
 */
export type TelemetryHostKind = "localhost" | "vercelPreview" | "custom" | "unknown";

/** The full payload one `server-init`/`admin-init` runtime event sends. */
export interface RuntimeTelemetryEvent {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  event: RuntimeTelemetryEventName;
  deploymentId: string;
  sentAt: string;
  nodeEnv: string;
  nodeVersion: string;
  framework: "next";
  vexVersions: Record<string, string>;
  hostKind: TelemetryHostKind;
  /** Present only on `admin-init`, and only for a signed-in caller. */
  editorId?: string;
  /** Present only on `server-init` — a positional snapshot, never hashed (no secret at runtime). */
  config?: AnonymizedConfig;
}
