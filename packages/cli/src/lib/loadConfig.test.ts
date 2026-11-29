import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadConfig, patchConvexTsconfig } from "./loadConfig";

describe("loadConfig", () => {
  let projectDir: string;
  let originalEnvValue: string | undefined;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), "vex-cli-loadconfig-"));
    originalEnvValue = process.env.VEX_TEST_DOTENV;
    delete process.env.VEX_TEST_DOTENV;
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
    if (originalEnvValue === undefined) {
      delete process.env.VEX_TEST_DOTENV;
    } else {
      process.env.VEX_TEST_DOTENV = originalEnvValue;
    }
  });

  it("loads .env.local from the project root even when the config lives in src/", async () => {
    writeFileSync(join(projectDir, ".env.local"), "VEX_TEST_DOTENV=from-root\n");
    mkdirSync(join(projectDir, "src"));
    const configPath = join(projectDir, "src", "vex.config.server.ts");
    writeFileSync(configPath, "export default { collections: [] };\n");

    await loadConfig({ configPath, projectDir });

    expect(process.env.VEX_TEST_DOTENV).toBe("from-root");
  });

  it("does not overwrite an already-set env var with .env.local's value", async () => {
    process.env.VEX_TEST_DOTENV = "pre-existing";
    writeFileSync(join(projectDir, ".env.local"), "VEX_TEST_DOTENV=from-root\n");
    mkdirSync(join(projectDir, "src"));
    const configPath = join(projectDir, "src", "vex.config.server.ts");
    writeFileSync(configPath, "export default { collections: [] };\n");

    await loadConfig({ configPath, projectDir });

    expect(process.env.VEX_TEST_DOTENV).toBe("pre-existing");
  });

});

describe("patchConvexTsconfig", () => {
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), "vex-cli-patchtsconfig-"));
    mkdirSync(join(projectDir, "convex"));
    writeFileSync(join(projectDir, "convex", "tsconfig.json"), JSON.stringify({ compilerOptions: {}, include: ["./**/*"] }));
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
  });

  function readConvexTsconfig(): { compilerOptions: { paths: Record<string, string[]> }; include: string[] } {
    return JSON.parse(readFileSync(join(projectDir, "convex", "tsconfig.json"), "utf-8"));
  }

  function writeRootTsconfig(paths: Record<string, string[]>) {
    writeFileSync(join(projectDir, "tsconfig.json"), JSON.stringify({ compilerOptions: { paths } }));
  }

  it("re-bases the root tsconfig's src alias onto convex/", () => {
    writeRootTsconfig({ "~/*": ["./src/*"] });

    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/src/vex.types.ts" });

    const tsconfig = readConvexTsconfig();
    expect(tsconfig.compilerOptions.paths["~/*"]).toEqual(["../src/*"]);
    expect(tsconfig.compilerOptions.paths["@convex/*"]).toEqual(["./*"]);
    expect(tsconfig.include).toEqual(["./**/*", "../src/vex.types.ts"]);
  });

  it("re-bases a root-level alias for apps without src/", () => {
    writeRootTsconfig({ "~/*": ["./*"] });

    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/vex.types.ts" });

    const tsconfig = readConvexTsconfig();
    expect(tsconfig.compilerOptions.paths["~/*"]).toEqual(["../*"]);
    expect(tsconfig.include).toEqual(["./**/*", "../vex.types.ts"]);
  });

  it("falls back to ../src/* when the root has no alias but src/ exists", () => {
    mkdirSync(join(projectDir, "src"));

    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/src/vex.types.ts" });

    expect(readConvexTsconfig().compilerOptions.paths["~/*"]).toEqual(["../src/*"]);
  });

  it("falls back to ../* when the root has no alias and no src/", () => {
    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/vex.types.ts" });

    expect(readConvexTsconfig().compilerOptions.paths["~/*"]).toEqual(["../*"]);
  });

  it("never replaces an existing ~/* entry", () => {
    writeRootTsconfig({ "~/*": ["./*"] });
    writeFileSync(
      join(projectDir, "convex", "tsconfig.json"),
      JSON.stringify({ compilerOptions: { paths: { "~/*": ["../app/*"] } }, include: [] }),
    );

    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/vex.types.ts" });

    expect(readConvexTsconfig().compilerOptions.paths["~/*"]).toEqual(["../app/*"]);
  });

  it("leaves an already-patched file untouched", () => {
    writeRootTsconfig({ "~/*": ["./src/*"] });
    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/src/vex.types.ts" });
    const tsconfigPath = join(projectDir, "convex", "tsconfig.json");
    const before = readFileSync(tsconfigPath, "utf-8");
    const mtimeBefore = statSync(tsconfigPath).mtimeMs;

    patchConvexTsconfig({ cwd: projectDir, typesOutputPath: "/src/vex.types.ts" });

    expect(readFileSync(tsconfigPath, "utf-8")).toBe(before);
    expect(statSync(tsconfigPath).mtimeMs).toBe(mtimeBefore);
  });
});
