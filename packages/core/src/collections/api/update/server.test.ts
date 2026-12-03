import { convexTest } from "convex-test";
import { ConvexError, CommitTsPlaceholder } from "convex/values";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import * as _generatedApi from "../../../db/test/convex/_generated/api";
import schema from "../../../db/test/convex/schema";
import type { VexConfig } from "../../../config";
import { update } from "./server";
import { defineAccess } from "../../../access/config";
import type { AdminField } from "../../../fields";
import { array, bytes, commitTs, defineCollection, text, checkbox } from "../../../index";
import { VexAccessError, WILDCARD_KEY } from "../../../access";

const postsResource = defineCollection({
  slug: "posts",
  fields: { title: text(), slug: text(), featured: checkbox() },
});

// Minimal resolved-config fixture: registers `posts` so the "collection must
// be registered" check passes; carries no `required`/`min`/`max`/`validate`,
// so it changes nothing about what these tests exercise.
const fixtureConfig = { collections: [postsResource] } as unknown as VexConfig;

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("update (server)", () => {
  test("patches only the specified fields", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await update({ ctx, id, collection: "posts", config: fixtureConfig, data: { title: "New" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc?.slug).toBe("old"); // unchanged
    });
  });

  // Regression (LI-19 run-through, 2026-11-09): the admin edit view saves a
  // media document through `vex:update`, and `update` only searched
  // `config.collections`, so every media edit threw "No collection registered"
  // and the form silently kept the old value.
  test("updates a document in a media collection", async () => {
    const t = convexTest(schema, modules);
    const mediaOnly = { collections: [], mediaCollections: [postsResource] } as unknown as VexConfig;
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await update({ ctx, id, collection: "posts", config: mediaOnly, data: { title: "New" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
    });
  });

  // Regression: the authorization callback must receive the STORED document, not
  // `args.data`. Checking the caller-supplied patch let a per-document rule be
  // satisfied by the payload — send a permitted value for the guarded field and
  // the write lands on a row you were never allowed to touch.
  test("evaluates a per-document rule against the stored doc, not the patch", async () => {
    const t = convexTest(schema, modules);
    const seen: unknown[] = [];
    const guarded = {
      collections: [postsResource],
      access: {
        // `enabled` is required on a hand-built config: `hasPermission` treats a
        // falsy `enabled` as "RBAC off" and allows everything.
        enabled: true,
        roles: ["editor"],
        defaultPermissionMode: "allow",
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          // Only rows whose STORED slug is "editable" may be updated.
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

      // The patch claims the permitted slug; the stored row is "locked".
      await expect(
        update({
          ctx,
          id: locked,
          collection: "posts",
          config: guarded,
          auth,
          data: { title: "Hijacked", slug: "editable" },
        }),
      ).rejects.toThrow();

      // The rule saw the stored value, and the row is untouched.
      expect(seen).toContain("locked");
      expect((await ctx.db.get(locked))?.title).toBe("Locked");
    });
  });

  test("allows the update when the stored doc satisfies the rule", async () => {
    const t = convexTest(schema, modules);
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
            posts: { update: ({ data }: { data: { slug?: string } }) => data?.slug === "editable" },
          },
        },
      },
    } as unknown as VexConfig;

    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const open = await ctx.db.insert("posts", { title: "Open", slug: "editable" });
      await update({
        ctx,
        id: open,
        collection: "posts",
        config: guarded,
        auth: { user: { roles: ["editor"] } },
        data: { title: "Renamed" },
      });
      expect((await ctx.db.get(open))?.title).toBe("Renamed");
    });
  });
});

