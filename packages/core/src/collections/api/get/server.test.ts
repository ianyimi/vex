import { convexTest } from "convex-test";
import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { describe, expect, test } from "vitest";

import type { VexConfig } from "../../../config";
import type { DocumentBySlug } from "../../../types/generated";
import * as _generatedApi from "../../../db/test/convex/_generated/api";
import schema from "../../../db/test/convex/schema";
import { get } from "./server";
import { defineCollection, text, checkbox } from "../../../index";
import { defineAccess } from "../../../access/config";
import { VexAccessError } from "../../../access";

// ── Minimal VexConfig fixture for depth tests ─────────────────────────────
const fixtureConfig: VexConfig = {
  collections: [
    {
      slug: "posts",
      fields: {
        title: { type: "text" },
        author: { type: "relationship", collection: { slug: "authors" } },
        cover: { type: "upload", to: "images" },
      },
      labels: { singular: "Post", plural: "Posts" },
      admin: { useAsTitle: "title" },
    },
    {
      slug: "authors",
      fields: {
        name: { type: "text" },
        organization: {
          type: "relationship",
          collection: { slug: "organizations" },
        },
      },
      labels: { singular: "Author", plural: "Authors" },
      admin: { useAsTitle: "name" },
    },
    {
      slug: "organizations",
      fields: { name: { type: "text" } },
      labels: { singular: "Organization", plural: "Organizations" },
      admin: { useAsTitle: "name" },
    },
  ],
} as unknown as VexConfig;

const modules: Record<string, () => Promise<unknown>> = {
  "./test/convex/_generated/api": () => Promise.resolve(_generatedApi),
};

describe("get (server)", () => {
  test("returns the doc for an existing id", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", {
          title: "Solo",
          slug: "solo",
        });
        return get({ ctx, id, collection: "posts", config: fixtureConfig });
      },
    );
    expect(doc).toMatchObject({ title: "Solo", slug: "solo" });
  });

  test("returns null for a missing id", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Doomed", slug: "x" });
        await ctx.db.delete(id);
        return get({ ctx, id, collection: "posts", config: fixtureConfig });
      },
    );
    expect(doc).toBeNull();
  });

  test("populate replaces Ids on a single doc", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const authorId = await ctx.db.insert("authors", { name: "Lena" });
        const postId = await ctx.db.insert("posts", {
          title: "Hi",
          slug: "hi",
          author: [authorId],
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return get({
          ctx,
          id: postId,
          populate: { author: true },
        } as any) as Promise<{ author: unknown; [k: string]: unknown } | null>;
      },
    );
    expect((doc?.author as DocumentBySlug["authors"][])?.[0].name).toBe("Lena");
  });
});

