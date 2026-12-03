import { convexTest } from "convex-test";
import type { GenericId } from "convex/values";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "../db/test/convex/_generated/api";
import schema from "../db/test/convex/schema";
import type { VexConfig } from "../config";
import { blocks, defineBlock, defineCollection, defineGlobal, text } from "../index";
import { defineAccess } from "../access/config";
import { VexAccessError } from "../access";
import { fingerprintValue } from "../utils/fingerprintValue";
import { DRAFT_NOT_READABLE_ERROR_CODE, readStaleWrite, type VexWriteBase } from "../db/staleWrite";
import { extractVexErrorData } from "../errors";
import { saveDraft } from "./api/saveDraft/server";
import { publish } from "./api/publish/server";
import { update } from "../collections/api/update/server";
import { upsertGlobal } from "../globals/api/upsert/server";

const heroBlock = defineBlock({ slug: "hero", label: "Hero", fields: { heading: text() } });

const postFields = {
  title: text(),
  slug: text(),
  body: text(),
  sections: blocks({ blocks: [heroBlock] }),
};

const versionedPosts = defineCollection({ slug: "posts", fields: postFields, versions: { drafts: true } });
const plainPosts = defineCollection({ slug: "posts", fields: postFields });
const banner = defineGlobal({ slug: "banner", label: "Banner", fields: { message: text(), note: text() } });

const versionedConfig = { collections: [versionedPosts], globals: [] } as unknown as VexConfig;
const plainConfig = { collections: [plainPosts], globals: [banner] } as unknown as VexConfig;

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

/** What an editor's form records when it loads `doc`: one fingerprint per field it may edit. */
function loadBase(doc: Record<string, unknown> | null, keys: string[]): VexWriteBase {
  return Object.fromEntries(keys.map((key) => [key, fingerprintValue(doc?.[key])]));
}

async function staleFields(write: Promise<unknown>): Promise<string[] | undefined> {
  try {
    await write;
  } catch (error) {
    return readStaleWrite(error)?.fields;
  }
  return undefined;
}

const editableKeys = ["title", "slug", "body", "sections"];

