import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { verifyPaddleSignature } from "./verifyPaddleSignature";

const secret = "pdl_ntfset_01test_secret";
const rawBody = '{"event_id":"evt_01","event_type":"transaction.completed"}';
const ts = 1_764_547_200;

function sign(props: { body: string; timestamp: number; key: string }): string {
  return createHmac("sha256", props.key).update(`${props.timestamp}:${props.body}`).digest("hex");
}

describe("verifyPaddleSignature", () => {
  it("accepts a header signed with the destination secret", async () => {
    const signature = `ts=${ts};h1=${sign({ body: rawBody, key: secret, timestamp: ts })}`;
    await expect(verifyPaddleSignature({ nowSeconds: ts + 2, rawBody, secret, signature })).resolves.toBe(true);
  });

  it("accepts when any of several h1 values matches (secret rotation)", async () => {
    const signature = `ts=${ts};h1=${"0".repeat(64)};h1=${sign({ body: rawBody, key: secret, timestamp: ts })}`;
    await expect(verifyPaddleSignature({ nowSeconds: ts, rawBody, secret, signature })).resolves.toBe(true);
  });

  it("rejects a body that differs by one byte from what was signed", async () => {
    const signature = `ts=${ts};h1=${sign({ body: rawBody, key: secret, timestamp: ts })}`;
    await expect(verifyPaddleSignature({ nowSeconds: ts, rawBody: `${rawBody} `, secret, signature })).resolves.toBe(false);
  });

  it("rejects a signature made with another secret", async () => {
    const signature = `ts=${ts};h1=${sign({ body: rawBody, key: "pdl_ntfset_other", timestamp: ts })}`;
    await expect(verifyPaddleSignature({ nowSeconds: ts, rawBody, secret, signature })).resolves.toBe(false);
  });

  it("rejects a timestamp more than 5 seconds from now, in either direction", async () => {
    const signature = `ts=${ts};h1=${sign({ body: rawBody, key: secret, timestamp: ts })}`;
    await expect(verifyPaddleSignature({ nowSeconds: ts + 6, rawBody, secret, signature })).resolves.toBe(false);
    await expect(verifyPaddleSignature({ nowSeconds: ts - 6, rawBody, secret, signature })).resolves.toBe(false);
    await expect(verifyPaddleSignature({ nowSeconds: ts + 5, rawBody, secret, signature })).resolves.toBe(true);
  });

  it("rejects malformed headers and an empty secret", async () => {
    const h1 = sign({ body: rawBody, key: secret, timestamp: ts });
    for (const signature of [`h1=${h1}`, `ts=${ts}`, `ts=abc;h1=${h1}`, ""]) {
      await expect(verifyPaddleSignature({ nowSeconds: ts, rawBody, secret, signature })).resolves.toBe(false);
    }
    await expect(verifyPaddleSignature({ nowSeconds: ts, rawBody, secret: "", signature: `ts=${ts};h1=${h1}` })).resolves.toBe(false);
  });
});
