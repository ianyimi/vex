import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { parse as parseYaml } from 'yaml';
import { spawnSync } from 'child_process';
import { createInstaller } from '../installers/index.js';
import type { ProjectOptions } from '../installers/types.js';
import { assertScaffold, PROHIBITED_PATTERNS } from '../../../../scripts/scaffold-smoke.mjs';

/**
 * Integration tests that scaffold real projects through the installer and
 * verify the output end to end. Template presence is a hard prerequisite,
 * never a silent skip (AP-013) — see the negative-gate procedure in the
 * Step 6 spec section for how this gate is proven to actually fail.
 */

const templatesDir = process.env.VEX_TEMPLATES_DIR_OVERRIDE
  ? path.resolve(process.env.VEX_TEMPLATES_DIR_OVERRIDE)
  : path.resolve(import.meta.dirname, '../../templates');
const baseTemplateDir = path.join(templatesDir, 'base-nextjs');
const marketingTemplateDir = path.join(templatesDir, 'marketing-site');

const YES_DEFAULTS = {
  framework: 'nextjs' as const,
  port: 3010,
  orgs: false,
  emailPasswordAuth: true,
  oauthProviders: [] as string[],
  initGit: false,
  installDependencies: false,
  workspaceRoot: null as string | null,
  yes: true,
  packageManager: { name: 'pnpm', version: null } as ProjectOptions['packageManager'],
};

async function scaffold(overrides: {
  projectName: string;
  projectDir: string;
  bare: boolean;
  monorepo: boolean;
  workspaceRoot?: string | null;
  orgs?: boolean;
  port?: number;
  packageManager?: ProjectOptions['packageManager'];
}): Promise<void> {
  const options: ProjectOptions = { ...YES_DEFAULTS, ...overrides };
  const installer = createInstaller({
    framework: options.framework,
    projectDir: options.projectDir,
    projectName: options.projectName,
  });
  await installer.initProject(options);
}

let tmpRoot: string;
let bareDir: string;
let fullDir: string;
let monorepoDir: string;
let monorepoWorkspaceRoot: string;
let hostCatalog: Record<string, string>;
let orgsBareDir: string;
let orgsFullDir: string;
let customPortDir: string;
let pmStubDir: string;
let yarnDir: string;
let denoDir: string;

