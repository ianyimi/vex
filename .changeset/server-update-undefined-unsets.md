---
"@vexcms/core": patch
---

Server-side `update()` (and every other write that shares `prepareEdit`'s pipeline —
`replace`, `saveDraft`, `publish`, `globals.upsert`) now documents and tests `undefined` as
an explicit unset, in addition to the existing `null` convention:
`update({ data: { field: undefined } })` unsets `field` exactly like `ctx.db.patch` does,
regardless of the field's `nullable`/`required` flags — unlike `null`, which only unsets an
optional, NON-nullable field and is otherwise stored literally. The network mutation
(`api.vex.update`) is unaffected: JSON has no `undefined`, so a network caller keeps using
`null` for an unset, and the network path never sees a dropped key either way.
