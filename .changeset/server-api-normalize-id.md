---
"@vexcms/core": patch
---

Added `normalizeId` to the server API (`@vexcms/core/server`, and `vexServerApi()`'s bound
object). Validates an untrusted string as a well-formed `Id<TCollectionSlug>` for a given
collection — without fetching the document — so app Convex code can turn a string arg into
a typed id without reaching for `ctx.db.normalizeId` directly.
