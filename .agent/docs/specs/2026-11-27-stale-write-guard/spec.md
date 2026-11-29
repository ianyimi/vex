---
status: in-progress
spec_id: 2026-11-27-stale-write-guard
touches: ["packages/core/src/utils/fingerprintValue.ts", "packages/core/src/utils/fingerprintValue.test.ts", "packages/core/src/utils/index.ts", "packages/core/src/db/staleWrite.ts", "packages/core/src/db/staleWrite.test.ts", "packages/core/src/db/test/convex/schema.ts", "packages/core/src/index.ts", "packages/core/src/server.ts", "packages/core/src/versions/saveDraft.ts", "packages/core/src/versions/publish.ts", "packages/core/src/versions/staleWrite.test.ts", "packages/core/src/versions/api/**", "packages/core/src/collections/api/update/**", "packages/core/src/collections/api/collectionsApi.ts", "packages/core/src/collections/api/types.ts", "packages/core/src/globals/api/**", "packages/core/src/vexConvexApi.ts", "packages/react/src/documents/**", "packages/react/src/forms/changedValues.ts", "packages/react/src/hooks/useVexMutation.ts", "packages/react/src/collections/editView/CollectionEditView.tsx", "packages/react/src/collections/editView/CollectionEditView.test.tsx", "packages/react/src/globals/GlobalEditView.tsx", "packages/react/src/media/MediaCollectionEditView.tsx", "packages/react/src/versions/VersionPublishAction.tsx", "packages/react/src/versions/VersionPublishAction.test.tsx", "packages/react/src/versions/api/**", "packages/react/src/collections/api/update/client.ts", "packages/react/src/globals/api/upsert/client.ts", "apps/docs/src/content/docs/guides/versioning-and-drafts.mdx", "apps/docs/src/content/docs/guides/local-api.mdx", "apps/docs/src/content/docs/roadmap.md", "apps/www/convex/seed.ts", "apps/test/convex/seed.ts", ".agent/docs/product/backlog.md", ".changeset/*.md"]
prompt_version: 1
---

# 2026-11-27-stale-write-guard — Spec

## Overview

Two editors on one document today end in silent last-write-wins whenever their edits overlap:
dirtiness is per top-level key, so editing one item of an `array`/`blocks`/`group`/`richtext`
re-sends the whole value; autosave keeps re-sending a stale copy; restore replaces the whole
draft. Convex transactions don't help: the form's read happened in an earlier query, so each
save is a valid transaction on its own. This spec adds an optimistic-concurrency check that
runs inside the writing mutation (Convex OCC makes it race-free), on every write path, and an
edit-view banner offering Reload / Overwrite. Free, never gated (launch plan 25a).

## Design Decisions

1. **Per-field base, not a per-document revision.** A single revision would reject every save
   once anyone else wrote, so two editors on different fields (which merge today) would conflict
   on every autosave tick. Per-field bases keep disjoint edits merging and let Reload target only
   the conflicting fields.
2. **`base` carries fingerprints, not values.** `base: Record<fieldKey, fingerprint>`, where
   `fingerprint = fingerprintValue(value)` is cyrb53 (53-bit, pure JS) over a canonical
   serialization of the Convex value: sorted object keys, `undefined` object entries dropped
   (Convex stores neither), tagged `bigint`/bytes/`-0`/`NaN`. About 11 characters per changed
   key. Because it is content-based, it catches every writer, `ctx.db.patch` included, which no
   stored revision or token can. One canonical form, shared by client and server through core.
3. **Conflict rule** (`assertFreshBase`). It runs after `prepareEdit`, so the permission check
   comes first and a denied caller can't use the error to probe stored values. A key is checked
   only if it is named in `base` AND the write sets it. It conflicts when
   `fingerprint(stored) ≠ base[key]` AND `stored ≠` the value `prepareEdit` resolved for it, so
   two editors writing the same value don't conflict. That covers two clears of the same field:
   the field-config-aware null-unset turns a non-nullable `null` into `undefined`, while a
   `nullable` field keeps `null`. `commitTs` keys are skipped: they aren't editable, and the
   client reads them converted to ms. Every conflicting key is collected into one
   `VexError({ code: "STALE_WRITE", message, fields, documentId })`. `documentId` is the row
   holding the newer values. `next` is built with `fieldsSetByPatch` / `fieldsSetByReplace`,
   and `update` throws "No document found" for a deleted id before any check.
