import type { GenericDataModel, GenericQueryCtx, GenericMutationCtx } from "convex/server";
import type { GenericId } from "convex/values";

import type { CollectionSlug } from "../../../types/generated";

/**
 * Args for `normalizeId`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 */
export interface NormalizeIdServerArgs<
  DataModel extends GenericDataModel,
  TCollectionSlug extends CollectionSlug,
> {
  /** Discriminator: server args MUST supply a Convex query or mutation context. */
  ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;
  /** The collection slug the id is expected to belong to. */
  collection: TCollectionSlug;
  /** The untrusted string to validate as an `Id<TCollectionSlug>`. */
  id: string;
}

/**
 * Validates that an untrusted string is a well-formed `Id<TCollectionSlug>`
 * belonging to `collection`'s table, without fetching the document.
 *
 * Thin wrapper over `ctx.db.normalizeId` — exists so collection code never
 * calls `ctx.db` directly (see {@link vexServerApi}'s bound `normalizeId`),
 * keeping every document access routed through the server API.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam TCollectionSlug - Collection slug.
 * @param args - `{ ctx, collection, id }`.
 * @returns The branded `Id<TCollectionSlug>`, or `null` if `id` is not a
 *   valid id for `collection`'s table.
 * @example
 * ```ts
 * import { normalizeId } from "@vexcms/core/server";
 *
 * const id = normalizeId({ ctx, collection: "images", id: args.id });
 * if (!id) return null;
 * ```
 */
export function normalizeId<DataModel extends GenericDataModel, TCollectionSlug extends CollectionSlug>(
  args: NormalizeIdServerArgs<DataModel, TCollectionSlug>,
): GenericId<TCollectionSlug> | null {
  return args.ctx.db.normalizeId(args.collection, args.id);
}
