import type { FoundingCheckoutData } from "@vexcms/paddle/collections"

import {
  FOUNDING_MEMBER_STATUSES,
  isValidGithubUsername,
  LISTING_DISPLAY_NAME_MAX_LENGTH,
  normalizeGithubUsername,
  normalizeListingName,
  TABLE_SLUG_FOUNDING_LISTINGS,
  TABLE_SLUG_FOUNDING_MEMBERS,
} from "@vexcms/paddle/collections"
import { ConvexError, v } from "convex/values"

import { create, find, remove, update } from "~/vexcms/api"

import type { MutationCtx } from "../_generated/server"

import { internalQuery, query } from "../_generated/server"
import { vexInternalMutation, vexMutation } from "../vex"
import { findListings, findMember } from "./lookup"

/**
 * Deletes every listing row of one transaction.
 *
 * @param props.ctx - Mutation context.
 * @param props.transactionId - The member's checkout.
 * @returns How many rows were deleted.
 */
export async function deleteListings(props: { ctx: MutationCtx; transactionId: string }): Promise<number> {
  const listings = await findListings(props)
  if (listings.length > 0) {
    await remove({
      access: { bypass: true },
      collection: TABLE_SLUG_FOUNDING_LISTINGS,
      ctx: props.ctx,
      ids: listings.map((listing) => listing._id),
    })
  }
  return listings.length
}

/**
 * Stores a founding member's details: the GitHub username on the member row,
 * the display name as their listing entry (created, or renamed). `null`
 * values are left untouched. Callers have already validated both.
 *
 * @param props.ctx - Mutation context.
 * @param props.transactionId - The member's checkout.
 * @param props.details - Normalized details.
 */
export async function saveMemberDetails(props: { ctx: MutationCtx; details: FoundingCheckoutData; transactionId: string }) {
  const { ctx, details, transactionId } = props
  if (details.githubUsername) {
    const member = await findMember({ ctx, transactionId })
    if (member) {
      await update({
        access: { bypass: true },
        collection: TABLE_SLUG_FOUNDING_MEMBERS,
        ctx,
        data: { githubUsername: details.githubUsername },
        id: member._id,
      })
    }
  }
  if (details.listingName) {
    const [listing] = await findListings({ ctx, transactionId })
    if (listing) {
      await update({
        access: { bypass: true },
        collection: TABLE_SLUG_FOUNDING_LISTINGS,
        ctx,
        data: { displayName: details.listingName },
        id: listing._id,
      })
    } else {
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_FOUNDING_LISTINGS,
        ctx,
        data: { displayName: details.listingName, transactionId },
      })
    }
  }
}

/**
 * Where one checkout's founding membership stands, keyed by the transaction ID
 * Paddle.js handed the buyer's browser. `state` is `pending` until the webhook
 * has recorded the purchase, then `eligible` (active, not listed), `listed`,
 * `overCap` (the sale came after the last seat and is being refunded), or
 * `ineligible` (refunded or disputed). `githubUsername` is the saved username
 * of an active member, so the buyer can check it; otherwise `null`.
 */
export const status = query({
  args: { transactionId: v.string() },
  returns: v.object({
    githubUsername: v.union(v.string(), v.null()),
    state: v.union(
      v.literal("pending"),
      v.literal("eligible"),
      v.literal("listed"),
      v.literal("overCap"),
      v.literal("ineligible"),
    ),
  }),
  handler: async (ctx, args) => {
    const member = await findMember({ ctx, transactionId: args.transactionId })
    if (!member?.purchasedAt) {
      return { githubUsername: null, state: "pending" as const }
    }
    if (member.status === FOUNDING_MEMBER_STATUSES.overCap) {
      return { githubUsername: null, state: "overCap" as const }
    }
    if (member.status !== FOUNDING_MEMBER_STATUSES.active) {
      return { githubUsername: null, state: "ineligible" as const }
    }
    const [listing] = await findListings({ ctx, transactionId: args.transactionId })
    return { githubUsername: member.githubUsername ?? null, state: listing ? ("listed" as const) : ("eligible" as const) }
  },
})

/**
 * Saves details an active founding member adds after paying, for checkouts
 * that couldn't collect them up front (Paddle payment links): a GitHub
 * username, and/or a display name for the public listing (1–60 characters).
 * Calling it again replaces either. The transaction ID is the only
 * credential: it reaches the buyer's browser from Paddle.js on
 * `checkout.completed`.
 *
 * @throws ConvexError when the purchase isn't recorded as active, a value is invalid, or both are empty.
 */
export const saveDetails = vexMutation({
  args: { displayName: v.optional(v.string()), githubUsername: v.optional(v.string()), transactionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const rawName = args.displayName?.trim() ?? ""
    const listingName = rawName.length > 0 ? normalizeListingName(rawName) : null
    if (rawName.length > 0 && !listingName) {
      throw new ConvexError(`Display name must be 1–${LISTING_DISPLAY_NAME_MAX_LENGTH} characters`)
    }
    const username = normalizeGithubUsername(args.githubUsername ?? "")
    if (username.length > 0 && !isValidGithubUsername(username)) {
      throw new ConvexError("That isn't a valid GitHub username")
    }
    if (!listingName && username.length === 0) {
      throw new ConvexError("Enter a GitHub username or a display name")
    }
    const member = await findMember({ ctx, transactionId: args.transactionId })
    if (!member?.purchasedAt || member.status !== FOUNDING_MEMBER_STATUSES.active) {
      throw new ConvexError("No active founding membership for this checkout")
    }
    await saveMemberDetails({
      ctx,
      details: { githubUsername: username.length > 0 ? username : null, listingName },
      transactionId: args.transactionId,
    })
    return null
  },
})

/**
 * The README's Founding members list: display names of active, opted-in
 * members in purchase order. Run with
 * `pnpm --filter www exec convex run founding/listing:readme` (add `--prod`).
 */
export const readme = internalQuery({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const members = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_FOUNDING_MEMBERS,
      ctx,
      order: "asc",
      withIndex: { name: "by_purchasedAt" },
    })
    const names: string[] = []
    for (const member of members) {
      if (member.status !== FOUNDING_MEMBER_STATUSES.active || !member.purchasedAt) {
        continue
      }
      const [listing] = await findListings({ ctx, transactionId: member.transactionId })
      if (listing) {
        names.push(listing.displayName)
      }
    }
    return names
  },
})

/**
 * Carries out an opt-out emailed to business@: deletes the listing of every
 * founding member with that email. Tries the `by_email` index first (an
 * exact match on the email as Paddle returned it — `setMemberEmail` stores
 * it unchanged, so it isn't normalized to lowercase), then falls back to a
 * case-insensitive scan for a differently-cased stored email. Run with
 * `pnpm --filter www exec convex run founding/listing:removeByEmail '{"email":"…"}'`.
 *
 * @returns How many listings were removed.
 */
export const removeByEmail = vexInternalMutation({
  args: { email: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const email = args.email.trim()
    const exact = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_FOUNDING_MEMBERS,
      ctx,
      withIndex: { name: "by_email", range: (q) => q.eq("email", email) },
    })
    const matches =
      exact.length > 0
        ? exact
        : (await find({ access: { bypass: true }, collection: TABLE_SLUG_FOUNDING_MEMBERS, ctx })).filter(
            (candidate) => candidate.email?.toLowerCase() === email.toLowerCase(),
          )
    let removed = 0
    for (const member of matches) {
      removed += await deleteListings({ ctx, transactionId: member.transactionId })
    }
    return removed
  },
})
