import type { GenericId } from "convex/values";

import type { VexCallbackApi } from "./server";
import type { DocReturnItem } from "./collections/api/types";

/**
 * Compile-time pin: {@link VexCallbackApi} — the API every lifecycle hook
 * receives as `vex` — mirrors the bound server API's read-side overloads.
 * `find`/`search` resolve to `Doc | null` under `unique: true`, never an
 * array or a `PaginationResult`; `findIterator` returns `AsyncGenerator<Doc>`;
 * `normalizeId` and `system.get`/`system.find` are present and read-only
 * (no `create`/`update`/`remove`/`system` write on this type at all).
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const vex: VexCallbackApi;

type PostDoc = DocReturnItem<"posts", Record<string, never>, 0>;

async function pin() {
  const unique = await vex.find({ collection: "posts", unique: true });
  const uniquePin: PostDoc | null = unique;
  void uniquePin;
  // @ts-expect-error - `unique: true` never resolves to an array.
  const uniqueArrayPin: PostDoc[] = unique;
  void uniqueArrayPin;

  const searchUnique = await vex.search({
    collection: "posts",
    searchIndexName: "search_title",
    searchField: "title",
    query: "x",
    unique: true,
  });
  const searchUniquePin: PostDoc | null = searchUnique;
  void searchUniquePin;

  // @ts-expect-error - `unique` is mutually exclusive with `limit`.
  void vex.find({ collection: "posts", unique: true, limit: 1 });

  const stream = vex.findIterator({ collection: "posts" });
  const streamPin: AsyncGenerator<PostDoc> = stream;
  void streamPin;

  const id: GenericId<"posts"> | null = vex.normalizeId({ collection: "posts", id: "x" });
  void id;

  // `VexCallbackApi` never exposes a write — this file only type-checks
  // reads, so asserting a missing member is the pin: the property access
  // itself is the compile-time failure if `create` is ever added back.
  // @ts-expect-error - `VexCallbackApi` is read-only; it has no `create`.
  void vex.create;
}
void pin;