describe("get (server) — depth auto-populate", () => {
  test("depth: 1 auto-populates all direct relationship fields on a single doc", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const authorId = await ctx.db.insert("authors", { name: "Lena" });
        const postId = await ctx.db.insert("posts", {
          title: "Hi",
          slug: "hi",
          author: [authorId],
        });
        return get({ ctx, id: postId, collection: "posts", depth: 1, config: fixtureConfig } as any);
      },
    ) as any;
    const author = (doc.author as DocumentBySlug["authors"][])[0];
    expect(author.name).toBe("Lena");
    expect(typeof author._id).toBe("string");
  });

  test("depth: 1 auto-populates an upload field (media doc) on a single doc, the same as relationship fields", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const imageId = await ctx.db.insert("images", { filename: "cover.png" });
        const postId = await ctx.db.insert("posts", { title: "Hi", slug: "hi", cover: [imageId] });
        return get({ ctx, id: postId, collection: "posts", depth: 1, config: fixtureConfig } as any);
      },
    ) as any;
    const cover = doc.cover as { filename: string; _id: string }[];
    expect(cover[0].filename).toBe("cover.png");
    expect(typeof cover[0]._id).toBe("string");
  });

  test("depth: 1 returns null when doc is missing", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Doomed", slug: "x" });
        await ctx.db.delete(id);
        return get({ ctx, id, collection: "posts", depth: 1, config: fixtureConfig } as any);
      },
    );
    expect(doc).toBeNull();
  });

  test("depth: 2 populates nested relationships (posts → authors → organizations)", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const orgId = await ctx.db.insert("organizations", { name: "Vex Inc" });
        const authorId = await ctx.db.insert("authors", {
          name: "Lena",
          organization: [orgId],
        });
        const postId = await ctx.db.insert("posts", {
          title: "Hi",
          slug: "hi",
          author: [authorId],
        });
        return get({ ctx, id: postId, collection: "posts", depth: 2, config: fixtureConfig } as any);
      },
    ) as any;
    const author = (doc.author as DocumentBySlug["authors"][])[0];
    expect(author.name).toBe("Lena");
    const org = (author.organization as unknown as DocumentBySlug["organizations"][])[0];
    expect(org.name).toBe("Vex Inc");
  });

  test("depth: 0 returns raw doc without population", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const authorId = await ctx.db.insert("authors", { name: "Lena" });
        const postId = await ctx.db.insert("posts", {
          title: "Hi",
          slug: "hi",
          author: [authorId],
        });
        return get({ ctx, id: postId, collection: "posts", depth: 0, config: fixtureConfig } as any);
      },
    ) as any;
    // author should still be a raw ID array.
    expect(typeof doc.author[0]).toBe("string");
  });

  test("depth without config returns raw doc (effectivePopulate guard)", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const authorId = await ctx.db.insert("authors", { name: "Lena" });
        const postId = await ctx.db.insert("posts", {
          title: "Hi",
          slug: "hi",
          author: [authorId],
        });
        return get({ ctx, id: postId, depth: 1 } as any);
      },
    ) as any;
    // No config → buildDepthPopulate cannot run → raw ID preserved.
    expect(typeof doc.author[0]).toBe("string");
  });
});

// ── RBAC read-enforcement fixture ─────────────────────────────────────────
const postsResource = defineCollection({
  slug: "posts",
  fields: { title: text(), slug: text() },
});

const rbacConfig = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["admin", "restricted"] as const,
    resources: [postsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      admin: { posts: true },
      restricted: { posts: { read: false } },
    },
  }),
} as unknown as VexConfig;

const restrictedAuth = { user: { _id: "u1", roles: ["restricted"] } };
const adminAuth = { user: { _id: "u2", roles: ["admin"] } };

describe("get (server) — read RBAC enforcement", () => {
  test("denies an un-populated read (regression: check must precede the early return)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Secret", slug: "secret" });
        return get({ ctx, id, collection: "posts", config: rbacConfig, auth: restrictedAuth } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("denies a populated read too (enforced before populate work)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Secret", slug: "secret" });
        return get({
          ctx,
          id,
          collection: "posts",
          populate: { author: true },
          config: rbacConfig,
          auth: restrictedAuth,
        } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("denies an unauthenticated read when access is configured (fail-closed)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Secret", slug: "secret" });
        return get({ ctx, id, collection: "posts", config: rbacConfig } as any); // no auth
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("allows a read for a permitted role", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({ ctx, id, collection: "posts", config: rbacConfig, auth: adminAuth } as any);
    });
    expect(doc).toMatchObject({ title: "Public", slug: "public" });
  });

  test("skips the check when no access config is set (RBAC off)", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Open", slug: "open" });
      return get({ ctx, id, collection: "posts", config: fixtureConfig, auth: restrictedAuth } as any);
    });
    expect(doc).toMatchObject({ title: "Open" });
  });

  test("returns null for a missing doc without a permission check", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Gone", slug: "gone" });
      await ctx.db.delete(id);
      return get({ ctx, id, collection: "posts", config: rbacConfig, auth: restrictedAuth } as any);
    });
    expect(doc).toBeNull();
  });
});