describe("update (server) — access enforcement", () => {
  test("denies an update when the action check is a static false", async () => {
    const t = convexTest(schema, modules);
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["blocked"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          blocked: { posts: { update: false } },
        },
      }),
    } as unknown as VexConfig;

    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
        return update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { roles: ["blocked"] } },
          data: { title: "New" },
        });
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("denies via role-level wildcard false when the resource is undeclared for that role", async () => {
    const t = convexTest(schema, modules);
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["noAccess"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          noAccess: { [WILDCARD_KEY]: false },
        },
      }),
    } as unknown as VexConfig;

    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
        return update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { roles: ["noAccess"] } },
          data: { title: "New" },
        });
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("an explicit update action overrides a denying subject-level wildcard", async () => {
    const t = convexTest(schema, modules);
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["editor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: { posts: { [WILDCARD_KEY]: false, update: true } },
        },
      }),
    } as unknown as VexConfig;

    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old" });
      await update({
        ctx,
        id,
        collection: "posts",
        config,
        auth: { user: { roles: ["editor"] } },
        data: { title: "New" },
      });
      expect((await ctx.db.get(id))?.title).toBe("New");
    });
  });

  describe("constraint-object form — predicate-only `q`, interpreted against the STORED doc", () => {
    const constrainedConfig = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["contributor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          contributor: {
            posts: {
              update: { where: ({ q }) => q.eq("featured", true) },
            },
          },
        },
      }),
    } as unknown as VexConfig;
    const auth = { user: { roles: ["contributor"] } };

    test("allows the update when the stored doc satisfies the constraint", async () => {
      await withTransaction(async (ctx) => {
        const id = await ctx.db.insert("posts", { title: "Old", slug: "s", featured: true });
        await update({ ctx, id, collection: "posts", config: constrainedConfig, auth, data: { title: "New" } });
        expect((await ctx.db.get(id))?.title).toBe("New");
      });
    });

    test("denies the update when the stored doc fails the constraint, even if the patch sets it", async () => {
      await withTransaction(async (ctx) => {
        const id = await ctx.db.insert("posts", { title: "Old", slug: "s", featured: false });
        // The patch claims `featured: true`, but the constraint reads the STORED
        // doc — still `false` at check time — so the write must be denied.
        await expect(
          update({
            ctx,
            id,
            collection: "posts",
            config: constrainedConfig,
            auth,
            data: { title: "Hijacked", featured: true },
          }),
        ).rejects.toThrow(VexAccessError);
        expect((await ctx.db.get(id))?.title).toBe("Old");
      });
    });
  });

  describe("constraint-object form — `filter` augments `constraints` (AND, not OR)", () => {
    const bothConfig = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["contributor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          contributor: {
            posts: {
              update: {
                where: ({ q }) => q.eq("featured", true),
                filter: ({ data }: { data: { title?: string } }) => data?.title === "Approved",
              },
            },
          },
        },
      }),
    } as unknown as VexConfig;
    const auth = { user: { roles: ["contributor"] } };

    test("allows only when both the constraint and the filter hold", async () => {
      await withTransaction(async (ctx) => {
        const id = await ctx.db.insert("posts", { title: "Approved", slug: "s", featured: true });
        await update({ ctx, id, collection: "posts", config: bothConfig, auth, data: { slug: "s2" } });
        expect((await ctx.db.get(id))?.slug).toBe("s2");
      });
    });

    test("denies when the constraint holds but the filter does not", async () => {
      await withTransaction(async (ctx) => {
        const id = await ctx.db.insert("posts", { title: "Unapproved", slug: "s", featured: true });
        await expect(
          update({ ctx, id, collection: "posts", config: bothConfig, auth, data: { slug: "s2" } }),
        ).rejects.toThrow(VexAccessError);
      });
    });

    test("denies when the filter would hold but the constraint does not", async () => {
      await withTransaction(async (ctx) => {
        const id = await ctx.db.insert("posts", { title: "Approved", slug: "s", featured: false });
        await expect(
          update({ ctx, id, collection: "posts", config: bothConfig, auth, data: { slug: "s2" } }),
        ).rejects.toThrow(VexAccessError);
      });
    });
  });

  test("a withIndex/where callback short-circuiting to a boolean gates on the caller alone, ignoring the doc", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["contributor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          contributor: {
            posts: {
              update: {
                where: (props) => {
                  const user = props.user as { _id?: string };
                  return user._id === "u1";
                },
              },
            },
          },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "s", featured: false });
      await update({
        ctx,
        id,
        collection: "posts",
        config,
        auth: { user: { _id: "u1", roles: ["contributor"] } },
        data: { title: "New" },
      });
      expect((await ctx.db.get(id))?.title).toBe("New");

      await expect(
        update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { _id: "u2", roles: ["contributor"] } },
          data: { title: "Nope" },
        }),
      ).rejects.toThrow(VexAccessError);
    });
  });

  test("an organization-scoped rule denies a caller with no organization", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["member"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        orgCollectionSlug: "organizations",
        userRolesField: "roles",
        permissions: {
          member: {
            posts: {
              update: (props) => {
                if (!("organization" in props)) return false;
                const organization = props.organization as { _id?: string } | undefined;
                return organization?._id === "org1";
              },
            },
          },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "s" });
      await update({
        ctx,
        id,
        collection: "posts",
        config,
        auth: { user: { roles: ["member"] }, organization: { _id: "org1" } },
        data: { title: "New" },
      });
      expect((await ctx.db.get(id))?.title).toBe("New");

      await expect(
        update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { roles: ["member"] } }, // no organization
          data: { title: "Nope" },
        }),
      ).rejects.toThrow(VexAccessError);
    });
  });

  test("an unauthenticated caller (no auth at all) fails closed", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["anyone"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: { anyone: { posts: true } },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "s" });
      await expect(
        update({ ctx, id, collection: "posts", config, data: { title: "Nope" } }),
      ).rejects.toThrow(VexAccessError);
    });
  });

  test("a caller with `user: null` fails closed the same as no auth", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["anyone"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: { anyone: { posts: true } },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "s" });
      await expect(
        update({ ctx, id, collection: "posts", config, auth: { user: null }, data: { title: "Nope" } }),
      ).rejects.toThrow(VexAccessError);
    });
  });

  test("update allows a save that resends a denied field unchanged", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["editor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: { posts: { update: () => ({ "*": false, title: true }) } },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "a", slug: "s", featured: true });
      // Full-form submit: `slug`/`featured` are present but unchanged, only
      // `title` (permitted) actually changes.
      await update({
        ctx,
        id,
        collection: "posts",
        config,
        auth: { user: { roles: ["editor"] } },
        data: { title: "b", slug: "s", featured: true },
      });
      expect((await ctx.db.get(id))?.title).toBe("b");
    });
  });

  test("update rejects a save that changes a denied field", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["editor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: { posts: { update: () => ({ "*": false, title: true }) } },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "a", slug: "s", featured: true });
      let caught: unknown;
      try {
        await update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { roles: ["editor"] } },
          data: { title: "a", slug: "s2", featured: true },
        });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(VexAccessError);
      expect((caught as VexAccessError).field).toBe("slug");
      expect((await ctx.db.get(id))?.slug).toBe("s");
    });
  });

  test("update resolves a per-field expression against the STORED document", async () => {
    const config = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["editor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: {
            posts: {
              // `featured` stands in for a price-like field, gated on the
              // STORED `slug` standing in for a status field.
              update: ({ data }: { data?: { slug?: string } }) => ({
                "*": false,
                featured: data?.slug === "draft",
              }),
            },
          },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { title: "t", slug: "published", featured: false });
      let caught: unknown;
      try {
        await update({
          ctx,
          id,
          collection: "posts",
          config,
          auth: { user: { roles: ["editor"] } },
          // The stored `slug` is still "published" at check time — if the
          // callback wrongly read the patch's `slug: "draft"` instead,
          // `featured` would resolve permitted and the denial would land on
          // `slug` instead.
          data: { featured: true, slug: "draft" },
        });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(VexAccessError);
      expect((caught as VexAccessError).field).toBe("featured");
      expect((await ctx.db.get(id))?.featured).toBe(false);
    });
  });

  // Regression (roles read-only bug report): the admin panel's edit view
  // rendered a user's `roles` field disabled for every caller, including an
  // admin — traced to `@vexcms/better-auth`'s field-mapping stamping
  // `admin.readOnly`/`meta.locked` on `roles`, a CLIENT rendering concern
  // unrelated to this server mutation's own RBAC enforcement. This proves the
  // real security boundary: `vex:update` lets an admin write `roles` (the
  // field mapper no longer locking it is what un-blocks the UI control), and
  // still rejects the same write from a non-admin role that was never
  // granted `update` on the resource — matching `defineAccess`'s default-deny
  // posture, same as Better Auth's `input: false` still blocking the field on
  // `/sign-up/email`/`/update-user` (`packages/better-auth/src/adapter.test.ts`).
  test("lets an admin update a user's roles field, but denies the same write to a non-admin role", async () => {
    const usersResource = defineCollection({
      slug: "users",
      timestamps: false,
      fields: { name: text(), roles: text({ admin: { readOnly: false } }) },
    });
    const config = {
      collections: [usersResource],
      access: defineAccess({
        roles: ["admin", "user"] as const,
        resources: [usersResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          admin: { "*": true },
          user: { "*": false },
        },
      }),
    } as unknown as VexConfig;

    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("users", { name: "Jamie", roles: "user" });

      await update({
        ctx,
        id,
        collection: "users",
        config,
        auth: { user: { roles: ["admin"] } },
        data: { roles: "admin" },
      });
      expect((await ctx.db.get(id))?.roles).toBe("admin");

      await expect(
        update({
          ctx,
          id,
          collection: "users",
          config,
          auth: { user: { roles: ["user"] } },
          data: { roles: "admin" },
        }),
      ).rejects.toThrow(VexAccessError);
      expect((await ctx.db.get(id))?.roles).toBe("admin"); // unchanged by the denied write
    });
  });
});