4. **What "stored" is, per path.** `saveDraft` and `publish`: the draft row, falling back to the
   published row (the draft bootstraps from it). `update`: the stored document. `upsertGlobal`:
   the stored row's `data`. For **restore** (`saveDraft` with `restoredFrom`) and
   **publish-version**, which replace the whole document, `next` is the replacement (snapshot +
   `data`, with keys being cleared as `undefined`), so every key they would change is checked.
5. **`base` is optional.** Leaving it out means unchecked, today's last-write-wins. The admin
   always sends it; server-side callers (server API, hooks, scripts) opt in. Documented.
6. **Writes return `{ id, base }`.** `saveDraft`, `publish`, `update` and `upsertGlobal` (the
   server functions, the registered mutations and `vexServerApi`) return the fingerprints of what
   was stored for every key the caller sent. The client adopts these as its new base for those
   keys. Taking the live document as base instead could silently lose data: subscriptions can
   skip states, so another editor's later write would be adopted as "mine". Breaking change, so a
   patch changeset per P-025.
7. **One write queue per edit view.** Manual save, autosave, publish and restore are serialized
   through `useStaleWriteGuard.runWrite`. Each write reads its base when it actually runs, after
   the previous write's returned base has been adopted, so a tab never conflicts with itself.
8. **Client base tracking mirrors `useLiveFieldMerge`.** On each live-document change, every
   clean key's base becomes the fingerprint of the raw live value (never form state, which is
   normalized: a nullable `null` shows as `""`). Dirty keys keep the base they had when the user
   started editing. It also recomputes when the form resets (`isDefaultValue`) and when the view
   returns from a history version. While a version is being viewed, bases are frozen, and a
   restore sends the base of every readable key.
9. **Conflict UX.** A banner overlays the top of the form (absolutely positioned under the
   header, so fields never move) and names the conflicting fields by label. Each name jumps to
   its field (`focusField`, via the `data-field-name` wrapper `RenderFields` renders). Autosave
   is paused while a conflict is open. Manual save and publish hit the same banner. `STALE_WRITE`
   never shows the generic error toast. On a conflict whose `documentId` differs from the row on
   screen (the published row, after another editor started a draft), the collection view
   re-points at that row.
   - **Reload** adopts the live values for the conflicting fields only. Other unsaved edits stay
     and save normally; nothing is kept to reapply. While viewing a version, Reload returns to
     the live document.
   - **Overwrite** opens an AlertDialog naming the fields, then re-sends with base set to the live
     fingerprints of the conflicting keys (a rebase, not a skip flag), so a third concurrent write
     is still caught. The banner stays, with a spinner on Overwrite, until the re-sent write
     settles. Autosave conflicts don't need an explicit retry: autosave resumes on its own once
     re-enabled.
10. **Mirrors.** The server check sits beside `prepareEdit` in each writer, the same
    "shared pipeline, per-path targeting" split `saveDraftShared`/`publishShared` already use.
    The error uses the `VexError({ code })` convention (`UNINDEXED_SORT`, `INVALID_WHERE`) and is
    read with `extractVexErrorData`. The tracker follows `useLiveFieldMerge`/`useResetWhenSaved`
    (per-key, effect on the live document). The banner reuses `VexConfigErrorBanner`'s alert
    styling and the AlertDialog confirm `VersionUnpublishAction` uses. The guard rides
    `DocumentEditRuntimeContext` like `onSaved` does, so `VersionPublishAction` (a slot
    contribution) reaches it.
11. **Scope includes** globals (`upsertGlobal`, `GlobalEditView` save/autosave/publish),
    `MediaCollectionEditView` (`update`), and publish-version.

## Out of Scope

