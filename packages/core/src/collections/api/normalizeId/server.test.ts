import { convexTest } from "convex-test";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "../../../db/test/convex/_generated/api";
import schema from "../../../db/test/convex/schema";
import { normalizeId } from "./server";

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("normalizeId (server)", () => {
  test("returns the id for a valid id in the given table", async () => {
    const t = convexTest(schema, modules);
    const result = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Solo", slug: "solo" });
      return normalizeId({ ctx, collection: "posts", id });
    });
    expect(result).not.toBeNull();
  });

  test("returns null for an id from a different table", async () => {
    const t = convexTest(schema, modules);
    const result = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const authorId = await ctx.db.insert("authors", { name: "Lena" });
      return normalizeId({ ctx, collection: "posts", id: authorId });
    });
    expect(result).toBeNull();
  });

  test("returns null for a malformed id string", async () => {
    const t = convexTest(schema, modules);
    const result = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      return normalizeId({ ctx, collection: "posts", id: "not-a-real-id" });
    });
    expect(result).toBeNull();
  });
});