describe("get (server) — a collection absent from access.resources entirely", () => {
  // Regression: an internal self-identity lookup (session/user/organization,
  // resolving WHO the caller is before any permission check can run) reads a
  // collection that was never declared a `defineAccess` resource at all — not
  // merely an undeclared action on a declared one. The deny-by-default
  // posture (P-007) applies just the same, for every role, so this read must
  // go through `access: { bypass: true }` rather than relying on an absent
  // declaration to mean "allow".
  test("denies even an admin-role caller when the resource itself is undeclared", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("authors", { name: "Lena" });
        return get({ ctx, id, collection: "authors", config: rbacConfig, auth: adminAuth } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("access: { bypass: true } restores the read regardless of the undeclared resource", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("authors", { name: "Lena" });
      return get({
        ctx,
        id,
        collection: "authors",
        config: rbacConfig,
        auth: adminAuth,
        access: { bypass: true },
      } as any);
    });
    expect(doc).toMatchObject({ name: "Lena" });
  });
});

// ── Constraint-object and callback forms interpreted against ONE document ──
const constrainedPostsResource = defineCollection({
  slug: "posts",
  // `featured` declares a real index, matching what `vex generate` would emit —
  // config-time index validation (`validateAccessConfig`, run from `defineConfig`)
  // is not exercised by this file, which builds `VexConfig` by hand.
  fields: { title: text(), slug: text(), featured: checkbox({ index: "by_featured" }) },
});

const contributorAuth = { user: { _id: "u1", roles: "contributor" } };

const dataCallbackAccess = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["contributor"] as const,
    resources: [constrainedPostsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      // A bare callback that reads `data` — `get` always supplies it, so this
      // is answered exactly, never through the no-data capability probe.
      contributor: { posts: { read: ({ data }) => data.featured === true } },
    },
  }),
} as unknown as VexConfig;

const undefinedCallbackAccess = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["contributor"] as const,
    resources: [constrainedPostsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      // Never reads `data` and never returns a boolean — an inconclusive
      // callback result is normalized to `false` (deny), never an implicit
      // allow.
      contributor: { posts: { read: () => undefined } },
    },
  }),
} as unknown as VexConfig;

const constraintOnlyAccess = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["contributor"] as const,
    resources: [constrainedPostsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      contributor: {
        posts: {
          read: { where: ({ q }) => q.eq("featured", true) },
        },
      },
    },
  }),
} as unknown as VexConfig;

const constraintPlusFilterAccess = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["contributor"] as const,
    resources: [constrainedPostsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      contributor: {
        posts: {
          read: {
            withIndex: { name: "by_featured", range: (ix) => ix.eq("featured", true) },
            // Augments `withIndex` — never a substitute. Both must hold.
            filter: ({ data }) => data.slug !== "hidden",
          },
        },
      },
    },
  }),
} as unknown as VexConfig;

const constraintBooleanShortCircuitAccess = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["contributor"] as const,
    resources: [constrainedPostsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      contributor: {
        // Never touches `q` — resolves straight to a flat verdict per caller,
        // which `resolveConstrainedCheck` must honor WITHOUT ever consulting
        // the document (it returns the boolean outcome before the per-doc
        // interpretation branch even runs).
        posts: { read: { where: ({ user }) => user._id === "vip" } },
      },
    },
  }),
} as unknown as VexConfig;

const vipAuth = { user: { _id: "vip", roles: "contributor" } };

const anonReadConfig = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["admin", "guest"] as const,
    anonRole: "guest",
    resources: [postsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      admin: { posts: true },
      guest: { posts: { read: true } },
    },
  }),
} as unknown as VexConfig;

describe("get (server) — per-document callback checks", () => {
  test("a data-reading callback denies by throwing, not by returning null/undefined", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "Draft", slug: "draft", featured: false });
        return get({ ctx, id, collection: "posts", config: dataCallbackAccess, auth: contributorAuth } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("a data-reading callback allows and returns the doc when it evaluates true", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Live", slug: "live", featured: true });
      return get({ ctx, id, collection: "posts", config: dataCallbackAccess, auth: contributorAuth } as any);
    });
    expect(doc).toMatchObject({ title: "Live", featured: true });
  });

  test("a callback resolving to undefined denies (inconclusive is never an implicit allow)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "X", slug: "x", featured: true });
        return get({
          ctx,
          id,
          collection: "posts",
          config: undefinedCallbackAccess,
          auth: contributorAuth,
        } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });
});

