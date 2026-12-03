import type { PaddleEvent } from "./types";

import { parsePaddleEvent } from "./parsePaddleEvent";
import { verifyPaddleSignature } from "./verifyPaddleSignature";

/**
 * Handles one Paddle webhook request: verifies the `Paddle-Signature` over the
 * raw body, parses the event and hands it to `onEvent`. Only a `2xx` stops
 * Paddle's retries, so every failure after pre-validation — a bad or stale
 * signature, a missing secret, a malformed body, a throw from `onEvent` —
 * returns `500` and the event is retried (Paddle can't tell a forged request
 * from a rotated secret either, so one status covers both).
 *
 * @param props.request - The incoming request; its body is read once, as text.
 * @param props.secret - The destination's endpoint secret key, or `undefined` when unset.
 * @param props.onEvent - Applies the verified event; must be idempotent on `eventId`.
 * @returns `200` once `onEvent` resolved; `500` otherwise (a missing header, an
 *   empty body, a bad or stale signature, a missing secret, a throw from
 *   `onEvent`), so Paddle retries.
 */
export async function handlePaddleWebhook(props: {
  request: Request;
  secret: string | undefined;
  onEvent: (event: PaddleEvent) => Promise<void>;
}): Promise<Response> {
  const signature = props.request.headers.get("paddle-signature") ?? "";
  const rawBody = await props.request.text();
  if (!signature || !rawBody) {
    console.error("paddle webhook: missing signature header or empty body");
    return new Response(null, { status: 500 });
  }

  try {
    if (!props.secret || !(await verifyPaddleSignature({ rawBody, secret: props.secret, signature }))) {
      console.error("paddle webhook: signature verification failed");
      return new Response(null, { status: 500 });
    }
    await props.onEvent(parsePaddleEvent(rawBody));
    return new Response(null, { status: 200 });
  } catch (error) {
    console.error(`paddle webhook: ${error instanceof Error ? error.message : String(error)}`);
    return new Response(null, { status: 500 });
  }
}
