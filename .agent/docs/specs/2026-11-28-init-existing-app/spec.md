---
status: draft
spec_id: 2026-11-28-init-existing-app
touches: ["packages/cli/src/lib/loadConfig.ts", "packages/cli/src/lib/loadConfig.test.ts", "packages/cli/src/lib/doctor/**", "packages/cli/src/commands/doctor.ts", "packages/cli/src/commands/doctor.test.ts", "packages/cli/src/commands/dev.ts", "packages/cli/src/lib/parseArgs.ts", "packages/cli/src/lib/parseArgs.test.ts", "packages/cli/src/index.ts", ".changeset/cli-layout-aware-tsconfig-patch.md", ".changeset/cli-vex-doctor.md", "apps/docs/src/lib/scaffold.ts", "apps/docs/src/components/ScaffoldFile.astro", "apps/docs/src/components/ScaffoldDependencies.astro", "apps/docs/package.json", "apps/docs/src/content/docs/guides/add-to-existing-app.mdx", "apps/docs/src/content/docs/guides/custom-auth-adapter.mdx", "apps/docs/src/content/docs/guides/migrate-convex-better-auth.mdx", "apps/docs/src/content/docs/guides/quickstart.mdx", "skills/vexcms-project-init/**", ".agent/docs/research/2026-11-28-convex-better-auth-component-migration.md", ".agent/docs/product/backlog.md", ".agent/docs/product/v0.1.0-final-sprint.md", ".agent/docs/product/v0.1.0-launch-plan.md", ".agent/docs/product/post-v0.1.0-plan.md", ".omp/skills/template-sync/SKILL.md"]
prompt_version: 1
---

# 2026-11-28-init-existing-app — Spec

## Overview

An existing Next.js (App Router) + Convex app gets VexCMS by following
`guides/add-to-existing-app`. The guide's file contents are rendered at docs build time by running
the create-vexcms installer, so they are always what a fresh scaffold writes. `vex doctor` checks
every step read-only, prints what's missing with a link to the step, and exits 0/1/2 (`--json` for
CI and the project-init skill). `vex dev` prints a one-line summary when required checks fail.
Two auth guides cover the cases the main guide doesn't: migrating off the `@convex-dev/better-auth`
component (from a verified spike), and the contract a custom auth adapter must meet. `vex init`
(after launch) reuses the doctor registry unchanged.

## Design Decisions

1. **Command is `vex doctor`.** It reads as a setup diagnosis (brew/expo/flutter doctor); `check`
   reads as typecheck/lint.
2. **`vex dev` runs the non-network required checks on start, never blocks.** Prints nothing when
   all pass; otherwise one line `N setup checks failed — run vex doctor`. Adopters who skip doctor
   still see it; scaffolds stay silent.
3. **Exit codes 0/1/2.** 0 = no required check failed (warnings allowed); 1 = a required check
   failed; 2 = doctor could not run (bad `--cwd`, unexpected throw). No `--strict`.
4. **JSON shape** — `{ schemaVersion: 1, ok, checks: [{ id, title, tier, status, detail?, fix?,
   docsUrl }] }`, `status ∈ pass | fail | warn | skip`. Ids are stable API for the skill and
   `vex init`; `docsUrl` is the guide URL + anchor.
5. **Status semantics.** File-existence and version checks are pass/fail. Text heuristics
   (root layout mounts providers, CSS imports the stylesheet) return `warn` when the marker is
   missing — a renamed import must not fail CI. Optional-tier checks return `pass` or `skip`.
6. **Required vs optional tiers** — required is everything `/admin` needs end to end; optional:
   `@auth` modal slot, live-preview proxy hand-off, live-preview and revalidate routes,
   ThemeScript/ScrollRestoreScript, `next.config` image host + CSP, rich-text editor. The template
   `proxy.ts` gates every non-public route, so the guide shows merging only the live-preview
   hand-off into an existing proxy/middleware.
7. **Existing auth.** Clerk (`@clerk/*`) and Convex Auth (`@convex-dev/auth`): documented as
   unsupported; doctor fails `existing-auth` with a link to `guides/custom-auth-adapter`. Better
   Auth through the `@convex-dev/better-auth` component (`convex.config.ts` uses its
   `convex.config`): doctor fails with a link to `guides/migrate-convex-better-auth`. An
   app-owned `users` table is fine — VexCMS's auth table is `user`; an app table literally named
   `user` goes through `guides/adopt-existing-tables`.
