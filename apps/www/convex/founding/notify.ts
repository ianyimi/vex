import { v } from "convex/values"

import { internalAction } from "../_generated/server"
import { foundingNotificationValidator } from "./validators"

/**
 * The NOTIFY hook for founding sales, refunds and disputes. Scheduled
 * fire-and-forget by `applyPaddleEvent`, never awaited by the webhook. It
 * receives only the event type, transaction ID and amount — never a buyer's
 * name or email. Today it writes one structured log line; NOTIFY replaces the
 * body with its Discord post.
 */
export const notifyFoundingEvent = internalAction({
  args: foundingNotificationValidator,
  returns: v.null(),
  handler: async (_ctx, args) => {
    console.info(JSON.stringify({ source: "founding", ...args }))
    return null
  },
})