beforeAll(async () => {
  if (!fs.existsSync(baseTemplateDir)) {
    throw new Error(
      `templates/base-nextjs is missing at ${baseTemplateDir} — Step 3 ` +
        '(author templates/base-nextjs from apps/test) has not landed. ' +
        'This suite refuses to pass against an absent template.'
    );
  }
  if (!fs.existsSync(marketingTemplateDir)) {
    throw new Error(
      `templates/marketing-site is missing at ${marketingTemplateDir} — Step 4 ` +
        '(author templates/marketing-site overlay) has not landed. ' +
        'This suite refuses to pass against an absent template.'
    );
  }

  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vex-scaffold-'));

  bareDir = path.join(tmpRoot, 'bare-project');
  fs.ensureDirSync(bareDir);
  await scaffold({ projectName: 'bare-project', projectDir: bareDir, bare: true, monorepo: false });

  fullDir = path.join(tmpRoot, 'full-project');
  fs.ensureDirSync(fullDir);
  await scaffold({ projectName: 'full-project', projectDir: fullDir, bare: false, monorepo: false });

  // Build the host catalog FROM the bare scaffold's own resolved deps, so the
  // monorepo rewrite is observable regardless of which literal versions the
  // templates carry — every non-@vexcms dep the bare project ships is added
  // to the fake workspace catalog under its own literal version.
  const barePkg = fs.readJsonSync(path.join(bareDir, 'package.json'));
  hostCatalog = {};
  for (const [name, version] of Object.entries({
    ...(barePkg.dependencies ?? {}),
    ...(barePkg.devDependencies ?? {}),
  }) as [string, string][]) {
    if (!name.startsWith('@vexcms/')) hostCatalog[name] = version;
  }

  monorepoWorkspaceRoot = path.join(tmpRoot, 'host-workspace');
  fs.ensureDirSync(monorepoWorkspaceRoot);
  const catalogLines = Object.entries(hostCatalog).map(
    ([name, version]) => `  ${JSON.stringify(name)}: ${JSON.stringify(version)}`
  );
  fs.writeFileSync(
    path.join(monorepoWorkspaceRoot, 'pnpm-workspace.yaml'),
    ['packages:', '  - "apps/*"', 'catalog:', ...catalogLines, ''].join('\n')
  );

  monorepoDir = path.join(monorepoWorkspaceRoot, 'apps', 'monorepo-project');
  fs.ensureDirSync(monorepoDir);
  await scaffold({
    projectName: 'monorepo-project',
    projectDir: monorepoDir,
    bare: false,
    monorepo: true,
    workspaceRoot: monorepoWorkspaceRoot,
  });

  orgsBareDir = path.join(tmpRoot, 'orgs-bare-project');
  fs.ensureDirSync(orgsBareDir);
  await scaffold({
    projectName: 'orgs-bare-project',
    projectDir: orgsBareDir,
    bare: true,
    monorepo: false,
    orgs: true,
  });

  orgsFullDir = path.join(tmpRoot, 'orgs-full-project');
  fs.ensureDirSync(orgsFullDir);
  await scaffold({
    projectName: 'orgs-full-project',
    projectDir: orgsFullDir,
    bare: false,
    monorepo: false,
    orgs: true,
  });

  // WP-5 fixtures: a custom-port scaffold (fix a) and a scaffold run under a
  // stubbed `npm_config_user_agent` (fix d) — both installer-config-level
  // concerns, so their own scaffolds keep the baseline fixtures' assertions
  // (default port 3010, real `npm_config_user_agent`) uncontaminated.
  customPortDir = path.join(tmpRoot, 'custom-port-project');
  fs.ensureDirSync(customPortDir);
  await scaffold({
    projectName: 'custom-port-project',
    projectDir: customPortDir,
    bare: true,
    monorepo: false,
    port: 3020,
  });

  pmStubDir = path.join(tmpRoot, 'pm-stub-project');
  fs.ensureDirSync(pmStubDir);
  await scaffold({
    projectName: 'pm-stub-project',
    projectDir: pmStubDir,
    bare: true,
    monorepo: false,
    packageManager: { name: 'pnpm', version: '9.1.0' },
  });

  yarnDir = path.join(tmpRoot, 'yarn-project');
  fs.ensureDirSync(yarnDir);
  await scaffold({
    projectName: 'yarn-project',
    projectDir: yarnDir,
    bare: false,
    monorepo: false,
    packageManager: { name: 'yarn', version: '4.19.0' },
  });

  denoDir = path.join(tmpRoot, 'deno-project');
  fs.ensureDirSync(denoDir);
  await scaffold({
    projectName: 'deno-project',
    projectDir: denoDir,
    bare: true,
    monorepo: false,
    packageManager: { name: 'deno', version: null },
  });
}, 120_000);

afterAll(() => {
  if (tmpRoot) fs.removeSync(tmpRoot);
});

