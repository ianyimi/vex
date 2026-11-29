---
"@vexcms/telemetry": patch
---

**Payload v2.** Every event now carries `schemaVersion: 2`; the receiver drops `v1` events
with a 204. CLI events (`CliTelemetryEvent`) add a committed `projectId`
(`package.json#vexcms.projectId`), a `deploymentId` derived from the Convex deployment name,
and `isCi`. Resource ids inside `config` are now hashed (`c_`/`g_`/`m_`/`k_`, salted with the
project secret) instead of positional, unless no secret is available.

**New `@vexcms/telemetry/runtime` export.** `recordRuntimeTelemetryEvents` sends `server-init`
(once per process) and `admin-init` (once per process per editor per UTC day) events from a
running VexCMS admin, framework-agnostic behind a `schedule` callback.