/** Runs `fn` inside a fresh `convexTest` transaction. */
describe("update (server) — updatedAt stamp", () => {
  const stampedConfig = {
    collections: [
      defineCollection({
        slug: "posts",
        fields: { title: text(), slug: text() },
      }),
    ],
  } as unknown as VexConfig;

  test("stamps updatedAt on patch when the collection declares the field", async () => {
    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { slug: "old", title: "Old" });
      await update({
        collection: "posts",
        config: stampedConfig,
        ctx,
        data: { title: "New" },
        id,
      });
      const doc = await ctx.db.get(id);
      // `convex-test` never resolves the `commitTs` placeholder —
      // the real resolved value is only observable against a live Convex
      // backend (dev-deployment smoke check).
      expect(doc?.updatedAt).toBeInstanceOf(CommitTsPlaceholder);
    });
  });

  test("stamps updatedAt on every patch, including a second one", async () => {
    await withTransaction(async (ctx) => {
      const id = await ctx.db.insert("posts", { slug: "old", title: "Old" });
      await update({
        collection: "posts",
        config: stampedConfig,
        ctx,
        data: { title: "First" },
        id,
      });
      const first = (await ctx.db.get(id))?.updatedAt;
      expect(first).toBeInstanceOf(CommitTsPlaceholder);
      await update({
        collection: "posts",
        config: stampedConfig,
        ctx,
        data: { title: "Second" },
        id,
      });
      const second = (await ctx.db.get(id))?.updatedAt;
      expect(second).toBeInstanceOf(CommitTsPlaceholder);
    });
  });
});

