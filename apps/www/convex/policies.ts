import { v } from "convex/values"

import { TABLE_SLUG_POLICIES } from "~/db/constants"
import { find, publishedSlugs as readPublishedSlugs } from "~/vexcms/api"

import { query } from "./_generated/server"

/**
 * Returns the policy document matching the given slug.
 *
 * Uses the `by_slug` index for efficient lookup. Returns an empty array if
 * no policy with that slug exists (callers 404 or render nothing, depending
 * on whether they're the full page or the intercepted modal).
 *
 * Access is bypassed: read at build/request time by anonymous visitors on
 * the public `/terms`, `/refunds` and `/privacy` routes, who carry no
 * session and would otherwise be filtered out by the default-deny RBAC
 * posture.
 *
 * @param args.slug - URL slug to look up (e.g. `"terms"`)
 * @returns Array containing the matching `Policy` document, or empty if not found.
 */
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    return await find({
      ctx,
      collection: TABLE_SLUG_POLICIES,
      withIndex: {
        name: "by_slug",
        range: (q) => q.eq("slug", slug),
      },
      limit: 1,
      access: {
        bypass: true,
      },
    })
  },
})

/**
 * Returns the policy matching `slug`, preferring its draft row when one
 * exists — the live-preview base layer's authenticated counterpart to
 * `getBySlug`, same contract as `posts.getBySlugPreview`. Called only when
 * `PolicyContent.tsx`'s `useIsLivePreviewActive` detects an active preview
 * session.
 *
 * Passes `drafts: true` with NO `access` override, so `find`'s own fallback
 * decides: a session granted `readDrafts` on `policies` (`~/auth/access.ts`)
 * gets the draft-merged row; everyone else — including a caller whose
 * live-preview session just expired — silently falls back to the published
 * row instead of being denied the row entirely. A draft never reaches a
 * caller without `readDrafts`.
 *
 * @param args.slug - The policy slug to preview.
 * @returns The draft row if the caller may read drafts, else the published row,
 *   else `[]`.
 */
export const getBySlugPreview = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const matches = await find({
      ctx,
      collection: TABLE_SLUG_POLICIES,
      withIndex: {
        name: "by_slug",
        range: (q) => q.eq("slug", slug),
      },
      drafts: true,
    })
    const draft = matches.find((doc) => doc.vex_status === "draft")
    return draft ? [draft] : matches.filter((doc) => doc.vex_status === "published")
  },
})

/**
 * Returns `{ slug, createdAt, updatedAt? }` for every published policy document.
 *
 * Consumed by `app/sitemap.ts`. Access is bypassed for the same reason
 * `getBySlug` bypasses it: read at build time by anonymous crawlers, who
 * carry no session.
 */
export const publishedSlugs = query({
  args: {},
  handler: async (ctx) => {
    return await readPublishedSlugs({
      access: { bypass: true },
      collection: TABLE_SLUG_POLICIES,
      ctx,
    })
  },
})
