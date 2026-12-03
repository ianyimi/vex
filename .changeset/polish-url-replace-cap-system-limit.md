---
"@vexcms/core": patch
"@vexcms/react": patch
---

Several polish fixes:

- `url()` field: a backslash-led path (`/\evil.com`, `/\/evil.com`) is now rejected
  alongside a protocol-relative path (`//host/...`) — browsers resolve both as an
  absolute URL to an arbitrary host, not a site-relative path.
- `replace()`: a `beforeChange` hook that returns a reconstructed document (rather than
  spreading the one it received) can no longer drop `vex_status`/`vex_publishedAt`/etc —
  the stored document's own `vex_*` fields are re-attached onto the final write. A
  pre-stamped `commitTs({ on: "publish" })` value omitted from `data` now survives a
  `replace` instead of being cleared.
- `find`/`search`: the fill-loop that keeps reading raw rows until `limit`/a page is full
  now stops after `MAX_RAW_ROWS_PER_CALL` (10,000) raw rows, well under Convex's own
  32,000-documents-scanned transaction limit — a deny-all (or mostly-denying) access rule
  on an oversized table returns a short/empty page instead of exhausting the transaction's
  scan budget. Pagination still resumes correctly from the last round actually read.
- `system.find`: `limit: 0` now means "return everything", matching collection `find`'s
  own `0 = all` convention, instead of an empty array.
- `AdminSidebar`: fixed a rules-of-hooks violation where `usePermission` was skipped for
  hidden collections inside the sidebar's `.filter()`.
