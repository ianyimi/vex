// @vitest-environment edge-runtime
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import "../vex"

import { createConvexTest } from "~/testing/createConvexTest"
import { find } from "~/vexcms/api"

import { api, internal } from "../_generated/api"

const SECRET = "pdl_ntfset_test_secret"
const PRODUCT = "pro_founding"

function adjustmentEvent(props: { action: string; eventId: string; occurredAt: string; status?: string; transactionId: string; }) {
  return {
    data: {
      action: props.action,
      currency_code: "USD",
      id: `adj_${props.eventId}`,
      status: props.status ?? "approved",
      totals: { total: "1000" },
      transaction_id: props.transactionId,
      type: "full",
    },
    event_id: props.eventId,
    event_type: "adjustment.updated",
    occurred_at: props.occurredAt,
  }
}

function completedEvent(props: {
  customData?: Record<string, string>;
  eventId: string;
  occurredAt?: string;
  productId?: string;
  transactionId: string;
}) {
  return {
    data: {
      currency_code: "USD",
      custom_data: props.customData ?? null,
      customer_id: `ctm_${props.transactionId}`,
      details: { totals: { grand_total: "1000" } },
      id: props.transactionId,
      items: [{ price: { id: "pri_founding", product_id: props.productId ?? PRODUCT } }],
    },
    event_id: props.eventId,
    event_type: "transaction.completed",
    occurred_at: props.occurredAt ?? "2026-12-01T10:00:00.000000Z",
  }
}

async function members(t: ReturnType<typeof createConvexTest>) {
  return rows(t, "foundingMembers")
}

async function rows<TCollection extends "foundingListings" | "foundingMembers" | "paddleEvents">(
  t: ReturnType<typeof createConvexTest>,
  collection: TCollection,
) {
  return t.run((ctx) => find({ access: { bypass: true }, collection, ctx }))
}

