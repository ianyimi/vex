import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

import type { DoctorCheck } from "../types.js";

const INSTALL_COMMANDS: Array<{ lockfile: string; format: (packages: readonly string[]) => string }> = [
  { lockfile: "pnpm-lock.yaml", format: (packages) => `pnpm add ${packages.join(" ")}` },
  { lockfile: "yarn.lock", format: (packages) => `yarn add ${packages.join(" ")}` },
  { lockfile: "bun.lock", format: (packages) => `bun add ${packages.join(" ")}` },
  { lockfile: "bun.lockb", format: (packages) => `bun add ${packages.join(" ")}` },
  { lockfile: "deno.lock", format: (packages) => `deno add ${packages.map((pkg) => `npm:${pkg}`).join(" ")}` },
  { lockfile: "package-lock.json", format: (packages) => `npm install ${packages.join(" ")}` },
];

/**
 * The install command for the project's package manager, picked from the nearest lockfile at or
 * above `cwd`; `npm install` when there is none.
 * @param props.cwd - Project directory.
 * @param props.packages - Package names to install.
 * @returns A ready-to-run command, e.g. `pnpm add nuqs zod`.
 */
export function formatInstallCommand(props: { cwd: string; packages: readonly string[] }): string {
  let dir = props.cwd;
  for (;;) {
    const match = INSTALL_COMMANDS.find(({ lockfile }) => existsSync(join(dir, lockfile)));
    if (match) return match.format(props.packages);
    const parent = dirname(dir);
    if (parent === dir) return `npm install ${props.packages.join(" ")}`;
    dir = parent;
  }
}

/**
 * Packages the required adoption files import directly: every bare import in the files of the
 * required `ADOPTION_STEPS`, the merged `convex/http.ts` and `convex/schema.ts`, and the
 * stylesheet imports in `globals.css`, plus `@vexcms/cli` for the `vex` scripts. The guide's
 * install step installs more (the auth UI's peers, the optional pieces' imports); a working app
 * may get those another way, so doctor doesn't require them. `dependencies.test.ts` derives this
 * list from a fresh scaffold and fails when they drift.
 */
export const REQUIRED_DEPENDENCIES = [
  "@better-auth/api-key",
  "@convex-dev/better-auth",
  "@convex-dev/react-query",
  "@daveyplate/better-auth-ui",
  "@t3-oss/env-nextjs",
  "@tanstack/react-query",
  "@vexcms/better-auth",
  "@vexcms/cli",
  "@vexcms/core",
  "@vexcms/file-storage-convex",
  "@vexcms/next",
  "@vexcms/react",
  "@vexcms/richtext-plate",
  "better-auth",
  "convex",
  "next",
  "nuqs",
  "react",
  "shadcn",
  "tailwindcss",
  "tw-animate-css",
  "zod",
] as const;

/** Package installation: every package the required files import, declared in this app's `package.json`. */
export const DEPENDENCY_CHECKS: DoctorCheck[] = [
  {
    id: "dependencies",
    title: "Dependencies",
    tier: "required",
    docsAnchor: "install-dependencies",
    run: ({ snapshot }) => {
      const missing = REQUIRED_DEPENDENCIES.filter((pkg) => !snapshot.isDeclared(pkg));
      if (missing.length === 0) return { status: "pass" };
      return {
        status: "fail",
        detail: `Not in package.json: ${missing.join(", ")}`,
        fix: `Run \`${formatInstallCommand({ cwd: snapshot.cwd, packages: missing })}\`, or use the guide's install step for the pinned versions.`,
      };
    },
  },
];
