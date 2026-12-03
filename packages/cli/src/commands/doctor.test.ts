import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { scaffoldDefaultTemplate } from "../lib/doctor/test/projectFixture";
import { doctorCommand } from "./doctor";

describe("doctorCommand", () => {
  let dir: string;
  let printed: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "vex-doctor-cmd-"));
    printed = [];
    vi.stubEnv("CONVEX_DEPLOYMENT", undefined);
    vi.spyOn(console, "log").mockImplementation((line: string) => printed.push(line));
    vi.spyOn(console, "error").mockImplementation((line: string) => printed.push(line));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it("exits 1 and prints a parseable report when required steps are missing", async () => {
    const code = await doctorCommand({ cwd: dir, json: true });

    expect(code).toBe(1);
    const report = JSON.parse(printed.join("\n"));
    expect(report).toMatchObject({ schemaVersion: 1, ok: false });
    expect(report.checks.find((check: { id: string }) => check.id === "app-router")).toMatchObject({
      status: "fail",
      docsUrl: "https://docs.vexcms.dev/guides/add-to-existing-app/#before-you-start",
    });
  });

  it("exits 2 when the directory doesn't exist", async () => {
    const code = await doctorCommand({ cwd: join(dir, "missing"), json: true });

    expect(code).toBe(2);
    expect(JSON.parse(printed.join("\n"))).toEqual({
      schemaVersion: 1,
      error: `Project directory not found: ${join(dir, "missing")}`,
    });
  });

  it("exits 0 on a fresh scaffold", async () => {
    await scaffoldDefaultTemplate(join(dir, "app"));
    printed = [];

    const code = await doctorCommand({ cwd: join(dir, "app") });

    expect(code).toBe(0);
    expect(printed.join("\n")).toContain("Every required step is in place.");
  }, 30_000);
});
