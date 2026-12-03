import type {
  BetterOmit,
  DocumentByName,
  Expand,
  GenericDataModel,
  TableNamesInDataModel,
} from "convex/server";
import { ConvexError, type GenericId } from "convex/values";

import type { CollectionSlug } from "../../../types/generated";
import type { GenericMutationServerParams } from "../types";
import { CRUD_ACTIONS } from "../../../access";
import { prepareEdit } from "../../../db/prepareEdit";
import { findCollectionConfig, stampCommitTsFields } from "../../../db/documents";
import { TDocument } from "../../../documents/types";
import { createVersion, removeVexFields, VERSION_STATUSES } from "../../../versions";
import {
  assertFreshBase,
  readableBase,
  fieldsSetByPatch,
  fingerprintWrittenFields,
  type VexWriteBase,
  type VexWriteResult,
} from "../../../db/staleWrite";

/**
 * Server-side args for `update`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam TCollectionSlug - Collection slug, recovered from the `Id` brand.
 */
export interface UpdateServerArgs<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
> extends GenericMutationServerParams<DataModel> {
  /** The collection slug to patch this document. */
  collection: TCollectionSlug;
  /** The document ID to patch. */
  id: GenericId<TCollectionSlug>;
  /**
   * Partial field values to merge into the document. Only the keys present
   * here are written; an omitted key is left unchanged. `_id` and
   * `_creationTime` are excluded — Convex manages them. A key set to
   * `undefined` unsets the field — same as Convex's own `ctx.db.patch` —
   * regardless of `nullable`; a `null` value unsets only an optional,
   * non-nullable field, and is stored literally on a `nullable` field
   * instead.
   *
   * Passed through `v.any()` at the network boundary; CLI codegen validates
   * the shape against the Convex schema at build time. The network
   * mutation (`api.vex.update`) still only carries `null` for an unset —
   * JSON has no `undefined` — so a network caller keeps using `null`;
   * `undefined` is for a direct, same-process `update()` call.
   */
  data: Partial<
    Expand<
      BetterOmit<
        DocumentByName<DataModel, TableNamesInDataModel<DataModel>>,
        "_creationTime" | "_id"
      >
    >
  >;
  /**
   * Fingerprints of the values this edit started from (`fingerprintValue`),
   * per field key. When set, the update is rejected with a `STALE_WRITE`
   * `VexError` if another write changed one of those fields since; omit it
   * to skip the check (last write wins).
   */
  base?: VexWriteBase;
  /**
   * Skips every field's `validate()` hook for this write — schema/type
   * shape validation is unaffected. Server-only; never exposed on the
   * network `collectionsApi` mutation. For seeding/fixture code only —
   * never set from a path that forwards user input.
   */
  skipValidation?: boolean;
}

/**
 * Patches a document by its `Id<TCollectionSlug>`. Only specified fields are updated;
 * unspecified fields are left unchanged. Server-side only.
 *
 * Import from `@vexcms/core/server`. Prefer `vexServerApi()`'s bound
 * `update`, which threads `config` for you — a raw call omitting it is a
 * type error.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 * @param args - `{ ctx, config, id, data, base? }`. `ctx` must be a mutation context.
 * @returns The document's `_id` and the stored-value fingerprints for every
 *   key of `data` — the `base` for the caller's next update.
 * @throws {VexError} `code: "STALE_WRITE"` when `base` is stale for a field this update changes.
 * @example
 * ```ts
 * import { update } from "@vexcms/core/server";
 *
 * export const updatePost = mutation({
 *   args: { id: v.id("posts"), data: v.any() },
 *   handler: (ctx, args) => update({ ctx, config, id: args.id, data: args.data }),
 * });
 * ```
 */
export async function update<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
>(args: UpdateServerArgs<DataModel, TCollectionSlug>): Promise<VexWriteResult> {
  // Media collections (`config.mediaCollections`) are edited through the same
  // mutation as every other collection — the admin edit view for an image calls
  // `vex:update` — so `findCollectionConfig` searches both lists.
  const collection = findCollectionConfig({ config: args.config, slug: args.collection });
  if (!collection) {
    throw new ConvexError(`No collection registered with slug "${args.collection}"`);
  }

  const doc = await args.ctx.db.get(args.id);
  if (doc === null) {
    throw new ConvexError(`No document found for id "${args.id}" in collection "${args.collection}"`);
  }
  if (
    collection.versions.drafts &&
    (doc as TDocument).vex_status === VERSION_STATUSES.draft.key
  ) {
    throw new ConvexError(
      `Document "${args.id}" in collection "${args.collection}" is a draft row — use versions.saveDraft to edit it`,
    );
  }

  const { patch, transformedFields } = await prepareEdit({
    ctx: args.ctx,
    config: args.config,
    target: { kind: "collection", config: collection },
    action: CRUD_ACTIONS.update,
    access: args.access,
    auth: args.auth,
    storedDoc: doc as TDocument,
    docId: args.id as string,
    changes: args.data as Partial<TDocument>,
    partial: true,
    validateKeys: "changed",
    skipValidation: args.skipValidation,
  });

  assertFreshBase({
    fields: collection.fields,
    stored: doc as Record<string, unknown>,
    next: fieldsSetByPatch({ keys: Object.keys(args.data), resolved: transformedFields }),
    base: readableBase({
      config: args.config,
      access: args.access,
      auth: args.auth,
      resource: collection.slug,
      readAction: CRUD_ACTIONS.read,
      stored: doc as Record<string, unknown>,
      base: args.base,
    }),
    documentId: String(args.id),
  });

  const data = stampCommitTsFields({
    ctx: args.ctx,
    fields: collection.fields,
    data: patch,
    events: ["update"],
  });
  await args.ctx.db.patch(args.id, data as never);

  if (collection.versions.drafts) {
    await createVersion({
      ctx: args.ctx,
      collection: args.collection,
      documentId: String(args.id),
      status: VERSION_STATUSES.published.key,
      snapshot: removeVexFields({ doc: transformedFields, fields: collection.fields }),
      publishedAt: (doc as TDocument | null)?.vex_publishedAt as number | undefined,
    });
  }

  return {
    id: String(args.id),
    base: fingerprintWrittenFields({
      fields: collection.fields,
      doc: transformedFields,
      keys: Object.keys(args.data),
    }),
  };
}
