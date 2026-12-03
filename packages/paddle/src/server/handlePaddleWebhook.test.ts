import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { handlePaddleWebhook } from "./handlePaddleWebhook";

const secret = "pdl_ntfset_01test_secret";
const body = JSON.stringify({ data: {}, event_id: "evt_01", event_type: "customer.created", occurred_at: "2026-12-01T11:00:00Z" });

function signedRequest(props: { rawBody: string; key: string }): Request {
  const ts = Math.floor(Date.now() / 1000);
  const h1 = createHmac("sha256", props.key).update(`${ts}:${props.rawBody}`).digest("hex");
  return new Request("https://example.convex.site/paddle/webhook", {
    body: props.rawBody,
    headers: { "paddle-signature": `ts=${ts};h1=${h1}` },
    method: "POST",
  });
}

describe("handlePaddleWebhook", () => {
  it("passes a verified event to onEvent and answers 200", async () => {
    const onEvent = vi.fn(async () => {});
    const response = await handlePaddleWebhook({ onEvent, request: signedRequest({ key: secret, rawBody: body }), secret });
    expect(response.status).toBe(200);
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ eventId: "evt_01", kind: "other" }));
  });

  it("answers 500 without calling onEvent when the signature doesn't match", async () => {
    const onEvent = vi.fn(async () => {});
    const response = await handlePaddleWebhook({ onEvent, request: signedRequest({ key: "pdl_ntfset_wrong", rawBody: body }), secret });
    expect(response.status).toBe(500);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("answers 500 when the secret isn't configured", async () => {
    const response = await handlePaddleWebhook({ onEvent: async () => {}, request: signedRequest({ key: secret, rawBody: body }), secret: undefined });
    expect(response.status).toBe(500);
  });

  it("answers 500 when onEvent throws, so Paddle retries", async () => {
    const response = await handlePaddleWebhook({
      onEvent: async () => {
        throw new Error("db down");
      },
      request: signedRequest({ key: secret, rawBody: body }),
      secret,
    });
    expect(response.status).toBe(500);
  });

  it("answers 400 for a request without a signature header", async () => {
    const request = new Request("https://example.convex.site/paddle/webhook", { body, method: "POST" });
    const response = await handlePaddleWebhook({ onEvent: async () => {}, request, secret });
    expect(response.status).toBe(400);
  });
});
