import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";

import { commitTs, text } from "../index";
import type { AdminField } from "../fields";
import { fingerprintValue } from "../utils/fingerprintValue";
import {
  assertFreshBase,
  fingerprintWrittenFields,
  readStaleWrite,
  STALE_WRITE_ERROR_CODE,
} from "./staleWrite";

const fields = {
  title: text(),
  body: text(),
  updatedAt: commitTs(),
} as unknown as Record<string, AdminField>;

function caught(run: () => void): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
}

describe("assertFreshBase", () => {
  test("checks nothing without a base", () => {
    expect(() =>
      assertFreshBase({ fields, stored: { title: "Theirs" }, next: { title: "Mine" }, base: undefined }),
    ).not.toThrow();
  });

  test("passes when the stored value still matches the base", () => {
    expect(() =>
      assertFreshBase({
        fields,
        stored: { title: "Original" },
        next: { title: "Mine" },
        base: { title: fingerprintValue("Original") },
      }),
    ).not.toThrow();
  });

  test("rejects a key whose stored value moved past the base, naming every conflicting key", () => {
    const error = caught(() =>
      assertFreshBase({
        fields,
        stored: { title: "Theirs", body: "Their body" },
        next: { title: "Mine", body: "My body" },
        base: { title: fingerprintValue("Original"), body: fingerprintValue("Original body") },
      }),
    );
    expect(readStaleWrite(error)?.fields).toEqual(["title", "body"]);
  });

  test("ignores base keys the write does not set", () => {
    expect(() =>
      assertFreshBase({
        fields,
        stored: { title: "Theirs", body: "Original body" },
        next: { body: "My body" },
        base: { title: fingerprintValue("Original"), body: fingerprintValue("Original body") },
      }),
    ).not.toThrow();
  });

  test("lets a write through when it sets the value already stored", () => {
    expect(() =>
      assertFreshBase({
        fields,
        stored: { title: "Same" },
        next: { title: "Same" },
        base: { title: fingerprintValue("Original") },
      }),
    ).not.toThrow();
  });

  test("checks a cleared key in a whole-document replacement", () => {
    const error = caught(() =>
      assertFreshBase({
        fields,
        stored: { title: "Original", body: "Added by someone else" },
        next: { title: "Original", body: undefined },
        base: { title: fingerprintValue("Original"), body: fingerprintValue(undefined) },
      }),
    );
    expect(readStaleWrite(error)?.fields).toEqual(["body"]);
  });

  test("skips commitTs fields", () => {
    expect(() =>
      assertFreshBase({
        fields,
        stored: { updatedAt: BigInt(2) },
        next: { updatedAt: BigInt(3) },
        base: { updatedAt: fingerprintValue(1) },
      }),
    ).not.toThrow();
  });
});

describe("fingerprintWrittenFields", () => {
  test("fingerprints each requested key's stored value, skipping commitTs", () => {
    expect(
      fingerprintWrittenFields({
        fields,
        doc: { title: "Stored", updatedAt: BigInt(5) },
        keys: ["title", "body", "updatedAt"],
      }),
    ).toEqual({ title: fingerprintValue("Stored"), body: fingerprintValue(undefined) });
  });
});

describe("readStaleWrite", () => {
  test("reads the keys, the row id and the current fingerprints from a structured ConvexError", () => {
    const error = new ConvexError({
      code: STALE_WRITE_ERROR_CODE,
      message: "stale",
      fields: ["title"],
      current: { title: "abc" },
      documentId: "draft1",
    });
    expect(readStaleWrite(error)).toEqual({ fields: ["title"], current: { title: "abc" }, documentId: "draft1" });
  });

  test("reads the keys from a local dev server's string-wrapped payload", () => {
    const error = new ConvexError(
      `[Request ID: abc] Server Error\nUncaught VexError: {"code":"STALE_WRITE","message":"stale","fields":["body"]}\n    at handler (convex/vex.ts:1:1)`,
    );
    expect(readStaleWrite(error)).toEqual({ fields: ["body"], current: {} });
  });

  test("returns undefined for any other error", () => {
    expect(readStaleWrite(new ConvexError({ code: "INVALID_WHERE", message: "x" }))).toBeUndefined();
    expect(readStaleWrite(new Error("boom"))).toBeUndefined();
  });
});