describe("get (server) — constraint-object form interpreted against the fetched document", () => {
  test("allowed row (constraint holds): returns the document", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Yes", slug: "yes", featured: true });
      return get({ ctx, id, collection: "posts", config: constraintOnlyAccess, auth: contributorAuth } as any);
    });
    expect(doc).toMatchObject({ title: "Yes" });
  });

  test("denied row (constraint fails): throws rather than returning a doc", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id = await ctx.db.insert("posts", { title: "No", slug: "no", featured: false });
        return get({ ctx, id, collection: "posts", config: constraintOnlyAccess, auth: contributorAuth } as any);
      }),
    ).rejects.toThrow(VexAccessError);
  });

  test("constraints AND sibling filter: both must hold, not either", async () => {
    const t = convexTest(schema, modules);
    const [allowed, deniedByFilter, deniedByConstraint] = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const okId = await ctx.db.insert("posts", { title: "OK", slug: "a", featured: true });
        const hiddenId = await ctx.db.insert("posts", { title: "Hidden", slug: "hidden", featured: true });
        const unfeaturedId = await ctx.db.insert("posts", { title: "Un", slug: "b", featured: false });

        const okResult = await get({
          ctx,
          id: okId,
          collection: "posts",
          config: constraintPlusFilterAccess,
          auth: contributorAuth,
        } as any);

        // Errors are not valid Convex return values — capture "did it throw
        // VexAccessError" as a plain boolean instead of the caught object.
        let hiddenDenied = false;
        try {
          await get({
            ctx,
            id: hiddenId,
            collection: "posts",
            config: constraintPlusFilterAccess,
            auth: contributorAuth,
          } as any);
        } catch (e) {
          hiddenDenied = e instanceof VexAccessError;
        }

        let unfeaturedDenied = false;
        try {
          await get({
            ctx,
            id: unfeaturedId,
            collection: "posts",
            config: constraintPlusFilterAccess,
            auth: contributorAuth,
          } as any);
        } catch (e) {
          unfeaturedDenied = e instanceof VexAccessError;
        }

        return [okResult, hiddenDenied, unfeaturedDenied];
      },
    );
    expect(allowed).toMatchObject({ title: "OK" });
    // Constraint holds (featured) but the sibling filter denies it (slug "hidden").
    expect(deniedByFilter).toBe(true);
    // Constraint itself fails — the sibling filter is never reached.
    expect(deniedByConstraint).toBe(true);
  });

  test("a withIndex/where callback that short-circuits to a boolean bypasses per-document interpretation entirely", async () => {
    const t = convexTest(schema, modules);
    const [vipOnUnfeatured, contributorOnFeaturedDenied] = await t.run(
      async (ctx: GenericMutationCtx<GenericDataModel>) => {
        const id1 = await ctx.db.insert("posts", { title: "A", slug: "a", featured: false });
        const id2 = await ctx.db.insert("posts", { title: "B", slug: "b", featured: true });
        const asVip = await get({
          ctx,
          id: id1,
          collection: "posts",
          config: constraintBooleanShortCircuitAccess,
          auth: vipAuth,
        } as any);
        let asContributorDenied = false;
        try {
          await get({
            ctx,
            id: id2,
            collection: "posts",
            config: constraintBooleanShortCircuitAccess,
            auth: contributorAuth,
          } as any);
        } catch (e) {
          asContributorDenied = e instanceof VexAccessError;
        }
        return [asVip, asContributorDenied];
      },
    );
    // The doc is NOT featured, yet the "vip" caller's callback short-circuited
    // to `true` without ever touching `featured` — the boolean short-circuit
    // bypasses document interpretation altogether.
    expect(vipOnUnfeatured).toMatchObject({ title: "A" });
    // The doc IS featured, yet a non-vip caller is still denied — the
    // callback resolved to `false` and never consulted the document either.
    expect(contributorOnFeaturedDenied).toBe(true);
  });

});

