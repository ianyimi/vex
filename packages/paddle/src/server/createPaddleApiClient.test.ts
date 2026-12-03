import { describe, expect, it, vi } from "vitest";

import { createPaddleApiClient } from "./createPaddleApiClient";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" }, status });
}

describe("createPaddleApiClient", () => {
  it("reads a customer's email from the sandbox API with the bearer key", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { data: { email: "buyer@example.com", id: "ctm_01" } }));
    const client = createPaddleApiClient({ apiKey: "pdl_sdbx_key", environment: "sandbox", fetch: fetchMock });

    await expect(client.getCustomerEmail("ctm_01")).resolves.toBe("buyer@example.com");
    expect(fetchMock).toHaveBeenCalledWith("https://sandbox-api.paddle.com/customers/ctm_01", {
      body: undefined,
      headers: { Authorization: "Bearer pdl_sdbx_key", "Content-Type": "application/json" },
      method: "GET",
    });
  });

  it("posts a full refund adjustment", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, { data: { id: "adj_01", status: "pending_approval" } }));
    const client = createPaddleApiClient({ apiKey: "pdl_live_key", environment: "production", fetch: fetchMock });

    await expect(client.refundTransaction({ reason: "Seat cap reached", transactionId: "txn_01" })).resolves.toEqual({
      adjustmentId: "adj_01",
      status: "pending_approval",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.paddle.com/adjustments",
      expect.objectContaining({
        body: JSON.stringify({ action: "refund", reason: "Seat cap reached", transaction_id: "txn_01", type: "full" }),
        method: "POST",
      }),
    );
  });

  it("throws with Paddle's error code on a non-2xx response", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(403, { error: { code: "forbidden", detail: "missing adjustment.write" } }));
    const client = createPaddleApiClient({ apiKey: "pdl_sdbx_key", environment: "sandbox", fetch: fetchMock });

    await expect(client.refundTransaction({ reason: "x", transactionId: "txn_01" })).rejects.toThrow("Paddle API 403 forbidden: missing adjustment.write");
  });

  it("keeps the HTTP status when an error response isn't JSON", async () => {
    const fetchMock = vi.fn(async () => new Response("<html>Bad Gateway</html>", { headers: { "Content-Type": "text/html" }, status: 502 }));
    const client = createPaddleApiClient({ apiKey: "pdl_sdbx_key", environment: "sandbox", fetch: fetchMock });

    await expect(client.getCustomerEmail("ctm_01")).rejects.toThrow("Paddle API 502 non-JSON error response");
  });
});
