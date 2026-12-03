import * as z from "zod";

/** Paddle environments, named as Paddle.js names them. */
export type PaddleEnvironment = "sandbox" | "production";

/** REST API base URL per environment. */
export const PADDLE_API_BASE_URLS: Record<PaddleEnvironment, string> = {
  production: "https://api.paddle.com",
  sandbox: "https://sandbox-api.paddle.com",
};

const customerResponseSchema = z.object({ data: z.object({ email: z.string() }) });
const adjustmentResponseSchema = z.object({ data: z.object({ id: z.string(), status: z.string() }) });
const errorResponseSchema = z.object({ error: z.object({ code: z.string(), detail: z.string().optional() }) });

/** The server-side Paddle calls founding fulfillment makes. */
export interface PaddleApiClient {
  /** `GET /customers/{id}` → the customer's email (needs `customer.read`). */
  getCustomerEmail: (customerId: string) => Promise<string>;
  /** `POST /adjustments` → a full refund of the transaction (needs `adjustment.write`). */
  refundTransaction: (props: { transactionId: string; reason: string }) => Promise<{ adjustmentId: string; status: string }>;
}

/**
 * Builds a minimal Paddle REST client over `fetch`, so it runs in Convex's
 * default runtime without the Node SDK.
 *
 * @param props.apiKey - A server-side API key for `environment`.
 * @param props.environment - `sandbox` or `production`.
 * @param props.fetch - Injected for tests; defaults to the global `fetch`.
 * @returns The client.
 * @throws From each method: `Paddle API <status> <code>: <detail>` on a non-2xx response.
 */
export function createPaddleApiClient(props: {
  apiKey: string;
  environment: PaddleEnvironment;
  fetch?: typeof fetch;
}): PaddleApiClient {
  const doFetch = props.fetch ?? fetch;
  const baseUrl = PADDLE_API_BASE_URLS[props.environment];

  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await doFetch(`${baseUrl}${path}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { Authorization: `Bearer ${props.apiKey}`, "Content-Type": "application/json" },
      method,
    });
    const text = await response.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!response.ok) {
      const parsed = errorResponseSchema.safeParse(json);
      const reason = parsed.success ? `${parsed.data.error.code}: ${parsed.data.error.detail ?? ""}` : "non-JSON error response";
      throw new Error(`Paddle API ${response.status} ${reason}`);
    }
    if (json === null) {
      throw new Error(`Paddle API ${response.status} returned a non-JSON body`);
    }
    return json;
  }

  return {
    getCustomerEmail: async (customerId) =>
      customerResponseSchema.parse(await request("GET", `/customers/${encodeURIComponent(customerId)}`)).data.email,
    refundTransaction: async ({ reason, transactionId }) => {
      const { data } = adjustmentResponseSchema.parse(
        await request("POST", "/adjustments", { action: "refund", reason, transaction_id: transactionId, type: "full" }),
      );
      return { adjustmentId: data.id, status: data.status };
    },
  };
}