- Per-item merge for `blocks`/`array` (a separate, later spec). Nested edits are protected at
  top-level-key granularity: a second editor touching any item of the same `blocks` field is
  rejected, not merged. `base` stays `Record<string, string>`, so a later spec can widen an entry
  to `string | { items, order }` without breaking callers.
- Live co-editing, presence, cursors (paid, D4-8).
- The backlog's per-field "keep mine / take theirs" affordance, jump-to-field, and inline
  per-field conflict markers (banner only).
- Writers that don't send `base` (raw `ctx.db`, server API without `base`): unchecked by design.
- `create`, `remove`, `unpublish`, `deleteVersion`: they don't merge field edits.

## Implementation

### Step 1 — Core: `fingerprintValue` [agent]

- [ ] `packages/core/src/utils/fingerprintValue.ts`
- [ ] `packages/core/src/utils/fingerprintValue.test.ts`
- [ ] `packages/core/src/utils/index.ts`: `export * from "./fingerprintValue";`

#### packages/core/src/utils/fingerprintValue.ts

```ts
/**
 * A short, deterministic fingerprint of a Convex value: equal for structurally equal values
 * (object key order and `undefined` object entries ignored, as Convex stores neither), and
 * different for different values with overwhelming probability (53-bit cyrb53).
 *
 * The client and the server compute it identically, so a caller can name the value it started
 * from in about 11 characters instead of re-sending the value.
 *
 * @param value - Any Convex value, or `undefined` for a missing field.
 * @returns A base-36 fingerprint.
 * @example
 * ```ts
 * fingerprintValue({ b: 1, a: [true] }) === fingerprintValue({ a: [true], b: 1 }); // true
 * ```
 */
export function fingerprintValue(value: unknown): string {
  return cyrb53(canonicalConvexValue(value)).toString(36);
}

function canonicalConvexValue(value: unknown): string {
  if (value === undefined) return "u";
  if (value === null) return "z";
  if (typeof value === "boolean") return value ? "t" : "f";
  if (typeof value === "number") return `n${Object.is(value, -0) ? "-0" : String(value)}`;
  if (typeof value === "bigint") return `i${value.toString()}`;
  if (typeof value === "string") return `s${JSON.stringify(value)}`;
  if (value instanceof ArrayBuffer) {
    return `b${Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  }
  if (Array.isArray(value)) return `[${value.map(canonicalConvexValue).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalConvexValue(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return `x${String(value)}`;
}

function cyrb53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
```

Tests: key order doesn't matter; `{ a: undefined }` equals `{}`; `undefined` ≠ `null`; `1` ≠ `"1"` ≠ `1n`;
`0` ≠ `-0`; bytes compare by content; array order matters; nested blocks; a pinned exact value.

Verify: `pnpm --filter @vexcms/core test -- fingerprintValue`

### Step 2 — Core: stale-write primitives [agent]

- [ ] `packages/core/src/db/staleWrite.ts`
- [ ] `packages/core/src/db/staleWrite.test.ts`
- [ ] `packages/core/src/index.ts`: `export * from "./db/staleWrite";` (client-safe: no server imports)

#### packages/core/src/db/staleWrite.ts

Exports:
- `STALE_WRITE_ERROR_CODE = "STALE_WRITE"`
- `type VexWriteBase = Record<string, string>`
- `interface VexWriteResult { id: string; base: VexWriteBase }`
- `assertFreshBase({ fields, stored, next, base })`: the rule in Design Decision 3; throws
  `VexError({ code, message, fields })`
- `fingerprintWrittenFields({ fields, doc, keys })`: `VexWriteBase` for `keys`, skipping `commitTs`
- `readStaleWriteFields(error)`: `string[] | undefined`, the conflicting keys when `error` is a
  `STALE_WRITE` error (via `extractVexErrorData`), else `undefined`

Tests: unchecked without base; key not in `next` unchecked; matching base passes; mismatching
base conflicts; identical incoming passes; `commitTs` skipped; every conflicting key listed;
`readStaleWriteFields` on a structured `ConvexError`, a dev-server string payload, and a
non-stale error.