describe("update (server) — commitTs on-policy", () => {
  test("an on: 'publish' field is NOT stamped by update()", async () => {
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
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hello", slug: "hello" }),
    );
    await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      update({ ctx, config, collection: "posts", id, data: { title: "Hello 2" } }),
    );
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id));
    expect(doc?.updatedAt).toBeUndefined();
  });
});

async function withTransaction(
  fn: (ctx: GenericMutationCtx<GenericDataModel>) => Promise<void>,
): Promise<void> {
  const t = convexTest(schema, modules);
  await t.run(fn);
}

describe("update (server) — validation and hooks", () => {
  test("a partial update touching one field does not trip required on absent fields", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }), body: text({ required: true }) },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi", body: "Body" } as never),
    );
    await t.run((ctx: GenericMutationCtx<GenericDataModel>) => update({ ctx, config, collection: "posts", id: id as never, data: { title: "Hi 2" } }));
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id as never));
    expect(doc?.title).toBe("Hi 2");
  });

  test("rejects a present field that violates its constraint on a partial update", async () => {
    const collection = defineCollection({ slug: "posts", fields: { title: text({ max: 5 }) } });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi" } as never),
    );
    await expect(
      t.run((ctx: GenericMutationCtx<GenericDataModel>) => update({ ctx, config, collection: "posts", id: id as never, data: { title: "way too long" } })),
    ).rejects.toThrow(ConvexError);
  });

  test("rejects an update to a required array field below its configured min", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text(),
        author: array({ items: text(), required: true, min: 2 }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi" } as never),
    );
    await expect(
      t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
        update({ ctx, config, collection: "posts", id: id as never, data: { author: ["one-author"] } }),
      ),
    ).rejects.toThrow(ConvexError);
  });

  test("accepts a partial update that never touches an optional array field below its own configured min count", async () => {
    // `required` only governs whether the field may be *empty* — an update
    // that never touches it at all is unaffected by its `min`.
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text(),
        author: array({ items: text(), min: 2 }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi" } as never),
    );
    await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      update({ ctx, config, collection: "posts", id: id as never, data: { title: "Hi 2" } }),
    );
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id as never));
    expect(doc?.title).toBe("Hi 2");
  });

  test("rejects an update that supplies an optional array field below its own configured min count", async () => {
    // Regression: min/max is independent of `required` — `required` governs
    // whether the field may be *empty*, not whether a *supplied* value must
    // respect the configured item count (see `array/inputSchema.ts`).
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text(),
        author: array({ items: text(), min: 2 }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const authorId = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("authors", { name: "Ada" } as never),
    );
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi" } as never),
    );
    await expect(
      t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
        update({ ctx, config, collection: "posts", id: id as never, data: { author: [authorId] } }),
      ),
    ).rejects.toThrow(ConvexError);
  });

  test("accepts an update that supplies an optional array field satisfying its own configured min count", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text(),
        author: array({ items: text(), min: 2 }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const authorId1 = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("authors", { name: "Ada" } as never),
    );
    const authorId2 = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("authors", { name: "Grace" } as never),
    );
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Hi", slug: "hi" } as never),
    );
    await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      update({
        ctx,
        config,
        collection: "posts",
        id: id as never,
        data: { author: [authorId1, authorId2] },
      }),
    );
    const doc = await t.run((ctx: GenericMutationCtx<GenericDataModel>) => ctx.db.get(id as never));
    expect(doc?.author).toEqual([authorId1, authorId2]);
  });

  test("beforeChange sees the merged document, so a cross-field rule works on a partial write", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: { title: text(), body: text() },
      hooks: {
        beforeChange: ({ doc }) => {
          if (doc.body && doc.title && doc.body === doc.title) {
            throw new Error("body must differ from title");
          }
          return doc;
        },
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const id = await t.run((ctx: GenericMutationCtx<GenericDataModel>) =>
      ctx.db.insert("posts", { title: "Original", slug: "original", body: "Different" } as never),
    );
    await expect(
      t.run((ctx: GenericMutationCtx<GenericDataModel>) => update({ ctx, config, collection: "posts", id: id as never, data: { body: "Original" } })),
    ).rejects.toThrow(/body must differ from title/);
  });
});

