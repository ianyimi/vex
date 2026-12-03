import type { GenericDataModel, GenericQueryCtx } from "convex/server";

import { search } from "./server";
import type { VexConfig } from "../../../config";
import type { BoundSearch } from "../../../server";
import type { DocReturnItem } from "../types";

/**
 * Compile-time pin: `unique: true` resolves `search()` to `Promise<Doc |
 * null>` — not an array, and not a `PaginationResult` — on both the
 * standalone server op and the `vexServerApi()`-bound `search`. Also pins
 * `unique`'s mutual exclusion with `limit`/`paginationOpts` at the type
 * level, on both shapes, and that `filter` accepts a callback typed
 * against the collection's own `FilterBuilder`. @see
 * `find/server.typecheck.ts` for the identical `find` pins this mirrors.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericQueryCtx<GenericDataModel>;
declare const config: VexConfig;
declare const boundSearch: BoundSearch<GenericDataModel>;

type PostDoc = DocReturnItem<"posts", Record<string, never>, 0>;

async function pin() {
  const standalone = await search({
    ctx,
    config,
    collection: "posts",
    query: "hello",
    searchIndexName: "search_title",
    unique: true,
  });
  /** Compile-time pin value — `standalone` is `Doc | null`, never an array. */
  const standalonePin: PostDoc | null = standalone;
  void standalonePin;
  // @ts-expect-error - `unique: true` never resolves to an array.
  const standaloneArrayPin: PostDoc[] = standalone;
  void standaloneArrayPin;

  const bound = await boundSearch({
    ctx,
    collection: "posts",
    query: "hello",
    searchIndexName: "search_title",
    unique: true,
  });
  /** Compile-time pin value — `bound` is `Doc | null`, never an array. */
  const boundPin: PostDoc | null = bound;
  void boundPin;

  // @ts-expect-error - `unique` is mutually exclusive with `limit` on the standalone op.
  void search({ ctx, config, collection: "posts", query: "hello", searchIndexName: "search_title", unique: true, limit: 1 });
  // @ts-expect-error - `unique` is mutually exclusive with `paginationOpts` on the standalone op.
  void search({ ctx, config, collection: "posts", query: "hello", searchIndexName: "search_title", unique: true, paginationOpts: { numItems: 1, cursor: null } });
  // @ts-expect-error - `unique` is mutually exclusive with `limit` on the bound `search`.
  void boundSearch({ ctx, collection: "posts", query: "hello", searchIndexName: "search_title", unique: true, limit: 1 });
  // @ts-expect-error - `unique` is mutually exclusive with `paginationOpts` on the bound `search`.
  void boundSearch({ ctx, collection: "posts", query: "hello", searchIndexName: "search_title", unique: true, paginationOpts: { numItems: 1, cursor: null } });

  // `searchField` is optional — defaults from the collection's own declared searchIndex.
  void search({ ctx, config, collection: "posts", query: "hello", searchIndexName: "search_title" });

  // `filter` accepts a callback typed against the collection's own `FilterBuilder`.
  void search({
    ctx,
    config,
    collection: "posts",
    query: "hello",
    searchIndexName: "search_title",
    filter: (q) => q.eq(q.field("title"), q.field("slug")),
  });
}
void pin;
