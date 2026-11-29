---
status: in-progress
spec_id: 2026-11-28-runtime-telemetry
touches:
  - packages/telemetry/**
  - packages/core/src/config/**
  - packages/cli/src/**
  - packages/cli/README.md
  - packages/create-vexcms/src/**
  - packages/create-vexcms/README.md
  - packages/next/src/NextAdminPage.tsx
  - packages/next/src/telemetry/**
  - packages/next/package.json
  - apps/www/convex/**
  - apps/www/src/app/api/telemetry/**
  - apps/www/src/db/constants/**
  - apps/www/src/vex.config.server.ts
  - apps/www/package.json
  - apps/test/convex/http.ts
  - apps/test/convex/telemetry/**
  - apps/test/convex/seed.ts
  - apps/test/src/vexcms/collections/**
  - apps/test/src/db/constants/index.ts
  - apps/test/src/auth/access.ts
  - apps/test/package.json
  - apps/docs/src/content/docs/guides/telemetry.mdx
  - .changeset/**
  - .agent/docs/product/v0.1.0-launch-plan.md
  - .agent/docs/product/v0.1.0-final-sprint.md
  - .agent/docs/business/plan/06-go-to-market.md
prompt_version: 1
---

# 2026-11-28-runtime-telemetry — Tasks

Launch-plan **TEL** (task 25b), finishing **M**. Builds on `2026-10-26-build-time-telemetry`
(CLI events, settings, notice, anonymizeConfig, apps/test receiver). Tier: agent implements
full code (developer, 2026-11-28), polish afterward.

## Step 1 — Project secret, ids and payload v2 constants [agent]
Why: every later step needs the committed project secret, the hashed `projectId`, the hashed `deploymentId` and schemaVersion 2.
Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/projectSecret.test.ts src/projectId.test.ts src/deploymentId.test.ts src/hashTelemetryValue.test.ts && pnpm --filter @vexcms/telemetry run typecheck` green.
- [x] `constants.ts`: `TELEMETRY_SCHEMA_VERSION = 2`; `TELEMETRY_EVENTS` = `dev`/`deploy`/`create`; `TELEMETRY_RUNTIME_EVENTS` = `server-init`/`admin-init`; `DEFAULT_TELEMETRY_ENDPOINT = "https://telemetry.vexcms.dev"` (Vercel routes that host to `vexcms.dev/api/telemetry`); `TELEMETRY_HASH_LENGTH = 16`
- [x] `src/hashTelemetryValue.ts`: `hashTelemetryValue({ salt, value })` = sha256(salt + "\0" + value), hex truncated to `TELEMETRY_HASH_LENGTH`
- [x] `src/projectSecret.ts`: `readProjectSecret({ projectDir })` reads `package.json#vexcms.projectId`; `ensureProjectSecret({ projectDir })` writes a random 32-byte hex one when missing (keeps the file's indent and trailing newline), returns `{ projectSecret, isCreated }`; unreadable/unwritable → `undefined`, never throws
- [x] `src/projectId.ts`: `createProjectId({ projectSecret })` = full sha256 hex of `"vexcms-project\0" + secret` (replaces the per-machine salt+path id)
- [x] `src/deploymentId.ts`: `resolveConvexDeploymentName({ convexUrl })` (first host label for `*.convex.cloud`/`*.convex.site`, else the whole host), `parseDeployKeyDeploymentName({ deployKey })` (`prod:<name>|…`, `dev:<name>|…`; preview keys → `undefined`), `createDeploymentId({ deploymentName })` = sha256 of `"vexcms-deployment\0" + name`
- [x] Tests for each, with exact digests

## Step 2 — anonymizeConfig id modes [agent]
Why: CLI events get stable hashed resource/block ids; runtime snapshots stay positional (no secret at runtime).
Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/anonymizeConfig.test.ts && pnpm --filter @vexcms/telemetry run typecheck` green, leak test included.
- [x] `anonymizeConfig({ config, ids })`, `ids: { kind: "hashed"; projectSecret } | { kind: "positional" }`. Hashed: collections `c_<hash("collection:"+slug)>`, globals `g_…`, media `m_…`, block definitions `k_…`; fields stay positional (`.f<n>`, `.t<n>`, `.b<n>`, `.i`). Positional: today's `c1`/`g1`/`m1`/`k1`
- [x] `AnonymizedConfig.idKind: "hashed" | "positional"`
- [x] Tests: hashed ids stable across declaration reorder; two secrets → different ids; leak test runs in both modes; existing positional expectations unchanged

## Step 3 — `server: { telemetry: false }` in core [agent]
Why: the config opt-out (D14-3) has to exist before the CLI and the admin read it.
Verify: `pnpm --filter @vexcms/core exec vitest run src/config/config.test.ts && pnpm --filter @vexcms/core run typecheck` green.
- [x] `VexServerConfigInput.telemetry?: false | { hideLogs?: boolean }`; resolved `VexConfig.telemetry: { enabled: boolean; hideLogs: boolean }`; JSDoc states what the flag covers (runtime events, CLI events after the config loads) and what it can't (failures before config load, `create-vexcms`)
- [x] Tests: omitted → `{ enabled: true, hideLogs: false }`; `false` → `{ enabled: false, hideLogs: false }`; `{ hideLogs: true }` → `{ enabled: true, hideLogs: true }`

## Step 4 — CLI events v2 [agent]
Why: CLI events carry the committed project id and the deployment link; `vex deploy` reports from CI.
Verify: `pnpm --filter @vexcms/telemetry run test && pnpm --filter @vexcms/cli run test && pnpm -r --filter @vexcms/telemetry --filter @vexcms/cli run typecheck` green; `VEX_TELEMETRY_DEBUG=1 node packages/cli/dist/index.js telemetry status --json --cwd apps/test` prints a v2 `dev` payload with `projectId`, `deploymentId`, hashed ids.
- [x] `types.ts`: `TelemetryEvent` → `CliTelemetryEvent` (`schemaVersion: 2`, `projectId?` absent only when package.json is unreadable, `deploymentId?`, `isCi`); `machineId` kept
- [x] `isTelemetryEnabled({ env, settings, allowCi? })`: `allowCi` lets `deploy` through in CI
- [x] `buildTelemetryEvent`/`recordTelemetryEvent`: take `projectSecret`, `deploymentName`, `isConfigDisabled`; `config` factory receives the secret; a disabled config sends nothing
- [x] `showTelemetryProjectIdNotice()`: one line printed when `vex dev` creates the id ("Added vexcms.projectId to package.json — commit it; it ties dev and production telemetry to one project. Docs: …")
- [x] `showTelemetryNotice` text: mentions deployed-admin events and the config opt-out
- [x] `dev.ts`: `ensureProjectSecret` before the first event; deployment name from `resolveConvexUrl`; skip when `config.telemetry.enabled === false`
- [x] `deploy.ts`: deployment name from `CONVEX_DEPLOY_KEY`, `allowCi: true`
- [x] `telemetry.ts` `status`: prints project id source (package.json present/missing), `--json` payload v2
- [x] Tests: v2 envelope; CI + deploy sends, CI + dev doesn't; `telemetry: false` sends nothing; missing package.json → no `projectId`, event still sent

## Step 5 — create-vexcms writes the project secret [agent]
Why: every new project is born with its id; templates must never ship one.
Verify: `pnpm --filter create-vexcms run test` green; `VEX_TELEMETRY_DEBUG=1 node packages/create-vexcms/dist/index.js /tmp/tel-check --yes …` prints a `create` event whose `projectId` = sha256 of the scaffold's `package.json#vexcms.projectId`.
- [x] After `initProject`, before the `create` event: `ensureProjectSecret({ projectDir: targetDir })`; event carries `projectId`
- [x] Test: no template `package.json` contains `vexcms.projectId`

## Step 6 — Runtime sender [agent]
Why: one framework-agnostic sender so the TanStack adapter later is one call.
Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/runtime && pnpm --filter @vexcms/telemetry run build` green; `@vexcms/telemetry/runtime` export resolves.
- [x] `src/runtime/types.ts`: `RuntimeTelemetryEvent` (`schemaVersion: 2`, `event: "server-init" | "admin-init"`, `deploymentId`, `sentAt`, `nodeEnv`, `nodeVersion`, `framework`, `vexVersions`, `hostKind`, `editorId?` (admin-init), `config?` (server-init, positional))
- [x] `src/runtime/resolveHostKind.ts`: `localhost`/`127.*`/`::1`/`*.local` → `"localhost"`; `*.vercel.app` → `"vercelPreview"`; else `"custom"`; missing → `"unknown"`
- [x] `src/runtime/isRuntimeTelemetryEnabled.ts`: `DO_NOT_TRACK`, `VEX_TELEMETRY_DISABLED`, `config.telemetry.enabled`; no CI detection (Vercel sets `VERCEL=1` at runtime)
- [x] `src/runtime/recordRuntimeTelemetryEvents.ts`: `recordRuntimeTelemetryEvents({ config, convexUrl, host, user, schedule, env })` — module-level state: `server-init` once per process; `admin-init` once per (editor hash, UTC day) per process; `editorId = hashTelemetryValue({ salt: deploymentName, value: String(user._id ?? user.id) })`; anonymous caller → `editorId` absent, deduped under one key; work handed to `schedule` (never awaited by the caller); debug prints; send errors swallowed, timeout `TELEMETRY_TIMEOUT_MS`
- [x] `vexVersions` from each package's own version constant (`@vexcms/next` passes its own, plus core's)
- [x] `package.json`/`tsup.config.ts`: `./runtime` export
- [x] Tests: dedupe across calls and day rollover (fake timers), opt-outs, hostKind table, editor hash stable and salt-dependent, no `config` on admin-init, schedule called not awaited

## Step 7 — Wire runtime events into NextAdminPage [agent]
Why: the admin page is the one place every deployed VexCMS admin runs.
Verify: `pnpm --filter @vexcms/next run test && pnpm --filter @vexcms/next run typecheck` green; `VEX_TELEMETRY_DEBUG=1 pnpm --filter test dev`, open `/admin` twice → one `server-init` and one `admin-init` printed.
- [x] `@vexcms/next` depends on `@vexcms/telemetry` (`workspace:^`); peer `next >=15.1.0` (`after`)
- [x] `NextAdminPage`: read `host` from `headers()`, then call `recordRuntimeTelemetryEvents({ …, schedule: after })` after the auth promise resolves, without awaiting the send
- [x] Test: the page module passes `after` as `schedule` and never awaits the send (mock)

## Step 8 — Receiver on www [agent]
Why: the production receiver, ported from apps/test, behind `/api/telemetry`.
Verify: `pnpm --filter www test -- telemetry && pnpm --filter www typecheck` green.
- [x] `src/db/constants/telemetry.ts`: table slugs, rate-limit names, body cap, editor-hash cap per day row
- [x] VexCMS collections (ported from apps/test, so the signed-in admin browses them; the anonymous demo `user` role never sees them): `telemetryCliEvents` (raw CLI events), `telemetryProjects` (one row per `projectId`, ported derived columns and saved views), `telemetryDeployments` (`deploymentId` → `projectId`, first/last seen), `telemetryDeploymentDays` (`deploymentId` + UTC `day` + `nodeEnv`: `serverInitCount`, `adminInitCount`, `editorIds` capped, `editorCount`, `hostKinds`, `vexVersions`, `latestConfig`); indexes for every lookup and deletion path; registered in `vex.config.ts`
- [x] `src/auth/access.ts`: register the four resources; `admin` gets read + saved views only (no create/update/delete); `user` (and so `anonRole`) stays denied by `"*": false`
- [x] `convex/telemetry/validators.ts`: v2 CLI and runtime validators (unknown keys rejected; `config` stays `v.any()` behind the size cap)
- [x] `convex/telemetry/deriveTelemetryProject.ts` + test (ported from apps/test, plain columns)
- [x] `convex/telemetry/ingest.ts`: `ingestCliEvent` (raw insert + project upsert + deployment link), `ingestRuntimeEvent` (day-row upsert)
- [x] `convex/telemetry/rateLimits.ts`: per attested hashed IP (reuses `hashClientIp`), per project/deployment id, global; never stores an IP
- [x] `convex/telemetry/deleteTelemetryProject.ts`: `internalMutation` deleting every row tied to a `projectId` (events, project row, deployment links, those deployments' day rows)
- [x] `convex/http.ts`: `POST /telemetry/events` — attestation, 413/400/429, v1 → 204 drop, 204 on success
- [x] `src/app/api/telemetry/route.ts`: `POST` forwards the body to the Convex HTTP action with the attested-IP headers (mirrors `withClientIpAttestation`)
- [x] `vex.config.server.ts`: `telemetry: false`
- [ ] [dev] `vex dev --once` in apps/www regenerates `vex.schema.ts` with the four tables
- [x] Tests (convex-test): v1 dropped, v2 CLI event creates project + deployment link, runtime events increment one day row, editor cap, oversize 413, rate limit 429, deletion removes every row, no stored document has an IP-like field; access test: `user` role reads none of the four, `admin` reads all and can't write

## Step 9 — Remove the apps/test receiver [agent]
Why: the receiver now lives on www; two receivers drift.
Verify: `pnpm --filter test typecheck && pnpm --filter test test` green; `vex dev --once` in apps/test regenerates the schema without the two tables.
- [x] Delete `telemetryEvents`/`telemetryProjects` collections, their constants, registrations and access entries, `convex/telemetry/**`, the `/telemetry/events` route, the `@vexcms/telemetry` devDependency, the `convex/**/*.test.ts` include if nothing else uses it

## Step 10 — Docs, notices, privacy page, changesets [agent]
Why: every field sent is public, and the privacy page covers deployed sites.
Verify: `pnpm --filter docs build` green; a throwaway script confirms every key of `CliTelemetryEvent`, `RuntimeTelemetryEvent` and `AnonymizedConfig` appears in the guide.
- [x] `guides/telemetry.mdx`: runtime events section, v2 envelope, id table (`projectId`, `deploymentId`, `machineId`, `editorId`, hashed vs positional resource ids), `hostKind`, `telemetry: false`, CI deploy events, indefinite retention + deletion by email, what is never sent (no domain, no raw user id, no IP); drop "build-time only"; regenerate the example payload
- [x] www `seed.ts` (+ the apps/test copy): new FAQ "Does a deployed VexCMS site send telemetry?"; CLI answer updated
- [x] `packages/cli/README.md`, `packages/create-vexcms/README.md`: runtime events, `vexcms.projectId`, opt-outs
- [x] Changesets: `@vexcms/telemetry` minor, `@vexcms/cli` minor, `create-vexcms` minor, `@vexcms/next` minor, `@vexcms/core` minor

## Step 11 — Plan docs [agent]
Why: the plan still says separate Convex project and per-project north star.
Verify: `harness doctor` has no new errors.
- [x] `v0.1.0-final-sprint.md` § 5: drop "Create the telemetry receiver's production project"; § 7: "Deploy www (receiver included); route `telemetry.vexcms.dev` to www; WAF rule; send one event"
- [x] `v0.1.0-launch-plan.md` 25b and M: receiver on www; mark done items
- [x] `06-go-to-market.md` north star: distinct `deploymentId`s with ≥1 production `admin-init` day row in the trailing 7 days

## Step 12 — End-to-end and release gates [dev]
Why: needs real deployments, DNS and a legal call.
Verify: rows appear in www's dev deployment; production event lands after § 7.
- [ ] Run `vex dev --once` (ok, failed, `DO_NOT_TRACK=1`) and open apps/test's admin with `VEX_TELEMETRY_ENDPOINT` pointed at www's dev `/api/telemetry`; check the four tables
- [ ] Vercel: add `telemetry.vexcms.dev` to the www project (rewrite `/:path*` → `/api/telemetry` on that host); Firewall rate-limit rule on `/api/telemetry`
- [ ] Consent/legal review of notices, guide and privacy page ("pseudonymous" wording, legitimate-interest basis, editor hash, deletion path) before Release
- [ ] Version the packages
