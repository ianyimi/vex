import type { FoundingMemberStatus } from "../collections/constants";
import type { FoundingEffect, FoundingMemberState, FoundingNotification, PaddleEvent } from "./types";

import { FOUNDING_MEMBER_STATUSES } from "../collections/constants";

/** The reducer's verdict: the row to write (`null` = leave the table alone) and the effects to run after it. */
export interface FoundingMemberReduction {
  member: FoundingMemberState | null;
  effects: FoundingEffect[];
}

const NO_CHANGE: FoundingMemberReduction = { effects: [], member: null };

/**
 * What one adjustment does: the status it moves the member to (if any) and what to notify.
 *
 * @param event - The parsed adjustment event.
 * @returns The outcome, or `null` when the adjustment changes nothing (pending, rejected, or an unhandled action).
 */
function classifyAdjustment(event: Extract<PaddleEvent, { kind: "adjustment" }>):
  | { target: FoundingMemberStatus | null; notification: FoundingNotification["type"]; deleteListing: boolean }
  | null {
  if (event.action === "refund") {
    if (event.status !== "approved") {
      return null;
    }
    return event.type === "partial"
      ? { deleteListing: false, notification: "partialRefund", target: null }
      : { deleteListing: true, notification: "refund", target: FOUNDING_MEMBER_STATUSES.refunded };
  }
  if (event.status === "rejected") {
    return null;
  }
  switch (event.action) {
    case "chargeback":
      return { deleteListing: false, notification: "dispute", target: FOUNDING_MEMBER_STATUSES.disputed };
    case "chargeback_reverse":
      return { deleteListing: false, notification: "disputeReversed", target: FOUNDING_MEMBER_STATUSES.active };
    case "chargeback_warning":
      return { deleteListing: false, notification: "disputeWarning", target: null };
    default:
      return null;
  }
}

/**
 * Applies one verified Paddle event to a founding member. Pure: the caller
 * reads the current row and the seat count, writes `member` when it isn't
 * `null`, and runs `effects` afterwards.
 *
 * - `transaction.completed` for the founding product creates the member:
 *   `active`, or `overCap` with a refund effect when `seatsTaken >= seatCap`.
 *   The email is fetched only when the member ends up `active`; an `overCap`
 *   sale and an already-refunded/disputed fill-in never fetch it. When an
 *   adjustment for the transaction arrived first, it only fills in
 *   `customerId`/`purchasedAt` and keeps the newer status.
 * - Adjustments move the status (approved full refund → `refunded`,
 *   chargeback → `disputed`, chargeback reversal → `active` from `disputed`)
 *   only when the event is newer than `lastEventAt`, and only a real status
 *   change produces effects, so duplicates and stale deliveries do nothing.
 *   An `overCap` member's own refund keeps the `overCap` status.
 *
 * @param props.member - The current row for the event's transaction, or `null`.
 * @param props.event - The verified event.
 * @param props.foundingProductId - The founding product's Paddle ID (`pro_…`).
 * @param props.seatsTaken - Members currently holding a seat, excluding this transaction.
 * @param props.seatCap - The founding seat cap.
 * @returns The row to write and the effects to schedule.
 */
export function reduceFoundingMember(props: {
  member: FoundingMemberState | null;
  event: PaddleEvent;
  foundingProductId: string;
  seatsTaken: number;
  seatCap: number;
}): FoundingMemberReduction {
  const { event, member } = props;

  if (event.kind === "transactionCompleted") {
    if (!event.productIds.includes(props.foundingProductId)) {
      return NO_CHANGE;
    }
    const sale: FoundingEffect = {
      notification: { amount: event.total, currency: event.currency, transactionId: event.transactionId, type: "sale" },
      type: "notify",
    };
    const fetchEmail = (active: boolean): FoundingEffect[] =>
      active && event.customerId ? [{ customerId: event.customerId, type: "fetchEmail" }] : [];

    if (member?.purchasedAt != null) {
      return NO_CHANGE;
    }
    if (member && member.lastEventAt >= event.occurredAt) {
      return {
        effects: [sale, ...fetchEmail(member.status === FOUNDING_MEMBER_STATUSES.active)],
        member: { ...member, customerId: event.customerId ?? member.customerId, purchasedAt: event.occurredAt },
      };
    }

    const overCap = props.seatsTaken >= props.seatCap;
    return {
      effects: [sale, ...fetchEmail(!overCap), ...(overCap ? [{ transactionId: event.transactionId, type: "refund" } as const] : [])],
      member: {
        customerId: event.customerId,
        lastEventAt: event.occurredAt,
        purchasedAt: event.occurredAt,
        status: overCap ? FOUNDING_MEMBER_STATUSES.overCap : FOUNDING_MEMBER_STATUSES.active,
        transactionId: event.transactionId,
      },
    };
  }

  if (event.kind !== "adjustment") {
    return NO_CHANGE;
  }
  const outcome = classifyAdjustment(event);
  if (!outcome || (member && member.lastEventAt >= event.occurredAt)) {
    return NO_CHANGE;
  }

  const notify: FoundingEffect = {
    notification: { amount: event.total, currency: event.currency, transactionId: event.transactionId, type: outcome.notification },
    type: "notify",
  };
  const deleteListing: FoundingEffect[] = outcome.deleteListing ? [{ transactionId: event.transactionId, type: "deleteListing" }] : [];

  if (!outcome.target) {
    return member ? { effects: [notify], member: { ...member, lastEventAt: event.occurredAt } } : NO_CHANGE;
  }

  if (!member) {
    return {
      effects: [notify, ...deleteListing],
      member: { customerId: null, lastEventAt: event.occurredAt, purchasedAt: null, status: outcome.target, transactionId: event.transactionId },
    };
  }

  const isOwnOverCapRefund = member.status === FOUNDING_MEMBER_STATUSES.overCap && outcome.target === FOUNDING_MEMBER_STATUSES.refunded;
  const isReversalOfNonDispute =
    event.action === "chargeback_reverse" && member.status !== FOUNDING_MEMBER_STATUSES.disputed;
  if (member.status === outcome.target || isOwnOverCapRefund || isReversalOfNonDispute) {
    return { effects: [], member: { ...member, lastEventAt: event.occurredAt } };
  }

  return {
    effects: [notify, ...deleteListing],
    member: { ...member, lastEventAt: event.occurredAt, status: outcome.target },
  };
}
