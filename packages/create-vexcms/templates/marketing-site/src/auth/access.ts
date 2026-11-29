import { defineAccess } from "@vexcms/core"

import {
  TABLE_SLUG_ORGANIZATIONS,
  TABLE_SLUG_USERS,
  USER_ROLES,
} from "~/db/constants"
import {
  footers,
  headers,
  images,
  pages,
  posts, // Example: posts
  themes,
  users,
} from "~/vexcms/collections"
import { siteSettings } from "~/vexcms/globals"

/**
 * Access control (RBAC) for the admin panel and every registered collection.
 *
 * Replaces `templates/base-nextjs`'s `access.ts` (overlay copy is file-level):
 * the same roles and rules, plus the site content collections and the
 * `siteSettings` global. Keep the shared parts in step with base.
 *
 * Roles (`~/db/constants/auth.ts`):
 * - `admin` — unrestricted.
 * - `editor` — admin panel; full control of site content, posts and images.
 * - `viewer` — admin panel, read-only.
 * - `user` — every new sign-up. Own profile and `images` read; no admin panel.
 *   An admin promotes people to `editor`/`viewer` from the Users list.
 *
 * Each subject (collection, global, `adminPanel`) takes `true`/`false` or a
 * per-action map; `"*"` sets the default for whatever isn't named. A check can
 * also be a constraint (`where`/`withIndex`) or a function returning a
 * field map, which allows or denies individual fields. Add a resource here
 * whenever you register a new collection in `vex.config.ts`.
 *
 * The public site reads pages, headers, footers, themes and `siteSettings`
 * with `access: { bypass: true }` (`convex/*.ts`), so these rules only govern
 * the admin panel. `anonRole: user` covers every unauthenticated request;
 * `images.read` is what lets the public site show uploaded media at all:
 * `MediaImage` and `src/lib/metadata.ts` resolve uploads through the
 * RBAC-gated `vex/media:getUrl`, so without it anonymous visitors get no
 * images and the page ships no `og:image`. Narrow it with a `constraints`
 * rule if some media must stay private; do not remove it. To render posts on
 * the public site, give `user` `posts: { "*": false, read: true }` (published
 * posts only; drafts need `readDrafts`).
 *
 * @see https://docs.vexcms.dev/guides/access-control/
 */
export const access = defineAccess({
  anonRole: USER_ROLES.user,
  roles: Object.values(USER_ROLES),
  userRolesField: "roles",
  userCollectionSlug: TABLE_SLUG_USERS,
  orgCollectionSlug: TABLE_SLUG_ORGANIZATIONS,
  resources: [
    images,
    users,
    pages,
    headers,
    footers,
    themes,
    siteSettings,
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
      pages: true,
      headers: true,
      footers: true,
      themes: true,
      siteSettings: true,
      // Example: posts
      posts: {
        "*": true,
        // Field-level rule: editors can change every field except `author`.
        // Only `update`/`saveDraft` carry it; a create (including Duplicate) may
        // set `author`, and the `beforeChange` hook fills it in when empty.
        // A changed value is what gets denied: the admin form sends only edited
        // fields, but an API call sending `author: []` for an empty author counts
        // as a change and is rejected.
        update: () => ({ "*": true, author: false }),
        saveDraft: () => ({ "*": true, author: false }),
      },
      user: {
        "*": false,
        // Field-level rule: their own row in full, other users' names only
        // (enough to show a post's author).
        read: ({ user, data }) => (data?.email === user.email ? { "*": true } : { "*": false, name: true }),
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
      pages: {
        "*": false,
        read: true,
        readDrafts: true,
      },
      headers: {
        "*": false,
        read: true,
      },
      footers: {
        "*": false,
        read: true,
      },
      themes: {
        "*": false,
        read: true,
      },
      siteSettings: {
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
        read: ({ user, data }) => (data?.email === user.email ? { "*": true } : { "*": false, name: true }),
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