describe("get (server) — anonRole participates in RBAC like any other role", () => {
  test("an unauthenticated caller resolves through anonRole and is allowed by its rule", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({ ctx, id, collection: "posts", config: anonReadConfig } as any); // no auth
    });
    expect(doc).toMatchObject({ title: "Public" });
  });
});

describe("get (server) — existence is not observable through access state", () => {
  test("a missing doc returns the identical result whether the rule would permit or deny it", async () => {
    const t = convexTest(schema, modules);
    const [asAdmin, asRestricted] = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Gone", slug: "gone" });
      await ctx.db.delete(id);
      const admin = await get({ ctx, id, collection: "posts", config: rbacConfig, auth: adminAuth } as any);
      const restricted = await get({
        ctx,
        id,
        collection: "posts",
        config: rbacConfig,
        auth: restrictedAuth,
      } as any);
      return [admin, restricted];
    });
    expect(asAdmin).toBeNull();
    expect(asRestricted).toBeNull();
    expect(asAdmin).toBe(asRestricted);
  });
});

// ── Field-level read shaping ─────────────────────────────────────────────
const fieldMapRbacConfig = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["editor"] as const,
    resources: [postsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      editor: {
        posts: {
          read: ({ data }: { data?: { slug?: string } }) => ({
            "*": true,
            title: data?.slug === "draft",
          }),
        },
      },
    },
  }),
} as unknown as VexConfig;

const editorAuth = { user: { _id: "u3", roles: ["editor"] } };

describe("get (server) — field-level read shaping", () => {
  test("strips a field denied by the read action", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({ ctx, id, collection: "posts", config: fieldMapRbacConfig, auth: editorAuth } as any);
    });
    expect((doc as any).slug).toBe("public");
    expect((doc as any).title).toBeUndefined();
  });

  test("returns documents unchanged when the read action declares no map (regression)", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({ ctx, id, collection: "posts", config: rbacConfig, auth: adminAuth } as any);
    });
    expect(doc).toMatchObject({ title: "Public", slug: "public" });
  });

  // `_creationTime` survives HERE because this map's wildcard is `true` and
  // never explicitly names it — NOT because it's unconditionally exempt like
  // `_id` (`_creationTime` IS a real, gateable field-permission key now).
  // The companion test below proves it actually strips once a map
  // explicitly denies it.
  test("_id always survives; _creationTime survives here too, because the wildcard covers it (not because it's exempt)", async () => {
    const t = convexTest(schema, modules);
    const doc = (await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({
        ctx,
        id,
        collection: "posts",
        config: fieldMapRbacConfig,
        auth: editorAuth,
      } as unknown as Parameters<typeof get>[0]);
    })) as Record<string, unknown>;
    expect(doc._id).toBeDefined();
    expect(doc._creationTime).toBeDefined();
  });

  test("strips _creationTime, updatedAt, and vex_status when a map explicitly denies them, exactly like any other field (\"access-system-fields\")", async () => {
    const systemFieldsDeniedConfig = {
      ...fixtureConfig,
      access: defineAccess({
        roles: ["editor"] as const,
        resources: [postsResource],
        userCollectionSlug: "users",
        userRolesField: "roles",
        permissions: {
          editor: {
            posts: {
              read: () => ({ "*": true, _creationTime: false, updatedAt: false, vex_status: false }),
            },
          },
        },
      }),
    } as unknown as VexConfig;
    const t = convexTest(schema, modules);
    const doc = (await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", {
        title: "Public",
        slug: "public",
        updatedAt: 123,
        vex_status: "published",
      });
      return get({
        ctx,
        id,
        collection: "posts",
        config: systemFieldsDeniedConfig,
        auth: editorAuth,
      } as unknown as Parameters<typeof get>[0]);
    })) as Record<string, unknown>;
    expect(doc._id).toBeDefined();
    expect(doc.title).toBe("Public");
    expect(doc._creationTime).toBeUndefined();
    expect(doc.updatedAt).toBeUndefined();
    expect(doc.vex_status).toBeUndefined();
  });

  test("strips per document when the map's value is an expression over the document", async () => {
    const t = convexTest(schema, modules);
    const [draft, published] = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const draftId = await ctx.db.insert("posts", { title: "Draft post", slug: "draft" });
      const publishedId = await ctx.db.insert("posts", { title: "Published post", slug: "public" });
      return [
        await get({ ctx, id: draftId, collection: "posts", config: fieldMapRbacConfig, auth: editorAuth } as any),
        await get({
          ctx,
          id: publishedId,
          collection: "posts",
          config: fieldMapRbacConfig,
          auth: editorAuth,
        } as any),
      ];
    });
    expect((draft as any).title).toBe("Draft post");
    expect((published as any).title).toBeUndefined();
  });

  test("does not DENY a read when the read action returns a map", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Public", slug: "public" });
      return get({ ctx, id, collection: "posts", config: fieldMapRbacConfig, auth: editorAuth } as any);
    });
    expect(doc).not.toBeNull();
  });
});

