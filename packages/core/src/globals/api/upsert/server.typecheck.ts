import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import type { GenericId } from "convex/values";

import { upsertGlobal } from "./server";
import type { VexConfig } from "../../../config";
import type { VexWriteResult } from "../../../db/staleWrite";

/**
 * Compile-time pin: `upsertGlobal()` resolves its id to the branded
 * `GenericId<"vex_globals">` (see {@link VexWriteResult}'s own doc comment
 * on why it, alone among the write ops, pins `TId`), not the unparameterized
 * `string` `update()`/`replace()`/`saveDraft()`/`publish()` return — a
 * caller gets a `vex_globals`-branded id back without a cast.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericMutationCtx<GenericDataModel>;
declare const config: VexConfig;

async function pin() {
  const result = await upsertGlobal({
    ctx,
    config,
    slug: "fake-slug" as never,
    data: { title: "x" },
  });

  const resultPin: VexWriteResult<GenericId<"vex_globals">> = result;
  void resultPin;

  const idPin: GenericId<"vex_globals"> = result.id;
  void idPin;

  const basePin: Record<string, string> = result.base;
  void basePin;
}
void pin;
