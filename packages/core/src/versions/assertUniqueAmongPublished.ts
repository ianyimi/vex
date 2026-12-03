import type { GenericId } from "convex/values";

import type { CollectionSlug } from "../types/generated";
import type { VexCallbackApi } from "../server";

/**
 * Args for `assertUniqueAmongPublished`.
 *
 * @typeParam TCollectionSlug - The collection slug being checked.
 */
export interface AssertUniqueAmongPublishedArgs<TCollectionSlug extends CollectionSlug> {
  /**
   * Read-only VexCMS API (`createVexCallbackApi`, or the `vex` a field's
   * `validate()` receives) — NOT the raw Convex `ctx`. A uniqueness check
   * must see every candidate row regardless of the caller's own read
   * grants, so this helper always reads `vex.find` with `access: { bypass:
   * true }` itself; callers never pass `access` here.
   */
  vex: VexCallbackApi;
  /** The collection slug whose table is queried. */
  collection: TCollectionSlug;
  /** Name of the single-field equality index declared on `field` (e.g. `"by_slug"`). */
  indexName: string;
  /** The field the index is defined on. */
  field: string;
  /** The value to check for collisions among published rows. */
  value: string;
  /**
   * The document currently being edited, excluded from collision candidates.
   * Pass the PUBLISHED row's id — including when the edit is happening through
   * its draft — never the draft's own id (design-review.md §3.2). Omit when
   * creating a brand new document, OR when editing a draft-only row (Option
   * A's `create` on a collection whose `versions.defaultStatus` is `"draft"` —
   * `vex_status: "draft"` with no `vex_publishedId`, since it has never been
   * published). A draft-only row has no published counterpart to exempt: the
   * candidate scan below only ever matches `vex_status === "published"` rows
   * (step 2a), and the draft-only row itself is never one of those, so there
   * is nothing for it to collide with by being its own candidate — omitting
   * `excludeId` in that case is correct, not merely tolerated.
   */
  excludeId?: GenericId<TCollectionSlug>;
}

