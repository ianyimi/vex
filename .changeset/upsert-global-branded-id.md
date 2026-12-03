---
"@vexcms/core": patch
---

`VexWriteResult` now takes an optional `TId extends string` type parameter (defaults to
plain `string`); `upsertGlobal()` and the bound `globals.upsert` mutation return
`VexWriteResult<GenericId<"vex_globals">>`, so a caller gets the branded `vex_globals` id
back without a cast. `update`/`replace`/`saveDraft`/`publish` are unaffected — they stay
unparameterized since their callers already hold the id they passed in.

Also made `assignArrayItemIds()` generic over its `data` argument: the return type is now
the input's own shape with every object-shaped array item's `id` required (previously widened
to `Record<string, unknown>`), so assigning the result to a generated `Doc`/
`WithoutSystemFields<Doc<...>>`-typed variable needs no cast.