describe("update (server) — versioned collection", () => {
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
        vex_status: "published",
        vex_publishedAt: 1700000000000,
      });
      await update({ ctx, id, collection: "posts", config: versionedConfig, data: { title: "New" } });
      const doc = await ctx.db.get(id);
      expect(doc?.title).toBe("New");
      expect(doc?.vex_status).toBe("published");

      const [version] = await ctx.db.query("vex_versions").collect();
      expect(version?.status).toBe("published");
      expect(version?.documentId).toBe(id);
      expect(version?.publishedAt).toBe(1700000000000);
      expect(version?.snapshot).toMatchObject({ title: "New", slug: "old" });
    });
  });

  test("rejects a draft-row id, telling the caller to use versions.saveDraft", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const publishedId = await ctx.db.insert("posts", {
        title: "Live",
        slug: "live",
        vex_status: "published",
      });
      const draftId = await ctx.db.insert("posts", {
        title: "Live draft",
        slug: "live",
        vex_status: "draft",
        vex_publishedId: publishedId,
      });
      await expect(
        update({
          ctx,
          id: draftId,
          collection: "posts",
          config: versionedConfig,
          data: { title: "Edited" },
        }),
      ).rejects.toThrow(/versions\.saveDraft/);
      // The draft row is left untouched.
      const draft = await ctx.db.get(draftId);
      expect(draft?.title).toBe("Live draft");
    });
  });
});