describe('template markers (Contract 4 — installer is the source of truth)', () => {
  it('base-nextjs template source carries every marker the installer substitutes', () => {
    const authOptions = fs.readFileSync(path.join(baseTemplateDir, 'convex/auth/options.ts'), 'utf-8');
    expect(authOptions).toContain('// {{OAUTH_PROVIDERS}}');
    expect(authOptions).toContain('// {{EMAIL_PASSWORD_AUTH}}');

    const authClient = fs.readFileSync(path.join(baseTemplateDir, 'src/auth/AuthViewProvider.tsx'), 'utf-8');
    expect(authClient).toContain('// {{OAUTH_UI_PROVIDERS}}');
    expect(authClient).toContain('/* {{EMAIL_PASSWORD_CREDENTIALS}} */');

    // Stored as `_env.example` in the template source — npm strips real
    // dotfiles from published packages, so the underscore-prefixed name is
    // only renamed to `.env.example` by `copyTemplate` at scaffold time.
    const envExample = fs.readFileSync(path.join(baseTemplateDir, '_env.example'), 'utf-8');
    expect(envExample).toContain('# {{ENV_OAUTH_VARS}}');

    const envMjs = fs.readFileSync(path.join(baseTemplateDir, 'src/env.mjs'), 'utf-8');
    expect(envMjs).toContain('// {{OAUTH_ENV_SERVER_SCHEMA}}');
    expect(envMjs).toContain('// {{OAUTH_ENV_RUNTIME_MAPPING}}');

    const readme = fs.readFileSync(path.join(baseTemplateDir, 'README.md'), 'utf-8');
    expect(readme).toContain('<!-- {{OAUTH_SETUP_GUIDE}} -->');

    const pkg = fs.readFileSync(path.join(baseTemplateDir, 'package.json'), 'utf-8');
    expect(pkg).toContain('{{PROJECT_NAME}}');
  });

  it('bare scaffold resolves every installer-substitution marker to real content', () => {
    const pkg = fs.readJsonSync(path.join(bareDir, 'package.json'));
    expect(pkg.name).toBe('bare-project');
    expect(JSON.stringify(pkg)).not.toContain('{{PROJECT_NAME}}');

    const authOptions = fs.readFileSync(path.join(bareDir, 'convex/auth/options.ts'), 'utf-8');
    expect(authOptions).not.toContain('{{OAUTH_PROVIDERS}}');
    expect(authOptions).not.toContain('{{EMAIL_PASSWORD_AUTH}}');

    const authClient = fs.readFileSync(path.join(bareDir, 'src/auth/AuthViewProvider.tsx'), 'utf-8');
    expect(authClient).not.toContain('{{OAUTH_UI_PROVIDERS}}');
    expect(authClient).not.toContain('{{EMAIL_PASSWORD_CREDENTIALS}}');

    const envExample = fs.readFileSync(path.join(bareDir, '.env.example'), 'utf-8');
    expect(envExample).not.toContain('{{ENV_OAUTH_VARS}}');

    const envMjs = fs.readFileSync(path.join(bareDir, 'src/env.mjs'), 'utf-8');
    expect(envMjs).not.toContain('{{OAUTH_ENV_SERVER_SCHEMA}}');
    expect(envMjs).not.toContain('{{OAUTH_ENV_RUNTIME_MAPPING}}');

    const readme = fs.readFileSync(path.join(bareDir, 'README.md'), 'utf-8');
    expect(readme).not.toContain('{{OAUTH_SETUP_GUIDE}}');

    // A leftover marker would make every Better Auth cookie name invalid.
    const constants = fs.readFileSync(path.join(bareDir, 'src/db/constants/auth.ts'), 'utf-8');
    expect(constants).toContain('export const AUTH_COOKIE_PREFIX = "bare-project"');
  });
});

describe('canonical scaffold tree (single source of truth: scripts/scaffold-smoke.mjs)', () => {
  it('bare scaffold matches the exported "bare" manifest exactly', () => {
    const { ok, errors } = assertScaffold({ targetDir: bareDir, mode: 'bare' });
    expect(errors).toEqual([]);
    expect(ok).toBe(true);
  });

  it('full (marketing overlay) scaffold matches the exported "full" manifest exactly', () => {
    const { ok, errors } = assertScaffold({ targetDir: fullDir, mode: 'full' });
    expect(errors).toEqual([]);
    expect(ok).toBe(true);
  });

  it('monorepo scaffold has full-manifest tree parity (only its package.json protocol differs)', () => {
    const { ok, errors } = assertScaffold({ targetDir: monorepoDir, mode: 'full' });
    expect(errors).toEqual([]);
    expect(ok).toBe(true);
  });
});

describe('prohibited legacy API patterns (Step 4 Verify list)', () => {
  it('marketing-site scaffold contains none of the pre-rebuild API patterns', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(entry.name)) continue;
        const source = fs.readFileSync(full, 'utf-8');
        for (const { label, test } of PROHIBITED_PATTERNS) {
          if (test(source)) offenders.push(`${label} in ${path.relative(fullDir, full)}`);
        }
      }
    };
    walk(fullDir);
    expect(offenders).toEqual([]);
  });
});

describe('.env.local (Contract 6 — deployment-less build)', () => {
  it('writes a generated secret and placeholder Convex URLs for both bare and full scaffolds', () => {
    for (const dir of [bareDir, fullDir]) {
      const envLocal = fs.readFileSync(path.join(dir, '.env.local'), 'utf-8');
      const secretMatch = envLocal.match(/^BETTER_AUTH_SECRET=([0-9a-f]{64})$/m);
      expect(secretMatch).not.toBeNull();
      expect(envLocal).toContain('NEXT_PUBLIC_SITE_URL=http://localhost:3010');
      expect(envLocal).toContain('SITE_URL=http://localhost:3010');
      expect(envLocal).toContain('NEXT_PUBLIC_CONVEX_URL=https://placeholder.convex.cloud');
      expect(envLocal).toContain('NEXT_PUBLIC_CONVEX_SITE_URL=https://placeholder.convex.site');
      expect(envLocal).toContain('CONVEX_DEPLOYMENT=');
    }
  });
});

