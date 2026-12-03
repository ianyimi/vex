---
status: draft
spec_id: 2026-11-27-stale-write-guard
touches: ["packages/core/src/utils/fingerprintValue.ts", "packages/core/src/utils/fingerprintValue.test.ts", "packages/core/src/db/staleWrite.ts", "packages/core/src/db/staleWrite.test.ts", "packages/core/src/db/test/convex/schema.ts", "packages/core/src/index.ts", "packages/core/src/server.ts", "packages/core/src/versions/saveDraft.ts", "packages/core/src/versions/publish.ts", "packages/core/src/versions/api/**", "packages/core/src/collections/api/update/**", "packages/core/src/collections/api/collectionsApi.ts", "packages/core/src/collections/api/types.ts", "packages/core/src/globals/api/**", "packages/core/src/vexConvexApi.ts", "packages/core/src/versions/staleWrite.test.ts", "packages/react/src/documents/**", "packages/react/src/forms/changedValues.ts", "packages/react/src/hooks/useVexMutation.ts", "packages/react/src/collections/editView/CollectionEditView.tsx", "packages/react/src/collections/editView/CollectionEditView.test.tsx", "packages/react/src/globals/GlobalEditView.tsx", "packages/react/src/media/MediaCollectionEditView.tsx", "packages/react/src/versions/VersionPublishAction.tsx", "packages/react/src/versions/VersionPublishAction.test.tsx", "packages/react/src/versions/api/**", "packages/react/src/collections/api/update/client.ts", "packages/react/src/globals/api/upsert/client.ts", "apps/docs/src/content/docs/guides/versioning-and-drafts.mdx", "apps/docs/src/content/docs/guides/local-api.mdx", "apps/docs/src/content/docs/roadmap.md", "apps/www/convex/seed.ts", "apps/test/convex/seed.ts", ".agent/docs/product/backlog.md", ".changeset/*.md"]
prompt_version: 1
---

# 2026-11-27-stale-write-guard — Tasks

Launch plan 25a (GUARD). Free, never gated. Developer asked the agent to implement.

## Step 1 — Core: `fingerprintValue` [agent]
Why: client and server must hash a field value identically (canonical JSON over every Convex value type + cyrb53) so `base` carries ~11 chars per key instead of the value.
Verify: `pnpm --filter @vexcms/core test -- fingerprintValue`
- [ ] `packages/core/src/utils/fingerprintValue.ts` + `.test.ts`
- [ ] export from `packages/core/src/index.ts`

## Step 2 — Core: stale-write check primitives [agent]
Why: one rule for every write path — a key named in `base` and changed by the write conflicts when the stored value's fingerprint ≠ base and stored ≠ incoming; `commitTs` keys skipped. Plus the `{ id, base }` result builder and the client-side error reader.
Verify: `pnpm --filter @vexcms/core test -- staleWrite`
- [ ] `packages/core/src/db/staleWrite.ts` (`STALE_WRITE_ERROR_CODE`, `VexWriteBase`, `VexWriteResult`, `assertFreshBase`, `fingerprintWrittenFields`, `readStaleWriteFields`) + `.test.ts`
- [ ] export from `packages/core/src/index.ts` and `server.ts`

## Step 3 — Core: every write path takes `base`, checks it, returns `{ id, base }` [agent]
Why: the check must run inside the writing mutation (Convex OCC makes it race-free); the returned fingerprints let the client advance its own base without trusting the live document.
Verify: `pnpm --filter @vexcms/core test` and `pnpm --filter @vexcms/core typecheck`
- [ ] `saveDraftShared` (patch + restore), `publishShared` + `publishFromVersion`, `update`, `upsertGlobal`
- [ ] server arg types, Convex registrations (`base: v.optional(v.record(v.string(), v.string()))`), `vexConvexApi` arg/return types, `VexServerApi` return types
- [ ] existing tests: return value `string` → `{ id }`
- [ ] fixture schema: `sections` blocks column on `posts`
- [ ] `packages/core/src/versions/staleWrite.test.ts`: scalar conflict, disjoint merge, same blocks array, autosave vs publish, restore over a newer edit, publish-version, update, upsert, no base = unchecked, identical write passes, return base

## Step 4 — React: guard hook, banner, error plumbing [agent]
Why: one tracker per edit view — base per clean key from the raw live row, returned base for keys it sent, writes serialized, conflict state, reload/overwrite.
Verify: `pnpm --filter @vexcms/react test -- useStaleWriteGuard` and typecheck
- [ ] `forms/changedValues.ts`: `resetFieldKey`
- [ ] `documents/useStaleWriteGuard.ts` + `.test.tsx`
- [ ] `documents/StaleWriteBanner.tsx` (+ AlertDialog confirm)
- [ ] `DocumentEditRuntimeContext`: `staleWriteGuard`
- [ ] `hooks/useVexMutation.ts`: no toast for `STALE_WRITE`
- [ ] client wrapper arg types: `base?`

## Step 5 — React: wire every edit view [agent]
Why: collection, global and media edit views plus the publish action send `base`, pause autosave on conflict, render the banner.
Verify: `pnpm --filter @vexcms/react test` and typecheck; two-tab manual check in the running `apps/test` admin.
- [ ] `CollectionEditView.tsx`, `GlobalEditView.tsx`, `MediaCollectionEditView.tsx`, `VersionPublishAction.tsx`
- [ ] tests: CollectionEditView conflict → banner → reload / overwrite; autosave paused; VersionPublishAction harness gains the guard

## Step 6 — Docs, roadmap, changeset [agent]
Why: API callers need `base` and the new return shape; GUARD ships in 0.1.0.
Verify: `pnpm --filter docs build`; `pnpm --filter www typecheck`; `pnpm --filter test typecheck`
- [ ] versioning guide § Concurrent edits; local API guide return shapes + `base`
- [ ] roadmap "Shipped in 0.1.0" (docs + www seed + test seed)
- [ ] backlog: CAS guard piece shipped
- [ ] changeset (patch, core + react)
