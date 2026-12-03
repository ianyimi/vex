import { describe, expect, it } from "vitest";

import type { FoundingMemberState, PaddleAdjustmentEvent, PaddleTransactionCompletedEvent } from "./types";

import { reduceFoundingMember } from "./reduceFoundingMember";

const FOUNDING = "pro_founding";
const T0 = Date.parse("2026-12-01T10:00:00Z");

function completed(overrides: Partial<PaddleTransactionCompletedEvent> = {}): PaddleTransactionCompletedEvent {
  return {
    currency: "USD",
    customData: {},
    customerId: "ctm_01",
    eventId: "evt_completed",
    eventType: "transaction.completed",
    kind: "transactionCompleted",
    occurredAt: T0,
    productIds: [FOUNDING],
    total: "1000",
    transactionId: "txn_01",
    ...overrides,
  };
}

function adjustment(overrides: Partial<PaddleAdjustmentEvent> = {}): PaddleAdjustmentEvent {
  return {
    action: "refund",
    adjustmentId: "adj_01",
    currency: "USD",
    eventId: "evt_adjustment",
    eventType: "adjustment.updated",
    kind: "adjustment",
    occurredAt: T0 + 60_000,
    status: "approved",
    total: "1000",
    transactionId: "txn_01",
    type: "full",
    ...overrides,
  };
}

const activeMember: FoundingMemberState = {
  customerId: "ctm_01",
  lastEventAt: T0,
  purchasedAt: T0,
  status: "active",
  transactionId: "txn_01",
};

describe("reduceFoundingMember — transaction.completed", () => {
  it("records an active member, notifies the sale and fetches the email", () => {
    expect(reduceFoundingMember({ event: completed(), foundingProductId: FOUNDING, member: null, seatCap: 3, seatsTaken: 2 })).toEqual({
      effects: [
        { notification: { amount: "1000", currency: "USD", transactionId: "txn_01", type: "sale" }, type: "notify" },
        { customerId: "ctm_01", type: "fetchEmail" },
      ],
      member: { customerId: "ctm_01", lastEventAt: T0, purchasedAt: T0, status: "active", transactionId: "txn_01" },
    });
  });

  it("marks a sale at the cap overCap and refunds it, without fetching the email", () => {
    const result = reduceFoundingMember({ event: completed(), foundingProductId: FOUNDING, member: null, seatCap: 3, seatsTaken: 3 });
    expect(result.member?.status).toBe("overCap");
    expect(result.effects).toContainEqual({ transactionId: "txn_01", type: "refund" });
    expect(result.effects.map((effect) => effect.type)).not.toContain("fetchEmail");
  });

  it("ignores a transaction for another product", () => {
    expect(
      reduceFoundingMember({ event: completed({ productIds: ["pro_other"] }), foundingProductId: FOUNDING, member: null, seatCap: 3, seatsTaken: 0 }),
    ).toEqual({ effects: [], member: null });
  });

  it("does nothing for a member already purchased (a re-sent completion)", () => {
    expect(reduceFoundingMember({ event: completed(), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 })).toEqual({
      effects: [],
      member: null,
    });
  });

  it("fills in a member created by an earlier-arriving refund, keeps its refunded status and fetches no email", () => {
    const refundedFirst: FoundingMemberState = { customerId: null, lastEventAt: T0 + 60_000, purchasedAt: null, status: "refunded", transactionId: "txn_01" };
    const result = reduceFoundingMember({ event: completed(), foundingProductId: FOUNDING, member: refundedFirst, seatCap: 3, seatsTaken: 3 });
    expect(result.member).toEqual({ customerId: "ctm_01", lastEventAt: T0 + 60_000, purchasedAt: T0, status: "refunded", transactionId: "txn_01" });
    expect(result.effects.map((effect) => effect.type)).toEqual(["notify"]);
  });
});

