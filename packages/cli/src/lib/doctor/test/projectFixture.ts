import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { createJiti } from "jiti";

import { createProjectSnapshot, type ProjectSnapshot } from "../projectSnapshot.js";
import type { DoctorCheck, DoctorCheckOutcome } from "../types.js";

/** A temp project directory test files are written into. */
export interface ProjectFixture {
  dir: string;
  write: (files: Record<string, string>) => void;
  snapshot: () => ProjectSnapshot;
  run: (check: DoctorCheck) => Promise<DoctorCheckOutcome>;
  cleanup: () => void;
}

/**
 * Create an empty temp project; `write` adds files (parent dirs created), `run` executes one
 * check against a fresh snapshot.
 * @param files - Initial files, path → content.
 * @returns The fixture. Call `cleanup` in `afterEach`.
 */
export function createProjectFixture(files: Record<string, string> = {}): ProjectFixture {
  const dir = mkdtempSync(join(tmpdir(), "vex-doctor-"));
  const write = (more: Record<string, string>) => {
    for (const [path, content] of Object.entries(more)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
  };
  write(files);
  return {
    dir,
    write,
    snapshot: () => createProjectSnapshot({ cwd: dir }),
    run: async (check) => check.run({ snapshot: createProjectSnapshot({ cwd: dir }) }),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/**
 * Scaffold the base template's default variant (email/password, no orgs, no install) through
 * the create-vexcms installer, the same way `scripts/scaffold-smoke.mjs` does.
 * @param projectDir - Empty-or-missing target directory.
 */
export async function scaffoldDefaultTemplate(projectDir: string): Promise<void> {
  const repoRoot = resolve(import.meta.dirname, "../../../../../..");
  const jiti = createJiti(join(repoRoot, "scripts", "scaffold-smoke.mjs"));
  const installers: {
    createInstaller: (props: { framework: "nextjs"; projectDir: string; projectName: string }) => {
      initProject: (options: Record<string, unknown>) => Promise<void>;
    };
  } = await jiti.import(join(repoRoot, "packages/create-vexcms/src/installers/index.ts"));
  const log = console.log;
  console.log = () => {};
  try {
    await installers
      .createInstaller({ framework: "nextjs", projectDir, projectName: "my-app" })
      .initProject({
        framework: "nextjs",
        projectName: "my-app",
        projectDir,
        port: 3010,
        bare: true,
        monorepo: false,
        orgs: false,
        emailPasswordAuth: true,
        oauthProviders: [],
        initGit: false,
        installDependencies: false,
        workspaceRoot: null,
        yes: true,
        packageManager: { name: "pnpm", version: null },
      });
  } finally {
    console.log = log;
  }
}
