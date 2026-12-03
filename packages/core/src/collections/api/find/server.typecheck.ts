import type { GenericDataModel, GenericQueryCtx } from "convex/server";

import { find, findIterator } from "./server";
import type { VexConfig } from "../../../config";
import type { BoundFind, BoundFindIterator } from "../../../server";
import type { DocReturnItem } from "../types";

/**
 * Compile-time pin: `unique: true` resolves `find()` to `Promise<Doc | null>`
 * — not an array, and not a `PaginationResult` — on both the standalone
 * server op and the `vexServerApi()`-bound `find`. Also pins `unique`'s
 * mutual exclusion with `limit`/`paginationOpts` at the type level, on both
 * shapes: combining either is a compile error, never a silently-accepted
 * call that only fails at runtime.
 *
 * Pinned against `DocReturnItem<…>` itself (not a hand-written object
 * shape) so this holds whether or not `vex generate` has augmented
 * `GeneratedVexTypes` — see `../types`' display/assignability note for why
 * `find`'s own signature inlines the same type rather than naming it.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericQueryCtx<GenericDataModel>;
declare const config: VexConfig;
declare const boundFind: BoundFind<GenericDataModel>;

type PostDoc = DocReturnItem<"posts", Record<string, never>, 0>;

async function pin() {
  const standalone = await find({ ctx, config, collection: "posts", unique: true });
  /** Compile-time pin value — `standalone` is `Doc | null`, never an array. */
  const standalonePin: PostDoc | null = standalone;
  void standalonePin;
  // @ts-expect-error - `unique: true` never resolves to an array.
  const standaloneArrayPin: PostDoc[] = standalone;
  void standaloneArrayPin;

  const bound = await boundFind({ ctx, collection: "posts", unique: true });
  /** Compile-time pin value — `bound` is `Doc | null`, never an array. */
  const boundPin: PostDoc | null = bound;
  void boundPin;

  // @ts-expect-error - `unique` is mutually exclusive with `limit` on the standalone op.
  void find({ ctx, config, collection: "posts", unique: true, limit: 1 });
  // @ts-expect-error - `unique` is mutually exclusive with `paginationOpts` on the standalone op.
  void find({ ctx, config, collection: "posts", unique: true, paginationOpts: { numItems: 1, cursor: null } });
  // @ts-expect-error - `unique` is mutually exclusive with `limit` on the bound `find`.
  void boundFind({ ctx, collection: "posts", unique: true, limit: 1 });
  // @ts-expect-error - `unique` is mutually exclusive with `paginationOpts` on the bound `find`.
  void boundFind({ ctx, collection: "posts", unique: true, paginationOpts: { numItems: 1, cursor: null } });
}
void pin;

/**
 * Compile-time pin: `filter` accepts a callback typed against the
 * collection's own `FilterBuilder` (`q.eq`, `q.field`, …) and `findIterator`
 * returns `AsyncGenerator<Doc>` (never `Promise<Doc[]>`), rejecting
 * `limit`/`paginationOpts`/`unique`/`sort` at the type level on both the
 * standalone op and the bound `findIterator`.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const boundFindIterator: BoundFindIterator<GenericDataModel>;

async function pinFilterAndIterator() {
  void find({ ctx, config, collection: "posts", filter: (q) => q.eq(q.field("title"), q.field("slug")) });

  const stream = findIterator({ ctx, config, collection: "posts" });
  /** Compile-time pin value — `stream` is an `AsyncGenerator<Doc>`, never a `Promise`. */
  const streamPin: AsyncGenerator<PostDoc> = stream;
  void streamPin;
  for await (const doc of stream) {
    /** Compile-time pin value — each yielded value is `Doc`, not `Doc | null`/`Doc[]`. */
    const docPin: PostDoc = doc;
    void docPin;
  }

  // @ts-expect-error - `findIterator` rejects `limit`.
  void findIterator({ ctx, config, collection: "posts", limit: 1 });
  // @ts-expect-error - `findIterator` rejects `paginationOpts`.
  void findIterator({ ctx, config, collection: "posts", paginationOpts: { numItems: 1, cursor: null } });
  // @ts-expect-error - `findIterator` rejects `unique`.
  void findIterator({ ctx, config, collection: "posts", unique: true });
  // @ts-expect-error - `findIterator` rejects `sort`.
  void findIterator({ ctx, config, collection: "posts", sort: { field: "title", order: "asc" } });

  const boundStream = boundFindIterator({ ctx, collection: "posts" });
  const boundStreamPin: AsyncGenerator<PostDoc> = boundStream;
  void boundStreamPin;
  // @ts-expect-error - the bound `findIterator` rejects `limit` too.
  void boundFindIterator({ ctx, collection: "posts", limit: 1 });
}
void pinFilterAndIterator;
