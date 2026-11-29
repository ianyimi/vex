import { authSchema } from "@convex/auth/schema"
import { betterAuthCollections } from "@vexcms/better-auth/client"
import { defineConfig } from "@vexcms/core"
import { uploadFile } from "@vexcms/file-storage-convex/client"
import { plateEditor } from "@vexcms/richtext-plate"

import { access } from "~/auth/access"
import { resolvePagePath } from "~/lib/resolvePagePath"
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

import { TABLE_SLUG_PAGES } from "./db/constants"

/**
 * VexCMS client-safe configuration for the marketing site.
 *
 * Replaces `templates/base-nextjs`'s bare config wholesale (overlay copy is
 * file-level, not a merge): carries base's `users`/`images` and the example
 * `posts` collection forward and adds the four marketing collections plus
 * `siteSettings`. Imported directly by the browser via `VexConfigProvider`.
 *
 * @see ./vex.config.server for the auth adapter and storage adapter wiring
 */
const vexConfig = defineConfig({
  access,
  authCollections: betterAuthCollections(authSchema),
  // Editor for every `richtext()` field. Without one, a richtext field shows a config error in the admin.
  editor: plateEditor(),
  admin: {
    sidebar: {
      side: "right",
    },
    livePreview: {
      // `headers` declares its preview here rather than in its own
      // `defineCollection`, to keep both shapes exercised: a collection's own
      // block still wins field by field over its entry in this map.
      collections: {
        headers: { url: "/" },
      },
      globals: {
        // Server-resolved: reads the database with a real `ctx`. No helper and
        // no type argument — `vex generate` emits this project's `DataModel`
        // into the `@vexcms/core` augmentation, so `ctx` is typed from there
        // and `doc` from the map key.
        siteSettings: {
          url: {
            server: async ({ vex }) => {
              const [page] = await vex.find({
                collection: TABLE_SLUG_PAGES,
                withIndex: {
                  name: "by_slug",
                  range: (q) => q.eq("slug", "home"),
                },
                limit: 1,
              })
              return page ? `/${String(page.slug)}` : "/"
            },
          },
        },
      },
      allowedOrigins: [
        "http://localhost:3000",
        ...(process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL] : []),
      ],
    },
  },
  storage: {
    clientUploads: { convex: uploadFile },
  },
  collections: [
    users,
    pages,
    posts, // Example: posts
    headers,
    footers,
    themes,
  ],
  mediaCollections: [images],
  globals: [siteSettings],
  routes: {
    map: ({ collection, doc }) => {
      if (collection !== pages.slug) return []
      const { slug } = doc
      if (typeof slug !== "string") return []
      const path = resolvePagePath(slug)
      return path === undefined ? [] : [path]
    },
  },
})

export default vexConfig