describe("get (server) — drafts fallback", () => {
  const versionedPosts = defineCollection({
    slug: "posts",
    fields: { title: text(), slug: text() },
    versions: { drafts: true },
  });
  const draftsConfig = {
    collections: [versionedPosts],
    access: defineAccess({
      roles: ["editor", "viewer"] as const,
      resources: [versionedPosts],
      userCollectionSlug: "users",
      userRolesField: "roles",
      permissions: {
        editor: { posts: { read: true, readDrafts: true } },
        viewer: { posts: { read: true } },
      },
    }),
  } as unknown as VexConfig;
  const editorAuth = { user: { _id: "e1", roles: ["editor"] } };
  const viewerAuth = { user: { _id: "v1", roles: ["viewer"] } };

  async function seedPair(ctx: GenericMutationCtx<GenericDataModel>) {
    const publishedId = await ctx.db.insert("posts", {
      title: "Live",
      slug: "doc",
      vex_status: "published",
    });
    const draftId = await ctx.db.insert("posts", {
      title: "Draft",
      slug: "doc",
      vex_status: "draft",
      vex_publishedId: publishedId,
    });
    return { publishedId, draftId };
  }

  // The edit view always sends `drafts: true` for a versioned collection; a
  // caller without `readDrafts` must still open a published document.
  test("drafts: true without readDrafts returns the published row instead of throwing", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const { publishedId } = await seedPair(ctx);
      return get({ ctx, id: publishedId, collection: "posts", config: draftsConfig, auth: viewerAuth, drafts: true });
    });
    expect(doc?.title).toBe("Live");
  });

  test("drafts: true without readDrafts returns null for a draft row (not found, not a permission error)", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const { draftId } = await seedPair(ctx);
      return get({ ctx, id: draftId, collection: "posts", config: draftsConfig, auth: viewerAuth, drafts: true });
    });
    expect(doc).toBeNull();
  });

  test("drafts: true with readDrafts returns the draft row", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const { draftId } = await seedPair(ctx);
      return get({ ctx, id: draftId, collection: "posts", config: draftsConfig, auth: editorAuth, drafts: true });
    });
    expect(doc?.title).toBe("Draft");
  });

  test("drafts: true with readDrafts on the PUBLISHED id returns its draft, like find", async () => {
    const t = convexTest(schema, modules);
    const { doc, draftId } = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const { publishedId, draftId } = await seedPair(ctx);
      return {
        draftId,
        doc: await get({ ctx, id: publishedId, collection: "posts", config: draftsConfig, auth: editorAuth, drafts: true }),
      };
    });
    expect(doc?._id).toBe(draftId);
    expect(doc?.title).toBe("Draft");
  });

  test("without drafts: true the published id returns the published row", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const { publishedId } = await seedPair(ctx);
      return get({ ctx, id: publishedId, collection: "posts", config: draftsConfig, auth: editorAuth });
    });
    expect(doc?.title).toBe("Live");
  });
});

