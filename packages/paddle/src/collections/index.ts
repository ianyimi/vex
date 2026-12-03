import { date, defineCollection, email, select, text } from "@vexcms/core";

import {
  FOUNDING_MEMBER_STATUSES,
  TABLE_SLUG_FOUNDING_LISTINGS,
  TABLE_SLUG_FOUNDING_MEMBERS,
  TABLE_SLUG_PADDLE_EVENTS,
} from "./constants";

export * from "./constants";
export * from "./foundingCheckoutData";

/**
 * Founding buyers, written only by the Paddle webhook. Holds exactly what a
 * later Pro-licence claim needs (`transactionId`, `customerId`, `email`), the
 * GitHub username the buyer gave at checkout (for bug-report priority and
 * weighted roadmap votes), and the state the webhook runs on (`status`,
 * `purchasedAt`, `lastEventAt`). `purchasedAt` stays empty when an adjustment
 * for the transaction arrived before its `transaction.completed`.
 */
export const foundingMembers = defineCollection({
  slug: TABLE_SLUG_FOUNDING_MEMBERS,
  interfaceName: "FoundingMember",
  timestamps: false,
  disableCreate: true,
  labels: {
    singular: "Founding Member",
    plural: "Founding Members",
  },
  admin: {
    useAsTitle: "transactionId",
    icon: "BadgeCheck",
    view: {
      sort: { field: "lastEventAt", order: "desc" },
      searchFields: ["transactionId", "email"],
      columns: [
        { field: "transactionId", pinned: "left", width: 260 },
        { field: "status", width: 110 },
        { field: "email", width: 240 },
        { field: "githubUsername", width: 180 },
        { field: "customerId", width: 260 },
        { field: "purchasedAt", width: 170 },
        { field: "lastEventAt", width: 170 },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    transactionId: text({
      label: "Transaction ID",
      required: true,
      index: "by_transactionId",
      searchIndex: { name: "search_founding_members_transaction_id", filterFields: [] },
    }),
    customerId: text({
      label: "Customer ID",
      index: "by_customerId",
    }),
    email: email({
      label: "Email",
      index: "by_email",
      searchIndex: { name: "search_founding_members_email", filterFields: [] },
    }),
    githubUsername: text({
      label: "GitHub Username",
      index: "by_githubUsername",
    }),
    status: select({
      label: "Status",
      required: true,
      index: "by_status",
      hasMany: false,
      schema: { validator: "literal" },
      options: [
        { label: "Active", value: FOUNDING_MEMBER_STATUSES.active },
        { label: "Over cap (refunded)", value: FOUNDING_MEMBER_STATUSES.overCap },
        { label: "Refunded", value: FOUNDING_MEMBER_STATUSES.refunded },
        { label: "Disputed", value: FOUNDING_MEMBER_STATUSES.disputed },
      ],
    }),
    purchasedAt: date({
      label: "Purchased At",
      index: "by_purchasedAt",
      admin: { enableSorting: true },
    }),
    lastEventAt: date({
      label: "Last Event At",
      required: true,
      index: "by_lastEventAt",
      admin: { enableSorting: true },
    }),
  },
});

/**
 * Founding members who opted in to the public listing after checkout, under a
 * display name they chose (never the billing name). Deleted on opt-out or refund.
 */
export const foundingListings = defineCollection({
  slug: TABLE_SLUG_FOUNDING_LISTINGS,
  interfaceName: "FoundingListing",
  timestamps: false,
  disableCreate: true,
  labels: {
    singular: "Founding Listing",
    plural: "Founding Listings",
  },
  admin: {
    useAsTitle: "displayName",
    icon: "ListChecks",
    view: {
      sort: { field: "_creationTime", order: "asc" },
      columns: [
        { field: "displayName", pinned: "left", width: 240 },
        { field: "transactionId", width: 260 },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    transactionId: text({
      label: "Transaction ID",
      required: true,
      index: "by_transactionId",
    }),
    displayName: text({
      label: "Display Name",
      required: true,
    }),
  },
});

/**
 * The processed-webhook ledger: one row per Paddle `event_id`, written in the
 * same mutation as the event's effects, so a duplicate delivery is a no-op.
 */
export const paddleEvents = defineCollection({
  slug: TABLE_SLUG_PADDLE_EVENTS,
  interfaceName: "PaddleEvent",
  timestamps: false,
  disableCreate: true,
  labels: {
    singular: "Paddle Event",
    plural: "Paddle Events",
  },
  admin: {
    useAsTitle: "eventId",
    icon: "Webhook",
    view: {
      sort: { field: "occurredAt", order: "desc" },
      columns: [
        { field: "eventId", pinned: "left", width: 260 },
        { field: "eventType", width: 200 },
        { field: "occurredAt", width: 170 },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    eventId: text({
      label: "Event ID",
      required: true,
      index: "by_eventId",
    }),
    eventType: text({
      label: "Event Type",
      required: true,
    }),
    occurredAt: date({
      label: "Occurred At",
      required: true,
      index: "by_occurredAt",
      admin: { enableSorting: true },
    }),
  },
});
