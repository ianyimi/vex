---
status: in-progress
spec_id: 2026-11-27-template-posts-example
touches:
  - packages/create-vexcms/templates/base-nextjs/**
  - packages/create-vexcms/templates/marketing-site/**
  - packages/create-vexcms/src/__tests__/integration.test.ts
  - apps/test/src/db/constants/auth.ts
  - apps/test/src/auth/access.ts
  - scripts/scaffold-smoke.mjs
  - .agent/docs/specs/2026-08-31-wp2-cli-templates/spec.md
  - .agent/docs/harness-changelog.md
prompt_version: 1
---

# 2026-11-27-template-posts-example — Spec

## Overview

A fresh `create-vexcms` scaffold registers only `users` and `images` and has two roles
(`admin`, `user`), so it shows almost none of the config API. This spec adds one example
collection, `src/vexcms/collections/posts.ts`, that uses most collection and field options
once with a short comment each, adds `editor`/`viewer` roles wired into `access.ts`, and adds
`@vexcms/richtext-plate` for the rich-text body. Both scaffolds (`--bare` and marketing) ship it.

## Design Decisions

1. **`user` stays the sign-up default and the anon role.** `editor`/`viewer` are assigned by
   an admin. Why: a sign-up must never get a role that can edit, and `anonRole` covers every
   signed-out visitor, so making it `viewer` would open the admin panel to anonymous sessions.
2. **Posts + Plate ship in both scaffolds.** The overlay's `collections/index.ts`,
   `vex.config.ts` and `convex/schema.ts` register posts next to pages. Why: the overlay keeps
   base's `access.ts`, which names `posts`; and the example teaches the API, which `--bare`
   users need most.
3. **Rich text uses Plate (`editor: plateEditor()`), not a textarea.** Measured cost: 54
   transitive packages, about 20.6 MB on disk not counting react. Scaffold `pnpm install` went
   9.7 s → 9.1 s (base) and 8.9 s → 10.0 s (marketing), and `pnpm build` 11.8 s → 16.1 s (base)
   and 15.1 s → 17.8 s (marketing). That is one run each with a warm store, so install time is
   noise. The build adds about 3–4 s, from the larger admin graph and the posts collection.
   The public `/` page loads none of the Plate chunks (checked in the built `.next` output).
4. **No sample post seed.** Why: base has no `seed.ts`, the overlay's would overwrite one,
   and a post's author cannot exist before the first sign-up.
5. **Removal is explicit wiring, marked.** Every posts line in `collections/index.ts`,
   `vex.config.ts`, `access.ts` and `convex/schema.ts` carries `// Example: posts`, and
   posts.ts's header lists them. Why: `defineConfig`'s `collections` and `defineAccess`'s
   `resources`/`permissions` are explicit lists typed against each other, and collections have
   no `access` option. A barrel registry would be a second convention that apps/www and
   apps/test do not use.
6. **apps/test mirror = roles only.** `viewer` and its permission block go into apps/test.
   Its `posts` (the draft-workflow test surface) is untouched, and the template posts.ts is
   recorded as template-authored in the wp2 translation table.
7. **The field-level rule is on `update`/`saveDraft`, not `create`.** Why: `deniedFieldIn`
   rejects any denied key present on a create (no stored doc to compare against). Duplicate
   submits every field, so a create-level rule would break Duplicate for editors.
8. **The `author` hook looks up the user by identity email**, typed with
   `beforeChangeHook<typeof TABLE_SLUG_POSTS, DataModel>`. Why: hook props carry no `user`
   (`BaseHookProps` = `ctx`, `commitTs`), and draft collections create rows through
   `saveDraft`, where `operation` is `"update"`, so the hook checks for an empty `author`
   instead of `operation === "create"`.
9. **Uniqueness is `validate` + `assertUniqueAmongPublished`.** Why: no `unique: true` option
   exists. Mirrors apps/www `posts.slug`.

## Edge cases

- **Editor creates or duplicates a post.** Create has no field map, so a copied `author` is
  allowed. Edits and draft saves deny an `author` *change* (Decision 7).
- **`author: []` sent where the stored author is empty.** `deniedFieldIn` treats this as a
  change and denies the editor. The admin form sends only edited fields, so only direct API
  callers can hit it; the comment in `access.ts` says so.
- **Hook on draft collections.** A new post's first write can arrive as `"update"` through
  `saveDraft`. The hook keys on an empty `author`, not on `operation` (Decision 8).
- **No identity or no matching user row.** The hook returns `doc` unchanged and `author`
  stays empty.
- **`featuredUntil` after `featured` is unchecked.** The field is hidden and skips
  validation, but keeps its stored value. Consumers read it only while `featured` is true
  (commented in posts.ts).
- **Editor/viewer reading users.** Their own row is readable in full; other rows show `name`
  only. Per-row maps resolve with `data`; list columns use scope `any`.
- **Marketing site content.** The overlay ships its own `access.ts` giving editors full
  access and viewers read access to pages, headers, footers, themes and `siteSettings`.
  Public reads bypass access, so the public site is unaffected.

## Out of Scope

- Public `/posts` routes or a `RichText` renderer in either template.
- Sample content or seed changes.
- Changing what `user`/anon can read (a comment in `access.ts` says how to expose posts).
- Rewriting apps/test `posts`.

## Implementation

### Step 1 — Base template: roles, posts example, Plate [agent]

- [x] `src/db/constants/auth.ts`, `src/db/constants/index.ts` (`TABLE_SLUG_POSTS`)
- [x] `src/vexcms/collections/posts.ts`, `src/vexcms/collections/index.ts`
- [x] `src/vex.config.ts` (`editor: plateEditor()`, `posts`), `src/auth/access.ts`
- [x] `convex/schema.ts`, `package.json` (dependency + `vex:update`), `README.md` (roles, example)
- [x] Regenerated `convex/vex.schema.ts`, `src/vex.types.ts` (no new convex modules, so `convex/_generated/*` is unchanged)

Relative paths resolve under `packages/create-vexcms/templates/base-nextjs/`.

#### src/db/constants/auth.ts

```ts
export const USER_ROLES = {
  /** Unrestricted. The first account to sign up is promoted to this (`convex/vex/firstUser.ts`). */
  admin: "admin",
  /**
   * Every new sign-up and every signed-out visitor (`access.anonRole`). Own
   * profile and public media only; no admin panel. Promote people from here.
   */
  user: "user",
  /** Admin panel; creates, edits and publishes content. Assigned by an admin. */
  editor: "editor",
  /** Admin panel, read-only. Assigned by an admin. */
  viewer: "viewer",
} as const
```

#### src/vexcms/collections/posts.ts

```ts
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
    beforeChange: beforeChangeHook<typeof TABLE_SLUG_POSTS, DataModel>(
      TABLE_SLUG_POSTS,
      async ({ doc, ctx }) => {
        if (doc.author?.length) {
          return doc
        }
        const email = (await ctx.auth.getUserIdentity())?.email
        if (!email) {
          return doc
        }
        const author = await ctx.db
          .query(TABLE_SLUG_USERS)
          .withIndex("by_email", (q) => q.eq("email", email))
          .unique()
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
      validate: async ({ value, doc, ctx }) => {
        await assertUniqueAmongPublished({
          ctx,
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
```

#### src/auth/access.ts

```ts
export const access = defineAccess({
  anonRole: USER_ROLES.user,
  roles: Object.values(USER_ROLES),
  userRolesField: "roles",
  userCollectionSlug: TABLE_SLUG_USERS,
  orgCollectionSlug: TABLE_SLUG_ORGANIZATIONS,
  resources: [
    images,
    users,
    posts, // Example: posts
  ],
  permissions: {
    [USER_ROLES.admin]: {
      "*": true,
    },
    [USER_ROLES.editor]: {
      "*": false,
      adminPanel: {
        access: true,
      },
      images: true,
      // Example: posts
      posts: {
        "*": true,
        // Field-level rule: editors can change every field except `author`.
        // Only `update`/`saveDraft` carry it; a create (including Duplicate) may
        // set `author`, and the `beforeChange` hook fills it in when empty.
        update: () => ({ "*": true, author: false }),
        saveDraft: () => ({ "*": true, author: false }),
      },
      user: {
        "*": false,
        // Field-level rule: users' names only, enough to show a post's author.
        read: () => ({ "*": false, name: true }),
        update: {
          where: ({ user, q }) => q.eq("email", user.email),
        },
      },
    },
    [USER_ROLES.viewer]: {
      "*": false,
      adminPanel: {
        access: true,
      },
      images: {
        "*": false,
        read: true,
      },
      // Example: posts
      posts: {
        "*": false,
        read: true,
        readDrafts: true,
        readViews: true,
      },
      user: {
        "*": false,
        read: () => ({ "*": false, name: true }),
        update: {
          where: ({ user, q }) => q.eq("email", user.email),
        },
      },
    },
    [USER_ROLES.user]: {
      "*": false,
      adminPanel: {
        access: false,
      },
      images: {
        "*": false,
        read: true,
      },
      user: {
        "*": false,
        read: {
          withIndex: ({ user }) => ({ name: "by_email", range: (ix) => ix.eq("email", user.email) }),
        },
        update: {
          where: ({ user, q }) => q.eq("email", user.email),
        },
      },
    },
  },
})
```

Verify: `node scripts/scaffold-smoke.mjs --bare` exits 0.

### Step 2 — Marketing overlay: register posts beside pages [agent]

- [x] `src/vexcms/collections/index.ts`: `export * from "./posts" // Example: posts`
- [x] `src/vex.config.ts`: `editor: plateEditor()`, `posts` after `pages` in `collections`
- [x] `convex/schema.ts`: `posts` import and table
- [x] Regenerated `convex/vex.schema.ts`, `src/vex.types.ts` from a base+overlay merge

Verify: `node scripts/scaffold-smoke.mjs` exits 0.

### Step 3 — apps/test mirror, records, verification [agent]

- [x] `apps/test/src/db/constants/auth.ts` + `apps/test/src/auth/access.ts`: `viewer` (same block as the template)
- [x] wp2 translation table rows; `.agent/docs/harness-changelog.md`
- [x] `scripts/scaffold-smoke.mjs`: pass `packageManager` (broken by 3597ac40); drop the stale `richtext(` prohibited pattern (removed from the template-sync list 2026-11-06)
- [x] `packages/create-vexcms/src/__tests__/integration.test.ts`: the overlay-replaces-config contract checks `pages`/`globals` markers instead of the literal `collections: [users]`

Verify: `pnpm --filter test typecheck`; `pnpm --filter create-vexcms exec vitest run`;
`node scripts/verify-scaffold.mjs`.

## Verification

`node scripts/verify-scaffold.mjs`: both templates install, typecheck, lint, build and serve `/admin`.
