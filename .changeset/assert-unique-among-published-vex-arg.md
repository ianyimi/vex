---
"@vexcms/core": patch
---

Bumped `patch` despite being breaking, per this track's own `config-client-server-split`
convention — see that changeset's note on the `alpha` pre-release base.

**Breaking: `assertUniqueAmongPublished` now takes `vex` instead of `ctx`.** It reads the
candidate rows through `vex.find({ ..., drafts: true, access: { bypass: true } })` —
`find`'s own `canonicalRowFilter` already excludes a linked draft row the same way this
helper's own candidate filter used to, so the rows it scans are unchanged — rather than a
raw `ctx.db.query(...).withIndex(...)` scan. A caller passes `vex` (a field's `validate()`
callback, or `createVexCallbackApi({ ctx, config })` elsewhere) instead of `ctx`.
