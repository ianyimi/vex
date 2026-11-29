import type { VexConfig } from "@vexcms/core";
import { TELEMETRY_ENV } from "../constants";
import { isEnvFlagSet } from "../isTelemetryEnabled";
import type { TelemetryEnv } from "../types";

/**
 * Resolves whether a runtime telemetry event should fire. No per-machine
 * settings and no CI detection — the running process has neither a settings
 * file nor `CI` set the way a terminal does, and Vercel sets `VERCEL=1` at
 * runtime rather than `CI`.
 * @param props.config The resolved server config, carrying the opt-out.
 * @param props.env Environment to read `DO_NOT_TRACK`/`VEX_TELEMETRY_DISABLED` from.
 * @returns `true` when nothing disables runtime telemetry.
 */
export function isRuntimeTelemetryEnabled(props: { config: VexConfig; env: TelemetryEnv }): boolean {
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.doNotTrack })) return false;
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.disabled })) return false;
  return props.config.telemetry.enabled;
}
