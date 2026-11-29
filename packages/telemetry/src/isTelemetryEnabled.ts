import { TELEMETRY_ENV } from "./constants";
import { isCi } from "./isCi";
import type { TelemetryEnv, TelemetrySettings } from "./types";

/** Every reason `isTelemetryEnabled` can give for its enabled/disabled decision. */
export const TELEMETRY_STATUS_REASONS = [
  "doNotTrack",
  "envDisabled",
  "ci",
  "userDisabled",
  "userEnabled",
  "default",
] as const;

/** Derived from {@link TELEMETRY_STATUS_REASONS}. */
export type TelemetryStatusReason = (typeof TELEMETRY_STATUS_REASONS)[number];

/**
 * Whether an opt-out env var is set to a truthy value (anything but empty, `0` or `false`).
 * Shared by {@link isTelemetryEnabled} and the runtime sender's enablement check.
 * @param props.env - Environment to read from.
 * @param props.key - Variable name.
 * @returns `true` when the flag is set.
 */
export function isEnvFlagSet(props: { env: TelemetryEnv; key: string }): boolean {
  const value = props.env[props.key];
  return value !== undefined && value !== "" && value !== "0" && value.toLowerCase() !== "false";
}

/**
 * Resolve whether telemetry should fire, and which rule decided it.
 * @param props.env - Environment to read the override variables from.
 * @param props.settings - Stored per-machine telemetry settings.
 * @param props.allowCi - When `true`, a detected CI environment doesn't by
 *   itself disable telemetry (`vex deploy` reports from CI; `vex dev` never
 *   sets this).
 * @returns `enabled` and the deciding `reason`.
 */
export function isTelemetryEnabled(props: {
  env: TelemetryEnv;
  settings: TelemetrySettings;
  allowCi?: boolean;
}): { enabled: boolean; reason: TelemetryStatusReason } {
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.doNotTrack })) {
    return { enabled: false, reason: "doNotTrack" };
  }
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.disabled })) {
    return { enabled: false, reason: "envDisabled" };
  }
  if (isCi({ env: props.env }) && !props.allowCi) {
    return { enabled: false, reason: "ci" };
  }
  if (props.settings.enabled === false) {
    return { enabled: false, reason: "userDisabled" };
  }
  if (props.settings.enabled === true) {
    return { enabled: true, reason: "userEnabled" };
  }
  return { enabled: true, reason: "default" };
}
