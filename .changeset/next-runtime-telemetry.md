---
"@vexcms/next": patch
---

`NextAdminPage` now sends pseudonymous `server-init` and `admin-init` runtime telemetry events
(deployment id, Node/framework versions, host kind, and, for `admin-init`, a hashed editor
id), scheduled with `after()` so the send survives the response finishing. Disable with
`DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1`, or `telemetry: false` in `defineServerConfig`.
See https://docs.vexcms.dev/guides/telemetry/.

Requires `next` 15.1.0 or later (the peer range moved from `>=15.0.0`): `after()` became stable in 15.1.
