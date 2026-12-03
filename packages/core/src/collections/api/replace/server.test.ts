import { convexTest } from "convex-test";
import { ConvexError, CommitTsPlaceholder } from "convex/values";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "../../../db/test/convex/_generated/api";
import schema from "../../../db/test/convex/schema";
import type { VexConfig } from "../../../config";
import { replace } from "./server";
import type { AdminField } from "../../../fields";
import { checkbox, commitTs, defineCollection, text } from "../../../index";
import { VexAccessError } from "../../../access";

const postsResource = defineCollection({
  slug: "posts",
  fields: { title: text(), slug: text(), body: text(), featured: checkbox() },
});

const fixtureConfig = { collections: [postsResource] } as unknown as VexConfig;

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("replace (server)", () => {
  test("overwrites every specified field", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old", body: "Old body", featured: true });
      await replace({
        ctx,
        id,
        collection: "posts",
        config: fixtureConfig,
        data: { title: "New", slug: "new", body: "New body", featured: false },
      });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc?.slug).toBe("new");
      expect(doc?.body).toBe("New body");
      expect(doc?.featured).toBe(false);
    });
  });

  test("drops a declared field the stored document carries but data omits", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old", body: "Stale body", featured: true });
      await replace({
        ctx,
        id,
        collection: "posts",
        config: fixtureConfig,
        data: { title: "New", slug: "new" },
      });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc && "body" in doc).toBe(false);
      expect(doc && "featured" in doc).toBe(false);
    });
  });

  test("updates a document in a media collection", async () => {
    const t = convexTest(schema, modules);
    const mediaOnly = { collections: [], mediaCollections: [postsResource] } as unknown as VexConfig;
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await replace({ ctx, id, collection: "posts", config: mediaOnly, data: { title: "New", slug: "old" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
    });
  });

  test("throws for an unregistered collection", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await expect(
        replace({
          ctx,
          id,
          collection: "nope" as never,
          config: fixtureConfig,
          data: { title: "New" } as never,
        }),
      ).rejects.toThrow(/No collection registered/);
    });
  });

  test("throws when the document does not exist", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await ctx.db.delete(id);
      await expect(
        replace({ ctx, id, collection: "posts", config: fixtureConfig, data: { title: "New", slug: "old" } }),
      ).rejects.toThrow(/No document found/);
    });
  });
});

describe("replace (server) — access enforcement", () => {
  // The `update` permission action gates `replace` too (decision: mirror
  // `update`'s own rule, not a new `replace` action).
  test("evaluates a per-document rule against the stored doc, not the replacement, under the update action", async () => {
    const t = convexTest(schema, modules);
    const seen: unknown[] = [];
    const guarded = {
      collections: [postsResource],
      access: {
        enabled: true,
        roles: ["editor"],
        defaultPermissionMode: "allow",
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: {
            posts: {
              update: ({ data }: { data: { slug?: string } }) => {
                seen.push(data?.slug);
                return data?.slug === "editable";
              },
            },
          },
        },
      },
    } as unknown as VexConfig;
    const auth = { user: { roles: ["editor"] } };

    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const locked = await ctx.db.insert("posts", { title: "Locked", slug: "locked" });
      await expect(
        replace({
          ctx,
          id: locked,
          collection: "posts",
          config: guarded,
          auth,
          data: { title: "Hijacked", slug: "editable" },
        }),
      ).rejects.toThrow(VexAccessError);
      expect(seen).toContain("locked");
      expect((await ctx.db.get(locked))?.title).toBe("Locked");
    });
  });
});

describe("replace (server) — validation", () => {
  test("rejects a replacement missing a required field", async () => {
    const required = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text(), body: text() },
    });
    const requiredConfig = { collections: [required] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await expect(
        replace({ ctx, id, collection: "posts", config: requiredConfig, data: { slug: "old2" } as never }),
      ).rejects.toThrow(ConvexError);
      expect((await ctx.db.get(id))?.title).toBe("Old");
    });
  });

  test("skipValidation bypasses a field's own validate() hook", async () => {
    const validated = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text({
          validate: ({ value }) => {
            if (value === "taken") throw new Error("That slug is taken");
          },
        }),
      },
    });
    const validatedConfig = { collections: [validated] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await replace({
        ctx,
        id,
        collection: "posts",
        config: validatedConfig,
        data: { title: "New", slug: "taken" },
        skipValidation: true,
      });
      expect((await ctx.db.get(id))?.slug).toBe("taken");
    });
  });
});

