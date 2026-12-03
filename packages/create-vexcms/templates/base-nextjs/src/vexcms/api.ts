"server only"

import { type DataModel } from "@convex/_generated/dataModel"
import { createGetAuth } from "@vexcms/better-auth"
import { vexServerApi } from "@vexcms/core/server"

import { TABLE_SLUG_ORGANIZATIONS, TABLE_SLUG_SESSIONS, TABLE_SLUG_USERS } from "~/db/constants"
import config from "~/vex.config.server"

/**
 * Bound server API — `config`/`getAuth` are threaded once here so any
 * `convex/*.ts` function can import `find`/`get`/`create`/etc. directly
 * instead of repeating the wiring in every file.
 *
 * Mirrors `apps/test/src/vexcms/api.ts`'s `vexServerApi` binding.
 */
export const { get, find, search, create, remove, replace, system, update, globals, normalizeId, publishedSlugs } =
  vexServerApi<DataModel>({
    config,
    getAuth: createGetAuth({
      orgCollectionSlug: TABLE_SLUG_ORGANIZATIONS,
      userCollectionSlug: TABLE_SLUG_USERS,
      sessionCollectionSlug: TABLE_SLUG_SESSIONS,
      resolveOrgs: true,
    }),
  })