/**
 * Asserts that no OTHER "canonical" row in `collection` already has `value`
 * for `field` — a published row, OR an UNLINKED draft-only row (`vex_status
 * === "draft"` with no `vex_publishedId`, the row `create`'s
 * `versions.defaultStatus: "draft"` path produces for a document that has
 * never been published; design-review.md §3.2, widened by the draft-pair
 * pagination fix's Fix D).
 *
 * A LINKED draft (`vex_publishedId` set) shares its published parent's
 * field values by definition, so a uniqueness check that considered every
 * row — linked draft included — would report a document as colliding with
 * itself the moment it has a draft. Scoping to published rows, excluding
 * the document's own published `_id`, removes that false positive while
 * still catching a real collision with a DIFFERENT document's published
 * row; a third document's in-progress, linked draft never counts either.
 *
 * An UNLINKED draft-only row is different: it has no published parent to
 * mirror, so two of them sharing the same declared-unique value are two
 * genuinely separate documents that collide for real — the exact gap the
 * "Duplicate" action hit (cloning a published document's fields, forced to
 * `vex_status: "draft"`, keeps the source's slug verbatim with no
 * published counterpart yet to collide with under the narrower, published-
 * only scope). Both an unlinked draft-only candidate and the document
 * being checked itself (when IT is also an unlinked draft-only row, e.g.
 * re-validating an unchanged value) are excluded only via `excludeId` —
 * callers that validate a draft-only row's own field must now pass its own
 * `_id` as `excludeId`, even though under the narrower scope this was
 * never necessary (a draft row was never itself a candidate before).
 *
 * Reads through `vex.find({ ..., drafts: true, access: { bypass: true } })`
 * rather than a raw `ctx.db` scan: `find`'s own `canonicalRowFilter`
 * (`versions/statusQueryConstraint.ts`), applied whenever `drafts: true`
 * resolves against a versioned collection, excludes exactly the LINKED
 * draft rows this helper has always excluded — published rows and unlinked
 * draft-only rows pass, a linked draft does not — so the candidate set this
 * helper scans is unchanged; only the field read moved to the project's
 * `vex` API. `access: { bypass: true }` is required: `find`'s default
 * (published-only, RBAC-filtered) read would hide rows the current caller
 * cannot read, the exact gap a uniqueness check cannot tolerate. A
 * non-versioned collection (no `versions.drafts`) ignores `drafts: true`
 * entirely, so this reads the same single row per document either way.
 * `args.collection`/`indexName`/`field` are runtime strings, so the
 * generic call below is cast — `VexCallbackApi.find`'s index/field types
 * are per-collection and can't be checked against a dynamic name.
 *
 * Call this from a field's `validate()` (see `fieldValidator`'s own
 * `@example` in `fields/baseTypes.ts`, which now delegates to this helper)
 * rather than hand-rolling the `ctx.db.query(...).withIndex(...)` scan.
 * Throwing IS the rejection mechanism: since `649cafa` a field's `validate()`
 * rejects by throwing rather than returning a message, and `validateFields`
 * catches whatever was thrown, attaches the field key, and re-throws one
 * normalized `ConvexError({ message, field })`. A plain `Error` is enough
 * here; a caller that wants structured detail (a code, the colliding
 * document's id) can catch and re-throw its own `ConvexError`, whose extra
 * data keys are preserved verbatim through that normalization.
 *
 * @typeParam TCollectionSlug - The collection slug being checked.
 * @param args - `{ vex, collection, indexName, field, value, excludeId? }`.
 * @returns Promise resolving when no collision exists.
 * @throws {Error} When a different canonical row already has `value` for `field`.
 * @example
 * ```ts
 * await assertUniqueAmongPublished({
 *   vex,
 *   collection: "pages",
 *   indexName: "by_slug",
 *   field: "slug",
 *   value: data.slug,
 *   excludeId: publishedId,
 * });
 * ```
 */
export async function assertUniqueAmongPublished<
  TCollectionSlug extends CollectionSlug = CollectionSlug,
>(args: AssertUniqueAmongPublishedArgs<TCollectionSlug>): Promise<void> {
  const rows = (await args.vex.find({
    collection: args.collection,
    withIndex: { name: args.indexName, range: (q: { eq: (field: string, value: string) => unknown }) => q.eq(args.field, args.value) },
    drafts: true,
    access: { bypass: true },
  } as never)) as unknown as Array<{ _id: unknown; vex_publishedId?: unknown }>;

  // `excludeId` excludes the document's OWN row two ways — one logical
  // document, one identity, regardless of which physical row a caller
  // happened to pass: a candidate whose OWN `_id` is `excludeId` (the
  // common case: re-publishing, or any update where the live row IS the
  // candidate), OR whose `vex_publishedId` POINTS AT `excludeId` (a
  // first-time publish's own soon-to-be-superseded draft is never a
  // candidate anyway under the widened scope above — this half only ever
  // matters for a linked draft that somehow matched, which the two-row
  // invariant says can only be THIS document's own draft, not
  // a different one, since `vex_publishedId` values are themselves unique
  // per the two-row model's "at most one draft per published row").
  const collision = rows.find(
    (doc) =>
      doc._id !== args.excludeId &&
      // Guarded: an `undefined` `excludeId` (no exclusion requested — a
      // brand-new `create`, or a validator that genuinely has nothing to
      // exclude) must never match a candidate whose OWN `vex_publishedId`
      // is ALSO merely absent (every published row, and every unlinked
      // draft) — `undefined !== undefined` is `false`, which would wrongly
      // exclude those candidates from the scan entirely.
      (args.excludeId === undefined || doc.vex_publishedId !== args.excludeId),
  );
  if (collision) {
    throw new Error(`Another document already uses "${args.field}": "${args.value}"`);
  }
}
