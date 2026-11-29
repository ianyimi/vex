import { describe, expect, it } from "vitest";

import { createProjectId } from "./projectId";

describe("createProjectId", () => {
  it("returns a 64-character lowercase hex string", () => {
    expect(createProjectId({ projectSecret: "abc123" })).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic for the same secret", () => {
    const first = createProjectId({ projectSecret: "test-secret-value" });
    const second = createProjectId({ projectSecret: "test-secret-value" });

    expect(first).toBe(second);
  });

  it("differs when the secret differs", () => {
    expect(createProjectId({ projectSecret: "secret-a" })).not.toBe(
      createProjectId({ projectSecret: "secret-b" }),
    );
  });
});
