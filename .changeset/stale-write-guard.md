---
"@vexcms/core": patch
"@vexcms/react": patch
---

**Stale-write guard.** When two editors change the same field, the second save is now rejected
instead of silently overwriting the first. The check runs inside the writing mutation, on
`saveDraft`, autosave, `publish`, restoring or publishing a history version, `update` and
`globals.upsert`. Edits to different fields still merge. A field counts as one unit: two editors
changing different blocks of the same `blocks` field conflict, and nothing is lost.

The collection, global and media edit views send the check and, on a conflict, show a one-line bar
under the header (two lines on narrow screens) naming the fields; it pushes the form down rather
than covering it. Each name jumps to its field, opening the tab or collapsible it sits in. **Reload their version** takes the
current values for those fields and keeps your other unsaved edits. **Overwrite** asks you to
confirm, then saves yours on top of theirs, with a spinner until it lands. Autosave pauses until
you choose.

From your own code, pass the optional `base` argument: for each field you change, the
`fingerprintValue` of its value when you read it. A stale write throws a `VexError` with
`code: "STALE_WRITE"`, `fields` and `documentId`; `readStaleWrite(error)` reads them. The check
runs after the permission check, and never covers a field or row the caller can't read. Two
writes that store the same value, including two clears of the same field, never conflict.
Without `base`, writes are unchecked, as before. See
https://docs.vexcms.dev/guides/versioning-and-drafts/#concurrent-edits.

**Drafts the caller can't read.** `saveDraft` and `publish` now reject with
`code: "DRAFT_NOT_READABLE"` when the document has a draft the caller may not read, instead of
overwriting or publishing changes they can't see. The edit view offers to discard their changes.

**`get({ drafts: true })` follows the draft.** On a published document's id it now returns the
document's draft (its own `_id`) when one exists and the caller may read drafts, matching
`find({ drafts: true })`. An edit view open on the published version shows a new draft as soon
as another editor starts one.

`update` on a deleted document now throws "No document found" instead of failing at the patch.

**Breaking: return values.** `saveDraft`, `publish`, `update` and `globals.upsert` (the server
functions, `vexServerApi`, and the registered `api.vex.*` mutations) now resolve to
`{ id, base }` instead of a bare id (`update` returned nothing). `base` holds the fingerprints of
what was stored for each field you sent; pass it on your next write of those fields. Replace
`const id = await saveDraft(...)` with `const { id } = await saveDraft(...)`.

`DocumentEditRuntimeState` gains a required `staleWriteGuard`; only code that provides
`DocumentEditRuntimeProvider` itself (tests, custom edit views) has to pass one.
