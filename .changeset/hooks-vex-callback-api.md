---
"@vexcms/core": patch
"create-vexcms": patch
---

Every collection/global lifecycle hook (`beforeChange`/`beforeDelete`/`afterChange`/
`afterDelete`) now receives `vex: VexCallbackApi` alongside `ctx` — the same read-only API
a field's `validate()` and a live-preview resolver already receive. A hook that needs to
read another collection or global no longer has to reach into `ctx.db` directly (P-031) or
import the app's bound `~/vexcms/api`, which is a circular import from inside a collection
file.

`VexCallbackApi` itself grew to read parity with the bound server API's read side: `find`/
`search` now accept `unique: true` (resolving to `Doc | null`), plus `findIterator`,
`normalizeId`, and `system.get`/`system.find`. It stays read-only — no `create`/`update`/
`remove`.

The `base-nextjs` template's `posts` collection `beforeChange` hook now reads the `users`
collection through `vex.find({ ..., unique: true, access: { bypass: true } })` instead of
raw `ctx.db.query(...)`, so it no longer needs the P-031 lint exemption.
