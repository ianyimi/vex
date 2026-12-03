import type { FoundingMemberState, PaddleEvent } from "@vexcms/paddle/server"

import {
  FOUNDING_MEMBER_STATUSES,
  readFoundingCheckoutData,
  TABLE_SLUG_FOUNDING_MEMBERS,
  TABLE_SLUG_PADDLE_EVENTS,
} from "@vexcms/paddle/collections"
import { reduceFoundingMember } from "@vexcms/paddle/server"
import { v } from "convex/values"

import { create, find, update } from "~/vexcms/api"

import { internal } from "../_generated/api"
import { vexInternalMutation } from "../vex"
import { readFoundingEnv } from "./env"
import { deleteListings, saveMemberDetails } from "./listing"
import { findMember } from "./lookup"
import { countSeatsTaken } from "./seats"
import { paddleEventValidator } from "./validators"

/**
 * Applies one verified Paddle webhook event, exactly once per `eventId`: the
 * ledger row is written in this same transaction, so a retried or replayed
 * delivery is a no-op. Founding-member changes come from
 * `reduceFoundingMember`; a completed sale that leaves the member active also
 * stores the GitHub username and listing name the buyer gave before paying
 * (the transaction's `custom_data`, re-validated). Its effects (NOTIFY, the email fetch, the over-cap
 * refund) are scheduled, so the webhook answers inside Paddle's 5 s window.
 * Throws — and the webhook answers 500, so Paddle retries — when a completed
 * transaction arrives before the founding product and seat cap are configured.
 */
export const applyPaddleEvent = vexInternalMutation({
  args: { event: paddleEventValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event: PaddleEvent = args.event
    const [seen] = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_PADDLE_EVENTS,
      ctx,
      limit: 1,
      withIndex: { name: "by_eventId", range: (q) => q.eq("eventId", event.eventId) },
    })
    if (seen) {
      return null
    }
    await create({
      access: { bypass: true },
      collection: TABLE_SLUG_PADDLE_EVENTS,
      ctx,
      data: { eventId: event.eventId, eventType: event.eventType, occurredAt: event.occurredAt },
    })
    if (event.kind === "other") {
      return null
    }

    const env = readFoundingEnv()
    if (event.kind === "transactionCompleted" && (!env.productId || env.seatCap === null)) {
      throw new Error("Founding checkout is not configured: PADDLE_FOUNDING_PRODUCT_ID and FOUNDING_SEAT_CAP are required")
    }

    const row = await findMember({ ctx, transactionId: event.transactionId })
    const member: FoundingMemberState | null = row
      ? {
          customerId: row.customerId ?? null,
          lastEventAt: row.lastEventAt,
          purchasedAt: row.purchasedAt ?? null,
          status: row.status,
          transactionId: row.transactionId,
        }
      : null

    const reduction = reduceFoundingMember({
      event,
      foundingProductId: env.productId ?? "",
      member,
      seatCap: env.seatCap ?? 0,
      seatsTaken: await countSeatsTaken({ ctx, excludeTransactionId: event.transactionId }),
    })

    if (reduction.member) {
      const data = {
        lastEventAt: reduction.member.lastEventAt,
        status: reduction.member.status,
        transactionId: reduction.member.transactionId,
        ...(reduction.member.customerId === null ? {} : { customerId: reduction.member.customerId }),
        ...(reduction.member.purchasedAt === null ? {} : { purchasedAt: reduction.member.purchasedAt }),
      }
      if (row) {
        await update({ access: { bypass: true }, collection: TABLE_SLUG_FOUNDING_MEMBERS, ctx, data, id: row._id })
      } else {
        await create({ access: { bypass: true }, collection: TABLE_SLUG_FOUNDING_MEMBERS, ctx, data })
      }
    }
    if (event.kind === "transactionCompleted" && reduction.member?.status === FOUNDING_MEMBER_STATUSES.active) {
      await saveMemberDetails({ ctx, details: readFoundingCheckoutData(event.customData), transactionId: event.transactionId })
    }

    for (const effect of reduction.effects) {
      switch (effect.type) {
        case "notify":
          await ctx.scheduler.runAfter(0, internal.founding.notify.notifyFoundingEvent, effect.notification)
          break
        case "fetchEmail":
          await ctx.scheduler.runAfter(0, internal.founding.paddleApi.fetchMemberEmail, {
            customerId: effect.customerId,
            transactionId: event.transactionId,
          })
          break
        case "refund":
          await ctx.scheduler.runAfter(0, internal.founding.paddleApi.refundOverCap, { transactionId: effect.transactionId })
          break
        case "deleteListing":
          await deleteListings({ ctx, transactionId: effect.transactionId })
          break
      }
    }
    return null
  },
})

/** Stores the email `fetchMemberEmail` read from Paddle on the member's row. */
export const setMemberEmail = vexInternalMutation({
  args: { email: v.string(), transactionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await findMember({ ctx, transactionId: args.transactionId })
    if (row) {
      await update({
        access: { bypass: true },
        collection: TABLE_SLUG_FOUNDING_MEMBERS,
        ctx,
        data: { email: args.email },
        id: row._id,
      })
    }
    return null
  },
})
