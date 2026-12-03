---
"create-vexcms": patch
---

Writes a random project id to the scaffolded `package.json#vexcms.projectId` before sending
the `create` telemetry event, so later `vex dev`/`vex deploy` runs and the deployed site's
admin panel report under the same project. No template ships a committed id.