describe("stale-write guard — two editors on one versioned document", () => {
  test("a stale save of the same scalar field is rejected and the first editor's value survives", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Original", slug: "post", vex_status: "published" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      const { id: draftId } = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { title: "From A" }, base: loaded,
      });
      expect(
        await staleFields(
          saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "From B" }, base: loaded }),
        ),
      ).toEqual(["title"]);

      const draft = await ctx.db.get(draftId as GenericId<"posts">);
      expect(draft?.title).toBe("From A");
    });
  });

  test("a conflict on a published row's id names the draft row that holds the newer values", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Original", slug: "post", vex_status: "published" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);
      const { id: draftId } = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { title: "From A" }, base: loaded,
      });

      const error = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { title: "From B" }, base: loaded,
      }).catch((caught: unknown) => caught);

      expect(readStaleWrite(error)).toEqual({
        fields: ["title"],
        current: { title: fingerprintValue("From A") },
        documentId: draftId,
      });
    });
  });

  test("edits to different fields from the same load both land", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", {
        title: "Original", slug: "post", body: "Body", vex_status: "published",
      });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "From A" }, base: loaded });
      const { id: draftId } = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { body: "From B" }, base: loaded,
      });

      const draft = await ctx.db.get(draftId as GenericId<"posts">);
      expect(draft).toMatchObject({ title: "From A", body: "From B" });
    });
  });

  test("editing different items of the same blocks field still conflicts, so neither edit is lost", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const sections = [
        { id: "b1", blockType: "hero", heading: "One" },
        { id: "b2", blockType: "hero", heading: "Two" },
      ];
      const id = await ctx.db.insert("posts", { title: "Page", slug: "page", sections, vex_status: "published" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      const { id: draftId } = await saveDraft({
        ctx,
        config: versionedConfig,
        collection: "posts",
        id,
        data: { sections: [{ ...sections[0], heading: "One, by A" }, sections[1]] },
        base: loaded,
      });
      expect(
        await staleFields(
          saveDraft({
            ctx,
            config: versionedConfig,
            collection: "posts",
            id,
            data: { sections: [sections[0], { ...sections[1], heading: "Two, by B" }] },
            base: loaded,
          }),
        ),
      ).toEqual(["sections"]);

      const draft = await ctx.db.get(draftId as GenericId<"posts">);
      expect(draft?.sections?.map((section) => section.heading)).toEqual(["One, by A", "Two"]);
    });
  });

  test("an autosave on a field another editor just published is rejected; other fields still autosave", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", {
        title: "Original", slug: "post", body: "Body", vex_status: "published",
      });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      await publish({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Published by B" }, base: loaded });

      expect(
        await staleFields(
          saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Autosave A" }, base: loaded }),
        ),
      ).toEqual(["title"]);
      const { id: draftId } = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { body: "Autosave A" }, base: loaded,
      });

      const draft = await ctx.db.get(draftId as GenericId<"posts">);
      expect(draft).toMatchObject({ title: "Published by B", body: "Autosave A" });
    });
  });

  test("a publish on a stale base is rejected after another editor's draft save", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Original", slug: "post", vex_status: "published" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Draft by A" }, base: loaded });

      expect(
        await staleFields(
          publish({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Publish by B" }, base: loaded }),
        ),
      ).toEqual(["title"]);
      expect((await ctx.db.get(id))?.title).toBe("Original");
    });
  });

  test("restoring a version over an edit made after the restorer loaded is rejected; a fresh base restores", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "One", slug: "post", vex_status: "published" });
      const { id: draftId, base: afterTwo } = await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: { title: "Two" },
      });
      const publishedVersion = (
        await ctx.db.query("vex_versions").filter((q) => q.eq(q.field("status"), "published")).first()
      )?.version;
      const restorerView = loadBase(await ctx.db.get(draftId as GenericId<"posts">), editableKeys);
      expect(restorerView.title).toBe(afterTwo.title);

      await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Three" }, base: restorerView });

      expect(
        await staleFields(
          saveDraft({
            ctx, config: versionedConfig, collection: "posts", id, data: {}, restoredFrom: publishedVersion, base: restorerView,
          }),
        ),
      ).toEqual(["title"]);

      const freshView = loadBase(await ctx.db.get(draftId as GenericId<"posts">), editableKeys);
      await saveDraft({
        ctx, config: versionedConfig, collection: "posts", id, data: {}, restoredFrom: publishedVersion, base: freshView,
      });
      expect((await ctx.db.get(draftId as GenericId<"posts">))?.title).toBe("One");
    });
  });

  test("publishing a history version over a newer draft edit is rejected", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "One", slug: "post", vex_status: "published" });
      const { id: draftId } = await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Two" } });
      const publishedVersion = (
        await ctx.db.query("vex_versions").filter((q) => q.eq(q.field("status"), "published")).first()
      )?.version as number;
      const view = loadBase(await ctx.db.get(draftId as GenericId<"posts">), editableKeys);

      await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "Three" }, base: view });

      expect(
        await staleFields(
          publish({ ctx, config: versionedConfig, collection: "posts", id, version: publishedVersion, base: view }),
        ),
      ).toEqual(["title"]);
    });
  });

  test("without a base the second write wins, as before", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Original", slug: "post", vex_status: "published" });
      await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "From A" } });
      const { id: draftId } = await saveDraft({ ctx, config: versionedConfig, collection: "posts", id, data: { title: "From B" } });
      expect((await ctx.db.get(draftId as GenericId<"posts">))?.title).toBe("From B");
    });
  });

  test("the returned base lets the same editor save again after a hook rewrote the value", async () => {
    const slugifiedPosts = defineCollection({
      slug: "posts",
      fields: postFields,
      versions: { drafts: true },
      hooks: {
        beforeChange: ({ doc }) => ({ ...doc, slug: String(doc.slug).toLowerCase().replace(/\s+/g, "-") }),
      },
    });
    const config = { collections: [slugifiedPosts], globals: [] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Post", slug: "post", vex_status: "published" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      const first = await saveDraft({ ctx, config, collection: "posts", id, data: { slug: "My Post" }, base: loaded });
      expect(first.base).toEqual({ slug: fingerprintValue("my-post") });

      const { id: draftId } = await saveDraft({
        ctx, config, collection: "posts", id, data: { slug: "My Post Two" }, base: { ...loaded, ...first.base },
      });
      expect((await ctx.db.get(draftId as GenericId<"posts">))?.slug).toBe("my-post-two");
    });
  });

  test("a caller who can save drafts but not read them can't overwrite or publish an existing draft", async () => {
    const config = {
      ...versionedConfig,
      access: defineAccess({
        roles: ["drafter"] as const,
        resources: [versionedPosts],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: { drafter: { posts: { read: true, saveDraft: true, publish: true } } },
      }),
    } as unknown as VexConfig;
    const drafter = { user: { roles: ["drafter"] } };
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Live", slug: "post", vex_status: "published" });
      await saveDraft({ ctx, config, auth: drafter, collection: "posts", id, data: { title: "First draft" } });

      const blocked = (write: Promise<unknown>) =>
        write.then(
          () => undefined,
          (error: unknown) => extractVexErrorData(error)?.code,
        );
      expect(
        await blocked(saveDraft({ ctx, config, auth: drafter, collection: "posts", id, data: { title: "Blind" } })),
      ).toBe(DRAFT_NOT_READABLE_ERROR_CODE);
      expect(await blocked(publish({ ctx, config, auth: drafter, collection: "posts", id }))).toBe(
        DRAFT_NOT_READABLE_ERROR_CODE,
      );
    });
  });
});