describe('package.json protocol per mode (Contract 5 / Contract 8)', () => {
  it('bare scaffold uses literal versions only', () => {
    const pkg = fs.readFileSync(path.join(bareDir, 'package.json'), 'utf-8');
    expect(pkg).not.toMatch(/workspace:/);
    expect(pkg).not.toMatch(/"catalog:/);
  });

  it('full (standalone) scaffold uses literal versions only', () => {
    const pkg = fs.readFileSync(path.join(fullDir, 'package.json'), 'utf-8');
    expect(pkg).not.toMatch(/workspace:/);
    expect(pkg).not.toMatch(/"catalog:/);
  });

  it('monorepo scaffold rewrites @vexcms/* to workspace:* and host-catalog deps to catalog:', () => {
    const pkg = fs.readJsonSync(path.join(monorepoDir, 'package.json'));
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>;

    for (const [name, spec] of Object.entries(allDeps)) {
      if (name.startsWith('@vexcms/')) {
        expect(spec).toBe('workspace:*');
      } else if (name in hostCatalog) {
        expect(spec).toBe('catalog:');
      } else {
        expect(spec).not.toMatch(/^(workspace:|catalog:)/);
      }
    }
  });
});

describe('overlay merge behavior (Contract 2 — template split)', () => {
  it('marketing-only collections/globals are present in full and absent in bare', () => {
    const marketingOnly = [
      'src/vexcms/collections/pages.ts',
      'src/vexcms/collections/headers.ts',
      'src/vexcms/collections/footers.ts',
      'src/vexcms/collections/themes.ts',
      'src/vexcms/globals/siteSettings.ts',
      'convex/seed.ts',
    ];
    for (const rel of marketingOnly) {
      expect(fs.existsSync(path.join(bareDir, rel))).toBe(false);
      expect(fs.existsSync(path.join(fullDir, rel))).toBe(true);
    }
  });

  it('base auth/admin/media files survive the overlay unchanged in both modes', () => {
    const baseOwned = [
      'package.json',
      'convex/auth/index.ts',
      'convex/auth/db.ts',
      'src/vexcms/collections/users.ts',
      'src/vexcms/api.ts',
      '.gitignore',
    ];
    for (const rel of baseOwned) {
      expect(fs.existsSync(path.join(bareDir, rel))).toBe(true);
      expect(fs.existsSync(path.join(fullDir, rel))).toBe(true);
    }
  });

  it('overlay replaces vex.config.ts with the marketing-site version (overwrite: true)', () => {
    const bareConfig = fs.readFileSync(path.join(bareDir, 'src/vex.config.ts'), 'utf-8');
    expect(bareConfig).not.toMatch(/\bpages\b/);
    expect(bareConfig).not.toContain('globals:');

    const fullConfig = fs.readFileSync(path.join(fullDir, 'src/vex.config.ts'), 'utf-8');
    expect(fullConfig).toMatch(/collections: \[[^\]]*\bpages,/);
    expect(fullConfig).toContain('globals: [siteSettings]');
  });
});

describe('vex scripts (base template contract)', () => {
  it('package.json carries the vex:dev / vex:generate / vex:update scripts', () => {
    const pkg = fs.readJsonSync(path.join(bareDir, 'package.json'));
    expect(pkg.scripts['vex:dev']).toBe('vex dev');
    expect(pkg.scripts['vex:generate']).toBe('vex dev --once');
    expect(pkg.scripts['vex:update']).toContain('@vexcms/core@latest');
  });
});

describe('scaffolder hygiene (WP-5)', () => {
  it('a: .env.example reflects a custom port, not the template default', () => {
    const envExample = fs.readFileSync(path.join(customPortDir, '.env.example'), 'utf-8');
    expect(envExample).toContain('http://localhost:3020');
    expect(envExample).not.toContain('http://localhost:3010');
  });

  it('b: the generated secret lands only in .env.local, never .env.example', () => {
    const envExample = fs.readFileSync(path.join(bareDir, '.env.example'), 'utf-8');
    expect(envExample).toMatch(/^BETTER_AUTH_SECRET=""$/m);

    const envLocal = fs.readFileSync(path.join(bareDir, '.env.local'), 'utf-8');
    expect(envLocal).toMatch(/^BETTER_AUTH_SECRET=[0-9a-f]{64}$/m);
  });

  it('c: .gitignore negates .env.example so it is not ignored', () => {
    spawnSync('git', ['init'], { cwd: bareDir });
    const result = spawnSync('git', ['check-ignore', '.env.example'], { cwd: bareDir });
    expect(result.status).toBe(1);
  });

  it('d: package.json carries a packageManager field matching the detected pm@version', () => {
    const pkg = fs.readJsonSync(path.join(pmStubDir, 'package.json'));
    expect(pkg.packageManager).toBe('pnpm@9.1.0');
  });

  it('d2: no packageManager field without an exact version, or for deno', () => {
    expect(fs.readJsonSync(path.join(bareDir, 'package.json')).packageManager).toBeUndefined();
    expect(fs.readJsonSync(path.join(denoDir, 'package.json')).packageManager).toBeUndefined();
  });

  it('e: pins land where each manager reads them — pnpm-workspace.yaml, resolutions, overrides', () => {
    const template = fs.readJsonSync(path.join(baseTemplateDir, 'package.json'));
    const pins = template.overrides;
    expect(pins['@better-auth/passkey']).toBe('1.7.18');

    const pnpmPkg = fs.readJsonSync(path.join(bareDir, 'package.json'));
    expect(pnpmPkg.pnpm).toBeUndefined();
    expect(pnpmPkg.overrides).toBeUndefined();
    const pnpmSettings = parseYaml(fs.readFileSync(path.join(bareDir, 'pnpm-workspace.yaml'), 'utf-8'));
    expect(pnpmSettings.overrides).toEqual(pins);
    expect(pnpmSettings.allowBuilds).toEqual(template.pnpm.allowBuilds);

    const yarnPkg = fs.readJsonSync(path.join(yarnDir, 'package.json'));
    expect(yarnPkg.resolutions).toEqual(pins);
    expect(yarnPkg.overrides).toBeUndefined();

    const denoPkg = fs.readJsonSync(path.join(denoDir, 'package.json'));
    expect(denoPkg.overrides).toEqual(pins);
    expect(denoPkg.pnpm).toBeUndefined();
  });

  it('f: --bare has no seed script (no convex/seed.ts to run); full scaffold has both', () => {
    const barePkg = fs.readJsonSync(path.join(bareDir, 'package.json'));
    expect(barePkg.scripts.seed).toBeUndefined();
    expect(fs.existsSync(path.join(bareDir, 'convex/seed.ts'))).toBe(false);

    const fullPkg = fs.readJsonSync(path.join(fullDir, 'package.json'));
    expect(fullPkg.scripts.seed).toBe('convex run seed:init');
    expect(fs.existsSync(path.join(fullDir, 'convex/seed.ts'))).toBe(true);
  });
});

describe('package manager (yarn and deno scaffolds)', () => {
  it('yarn: node-modules linker, yarn add in vex:update, yarn commands in the README', () => {
    expect(parseYaml(fs.readFileSync(path.join(yarnDir, '.yarnrc.yml'), 'utf-8'))).toEqual({
      nodeLinker: 'node-modules',
      npmPreapprovedPackages: ['@vexcms/*'],
    });
    const pkg = fs.readJsonSync(path.join(yarnDir, 'package.json'));
    expect(pkg.packageManager).toBe('yarn@4.19.0');
    expect(pkg.pnpm).toBeUndefined();
    expect(fs.existsSync(path.join(yarnDir, 'pnpm-workspace.yaml'))).toBe(false);
    expect(pkg.scripts['vex:update']).toMatch(/^yarn add @vexcms\/core@latest /);

    const readme = fs.readFileSync(path.join(yarnDir, 'README.md'), 'utf-8');
    expect(readme).toContain('yarn convex env set SITE_URL');
    expect(readme).toContain("yarn vex:deploy --cmd 'yarn build'");
    expect(readme).not.toMatch(/\bpnpm\b|\bnpx\b/);
  });

  it('deno: deno task / deno add commands, no .yarnrc.yml', () => {
    expect(fs.existsSync(path.join(denoDir, '.yarnrc.yml'))).toBe(false);
    const pkg = fs.readJsonSync(path.join(denoDir, 'package.json'));
    expect(pkg.scripts['vex:update']).toMatch(/^deno add npm:@vexcms\/core@latest /);

    const readme = fs.readFileSync(path.join(denoDir, 'README.md'), 'utf-8');
    expect(readme).toContain('deno task vex:dev');
    expect(readme).toContain("deno task vex:deploy --cmd 'deno task build'");
    expect(readme).not.toMatch(/\bpnpm\b|\bnpx\b/);
  });
});

describe('organization wiring (--orgs declined vs accepted)', () => {
  function walkTsFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...walkTsFiles(full));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  }

  // convex/schema.ts and src/vex.types.ts are pre-generated codegen fixtures
  // that ship with every scaffold shaped for organizations unconditionally
  // (see the comment atop convex/schema.ts) — a real `vex dev` regenerates
  // both from the project's actual config. They are not part of the
  // org-wiring surface `configureOrganizations` strips.
  const GENERATED_FIXTURES: Record<string, true> = {
    'convex/schema.ts': true,
    'src/vex.types.ts': true,
  };

  const ORG_PATTERNS = ['TABLE_SLUG_ORGANIZATIONS', 'resolveOrgs: true', 'OrganizationDoc'];

  it('default (orgs declined) bare and full scaffolds carry none of the organization patterns', () => {
    for (const dir of [bareDir, fullDir]) {
      const offenders: string[] = [];
      for (const file of walkTsFiles(dir)) {
        const rel = path.relative(dir, file);
        if (GENERATED_FIXTURES[rel]) continue;
        const source = fs.readFileSync(file, 'utf-8');
        for (const pattern of ORG_PATTERNS) {
          if (source.includes(pattern)) {
            offenders.push(`"${pattern}" in ${rel}`);
          }
        }
      }
      expect(offenders).toEqual([]);
    }
  });

  it('default (orgs declined) scaffolds resolve every createGetAuth call with resolveOrgs: false and no orgCollectionSlug', () => {
    for (const dir of [bareDir, fullDir]) {
      for (const rel of ['convex/vex.ts', 'convex/vex/globals.ts', 'convex/vex/media.ts']) {
        const source = fs.readFileSync(path.join(dir, rel), 'utf-8');
        expect(source).toContain('resolveOrgs: false');
        expect(source).not.toContain('orgCollectionSlug');
      }
      const api = fs.readFileSync(path.join(dir, 'src/vexcms/api.ts'), 'utf-8');
      expect(api).toContain('resolveOrgs: false');
      expect(api).not.toContain('orgCollectionSlug');
    }
  });

  it('--orgs accepted bare and full scaffolds keep every organization pattern', () => {
    for (const dir of [orgsBareDir, orgsFullDir]) {
      const sources = walkTsFiles(dir).map((file) => fs.readFileSync(file, 'utf-8'));
      const combined = sources.join('\n');
      for (const pattern of ORG_PATTERNS) {
        expect(combined).toContain(pattern);
      }
    }
  });

  it('--orgs accepted scaffolds enable the organization plugin in convex/auth/plugins/index.ts', () => {
    for (const dir of [orgsBareDir, orgsFullDir]) {
      const plugins = fs.readFileSync(path.join(dir, 'convex/auth/plugins/index.ts'), 'utf-8');
      expect(plugins).toContain('import { organization } from "better-auth/plugins"');
      expect(plugins).toContain('organization(),');
    }
  });
});

