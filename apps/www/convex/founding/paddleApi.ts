import type { FoundingNotification } from "@vexcms/paddle/server"

import { createPaddleApiClient } from "@vexcms/paddle/server"
import { v } from "convex/values"

import type { ActionCtx } from "../_generated/server"

import { internal } from "../_generated/api"
import { internalAction } from "../_generated/server"
import { readFoundingEnv } from "./env"

/** Delay before each retry of a failed Paddle call: 1 min, 10 min, 1 h, 6 h. */
const RETRY_DELAYS_MS = [60_000, 600_000, 3_600_000, 21_600_000] as const

function paddleClient() {
  const env = readFoundingEnv()
  if (!env.apiKey || !env.paddleEnvironment) {
    throw new Error("PADDLE_API_KEY and PADDLE_ENV must be set for the founding checkout")
  }
  return createPaddleApiClient({ apiKey: env.apiKey, environment: env.paddleEnvironment })
}

/**
 * After a failed Paddle call: schedules the next attempt while retries remain,
 * otherwise sends `failureType` through the NOTIFY hook so a person follows up.
 */
async function retryOrNotify(props: {
  attempt: number
  ctx: ActionCtx
  error: unknown
  failureType: FoundingNotification["type"]
  label: string
  retry: (delayMs: number) => Promise<unknown>
  transactionId: string
}) {
  const message = props.error instanceof Error ? props.error.message : String(props.error)
  const delay = RETRY_DELAYS_MS[props.attempt]
  if (delay !== undefined) {
    console.error(`${props.label} failed for ${props.transactionId} (attempt ${props.attempt + 1}), retrying in ${delay / 1000}s: ${message}`)
    await props.retry(delay)
    return
  }
  console.error(`${props.label} failed for ${props.transactionId} after ${props.attempt + 1} attempts: ${message}`)
  await props.ctx.scheduler.runAfter(0, internal.founding.notify.notifyFoundingEvent, {
    amount: null,
    currency: null,
    transactionId: props.transactionId,
    type: props.failureType,
  })
}

/**
 * Reads the buyer's email from Paddle (`GET /customers/{id}`) and stores it on
 * the member row. A failed call is retried on {@link RETRY_DELAYS_MS}; after the
 * last attempt NOTIFY receives `emailFetchFailed`.
 */
export const fetchMemberEmail = internalAction({
  args: { attempt: v.optional(v.number()), customerId: v.string(), transactionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const attempt = args.attempt ?? 0
    let email: string
    try {
      email = await paddleClient().getCustomerEmail(args.customerId)
    } catch (error) {
      await retryOrNotify({
        attempt,
        ctx,
        error,
        failureType: "emailFetchFailed",
        label: "founding email fetch",
        retry: (delayMs) => ctx.scheduler.runAfter(delayMs, internal.founding.paddleApi.fetchMemberEmail, { ...args, attempt: attempt + 1 }),
        transactionId: args.transactionId,
      })
      return null
    }
    await ctx.runMutation(internal.founding.ingest.setMemberEmail, { email, transactionId: args.transactionId })
    return null
  },
})

/**
 * Refunds a sale that came in after the seat cap was reached. A failed call is
 * retried on {@link RETRY_DELAYS_MS}; after the last attempt NOTIFY receives
 * `overCapRefundFailed`, and the refund is done by hand.
 */
export const refundOverCap = internalAction({
  args: { attempt: v.optional(v.number()), transactionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const attempt = args.attempt ?? 0
    try {
      await paddleClient().refundTransaction({ reason: "Founding member seats sold out", transactionId: args.transactionId })
    } catch (error) {
      await retryOrNotify({
        attempt,
        ctx,
        error,
        failureType: "overCapRefundFailed",
        label: "founding over-cap refund",
        retry: (delayMs) => ctx.scheduler.runAfter(delayMs, internal.founding.paddleApi.refundOverCap, { ...args, attempt: attempt + 1 }),
        transactionId: args.transactionId,
      })
    }
    return null
  },
})
