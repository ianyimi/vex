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
import type { VexVersionStatus } from "../../../versions";
import { CRUD_ACTIONS, DRAFT_ACTIONS, hasPermission } from "../../../access";
import { resolveAccessCall } from "../../../access/resolveAccessCall";
import { findCollectionConfig, stampCommitTsFields } from "../../../db/documents";
import { createVersion, removeVexFields, VERSION_STATUSES } from "../../../versions";
import { prepareEdit } from "../../../db/prepareEdit";

/**
 * Server-side args for `create`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 */
export interface CreateServerArgs<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
> extends GenericMutationServerParams<DataModel> {
  /** The collection slug to insert into. */
  collection: TCollectionSlug;
  /**
   * Field values for the new document. `_id` and `_creationTime` are
   * excluded — Convex assigns these automatically. A `null` value for an
   * optional, non-nullable field is treated as absent (not stored); a
   * `nullable` field stores the literal `null` instead.
   *
   * Passed through `v.any()` at the network boundary; CLI codegen validates
   * the shape against the Convex schema at build time.
   */
  data: Expand<
    BetterOmit<DocumentByName<DataModel, TableNamesInDataModel<DataModel>>, "_creationTime" | "_id">
  >;
  /**
   * Overrides `collection.versions.defaultStatus` for this one insert.
   * Ignored for a collection that doesn't declare `versions.drafts`. The
   * duplicate action passes `"draft"` here so a clone of a
   * `defaultStatus: "published"` collection's document still lands as a
   * draft.
   */
  status?: VexVersionStatus;
  /**
   * Skips every field's `validate()` hook for this write — schema/type
   * shape validation (required/min/max/etc., still enforced by Convex's own
   * schema) is unaffected. Server-only; never exposed on the network
   * `collectionsApi` mutation. For seeding/fixture code that must insert a
   * row a field's `validate()` would otherwise reject (e.g. a duplicate
   * slug fixture) — NEVER set this from a path that forwards user input.
   */
  skipValidation?: boolean;
}

/**
 * Inserts a document into a VexCMS collection and returns its ID.
 * Server-side only — call inside a Convex mutation handler.
 *
 * Import from `@vexcms/core/server`. Prefer `vexServerApi()`'s bound
 * `create`, which threads `config` for you — a raw call omitting it is a
 * type error.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 * @param args - `{ ctx, config, collection, data }`. `ctx` must be a mutation context.
 * @returns Promise resolving to the new document's ID, typed to its collection.
 * @example
 * ```ts
 * import { create } from "@vexcms/core/server";
 *
 * export const createPost = mutation({
 *   args: { data: v.any() },
 *   handler: (ctx, args) => create({ ctx, config, collection: "posts", data: args.data }),
 * });
 * ```
 */
export async function create<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
>(args: CreateServerArgs<DataModel, TCollectionSlug>): Promise<GenericId<TCollectionSlug>> {
  const collection = findCollectionConfig({ config: args.config, slug: args.collection });
  if (!collection) {
    throw new ConvexError(`No collection registered with slug "${args.collection}"`);
  }

  const { patch } = await prepareEdit<DataModel>({
    ctx: args.ctx,
    target: { kind: "collection", config: collection },
    config: args.config,
    access: args.access,
    auth: args.auth,
    action: CRUD_ACTIONS.create,
    changes: args.data,
    skipValidation: args.skipValidation,
  });

  const willPublishImmediately =
    !collection.versions.drafts ||
    (args.status ?? collection.versions.defaultStatus) === VERSION_STATUSES.published.key;
  const data = stampCommitTsFields({
    ctx: args.ctx,
    fields: collection.fields,
    data: patch,
    events: willPublishImmediately ? ["create", "publish"] : ["create"],
  });

  if (collection.versions.drafts) {
    const status = args.status ?? collection.versions.defaultStatus;
    const insertData = {
      ...data,
      vex_status: status,
      ...(status === VERSION_STATUSES.published.key ? { vex_publishedAt: Date.now() } : {}),
    };
    if (status === VERSION_STATUSES.draft.key) {
      const { access, action, resource } = resolveAccessCall({
        config: args.config,
        access: args.access,
        defaultAction: DRAFT_ACTIONS.saveDraft,
        resource: collection.slug,
      });
      if (access !== undefined) {
        hasPermission({
          access,
          user: args.auth?.user ?? null,
          organization: args.auth?.organization,
          resource,
          action,
          data: insertData,
          changes: args.data,
          throwOnDenied: true,
        });
      }
    }
    const id = await args.ctx.db.insert(args.collection, insertData as never);
    const version = await createVersion({
      ctx: args.ctx,
      collection: args.collection,
      documentId: id,
      status,
      snapshot: removeVexFields({ doc: data, fields: collection.fields }),
      publishedAt: insertData.vex_publishedAt,
    });
    await args.ctx.db.patch(id as never, { vex_activeVersion: version } as never);
    return id as GenericId<TCollectionSlug>;
  }

  const id = await args.ctx.db.insert(args.collection, data as never);
  return id as GenericId<TCollectionSlug>;
}
