---
status: draft
spec_id: 2026-11-28-init-existing-app
touches: []
prompt_version: 1
---

# 2026-11-28-init-existing-app — Tasks

INIT (`v0.1.0-final-sprint.md`, post-v0.1.0 track 0 groundwork): an existing Next.js (App Router) +
Convex app adds VexCMS by following one docs guide whose file contents the docs build renders from
the create-vexcms installer itself, and `vex doctor` verifies every step without writing a file.
Two auth guides cover apps whose auth doesn't match: migrating off the `@convex-dev/better-auth`
component, and the contract for writing a custom auth adapter. The automated `vex init` (after
launch) reuses the doctor checks. Agent-implemented (developer delegated, 2026-11-28).

Verified current behaviour (2026-11-28):
- The base template writes ~90 files; the default, `--orgs` and Google-OAuth variants differ in 11,
  0 and 6 files respectively (`/tmp/vexref` scaffold diff). Placeholders (`{{AUTH_COOKIE_PREFIX}}`,
  `{{OAUTH_PROVIDERS}}`, org wiring) only resolve through the installer.
- `createInstaller(...).initProject(options)` scaffolds with `installDependencies: false,
  initGit: false` and no prompts; `scripts/scaffold-smoke.mjs` loads it from `src/` through jiti.
- The CLI hardcodes `convex/schema.ts`, `convex/vex.schema.ts`, `convex/tsconfig.json` under cwd;
  `patchConvexTsconfig` hardcodes `~/* → ../src/*` and includes `../src/vex.types.ts`.
- `create-next-app --yes` (16.4.6): App Router, Tailwind 4, no `src/`, alias `@/*`.
- Peer ranges: next `>=15.1.0`, convex `>=1.44.0 <2`, better-auth `>=1.7.16 <1.8.0`;
  template engines `node >=22`.

## Step 1 — Research spike: component → app-table Better Auth migration [agent]
Why: the migration guide must document a path that was run, not inferred; the `_id`-preservation
question decides whether adopters remap `userId` columns.
Verify: findings file records every command run and its observed result; GATE — if `_id`s are not
preserved or any auth data (passwords, sessions, 2FA) is lost, stop and report to the developer
before Step 8; otherwise continue.
- [x] Scratch app in `/tmp/vex-ba-migrate` on a local anonymous Convex deployment: `@convex-dev/better-auth` component install, email/password + 2FA, one user signed in
- [x] `npx convex export` → inspect component tables in the ZIP
- [x] Swap to app-schema tables (`authDbApi` + `createBetterAuthAdapter`); `npx convex import` the component rows into app tables
- [x] Check: `_id`s preserved, `session.userId`/`account.userId` resolve, existing session cookie still authenticates, password sign-in works, 2FA verifies — GATE hit: imports with `_id` collide with app table numbers; developer chose always-remap (spike 2)
- [x] `.agent/docs/research/2026-11-28-convex-better-auth-component-migration.md`
- [x] Spike 2 (+ 2b, guide script verbatim): always-remap path verified end to end (sections appended to the same file)

