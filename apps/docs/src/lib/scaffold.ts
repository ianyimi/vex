/**
 * Build-time embed of the `create-vexcms` installer's output. Scaffolds the
 * three variants the guides reference (`default`, `orgs`, `google`) into
 * `mkdtemp(os.tmpdir())` directories and reads every file into memory, so
 * `ScaffoldFile`/`ScaffoldDependencies` always render what a fresh scaffold
 * actually writes — mirrors the docs' existing build-time reach into
 * `packages/*\/src` for the TypeDoc API reference (`astro.config.mjs`).
 *
 * `createInstaller` is loaded from TypeScript `src/` through `jiti`, exactly
 * as `scripts/scaffold-smoke.mjs` does: `packages/create-vexcms/src/index.ts`
 * is a CLI entry point with top-level side effects (`Command#parse()` runs
 * on import), and the package's `tsup` build only emits a bundled
 * `dist/index.js` with no `dist/installers/` subpath — `src/installers`
 * through jiti is the only import path that is both live-source and
 * side-effect-free.
 */
import { createJiti } from 'jiti';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = findRepoRoot(__dirname);
const installerEntry = path.join(repoRoot, 'packages/create-vexcms/src/installers/index.ts');
const templatesDir = path.join(repoRoot, 'packages/create-vexcms/templates/base-nextjs');

/**
 * Walks up from `from` to the nearest ancestor containing `pnpm-workspace.yaml`
 * — the repo root. A fixed relative offset from this file's own location
 * breaks under bundling (Astro's build moves this module to `dist/.prerender/
 * chunks/`, several directories shallower than the `src/lib` source tree).
 *
 * @param from - Directory to start searching from.
 * @returns The repo root.
 * @throws {Error} When no ancestor of `from` contains `pnpm-workspace.yaml`.
 */
function findRepoRoot(from: string): string {
  let dir = from;
  while (true) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`apps/docs/src/lib/scaffold.ts: no pnpm-workspace.yaml found walking up from ${from}`);
    }
    dir = parent;
  }
}

/** The three installer variants the guides embed. */
export type ScaffoldVariant = 'default' | 'orgs' | 'google';

/** A scaffolded project's files, keyed by path relative to the project root. */
export type ScaffoldFiles = Map<string, string>;

/** One file tree per {@link ScaffoldVariant}. */
export type Scaffold = Record<ScaffoldVariant, ScaffoldFiles>;

const VARIANT_OPTIONS: Record<ScaffoldVariant, { orgs: boolean; oauthProviders: string[] }> = {
  default: { orgs: false, oauthProviders: [] },
  orgs: { orgs: true, oauthProviders: [] },
  google: { orgs: false, oauthProviders: ['google'] },
};

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'public']);

type CreateInstaller = (props: {
  framework: 'nextjs';
  projectDir: string;
  projectName: string;
}) => { initProject: (options: Record<string, unknown>) => Promise<void> };

let scaffoldPromise: Promise<Scaffold> | undefined;

/**
 * Scaffolds the installer's `default`, `orgs`, and `google` variants and
 * returns each one's file tree. Memoized for the process: every
 * `ScaffoldFile`/`ScaffoldDependencies` render during one `astro build` or
 * `astro dev` reuses the same scaffold instead of re-running the installer.
 *
 * @returns The three variants' scaffolded file trees, `relativePath -> contents`.
 * @throws {Error} When the installer module or `templates/base-nextjs` is
 *   missing, or when scaffolding any variant fails — the build must not
 *   silently embed partial or stale output.
 */
export function getScaffold(): Promise<Scaffold> {
  if (!scaffoldPromise) {
    scaffoldPromise = buildScaffold().catch((error: unknown) => {
      scaffoldPromise = undefined;
      throw error;
    });
  }
  return scaffoldPromise;
}

async function buildScaffold(): Promise<Scaffold> {
  if (!fs.existsSync(installerEntry)) {
    throw new Error(`apps/docs/src/lib/scaffold.ts: installer missing at ${installerEntry}`);
  }
  if (!fs.existsSync(templatesDir)) {
    throw new Error(`apps/docs/src/lib/scaffold.ts: templates/base-nextjs missing at ${templatesDir}`);
  }

  const jiti = createJiti(import.meta.url, { moduleCache: false, fsCache: false });
  const { createInstaller } = await jiti.import<{ createInstaller: CreateInstaller }>(installerEntry);

  const entries = await Promise.all(
    (Object.entries(VARIANT_OPTIONS) as [ScaffoldVariant, (typeof VARIANT_OPTIONS)[ScaffoldVariant]][]).map(
      async ([variant, options]) => [variant, await scaffoldVariant(createInstaller, options)] as const,
    ),
  );

  return Object.fromEntries(entries) as Scaffold;
}

async function scaffoldVariant(
  createInstaller: CreateInstaller,
  options: { orgs: boolean; oauthProviders: string[] },
): Promise<ScaffoldFiles> {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'vex-docs-scaffold-'));
  const projectDir = path.join(tmpRoot, 'my-app');
  await fsp.mkdir(projectDir, { recursive: true });

  const installer = createInstaller({ framework: 'nextjs', projectDir, projectName: 'my-app' });

  const originalLog = console.log;
  const originalInfo = console.info;
  console.log = () => {};
  console.info = () => {};
  try {
    await installer.initProject({
      projectName: 'my-app',
      projectDir,
      framework: 'nextjs',
      port: 3010,
      bare: true,
      monorepo: false,
      workspaceRoot: null,
      yes: true,
      orgs: options.orgs,
      emailPasswordAuth: true,
      oauthProviders: options.oauthProviders,
      initGit: false,
      installDependencies: false,
      packageManager: { name: 'pnpm', version: null },
    });
  } finally {
    console.log = originalLog;
    console.info = originalInfo;
  }

  const files = await readScaffoldFiles(projectDir, projectDir);
  await fsp.rm(tmpRoot, { recursive: true, force: true });
  return files;
}

/**
 * Reads every non-skipped file in a scaffolded project into a flat map.
 *
 * @param dir - Directory currently being walked.
 * @param base - Project root; paths in the returned map are relative to it.
 * @returns `relativePath -> contents` for every file under `dir`.
 */
async function readScaffoldFiles(dir: string, base: string): Promise<ScaffoldFiles> {
  const files: ScaffoldFiles = new Map();
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await readScaffoldFiles(full, base);
      for (const [relPath, contents] of nested) files.set(relPath, contents);
      continue;
    }
    if (entry.name === '.env.local') continue;
    files.set(path.relative(base, full), await fsp.readFile(full, 'utf-8'));
  }
  return files;
}
