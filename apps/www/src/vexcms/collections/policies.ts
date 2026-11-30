import { date, defineCollection, richtext, text, textarea } from "@vexcms/core"
import { assertUniqueAmongPublished } from "@vexcms/core/server"

import { TABLE_SLUG_IMAGES, TABLE_SLUG_POLICIES } from "~/db/constants"

/**
 * The legal-document collection: terms, refund policy, privacy notice.
 * Mirrors `posts` — long richtext documents an editor
 * maintains, with drafts, autosave and live preview, rather than
 * `siteSettings` fields, which carry no per-document drafts or preview.
 */
export const policies = defineCollection({
  slug: TABLE_SLUG_POLICIES,
  interfaceName: "Policy",
  labels: {
    singular: "Policy",
    plural: "Policies",
  },
  admin: {
    useAsTitle: "title",
    icon: "Scale",
    view: {
      searchFields: ["title", "slug"],
    },
    livePreview: {
      url: (policy) => `/${policy.slug}`,
    },
  },
  versions: {
    drafts: true,
    autosave: {
      enabled: true,
    },
  },
  fields: {
    title: text({
      label: "Title",
      required: true,
      searchIndex: { name: "search_policies_title", filterFields: [] },
    }),
    slug: text<typeof TABLE_SLUG_POLICIES>({
      label: "Slug",
      required: true,
      index: "by_slug",
      searchIndex: { name: "search_policies_slug", filterFields: [] },
      description: "URL-friendly policy path, e.g. terms.",
      validate: async ({ value, doc, ctx }) => {
        await assertUniqueAmongPublished({
          ctx,
          collection: TABLE_SLUG_POLICIES,
          indexName: "by_slug",
          field: "slug",
          value,
          excludeId: doc._id,
        })
      },
    }),
    lastUpdated: date({
      label: "Last updated",
      required: true,
      time: { hidden: true },
    }),
    description: textarea({
      label: "Description",
      description: "One or two sentences used as the page's meta description in search results and link previews.",
    }),
    body: richtext({
      label: "Body",
      required: true,
      mediaCollectionSlug: TABLE_SLUG_IMAGES,
    }),
  },
})
