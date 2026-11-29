import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ensureProjectSecret, readProjectSecret } from "./projectSecret";

describe("readProjectSecret / ensureProjectSecret", () => {
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), "vex-telemetry-secret-"));
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
  });

  function writePackageJson(contents: string): string {
    const path = join(projectDir, "package.json");
    writeFileSync(path, contents);
    return path;
  }

  it("readProjectSecret returns the committed secret", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": {\n    "projectId": "abc123"\n  }\n}\n');

    expect(readProjectSecret({ projectDir })).toBe("abc123");
  });

  it("readProjectSecret returns undefined when package.json has no vexcms.projectId", () => {
    writePackageJson('{\n  "name": "app"\n}\n');

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when projectId is an empty string", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": { "projectId": "" }\n}\n');

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when package.json is missing", () => {
    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when package.json is invalid JSON", () => {
    writePackageJson("{ not json");

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("ensureProjectSecret writes a 64-character hex secret when missing, preserving 2-space indent and trailing newline", () => {
    const path = writePackageJson('{\n  "name": "app",\n  "version": "1.0.0"\n}\n');

    const result = ensureProjectSecret({ projectDir });

    expect(result?.isCreated).toBe(true);
    expect(result?.projectSecret).toMatch(/^[0-9a-f]{64}$/);
    const raw = readFileSync(path, "utf8");
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw).toContain('\n  "vexcms"');
    expect(JSON.parse(raw).vexcms.projectId).toBe(result?.projectSecret);
  });

  it("ensureProjectSecret preserves tab indent and no trailing newline", () => {
    const path = writePackageJson('{\n\t"name": "app"\n}');

    ensureProjectSecret({ projectDir });

    const raw = readFileSync(path, "utf8");
    expect(raw.endsWith("\n")).toBe(false);
    expect(raw).toContain('\n\t"vexcms"');
  });

  it("ensureProjectSecret leaves an existing secret untouched and reports isCreated: false", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": { "projectId": "existing-secret" }\n}\n');

    const result = ensureProjectSecret({ projectDir });

    expect(result).toEqual({ projectSecret: "existing-secret", isCreated: false });
  });

  it("ensureProjectSecret returns undefined, never throws, when package.json is missing", () => {
    expect(() => ensureProjectSecret({ projectDir })).not.toThrow();
    expect(ensureProjectSecret({ projectDir })).toBeUndefined();
  });

  it("ensureProjectSecret returns undefined, never throws, when package.json is invalid JSON", () => {
    writePackageJson("{ not json");

    expect(() => ensureProjectSecret({ projectDir })).not.toThrow();
    expect(ensureProjectSecret({ projectDir })).toBeUndefined();
  });
});