Verify: `pnpm --filter @vexcms/core test -- staleWrite`

### Step 3 — Core: write paths [agent]

- [ ] `versions/saveDraft.ts` (`saveDraftShared`): `base?` prop. Check before bootstrap, against
  `draftRow ?? publishedRow` user fields. `next` = `data`, or for a restore the snapshot + `data`
  with cleared keys. Returns `VexWriteResult`, with `base` from `transformedFields` for `data` keys.
- [ ] `versions/publish.ts`: `publishShared` and `publishFromVersion` take `base?`. Stored =
  `draftRow ?? publishedRow`. `next` = `data`, or for a version the snapshot + `data` with cleared
  keys. Return `{ id, base }` from the stamped fields.
- [ ] `versions/api/saveDraft/server.ts`, `versions/api/publish/server.ts`: `base?` arg, forwarded;
  return `Promise<VexWriteResult>`.
- [ ] `collections/api/update/server.ts`: `base?`; check against `doc`; return `{ id, base }`.
- [ ] `globals/api/upsert/server.ts`: `base?`; check against the target row's `data`; return `{ id, base }`.
- [ ] Registrations: `versionsApi` `saveDraft`/`publish`, `collectionsApi.update`, `globalsApi.upsert`
  gain `base: v.optional(v.record(v.string(), v.string()))`.
- [ ] Types: `VexSaveDraftArgs`, `VexPublishArgs`, `VexUpdateArgs`, `VexGlobalsUpdateArgs` gain
  `base?: VexWriteBase`. `vexConvexApi` `update`/`globals.upsert`/`versions.saveDraft`/
  `versions.publish` return `VexWriteResult`. In `VexServerApi`, `update`/`globals.upsert` return
  `Promise<VexWriteResult>`.
- [ ] Existing tests: `const id = await saveDraft(...)` → `const { id } = ...` (33 sites).
- [ ] `db/test/convex/schema.ts`: `posts.sections: v.optional(v.array(v.object({ id: v.string(),
  blockType: v.string(), heading: v.optional(v.string()) })))`.
- [ ] `versions/staleWrite.test.ts`: two-editor scenarios.
  - scalar: B's `saveDraft` on a stale base for `title` is rejected and the draft keeps A's value
  - disjoint: A edits `title` and B edits `body` from the same load; both land
  - blocks: A edits block 1 and B edits block 2 of `sections` from the same load; B is rejected
  - autosave vs publish: B publishes a `title` change; A's autosave of `title` on the pre-publish
    base is rejected, and A's autosave of `body` merges
  - restore over a newer edit is rejected; restore with a fresh base passes
  - publish-version over a newer draft edit is rejected
  - `update` and `upsertGlobal` (stale base rejected, matching base passes)
  - no `base`: last write wins
  - the returned `base` lets the same editor's next save pass even when a `beforeChange` hook
    rewrote the value

Verify: `pnpm --filter @vexcms/core test && pnpm --filter @vexcms/core typecheck`

### Step 4 — React: guard hook, banner, error plumbing [agent]

- [ ] `forms/changedValues.ts`: `resetFieldKey(form, key)`. Resets `key` and every nested meta
  path under it to the form's (live) default value, clean.
- [ ] `documents/useStaleWriteGuard.ts` + `.test.tsx`: the tracker in Design Decisions 7–9.
  `runWrite({ changes, write, retry? })` queues the write, computes base at run time, adopts the
  returned base for sent keys, and on `STALE_WRITE` records the conflict and rethrows.
  `reload()` and `overwrite()` resolve the conflict as described in Design Decision 9.
- [ ] `documents/StaleWriteBanner.tsx`: `role="alert"` banner plus the Overwrite AlertDialog.
- [ ] `documents/DocumentEditRuntimeContext.tsx`: `staleWriteGuard: StaleWriteGuard`.
- [ ] `hooks/useVexMutation.ts`: `onError` returns early for `readStaleWriteFields(error)`.
- [ ] Client wrapper arg types (`SaveDraftClientArgs`, `PublishClientArgs`, `UpdateClientArgs`,
  the upsert client args) gain `base?: VexWriteBase`.

