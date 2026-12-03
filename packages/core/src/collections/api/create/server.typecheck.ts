import type { GenericId } from "convex/values";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";

import { create } from "./server";
import type { VexConfig } from "../../../config";

/**
 * Compile-time pin: `create()` resolves to `Promise<GenericId<TCollectionSlug>>`
 * — the branded id of the collection it inserted into — not a bare `string`.
 * Before this pin, callers (e.g. `apps/www/src/testing/createConvexTest.ts`,
 * `apps/www/convex/readOnlyAccess.test.ts`) had to cast the result through
 * `normalizeId`/`as` to recover an `Id<"...">` for a later `ctx.db.get`/`.patch`.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericMutationCtx<GenericDataModel>;
declare const config: VexConfig;

async function pin() {
  const id = await create({ ctx, config, collection: "posts", data: { title: "x" } });

  /** Compile-time pin value — `id` is a branded `Id<"posts">`, not `string`. */
  const idPin: GenericId<"posts"> = id;
  void idPin;

  // @ts-expect-error - a bare `string` is not assignable to the branded `GenericId<"posts">`.
  const stringPin: GenericId<"posts"> = "not-an-id";
  void stringPin;
}
void pin;
