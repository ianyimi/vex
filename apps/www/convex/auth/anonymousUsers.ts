import { internal } from "@convex/_generated/api"
import { internalMutation } from "@convex/_generated/server"

import { ANONYMOUS_USER_MAX_AGE_MS, ANONYMOUS_USER_PURGE_BATCH_SIZE, TABLE_SLUG_ACCOUNTS, TABLE_SLUG_API_KEYS, TABLE_SLUG_SESSIONS, TABLE_SLUG_USERS } from "~/db/constants"
import { find, remove } from "~/vexcms/api"

/**
 * Deletes anonymous Better Auth users (`isAnonymous: true`) older than
 * `ANONYMOUS_USER_MAX_AGE_MS`, plus each deleted user's `session`, `account`
 * and `apikey` rows (looked up by `by_userId` / `by_referenceId`, deleted
 * before the user row itself so no row ever points at a missing user). Runs
 * through a raw `internalMutation`, mirroring `convex/auth/db.ts`, because
 * Better Auth's own tables are written through raw internal mutations, never
 * `vexMutation` triggers.
 *
 * Each run scans `by_creation_time` and filters to anonymous users, reading
 * every older row — including non-anonymous ones the filter discards — until
 * it has collected `ANONYMOUS_USER_PURGE_BATCH_SIZE` matches or runs out of
 * older rows. `take(ANONYMOUS_USER_PURGE_BATCH_SIZE)` bounds the number of
 * *matches*, not the number of rows read per run (backlogged:
 * `.agent/docs/product/backlog.md`, "Purge scan cost for long-lived users").
 * When the batch is full, schedules another run of itself immediately
 * (`ctx.scheduler.runAfter(0, ...)`) so a large backlog drains over
 * consecutive runs instead of blocking the cron's own schedule.
 *
 * @returns `{ deleted, rescheduled }` — `deleted` is the number of user rows
 * removed this run; `rescheduled` is whether another run was scheduled
 * because the batch was full.
 */
export const purgeExpired = internalMutation({
  args: {},
  handler: async (ctx): Promise<{ deleted: number; rescheduled: boolean }> => {
    const cutoff = Date.now() - ANONYMOUS_USER_MAX_AGE_MS
    const candidates = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_USERS,
      ctx,
      limit: ANONYMOUS_USER_PURGE_BATCH_SIZE,
      where: (q) => q.eq("isAnonymous", true),
      withIndex: { name: "by_creation_time", range: (q) => q.lt("_creationTime", cutoff) },
    })

    for (const candidate of candidates) {
      const sessions = await find({
        access: { bypass: true },
        collection: TABLE_SLUG_SESSIONS,
        ctx,
        withIndex: { name: "by_userId", range: (q) => q.eq("userId", candidate._id) },
      })
      if (sessions.length > 0) {
        await remove({ access: { bypass: true }, collection: TABLE_SLUG_SESSIONS, ctx, ids: sessions.map((session) => session._id) })
      }

      const accounts = await find({
        access: { bypass: true },
        collection: TABLE_SLUG_ACCOUNTS,
        ctx,
        withIndex: { name: "by_userId", range: (q) => q.eq("userId", candidate._id) },
      })
      if (accounts.length > 0) {
        await remove({ access: { bypass: true }, collection: TABLE_SLUG_ACCOUNTS, ctx, ids: accounts.map((account) => account._id) })
      }

      const apikeys = await find({
        access: { bypass: true },
        collection: TABLE_SLUG_API_KEYS,
        ctx,
        withIndex: { name: "by_referenceId", range: (q) => q.eq("referenceId", candidate._id) },
      })
      if (apikeys.length > 0) {
        await remove({ access: { bypass: true }, collection: TABLE_SLUG_API_KEYS, ctx, ids: apikeys.map((apikey) => apikey._id) })
      }

      await remove({ access: { bypass: true }, collection: TABLE_SLUG_USERS, ctx, ids: [candidate._id] })
    }

    const rescheduled = candidates.length === ANONYMOUS_USER_PURGE_BATCH_SIZE
    if (rescheduled) {
      await ctx.scheduler.runAfter(0, internal.auth.anonymousUsers.purgeExpired, {})
    }

    return { deleted: candidates.length, rescheduled }
  },
})
