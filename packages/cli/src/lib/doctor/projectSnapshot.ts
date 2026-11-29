import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { buildAliasFromTsconfig, parseDotEnv } from "../loadConfig.js";
import { DoctorUsageError } from "./types.js";

/** The parts of `package.json` doctor reads. */
export interface PackageManifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/**
 * A read-only view of the project `vex doctor` inspects. Every path argument is relative to
 * `cwd` and uses `/`; a leading `src/` is resolved against `sourceRoot` by {@link toProjectPath}.
 */
export interface ProjectSnapshot {
  cwd: string;
  /** Where `~/*` points, relative to `cwd`: `src`, or `.` for apps without a `src/` folder. */
  sourceRoot: string;
  packageJson: PackageManifest;
  /** tsconfig `paths` wildcard targets as absolute directories (`{ "~": "/abs/src" }`). */
  aliases: Record<string, string>;
  /** Environment as Next.js sees it locally: `process.env` over `.env.local` over `.env`. */
  env: Record<string, string | undefined>;
  exists: (path: string) => boolean;
  readText: (path: string) => string | undefined;
  /** Every file under `dir` (recursive, skipping `node_modules`, `.next`, `.git`, `_generated`), relative to `cwd`. */
  listFiles: (dir: string) => string[];
  /** Version from the installed package's `package.json`, found by walking up `node_modules`. */
  installedVersion: (pkg: string) => string | undefined;
  /** Whether `package.json` lists `pkg` in `dependencies` or `devDependencies`. */
  isDeclared: (pkg: string) => boolean;
}

const SKIPPED_DIRS: Record<string, true> = {
  node_modules: true,
  ".next": true,
  ".git": true,
  _generated: true,
  ".turbo": true,
  dist: true,
};

/**
 * Rewrite a scaffold path (`src/auth/client.tsx`) to where it lives in this project, using the
 * snapshot's `sourceRoot` for the leading `src/` segment.
 * @param props.snapshot - The project being inspected.
 * @param props.path - A scaffold path, `/`-separated.
 * @returns The project-relative path.
 */
export function toProjectPath(props: { snapshot: ProjectSnapshot; path: string }): string {
  if (!props.path.startsWith("src/")) return props.path;
  const rest = props.path.slice("src/".length);
  return props.snapshot.sourceRoot === "." ? rest : `${props.snapshot.sourceRoot}/${rest}`;
}

/**
 * Read everything doctor needs from a project directory, without writing anything or
 * touching `process.env`.
 * @param props.cwd - Absolute project directory (where `package.json` and `convex/` live).
 * @returns The snapshot every check reads from.
 * @throws {DoctorUsageError} When `cwd` does not exist or is not a directory.
 */
export function createProjectSnapshot(props: { cwd: string }): ProjectSnapshot {
  const cwd = resolve(props.cwd);
  if (!existsSync(cwd) || !statSync(cwd).isDirectory()) {
    throw new DoctorUsageError(`Project directory not found: ${cwd}`);
  }

  const abs = (path: string) => resolve(cwd, path);
  const readText = (path: string) => {
    const file = abs(path);
    return existsSync(file) && statSync(file).isFile() ? readFileSync(file, "utf-8") : undefined;
  };
  const packageJson = parseJson<PackageManifest>(readText("package.json")) ?? {};
  const aliases = buildAliasFromTsconfig(cwd);

  return {
    cwd,
    sourceRoot: resolveSourceRoot({ cwd, aliases }),
    packageJson,
    aliases,
    env: {
      ...parseDotEnv(readText(".env") ?? ""),
      ...parseDotEnv(readText(".env.local") ?? ""),
      ...process.env,
    },
    exists: (path) => existsSync(abs(path)),
    readText,
    listFiles: (dir) => listFilesUnder({ cwd, dir: abs(dir) }),
    installedVersion: (pkg) => findInstalledVersion({ cwd, pkg }),
    isDeclared: (pkg) => Boolean(packageJson.dependencies?.[pkg] ?? packageJson.devDependencies?.[pkg]),
  };
}

function resolveSourceRoot(props: { cwd: string; aliases: Record<string, string> }): string {
  const aliasTarget = props.aliases["~"];
  if (aliasTarget) {
    const rel = relative(props.cwd, aliasTarget).split(sep).join("/");
    return rel === "" ? "." : rel;
  }
  return existsSync(join(props.cwd, "src", "app")) ? "src" : ".";
}

function listFilesUnder(props: { cwd: string; dir: string }): string[] {
  if (!existsSync(props.dir) || !statSync(props.dir).isDirectory()) return [];
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS[entry.name]) walk(join(dir, entry.name));
      } else if (entry.isFile()) {
        files.push(relative(props.cwd, join(dir, entry.name)).split(sep).join("/"));
      }
    }
  };
  walk(props.dir);
  return files.sort();
}

function findInstalledVersion(props: { cwd: string; pkg: string }): string | undefined {
  let dir = props.cwd;
  for (;;) {
    const manifestPath = join(dir, "node_modules", props.pkg, "package.json");
    const manifest = parseJson<{ version?: string }>(existsSync(manifestPath) ? readFileSync(manifestPath, "utf-8") : undefined);
    if (manifest?.version) return manifest.version;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function parseJson<T>(text: string | undefined): T | undefined {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}
