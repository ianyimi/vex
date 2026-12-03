import type { DataModel } from "@convex/_generated/dataModel"

import {
  array,
  beforeChangeHook,
  checkbox,
  date,
  defineCollection,
  group,
  relationship,
  richtext,
  text,
  textarea,
  upload,
  url,
} from "@vexcms/core"
import { assertUniqueAmongPublished } from "@vexcms/core/server"

import { TABLE_SLUG_IMAGES, TABLE_SLUG_POSTS, TABLE_SLUG_USERS } from "~/db/constants"

/**
 * Example collection: a blog post that uses most collection and field options
 * once. Copy what you need into your own collections, then delete this one.
 *
 * To remove it, delete this file and every line marked `Example: posts`:
 * - `./index.ts` (the `export * from "./posts"` line)
 * - `src/vex.config.ts` (the `posts` import and its `collections` entry)
 * - `src/auth/access.ts` (the `posts` import, resource, and each role's `posts` block)
 * - `convex/schema.ts` (the `posts` import and table)
 * then run `vex dev` to regenerate the schema. `TABLE_SLUG_POSTS` and
 * `@vexcms/richtext-plate` can stay or go; nothing else depends on them.
 *
 * Who may do what with posts lives in `src/auth/access.ts`, not here.
 */
export const posts = defineCollection({
  slug: TABLE_SLUG_POSTS,
  // Name of the generated TypeScript type in `src/vex.types.ts`.
  interfaceName: "Post",
  labels: { singular: "Post", plural: "Posts" },
  admin: {
    // The field shown as the document's title in lists, breadcrumbs and pickers.
    useAsTitle: "title",
    // Any lucide-react icon name.
    icon: "FilePen",
    view: {
      // List columns, in order. Fields not named here can still be shown from the column menu.
      columns: ["title", "slug", "author", "publishedAt", "featured"],
      // Default sort. A sortable field must lead an index (`publishedAt` declares one below).
      sort: { field: "publishedAt", order: "desc" },
      // Fields the list search bar queries. Each needs its own `searchIndex`.
      searchFields: ["title", "slug"],
    },
  },
  // Drafts: edits save as a draft until someone with `publish` access publishes them.
  // Every save is also kept as a version you can restore.
  versions: {
    drafts: true,
    autosave: { enabled: true },
  },
  hooks: {
    // Runs on the server before every save (create, draft save, publish), before
    // validation. Return the document to write. Here: when `author` is empty,
    // set it to whoever is saving. `beforeChangeHook` types `ctx` against this
    // project's `DataModel`; an inline `beforeChange: async ({ doc }) => doc` works too.
    //
    // `vex` is the same read-only API a field's `validate()` and a live-preview
    // resolver receive — it reads another collection (here, `users`) without the
    // import-cycle a bound `~/vexcms/api` import would create from inside a
    // collection file, and without reaching into `ctx.db` directly (P-031).
    // `access: { bypass: true }` is needed here: the signed-in author has no
    // `read` access on `users` by default (`~/auth/access.ts`), only on their
    // own row through other rules, and this lookup is by `email`, not by id.
    beforeChange: beforeChangeHook<typeof TABLE_SLUG_POSTS, DataModel>(
      TABLE_SLUG_POSTS,
      async ({ doc, ctx, vex }) => {
        if (doc.author?.length) {
          return doc
        }
        const email = (await ctx.auth.getUserIdentity())?.email
        if (!email) {
          return doc
        }
        const author = await vex.find({
          collection: TABLE_SLUG_USERS,
          withIndex: { name: "by_email", range: (q) => q.eq("email", email) },
          unique: true,
          access: { bypass: true },
        })
        return author ? { ...doc, author: [author._id] } : doc
      },
    ),
  },
  fields: {
    title: text({
      label: "Title",
      required: true,
      searchIndex: { name: "search_posts_title", filterFields: [] },
    }),
    slug: text<typeof TABLE_SLUG_POSTS>({
      label: "Slug",
      required: true,
      description: "URL path, e.g. hello-world. Unique among published posts.",
      index: "by_slug",
      searchIndex: { name: "search_posts_slug", filterFields: [] },
      // There is no `unique: true`; uniqueness is a server-side check in `validate`.
      validate: async ({ value, doc, vex }) => {
        await assertUniqueAmongPublished({
          vex,
          collection: TABLE_SLUG_POSTS,
          indexName: "by_slug",
          field: "slug",
          value,
          excludeId: doc._id,
        })
      },
    }),
    // Relationship to the Better Auth `user` collection. Set by the hook above when
    // empty; editors cannot change it afterwards (field-level rule in `access.ts`).
    author: relationship({
      label: "Author",
      collection: { slug: TABLE_SLUG_USERS },
      admin: { position: "sidebar" },
    }),
    publishedAt: date({
      label: "Published At",
      index: "by_publishedAt",
      admin: { position: "sidebar", enableSorting: true },
    }),
    // Upload to the `images` media collection.
    cover: upload({
      label: "Cover Image",
      to: TABLE_SLUG_IMAGES,
      admin: { position: "sidebar" },
    }),
    featured: checkbox({
      label: "Featured",
      admin: { position: "sidebar" },
    }),
    // Conditional field: shown (and validated) only while `featured` is checked.
    // Hiding it does not clear it: a value saved earlier stays stored, so read
    // `featuredUntil` only when `featured` is true.
    featuredUntil: date({
      label: "Featured Until",
      admin: {
        position: "sidebar",
        condition: ({ siblingData }) => siblingData.featured === true,
      },
    }),
    excerpt: textarea({
      label: "Excerpt",
      description: "One or two sentences for post lists and link previews.",
    }),
    // Rich text, edited with the Plate editor registered as `editor` in `src/vex.config.ts`.
    // `mediaCollectionSlug` enables inline images from that media collection.
    body: richtext({
      label: "Body",
      mediaCollectionSlug: TABLE_SLUG_IMAGES,
    }),
    // Group: nested fields stored as one object (`seo.title`, `seo.description`).
    seo: group({
      label: "SEO",
      fields: {
        title: text({ label: "Meta Title" }),
        description: textarea({ label: "Meta Description" }),
      },
    }),
    // Array: a repeatable list; each item here is a group of two fields.
    sources: array({
      label: "Sources",
      items: group({
        label: "Source",
        fields: {
          label: text({ label: "Label", required: true }),
          url: url({ label: "URL", required: true }),
        },
      }),
    }),
  },
})
