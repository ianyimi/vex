import type { FoundingMemberStatus } from "../collections/constants";

/** Fields every parsed Paddle webhook event carries. `occurredAt` is epoch milliseconds. */
export interface PaddleEventBase {
  eventId: string;
  eventType: string;
  occurredAt: number;
}

/** A `transaction.completed` event, reduced to what founding fulfillment reads. */
export interface PaddleTransactionCompletedEvent extends PaddleEventBase {
  kind: "transactionCompleted";
  eventType: "transaction.completed";
  transactionId: string;
  customerId: string | null;
  productIds: string[];
  total: string | null;
  currency: string | null;
  /** The transaction's `custom_data`, string values only (others are dropped); `{}` when absent. */
  customData: Record<string, string>;
}

/** An `adjustment.created`/`adjustment.updated` event (refunds, credits, chargebacks). */
export interface PaddleAdjustmentEvent extends PaddleEventBase {
  kind: "adjustment";
  eventType: "adjustment.created" | "adjustment.updated";
  adjustmentId: string;
  transactionId: string;
  action: string;
  type: string | null;
  status: string;
  total: string | null;
  currency: string | null;
}

/** Any other event type: recorded in the ledger, otherwise ignored. */
export interface PaddleOtherEvent extends PaddleEventBase {
  kind: "other";
}

/** A verified, parsed Paddle webhook event. Every field is a Convex-safe value (no `undefined`). */
export type PaddleEvent = PaddleTransactionCompletedEvent | PaddleAdjustmentEvent | PaddleOtherEvent;

/** The founding-member row state the reducer reads and writes. */
export interface FoundingMemberState {
  transactionId: string;
  customerId: string | null;
  status: FoundingMemberStatus;
  purchasedAt: number | null;
  lastEventAt: number;
}

/** What the NOTIFY hook receives: no buyer name, no email. */
export interface FoundingNotification {
  type:
    | "sale"
    | "refund"
    | "partialRefund"
    | "dispute"
    | "disputeReversed"
    | "disputeWarning"
    | "overCapRefundFailed"
    | "emailFetchFailed";
  transactionId: string;
  amount: string | null;
  currency: string | null;
}

/** A side effect the caller runs after persisting the reducer's member state. */
export type FoundingEffect =
  | { type: "notify"; notification: FoundingNotification }
  | { type: "fetchEmail"; customerId: string }
  | { type: "refund"; transactionId: string }
  | { type: "deleteListing"; transactionId: string };