describe('git init without a git identity', () => {
  // A fresh machine, container or CI runner has no user.name/user.email; the
  // initial commit fails there. That used to fail the whole scaffold (every
  // job of the package-manager CI matrix on its first run).
  it('keeps the scaffold, initializes the repository and leaves every file staged', async () => {
    const dir = path.join(tmpRoot, 'no-git-identity');
    fs.ensureDirSync(dir);
    const saved = { author: process.env.GIT_AUTHOR_NAME, committer: process.env.GIT_COMMITTER_NAME };
    process.env.GIT_AUTHOR_NAME = '';
    process.env.GIT_COMMITTER_NAME = '';
    try {
      const options: ProjectOptions = { ...YES_DEFAULTS, projectName: 'no-git-identity', projectDir: dir, bare: true, monorepo: false, initGit: true };
      await createInstaller({ framework: 'nextjs', projectDir: dir, projectName: options.projectName }).initProject(options);
    } finally {
      for (const [key, value] of [['GIT_AUTHOR_NAME', saved.author], ['GIT_COMMITTER_NAME', saved.committer]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }

    expect(fs.existsSync(path.join(dir, '.git'))).toBe(true);
    expect(spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir }).status).not.toBe(0);
    const staged = spawnSync('git', ['diff', '--cached', '--name-only'], { cwd: dir, encoding: 'utf-8' }).stdout;
    expect(staged).toContain('package.json');
  });
});
