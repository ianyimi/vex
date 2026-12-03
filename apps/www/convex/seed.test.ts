// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import { TABLE_SLUG_POLICIES, TABLE_SLUG_POSTS } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"
import { create, find } from "~/vexcms/api"

// Warm-up: the first `t.mutation` into `convex/seed.ts` otherwise pays
// `vex.config.server`'s cold start (evaluating the whole site config) inside
// whichever case runs first — see `readOnlyAccess.test.ts`'s note on the
// same cost. Importing it here moves that cost to file collection, which has
// no per-test timeout.
import "./vex"
import { internal } from "./_generated/api"

const ANNOUNCEMENT_SLUG = "vexcms-0-1-0"

/**
 * `seed:reinit`'s D1 publish guard for the launch announcement
 * (`post:vexcms-0-1-0`): patch mode must never silently unpublish or reset
 * a post an admin already published, even though this file still hard-codes
 * `vex_status: "draft"` pre-D1. See `seed.ts`'s "D1 publish guard" comment
 * just above the announcement's insert/patch/skip block.
 */
describe("seed:reinit — announcement post D1 publish guard", () => {
  it("leaves a published row untouched (status and body) when the seed doc is still a draft", async () => {
    const t = createConvexTest()
    const publishedBody = [{ type: "p", children: [{ text: "The real launch post, written by the admin." }] }]
    await t.run((ctx) =>
      create({
        access: { bypass: true },
        collection: TABLE_SLUG_POSTS,
        ctx,
        data: {
          title: "VexCMS 0.1.0 is here",
          slug: ANNOUNCEMENT_SLUG,
          excerpt: "The real excerpt the admin wrote.",
          body: publishedBody,
        },
        status: "published",
      }),
    )

    const report = await t.mutation(internal.seed.reinit, {})

    expect(report.skipped).toContain(`post:${ANNOUNCEMENT_SLUG} (published in admin; seed is draft)`)
    expect(report.patched).not.toContain(`post:${ANNOUNCEMENT_SLUG}`)
    const [doc] = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_POSTS, ctx, drafts: true, withIndex: { name: "by_slug", range: (q) => q.eq("slug", ANNOUNCEMENT_SLUG) } }))
    expect(doc?.vex_status).toBe("published")
    expect(doc?.title).toBe("VexCMS 0.1.0 is here")
    expect(doc?.excerpt).toBe("The real excerpt the admin wrote.")
    expect(doc?.body).toEqual(publishedBody)
  })

  it("inserts the announcement as a draft when no row exists yet", async () => {
    const t = createConvexTest()

    const report = await t.mutation(internal.seed.reinit, {})

    expect(report.created).toContain(`post:${ANNOUNCEMENT_SLUG}`)
    const [doc] = await t.run((ctx) =>
      find({
        access: { bypass: true },
        collection: TABLE_SLUG_POSTS,
        ctx,
        drafts: true,
        withIndex: { name: "by_slug", range: (q) => q.eq("slug", ANNOUNCEMENT_SLUG) },
      }),
    )
    expect(doc?.vex_status).toBe("draft")
    expect(doc?.title).toBe("VexCMS 0.1.0")
  })

  it("patches a draft-only row in place with the current seeded copy", async () => {
    const t = createConvexTest()
    await t.run((ctx) =>
      create({
        access: { bypass: true },
        collection: TABLE_SLUG_POSTS,
        ctx,
        data: {
          title: "Stale draft title",
          slug: ANNOUNCEMENT_SLUG,
          excerpt: "Stale excerpt.",
          body: [{ type: "p", children: [{ text: "Stale body." }] }],
        },
        status: "draft",
      }),
    )

    const report = await t.mutation(internal.seed.reinit, {})

    expect(report.patched).toContain(`post:${ANNOUNCEMENT_SLUG}`)
    const [doc] = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_POSTS, ctx, drafts: true, withIndex: { name: "by_slug", range: (q) => q.eq("slug", ANNOUNCEMENT_SLUG) } }))
    expect(doc?.vex_status).toBe("draft")
    expect(doc?.title).toBe("VexCMS 0.1.0")
    expect(JSON.stringify(doc?.body)).toContain("PLACEHOLDER")
  })
})

describe("seed — legal pages and founding services", () => {
  it("creates the policies and the founding/services pages on the first run", async () => {
    const t = createConvexTest()

    const report = await t.mutation(internal.seed.init, {})

    expect(report.created).toContain("policy:terms")
    expect(report.created).toContain("policy:refunds")
    expect(report.created).toContain("policy:privacy")
    expect(report.created).toContain("page:founding")
    expect(report.created).toContain("page:services")
    expect(report.created).not.toContain("page:privacy")
  })

  it("patches the policies and pages on a second reinit run, leaving exactly 3 published policies", async () => {
    const t = createConvexTest()
    await t.mutation(internal.seed.init, {})

    const report = await t.mutation(internal.seed.reinit, {})

    expect(report.patched).toContain("policy:terms")
    expect(report.patched).toContain("policy:refunds")
    expect(report.patched).toContain("policy:privacy")
    expect(report.patched).toContain("page:founding")
    expect(report.patched).toContain("page:services")

    const policies = await t.run((ctx) => find({ access: { bypass: true }, collection: TABLE_SLUG_POLICIES, ctx, drafts: true }))
    expect(policies).toHaveLength(3)
    for (const policy of policies) {
      expect(policy.vex_status).toBe("published")
      expect(policy.body.length).toBeGreaterThan(0)
    }
  })
})
