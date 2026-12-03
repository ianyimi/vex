---
"@vexcms/core": patch
---

`find`/`search` gain a server-only `filter` option: a predicate typed exactly as Convex's
own `FilterBuilder` over the collection's document (`q.eq`, `q.gt`, field-to-field
comparisons, arithmetic), applied as an additional `.filter()` on the compiled query —
AND-ed with `where` and every access constraint, never a replacement for either. Unlike
`where`, it is a plain callback (no serializable node form) and is never exposed on the
network (`api.vex.find`/`api.vex.search`).

`search` gains `unique: true`, with the exact same semantics and mutual-exclusion rules as
`find`'s own `unique` (see the `find-unique` changeset): a 2-row probe on the compiled
query, a `VexError` (`code: "NOT_UNIQUE"`) on a second match, `Doc | null` instead of an
array via overloads on both the standalone op and the `vexServerApi()`-bound `search`.

`search`'s `searchField` is now optional — it defaults to the field declaring
`searchIndexName` as its own `searchIndex` (or the collection's auto-generated
`useAsTitle` index), resolved via the new `resolveSearchIndexConfig` helper. When `where`
contains a top-level, AND-combined equality on a field the search index declares in its
own `filterFields`, `search` now compiles it into the search filter chain
(`q.search(field, text).eq(filterField, value)`) instead of a post-`.filter()`; everything
else in `where` stays a post-filter as before. Both only run when `query` is non-empty —
an empty `query` never engages the search index, so the whole `where` stays in `.filter()`
unchanged.

`find` gains `findIterator` — `findIterator` (also `export`ed from `@vexcms/core/server`
and bound on `vexServerApi()`) — an async-generator form of `find` that wraps `for await`
directly over the compiled Convex query and yields one document at a time, after the same
readable filtering, draft-counterpart merge, and populate/depth `find` applies in bulk,
without ever collecting the full matching set into memory. It takes the same args as
`find` minus `limit`, `paginationOpts`, `unique`, and `sort` — all four are meaningless for
an unbounded, one-row-at-a-time read. Breaking out of a `for await` loop early stops
reading immediately via the generator's own `return()`.

`find`/`search`'s `paginationOpts` already forwarded every Convex `PaginationOptions`
field (`endCursor`, `maximumRowsRead`, `maximumBytesRead`) and already preserved Convex's
own `splitCursor`/`pageStatus` on the returned page when Convex returns them — now
covered by tests pinning that passthrough.

Also fixes under-counting: when an access rule can't compile into the query itself (a bare
predicate callback, or a multi-role union `resolveQueryConstraint`/`resolveQueryIndex`
can't safely narrow on), the per-document `readable` pass used to run only on the raw rows
`.take(limit)`/`.paginate(...)` already fetched — a `limit: 20` call could silently return
fewer than 20 readable documents even though more existed further down the table, and a
paginated page could come back short with a `continueCursor` that skipped past the
documents that would have filled it. `find`/`search` now keep reading further rounds (via
new `takeReadable`/`paginateUntilFull` helpers, `collections/query/takeReadable.ts`) until
the request is full or the query is exhausted, without ever `.collect()`-ing the whole
table — `limit` reads row-by-row off the query's own `AsyncIterable`, and
`paginationOpts` re-`.paginate()`s with the previous round's `continueCursor` (a fresh
query each round — Convex's own query objects are single-use) so the cursor returned to
the caller always lands exactly on the last raw round actually consumed: no readable
document is ever skipped or duplicated across pages.
