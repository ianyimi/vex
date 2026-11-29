import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ADOPTION_STEPS } from "../adoptionSteps";
import { createProjectFixture, type ProjectFixture, scaffoldDefaultTemplate } from "../test/projectFixture";
import { DEPENDENCY_CHECKS, formatInstallCommand, REQUIRED_DEPENDENCIES } from "./dependencies";

const BARE_IMPORT = /(?:from|import)\s*\(?\s*["']((?:@[^"'/]+\/)?[^"'./~@][^"']*|@[^"'/]+\/[^"']+)["']/g;

describe("REQUIRED_DEPENDENCIES", () => {
  it("is exactly what the required files of a fresh scaffold import, plus @vexcms/cli", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vex-doctor-deps-"));
    try {
      await scaffoldDefaultTemplate(join(dir, "app"));
      const files = [
        ...ADOPTION_STEPS.filter((step) => step.tier === "required").flatMap((step) => step.files),
        "convex/http.ts",
        "convex/schema.ts",
        "src/app/globals.css",
      ];
      const imported = new Set(["@vexcms/cli"]);
      for (const file of files) {
        for (const match of readFileSync(join(dir, "app", file), "utf-8").matchAll(BARE_IMPORT)) {
          const specifier = match[1]!;
          if (specifier.startsWith("@convex/") || specifier.startsWith("node:")) continue;
          imported.add(specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/"));
        }
      }

      expect([...REQUIRED_DEPENDENCIES]).toEqual([...imported].sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

describe("dependencies check", () => {
  let fixture: ProjectFixture;
  afterEach(() => fixture.cleanup());

  it("passes when every package is declared in either dependency field", async () => {
    const all = Object.fromEntries(REQUIRED_DEPENDENCIES.map((name) => [name, "1.0.0"]));
    const { tailwindcss, ...rest } = all;
    fixture = createProjectFixture({
      "package.json": JSON.stringify({ dependencies: rest, devDependencies: { tailwindcss } }),
    });

    expect((await fixture.run(DEPENDENCY_CHECKS[0]!)).status).toBe("pass");
  });

  it("lists the missing packages with the install command for the project's package manager", async () => {
    const all = Object.fromEntries(REQUIRED_DEPENDENCIES.map((name) => [name, "1.0.0"]));
    delete all["@vexcms/next"];
    delete all.nuqs;
    fixture = createProjectFixture({ "package.json": JSON.stringify({ dependencies: all }), "pnpm-lock.yaml": "" });

    expect(await fixture.run(DEPENDENCY_CHECKS[0]!)).toEqual({
      status: "fail",
      detail: "Not in package.json: @vexcms/next, nuqs",
      fix: "Run `pnpm add @vexcms/next nuqs`, or use the guide's install step for the pinned versions.",
    });
  });

  it("prefixes each package with npm: for deno", () => {
    fixture = createProjectFixture({ "deno.lock": "" });
    expect(formatInstallCommand({ cwd: fixture.dir, packages: ["zod", "nuqs"] })).toBe("deno add npm:zod npm:nuqs");
  });
});
