import { describe, expect, it } from "vitest";
import { resolveHostKind } from "./resolveHostKind";

describe("resolveHostKind", () => {
  const cases: Array<[string | null, string]> = [
    ["localhost:3000", "localhost"],
    ["localhost", "localhost"],
    ["127.0.0.1:3000", "localhost"],
    ["127.0.0.1", "localhost"],
    ["[::1]:3000", "localhost"],
    ["my-machine.local", "localhost"],
    ["preview-abc123.vercel.app", "vercelPreview"],
    ["admin.vexcms.dev", "custom"],
    ["admin.vexcms.dev:443", "custom"],
    [null, "unknown"],
    ["", "unknown"],
  ];

  it.each(cases)("resolves %s to %s", (host, expected) => {
    expect(resolveHostKind({ host })).toBe(expected);
  });
});
