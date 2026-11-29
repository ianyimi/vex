import { describe, expect, it } from "vitest";

import { hashTelemetryValue } from "./hashTelemetryValue";

describe("hashTelemetryValue", () => {
  it("matches the known digest of \"fixed-salt\\0hello\", truncated to 16 hex characters", () => {
    expect(hashTelemetryValue({ salt: "fixed-salt", value: "hello" })).toBe("929d1a2d7944bd52");
  });

  it("matches the known digest of \"a\\0b\", truncated to 16 hex characters", () => {
    expect(hashTelemetryValue({ salt: "a", value: "b" })).toBe("59b271ae1bbcb1d3");
  });

  it("returns exactly 16 lowercase hex characters", () => {
    expect(hashTelemetryValue({ salt: "salt", value: "value" })).toMatch(/^[0-9a-f]{16}$/);
  });

  it("is deterministic for the same salt and value", () => {
    const first = hashTelemetryValue({ salt: "salt", value: "value" });
    const second = hashTelemetryValue({ salt: "salt", value: "value" });

    expect(first).toBe(second);
  });

  it("differs when the salt differs", () => {
    expect(hashTelemetryValue({ salt: "salt-a", value: "value" })).not.toBe(
      hashTelemetryValue({ salt: "salt-b", value: "value" }),
    );
  });

  it("differs when the value differs", () => {
    expect(hashTelemetryValue({ salt: "salt", value: "value-a" })).not.toBe(
      hashTelemetryValue({ salt: "salt", value: "value-b" }),
    );
  });
});
