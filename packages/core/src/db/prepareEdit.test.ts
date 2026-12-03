import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "./test/convex/_generated/api";
import schema from "./test/convex/schema";
import { CRUD_ACTIONS, VexAccessError } from "../access";
import { defineAccess } from "../access/config";
import { defineCollection, defineGlobal, text, checkbox, array, group, select, blocks, defineBlock, variant, keyValue } from "../index";
import type { VexConfig } from "../config";
import { prepareEdit } from "./prepareEdit";

const posts = defineCollection({
  slug: "posts",
  fields: { title: text({ required: true }), slug: text() },
});

const fixtureConfig = { collections: [posts] } as unknown as VexConfig;

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("prepareEdit", () => {
  test("merges storedDoc with incoming, producing the full document in transformedFields", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { slug: "changed" },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields).toMatchObject({ title: "Original", slug: "changed" });
    });
  });

  test("changed-key mode writes incoming keys but never untouched stored fields", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { slug: "changed" },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.patch).toEqual({ slug: "changed" });
      expect(Array.from(result.changedKeys)).toEqual(["slug"]);
    });
  });

  test("a beforeChange transform is reflected in transformedFields AND picked up in changedKeys", async () => {
    const postsWithHook = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text() },
      hooks: {
        beforeChange: ({ doc }) => ({
          ...doc,
          slug: String(doc.title).toLowerCase().replace(/\s+/g, "-"),
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: postsWithHook },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: "Brand New Title" },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields).toMatchObject({ slug: "brand-new-title" });
      // `slug` was never in `incoming` — only `beforeChange` touched it — so it
      // must still surface in `changedKeys` and therefore in `patch`.
      expect(Array.from(result.changedKeys).sort()).toEqual(["slug", "title"]);
      expect(result.patch).toEqual({ title: "Brand New Title", slug: "brand-new-title" });
    });
  });

  test("beforeChange can read another collection through vex", async () => {
    const authors = defineCollection({
      slug: "authors",
      fields: { name: text({ required: true }) },
    });
    const postsWithVexHook = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text() },
      hooks: {
        beforeChange: async ({ doc, vex }) => {
          const author = await vex.find({ collection: "authors", unique: true });
          return { ...doc, slug: author ? String(author.name).toLowerCase() : doc.slug };
        },
      },
    });
    const configWithAuthors = { collections: [postsWithVexHook, authors] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("authors" as never, { name: "Ada" } as never);
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: configWithAuthors,
        target: { kind: "collection", config: postsWithVexHook },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: "New Title" },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields).toMatchObject({ slug: "ada" });
    });
  });

  test("lenient mode (partial: true) allows an incomplete merged document", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await expect(
        prepareEdit({
          ctx,
          config: fixtureConfig,
          target: { kind: "collection", config: posts },
          action: CRUD_ACTIONS.update,
          storedDoc: undefined,
          changes: { title: "Only title, no slug" },
          partial: true,
          validateKeys: "changed",
        }),
      ).resolves.toBeDefined();
    });
  });

  test("strict mode (partial: false) rejects a merged document missing a required field, naming it in the thrown error", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      let caught: unknown;
      try {
        await prepareEdit({
          ctx,
          config: fixtureConfig,
          target: { kind: "collection", config: posts },
          action: CRUD_ACTIONS.update,
          storedDoc: undefined,
          changes: { slug: "no-title" },
          partial: false,
          validateKeys: "all",
        });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(ConvexError);
      const data = (caught as ConvexError<{ message: string; errors: string }>).data;
      expect(data.message).toBe("Validation failed");
      expect(data.errors).toContain("title");
    });
  });

  test('validateKeys: "changed" only runs validate() for fields that actually changed', async () => {
    const calls: string[] = [];
    const postsWithValidators = defineCollection({
      slug: "posts",
      fields: {
        title: text({
          required: true,
          validate: () => {
            calls.push("title");
          },
        }),
        slug: text({
          validate: () => {
            calls.push("slug");
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: postsWithValidators },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { slug: "changed" },
        partial: true,
        validateKeys: "changed",
      });
    });
    expect(calls).toEqual(["slug"]);
  });

  test('validateKeys: "changed" also re-runs a field\'s validate() when a dependsOn key changed, even though its own key didn\'t', async () => {
    const calls: string[] = [];
    const eventsWithDependsOn = defineCollection({
      slug: "events",
      fields: {
        startDate: text(),
        endDate: text({
          dependsOn: ["startDate"],
          validate: () => {
            calls.push("endDate");
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { startDate: "2026-01-01", endDate: "2026-02-01" };
      await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: eventsWithDependsOn },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { startDate: "2026-01-15" },
        partial: true,
        validateKeys: "changed",
      });
    });
    expect(calls).toEqual(["endDate"]);
  });

  test('validateKeys: "changed" does not run a field\'s validate() when neither its own key nor a dependsOn key changed', async () => {
    const calls: string[] = [];
    const eventsWithDependsOn = defineCollection({
      slug: "events",
      fields: {
        title: text(),
        startDate: text(),
        endDate: text({
          dependsOn: ["startDate"],
          validate: () => {
            calls.push("endDate");
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", startDate: "2026-01-01", endDate: "2026-02-01" };
      await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: eventsWithDependsOn },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: "Updated" },
        partial: true,
        validateKeys: "changed",
      });
    });
    expect(calls).toEqual([]);
  });

  test('validateKeys: "all" runs every field\'s validate(), not just changed fields, and returns the full transformed document as the patch, not a delta', async () => {
    const calls: string[] = [];
    const postsWithValidators = defineCollection({
      slug: "posts",
      fields: {
        title: text({
          required: true,
          validate: () => {
            calls.push("title");
          },
        }),
        slug: text({
          validate: () => {
            calls.push("slug");
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: postsWithValidators },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: "Updated" },
        partial: false,
        validateKeys: "all",
      });
      expect(result.patch).toEqual({ title: "Updated", slug: "original" });
    });
    expect(calls.sort()).toEqual(["slug", "title"]);
  });

  test("docId is attached as doc._id for field validators, so a uniqueness check can exclude the document's own row", async () => {
    const seenIds: (unknown | undefined)[] = [];
    const postsWithIdAwareValidator = defineCollection({
      slug: "posts",
      fields: {
        title: text({ required: true }),
        slug: text({
          validate: ({ doc }) => {
            const id = typeof doc === "object" && doc !== null && "_id" in doc ? doc._id : undefined;
            seenIds.push(id);
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: postsWithIdAwareValidator },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        docId: "doc-123",
        changes: { slug: "changed" },
        partial: true,
        validateKeys: "all",
      });
    });
    expect(seenIds).toEqual(["doc-123"]);
  });

  test("doc._id is undefined when docId is omitted (create: nothing existing to exclude)", async () => {
    const seenIds: (unknown | undefined)[] = [];
    const postsWithIdAwareValidator = defineCollection({
      slug: "posts",
      fields: {
        title: text({ required: true }),
        slug: text({
          validate: ({ doc }) => {
            const id = typeof doc === "object" && doc !== null && "_id" in doc ? doc._id : undefined;
            seenIds.push(id);
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: postsWithIdAwareValidator },
        action: CRUD_ACTIONS.create,
        changes: { title: "New", slug: "new" },
        partial: false,
        validateKeys: "all",
      });
    });
    expect(seenIds).toEqual([undefined]);
  });

  test("an access denial throws VexAccessError before beforeChange or validation run", async () => {
    let beforeChangeCalled = false;
    const guardedPosts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text() },
      hooks: {
        beforeChange: ({ doc }) => {
          beforeChangeCalled = true;
          return doc;
        },
      },
    });
    const config = {
      collections: [guardedPosts],
      access: defineAccess({
        roles: ["blocked"] as const,
        resources: [guardedPosts],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          blocked: { posts: { update: false } },
        },
      }),
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await expect(
        prepareEdit({
          ctx,
          config,
          target: { kind: "collection", config: guardedPosts },
          action: CRUD_ACTIONS.update,
          auth: { user: { roles: ["blocked"] } },
          storedDoc: { title: "Old", slug: "old" } as never,
          changes: { title: "New" },
          partial: true,
          validateKeys: "changed",
        }),
      ).rejects.toThrow(VexAccessError);
    });
    expect(beforeChangeCalled).toBe(false);
  });

  test("create succeeds when a required field is hidden by its own condition", async () => {
    const conditionalPosts = defineCollection({
      slug: "posts",
      fields: {
        showSecret: checkbox(),
        secret: text({
          required: true,
          admin: {
            condition: ({ siblingData }) => siblingData.showSecret === true,
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await expect(
        prepareEdit({
          ctx,
          config: { collections: [conditionalPosts] } as unknown as VexConfig,
          target: { kind: "collection", config: conditionalPosts },
          action: CRUD_ACTIONS.create,
          storedDoc: undefined,
          changes: { showSecret: false },
          partial: false,
          validateKeys: "all",
        }),
      ).resolves.toBeDefined();
    });
  });

  test("create still rejects the same required field once its condition makes it visible, naming it", async () => {
    const conditionalPosts = defineCollection({
      slug: "posts",
      fields: {
        showSecret: checkbox(),
        secret: text({
          required: true,
          admin: {
            condition: ({ siblingData }) => siblingData.showSecret === true,
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      let caught: unknown;
      try {
        await prepareEdit({
          ctx,
          config: { collections: [conditionalPosts] } as unknown as VexConfig,
          target: { kind: "collection", config: conditionalPosts },
          action: CRUD_ACTIONS.create,
          storedDoc: undefined,
          changes: { showSecret: true },
          partial: false,
          validateKeys: "all",
        });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(ConvexError);
      const data = (caught as ConvexError<{ message: string; errors: string }>).data;
      expect(data.errors).toContain("secret");
    });
  });

  test("backfills an id onto an object-array item that doesn't supply one", async () => {
    const postsWithLinks = defineCollection({
      slug: "posts",
      fields: {
        links: array({
          items: group({ fields: { label: text({ required: true }) } }),
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const result = await prepareEdit({
        ctx,
        config: { collections: [postsWithLinks] } as unknown as VexConfig,
        target: { kind: "collection", config: postsWithLinks },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { links: [{ label: "a" }] },
        partial: false,
        validateKeys: "all",
      });
      const links = result.patch.links as { label: string; id: string }[];
      expect(typeof links[0]!.id).toBe("string");
      expect(links[0]!.id.length).toBeGreaterThan(0);
    });
  });

  test("preserves an object-array item's own supplied id instead of overwriting it", async () => {
    const postsWithLinks = defineCollection({
      slug: "posts",
      fields: {
        links: array({
          items: group({ fields: { label: text({ required: true }) } }),
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const result = await prepareEdit({
        ctx,
        config: { collections: [postsWithLinks] } as unknown as VexConfig,
        target: { kind: "collection", config: postsWithLinks },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { links: [{ label: "a", id: "kept-id" }] },
        partial: false,
        validateKeys: "all",
      });
      const links = result.patch.links as { label: string; id: string }[];
      expect(links[0]!.id).toBe("kept-id");
    });
  });

  test("backfills an id onto an object-array item nested inside a discriminated variant's active member", async () => {
    const postsWithChannel = defineCollection({
      slug: "posts",
      fields: {
        channel: variant({
          discriminator: "kind",
          variants: {
            email: {
              label: "Email",
              fields: { links: array({ items: group({ fields: { label: text({ required: true }) } }) }) },
            },
          },
        }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const result = await prepareEdit({
        ctx,
        config: { collections: [postsWithChannel] } as unknown as VexConfig,
        target: { kind: "collection", config: postsWithChannel },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { channel: { kind: "email", links: [{ label: "a" }] } },
        partial: false,
        validateKeys: "all",
      });
      const channel = result.patch.channel as { links: { label: string; id: string }[] };
      expect(typeof channel.links[0]!.id).toBe("string");
      expect(channel.links[0]!.id.length).toBeGreaterThan(0);
    });
  });

  test("backfills an id onto a block's own object-array item nested inside a keyValue field's value", async () => {
    const itemBlock = defineBlock({
      slug: "item",
      label: "Item",
      fields: { links: array({ items: group({ fields: { label: text({ required: true }) } }) }) },
    });
    const postsWithNotes = defineCollection({
      slug: "posts",
      fields: {
        notes: keyValue({ value: blocks({ blocks: [itemBlock] }) }),
      },
    });
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const result = await prepareEdit({
        ctx,
        config: { collections: [postsWithNotes] } as unknown as VexConfig,
        target: { kind: "collection", config: postsWithNotes },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { notes: { entry1: [{ id: "block-1", blockType: "item", links: [{ label: "a" }] }] } },
        partial: false,
        validateKeys: "all",
      });
      const notes = result.patch.notes as Record<string, { links: { label: string; id: string }[] }[]>;
      expect(typeof notes.entry1![0]!.links[0]!.id).toBe("string");
      expect(notes.entry1![0]!.links[0]!.id.length).toBeGreaterThan(0);
    });
  });

  test("a null value for an optional, non-nullable field unsets it", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { slug: null },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.slug).toBeUndefined();
      expect("slug" in result.patch).toBe(true);
      expect(result.patch.slug).toBeUndefined();
      expect(Array.from(result.changedKeys)).toEqual(["slug"]);
    });
  });

  test("a null value for a nullable field is stored as null, not unset", async () => {
    const postsWithNullable = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text(), note: text({ nullable: true }) },
    });
    const nullableConfig = { collections: [postsWithNullable] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original", note: "Something" };
      const result = await prepareEdit({
        ctx,
        config: nullableConfig,
        target: { kind: "collection", config: postsWithNullable },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { note: null },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.note).toBeNull();
      expect(result.patch.note).toBeNull();
    });
  });

  test("an empty string for a non-required scalar select unsets it, not stores it", async () => {
    const postsWithScalarSelect = defineCollection({
      slug: "posts",
      fields: {
        title: text({ required: true }),
        slug: text(),
        status: select({
          hasMany: false,
          schema: { validator: "literal" },
          options: [{ label: "Active", value: "active" }],
        }),
      },
    });
    const scalarSelectConfig = { collections: [postsWithScalarSelect] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original", status: "active" };
      const result = await prepareEdit({
        ctx,
        config: scalarSelectConfig,
        target: { kind: "collection", config: postsWithScalarSelect },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { status: "" } as never,
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.status).toBeUndefined();
      expect("status" in result.patch).toBe(true);
      expect(result.patch.status).toBeUndefined();
    });
  });

  test("a null value for a required, non-nullable field still fails normal required validation", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      await expect(
        prepareEdit({
          ctx,
          config: fixtureConfig,
          target: { kind: "collection", config: posts },
          action: CRUD_ACTIONS.update,
          storedDoc: stored as never,
          changes: { title: null },
          partial: true,
          validateKeys: "changed",
        }),
      ).rejects.toThrow(ConvexError);
    });
  });

  test("an undefined value for an optional, non-nullable field unsets it", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { slug: undefined },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.slug).toBeUndefined();
      expect("slug" in result.patch).toBe(true);
      expect(result.patch.slug).toBeUndefined();
      expect(Array.from(result.changedKeys)).toEqual(["slug"]);
    });
  });

  test("an undefined value unsets a nullable field too, unlike null (which stores the literal null)", async () => {
    const postsWithNullable = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), slug: text(), note: text({ nullable: true }) },
    });
    const nullableConfig = { collections: [postsWithNullable] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original", note: "Something" };
      const result = await prepareEdit({
        ctx,
        config: nullableConfig,
        target: { kind: "collection", config: postsWithNullable },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { note: undefined },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.note).toBeUndefined();
      expect("note" in result.patch).toBe(true);
      expect(result.patch.note).toBeUndefined();
    });
  });

  test("an undefined value for a required, non-nullable field is accepted on a PARTIAL write (same as an omitted key)", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: undefined },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.title).toBeUndefined();
      expect(result.patch.title).toBeUndefined();
    });
  });

  test("an undefined value for a required, non-nullable field fails on a STRICT, full-document write", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      await expect(
        prepareEdit({
          ctx,
          config: fixtureConfig,
          target: { kind: "collection", config: posts },
          action: CRUD_ACTIONS.update,
          storedDoc: stored as never,
          changes: { title: undefined },
          partial: false,
          validateKeys: "all",
        }),
      ).rejects.toThrow(ConvexError);
    });
  });

  test("a key simply omitted from changes leaves the stored field untouched", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const stored = { title: "Original", slug: "original" };
      const result = await prepareEdit({
        ctx,
        config: fixtureConfig,
        target: { kind: "collection", config: posts },
        action: CRUD_ACTIONS.update,
        storedDoc: stored as never,
        changes: { title: "Changed" },
        partial: true,
        validateKeys: "changed",
      });
      expect(result.transformedFields.slug).toBe("original");
      expect("slug" in result.patch).toBe(false);
    });
  });
});