describe("replace (server) — commitTs on-policy", () => {
  test("stamps the default ('save') commitTs policy, not an on: 'publish' field", async () => {
    const config = {
      collections: [
        defineCollection({
          slug: "posts",
          fields: {
            title: text(),
            slug: text(),
            updatedAt: commitTs({ meta: { locked: true } }),
            publishedAt: commitTs({ on: "publish", meta: { locked: true } }),
          } as Record<string, AdminField>,
        }),
      ],
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hello", slug: "hello" }),
    );
    await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      replace({ ctx, config, collection: "posts", id, data: { title: "Hello 2", slug: "hello" } }),
    );
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id));
    expect(doc?.updatedAt).toBeInstanceOf(CommitTsPlaceholder);
    expect(doc?.publishedAt).toBeUndefined();
  });
});

describe("replace (server) — commitTs pre-stamped publish value", () => {
  test("a pre-stamped on: 'publish' commitTs value survives replace when omitted from data", async () => {
    const config = {
      collections: [
        defineCollection({
          slug: "posts",
          fields: {
            title: text(),
            slug: text(),
            updatedAt: commitTs({ on: "publish", meta: { locked: true } }),
          } as Record<string, AdminField>,
        }),
      ],
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const docId = await ctx.db.insert("posts", { title: "Hello", slug: "hello" });
      await ctx.db.patch(docId, { updatedAt: ctx.db.vars.commitTs as never });
      return docId;
    });
    const stamped = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id));
    expect(stamped?.updatedAt).toBeDefined();

    await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      replace({ ctx, config, collection: "posts", id, data: { title: "Hello 2", slug: "hello" } }),
    );
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id));
    expect(doc?.updatedAt).toBe(stamped?.updatedAt);
  });
});

describe("replace (server) — versioned collection", () => {
  const versionedPosts = defineCollection({
    slug: "posts",
    fields: { title: text(), slug: text(), featured: checkbox() },
    versions: { drafts: true },
  });
  const versionedConfig = { collections: [versionedPosts] } as unknown as VexConfig;

  test("writes the published row directly and records a published history row", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", {
        title: "Old",
        slug: "old",
        featured: true,
        vex_status: "published",
        vex_publishedAt: 1700000000000,
      });
      await replace({ ctx, id, collection: "posts", config: versionedConfig, data: { title: "New", slug: "old" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc?.vex_status).toBe("published");
      expect(doc && "featured" in doc).toBe(false);

      const [version] = await ctx.db.query("vex_versions").collect();
      expect(version?.status).toBe("published");
      expect(version?.documentId).toBe(id);
      expect(version?.publishedAt).toBe(1700000000000);
      expect(version?.snapshot).toMatchObject({ title: "New", slug: "old" });
      expect(version?.snapshot).not.toHaveProperty("featured");
    });
  });

  test("a beforeChange hook that rebuilds the doc without vex fields never drops vex_status", async () => {
    const config = {
      collections: [
        defineCollection({
          slug: "posts",
          fields: { title: text(), slug: text(), featured: checkbox() },
          versions: { drafts: true },
          hooks: {
            beforeChange: ({ doc }) =>
              ({ title: doc.title, slug: doc.slug, featured: doc.featured }) as never,
          },
        }),
      ],
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", {
        title: "Old",
        slug: "old",
        featured: true,
        vex_status: "published",
        vex_publishedAt: 1700000000000,
      });
      await replace({ ctx, id, collection: "posts", config, data: { title: "New", slug: "old" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc?.vex_status).toBe("published");
      expect(doc?.vex_publishedAt).toBe(1700000000000);
    });
  });

  test("rejects a draft-row id, telling the caller to use versions.saveDraft", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const publishedId = await ctx.db.insert("posts", { title: "Live", slug: "live", vex_status: "published" });
      const draftId = await ctx.db.insert("posts", {
        title: "Live draft",
        slug: "live",
        vex_status: "draft",
        vex_publishedId: publishedId,
      });
      await expect(
        replace({
          ctx,
          id: draftId,
          collection: "posts",
          config: versionedConfig,
          data: { title: "Edited", slug: "live" },
        }),
      ).rejects.toThrow(/versions\.saveDraft/);
      expect((await ctx.db.get(draftId))?.title).toBe("Live draft");
    });
  });
});
