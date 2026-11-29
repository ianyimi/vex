import { DEFAULT_TELEMETRY_ENDPOINT, TELEMETRY_ENV, TELEMETRY_TIMEOUT_MS } from "../constants";
import { isDebugEnabled } from "../sendTelemetryEvent";
import type { TelemetryEnv } from "../types";
import type { RuntimeTelemetryEvent } from "./types";

/**
 * Sends one runtime telemetry event over HTTP, never throwing and never
 * delaying its caller beyond {@link TELEMETRY_TIMEOUT_MS}. In debug mode the
 * event is printed to stderr instead of being sent. Reads no settings file
 * and touches no filesystem — the running site may have neither.
 * @param props.event The event to send.
 * @param props.env Environment used to resolve `VEX_TELEMETRY_ENDPOINT` and
 *   `VEX_TELEMETRY_DEBUG`.
 */
export async function sendRuntimeTelemetryEvent(props: { event: RuntimeTelemetryEvent; env: TelemetryEnv }): Promise<void> {
  if (isDebugEnabled(props.env)) {
    process.stderr.write(`[vex telemetry] ${JSON.stringify(props.event, null, 2)}\n`);
    return;
  }

  const endpoint = props.env[TELEMETRY_ENV.endpoint] ?? DEFAULT_TELEMETRY_ENDPOINT;
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(props.event),
      signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
    });
  } catch {
    return;
  }
}
