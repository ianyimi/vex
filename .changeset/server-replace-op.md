---
"@vexcms/core": patch
---

New `replace()` op in `@vexcms/core/server` — a full `ctx.db.replace()` wrapper, run
through the same pipeline as `update()` (the `update` permission action, field validation,
the collection's `beforeChange` hook, `commitTs` stamping, versions/drafts handling
identical to `update`'s own rule: a draft row must go through `versions.saveDraft`, and a
successful replace of a published row records a new published history version). Unlike
`update`'s `data` (merged onto the stored document — an omitted key is left untouched),
`replace`'s `data` is the document's next content IN FULL: a declared field the stored
document carries but `data` omits is unset, matching Convex's own `ctx.db.replace`
semantics exactly. Also bound on `vexServerApi()` as `replace`. Not exposed on the network
API (`api.vex.*`) — a whole-document overwrite from an untrusted client is unsafe to expose
generically, unlike `update`'s intentionally partial patch.
