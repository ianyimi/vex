import type { GenericDataModel, GenericMutationCtx } from "convex/server";

import { replace } from "./server";
import type { VexConfig } from "../../../config";
import type { VexWriteResult } from "../../../db/staleWrite";

/**
 * Compile-time pin: `replace()` resolves to the same {@link VexWriteResult}
 * shape `update()` does (`{ id: string, base: Record<string, string> }`),
 * not a bare `void`/`unknown` — a caller chains it into the same
 * stale-write/base-tracking flow either write op feeds, without a cast.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericMutationCtx<GenericDataModel>;
declare const config: VexConfig;

async function pin() {
  const result = await replace({
    ctx,
    config,
    collection: "posts",
    id: "fake-id" as never,
    data: { title: "x" },
  });

  const resultPin: VexWriteResult = result;
  void resultPin;

  const idPin: string = result.id;
  void idPin;

  const basePin: Record<string, string> = result.base;
  void basePin;
}
void pin;
