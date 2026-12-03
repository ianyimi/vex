import { convexTest } from "convex-test";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import type { VexConfig } from "../config";
import { createVexCallbackApi } from "../server";
import * as _generatedApi from "../db/test/convex/_generated/api";
import schema from "../db/test/convex/schema";
import { assertUniqueAmongPublished } from "./assertUniqueAmongPublished";

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

function makeConfig(versioned: boolean): VexConfig {
  return {
    collections: [
      {
        slug: "posts",
        fields: { title: { type: "text" }, slug: { type: "text", index: "by_slug" } },
        labels: { singular: "Post", plural: "Posts" },
        admin: { useAsTitle: "title" },
        ...(versioned ? { versions: { drafts: true } } : {}),
      },
    ],
    globals: [],
  } as unknown as VexConfig;
}

describe("assertUniqueAmongPublished", () => {
  test("throws on create (no excludeId) when a published row already has the value", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", {
        title: "Existing",
        slug: "taken",
        vex_status: "published",
      });
      await expect(
        assertUniqueAmongPublished({
          // `assertUniqueAmongPublished` takes `VexCallbackApi` — build one
          // via `createVexCallbackApi` the same way a real caller (a
          // field's `validate()`) already has one. `as never`: convex-test's
          // own generic ctx, same cast this repo's other fixed-ctx tests
          // already use (see `livePreview/api/resolve/server.test.ts`,
          // `callbackApi.test.ts`).
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "taken",
        }),
      ).rejects.toThrow();
    });
  });

  test("throws when a DIFFERENT document's published row already has the value", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", {
        title: "First",
        slug: "hello",
        vex_status: "published",
      });
      const second = await ctx.db.insert("posts", {
        title: "Second",
        slug: "world",
        vex_status: "published",
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "hello",
          excludeId: second,
        }),
      ).rejects.toThrow();
    });
  });

  test("does not throw when editing a published document with its own unchanged slug", async () => {
    // The exact bug design-review.md §3.2 describes: a draft sharing its
    // published parent's slug must not make the parent collide with itself.
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const published = await ctx.db.insert("posts", {
        title: "Post",
        slug: "hello",
        vex_status: "published",
      });
      await ctx.db.insert("posts", {
        title: "Post (edited)",
        slug: "hello",
        vex_status: "draft",
        vex_publishedId: published,
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "hello",
          excludeId: published,
        }),
      ).resolves.toBeUndefined();
    });
  });

  test("ignores another document's not-yet-published draft sharing the checked value", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const publishedA = await ctx.db.insert("posts", {
        title: "A",
        slug: "post-a",
        vex_status: "published",
      });
      const publishedB = await ctx.db.insert("posts", {
        title: "B",
        slug: "post-b",
        vex_status: "published",
      });
      // B has an in-progress draft that ALSO wants "post-a" — but hasn't
      // published, so it must never block A from keeping its own slug.
      await ctx.db.insert("posts", {
        title: "B (edited)",
        slug: "post-a",
        vex_status: "draft",
        vex_publishedId: publishedB,
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "post-a",
          excludeId: publishedA,
        }),
      ).resolves.toBeUndefined();
    });
  });

  test("degrades to a plain no-collision check on a non-versioned collection (vex_status never set)", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const first = await ctx.db.insert("posts", {
        title: "Only",
        slug: "solo",
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(false) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "solo",
          excludeId: first,
        }),
      ).resolves.toBeUndefined();

      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(false) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "solo",
        }),
      ).rejects.toThrow();
    });
  });

  test("an unlinked draft-only row, excluded by its own id, checks cleanly against itself", async () => {
    // Option A's `create` on a `versions.defaultStatus: "draft"` collection —
    // `vex_status: "draft"` with no `vex_publishedId`. Under the widened,
    // Fix D scope an unlinked draft-only row IS now a candidate (unlike
    // before, when a draft row was never a candidate regardless of id), so
    // re-validating its own unchanged value must pass its own `_id` as
    // `excludeId` to avoid colliding with itself.
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const draftOnlyId = await ctx.db.insert("posts", {
        title: "New page (unpublished)",
        slug: "never-published",
        vex_status: "draft",
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "never-published",
          excludeId: draftOnlyId,
        }),
      ).resolves.toBeUndefined();
    });
  });

  test("an unlinked draft-only row collides with ANOTHER unlinked draft-only row sharing the same value (Fix D)", async () => {
    // The exact gap "Duplicate" hit: cloning a published document (forced
    // to vex_status: "draft") keeps the source's slug verbatim, with no
    // published counterpart of its own yet — the narrower, published-only
    // scope let two such clones share a slug silently. Widened scope
    // catches it: no excludeId, so the create of the SECOND clone collides
    // with the first.
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", {
        title: "new post title",
        slug: "post1",
        vex_status: "draft",
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "post1",
        }),
      ).rejects.toThrow();
    });
  });

  test("a draft-only row still collides with a DIFFERENT document's published value", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", {
        title: "Existing",
        slug: "taken",
        vex_status: "published",
      });
      // An unrelated draft-only row also wants "taken" — still a real
      // collision with the already-published document, no excludeId to
      // exempt it with.
      await ctx.db.insert("posts", {
        title: "New page (unpublished)",
        slug: "taken",
        vex_status: "draft",
      });
      await expect(
        assertUniqueAmongPublished({
          vex: createVexCallbackApi({ ctx: ctx as never, config: makeConfig(true) }),
          collection: "posts",
          indexName: "by_slug",
          field: "slug",
          value: "taken",
        }),
      ).rejects.toThrow();
    });
  });
});
