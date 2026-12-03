import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import type { GenericId } from "convex/values";

import { find, get } from "./server";

/**
 * Compile-time pin: `system.get`/`system.find` resolve to the REAL
 * `_storage` row shape Convex's own `SystemDataModel` declares
 * (`sha256`/`size`/`contentType`, plus `_id`/`_creationTime`) — not
 * `unknown`/`any` — and `find`'s return narrows on `first`/`unique`
 * (`doc | null`) vs. the plain array default, mirroring `ctx.db.system`
 * itself with no cast at the call site.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
declare const ctx: GenericMutationCtx<GenericDataModel>;
declare const storageId: GenericId<"_storage">;

async function pin() {
  const row = await get({ ctx, table: "_storage", id: storageId });
  if (row) {
    const sha256Pin: string = row.sha256;
    void sha256Pin;
    const sizePin: number = row.size;
    void sizePin;
  }

  const rows = await find({ ctx, table: "_storage" });
  const rowsPin: { sha256: string; size: number }[] = rows;
  void rowsPin;

  const unique = await find({ ctx, table: "_storage", unique: true });
  const uniquePin: { sha256: string; size: number } | null = unique;
  void uniquePin;

  const first = await find({ ctx, table: "_storage", first: true });
  const firstPin: { sha256: string; size: number } | null = first;
  void firstPin;
}
void pin;
