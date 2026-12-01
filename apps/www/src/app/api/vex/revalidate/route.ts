import { api } from "@convex/_generated/api"
import { createVexRevalidateRoute } from "@vexcms/next/cache"

import { getToken, getUserOrgForVexApi } from "~/auth/server"
import { vex } from "~/lib/vex"
import config from "~/vex.config.server"

/**
 * `POST /api/vex/revalidate` — session-authorized path purge for this app.
 *
 * Called by `useVexMutation` after every admin-panel write (same origin), and
 * by the panel's Revalidate control over the same session.
 *
 * Never secret-authorized: the caller must hold a real session carrying write
 * permission on the affected collection, which the factory re-checks with
 * `hasPermission` before purging anything. That is why this route needs no env
 * var of its own — it adds no credential the signed-in caller didn't already
 * present.
 *
 * `listCollection` wires the collection-wide purge ("Revalidate all") for the
 * three collections this app's route mapper resolves paths for: `pages`,
 * `posts` and `policies`. Any other slug lists nothing, since the mapper would
 * return `[]` for its documents regardless. Each entry is narrowed to `slug`,
 * the only field the mapper reads.
 */
export const { POST } = createVexRevalidateRoute({
  config,
  getAuth: getUserOrgForVexApi,
  getToken,
  listCollection: async (collection) => {
    switch (collection) {
      case "pages":
        return (await vex.query(api.pages.publishedSlugs, {})).map(({ slug }) => ({ slug }))
      case "policies":
        return (await vex.query(api.policies.publishedSlugs, {})).map(({ slug }) => ({ slug }))
      case "posts":
        return (await vex.query(api.posts.publishedSlugs, {})).map(({ slug }) => ({ slug }))
      default:
        return []
    }
  },
})