describe("reduceFoundingMember — adjustments", () => {
  it("an approved full refund refunds the member, deletes the listing and notifies", () => {
    expect(reduceFoundingMember({ event: adjustment(), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 })).toEqual({
      effects: [
        { notification: { amount: "1000", currency: "USD", transactionId: "txn_01", type: "refund" }, type: "notify" },
        { transactionId: "txn_01", type: "deleteListing" },
      ],
      member: { ...activeMember, lastEventAt: T0 + 60_000, status: "refunded" },
    });
  });

  it("a refund still pending approval does nothing", () => {
    expect(
      reduceFoundingMember({ event: adjustment({ status: "pending_approval" }), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 }),
    ).toEqual({ effects: [], member: null });
  });

  it("an approved partial refund only notifies", () => {
    const result = reduceFoundingMember({ event: adjustment({ type: "partial" }), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 });
    expect(result.member?.status).toBe("active");
    expect(result.effects).toEqual([{ notification: { amount: "1000", currency: "USD", transactionId: "txn_01", type: "partialRefund" }, type: "notify" }]);
  });

  it("a chargeback disputes the member without deleting the listing; its reversal restores active", () => {
    const disputed = reduceFoundingMember({ event: adjustment({ action: "chargeback" }), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 });
    expect(disputed.member?.status).toBe("disputed");
    expect(disputed.effects.map((effect) => effect.type)).toEqual(["notify"]);

    const reversed = reduceFoundingMember({
      event: adjustment({ action: "chargeback_reverse", eventId: "evt_reverse", occurredAt: T0 + 120_000 }),
      foundingProductId: FOUNDING,
      member: disputed.member,
      seatCap: 3,
      seatsTaken: 1,
    });
    expect(reversed.member?.status).toBe("active");
    expect(reversed.effects).toEqual([{ notification: { amount: "1000", currency: "USD", transactionId: "txn_01", type: "disputeReversed" }, type: "notify" }]);
  });

  it("a chargeback warning only notifies", () => {
    const result = reduceFoundingMember({ event: adjustment({ action: "chargeback_warning" }), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 });
    expect(result.member?.status).toBe("active");
    expect(result.effects.map((effect) => effect.type)).toEqual(["notify"]);
  });

  it("an event older than the member's last event changes nothing (out of order)", () => {
    const refunded: FoundingMemberState = { ...activeMember, lastEventAt: T0 + 300_000, status: "refunded" };
    expect(
      reduceFoundingMember({ event: adjustment({ action: "chargeback" }), foundingProductId: FOUNDING, member: refunded, seatCap: 3, seatsTaken: 1 }),
    ).toEqual({ effects: [], member: null });
  });

  it("the auto refund of an overCap sale keeps overCap and notifies nothing", () => {
    const overCap: FoundingMemberState = { ...activeMember, status: "overCap" };
    expect(reduceFoundingMember({ event: adjustment(), foundingProductId: FOUNDING, member: overCap, seatCap: 3, seatsTaken: 3 })).toEqual({
      effects: [],
      member: { ...overCap, lastEventAt: T0 + 60_000 },
    });
  });

  it("a refund that arrives before its transaction creates the member without purchasedAt", () => {
    expect(reduceFoundingMember({ event: adjustment(), foundingProductId: FOUNDING, member: null, seatCap: 3, seatsTaken: 0 }).member).toEqual({
      customerId: null,
      lastEventAt: T0 + 60_000,
      purchasedAt: null,
      status: "refunded",
      transactionId: "txn_01",
    });
  });

  it("a chargeback reversal on a member that isn't disputed changes no status", () => {
    const result = reduceFoundingMember({ event: adjustment({ action: "chargeback_reverse" }), foundingProductId: FOUNDING, member: activeMember, seatCap: 3, seatsTaken: 1 });
    expect(result).toEqual({ effects: [], member: { ...activeMember, lastEventAt: T0 + 60_000 } });
  });
});