Verify: `pnpm --filter @vexcms/react test -- useStaleWriteGuard`

### Step 5 — React: wire every edit view [agent]

- [ ] `CollectionEditView.tsx`: guard after `useResetWhenSaved`. Every save/autosave goes through
  `runWrite`. Autosave `enabled` gains `&& !guard.conflict`. Banner between the header and the
  form. The guard goes on the runtime context, and Reload during a version view calls
  `setViewedVersion(null)`.
- [ ] `GlobalEditView.tsx`: same wiring, covering saveDraft, upsert and autosave.
- [ ] `MediaCollectionEditView.tsx`: `update` through `runWrite`, plus the banner.
- [ ] `VersionPublishAction.tsx`: publish through `runtime.staleWriteGuard.runWrite`, with
  `retry: handlePublish`.
- [ ] Tests: `CollectionEditView.test.tsx` covers a stale save showing the banner, Reload adopting
  live, and Overwrite re-sending with the live base. `VersionPublishAction.test.tsx` gains the
  guard in its runtime harness.

Verify: `pnpm --filter @vexcms/react test && pnpm --filter @vexcms/react typecheck`, then a
two-tab check against the running `apps/test` admin (never start a dev server, P-024).

### Step 6 — Docs, roadmap, changeset [agent]

- [ ] `versioning-and-drafts.mdx`: a "Concurrent edits" section (rule, banner, `base` for API
  callers, what it doesn't catch, nested granularity).
- [ ] `local-api.mdx`: the `{ id, base }` return shape and the optional `base` argument.
- [ ] `roadmap.md` "Shipped in 0.1.0", plus the www and test seeds' roadmap: "Stale-write guard".
- [ ] `backlog.md`: the CAS guard piece of "Concurrent-edit conflict-resolution UX" shipped.
- [ ] `.changeset/stale-write-guard.md`: patch, `@vexcms/core` and `@vexcms/react`; breaking
  return shapes named.

Verify: `pnpm --filter docs build`; `pnpm --filter www typecheck`; `pnpm --filter test typecheck`.

### Step 7 — Draft-aware `get` follows the draft [agent]

- [x] `collections/api/get/server.ts`: with `drafts: true` and `readDrafts`, a published id returns
  its readable draft via `mergeDraftCounterparts` (same as `find`). The edit view keeps querying the
  id it opened and shows whatever row comes back, so the client-side re-point on conflict was removed.

### Step 8 — Conflict answers never cover unreadable data [agent]

- [x] `db/staleWrite.ts` `readableBase`: drops base keys the caller can't read on the compared row
  (`read`, or `readDrafts` for a draft row); an unreadable row is not checked. Used on every path.

### Step 9 — Drafts the caller can't read (D1: reject) [agent]

- [x] `assertDraftReadable` in `saveDraftShared`, `publishShared`, `publishFromVersion`:
  `VexError({ code: "DRAFT_NOT_READABLE" })`. The guard opens a hidden-draft conflict; the banner
  offers only "Discard my changes".

### Step 10 — Jump into tabs and collapsibles; compact banner (D2: shrink) [agent]

- [x] `AppForm`: `useRevealField` / `useFieldRevealRequest` / `isFieldNameUnder`; tabs and
  collapsibles open for a request, focus follows after `ACCORDION_TRANSITION_MS`.
- [x] Banner shrinks to a one-line bar after a jump, "Show options" restores it.

### Step 11 — Reload on array fields [agent]

- [x] Test proves `resetFieldKey` re-renders array rows from the live value; no code change needed.

### Step 12 — Media parity [agent]

- [x] `MediaCollectionEditView` resets through `useResetWhenSaved`; conflict tests.

## Verification

`pnpm --filter @vexcms/core test`, `pnpm --filter @vexcms/react test`, both packages' typecheck,
`pnpm --filter docs build`, and a manual two-tab conflict in the running `apps/test` admin.
