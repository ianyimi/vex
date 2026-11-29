import { describe, expect, test } from "vitest";

import { fingerprintValue } from "./fingerprintValue";

function bytes(values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer;
}

describe("fingerprintValue", () => {
  test("is stable across releases for a fixed value", () => {
    expect(fingerprintValue({ title: "Hello", tags: ["a", "b"], count: 2 })).toBe("a2hc26aaen");
    expect(fingerprintValue(undefined)).toBe("25i2gekeftp");
    expect(fingerprintValue("")).toBe("2goac341yzw");
  });

  test("ignores object key order, at every depth", () => {
    expect(fingerprintValue({ a: 1, b: { c: [1, 2], d: "x" } })).toBe(
      fingerprintValue({ b: { d: "x", c: [1, 2] }, a: 1 }),
    );
  });

  test("treats an undefined object entry as absent, matching what Convex stores", () => {
    expect(fingerprintValue({ a: 1, b: undefined })).toBe(fingerprintValue({ a: 1 }));
  });

  test("distinguishes values that only look alike", () => {
    const fingerprints = [
      undefined,
      null,
      "",
      0,
      -0,
      "0",
      BigInt(0),
      false,
      [],
      {},
      [undefined],
      "null",
    ].map(fingerprintValue);
    expect(new Set(fingerprints).size).toBe(fingerprints.length);
  });

  test("keeps array order significant", () => {
    expect(fingerprintValue([1, 2])).not.toBe(fingerprintValue([2, 1]));
  });

  test("compares bytes by content", () => {
    expect(fingerprintValue(bytes([1, 2, 255]))).toBe(fingerprintValue(bytes([1, 2, 255])));
    expect(fingerprintValue(bytes([1, 2, 255]))).not.toBe(fingerprintValue(bytes([1, 2, 254])));
  });

  test("changes when one nested block item changes", () => {
    const blocks = [
      { id: "b1", blockType: "hero", heading: "One" },
      { id: "b2", blockType: "hero", heading: "Two" },
    ];
    const edited = [blocks[0], { ...blocks[1], heading: "Two!" }];
    expect(fingerprintValue(blocks)).not.toBe(fingerprintValue(edited));
    expect(fingerprintValue(blocks)).toBe(fingerprintValue(structuredClone(blocks)));
  });

  test("does not confuse a string with characters used by the encoding", () => {
    expect(fingerprintValue({ a: "1,b:2" })).not.toBe(fingerprintValue({ a: "1", b: 2 }));
    expect(fingerprintValue(["a,b"])).not.toBe(fingerprintValue(["a", "b"]));
  });
});