const siteSettings = defineGlobal({
  slug: "siteSettings",
  label: "Site Settings",
  fields: {
    title: text({
      validate: ({ value }) => {
        if (value === "BAD") throw new Error('title cannot be "BAD"');
      },
    }),
  },
  hooks: {
    beforeChange: ({ doc }) => {
      const fields = doc as Record<string, unknown>;
      return {
        ...fields,
        title: typeof fields.title === "string" ? fields.title.toUpperCase() : fields.title,
      };
    },
  },
});

const globalFixtureConfig = { collections: [], globals: [siteSettings] } as unknown as VexConfig;

describe("prepareEdit — global targets", () => {
  test("a global target's beforeChange transform lands in transformedFields AND changedKeys", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const result = await prepareEdit({
        ctx,
        config: globalFixtureConfig,
        target: { kind: "global", config: siteSettings },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { title: "hello" },
        partial: false,
        validateKeys: "all",
      });
      expect(result.transformedFields).toMatchObject({ title: "HELLO" });
      expect(result.changedKeys.has("title")).toBe(true);
    });
  });

  test('operation is "create" when action is CRUD_ACTIONS.create, "update" otherwise', async () => {
    const seenOperations: string[] = [];
    const recordingGlobal = defineGlobal({
      slug: "siteSettings",
      label: "Site Settings",
      fields: { title: text() },
      hooks: {
        beforeChange: ({ doc, operation }) => {
          seenOperations.push(operation);
          return doc;
        },
      },
    });
    const config = { collections: [], globals: [recordingGlobal] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await prepareEdit({
        ctx,
        config,
        target: { kind: "global", config: recordingGlobal },
        action: CRUD_ACTIONS.create,
        storedDoc: undefined,
        changes: { title: "a" },
        partial: false,
        validateKeys: "all",
      });
      await prepareEdit({
        ctx,
        config,
        target: { kind: "global", config: recordingGlobal },
        action: CRUD_ACTIONS.update,
        storedDoc: { title: "a" } as never,
        changes: { title: "b" },
        partial: true,
        validateKeys: "changed",
      });
    });
    expect(seenOperations).toEqual(["create", "update"]);
  });

  test("a global field's validate() rejection surfaces as ConvexError({ field, message }) — the gap upsertGlobal had", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      let caught: unknown;
      try {
        await prepareEdit({
          ctx,
          config: globalFixtureConfig,
          target: { kind: "global", config: siteSettings },
          action: CRUD_ACTIONS.create,
          storedDoc: undefined,
          // `beforeChange` runs before `validate()` — `prepareEdit` validates
          // `transformedFields`, the POST-`beforeChange` document — so the
          // fixture's `validate` must check the UPPERCASED value "bad" becomes.
          changes: { title: "bad" },
          partial: false,
          validateKeys: "all",
        });
      } catch (thrown) {
        caught = thrown;
      }
      expect(caught).toBeInstanceOf(ConvexError);
      expect((caught as ConvexError<{ field: string; message: string }>).data).toMatchObject({
        field: "title",
      });
    });
  });
});
