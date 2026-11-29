---
"@vexcms/cli": patch
---

`vex dev` commits a random project id to `package.json#vexcms.projectId` on first run (one
notice, never again) and sends it with every CLI event, alongside a `deploymentId` derived
from the dev/production Convex deployment. `vex deploy` now sends in CI. `vex telemetry
status [--json]` prints the new ids. `server.telemetry: false` in `defineServerConfig`
disables every CLI event sent after the config loads.