8. **Custom auth adapter guide is a contract reference** whose examples are the production
   `@vexcms/better-auth` code (`betterAuthAdapter`, `betterAuthCollections`, `createGetAuth`, the
   template's providers and admin route). No new untested example adapter.
9. **Migration guide comes from a spike.** Step 1 runs the component setup, `npx convex export`,
   and `npx convex import` into app tables on a local deployment. If `_id`s survive and sessions,
   passwords and 2FA still work, the guide documents that path and implementation continues;
   otherwise implementation stops and the options go to the developer.
10. **Versions** — Node ≥22 (template `engines`), Convex ≥1.44 <2 and better-auth ≥1.7.16 <1.8
    (peer ranges), Tailwind 4 (template CSS uses v4 `@source`/`@import`), Next ≥16 pass;
    15.1–<16 warn ("untested; Next 15 names the file `middleware.ts`"); <15.1 fail. Versions are
    read from the installed package (`node_modules`), falling back to the declared range.
11. **Layouts.** App Router required (`app/` must exist; a `pages/` beside it is fine). `src/` and
    root layouts both supported: the source root is the target of the root tsconfig's `~/*`
    alias, else `src/` when `src/app` exists, else `.`. `patchConvexTsconfig` derives `~/*` and
    the `vex.types.ts` include from the app instead of hardcoding `../src`.
12. **Monorepos.** Supported when the Next app and its `convex/` live in one package (the
    `create-vexcms --monorepo` shape), anywhere in a workspace. Convex in a separate package is
    unsupported for 0.1.0 — the CLI hardcodes `convex/` under cwd; doctor's `convex-folder` check
    explains it; backlog entry tracks it.
13. **Guide contents are build-embedded.** `apps/docs/src/lib/scaffold.ts` runs the installer
    (loaded from `packages/create-vexcms/src/installers` through jiti, exactly as
    `scripts/scaffold-smoke.mjs` does) once per build for three variants: default (email/password,
    no orgs), `orgs`, `google`. Mirrors the docs' existing build-time reach into
    `packages/*/src` (starlight-typedoc entry points). `.env.local` is never embedded (it holds a
    generated secret); `.env.example` is.
14. **Orgs as tabs, OAuth as its own step.** `ScaffoldFile` renders Default / With organizations
    tabs (`syncKey="orgs"`) when the two variants differ, one block otherwise. The OAuth step
    embeds the `google` variant of the 6 files OAuth changes.
15. **Guide headings are doctor anchors.** Each check carries a `docsAnchor`; Step 6's verify
    asserts every anchor exists in the built page.
16. **Doctor never writes and never evaluates the config.** `loadConfig` creates a
    `convex/vex.schema.ts` placeholder and mutates `process.env`, and evaluating user config
    before the first `vex dev` fails on missing generated files. The `vex-config` check therefore
    checks files only; `vex dev` reports config errors itself. (Changed during implementation:
    the spec first planned a side-effect-free evaluation.)
17. **Network checks** (`convex-env`: `SITE_URL` and `BETTER_AUTH_SECRET` on the deployment via
    `convex env list`) run only in `vex doctor`, only when `CONVEX_DEPLOYMENT` is set; values are
    never printed — names only. The parser accepts the bare-name output the Convex CLI prints
    when it detects an agent terminal (found by the smoke).
18. **Scratch projects for the spike and smoke.** P-024 forbids starting the repo's dev servers;
    the developer explicitly asked to test against fresh projects, so Steps 1 and 10 run only in
    `/tmp` scratch projects with local Convex backends and non-default ports, never `apps/*`.
19. **One manifest for guide and doctor.** `packages/cli/src/lib/doctor/adoptionSteps.ts`
    (`ADOPTION_STEPS`: id, title, tier, docsAnchor, files, exampleFiles) lists every file-copy
    step. Doctor builds its file checks from it, and the docs' `ScaffoldStep` component renders
    the same list from the scaffold, so the two can't disagree. Required files are the import
    closure of the admin route, auth route, auth pages, providers and Convex functions in a
    default scaffold; `posts.ts` is an example file that doctor doesn't require.
20. **Cache Components must be off.** The template's routes export `dynamic`, which Next.js
    rejects under `cacheComponents: true` (the smoke hit it on `create-next-app@16.4.6`).
    Doctor's `cache-components` check fails it and the guide lists it as a requirement.
21. **First admin without the welcome page.** An existing app keeps its own `/`, so the guide
    promotes the first account with `convex run vex/firstUser:promoteFirstAdmin --identity
    '{"email":…}'` (verified in the smoke) instead of copying `WelcomePage`.
22. **Migration path: always remap** (developer, 2026-11-28, after spike 1). Importing with
    `_id`s collides with the app's own table numbers, so every component table is imported
    without `_id`, and a migration script rewrites `userId` columns from an old→new id map.
    Verified by spike 2 before the guide is written.

## Out of Scope

- `vex init` (the automated installer) — after launch; reuses `runDoctor` and the registry.
- Convex in a separate workspace package (backlog).
- Pages-Router-only apps.
- Shipping Clerk or Convex Auth adapters, or a tested example custom adapter.
- Adopting the app's existing Convex tables — `guides/adopt-existing-tables` and the collision
  warning cover it. Nothing here modifies existing tables or schema entries.
- Doctor writing or fixing any file.
- CI end-to-end run of the create-next-app smoke.

## Implementation

### Step 1 — Research spike: component → app-table Better Auth migration

`[agent]`

- [ ] Scratch app `/tmp/vex-ba-migrate`: Convex local anonymous deployment (`CONVEX_AGENT_MODE=anonymous npx convex dev --once --configure new` or `--local`), `@convex-dev/better-auth@0.13.0` component per its docs, Better Auth email/password + `twoFactor` plugin.
- [ ] Drive Better Auth over the Convex site URL with `curl` (sign-up, sign-in, enable 2FA) — no Next server needed: the auth handler is a Convex HTTP action.
- [ ] `npx convex export --path snap.zip`; record the ZIP layout for component tables.
- [ ] Replace the component wiring with the template's app-schema wiring (`convex/auth/*`, `authDbApi`, `createBetterAuthAdapter`, generated auth tables); `npx convex import` the component tables' JSONL into the app tables (`--table <name> --replace` or snapshot ZIP, whichever preserves `_id`).
- [ ] Observe: `_id` equality before/after; `session.userId`/`account.userId` resolve; the pre-migration session token still authenticates (`/api/auth/get-session`); password sign-in works; a 2FA TOTP verifies.

#### .agent/docs/research/2026-11-28-convex-better-auth-component-migration.md

Sections: Question · Setup (exact versions, commands) · Export layout · Import attempts (each
command + observed result) · Verdict per data class (ids, sessions, passwords, 2FA, jwks,
rateLimit) · Path the guide documents · Open risks.

Verify: GATE per Design Decision 9.

### Step 2 — CLI: layout-aware convex tsconfig patch

`[agent]`

#### packages/cli/src/lib/loadConfig.ts

1 edit; everything else unchanged. Replace `patchConvexTsconfig(cwd)` with a props signature:

```ts
/**
 * …existing doc, amended: `~/*` mirrors the root tsconfig's `~/*` target re-based to `convex/`
 * (`./src/*` → `../src/*`, `./*` → `../*`); without one it falls back to `../src/*` when
 * `src/` exists, else `../*`. The include entry is `typesOutputPath` relative to `convex/`.
 * @param props.cwd - Project directory containing the `convex` folder.
 * @param props.typesOutputPath - `config.types.outputPath` (project-root-relative, leading `/`).
 */
export function patchConvexTsconfig(props: { cwd: string; typesOutputPath: string }): void
```

A wrong existing `~/*` entry is left alone (user-owned). The stale `../src/vex.types.ts` include
is removed only when it differs from the derived entry AND the file doesn't exist.

#### packages/cli/src/lib/loadConfig.test.ts

Cases (temp dirs): root `~/*: ["./src/*"]` → `../src/*`; root `~/*: ["./*"]` → `../*`; no root
alias + `src/` → `../src/*`; no root alias, no `src/` → `../*`; `typesOutputPath:
"/vex.types.ts"` → include `../vex.types.ts`; existing user `~/*` untouched; unchanged file not
rewritten (mtime).

#### packages/cli/src/commands/dev.ts

Every `patchConvexTsconfig(cwd)` → `patchConvexTsconfig({ cwd, typesOutputPath:
config.types.outputPath })`.

#### .changeset/cli-layout-aware-tsconfig-patch.md

`"@vexcms/cli": patch` — `vex dev` derives the `convex/tsconfig.json` `~/*` alias and the
`vex.types.ts` include from your project instead of assuming `src/`.

Verify: `pnpm --filter @vexcms/cli test && pnpm --filter @vexcms/cli typecheck`.

### Step 3 — Doctor core

`[agent]`

#### packages/cli/src/lib/doctor/types.ts

```ts
export const DOCTOR_CHECK_STATUSES = ["pass", "fail", "warn", "skip"] as const;
export type DoctorCheckStatus = (typeof DOCTOR_CHECK_STATUSES)[number];
export type DoctorCheckTier = "required" | "optional";

export interface DoctorCheckOutcome {
  status: DoctorCheckStatus;
  detail?: string;
  fix?: string;
}

export interface DoctorCheck {
  id: string;
  title: string;
  tier: DoctorCheckTier;
  docsAnchor: string;
  isNetwork?: boolean;
  run: (props: { snapshot: ProjectSnapshot }) => DoctorCheckOutcome | Promise<DoctorCheckOutcome>;
}

export interface DoctorCheckResult extends DoctorCheckOutcome {
  id: string;
  title: string;
  tier: DoctorCheckTier;
  docsUrl: string;
}

export interface DoctorReport {
  schemaVersion: 1;
  ok: boolean;
  checks: DoctorCheckResult[];
}
```

#### packages/cli/src/lib/doctor/projectSnapshot.ts

`createProjectSnapshot({ cwd })` → `ProjectSnapshot`: `cwd`, `sourceRoot` (Decision 11),
`packageJson` (parsed, `{}` when absent), `rootAliases` (tsconfig `paths`), `exists(rel)`,
`readText(rel)` (`undefined` when absent), `findFiles(relDir, predicate)` (bounded walk skipping
`node_modules`, `.next`, `_generated`), `installedVersion(pkg)` (`createRequire(cwd)` →
`<pkg>/package.json`, `undefined` when unresolvable), `declaredRange(pkg)`, `readEnvFiles()`
(`.env.local`, `.env` merged over `process.env` copy — never mutates `process.env`). Throws
`DoctorUsageError` when `cwd` doesn't exist (→ exit 2).

#### packages/cli/src/lib/doctor/checks/*.ts

Each file exports a `DoctorCheck[]`. Paths below are source-root-relative where prefixed `src:`.

| id | tier | anchor | pass condition |
|---|---|---|---|
| `node-version` | required | `requirements` | `process.versions.node` ≥22 |
| `next-version` | required | `requirements` | ≥16 pass · 15.1–<16 warn · else/missing fail |
| `convex-version` | required | `requirements` | ≥1.44 <2 |
| `better-auth-version` | required | `requirements` | ≥1.7.16 <1.8 |
| `tailwind-version` | required | `requirements` | `tailwindcss` 4.x |
| `app-router` | required | `requirements` | `src:app/` exists |
| `convex-folder` | required | `requirements` | `convex/` dir in cwd and `convex.json#functions` unset or `convex/`; else fail explaining split packages are unsupported |
| `existing-auth` | required | `existing-auth` | no `@clerk/*`, no `@convex-dev/auth`, `convex/convex.config.ts` doesn't import `@convex-dev/better-auth/convex.config` |
| `dependencies` | required | `install-dependencies` | every name in the template's required dependency list is declared in `package.json` (list bundled from the template manifest at CLI build; optional-feature deps excluded) |
| `path-aliases` | required | `path-aliases` | root tsconfig has `~/*` and `@convex/*` resolving to existing dirs |
| `vex-config` | required | `vex-config` | both config families resolve (`resolveConfigPath` order) and the server config evaluates side-effect free; evaluation error → fail with message; `types.outputPath` dir exists |
| `convex-functions` | required | `convex-functions` | `convex/vex.ts`, `convex/vex/{firstUser,globals,media,versions}.ts` |
| `convex-auth` | required | `convex-auth` | `convex/auth.config.ts`, `convex/auth/{index,options,schema,db,api,sessions}.ts`, `convex/auth/plugins/index.ts` |
| `convex-http` | required | `convex-auth` | `convex/http.ts` mentions `createAuth` and `/api/auth/` (missing marker → warn) |
| `convex-schema` | required | `convex-schema` | `convex/schema.ts` exists and defines the hand-written framework tables the template's default schema defines (`vex_globals`, `organization`, `team`, `teamMember`, `member`, `invitation`); missing `./vex.schema` import → warn ("`vex dev` adds it") |
| `auth-wiring` | required | `nextjs-auth` | `src:auth/{client.tsx,server.ts,access.ts,hasPermission.ts,AuthViewProvider.tsx}`, `src:db/constants/{index,auth}.ts`, `src:env.mjs` |
| `auth-route` | required | `nextjs-auth` | `src:app/api/auth/[...all]/route.ts` |
| `auth-pages` | required | `nextjs-auth` | some `src:app/**/auth/[pathname]/page.tsx` outside `@auth` |
| `admin-route` | required | `admin-route` | some `src:app/**/admin/[[...path]]/page.tsx` with a sibling-parent `layout.tsx` |
| `root-providers` | required | `providers-and-styles` | `src:components/providers/{client,server,convex}.tsx` exist (fail); root `src:app/layout.tsx` references `providers/client` (else warn) |
| `global-styles` | required | `providers-and-styles` | a CSS file under `src:app/` contains `@vexcms/next/styles` (else fail); contains an `@source` for `@vexcms/react/dist` (else warn) |
| `env-local` | required | `environment-variables` | `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_SECRET` set (names only in output) |
| `convex-env` | required, network | `environment-variables` | `convex env list` has `SITE_URL`, `BETTER_AUTH_SECRET`; `skip` without `CONVEX_DEPLOYMENT` or when network checks are off |
| `auth-modal` | optional | `optional-pieces` | `src:app/@auth/` |
| `proxy-live-preview` | optional | `optional-pieces` | `src:proxy.ts` or `src:middleware.ts` references `LIVE_PREVIEW_QUERY_PARAM` |
| `live-preview-route` | optional | `optional-pieces` | `src:app/api/vex/live-preview/route.ts` |
| `revalidate-route` | optional | `optional-pieces` | `src:app/api/vex/revalidate/route.ts` |
| `theme-script` | optional | `optional-pieces` | root layout references `ThemeScript` |
| `rich-text-editor` | optional | `optional-pieces` | `@vexcms/richtext-plate` declared |

Final ids/anchors may be adjusted during implementation to match the template; the table in this
spec is updated by sync-spec, and the guide's anchors follow the registry.

#### packages/cli/src/lib/doctor/runDoctor.ts

`runDoctor({ cwd, includeNetwork, docsBaseUrl? })` → `DoctorReport`; runs checks in registry
order; a check that throws becomes `fail` with the error message (never aborts the run);
`ok = no required check has status "fail"`.

#### packages/cli/src/lib/doctor/formatDoctorReport.ts

`formatDoctorReport({ report })` → string: one line per check (`✔`/`✖`/`!`/`–` + title), indented
`detail`, `fix`, docs URL under non-pass required lines; summary line `N required checks failed,
M warnings`. JSON mode is `JSON.stringify(report, null, 2)` in the command.

Tests: each checks file has a pass + fail fixture per check (temp dirs written by a local
`writeProject(files)` helper in the test); `runDoctor.test.ts` asserts a throwing check → fail,
`ok` semantics, network check skipped when `includeNetwork: false`, and that a scaffold of the
default variant (installer via jiti, as in `scripts/scaffold-smoke.mjs`) has no failing required
checks except `dependencies`/version checks/`env-local` (no install). `formatDoctorReport.test.ts`
pins the exact text for a two-check report.

Verify: `pnpm --filter @vexcms/cli test && pnpm --filter @vexcms/cli typecheck`.

### Step 4 — `vex doctor` command + `vex dev` start-up summary

`[agent]`

#### packages/cli/src/commands/doctor.ts

`doctorCommand({ cwd, json })` → `Promise<number>` (exit code). `DoctorUsageError` → 2 (message
to stderr; JSON mode prints `{ schemaVersion: 1, error }`). Records no telemetry event (doctor
is read-only and runs in CI; adding an event type is out of scope).

#### packages/cli/src/lib/parseArgs.ts

`--json` accepted on `doctor` as well as `telemetry`.

#### packages/cli/src/index.ts

`case "doctor"` → `doctorCommand(...).then((code) => process.exit(code))`; usage gains
`doctor [--json]  Check that this app has every piece VexCMS needs; changes nothing.`

#### packages/cli/src/commands/dev.ts

After `Config found`, `runDoctor({ cwd, includeNetwork: false })`; if `!ok`, `logger.warn(`${n}
setup checks failed — run \`vex doctor\` for details`)`. Never throws (wrapped).

#### .changeset/cli-vex-doctor.md

`"@vexcms/cli": patch` — new `vex doctor` command.

Verify: as in spec-tasks Step 4.

### Step 5 — Docs build-time scaffold embed

`[agent]`

#### apps/docs/src/lib/scaffold.ts

`getScaffold()` (memoized promise) → `{ default, orgs, google }: Record<variant, Map<path,
string>>`. Scaffolds into `mkdtemp(os.tmpdir())`, `projectName: "my-app"`, `bare: true`, reads
every file, removes the temp dir. Throws when the installer is missing (AP-013: no silent skip).

#### apps/docs/src/components/ScaffoldFile.astro

Props `{ path: string; variant?: "google"; lang?: string }`. Renders Starlight `<Code
code title={path} lang>`; when `variant` is unset and default ≠ orgs content, renders `<Tabs
syncKey="orgs">` with `Default` / `With organizations`. Throws at build if `path` is missing from
the scaffold.

#### apps/docs/src/components/ScaffoldDependencies.astro

Props `{ dev?: boolean }`. Reads the default scaffold's `package.json`, drops what
create-next-app already installs (`next`, `react`, `react-dom`, and dev `typescript`,
`@types/*`, `eslint*`, `tailwindcss`, `@tailwindcss/postcss`) and optional-feature packages,
renders `<PmCommand type="add" pkg="a@x b@y …" dev?>`.

Verify: `pnpm --filter docs build`.

### Step 6 — Guide `guides/add-to-existing-app`

`[agent]`

#### apps/docs/src/content/docs/guides/add-to-existing-app.mdx

Title "Add VexCMS to an existing Next.js app". Sections (heading → anchor): Before you start
(`requirements`, `existing-auth` matrix) · Install dependencies · Path aliases · Convex auth ·
Convex schema · Vex config · Convex functions · Next.js auth · Admin route · Providers and styles ·
Environment variables · Run it · OAuth providers · Optional pieces · Verify with `vex doctor`.
Whole files via `ScaffoldFile`; files the app already owns (root layout, `globals.css`,
`convex/schema.ts`, `convex/http.ts`, `tsconfig.json`) get merge snippets written in the page,
derived from the scaffold. No-`src/` note at the top: drop the `src/` prefix and map `~/*` to
`./*`; set `types.outputPath`.

Verify: build + anchor assertion (`node -e` over the built HTML for every registry
`docsAnchor`).

### Step 7 — Guide `guides/custom-auth-adapter`

`[agent]`

Contract checklist: server `VexAuthAdapter`; client `authCollections` (must match — `defineServerConfig`
diffs them); Convex `getAuth` (`VexApiAuth`, `userRolesField`); admin route session +
`NextAdminPage`/`NextAdminLayout` promises; `VexAdminAuthAdapterProvider`;
`VexSessionAdapterProvider`; Convex client token; first-admin bootstrap. Each item shows the
Better Auth implementation as the example and links `auth.mdx`, `framework-adapters.md`,
`access-control.mdx` instead of repeating them.

### Step 8 — Guide `guides/migrate-convex-better-auth`

`[agent]`

Written from the Step 1 findings only.

### Step 9 — Skill, backlog, plan docs

`[agent]` — files per spec-tasks Step 9.

### Step 10 — Manual smoke

`[agent]` — per spec-tasks Step 10; results in the session log.

## Verification

`pnpm --filter @vexcms/cli test && pnpm --filter @vexcms/cli typecheck && pnpm --filter
@vexcms/cli build && pnpm --filter docs build`, then Step 10.