describe("get (server) — commitTs ms conversion", () => {
  const commitTsConfig: VexConfig = {
    collections: [
      {
        slug: "posts",
        fields: { title: { type: "text" }, updatedAt: { type: "commitTs", on: "save" } },
        labels: { singular: "Post", plural: "Posts" },
        admin: { useAsTitle: "title" },
      },
    ],
  } as unknown as VexConfig;

  test("converts a resolved-bigint commitTs field to a plain ms number", async () => {
    const t = convexTest(schema, modules);
    const resolvedNs = BigInt(1_700_000_000_000) * BigInt(1_000_000);
    const { id, doc } = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Hello", slug: "hello", updatedAt: resolvedNs });
      return { id, doc: await get({ ctx, id, collection: "posts", config: commitTsConfig }) };
    });
    expect(id).toBeDefined();
    const result = doc as unknown as Record<string, unknown>;
    expect(typeof result.updatedAt).toBe("number");
    expect(result.updatedAt).toBe(1_700_000_000_000);
  });

  // Regression (D7 run-through, 2026-11-09): `get` only searched
  // `config.collections`, so a media document's `updatedAt` reached the admin
  // as a raw `bigint` after its first edit.
  test("converts a media collection's commitTs field to ms", async () => {
    const t = convexTest(schema, modules);
    const resolvedNs = BigInt(1_700_000_000_000) * BigInt(1_000_000);
    const mediaOnly = { collections: [], mediaCollections: commitTsConfig.collections } as unknown as VexConfig;
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const id = await ctx.db.insert("posts", { title: "Hello", slug: "hello", updatedAt: resolvedNs });
      return get({ ctx, id, collection: "posts", config: mediaOnly });
    });
    expect((doc as unknown as Record<string, unknown>).updatedAt).toBe(1_700_000_000_000);
  });
});

// ── Populate honors the target collection's own read rule ────────────────
const authorsResource = defineCollection({
  slug: "authors",
  fields: { name: text() },
});

const populateRbacConfig = {
  ...fixtureConfig,
  access: defineAccess({
    roles: ["editorNoAuthorRead"] as const,
    resources: [postsResource, authorsResource],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: {
      editorNoAuthorRead: { posts: { read: true }, authors: { read: false } },
    },
  }),
} as unknown as VexConfig;

const editorNoAuthorReadAuth = { user: { _id: "u4", roles: ["editorNoAuthorRead"] } };

describe("get (server) — populate honors the target collection's own read rule", () => {
  test("a populated target the caller cannot read on its own collection becomes a HiddenDocument placeholder", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const authorId = await ctx.db.insert("authors", { name: "Lena" });
      const postId = await ctx.db.insert("posts", { title: "Hi", slug: "hi", author: [authorId] });
      return get({
        ctx,
        id: postId,
        collection: "posts",
        populate: { author: true },
        config: populateRbacConfig,
        auth: editorNoAuthorReadAuth,
      } as any);
    });
    const author = (doc as unknown as Record<string, unknown>).author as Record<string, unknown>[];
    expect(author).toHaveLength(1);
    expect(author[0]).toMatchObject({ code: "ACCESS_DENIED", resource: "authors", action: "read" });
    expect(author[0].name).toBeUndefined();
  });

  test("access.bypass: true still populates the target in full, even though the config denies it", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx: GenericMutationCtx<GenericDataModel>) => {
      const authorId = await ctx.db.insert("authors", { name: "Lena" });
      const postId = await ctx.db.insert("posts", { title: "Hi", slug: "hi", author: [authorId] });
      return get({
        ctx,
        id: postId,
        collection: "posts",
        populate: { author: true },
        config: populateRbacConfig,
        auth: editorNoAuthorReadAuth,
        access: { bypass: true },
      } as any);
    });
    const author = (doc as unknown as Record<string, unknown>).author as Record<string, unknown>[];
    expect(author[0].name).toBe("Lena");
  });
});
