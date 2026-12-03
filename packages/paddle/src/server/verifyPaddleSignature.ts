/** Paddle's SDKs reject a signature whose `ts` is further than this from the current time. */
export const PADDLE_SIGNATURE_TOLERANCE_SECONDS = 5;

/**
 * Compares two hex digests in time independent of where they first differ.
 *
 * @param a - The first digest.
 * @param b - The second digest.
 * @returns Whether they are equal.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < a.length; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * Verifies a `Paddle-Signature` header (`ts=<unix>;h1=<hex>[;h1=<hex>]`) with
 * Web Crypto, so it runs in Convex's default runtime. The signed payload is
 * `` `${ts}:${rawBody}` ``, HMAC-SHA256 with the destination's secret; any
 * `h1` may match (Paddle sends several while it rotates a secret).
 *
 * @param props.rawBody - The request body exactly as received (`request.text()`).
 * @param props.signature - The `Paddle-Signature` header value.
 * @param props.secret - The notification destination's endpoint secret key.
 * @param props.nowSeconds - Current Unix time; defaults to the clock.
 * @param props.toleranceSeconds - Allowed `ts` skew; defaults to {@link PADDLE_SIGNATURE_TOLERANCE_SECONDS}.
 * @returns `true` only for a well-formed header, a fresh timestamp and a matching signature.
 */
export async function verifyPaddleSignature(props: {
  rawBody: string;
  signature: string;
  secret: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): Promise<boolean> {
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of props.signature.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "ts") {
      timestamp = value;
    } else if (key === "h1") {
      signatures.push(value);
    }
  }

  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0 || !props.secret) {
    return false;
  }

  const now = props.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = props.toleranceSeconds ?? PADDLE_SIGNATURE_TOLERANCE_SECONDS;
  if (Math.abs(now - Number(timestamp)) > tolerance) {
    return false;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(props.secret), { hash: "SHA-256", name: "HMAC" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}:${props.rawBody}`));
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((signature) => timingSafeEqual(signature, expected));
}
