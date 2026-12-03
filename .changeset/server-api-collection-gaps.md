---
"@vexcms/core": patch
---

Closed four server-API gaps that forced app code to fall back to raw `ctx.db`:

- `create()` (standalone and `vexServerApi()`'s bound `create`) now returns `Promise<GenericId<TCollectionSlug>>` instead of a bare `string`, so callers no longer need to cast the result back to a branded `Id`.
- `create()`'s draft-status branch now honors `access: { bypass: true }` (and any other per-call `access` override) exactly like every other write path — previously it checked `config.access` directly and ignored the per-call bypass, so a bypassed `create` with `status: "draft"` and no caller identity was always denied.
- `create()` and `update()` accept a new server-only `skipValidation?: boolean` option that skips every field's `validate()` hook for that one write (schema/type shape validation still runs). Intended for seeding/fixture code that needs to insert or patch a row a project's own `validate()` would otherwise reject (e.g. a duplicate-slug fixture) — never set it from a path that forwards user input. Not exposed on the network `collectionsApi` mutations.
- `create()` now resolves a collection from `config.mediaCollections` as well as `config.collections` (mirroring `find`/`get`/`update`/`remove`, which already did), so a media collection (e.g. `images`) can be addressed through the bound server API's `create` too.