describe("update (server) — null unsets an optional, non-nullable field", () => {
  test("patching a v.optional(v.bytes()) field with null removes the stored value", async () => {
    const postsWithPayload = defineCollection({
      slug: "posts",
      fields: { title: text(), slug: text(), payload: bytes() },
    });
    const payloadConfig = { collections: [postsWithPayload] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old", payload: new ArrayBuffer(4) });
      await update({ ctx, id, collection: "posts", config: payloadConfig, data: { payload: null } });
      const doc = await ctx.db.get(id);
      expect(doc?.payload).toBeUndefined();
      expect(doc && "payload" in doc).toBe(false);
    });
  });
});

describe("update (server) — undefined unsets a field, same as ctx.db.patch", () => {
  test("patching a v.optional(v.bytes()) field with undefined removes the stored value", async () => {
    const postsWithPayload = defineCollection({
      slug: "posts",
      fields: { title: text(), slug: text(), payload: bytes() },
    });
    const payloadConfig = { collections: [postsWithPayload] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old", payload: new ArrayBuffer(4) });
      await update({ ctx, id, collection: "posts", config: payloadConfig, data: { payload: undefined } });
      const doc = await ctx.db.get(id);
      expect(doc?.payload).toBeUndefined();
      expect(doc && "payload" in doc).toBe(false);
    });
  });

  test("an omitted key leaves the stored value untouched — unlike an explicit undefined", async () => {
    const postsWithPayload = defineCollection({
      slug: "posts",
      fields: { title: text(), slug: text(), payload: bytes() },
    });
    const payloadConfig = { collections: [postsWithPayload] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Old", slug: "old", payload: new ArrayBuffer(4) });
      await update({ ctx, id, collection: "posts", config: payloadConfig, data: { title: "New" } });
      const doc = await ctx.db.get(id);
      expect(doc && "payload" in doc).toBe(true);
    });
  });
});

describe("update (server) — skipValidation", () => {
  test("skipValidation: true lets a duplicate-slug patch through a validator that would otherwise reject it", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text({
          validate: async ({ value, ctx }) => {
            const existing = await ctx.db.query("posts").filter((q) => q.eq(q.field("slug"), value)).first();
            if (existing) throw new Error("Slug must be unique.");
          },
        }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", { title: "Taken", slug: "taken" });
      const otherId = await ctx.db.insert("posts", { title: "Other", slug: "other" });
      await update({ ctx, id: otherId, collection: "posts", config, data: { slug: "taken" }, skipValidation: true });
      const doc = await ctx.db.get(otherId);
      expect(doc?.slug).toBe("taken");
    });
  });

  test("without skipValidation, the same duplicate-slug patch is still rejected", async () => {
    const collection = defineCollection({
      slug: "posts",
      fields: {
        title: text(),
        slug: text({
          validate: async ({ value, ctx }) => {
            const existing = await ctx.db.query("posts").filter((q) => q.eq(q.field("slug"), value)).first();
            if (existing) throw new Error("Slug must be unique.");
          },
        }),
      },
    });
    const config = { collections: [collection] } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      await ctx.db.insert("posts", { title: "Taken", slug: "taken2" });
      const otherId = await ctx.db.insert("posts", { title: "Other", slug: "other2" });
      await expect(
        update({ ctx, id: otherId, collection: "posts", config, data: { slug: "taken2" } }),
      ).rejects.toThrow(ConvexError);
    });
  });
});
