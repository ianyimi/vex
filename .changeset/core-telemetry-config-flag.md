---
"@vexcms/core": patch
---

New `server.telemetry` option on `defineServerConfig`: `false` disables telemetry entirely
(runtime events and every CLI event sent after the config loads); `{ hideLogs: true }` keeps
telemetry on but hides the CLI's two-line per-run reminder. The resolved
`VexConfig.telemetry: { enabled, hideLogs }` is always present.
