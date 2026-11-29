import type { VexConfig } from "@vexcms/core";
import { anonymizeConfig } from "../anonymizeConfig";
import { TELEMETRY_SCHEMA_VERSION } from "../constants";
import { createDeploymentId, resolveConvexDeploymentName } from "../deploymentId";
import { hashTelemetryValue } from "../hashTelemetryValue";
import type { AnonymizedConfig, TelemetryEnv } from "../types";
import { isRuntimeTelemetryEnabled } from "./isRuntimeTelemetryEnabled";
import { resolveHostKind } from "./resolveHostKind";
import { sendRuntimeTelemetryEvent } from "./sendRuntimeTelemetryEvent";
import type { RuntimeTelemetryEvent } from "./types";

let hasSentServerInit = false;
/** UTC day (`YYYY-MM-DD`) the keys in {@link sentAdminInitEditors} belong to; cleared when it changes so the set never outgrows one day of editors. */
let sentAdminInitDay = "";
const sentAdminInitEditors = new Set<string>();

/**
 * Resets this module's process-level dedupe state. Test-only — never
 * re-exported from `src/runtime/index.ts`, since no caller outside a test
 * should ever re-arm a process's own telemetry.
 */
export function _resetRuntimeTelemetryStateForTests(): void {
  hasSentServerInit = false;
  sentAdminInitDay = "";
  sentAdminInitEditors.clear();
}

function resolveEditorId(props: { user: Record<string, unknown> | null; deploymentName: string }): string | undefined {
  if (!props.user) return undefined;
  const userId = props.user._id ?? props.user.id;
  if (typeof userId !== "string" || userId.length === 0) return undefined;
  return hashTelemetryValue({ salt: props.deploymentName, value: userId });
}

function resolveAnonymizedConfig(props: { config: VexConfig }): AnonymizedConfig | undefined {
  try {
    return anonymizeConfig({ config: props.config, ids: { kind: "positional" } });
  } catch {
    return undefined;
  }
}

/**
 * Records this process's `server-init` and, when a caller is known or
 * explicitly anonymous, `admin-init` runtime events — framework-agnostic, so
 * a future adapter besides `@vexcms/next` is one call. `server-init` fires
 * at most once per process; `admin-init` fires at most once per process per
 * (editor, UTC day). Every send is handed to `props.schedule`, never
 * awaited here, so this function itself never delays its caller's render.
 *
 * @param props.config The resolved server `VexConfig`.
 * @param props.convexUrl The project's Convex deployment URL, or `undefined`
 *   when unresolved — no event is recorded without it (no `deploymentId`).
 * @param props.host The request's `Host` header value, or `null`.
 * @param props.user The resolved caller, or `null` for an anonymous request.
 * @param props.vexVersions The calling adapter's own package versions, keyed by package name.
 * @param props.schedule Runs one send after the response is sent — typically Next's `after`.
 * @param props.env Environment to resolve enablement/debug/endpoint against; defaults to `process.env`.
 */
export function recordRuntimeTelemetryEvents(props: {
  config: VexConfig;
  convexUrl: string | undefined;
  host: string | null;
  user: Record<string, unknown> | null;
  vexVersions: Record<string, string>;
  schedule: (task: () => Promise<void>) => void;
  env?: TelemetryEnv;
}): void {
  const env = props.env ?? process.env;
  if (!isRuntimeTelemetryEnabled({ config: props.config, env })) return;
  if (!props.convexUrl) return;

  const deploymentName = resolveConvexDeploymentName({ convexUrl: props.convexUrl });
  if (!deploymentName) return;

  const deploymentId = createDeploymentId({ deploymentName });
  const hostKind = resolveHostKind({ host: props.host });
  const now = new Date();
  const editorId = resolveEditorId({ user: props.user, deploymentName });

  if (!hasSentServerInit) {
    hasSentServerInit = true;
    const anonymizedConfig = resolveAnonymizedConfig({ config: props.config });
    const event: RuntimeTelemetryEvent = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      event: "server-init",
      deploymentId,
      sentAt: now.toISOString(),
      nodeEnv: env.NODE_ENV ?? "unknown",
      nodeVersion: process.version,
      framework: "next",
      vexVersions: props.vexVersions,
      hostKind,
      ...(anonymizedConfig ? { config: anonymizedConfig } : {}),
    };
    props.schedule(() => sendRuntimeTelemetryEvent({ event, env }));
  }

  const day = now.toISOString().slice(0, 10);
  if (day !== sentAdminInitDay) {
    sentAdminInitDay = day;
    sentAdminInitEditors.clear();
  }
  const editorKey = editorId ?? "anonymous";
  if (!sentAdminInitEditors.has(editorKey)) {
    sentAdminInitEditors.add(editorKey);
    const event: RuntimeTelemetryEvent = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      event: "admin-init",
      deploymentId,
      sentAt: now.toISOString(),
      nodeEnv: env.NODE_ENV ?? "unknown",
      nodeVersion: process.version,
      framework: "next",
      vexVersions: props.vexVersions,
      hostKind,
      ...(editorId ? { editorId } : {}),
    };
    props.schedule(() => sendRuntimeTelemetryEvent({ event, env }));
  }
}
