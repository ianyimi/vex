import { v } from "convex/values"

const nullableString = v.union(v.string(), v.null())

/** Convex validator for `@vexcms/paddle/server`'s `PaddleEvent`. */
export const paddleEventValidator = v.union(
  v.object({
    kind: v.literal("transactionCompleted"),
    eventId: v.string(),
    eventType: v.literal("transaction.completed"),
    occurredAt: v.number(),
    transactionId: v.string(),
    customerId: nullableString,
    productIds: v.array(v.string()),
    total: nullableString,
    currency: nullableString,
    customData: v.record(v.string(), v.string()),
  }),
  v.object({
    kind: v.literal("adjustment"),
    eventId: v.string(),
    eventType: v.union(v.literal("adjustment.created"), v.literal("adjustment.updated")),
    occurredAt: v.number(),
    adjustmentId: v.string(),
    transactionId: v.string(),
    action: v.string(),
    type: nullableString,
    status: v.string(),
    total: nullableString,
    currency: nullableString,
  }),
  v.object({
    kind: v.literal("other"),
    eventId: v.string(),
    eventType: v.string(),
    occurredAt: v.number(),
  }),
)

/** Convex validator for `@vexcms/paddle/server`'s `FoundingNotification`. */
export const foundingNotificationValidator = v.object({
  type: v.union(
    v.literal("sale"),
    v.literal("refund"),
    v.literal("partialRefund"),
    v.literal("dispute"),
    v.literal("disputeReversed"),
    v.literal("disputeWarning"),
    v.literal("emailFetchFailed"),
    v.literal("overCapRefundFailed"),
  ),
  transactionId: v.string(),
  amount: nullableString,
  currency: nullableString,
})