describe("stale-write guard — update and globals.upsert", () => {
  test("update rejects a stale field and merges a disjoint one", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Original", slug: "post", body: "Body" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);

      const result = await update({ ctx, config: plainConfig, collection: "posts", id, data: { title: "From A" }, base: loaded });
      expect(result).toEqual({ id: String(id), base: { title: fingerprintValue("From A") } });

      expect(
        await staleFields(
          update({ ctx, config: plainConfig, collection: "posts", id, data: { title: "From B" }, base: loaded }),
        ),
      ).toEqual(["title"]);
      await update({ ctx, config: plainConfig, collection: "posts", id, data: { body: "From B" }, base: loaded });

      expect(await ctx.db.get(id)).toMatchObject({ title: "From A", body: "From B" });
    });
  });

  test("two editors clearing the same field do not conflict", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Post", slug: "post", body: "Body" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);
      // The admin sends `null` on the wire to unset an optional field.
      const clearBody = { body: null } as unknown as { body?: string };

      await update({ ctx, config: plainConfig, collection: "posts", id, data: clearBody, base: loaded });
      await update({ ctx, config: plainConfig, collection: "posts", id, data: clearBody, base: loaded });

      expect(await ctx.db.get(id)).not.toHaveProperty("body");
    });
  });

  test("a caller without update permission gets an access error, never a stale-write answer", async () => {
    const config = {
      ...plainConfig,
      access: defineAccess({
        roles: ["blocked"] as const,
        resources: [plainPosts],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: { blocked: { posts: { update: false } } },
      }),
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Secret", slug: "post" });
      const write = (guess: string) =>
        update({
          ctx,
          config,
          auth: { user: { roles: ["blocked"] } },
          collection: "posts",
          id,
          data: { title: "Probe" },
          base: { title: fingerprintValue(guess) },
        });

      await expect(write("Secret")).rejects.toThrow(VexAccessError);
      await expect(write("Wrong guess")).rejects.toThrow(VexAccessError);
    });
  });

  test("a field the caller may update but not read is never checked, so it can't be probed", async () => {
    const config = {
      ...plainConfig,
      access: defineAccess({
        roles: ["writer"] as const,
        resources: [plainPosts],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: { writer: { posts: { read: () => ({ "*": true, body: false }), update: true } } },
      }),
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Title", slug: "post", body: "Hidden" });
      const write = (data: Record<string, string>, base: VexWriteBase) =>
        update({ ctx, config, auth: { user: { roles: ["writer"] } }, collection: "posts", id, data, base });

      expect(await staleFields(write({ body: "Probe" }, { body: fingerprintValue("Wrong guess") }))).toBeUndefined();
      expect(await staleFields(write({ title: "Mine" }, { title: fingerprintValue("Wrong guess") }))).toEqual(["title"]);
    });
  });

  test("update on a deleted document reports it missing, not stale", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Gone", slug: "post" });
      const loaded = loadBase(await ctx.db.get(id), editableKeys);
      await ctx.db.delete(id);

      await expect(
        update({ ctx, config: plainConfig, collection: "posts", id, data: { title: "Edit" }, base: loaded }),
      ).rejects.toThrow(/No document found/);
    });
  });

  test("globals.upsert rejects a stale field and merges a disjoint one", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("vex_globals", { slug: "banner", data: { message: "Hello", note: "Note" } });
      const row = await ctx.db.query("vex_globals").first();
      const loaded = loadBase((row?.data as Record<string, unknown>) ?? null, ["message", "note"]);

      await upsertGlobal({ ctx, config: plainConfig, slug: "banner", data: { message: "From A" }, base: loaded });
      expect(
        await staleFields(
          upsertGlobal({ ctx, config: plainConfig, slug: "banner", data: { message: "From B" }, base: loaded }),
        ),
      ).toEqual(["message"]);
      await upsertGlobal({ ctx, config: plainConfig, slug: "banner", data: { note: "From B" }, base: loaded });

      expect((await ctx.db.query("vex_globals").first())?.data).toEqual({ message: "From A", note: "From B" });
    });
  });
});
