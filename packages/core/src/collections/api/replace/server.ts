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
import { ADMIN_FIELDS } from "../../../fields";
import { prepareEdit } from "../../../db/prepareEdit";
import { findCollectionConfig, stampCommitTsFields } from "../../../db/documents";
import { TDocument } from "../../../documents/types";
import { createVersion, removeVexFields, VERSION_STATUSES, VERSION_SYSTEM_FIELDS } from "../../../versions";
import { fingerprintWrittenFields, type VexWriteResult } from "../../../db/staleWrite";

/**
 * Server-side args for `replace`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam TCollectionSlug - Collection slug, recovered from the `Id` brand.
 */
export interface ReplaceServerArgs<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
> extends GenericMutationServerParams<DataModel> {
  /** The collection slug to overwrite this document. */
  collection: TCollectionSlug;
  /** The document ID to overwrite. */
  id: GenericId<TCollectionSlug>;
  /**
   * The document's new, complete field values. Unlike `update`'s `data`
   * (merged onto the stored document — an omitted key is left untouched),
   * every declared field the stored document carries but `data` omits is
   * REMOVED, exactly like Convex's own `ctx.db.replace` — `data` is the
   * document's next content in full, not a delta. Convex system fields
   * (`_id`, `_creationTime`) and vex's own bookkeeping fields
   * (`vex_status`, `vex_publishedAt`, `vex_publishedId`,
   * `vex_activeVersion`) are never affected either way — only keys
   * declared in the collection's own `fields` map participate.
   */
  data: Expand<
    BetterOmit<DocumentByName<DataModel, TableNamesInDataModel<DataModel>>, "_creationTime" | "_id">
  >;
  /**
   * Skips every field's `validate()` hook for this write — schema/type
   * checks and `required` still run. For a trusted, already-validated
   * payload (a migration script, a restore from a known-good snapshot).
   */
  skipValidation?: boolean;
}

/**
 * Overwrites a document's entire content by its `Id<TCollectionSlug>` —
 * Convex's own `ctx.db.replace` semantics, run through the same pipeline as
 * `update` (the `update` permission action, field validation, the
 * collection's `beforeChange` hook, `commitTs` stamping). A declared field
 * the stored document carries but `data` omits is unset, not left alone —
 * see {@link ReplaceServerArgs.data}. Server-side only.
 *
 * Import from `@vexcms/core/server`. Prefer `vexServerApi()`'s bound
 * `replace`, which threads `config` for you — a raw call omitting it is a
 * type error.
 *
 * A versioned collection's (`versions.drafts`) draft row cannot be replaced
 * directly — same rule `update` enforces — and a successful replace of a
 * published row records a new published history version, exactly like
 * `update`. There is no network (`api.vex.*`) twin: a whole-document
 * overwrite from an untrusted client is unsafe to expose generically
 * (every field the client happens to omit silently unsets it), unlike
 * `update`'s intentionally partial patch.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 * @param args - `{ ctx, config, id, data, skipValidation? }`. `ctx` must be a mutation context.
 * @returns The document's `_id` and the stored-value fingerprints for every key of `data`.
 * @example
 * ```ts
 * import { replace } from "@vexcms/core/server";
 *
 * export const restorePost = mutation({
 *   args: { id: v.id("posts"), data: v.any() },
 *   handler: (ctx, args) => replace({ ctx, config, id: args.id, data: args.data }),
 * });
 * ```
 */
export async function replace<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
>(args: ReplaceServerArgs<DataModel, TCollectionSlug>): Promise<VexWriteResult> {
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

  const incomingData = args.data as Record<string, unknown>;
  const clearedFields: Record<string, undefined> = {};
  for (const key of Object.keys(doc as Record<string, unknown>)) {
    if (
      key in collection.fields &&
      collection.fields[key].type !== ADMIN_FIELDS.commitTs.type &&
      !(key in incomingData)
    ) {
      clearedFields[key] = undefined;
    }
  }
  const changes = { ...clearedFields, ...incomingData } as Partial<TDocument>;

  const versionFieldSlugs: readonly string[] = Object.values(VERSION_SYSTEM_FIELDS).map((field) => field.slug);
  const storedVexFields: Record<string, unknown> = {};
  const storedDocForEdit: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc as Record<string, unknown>)) {
    if (versionFieldSlugs.includes(key)) storedVexFields[key] = value;
    else storedDocForEdit[key] = value;
  }

  const { patch, transformedFields } = await prepareEdit({
    ctx: args.ctx,
    config: args.config,
    target: { kind: "collection", config: collection },
    action: CRUD_ACTIONS.update,
    access: args.access,
    auth: args.auth,
    storedDoc: storedDocForEdit as TDocument,
    docId: args.id as string,
    changes,
    partial: false,
    validateKeys: "all",
    skipValidation: args.skipValidation,
  });

  const data = stampCommitTsFields({
    ctx: args.ctx,
    fields: collection.fields,
    data: { ...patch, ...storedVexFields },
    events: ["update"],
  });
  await args.ctx.db.replace(args.id, data as never);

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
      keys: Object.keys(incomingData),
    }),
  };
}
