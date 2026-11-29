import { TELEMETRY_DOCS_URL, TELEMETRY_ENV } from "./constants";
import { writeTelemetrySettings } from "./settings";
import type { TelemetryEnv, TelemetrySettings } from "./types";

function buildNoticeText(): string {
  return [
    "vex collects pseudonymous telemetry: config shape (field types and enabled",
    "features, never collection/field/block names), environment (OS, Node,",
    "package manager, @vexcms/* versions), one event per `vex dev`/`vex deploy`",
    "run, and once deployed, from the running admin: one event per server start",
    "and at most one per editor per day (a one-way hash, never the user).",
    "No names, emails, IP addresses, file contents, domains, or project names are ever sent.",
    `Docs: ${TELEMETRY_DOCS_URL}`,
    `Disable the CLI's events with "vex telemetry disable"; disable everything with ${TELEMETRY_ENV.doNotTrack}=1,`,
    `${TELEMETRY_ENV.disabled}=1, or server: { telemetry: false } in vex.config.server.ts.`,
  ].join("\n");
}

/**
 * Prints the first-run telemetry notice exactly once per machine and
 * persists the stamp that suppresses it afterward.
 *
 * @param props.env Environment used to resolve the settings file path.
 * @param props.settings The settings loaded for this run.
 * @returns The settings, stamped with `noticeShownAt` when the notice was
 *   just shown; unchanged otherwise.
 */
export function showTelemetryNotice(props: { env: TelemetryEnv; settings: TelemetrySettings }): TelemetrySettings {
  if (props.settings.noticeShownAt) {
    return props.settings;
  }

  process.stderr.write(`${buildNoticeText()}\n`);

  const stamped: TelemetrySettings = { ...props.settings, noticeShownAt: new Date().toISOString() };
  writeTelemetrySettings({ env: props.env, settings: stamped });
  return stamped;
}
