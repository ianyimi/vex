import { convexTest } from "convex-test";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "../../../db/test/convex/_generated/api";
import schema from "../../../db/test/convex/schema";
import { find, get } from "./server";

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("system.get", () => {
  test("reads a _storage row by id", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const storageId = await ctx.storage.store(new Blob(["hello"], { type: "text/plain" }));
      const row = await get({ ctx, table: "_storage", id: storageId });
      expect(row?._id).toBe(storageId);
      expect(row?.size).toBe(5);
    });
  });

  test("returns null when no document exists for the given id", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const storageId = await ctx.storage.store(new Blob(["bye"]));
      await ctx.storage.delete(storageId);
      const row = await get({ ctx, table: "_storage", id: storageId });
      expect(row).toBeNull();
    });
  });
});

describe("system.find", () => {
  test("collects every row by default", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.storage.store(new Blob(["a"]));
      await ctx.storage.store(new Blob(["bb"]));
      const rows = await find({ ctx, table: "_storage" });
      expect(rows).toHaveLength(2);
    });
  });

  test("limit caps the number of rows returned", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.storage.store(new Blob(["a"]));
      await ctx.storage.store(new Blob(["bb"]));
      await ctx.storage.store(new Blob(["ccc"]));
      const rows = await find({ ctx, table: "_storage", limit: 2 });
      expect(rows).toHaveLength(2);
    });
  });

  test("limit: 0 means return everything, matching collection find's '0 = all' convention", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.storage.store(new Blob(["a"]));
      await ctx.storage.store(new Blob(["bb"]));
      await ctx.storage.store(new Blob(["ccc"]));
      const rows = await find({ ctx, table: "_storage", limit: 0 });
      expect(rows).toHaveLength(3);
    });
  });

  test("order: 'desc' reverses insertion order", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const first = await ctx.storage.store(new Blob(["a"]));
      const second = await ctx.storage.store(new Blob(["bb"]));
      const rows = await find({ ctx, table: "_storage", order: "desc" });
      expect(rows.map((row) => row._id)).toEqual([second, first]);
    });
  });

  test("first returns the first matching row, or null when none exist", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const row = await find({ ctx, table: "_storage", first: true });
      expect(row).toBeNull();
      const id = await ctx.storage.store(new Blob(["a"]));
      const found = await find({ ctx, table: "_storage", first: true });
      expect(found?._id).toBe(id);
    });
  });

  test("unique returns the single matching row, or null when none exist", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      expect(await find({ ctx, table: "_storage", unique: true })).toBeNull();
      const id = await ctx.storage.store(new Blob(["a"]));
      const found = await find({ ctx, table: "_storage", unique: true });
      expect(found?._id).toBe(id);
    });
  });

  test("unique throws when more than one row matches", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.storage.store(new Blob(["a"]));
      await ctx.storage.store(new Blob(["bb"]));
      await expect(find({ ctx, table: "_storage", unique: true })).rejects.toThrow();
    });
  });

  test("withIndex queries by_creation_time without throwing", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.storage.store(new Blob(["a"]));
      const rows = await find({
        ctx,
        table: "_storage",
        withIndex: { name: "by_creation_time" },
      });
      expect(rows.map((row) => row._id)).toContain(id);
    });
  });

  test("reads the _scheduled_functions system table", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const rows = await find({ ctx, table: "_scheduled_functions" });
      expect(rows).toEqual([]);
    });
  });
});