async function signedPost(t: ReturnType<typeof createConvexTest>, body: unknown, secret = SECRET) {
  const rawBody = JSON.stringify(body)
  const ts = Math.floor(Date.now() / 1000)
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { hash: "SHA-256", name: "HMAC" }, false, ["sign"])
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${ts}:${rawBody}`))
  const h1 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  return t.fetch("/paddle/webhook", { body: rawBody, headers: { "paddle-signature": `ts=${ts};h1=${h1}` }, method: "POST" })
}

describe("POST /paddle/webhook", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv("PADDLE_WEBHOOK_SECRET", SECRET)
    vi.stubEnv("PADDLE_FOUNDING_PRODUCT_ID", PRODUCT)
    vi.stubEnv("PADDLE_FOUNDING_PRICE_ID", "pri_founding")
    vi.stubEnv("FOUNDING_SEAT_CAP", "2")
    vi.stubEnv("PADDLE_ENV", "sandbox")
    vi.stubEnv("PADDLE_API_KEY", "pdl_sdbx_runtime")
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("records an active member once, however often the same event is delivered", async () => {
    const t = createConvexTest()
    const event = completedEvent({ eventId: "evt_1", transactionId: "txn_1" })

    expect((await signedPost(t, event)).status).toBe(200)
    expect((await signedPost(t, event)).status).toBe(200)

    expect(await members(t)).toEqual([
      expect.objectContaining({ customerId: "ctm_txn_1", status: "active", transactionId: "txn_1" }),
    ])
    expect(await rows(t, "paddleEvents")).toHaveLength(1)
  })

  it("answers 500 and stores nothing for a request signed with another secret", async () => {
    const t = createConvexTest()
    const response = await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }), "pdl_ntfset_wrong")

    expect(response.status).toBe(500)
    expect(await members(t)).toHaveLength(0)
    expect(await rows(t, "paddleEvents")).toHaveLength(0)
  })

  it("answers 500 without recording the event when the seat cap isn't configured, so Paddle retries", async () => {
    vi.stubEnv("FOUNDING_SEAT_CAP", "")
    const t = createConvexTest()

    expect((await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))).status).toBe(500)
    expect(await rows(t, "paddleEvents")).toHaveLength(0)
  })

  it("ignores a transaction for another product", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", productId: "pro_other", transactionId: "txn_1" }))
    expect(await members(t)).toHaveLength(0)
  })

  it("marks a sale over the cap overCap and refunds it through the API", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { id: "adj_auto", status: "pending_approval" } }), { status: 201 }))
    vi.stubGlobal("fetch", fetchMock)
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await signedPost(t, completedEvent({ eventId: "evt_2", transactionId: "txn_2" }))
    fetchMock.mockClear()

    await signedPost(t, completedEvent({ customData: { githubUsername: "late", listingName: "Late" }, eventId: "evt_3", transactionId: "txn_3" }))
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await rows(t, "foundingListings")).toHaveLength(0)
    expect((await members(t)).find((member) => member.transactionId === "txn_3")?.githubUsername).toBeUndefined()

    expect((await members(t)).find((member) => member.transactionId === "txn_3")?.status).toBe("overCap")
    expect((await members(t)).find((member) => member.transactionId === "txn_3")?.email).toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith(
      "https://sandbox-api.paddle.com/adjustments",
      expect.objectContaining({
        body: JSON.stringify({ action: "refund", reason: "Founding member seats sold out", transaction_id: "txn_3", type: "full" }),
        method: "POST",
      }),
    )
    await expect(t.query(api.founding.checkout.availability, {})).resolves.toEqual({ priceId: "pri_founding", status: "soldOut" })
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_3" })).resolves.toEqual({ githubUsername: null, state: "overCap" })
  })

  it("stores the GitHub username and listing name the buyer entered before paying, re-validating them", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ customData: { githubUsername: "octocat", listingName: "  Octo  Studio " }, eventId: "evt_1", transactionId: "txn_1" }))
    await signedPost(t, completedEvent({ customData: { githubUsername: "not valid", listingName: "x".repeat(61) }, eventId: "evt_2", transactionId: "txn_2" }))

    const rows = await members(t)
    expect(rows.find((member) => member.transactionId === "txn_1")?.githubUsername).toBe("octocat")
    expect(rows.find((member) => member.transactionId === "txn_2")?.githubUsername).toBeUndefined()
    await expect(t.query(internal.founding.listing.readme, {})).resolves.toEqual(["Octo Studio"])
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: "octocat", state: "listed" })
  })

  it("fetches and stores the buyer's email after the sale", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: { email: "buyer@example.com" } }), { status: 200 })))
    const t = createConvexTest()

    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    expect((await members(t))[0]?.email).toBe("buyer@example.com")
  })

  it("retries a failed email lookup and stores the email once Paddle answers", async () => {
    let calls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++
        return calls <= 2
          ? new Response("<html>Bad Gateway</html>", { status: 502 })
          : new Response(JSON.stringify({ data: { email: "buyer@example.com" } }), { status: 200 })
      }),
    )
    const t = createConvexTest()

    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    expect(calls).toBe(3)
    expect((await members(t))[0]?.email).toBe("buyer@example.com")
  })

  it("notifies emailFetchFailed once every email-lookup retry has failed", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { code: "forbidden" } }), { status: 403 }))
    vi.stubGlobal("fetch", fetchMock)
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const t = createConvexTest()

    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect((await members(t))[0]?.email).toBeUndefined()
    const notified = info.mock.calls.map(([line]) => JSON.parse(String(line)) as { type: string })
    expect(notified.filter((entry) => entry.type === "emailFetchFailed")).toHaveLength(1)
  })

  it("retries a failed over-cap refund until Paddle accepts it, without notifying a failure", async () => {
    let refundCalls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/adjustments")) {
          refundCalls++
          return refundCalls === 1
            ? new Response(JSON.stringify({ error: { code: "internal_error" } }), { status: 503 })
            : new Response(JSON.stringify({ data: { id: "adj_auto", status: "pending_approval" } }), { status: 201 })
        }
        return new Response(JSON.stringify({ data: { email: "buyer@example.com" } }), { status: 200 })
      }),
    )
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.stubEnv("FOUNDING_SEAT_CAP", "1")
    const t = createConvexTest()

    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await signedPost(t, completedEvent({ eventId: "evt_2", transactionId: "txn_2" }))
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    expect(refundCalls).toBe(2)
    const notified = info.mock.calls.map(([line]) => JSON.parse(String(line)) as { type: string })
    expect(notified.some((entry) => entry.type === "overCapRefundFailed")).toBe(false)
  })

  it("an approved refund marks the member refunded and removes the listing; a stale chargeback after it changes nothing", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.mutation(api.founding.listing.saveDetails, { displayName: "Ada", transactionId: "txn_1" })

    await signedPost(t, adjustmentEvent({ action: "refund", eventId: "evt_2", occurredAt: "2026-12-01T11:00:00Z", transactionId: "txn_1" }))
    await signedPost(t, adjustmentEvent({ action: "chargeback", eventId: "evt_3", occurredAt: "2026-12-01T10:30:00Z", transactionId: "txn_1" }))

    expect((await members(t))[0]?.status).toBe("refunded")
    expect(await rows(t, "foundingListings")).toHaveLength(0)
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: null, state: "ineligible" })
  })

  it("keeps a refund that arrived before its transaction", async () => {
    const t = createConvexTest()
    await signedPost(t, adjustmentEvent({ action: "refund", eventId: "evt_2", occurredAt: "2026-12-01T11:00:00Z", transactionId: "txn_1" }))
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))

    expect(await members(t)).toEqual([
      expect.objectContaining({ customerId: "ctm_txn_1", purchasedAt: Date.parse("2026-12-01T10:00:00Z"), status: "refunded" }),
    ])
  })
})

describe("founding listing", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv("PADDLE_WEBHOOK_SECRET", SECRET)
    vi.stubEnv("PADDLE_FOUNDING_PRODUCT_ID", PRODUCT)
    vi.stubEnv("FOUNDING_SEAT_CAP", "5")
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it("is pending before the webhook, eligible after it, and listed after opting in", async () => {
    const t = createConvexTest()
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: null, state: "pending" })
    await expect(t.mutation(api.founding.listing.saveDetails, { displayName: "Ada", transactionId: "txn_1" })).rejects.toThrow(
      "No active founding membership",
    )

    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: null, state: "eligible" })

    await t.mutation(api.founding.listing.saveDetails, { displayName: "  Ada Lovelace  ", transactionId: "txn_1" })
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: null, state: "listed" })
    await expect(t.query(internal.founding.listing.readme, {})).resolves.toEqual(["Ada Lovelace"])
  })

  it("rejects empty details, an over-long display name and an invalid GitHub username; saves a username alone", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))

    await expect(t.mutation(api.founding.listing.saveDetails, { displayName: "   ", transactionId: "txn_1" })).rejects.toThrow("Enter a GitHub username")
    await expect(t.mutation(api.founding.listing.saveDetails, { displayName: "x".repeat(61), transactionId: "txn_1" })).rejects.toThrow("1–60")
    await expect(t.mutation(api.founding.listing.saveDetails, { githubUsername: "no spaces", transactionId: "txn_1" })).rejects.toThrow("GitHub username")

    await t.mutation(api.founding.listing.saveDetails, { githubUsername: "@octocat", transactionId: "txn_1" })
    expect((await members(t))[0]?.githubUsername).toBe("octocat")
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: "octocat", state: "eligible" })
  })

  it("hides a disputed member from the README until the dispute is reversed", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.mutation(api.founding.listing.saveDetails, { displayName: "Ada", transactionId: "txn_1" })

    await signedPost(t, adjustmentEvent({ action: "chargeback", eventId: "evt_2", occurredAt: "2026-12-01T11:00:00Z", transactionId: "txn_1" }))
    await expect(t.query(internal.founding.listing.readme, {})).resolves.toEqual([])

    await signedPost(t, adjustmentEvent({ action: "chargeback_reverse", eventId: "evt_3", occurredAt: "2026-12-01T12:00:00Z", transactionId: "txn_1" }))
    await expect(t.query(internal.founding.listing.readme, {})).resolves.toEqual(["Ada"])
  })

  it("removes a listing by the member's email, case-insensitively", async () => {
    const t = createConvexTest()
    await signedPost(t, completedEvent({ eventId: "evt_1", transactionId: "txn_1" }))
    await t.mutation(internal.founding.ingest.setMemberEmail, { email: "Ada@Example.com", transactionId: "txn_1" })
    await t.mutation(api.founding.listing.saveDetails, { displayName: "Ada", transactionId: "txn_1" })

    await expect(t.mutation(internal.founding.listing.removeByEmail, { email: "ada@example.com" })).resolves.toBe(1)
    await expect(t.query(api.founding.listing.status, { transactionId: "txn_1" })).resolves.toEqual({ githubUsername: null, state: "eligible" })
  })
})

describe("founding checkout availability", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("is unavailable until the price, product and cap are configured, then open", async () => {
    vi.stubEnv("PADDLE_FOUNDING_PRICE_ID", "")
    const t = createConvexTest()
    await expect(t.query(api.founding.checkout.availability, {})).resolves.toEqual({ priceId: null, status: "unavailable" })

    vi.stubEnv("PADDLE_FOUNDING_PRICE_ID", "pri_founding")
    vi.stubEnv("PADDLE_FOUNDING_PRODUCT_ID", PRODUCT)
    vi.stubEnv("FOUNDING_SEAT_CAP", "1")
    await expect(t.query(api.founding.checkout.availability, {})).resolves.toEqual({ priceId: "pri_founding", status: "open" })
  })
})
