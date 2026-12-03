import { SEAT_HOLDING_STATUSES, TABLE_SLUG_FOUNDING_MEMBERS } from "@vexcms/paddle/collections"

import { find } from "~/vexcms/api"

import type { QueryCtx } from "../_generated/server"

/**
 * Counts the founding seats taken: members whose status holds a seat
 * (`active` or `disputed`), read per status through the `by_status` index.
 *
 * @param props.ctx - Query or mutation context.
 * @param props.excludeTransactionId - A transaction to leave out, so the sale being decided isn't counted against itself.
 * @returns The number of seats taken.
 */
export async function countSeatsTaken(props: { ctx: QueryCtx; excludeTransactionId?: string }): Promise<number> {
  let count = 0
  for (const status of SEAT_HOLDING_STATUSES) {
    const members = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_FOUNDING_MEMBERS,
      ctx: props.ctx,
      withIndex: { name: "by_status", range: (q) => q.eq("status", status) },
    })
    count += members.filter((member) => member.transactionId !== props.excludeTransactionId).length
  }
  return count
}