## Step 2 — CLI: layout-aware convex tsconfig patch [agent]
Why: apps without `src/` (create-next-app's default) get a wrong `~/*` alias and a missing
`vex.types.ts` include from `vex dev` today.
Verify: `pnpm --filter @vexcms/cli test` + `typecheck` green; new tests cover src and no-src layouts
and a custom `types.outputPath`.
- [x] `packages/cli/src/lib/loadConfig.ts`: `patchConvexTsconfig({ cwd, typesOutputPath })` derives `~/*` from the root tsconfig and the include from `types.outputPath`
- [x] `packages/cli/src/lib/loadConfig.test.ts`
- [x] `packages/cli/src/commands/dev.ts`: call sites pass `config.types.outputPath`
- [x] `.changeset/cli-layout-aware-tsconfig-patch.md` (patch)

## Step 3 — Doctor core: snapshot, checks, runner, formatters [agent]
Why: one read-only check module that `vex doctor`, `vex dev` and the future `vex init` all call.
Verify: `pnpm --filter @vexcms/cli test` + `typecheck` green; each check has a pass and a fail
fixture; a fresh `/tmp/vexref/default` scaffold yields zero required failures from `runDoctor`
(except deps/env, which a no-install scaffold lacks — asserted explicitly).
- [x] `packages/cli/src/lib/doctor/types.ts`
- [x] `packages/cli/src/lib/doctor/adoptionSteps.ts` (shared with the docs' `ScaffoldStep`)
- [x] `packages/cli/src/lib/doctor/projectSnapshot.ts`, `checkHelpers.ts` (+ `.test.ts`)
- [x] `packages/cli/src/lib/doctor/checks/environment.ts` (+ `.test.ts`) — incl. `cache-components`
- [x] `packages/cli/src/lib/doctor/checks/dependencies.ts` (+ `.test.ts`, template drift test)
- [x] `packages/cli/src/lib/doctor/checks/files.ts` (+ `.test.ts`) — one check per adoption step
- [x] `packages/cli/src/lib/doctor/checks/wiring.ts` (+ `.test.ts`) — aliases, http, schema, styles
- [x] `packages/cli/src/lib/doctor/checks/env.ts` (+ `.test.ts`); `listConvexEnvNames` in `convexProcess.ts` (+ test)
- [x] `packages/cli/src/lib/doctor/runDoctor.ts` (+ `.test.ts`, incl. a fresh-scaffold run)
- [x] `packages/cli/src/lib/doctor/formatDoctorReport.ts` (+ `.test.ts`)
- [x] `packages/cli/src/lib/doctor/test/projectFixture.ts`
- [x] `packages/cli/src/lib/generateSchema.ts` (+ test): computed keys resolve through the project tsconfig; whole-identifier fallback; `.changeset/cli-schema-sync-computed-key-alias.md`

## Step 4 — `vex doctor` command + `vex dev` start-up summary [agent]
Why: exposes the checks with stable exit codes and JSON for CI and the agent skill; `vex dev`
surfaces failures to adopters who never run doctor.
Verify: `pnpm --filter @vexcms/cli test` + `typecheck` + `build` green; `node packages/cli/dist/index.js doctor --cwd /tmp/vexref/default` prints the report and exits 1;
`--json` output parses; `--cwd /nonexistent` exits 2; on a passing fixture exit 0.
- [x] `packages/cli/src/commands/doctor.ts` (+ `.test.ts`)
- [x] `packages/cli/src/lib/parseArgs.ts` (+ test): `--json` on `doctor`
- [x] `packages/cli/src/index.ts`: `doctor` case + usage text
- [x] `packages/cli/src/commands/dev.ts`: non-blocking one-line summary (no network checks)
- [x] `.changeset/cli-vex-doctor.md` (patch)

## Step 5 — Docs: build-time scaffold embed [agent]
Why: guides inline installer output byte for byte without hand copies that drift.
Verify: `pnpm --filter docs build` green; a scratch page using `ScaffoldFile` for an org-dependent
file renders Default/Organizations tabs, and an org-independent file renders one block.
- [x] `apps/docs/src/lib/scaffold.ts`: memoized installer run for default / orgs / google variants
- [x] `apps/docs/src/components/ScaffoldFile.astro`, `ScaffoldStep.astro`
- [x] `apps/docs/src/components/ScaffoldDependencies.astro`
- [x] `apps/docs/package.json`: `jiti` devDependency (catalog)

## Step 6 — Guide `guides/add-to-existing-app` [agent]
Why: the step-by-step adoption path; every heading is a doctor check anchor.
Verify: `pnpm --filter docs build` green; every `docsAnchor` in the doctor registry exists as an
`id` in `dist/guides/add-to-existing-app/index.html`; page present in `llms-full.txt`.
- [x] `apps/docs/src/content/docs/guides/add-to-existing-app.mdx`
- [x] `apps/docs/src/content/docs/guides/quickstart.mdx`: link for existing apps

## Step 7 — Guide `guides/custom-auth-adapter` [agent]
Why: every unsupported-auth case links a contract page; the Better Auth adapter is the worked,
production-tested example.
Verify: `pnpm --filter docs build` green; every linked symbol exists in the API reference build.
- [x] `apps/docs/src/content/docs/guides/custom-auth-adapter.mdx`

## Step 8 — Guide `guides/migrate-convex-better-auth` [agent]
Why: apps on the component need the verified Step 1 path to reach app-schema tables.
Verify: `pnpm --filter docs build` green; every command in the guide appears in the Step 1
findings with its observed result.
- [x] `apps/docs/src/content/docs/guides/migrate-convex-better-auth.mdx`

## Step 9 — Skill, backlog, plan docs [agent]
Why: the project-init skill calls `vex doctor --json`; split-package Convex is tracked; INIT plan
items reflect what shipped.
Verify: skill reads coherently end to end; `harness doctor` has no new errors.
- [x] `skills/vexcms-project-init/SKILL.md` (+ `references/existing-app.md`): existing-app branch looping on `vex doctor --json`; scaffold path ends with doctor
- [x] `.agent/docs/product/backlog.md`: Convex in a separate package
- [x] `.agent/docs/product/v0.1.0-final-sprint.md`, `v0.1.0-launch-plan.md`, `post-v0.1.0-plan.md`: INIT status
- [x] `.agent/skills/template-sync/SKILL.md`: base template changes reach the adoption guide and doctor

## Step 10 — Manual smoke against fresh projects [agent]
Why: AP-020 — only running the real flow proves it.
Verify: recorded in the session log with each command and result.
- [x] `/tmp/vex-adopt-root`: `create-next-app --yes` + local Convex → guide → `vex dev` → sign up → promote → `/admin` 200 (found 5 defects, all fixed: postcss dep, schema sync `user`, Cache Components, unpublished core exports → needs alpha, pnpm-workspace wording; plus doctor's `convex env list` parsing)
- [x] Same with `--src-dir`
- [x] Fresh `create-vexcms --bare --yes` scaffold (installed): `vex doctor` exit 0
- [ ] Session log entry
