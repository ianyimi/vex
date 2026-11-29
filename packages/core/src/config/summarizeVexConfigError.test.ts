import { describe, expect, it } from "vitest";

import { VexAccessConfigError } from "../access";
import { VexAuthConfigError } from "../auth/types";
import { VexComponentConfigError } from "../components";
import { VexConfigError } from "../errors";
import { VexStorageConfigError } from "../media";
import { isVexConfigError, summarizeVexConfigError } from "./summarizeVexConfigError";

describe("isVexConfigError", () => {
  it.each([
    new VexConfigError("x"),
    new VexAccessConfigError("x"),
    new VexAuthConfigError("x"),
    new VexComponentConfigError("x"),
    new VexStorageConfigError("x"),
  ])("recognizes %s", (error) => {
    expect(isVexConfigError(error)).toBe(true);
  });

  it("recognizes a structurally separate copy by name", () => {
    const copy = new Error("x");
    copy.name = "VexStorageConfigError";
    expect(isVexConfigError(copy)).toBe(true);
  });

  it("rejects plain errors, inherited Object keys, and non-errors", () => {
    expect(isVexConfigError(new TypeError("x"))).toBe(false);
    const inherited = new Error("x");
    inherited.name = "toString";
    expect(isVexConfigError(inherited)).toBe(false);
    expect(isVexConfigError({ name: "VexConfigError", message: "x" })).toBe(false);
  });
});

describe("summarizeVexConfigError", () => {
  it("omits the message when detail is off", () => {
    const error = new VexStorageConfigError('Media collection "images" → "s3" is unregistered');
    expect(summarizeVexConfigError({ error, includeDetail: false })).toEqual({
      category: "storage",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#storage",
    });
  });

  it("includes name and message when detail is on", () => {
    const error = new VexAuthConfigError("roles field is client-writable");
    expect(summarizeVexConfigError({ error, includeDetail: true })).toEqual({
      category: "auth",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#auth",
      detail: { name: "VexAuthConfigError", message: "roles field is client-writable" },
    });
  });

  it("categorizes a non-Vex error as unexpected", () => {
    expect(
      summarizeVexConfigError({ error: new TypeError("posts is undefined"), includeDetail: true }),
    ).toEqual({
      category: "unexpected",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected",
      detail: { name: "TypeError", message: "posts is undefined" },
    });
  });

  it("describes a thrown non-Error value in detail mode", () => {
    expect(summarizeVexConfigError({ error: "boom", includeDetail: true }).detail).toEqual({
      name: "string",
      message: "boom",
    });
  });

  it("copies a framework digest in both modes", () => {
    const error = Object.assign(new Error("An error occurred in the Server Components render."), {
      digest: "1234567",
    });
    expect(summarizeVexConfigError({ error, includeDetail: false })).toEqual({
      category: "unexpected",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected",
      digest: "1234567",
    });
  });
});
