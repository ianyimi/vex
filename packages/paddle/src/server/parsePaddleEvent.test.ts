import { describe, expect, it } from "vitest";

import { parsePaddleEvent } from "./parsePaddleEvent";

describe("parsePaddleEvent", () => {
  it("keeps the founding fields of transaction.completed, with microsecond timestamps and string custom data", () => {
    const event = parsePaddleEvent(
      JSON.stringify({
        data: {
          currency_code: "USD",
          custom_data: { githubUsername: "octocat", nested: { a: 1 }, seats: 2 },
          customer_id: "ctm_01",
          details: { totals: { grand_total: "1000", total: "1000" } },
          id: "txn_01",
          items: [{ price: { id: "pri_01", product_id: "pro_founding" } }, { price: { id: "pri_02", product_id: "pro_other" } }],
        },
        event_id: "evt_01",
        event_type: "transaction.completed",
        notification_id: "ntf_01",
        occurred_at: "2026-12-01T10:18:49.621022Z",
      }),
    );
    expect(event).toEqual({
      currency: "USD",
      customData: { githubUsername: "octocat" },
      customerId: "ctm_01",
      eventId: "evt_01",
      eventType: "transaction.completed",
      kind: "transactionCompleted",
      occurredAt: Date.parse("2026-12-01T10:18:49.621Z"),
      productIds: ["pro_founding", "pro_other"],
      total: "1000",
      transactionId: "txn_01",
    });
  });

  it("reads an adjustment's action, type, status and totals", () => {
    const event = parsePaddleEvent(
      JSON.stringify({
        data: { action: "refund", currency_code: "USD", id: "adj_01", status: "approved", totals: { total: "1000" }, transaction_id: "txn_01", type: "full" },
        event_id: "evt_02",
        event_type: "adjustment.updated",
        occurred_at: "2026-12-01T11:00:00Z",
      }),
    );
    expect(event).toEqual({
      action: "refund",
      adjustmentId: "adj_01",
      currency: "USD",
      eventId: "evt_02",
      eventType: "adjustment.updated",
      kind: "adjustment",
      occurredAt: Date.parse("2026-12-01T11:00:00Z"),
      status: "approved",
      total: "1000",
      transactionId: "txn_01",
      type: "full",
    });
  });

  it("reduces any other event type to its envelope", () => {
    expect(
      parsePaddleEvent(JSON.stringify({ data: {}, event_id: "evt_03", event_type: "customer.created", occurred_at: "2026-12-01T11:00:00Z" })),
    ).toEqual({ eventId: "evt_03", eventType: "customer.created", kind: "other", occurredAt: Date.parse("2026-12-01T11:00:00Z") });
  });

  it("throws on non-JSON, a missing event_id, or a completed transaction without an id", () => {
    expect(() => parsePaddleEvent("not json")).toThrow();
    expect(() => parsePaddleEvent(JSON.stringify({ event_type: "x", occurred_at: "2026-12-01T11:00:00Z" }))).toThrow();
    expect(() =>
      parsePaddleEvent(JSON.stringify({ data: { items: [] }, event_id: "evt_04", event_type: "transaction.completed", occurred_at: "2026-12-01T11:00:00Z" })),
    ).toThrow();
  });
});
