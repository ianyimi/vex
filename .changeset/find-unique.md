---
"@vexcms/core": patch
---

`find` (standalone server op and the `vexServerApi()`-bound version) accepts `unique:
true`, mirroring Convex's own `.unique()`: after `withIndex`/`where`/the draft-status
constraint are compiled into the query, it fetches at most 2 rows to decide, throws a
`VexError` (`code: "NOT_UNIQUE"`) naming the collection when a second row is found —
regardless of whether either row is itself readable by the caller — and otherwise returns
the single matching document (after readable filtering, draft merge, and
populate/depth as usual) or `null`. A published row and its draft twin share every index
key a range narrows on, but `find`'s own canonical-row query filter already excludes the
counterpart draft before `unique` ever counts rows, so a draft pair counts as one match,
not two.

`unique: true` changes the return type to `Doc | null` instead of an array, via
overloads on both the standalone op and `BoundFind` — no cast needed at the call site.
It is mutually exclusive with `limit` and `paginationOpts`, both at the type level and
at runtime (`code: "UNIQUE_WITH_LIMIT"`).

`search`, `globals.find`, and `publishedSlugs` do not get `unique`: `search` is a
relevance-ranked free-text query where "exactly one match" isn't a meaningful
expectation (use `find` for an exact lookup instead), and `globals.find`/`publishedSlugs`
are enumerate-everything reads with no per-call filter to be "unique" against.
