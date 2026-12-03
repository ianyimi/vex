import { v } from "convex/values"

import { query } from "../_generated/server"
import { readFoundingEnv } from "./env"
import { countSeatsTaken } from "./seats"

/**
 * Whether `/founding` may open a checkout, and for which price. `unavailable`
 * when the price, product or seat cap isn't configured on this deployment;
 * `soldOut` once the seats taken reach `FOUNDING_SEAT_CAP`. The webhook still
 * refunds any sale over the cap, so this is the first gate, not the only one.
 */
export const availability = query({
  args: {},
  returns: v.object({
    status: v.union(v.literal("open"), v.literal("soldOut"), v.literal("unavailable")),
    priceId: v.union(v.string(), v.null()),
  }),
  handler: async (ctx) => {
    const env = readFoundingEnv()
    if (!env.priceId || !env.productId || env.seatCap === null) {
      return { priceId: null, status: "unavailable" as const }
    }
    const seatsTaken = await countSeatsTaken({ ctx })
    return { priceId: env.priceId, status: seatsTaken >= env.seatCap ? ("soldOut" as const) : ("open" as const) }
  },
})
