import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { DOCTOR_CHECKS, runDoctor } from "./runDoctor";
import { createProjectFixture, type ProjectFixture, scaffoldDefaultTemplate } from "./test/projectFixture";
import { type DoctorCheck, DoctorUsageError } from "./types";

const stubCheck = (overrides: Partial<DoctorCheck>): DoctorCheck => ({
  id: "stub",
  title: "Stub",
  tier: "required",
  docsAnchor: "stub-anchor",
  run: () => ({ status: "pass" }),
  ...overrides,
});

describe("runDoctor", () => {
  let fixture: ProjectFixture | undefined;
  afterEach(() => fixture?.cleanup());

  it("turns a throwing check into a fail and keeps running", async () => {
    fixture = createProjectFixture();
    const report = await runDoctor({
      cwd: fixture.dir,
      includeNetwork: false,
      checks: [
        stubCheck({
          id: "boom",
          run: () => {
            throw new Error("kaput");
          },
        }),
        stubCheck({ id: "after" }),
      ],
    });

    expect(report).toEqual({
      schemaVersion: 1,
      ok: false,
      checks: [
        {
          id: "boom",
          title: "Stub",
          tier: "required",
          docsUrl: "https://docs.vexcms.dev/guides/add-to-existing-app/#stub-anchor",
          status: "fail",
          detail: "The check crashed: kaput",
        },
        {
          id: "after",
          title: "Stub",
          tier: "required",
          docsUrl: "https://docs.vexcms.dev/guides/add-to-existing-app/#stub-anchor",
          status: "pass",
        },
      ],
    });
  });

  it("stays ok with warnings and optional skips", async () => {
    fixture = createProjectFixture();
    const report = await runDoctor({
      cwd: fixture.dir,
      includeNetwork: false,
      checks: [
        stubCheck({ run: () => ({ status: "warn" }) }),
        stubCheck({ tier: "optional", run: () => ({ status: "skip" }) }),
      ],
    });

    expect(report.ok).toBe(true);
  });

  it("skips network checks without running them when the network is off", async () => {
    fixture = createProjectFixture();
    const report = await runDoctor({
      cwd: fixture.dir,
      includeNetwork: false,
      checks: [
        stubCheck({
          isNetwork: true,
          run: () => {
            throw new Error("should not run");
          },
        }),
      ],
    });

    expect(report.checks[0]).toMatchObject({ status: "skip", detail: "Network checks are off." });
  });

  it("throws a usage error for a missing directory", async () => {
    await expect(runDoctor({ cwd: "/nonexistent/vex-doctor", includeNetwork: false })).rejects.toBeInstanceOf(
      DoctorUsageError,
    );
  });

  it("uses unique check ids", () => {
    const ids = DOCTOR_CHECKS.map((check) => check.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("passes every file and wiring check on a fresh create-vexcms scaffold", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vex-doctor-scaffold-"));
    try {
      await scaffoldDefaultTemplate(join(dir, "my-app"));
      const report = await runDoctor({ cwd: join(dir, "my-app"), includeNetwork: false });
      const notPassing = report.checks
        .filter((check) => check.status !== "pass")
        .map((check) => `${check.id}:${check.status}`);

      expect(notPassing).toEqual(["convex-env:skip"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
