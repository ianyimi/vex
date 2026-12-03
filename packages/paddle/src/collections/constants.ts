/** Table slug of the founding buyers recorded from Paddle's webhooks. */
export const TABLE_SLUG_FOUNDING_MEMBERS = "foundingMembers" as const;

/** Table slug of the opted-in Founding members listing entries. */
export const TABLE_SLUG_FOUNDING_LISTINGS = "foundingListings" as const;

/** Table slug of the processed-webhook ledger (one row per Paddle `event_id`). */
export const TABLE_SLUG_PADDLE_EVENTS = "paddleEvents" as const;

/**
 * A founding member's state, driven only by Paddle's webhooks:
 * - `active`: paid and counted against the seat cap.
 * - `overCap`: paid after the cap was reached; refunded automatically, not counted.
 * - `refunded`: fully refunded; not counted, listing removed.
 * - `disputed`: under a chargeback; still counted (a reversal returns it to `active`), listing hidden.
 */
export const FOUNDING_MEMBER_STATUSES = {
  active: "active",
  disputed: "disputed",
  overCap: "overCap",
  refunded: "refunded",
} as const;

/** One of {@link FOUNDING_MEMBER_STATUSES}. */
export type FoundingMemberStatus = (typeof FOUNDING_MEMBER_STATUSES)[keyof typeof FOUNDING_MEMBER_STATUSES];

/** Statuses that hold a seat. */
export const SEAT_HOLDING_STATUSES: readonly FoundingMemberStatus[] = [
  FOUNDING_MEMBER_STATUSES.active,
  FOUNDING_MEMBER_STATUSES.disputed,
];

/** Longest display name a buyer can choose for the listing. */
export const LISTING_DISPLAY_NAME_MAX_LENGTH = 60;
