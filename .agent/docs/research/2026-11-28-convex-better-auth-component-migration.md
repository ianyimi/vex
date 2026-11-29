---
status: complete
spec_id: 2026-11-28-init-existing-app
---

# Can an app migrate off `@convex-dev/better-auth` (component) to VexCMS's app-schema Better
Auth tables using Convex's own export/import, keeping every `_id`?

## Question

An existing app stores its Better Auth tables inside the `@convex-dev/better-auth` component
(`convex.config.ts` → `app.use(betterAuth)`). VexCMS stores the same tables as plain tables in the
app's own `convex/schema.ts`, written through `@vexcms/better-auth`'s `authDbApi`/
`createBetterAuthAdapter`. Can `npx convex export` + `npx convex import` move the component's data
into the app schema on the **same local deployment**, preserving every Convex `_id`, so that
`session.userId`/`account.userId` resolve, the pre-migration session token still authenticates,
password sign-in works, 2FA (TOTP) keeps working, and an app table that stores the auth user id as
a string (e.g. `myTable.authorId: "jd7a…"`) keeps resolving via `ctx.db.get`?

**Short answer: partially, and not safely by default.** `npx convex import --table <t> --replace`
(and ZIP snapshot import) *can* re-create documents with their original `_id` and
`_creationTime` — confirmed byte-for-byte below — but only when that `_id`'s internal table-number
doesn't collide with a table-number already in use by some *other*, unrelated table in the target
deployment (not necessarily an auth table — in this spike it collided with the adopter's own
pre-existing app table). When it collides, the import for that table fails outright, and the only
built-in recovery (`--replace-all`) deletes every other table not in the import — unacceptable for
an adopter who already has real data. The practical fix, documented below, is to preserve `_id`
only for `user` (the one table every other row and every app table actually references, as a
**string**, not a native Convex `Id<>`), and import every other Better Auth table *without*
preserving `_id` — which is safe because nothing looks those up by Convex id, only by their own
indexed fields (`token`, `(accountId, providerId)`, `userId`, `identifier`).

## Setup

- Node v24.9.0, macOS arm64, `convex@1.49.0`, `better-auth@1.7.18`, `@convex-dev/better-auth@0.13.0`,
  `@better-auth/api-key@1.7.18`, `@vexcms/better-auth` (repo `packages/better-auth`, linked via
  `file:` into the scratch projects, pre-built `dist/`), `@vexcms/core` (same, `file:` link).
- Two/three scratch projects, all `/tmp`, all local anonymous Convex deployments
  (`CONVEX_AGENT_MODE=anonymous npx convex dev --once --configure new --project <name>
  --dev-deployment local`), never touching the real account (`CONVEX_DEPLOYMENT=local:…`,
  `CONVEX_URL=http://127.0.0.1:32NN`):
  - `/tmp/vex-ba-migrate/component` (port 3210/3211) — component setup, migrated **in place** to
    app-schema wiring for the primary (most realistic) test.
  - `/tmp/vex-ba-migrate/app-schema` (port 3212/3213) — a second, independent fresh app-schema
    deployment, used to cross-check the per-table import path and reproduce a collision with a
    *different* pair of tables (confirms the collision mechanism is general, not a fluke of one
    deployment's history).
- `BETTER_AUTH_SECRET`/`SITE_URL` set via `npx convex env set` on each deployment; backend driven
  only with `curl` against the deployment's site URL — no Next.js server, per the component's own
  Next.js framework guide (`convex/http.ts` mounts the handler as an httpAction).
- Component harness (`convex/auth.ts`): `createClient<DataModel>(components.betterAuth)`,
  `database: authComponent.adapter(ctx)`, `emailAndPassword` + `twoFactor()` + `convex({authConfig})`
  plugins — the official quickstart pattern
  ([labs.convex.dev/better-auth/framework-guides/next](https://labs.convex.dev/better-auth/framework-guides/next)).
  One app table, `appProfile { authUserId: string, bio: string }`, simulating an adopter's own
  table that stores the auth user id as a plain string (exactly VexCMS's own `user.id`/
  `session.userId` convention — see Field differences below).
- App-schema harness (`convex/auth/db.ts`, `convex/auth/index.ts`): copied verbatim from
  `packages/create-vexcms/templates/base-nextjs/convex/auth/{db,index}.ts` — `authDbApi({ schema,
  internalMutation, internalQuery })` wired into `convex/schema.ts`, `createBetterAuthAdapter(ctx)`
  passed as `betterAuth({ database: … })`. `convex/schema.ts` hand-written to mirror exactly what
  `convex/vex.schema.ts` generates for `user`/`session`/`account`/`verification` plus a `twoFactor`
  table (VexCMS's generator would emit this automatically for `plugins: { twoFactor: true }` in
  `convex/auth/schema.ts`, per `packages/better-auth/src/pluginSchemas.generated.ts:1154-1185`,
  not hand-run here — the hand-written table matches that generated shape field-for-field).
  `convex.config.ts` is bare `defineApp()` — no `@convex-dev/better-auth` component registered,
  matching the template.
- Commands run, in order, against `/tmp/vex-ba-migrate/component` (the primary, same-deployment
  test):
  1. `curl POST /api/auth/sign-up/email` → user created.
  2. `curl POST /api/auth/sign-in/email` → session.
  3. `curl POST /api/auth/two-factor/enable` (session-authenticated) → TOTP secret + backup codes.
  4. `curl POST /api/auth/two-factor/verify-totp` (code computed from the secret in Python, RFC
     6238) → `twoFactorEnabled: true`.
  5. `npx convex run appProfile:create '{"authUserId":"<user id>","bio":"…"}'`.
  6. `npx convex export --path snap-component.zip`.
  7. Rewrote `convex/convex.config.ts` (bare `defineApp()`), `convex/schema.ts` (added
     `user`/`session`/`account`/`verification`/`twoFactor`/`jwks` tables alongside the existing
     `appProfile`), `convex/auth.ts` + new `convex/auth/db.ts` (app-schema wiring), `convex/http.ts`
     (plain `httpAction` + `auth.handler`), deleted `convex/auth.config.ts` — the running `convex
     dev` service picked up the change and logged `✔ Unmounted component betterAuth.` with no
     confirmation prompt.
  8. `npx convex import --table <t> --replace -y <exported JSONL for t>` for
     `user`, `session`, `account`, `verification`, `twoFactor` — JSONL taken directly from the
     ZIP's `_components/betterAuth/<t>/documents.jsonl`.

## Export layout

`npx convex export --path snap-component.zip` on the component deployment produced:

```
README.md
_tables/documents.jsonl                       # root-level table registry (appProfile)
appProfile/documents.jsonl
appProfile/generated_schema.jsonl
_components/
  betterAuth/
    _tables/documents.jsonl                    # {"name":"account","id":10001}
                                                #  {"name":"rateLimit","id":10002}
                                                #  {"name":"session","id":10003}
                                                #  {"name":"twoFactor","id":10004}
                                                #  {"name":"user","id":10005}
                                                #  {"name":"verification","id":10006}
                                                #  {"name":"jwks","id":10007}
    account/documents.jsonl
    jwks/documents.jsonl
    rateLimit/documents.jsonl                  # empty — adapter doesn't populate it
    session/documents.jsonl
    twoFactor/documents.jsonl
    user/documents.jsonl
    verification/documents.jsonl
```

Every component table lives under `_components/<componentName>/<table>/documents.jsonl`, each with
its own `_id`/`_creationTime`, identical row shape to a root table's export. Each component
instance has its own internal table-number range (`_tables/documents.jsonl` inside the component,
here `10001`–`10007`) — **a separate numbering space from the root tables' own range**, which is
exactly why collisions are possible: a root table and a component table can independently be
assigned the same internal number, and Convex's import validates the number embedded in each row's
`_id`, not the table's human name.

Sample rows (component export, before migration):

```json
// user/documents.jsonl
{"_id":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","email":"migrate-test@example.com","name":"Migrate Test","twoFactorEnabled":true,"createdAt":1795913513576,"updatedAt":1795913552107,"emailVerified":false}
// session/documents.jsonl (2 rows)
{"_id":"jd7a780h1t18a2j79nh71fmbwh8k4tm2","userId":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","token":"zEZrAe64JHRrBmjR5bTETgAug4sxWVda", …}
{"_id":"jd7dnhy7q4xz8agwp39sjf53w58k5nqy","userId":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","token":"35iOoRi6jebaOhWoYAgWMDqQSNoMhIhq", …}
// account/documents.jsonl
{"_id":"j5779mm9f79ean8v92ace27n118k4yb3","accountId":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","providerId":"credential","password":"eb319241…", …}
// twoFactor/documents.jsonl
{"_id":"jh7cn55ebtgg58tvyk26fve5g18k5gee","userId":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","secret":"a95954e5…","verified":true, …}
// appProfile/documents.jsonl (root table)
{"_id":"j5759pf8n9gkfyq71xpy81qvqx8k5ejv","authUserId":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz","bio":"migrated test profile"}
```

Confirms the component adapter uses Convex's own `_id` as Better Auth's `id` — the sign-up response
(`{"user":{"id":"jn7a30fdy2sxpe349jbzg2hxm98k4mrz", …}}`) is byte-identical to the exported `user`
row's `_id`. Every `userId` field on every other table (`session`, `account`, `twoFactor`,
`appProfile.authUserId`) is a **plain string copy of `user._id`** — Better Auth's db adapter layer
never declares these as native Convex `v.id("user")` references, so Convex's own
referential-integrity checks never see them; the only thing keeping them "pointing" at the right
document is that literal string staying correct.

## Import attempts

### Attempt 1 — same-deployment migration, preserving `_id` on every table

Command, per table, after rewiring `convex.config.ts`/`schema.ts`/`auth.ts`/`http.ts` to the
app-schema pattern on the same deployment (port 3211):

```
npx convex import --table user         --replace -y _components/betterAuth/user/documents.jsonl
npx convex import --table session      --replace -y _components/betterAuth/session/documents.jsonl
npx convex import --table account      --replace -y _components/betterAuth/account/documents.jsonl
npx convex import --table verification --replace -y _components/betterAuth/verification/documents.jsonl
npx convex import --table twoFactor    --replace -y _components/betterAuth/twoFactor/documents.jsonl
```

Observed: `user`, `session`, `verification`, `twoFactor` all succeeded, and a follow-up
`npx convex export` showed every imported row's `_id`/`_creationTime` **byte-identical** to the
pre-migration export. `account` failed:

```
✖ Importing data from ".../account/documents.jsonl" to table "account" failed
Hit an error while importing:
New table `account` has IDs that conflict with existing table `appProfile`.
To delete all existing tables, import with `npx convex import --replace-all`.
```

`appProfile` is the adopter's own, pre-existing app table (not Better Auth's) — it happened to have
claimed the same internal table-number that the component had internally assigned to `account`.
This is the central risk: **any** table already in the deployment, auth-related or not, can collide
with **any** table being migrated in, and the failure is a hard stop for that whole table, not a
partial/best-effort import.

### Attempt 2 — independent fresh deployment, same symptom with a different table pair

On the second scratch deployment (`/tmp/vex-ba-migrate/app-schema`, which had never run the
component), importing the *same* exported component JSONL succeeded for `user`/`session`/
`account`/`verification`/`twoFactor` (again byte-identical `_id`s), but then:

```
npx convex import --table appProfile --replace -y appProfile/documents.jsonl
✖ New table `appProfile` has IDs that conflict with existing table `account`.
```

Confirms the collision isn't specific to one deployment's table-creation history — small/fresh
deployments reuse low internal table numbers readily, so collisions between *unrelated* tables
across *different* exports are a generic, expected risk, not an artifact of this one test.

### Attempt 3 — ZIP snapshot import, renamed paths

Repackaged the exported `_components/betterAuth/{user,session,account,verification,twoFactor}`
directories as root-level ZIP entries (`user/documents.jsonl`, etc., no `_components/` prefix) and
ran `npx convex import snap.zip --replace -y` against the same migrated (port 3211) deployment:

```
Import change summary:
table        | create | delete |
account      | 1      | 0 of 0 |
session      | 2      | 2 of 2 |
twoFactor    | 1      | 1 of 1 |
user         | 1      | 1 of 1 |
verification | 2      | 2 of 2 |
✖ Importing data from "renamed-snap.zip" failed
Hit an error while importing:
New table `account` has IDs that conflict with existing table `appProfile`.
```

**Worse than per-table import**: ZIP import is atomic across every table in the archive ("Data
import creates and replaces tables atomically", per the docs) — the single `account` collision
rolled back `user`/`session`/`verification`/`twoFactor` too, which the per-table attempt did not.
Per-table `--table X --replace` is strictly the better primitive for this migration: a collision on
one table doesn't block the others.

### Attempt 4 — the fix: don't preserve `_id` except on `user`

Stripped `_id`/`_creationTime` from the `account` JSONL (`jq 'del(._id, ._creationTime)'`) and
re-ran:

```
npx convex import --table account --replace -y account-no-id.jsonl
✔ Added 1 documents to table "account".
```

No collision possible — Convex assigns a fresh id, and since nothing references `account._id` from
anywhere (Better Auth looks accounts up by `(accountId, providerId)` or `userId`, never by Convex
id), this is functionally equivalent to preserving it, confirmed below.

## Functional verification (post-migration, same deployment)

| Check | Command | Result |
|---|---|---|
| Pre-migration session token still authenticates | `curl -b <pre-migration cookie jar> GET /api/auth/get-session` | **Pass** — returns the exact session (`id` = preserved `_id`) and user, including `twoFactorEnabled: true`, with zero re-login. |
| Password verifies | `curl -X POST /api/auth/sign-in/email` with the original password, after `account` re-imported without `_id` | **Pass** — `200`, `{"twoFactorRedirect":true,"twoFactorMethods":["totp"]}` (password hash compared correctly against the migrated `account.password`). |
| TOTP secret survives and verifies | `curl -X POST /api/auth/two-factor/verify-totp` using the **pre-migration session cookie** (authenticated path, not the sign-in-redirect path — see caveat below) with a freshly-computed RFC 6238 code from the secret returned by `get-totp-uri` | **Pass** — `200`, code accepted; `get-totp-uri` returned the byte-identical secret from before migration. |
| `session.userId`/`account.userId` resolve | `ctx.db.get("user", session.userId)` implicitly exercised by every `get-session`/sign-in call above succeeding | **Pass** — all succeeded, meaning the string `userId` on every migrated row still resolves to the preserved `user._id`. |
| App table's stored user id resolves | `npx convex run appProfile:getByAuthUserId '{"authUserId":"<preserved id>"}'` | **Pass** — returns the row; `ctx.db.get` on a user-id-shaped string import still normalizes and resolves. |

**Caveat — not fully verified**: the *sign-in-redirect* 2FA flow (`POST /api/auth/sign-in/email` →
`{"twoFactorRedirect":true}` → `POST /api/auth/two-factor/verify-totp` using the short-lived
`better-auth.two_factor` cookie, rather than an authenticated session) returned
`401 INVALID_TWO_FACTOR_COOKIE` in this harness on *both* the migrated deployment and a completely
fresh, never-migrated app-schema deployment seeded the same way — i.e. it reproduces independent of
migration, pointing at a harness/config gap (possibly a missing Better Auth option specific to the
sign-in-cookie code path) rather than a migration-caused regression. The *data* this path depends on
(`twoFactor.secret`, verified via the session-authenticated `verify-totp` call above, and the
`verification` rows Better Auth writes at sign-in time, observed intact via a debug query) is
confirmed intact; only the specific cookie round trip in this minimal spike is unresolved. A real
guide implementation should re-test this exact flow with the full template wiring (`nextCookies()`,
`convex()` plugin, real `trustedOrigins`) before claiming it works end-to-end.

## Verdict per data class

| Data class | `_id` preservable? | Required for correctness? | Verdict |
|---|---|---|---|
| `user._id` | Yes, when no table-number collision | **Yes** — every other table's `userId` and every app table's stored user id are plain strings copied from it | Preserve via `--table user --replace`; **erratum (spike 2, see below): treat the collision risk as near-certain, not low-probability, for any app with more than a handful of its own tables** — accept it only if the adopter has very few app tables, otherwise plan to remap from the start. |
| `session._id` | Yes (tested) | No — sessions are looked up by `token`, never by Convex id | Safe to preserve OR drop; preserving changes nothing observable. |
| `account._id` | Yes, until it collided with an unrelated app table here | No — accounts are looked up by `(accountId, providerId)`/`userId` | **Don't** preserve — strip `_id`/`_creationTime` before import to make the table immune to collisions. |
| `verification._id` | Yes (tested) | No — looked up by `identifier` | Safe to preserve OR drop. |
| `twoFactor._id` | Yes (tested) | No — looked up by `userId` | Safe to preserve OR drop; secret/backupCodes content verified intact and functional either way. |
| `jwks` | Not exercised (`[INFERENCE]`, grounded in the component's schema and the `convex()` plugin's JWT-signing use) | No — JWKS rows are selected by "current key" semantics, not by id | Expect the same pattern as `account`/`twoFactor`: strip `_id`, import by value. |
| `rateLimit` | Not exercised — table was empty in the export | No | Skip; the Convex adapter doesn't appear to populate it in this setup. |
| App tables storing the auth user id as a string (`appProfile.authUserId`) | N/A (app's own table, untouched by the auth migration) | **Yes**, but only depends on `user._id` being preserved | **Pass** — confirmed resolving via `ctx.db.get`/index lookup after migration, because `user._id` was preserved. |

> **Erratum, added after spike 2:** this spike's "low probability" framing for the `user._id`
> collision was wrong. Spike 2 recorded the actual internal table numbers for an app with six of
> its own pre-existing tables plus the component's seven: **six of the component's seven tables
> collided with a root table** (only `jwks` didn't). Component table numbers restart at 1 the same
> way root table numbers do — any app with roughly as many of its own tables as the component has
> (seven, or more once `apiKey`/other plugins are added) will see the *majority* of its tables
> collide, not a rare one. See "Spike 2 — always-remap path" below for the numbers and the
> always-remap path this motivates.

## Recommended path (for the guide)

On the **same** local/prod deployment (never a fresh one — the whole point is adopting into the
existing app):

1. `npx convex export --path pre-migration.zip` (full backup first, for rollback).
2. Unzip; keep only `_components/betterAuth/{user,session,account,verification,twoFactor,jwks}/documents.jsonl`
   (drop `rateLimit`, empty in practice).
3. Edit `convex.config.ts` (remove `app.use(betterAuth)`), replace `convex/auth.ts`/`http.ts` with
   VexCMS's app-schema wiring (`convex/auth/db.ts` + `authDbApi`, `convex/auth/index.ts` +
   `createBetterAuthAdapter`), add the matching tables to `convex/schema.ts` (plugins the adopter
   actually uses — see Field differences). Push (`npx convex dev --once` or `vex dev`).
4. `npx convex import --table user --replace -y user/documents.jsonl` — **preserve `_id` here**.
   If this fails with an id-conflict error, there is no automated recovery: the adopter must accept
   new user ids and is responsible for updating any of their own tables that stored the old id
   (a one-off script using the id mapping from the two exports' `user` rows, keyed by `email`).
5. For every other table (`session`, `account`, `verification`, `twoFactor`, `jwks`): strip `_id`
   and `_creationTime` from each JSONL row first (e.g. `jq -c 'del(._id, ._creationTime)' t.jsonl >
   t.clean.jsonl`), then `npx convex import --table <t> --replace -y t.clean.jsonl`. This can never
   collide, and loses nothing observable (verified above for `session`/`account`/`verification`/
   `twoFactor`; inferred for `jwks`).
6. Verify: existing session cookies still authenticate (`/api/auth/get-session`), password sign-in
   succeeds, and any app table that stored the old auth user id still resolves via `ctx.db.get`.

This is **not** a fully safe, fully automatable path — step 4 has a real (if generally low)
failure mode specific to the one table that matters, with no supported recovery short of accepting
new ids. The guide should present it as "this usually works; back up first, and have a plan for
remapping user ids if the one risky step fails" rather than as a guaranteed, push-button migration.

## Field differences needing transformation

These were **not exercised empirically** in the spike (`[INFERENCE]`, grounded in reading the
template source in this repo, not in a test run) because the minimal harness only enabled
`emailAndPassword` + `twoFactor`, while VexCMS's real template (`packages/create-vexcms/templates/
base-nextjs/convex/auth/schema.ts`) always enables `admin`, `anonymous`, `apiKey`, `convex`, and
requires a `roles` field:

- **`roles` (required `string[]`)** — VexCMS's `user.additionalFields.roles` has no equivalent in
  the component's default `user` schema. `convex/schema.ts`'s `user` table defines `roles` as
  non-optional, so `npx convex import` will reject any `user` row missing it (Convex validates
  imported documents against the live schema). Every row in the stripped/edited JSONL needs a
  synthesized `roles: ["user"]` (or `["admin"]` for whichever account the adopter wants promoted)
  added before import.
- **Admin plugin fields (`role`, `banned`, `banReason`, `banExpires`)** — present on VexCMS's
  generated `user` table (`convex/vex.schema.ts`) because the template's `createPlugins()` includes
  `admin({...})`. If the source app used the component's `admin()` plugin too, these already exist
  on the exported rows and carry over as-is (optional fields, no transformation needed). If the
  source app didn't use `admin()`, these fields simply won't exist on the import rows, which is
  fine since they're `v.optional(...)` on both sides.
- **Anonymous plugin's `userId` field** — Better Auth's `anonymous` plugin stores its own
  `userId` string column on `user` (unrelated to the Convex `_id` discussion above — it's a
  provider-linking field). Carries over unchanged if present; irrelevant if the source app didn't
  use the plugin.
- **`apikey` table** — not exercised; same pattern as `jwks`/`account` expected (looked up by key
  hash, not by Convex id) if the source app used `@better-auth/api-key`.
- **Organization plugin tables (`organization`, `team`, `teamMember`, `member`, `invitation`)** —
  out of scope for this spike (not enabled in either harness), but by the same `userId`-is-a-string
  pattern documented above, any table that stores an `organizationId`/`teamId` string would need
  that table's `_id` preserved the same way `user._id` needs to be — i.e. this migration's "only
  `user` needs `_id` preservation" rule generalizes to "every table some *other* table references by
  a string id column needs its `_id` preserved; every table referenced only by its own indexed
  fields does not."

## Open risks

- **The one real failure mode (`user` id collision) is invisible and uncontrollable before running
  the import.** There's no `npx convex` command to preview or reserve a table-number range; the
  adopter finds out only when the import fails. The guide must say this plainly and recommend a
  full `npx convex export` backup immediately before the migration step.
- **`--replace-all` is not a viable recovery** — it deletes every table not present in the import
  and clears every schema table not mentioned, which would destroy the adopter's actual app data.
  Never suggest it in the guide except as a description of what *not* to reach for.
- **The sign-in-redirect 2FA cookie flow was not confirmed working end-to-end** in this harness
  (see caveat above) — it reproduced identically on a non-migrated control deployment, so it is
  very unlikely to be a migration regression, but the guide/implementation should re-verify this
  specific flow with the full template wiring before publishing it as confirmed-working.
- **`jwks`, `rateLimit`, `apikey`, and every organization-plugin table are untested** — the spike's
  time box only covered the four core tables plus `twoFactor`. Their field shapes and
  referenced-by-string-id status should be double-checked against `packages/better-auth/src/
  pluginSchemas.generated.ts` before the guide asserts anything about them beyond the
  `[INFERENCE]` notes above.
- **Convex id format is undocumented beyond "must match Convex's ID format"** — this spike reverse-
  engineered the table-number-collision behavior empirically; Convex could change this internal
  encoding in a future release without it being a documented breaking change, since the import
  docs never promise cross-table/cross-deployment id portability outside the backup/restore case.
  The guide's claims here are time-bound to Convex CLI/backend versions used in this spike (the
  local deployment reported `convex@1.49.0`, with `1.51.0` available but not tested).

## Spike 2 — always-remap path

**Question:** given spike 1's open erratum (table-number collisions are near-certain, not rare),
does an ALWAYS-REMAP migration — never attempting to preserve any Better Auth `_id`, always
staging imported rows and rewriting every `userId`-shaped column via an explicit old→new id map —
work end to end with VexCMS's **full** template auth wiring (not the spike 1's minimal harness):
`admin`/`anonymous`/`apiKey`/`convex`/`twoFactor` plugins, `nextCookies()`, real `trustedOrigins`,
a `roles` field required on every `user` row, an app with more own tables than the component has?

**Short answer: yes, with two migration-script fixes this spike had to discover the hard way (a
`null`→`v.optional` mismatch on `twoFactor.lockedUntil`, and remapping `account.accountId` — not
just `account.userId` — for the credential provider), plus one harness gotcha (keep the same
`cookiePrefix`, or old browser cookies are silently orphaned even though the session data migrated
correctly). Every functional check passed except the sign-in-redirect 2FA cookie flow, which fails
— confirmed independent of migration — specifically with `@vexcms/better-auth`'s adapter, while
the same flow works fine through the official `@convex-dev/better-auth` component adapter.**

### Setup

- Same constraints as spike 1: `/tmp/vex-ba-migrate/spike2`, local anonymous Convex deployment
  (`CONVEX_AGENT_MODE=anonymous npx convex dev --configure new --project vex-ba-migrate-spike2
  --dev-deployment local`, port 3210/3211), `convex@1.49.0`, `better-auth@1.7.18`,
  `@convex-dev/better-auth@0.13.0`, `@better-auth/api-key@1.7.18`, `@vexcms/better-auth` and
  `@vexcms/core` linked via `file:` from this repo's `packages/`.
- **Phase 1 — app tables only, pushed before any auth component exists**, to make table-number
  collisions realistic rather than contrived: `categories`, `tags`, `settings`, `comments`,
  `profiles { authUserId: string, bio }`, `posts { title, authorId: string }` — six tables, two of
  which store the Better Auth user id as a plain string column, exactly VexCMS's own convention.
  Pushed and seeded (one document each) so the table numbers were real, then exported to record
  them.
- **Phase 2 — component added** (`convex.config.ts`: `app.use(betterAuth)`), wired per the
  official quickstart: `createClient<DataModel>(components.betterAuth)`,
  `database: authComponent.adapter(ctx)`, `emailAndPassword` + `twoFactor()` +
  `convex({ authConfig })` plugins, `authComponent.registerRoutes(http, createAuth)`. Two users
  signed up (`alice@example.com`, `bob@example.com`), Alice's TOTP 2FA enabled and verified
  (RFC 6238 code computed locally in Python — no `pyotp` available in this sandbox), both app
  tables populated with real rows pointing at both users' ids, full backup exported
  (`npx convex export --path pre-migration.zip`).
- **Phase 3 — rewired to VexCMS's full template wiring**, copied from the resolved default
  scaffold at `/tmp/vexref/default` (`packages/create-vexcms/templates/base-nextjs`'s rendered
  output): `convex/auth/schema.ts` (client-safe config, `user.additionalFields.roles` required
  `string[]`, `plugins: { admin, anonymous, apiKey, convex, twoFactor: true }` — `twoFactor` added
  for this spike, not in the template by default), `convex/auth/plugins.ts` (`admin()`,
  `anonymous()`, `apiKey()`, `twoFactor()`, `convex({ authConfig })`, `nextCookies()` last),
  `convex/auth/options.ts`, `convex/auth/index.ts` (`createBetterAuthAdapter(ctx)`),
  `convex/auth/db.ts` (`authDbApi({ schema, internalQuery, internalMutation })`), `convex/http.ts`
  (plain `httpAction` + `auth.handler`, matching the template exactly). `convex/schema.ts` rewired
  to the app-schema tables (`user`/`session`/`account`/`verification`/`twoFactor`/`apikey`/`jwks`,
  hand-mirrored field-for-field from `convex/vex.schema.ts` + the `twoFactor` plugin's generated
  shape in `packages/better-auth/src/pluginSchemas.generated.ts:1154-1209`) plus six
  `migration_betterAuth_<table>: defineTable(v.any())` staging tables. `convex.config.ts` back to
  bare `defineApp()`. The running `convex dev` picked this up live: `✔ Unmounted component
  betterAuth.` with no prompt, same as spike 1.
- A `debug:whoAmI` query (`ctx.auth.getUserIdentity()`) and `debug:getProfileByAuthUserId`
  (`ctx.db.get` on the string-typed `authUserId` column) were added for the functional checks
  below, and removed afterward along with the migration script itself (see Cleanup).

### Table-number evidence (quantifying the collision risk)

`npx convex export` on the phase-1 (six-table, no auth yet) deployment:

```
// root _tables/documents.jsonl
{"name":"categories","id":10001}
{"name":"comments","id":10002}
{"name":"posts","id":10003}
{"name":"profiles","id":10004}
{"name":"settings","id":10005}
{"name":"tags","id":10006}
```

Then, after adding the component (phase 2), `_components/betterAuth/_tables/documents.jsonl`:

```
{"name":"account","id":10001}
{"name":"rateLimit","id":10002}
{"name":"session","id":10003}
{"name":"twoFactor","id":10004}
{"name":"user","id":10005}
{"name":"verification","id":10006}
{"name":"jwks","id":10007}
```

**Every single component table number collides with a root table number except `jwks`** —
component table numbering restarts at 10001 independently of the root tables' own numbering, the
same way spike 1 found for one accidental collision. With six app tables already claiming
10001–10006, six of the component's seven internal table numbers (`account`, `rateLimit`,
`session`, `twoFactor`, `user`, `verification`) land on exactly those same numbers. This is not an
edge case: **any app with roughly as many of its own tables as the component has internal tables
(seven here; more with `apiKey`/other plugins) will see most of its component tables collide**,
confirming spike 1's erratum above. This spike never attempted `--table X --replace` against this
deployment at all — it went straight to the always-remap path.

### Migration

1. **Backup.** `npx convex export --path pre-migration.zip` on the still-component deployment.
2. **Rewire** `convex.config.ts`, `convex/schema.ts` (+ the six staging tables, `migration_betterAuth_user`
   additionally `.index("by_legacyId", ["legacyId"])` for O(1) lookups during remap rather than a
   full scan per row), `convex/auth/*`, `convex/http.ts` as described in Setup. Push.
3. **Stage every Better Auth table**, `_id`/`_creationTime` stripped and the old `_id` kept only as
   `legacyId` (never trusted as a real target id, unlike spike 1's `user`-preservation attempt):
   ```bash
   for t in user session account verification twoFactor jwks; do
     jq -c '. + {legacyId: ._id} | del(._id, ._creationTime)' \
       "_components/betterAuth/$t/documents.jsonl" > "staging/$t.jsonl"
     npx convex import --table "migration_betterAuth_$t" --replace -y "staging/$t.jsonl"
   done
   ```
   All six imports succeeded on the first try — staging tables are brand new, so there is nothing
   for their table numbers to collide with.
4. **Run the migration script** (full source below) in order: `migrateUsersBatch` (builds the
   id map, promotes one email to admin), `migrateReferencingTableBatch` for `session`/`account`/
   `twoFactor` (rewrites `userId`, and `accountId` for the credential provider), `migratePassthroughTableBatch`
   for `verification`/`jwks` (copied through unchanged), then `migrateAppTableColumnBatch` for
   `{table: "profiles", column: "authUserId"}` and `{table: "posts", column: "authorId"}`.
5. **Clean up**: `deleteStagingBatch` per staging table until empty, then remove the six
   `migration_betterAuth_*` lines from `schema.ts` and push again.

#### The migration script (`convex/migrate.ts`, deleted after use)

```typescript
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { Id, TableNames } from "./_generated/dataModel";

/**
 * Always-remap Better Auth migration: every component table number collided
 * with a pre-existing app table number in this spike (see the research
 * doc's table-number evidence), so no table ever attempts to preserve its
 * original `_id`. Everything lands in a `migration_betterAuth_<table>`
 * staging table first (plain `v.any()` docs, old `_id` kept only as
 * `legacyId`), then these batched, idempotent mutations copy staging rows
 * into the real tables, rewriting every `userId`-shaped string column along
 * the way using an old -> new user id map built from `migration_betterAuth_user`.
 *
 * Call each step repeatedly (e.g. from a loop in `npx convex run`) passing
 * the returned `cursor` back in, until `isDone`. Safe to re-run: every
 * staging row is marked `migrated: true` (with the resulting `newId`) after
 * it is copied, and already-migrated rows are skipped without re-inserting.
 */

const BATCH_SIZE = 200;

/**
 * Convex's own export writes an explicit `null` for an unset optional field
 * (seen on `twoFactor.lockedUntil` in this spike), but `v.optional(...)`
 * only accepts the value or `undefined`, never `null` -- strip nulled keys
 * before inserting an otherwise-untouched staging row.
 */
const dropNullValues = (doc: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(doc).filter(([, value]) => value !== null));

// --- Step 1: user ------------------------------------------------------

export const migrateUsersBatch = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    numItems: v.optional(v.number()),
    /** Email of the migrated user to promote to admin (`roles: [..., "admin"]`). */
    promoteEmail: v.optional(v.string()),
  },
  handler: async (ctx, { cursor, numItems, promoteEmail }) => {
    const page = await ctx.db
      .query("migration_betterAuth_user")
      .paginate({ cursor: cursor ?? null, numItems: numItems ?? BATCH_SIZE });

    let migrated = 0;
    for (const row of page.page) {
      if (row.migrated) continue;
      const { legacyId, migrated: _m, newId: _n, ...doc } = row as Record<string, unknown>;
      const roles = doc.email === promoteEmail ? ["user", "admin"] : ["user"];
      const newId = await ctx.db.insert("user", {
        name: doc.name as string,
        email: doc.email as string,
        emailVerified: doc.emailVerified as boolean,
        image: doc.image as string | undefined,
        createdAt: doc.createdAt as number,
        updatedAt: doc.updatedAt as number,
        twoFactorEnabled: doc.twoFactorEnabled as boolean | undefined,
        userId: doc.userId as string | undefined,
        role: doc.role as string | undefined,
        banned: doc.banned as boolean | undefined,
        banReason: doc.banReason as string | undefined,
        banExpires: doc.banExpires as number | undefined,
        isAnonymous: doc.isAnonymous as boolean | undefined,
        roles,
      });
      await ctx.db.patch(row._id, { migrated: true, newId });
      migrated++;
    }

    return { cursor: page.continueCursor, isDone: page.isDone, migrated };
  },
});

// --- Step 2: tables that reference user by a string `userId` column ----
// (session, account, twoFactor)

const REFERENCING_TABLE_SPECS: Record<string, { target: "session" | "account" | "twoFactor" }> = {
  migration_betterAuth_session: { target: "session" },
  migration_betterAuth_account: { target: "account" },
  migration_betterAuth_twoFactor: { target: "twoFactor" },
};

export const migrateReferencingTableBatch = internalMutation({
  args: {
    stagingTable: v.union(
      v.literal("migration_betterAuth_session"),
      v.literal("migration_betterAuth_account"),
      v.literal("migration_betterAuth_twoFactor"),
    ),
    cursor: v.optional(v.string()),
    numItems: v.optional(v.number()),
  },
  handler: async (ctx, { stagingTable, cursor, numItems }) => {
    const spec = REFERENCING_TABLE_SPECS[stagingTable];
    const page = await ctx.db
      .query(stagingTable)
      .paginate({ cursor: cursor ?? null, numItems: numItems ?? BATCH_SIZE });

    let migrated = 0;
    for (const row of page.page) {
      if (row.migrated) continue;
      const { legacyId, migrated: _m, newId: _n, userId, _id, _creationTime, ...rest } = row as Record<string, unknown>;
      const mappedUser = await ctx.db
        .query("migration_betterAuth_user")
        .withIndex("by_legacyId", (q) => q.eq("legacyId", userId as string))
        .unique();
      if (!mappedUser?.newId) {
        throw new Error(
          `${stagingTable}: no migrated user found for legacy userId "${userId as string}" (legacyId "${legacyId as string}"). Run migrateUsersBatch to completion first.`,
        );
      }
      // Better Auth's own email/password sign-in looks an `account` row up
      // by `accountId === user.id` for `providerId === "credential"` (see
      // better-auth's `sign-in.mjs`, `credentialAccount = ... .find(a =>
      // a.providerId === "credential" && a.accountId === user.id)`) --
      // `accountId` is the *provider's own* external user id for every
      // other provider (GitHub's user id, etc.), so only the credential
      // row's `accountId` doubles as our own user id and needs the same
      // remap as `userId`.
      const cleaned = dropNullValues(rest);
      if (stagingTable === "migration_betterAuth_account" && cleaned.providerId === "credential") {
        cleaned.accountId = mappedUser.newId;
      }
      const newId = await ctx.db.insert(spec.target, {
        ...cleaned,
        userId: mappedUser.newId,
      });
      await ctx.db.patch(row._id, { migrated: true, newId });
      migrated++;
    }

    return { cursor: page.continueCursor, isDone: page.isDone, migrated };
  },
});

// --- Step 3: tables with no user-id column (verification, jwks) --------
// copied through unchanged, just staged -> real table.

const PASSTHROUGH_TABLE_SPECS: Record<string, { target: "verification" | "jwks" }> = {
  migration_betterAuth_verification: { target: "verification" },
  migration_betterAuth_jwks: { target: "jwks" },
};

export const migratePassthroughTableBatch = internalMutation({
  args: {
    stagingTable: v.union(v.literal("migration_betterAuth_verification"), v.literal("migration_betterAuth_jwks")),
    cursor: v.optional(v.string()),
    numItems: v.optional(v.number()),
  },
  handler: async (ctx, { stagingTable, cursor, numItems }) => {
    const spec = PASSTHROUGH_TABLE_SPECS[stagingTable];
    const page = await ctx.db
      .query(stagingTable)
      .paginate({ cursor: cursor ?? null, numItems: numItems ?? BATCH_SIZE });

    let migrated = 0;
    for (const row of page.page) {
      if (row.migrated) continue;
      const { legacyId, migrated: _m, newId: _n, _id, _creationTime, ...rest } = row as Record<string, unknown>;
      const newId = await ctx.db.insert(spec.target, dropNullValues(rest));
      await ctx.db.patch(row._id, { migrated: true, newId });
      migrated++;
    }

    return { cursor: page.continueCursor, isDone: page.isDone, migrated };
  },
});

// --- Step 4: rewrite the app's own string columns that store the old ---
// Better Auth user id (generic: {table, column} pairs given by the caller).

export const migrateAppTableColumnBatch = internalMutation({
  args: {
    table: v.string(),
    column: v.string(),
    cursor: v.optional(v.string()),
    numItems: v.optional(v.number()),
  },
  handler: async (ctx, { table, column, cursor, numItems }) => {
    // `table` is an arbitrary runtime string the caller supplies (e.g.
    // "profiles", "posts"); narrowed to the generated table-name domain
    // type. Convex itself rejects an unknown table name at the `.query`
    // call below, so this cast can't hide a real mismatch.
    const page = await ctx.db
      .query(table as TableNames)
      .paginate({ cursor: cursor ?? null, numItems: numItems ?? BATCH_SIZE });

    let rewritten = 0;
    for (const row of page.page as Array<Record<string, unknown>>) {
      const oldValue = row[column];
      if (typeof oldValue !== "string") continue;
      const mappedUser = await ctx.db
        .query("migration_betterAuth_user")
        .withIndex("by_legacyId", (q) => q.eq("legacyId", oldValue))
        .unique();
      if (!mappedUser?.newId) continue; // not a migrated-user id (or already rewritten) -- leave it
      await ctx.db.patch(row._id as Id<TableNames>, { [column]: mappedUser.newId });
      rewritten++;
    }

    return { cursor: page.continueCursor, isDone: page.isDone, rewritten };
  },
});

// --- Step 5: cleanup -----------------------------------------------------

const ALL_STAGING_TABLES = [
  "migration_betterAuth_user",
  "migration_betterAuth_session",
  "migration_betterAuth_account",
  "migration_betterAuth_verification",
  "migration_betterAuth_twoFactor",
  "migration_betterAuth_jwks",
] as const;

export const deleteStagingBatch = internalMutation({
  args: {
    table: v.union(...ALL_STAGING_TABLES.map((t) => v.literal(t))),
    numItems: v.optional(v.number()),
  },
  handler: async (ctx, { table, numItems }) => {
    const page = await ctx.db.query(table).take(numItems ?? BATCH_SIZE);
    for (const row of page) {
      await ctx.db.delete(row._id);
    }
    return { deleted: page.length, isDone: page.length === 0 };
  },
});
```

### Exact command sequence run

```bash
# phase 1
CONVEX_AGENT_MODE=anonymous npx convex dev --once --configure new \
  --project vex-ba-migrate-spike2 --dev-deployment local
npx convex run seed:seedAppTables '{}'
npx convex export --path pre-component.zip   # table-number evidence

# phase 2 (component added, convex dev live-reloads)
npx convex env set SITE_URL http://127.0.0.1:3211
npx convex env set BETTER_AUTH_SECRET "$(openssl rand -hex 32)"
curl -X POST :3211/api/auth/sign-up/email -d '{"email":"alice@example.com",...}'
curl -X POST :3211/api/auth/sign-up/email -d '{"email":"bob@example.com",...}'
curl -X POST :3211/api/auth/two-factor/enable   -b alice.cookies -d '{"password":...}'
curl -X POST :3211/api/auth/two-factor/verify-totp -b alice.cookies -d '{"code":"<totp>"}'
npx convex run seed:seedUserReferences '{"aliceId":"...","bobId":"..."}'
npx convex export --path pre-migration.zip   # full backup

# phase 3 (schema/auth files rewired to app-schema, convex dev live-reloads,
# logs "✔ Unmounted component betterAuth.")
for t in user session account verification twoFactor jwks; do
  jq -c '. + {legacyId: ._id} | del(._id, ._creationTime)' \
    "_components/betterAuth/$t/documents.jsonl" > "staging/$t.jsonl"
  npx convex import --table "migration_betterAuth_$t" --replace -y "staging/$t.jsonl"
done

npx convex run migrate:migrateUsersBatch '{"promoteEmail":"alice@example.com"}'
npx convex run migrate:migrateReferencingTableBatch '{"stagingTable":"migration_betterAuth_session"}'
npx convex run migrate:migrateReferencingTableBatch '{"stagingTable":"migration_betterAuth_account"}'
npx convex run migrate:migrateReferencingTableBatch '{"stagingTable":"migration_betterAuth_twoFactor"}'
npx convex run migrate:migratePassthroughTableBatch '{"stagingTable":"migration_betterAuth_verification"}'
npx convex run migrate:migratePassthroughTableBatch '{"stagingTable":"migration_betterAuth_jwks"}'
npx convex run migrate:migrateAppTableColumnBatch '{"table":"profiles","column":"authUserId"}'
npx convex run migrate:migrateAppTableColumnBatch '{"table":"posts","column":"authorId"}'

# per-table loop until isDone, then remove migration_betterAuth_* from schema.ts and push
npx convex run migrate:deleteStagingBatch '{"table":"migration_betterAuth_user"}'
# ...repeat per staging table...
```

### Two bugs this spike's script hit (and fixed) before it worked

1. **`v.optional(v.number())` rejects the `null` Convex's own export writes for an unset field.**
   `twoFactor.lockedUntil` exported as `"lockedUntil":null`; `ctx.db.insert("twoFactor", {...})`
   failed with `Value does not match validator. Path: .lockedUntil. Validator: v.float64()`. Fixed
   by `dropNullValues()` before every insert from staged data — **general advice for the guide**:
   strip `null` values from any re-imported optional field, not just the ones this spike happened
   to populate.
2. **Password sign-in failed after migration (`INVALID_EMAIL_OR_PASSWORD`) even though the
   password hash and `userId` were both migrated correctly.** Root cause: Better Auth's own
   email/password sign-in finds the account row by `account.providerId === "credential" &&
   account.accountId === user.id` (`better-auth/dist/api/routes/sign-in.mjs:318`), not by
   `account.userId`. This spike's first migration pass only remapped `account.userId`, leaving
   `account.accountId` pointing at the *old* user id — invisible in every other check (the account
   row still resolved fine via `userId`-based queries) and only surfaced on an actual sign-in
   attempt. Fixed by remapping `accountId` too, but **only** when `providerId === "credential"` —
   for every other provider (GitHub, Google, ...) `accountId` is the *provider's own* external
   user id, unrelated to our Convex user id, and must not be touched.

### A harness gotcha this spike hit (not a script bug, but a real risk)

The first version of this spike's app-schema `authOptions` set `advanced: { cookiePrefix: "spike2" }`
(an arbitrary value, unrelated to the component side, which used Better Auth's unset default,
`"better-auth"`). With that mismatch, the browser's existing `better-auth.session_token` cookie no
longer matched the cookie name the app-schema side read (`spike2.session_token`) — `get-session`
with the *exact same session token value* came back `null`, even though the session document
itself had migrated perfectly (confirmed by sending the same token under the `spike2.*` name
manually). Reverting to no `cookiePrefix` override (matching the component's default) fixed it
immediately. **This is not a migration-mechanics problem, it's a configuration-matching one** — the
guide must say explicitly: *whatever `cookiePrefix` (or custom cookie name) the pre-migration
component used, the post-migration app-schema options must set the same one*, or every signed-in
user is silently logged out on their next request even though no data was lost.

### Functional verification (post-migration, same deployment)

| Check | Command | Result |
|---|---|---|
| Old session cookie still authenticates | `curl -b <pre-migration Alice cookie jar> GET /api/auth/get-session` (cookie prefix matched, see above) | **Pass** — returns the session with the new user id (`kd7cb8788h...` in place of the old `jn76hqtawv...`), `roles: ["user","admin"]`, `twoFactorEnabled: true`. |
| Password sign-in, both users | `curl -X POST /api/auth/sign-in/email` with each original password | **Pass after the `accountId` fix above** — Alice correctly gets `{"twoFactorRedirect":true}`, Bob (no 2FA) signs straight in with the new user id. |
| TOTP 2FA, session-authenticated path | `curl -X POST /api/auth/two-factor/verify-totp` using the migrated, still-live pre-migration session cookie, fresh RFC 6238 code | **Pass** — `200`, code accepted. |
| TOTP 2FA, sign-in-redirect path (`two_factor` cookie) | Fresh `sign-in/email` → `{"twoFactorRedirect":true}` → `verify-totp` using the `better-auth.two_factor` cookie, **with full template wiring this time** (`nextCookies()`, `convex()`, real `trustedOrigins`, matching `Origin` header) | **Fail** — `401 INVALID_TWO_FACTOR_COOKIE`, same symptom as spike 1. **New finding, pinned down further than spike 1 could**: worked correctly through the *official component adapter* in this spike's own phase-2 test (same curl flow, same secret, same Origin header, before migration) — then failed identically for both the migrated user and a **brand-new, never-migrated user signed up directly on the app-schema side** (`charlie@example.com`). This isolates the break to `@vexcms/better-auth`'s adapter (`createBetterAuthAdapter`/`authDbApi`) itself, not to the migration, not to cookie config, not to the component. `ctx.getSignedCookie` returns falsy before any database lookup even runs (zero `verification` rows exist afterward), so the signed `two_factor` cookie Better Auth itself just set a moment earlier doesn't verify against its own secret through this adapter. Root cause not found in this spike's time box — needs its own investigation in `@vexcms/better-auth`, independent of this migration guide. |
| App tables resolve to new user ids | Export inspection + `debug:getProfileByAuthUserId` (`ctx.db.get` on `profiles.authUserId`) | **Pass** — `profiles.authUserId`/`posts.authorId` for both migrated rows hold the new ids; placeholder/unrelated rows (not pointing at a migrated user) were correctly left untouched by `migrateAppTableColumnBatch`. |
| JWT / Convex identity | `GET /api/auth/convex/token` (session-authenticated) → decode → `POST {CONVEX_URL}/api/query` with `Authorization: Bearer <jwt>` against `debug:whoAmI` (`ctx.auth.getUserIdentity().subject`) | **Pass** for both users — JWT `sub` claim and `ctx.auth.getUserIdentity().subject` both equal the new (post-migration) user id, not the legacy one. |
| `roles` required field / first admin | `migrateUsersBatch({ promoteEmail })` | **Pass** — the promoted user's `roles` is `["user","admin"]`; every other migrated user gets `["user"]`. This also satisfies `convex/vex/firstUser.ts`'s `isBootstrapped` check (`roles.includes("admin")`) without needing the normal "first signup" flow, since migrated users never go through sign-up. |
| Cleanup / schema push after removing staging tables | `deleteStagingBatch` per table until `isDone`, remove the six `migration_betterAuth_*` lines from `schema.ts`, push | **Pass** — push succeeded cleanly (one unrelated, pre-existing fidelity gap found and fixed along the way: this spike's hand-written `account` table was missing the `by_accountId_providerId_userId` composite index present in the real template's `vex.schema.ts`, which `convex dev` flagged as an unindexed-query performance warning, not a failure). |

### What's lost

Nothing observed. Every piece of user-facing state (password, TOTP secret + verified flag, roles,
session validity, app-table associations, JWT subject) survived the always-remap migration once
the two script bugs above were fixed. The only thing that does **not** survive is the Convex `_id`
itself on every table — by design, since this path never attempts to preserve it — which is fine
because nothing in Better Auth or this app's own tables looks anything up by the *auth* tables'
Convex id directly; everything goes through `token`, `(accountId, providerId)`, `identifier`, or
the now-correctly-remapped `userId`/`authUserId`/`authorId` string columns.

### Remaining risks

- **The sign-in-redirect 2FA cookie flow is broken with `@vexcms/better-auth`'s adapter,
  independent of migration.** This is the single biggest open item from this spike — it blocks any
  app from relying on that specific flow today, migrated or not, and needs its own investigation
  (likely in `createBetterAuthAdapter`'s handling of `getSignedCookie`/the adapter's interaction
  with Better Auth's cookie-signing secret) before a migration guide can claim 2FA "fully" works.
  The session-authenticated TOTP path (already-logged-in user adding/using 2FA) is unaffected and
  confirmed working both pre- and post-migration.
- **The migration script's two bugs (`null` handling, `accountId` remap) were both silent until an
  actual end-user action exercised them** — neither surfaced in an export diff or a `ctx.db.get`
  check. This is a general warning for the guide: *data presence is not sufficient verification for
  an auth migration; the guide must tell adopters to actually attempt a password sign-in, not just
  inspect the migrated rows.*
- **`accountId` remapping is provider-specific and easy to get subtly wrong.** This spike only
  exercised the `credential` provider. An app using OAuth providers needs to confirm (not assumed
  here, `[INFERENCE]`) that those providers' `accountId` is genuinely the external provider's id
  and must NOT be remapped — remapping it would break the "find existing OAuth account" lookup the
  same way leaving `credential`'s `accountId` unmapped broke password sign-in.
- **`apikey`, `organization`/`team`/`member`/`invitation` tables were still not exercised** in this
  spike either (same gap spike 1 flagged) — the generic `migrateReferencingTableBatch`/
  `migrateAppTableColumnBatch` shape should extend to them, but the specific per-table "which
  column is the user id vs. the provider's own id" question (as `accountId` turned out to be) needs
  checking for each one individually, not assumed from this spike's four tables.
- **Convex id/table-number internals remain undocumented and version-bound**, as spike 1 noted —
  this spike's numbers are specific to `convex@1.49.0`.

## Spike 2b — guide script verbatim

**Question:** does `apps/docs/src/content/docs/guides/migrate-convex-better-auth.mdx`'s own
generalized script (`convex/migrateBetterAuth.ts` as printed in the guide, not spike 2's version)
typecheck under `npx convex dev --once --typecheck=enable`, and does it actually run and pass the
same functional checks, on a fresh rebuild of the component state?

**Short answer: the guide's script as written has 3 real TypeScript errors, all in
`convex/migrateBetterAuth.ts`, all from the same root cause — spreading `dropNullValues()`'s return
(typed `Record<string, unknown>`, independent of the caller's actual argument type) into
`ctx.db.insert(...)` loses enough field-level type information that TypeScript can't verify the
result satisfies the target table's required fields. A 3-line fix (cast each assembled insert
value to `WithoutSystemFields<Doc<...>>`) makes the file typecheck cleanly. The script, once fixed,
reran this spike's whole migration end to end on a freshly rebuilt component deployment and passed
every functional check again, including the `accountId` fix already baked into the guide's
`migrateUserRows`.**

### Setup

`/tmp/vex-ba-migrate/spike2b`, a second fresh copy of spike 2's harness (same dependency versions,
`file:`-linked `@vexcms/better-auth`/`@vexcms/core`). Reusing spike 2's `pre-migration.zip` directly
turned out not to be viable: the component encrypts `twoFactor.secret` with `BETTER_AUTH_SECRET`,
and this spike's first attempt set a *new* random secret on the fresh deployment before importing
that old backup, so TOTP verification failed with `[Error: invalid tag]` (an AES-GCM authentication
failure) — a harness mistake, not a migration finding, but worth recording: **`BETTER_AUTH_SECRET`
must carry over unchanged for a restored/migrated deployment to decrypt anything the component
encrypted with it**, consistent with the guide's own "keep the same secret" instruction. Fixed by
rebuilding phases 1–2 from scratch in spike2b with one consistent secret throughout (the `OR rebuild
phases 1–2` alternative), rather than reusing the stale zip: six app tables, two users
(`alice@example.com` with TOTP enabled and verified, `bob@example.com` without), both app tables
(`profiles.authUserId`, `posts.authorId`) populated, a live pre-migration session captured for
Alice, then `npx convex export --path pre-migration.zip`.

The referenced guide, [Add VexCMS to an existing Next.js app](/guides/add-to-existing-app/), scaffolds
an entire Next.js app (pages, providers, admin route, globals.css) — none of which affects whether
`convex/migrateBetterAuth.ts` typechecks or runs, so this spike reused the same `convex/auth/*`
plugin/schema wiring already built for spike 2 (same plugins, same `roles` field, same table shapes)
rather than scaffolding the full Next.js side; everything from steps 2's schema snippet onward was
copied from the guide's `.mdx` **verbatim**, character-for-character, including `convex/schema.ts`'s
staging-table block and the entire `convex/migrateBetterAuth.ts` script.

### Requirement 1 — does it typecheck?

`npx convex dev --once --typecheck=enable` needs a `tsc` binary; none was present in this harness's
`node_modules` by default (`No tsc binary found, so skipping typecheck`) — `npm install --no-save
typescript @types/node` first. With both installed:

```
convex/migrateBetterAuth.ts:24:49 - error TS2345: Argument of type '{ roles: string[]; }' is not
assignable to parameter of type '{ image?: string | undefined; ...; roles: string[]; }'.
  Type '{ roles: string[]; }' is missing the following properties from type '...': name, email,
  emailVerified, createdAt, updatedAt
24       const newId = await ctx.db.insert("user", { ...dropNullValues(doc), roles })

convex/migrateBetterAuth.ts:51:48 - error TS2345: Argument of type '{ userId: any; }' is not
assignable to parameter of type '{ ...; createdAt: number; updatedAt: number; userId: string;
expiresAt: number; token: string; } | { ... } | { ... }'.
  Type '{ userId: any; }' is missing the following properties from type '...': secret, backupCodes
51       const newId = await ctx.db.insert(table, { ...fields, userId: user.newId })

convex/migrateBetterAuth.ts:68:48 - error TS2345: Argument of type '{ [k: string]: unknown; }' is
not assignable to parameter of type '{ value: string; ...; identifier: string; } | { ...; alg?:
string | undefined; ...; publicKey: string; privateKey: string; }'.
  Type '{ [k: string]: unknown; }' is missing the following properties from type '...': createdAt,
  publicKey, privateKey
68       const newId = await ctx.db.insert(table, dropNullValues(doc))
```

**Confirmed: your suspicion was exactly right.** `dropNullValues`'s declared signature
(`(doc: Record<string, unknown>)`, no generic) fixes its *return* type to `{ [k: string]: unknown }`
regardless of what's actually passed in at a call site. `row` (the staged document) ends up typed
as an index-signature object (not a bare `any`) because `defineTable(v.any())`'s generated `Doc`
type is `{ _id, _creationTime } & { [key: string]: any }`, which does **not** collapse to plain
`any` the way `SomeType & any` normally would, since the right-hand side here is a proper index-
signature object type, not literally `any`. Destructuring preserves that shape for `...doc`, but
passing it through `dropNullValues` widens it down to `{ [k: string]: unknown }` — too loose for
Convex's structural check against a table's *specific* required-field union, which (empirically, in
this TypeScript version) does not treat an index signature as satisfying a named required property.

First attempt — making `dropNullValues` generic (`<T extends Record<string, unknown>>(doc: T): T`)
to preserve the caller's exact type — **did not fix it**; the error persisted unchanged, because
`doc`'s real type already has an index signature (not `any`), and the generic's return type is just
that same index-signature type reflected back, which still doesn't satisfy a required-field check
against a union of specific table shapes.

**The fix that worked** (smallest effective change, 3 call sites, `dropNullValues` itself
untouched): cast each fully-assembled insert value to the target table's own
`WithoutSystemFields<Doc<...>>` type, imported from `convex/server` and `./_generated/dataModel`:

```typescript
import type { WithoutSystemFields } from "convex/server"
import type { Doc, Id, TableNames } from "./_generated/dataModel"

// migrateUsers:
const newId = await ctx.db.insert("user", {
  ...dropNullValues(doc),
  roles,
} as WithoutSystemFields<Doc<"user">>)

// migrateUserRows:
const newId = await ctx.db.insert(table, {
  ...fields,
  userId: user.newId,
} as WithoutSystemFields<Doc<"session" | "account" | "twoFactor">>)

// migratePlainRows:
const newId = await ctx.db.insert(table, dropNullValues(doc) as WithoutSystemFields<Doc<"verification" | "jwks">>)
```

After this change, `npx convex dev --once --typecheck=enable` reported **zero** errors in
`convex/migrateBetterAuth.ts`.

**Caveat — harness-only errors remained elsewhere, blocking a fully clean `--typecheck=enable`
push in this spike specifically**: 5 unrelated errors in `convex/auth/db.ts`, `convex/auth/index.ts`
and `convex/auth/options.ts`, all "two different types with the same name" duplicate-package
errors (e.g. `convex`'s own `VFunction` type imported from two different `node_modules/convex`
installations disagreeing with each other). Root cause, confirmed by the error text showing two
distinct absolute paths: this spike's `@vexcms/better-auth`/`@vexcms/core` are `file:`-linked
(plain `npm install file:../../../packages/...`, a symlink) directly into this **monorepo's own**
`packages/better-auth`, whose compiled `dist/` resolves its own `convex`/`better-auth` imports
against the **monorepo's** `node_modules/.pnpm/...` (Node module resolution follows the symlink's
real path), while spike2b's own `convex/*.ts` files resolve `convex`/`better-auth` against
spike2b's own flat, separately-`npm install`'d `node_modules` — two structurally different copies
of the same package, TypeScript's classic "nominal in practice" duplicate-package symptom. This is
an artifact of this spike's own informal package linking for local testing, not something a real
adopter's `npm install @vexcms/better-auth` from the registry would hit (one project, one
`node_modules` tree, one copy of each package) — not a guide defect, and not present in
`migrateBetterAuth.ts` itself. **Also discovered in passing: once `tsc` and these duplicate-package
errors exist, `npx convex dev`'s *default* (`--typecheck=try`) live-reload push gets stuck retrying
indefinitely instead of proceeding** (confirmed by the deployment still serving the already-deleted
`migrateBetterAuth.js`/`seed.js` functions minutes after removing those files, until the ad hoc
`typescript` install was removed again) — a sharper behavior than this doc's spike 2 assumed
(`--typecheck=try` without `tsc` present just skips silently; `--typecheck=try` *with* `tsc` present
and failing does not skip, it blocks).

### Requirement 2 — does it still run and pass the functional checks?

With the 3-line fix applied, this spike's whole migration (steps 3–7, verbatim command sequence
from the guide) reran successfully against the freshly rebuilt component deployment:

| Check | Result |
|---|---|
| Staging imports (step 3) | **Pass** — all 6 tables imported without collision (fresh staging tables, same as spike 2). `verification` happened to export 0 rows this run (its rows are short-lived, consumed during the sign-in flow before the backup was taken) — handled fine, `migratePlainRows` just reports `isDone: true` immediately. |
| `migrateUsers` with `promoteEmail` | **Pass** — Alice gets `roles: ["user", "admin"]`, Bob gets `["user"]`. |
| `migrateUserRows` for `session`/`account`/`twoFactor` | **Pass** — including the credential `accountId` remap, already present in the guide's script (unlike spike 2's first draft, which needed it added after a failed sign-in attempt). Password sign-in for both users worked on the **first** try this time. |
| `migratePlainRows`, `remapUserIdColumn` | **Pass**. |
| Old pre-migration session cookie still authenticates | **Pass** — `get-session` with Alice's captured cookie jar returns the new user id, `roles: ["user","admin"]`, `twoFactorEnabled: true`. |
| Password sign-in, both users | **Pass** — Alice correctly gets `{"twoFactorRedirect":true}`, Bob signs in directly. |
| App table column resolves | **Pass** — `debug:getProfileByAuthUserId` resolves `profiles.authUserId` to the live, correct new `user` document. |
| JWT / Convex identity | **Pass** — `GET /api/auth/convex/token` → `ctx.auth.getUserIdentity().subject` both equal the new user id. |
| Cleanup (`clearStaging` to `isDone`, remove staging tables, push) | **Pass**, once the ad hoc `typescript` install was removed (see caveat above) — the live `convex dev` watcher's push had silently stalled while `tsc` was present and failing on the pre-existing harness errors. The final push succeeded cleanly and removed `migrateBetterAuth.js`'s functions from the deployment; sign-in kept working immediately after. |

### Verdict

**PASS**, with one exact code change needed in the guide and one clarification worth adding:

1. **Code fix needed** — the guide's `convex/migrateBetterAuth.ts` as currently printed does not
   typecheck under `--typecheck=enable`. Replace the three `ctx.db.insert(...)` call sites in
   `migrateUsers`, `migrateUserRows` and `migratePlainRows` with the `as WithoutSystemFields<Doc<...>>`-cast
   versions above (two new type-only imports, `WithoutSystemFields` from `convex/server` and `Doc`
   from `./_generated/dataModel` — `Doc` is already imported for other purposes in some projects, so
   this may just extend an existing import line). No other part of the script needs to change; it
   runs correctly exactly as printed once this typechecks.
2. **Clarification worth adding** — "keep the same `BETTER_AUTH_SECRET`" (already stated in step 2)
   deserves one more sentence: it's not just about cookie-prefix-style config matching, the
   component encrypts `twoFactor.secret` with it, so a different secret breaks TOTP with an opaque
   decryption error (`invalid tag`) that has nothing in its message pointing at the secret as the
   cause.

## Resolution — sign-in-redirect 2FA (2026-11-28)

Root cause, reproduced on the spike2b harness with the adapter's debug logs: Better Auth deletes
expired verifications (`deleteMany` where `expiresAt lt now`) before reading the `2fa-attempts-*`
row. In `packages/better-auth/src/convex/utils.ts` `generateQuery`, `hasValues` was a `??` chain
starting at `values.eq.length`; for a range-only query that is `0` (not nullish), so the index ran
with no range and every verification row matched, including the live challenge. Fixed with the
boolean form `@convex-dev/better-auth` 0.13 already uses. With that fixed, the flow reached a second
bug: Better Auth clears `twoFactor.lockedUntil` by writing `null`, which `v.optional(v.float64())`
rejects; `db.ts` now maps `null` to `undefined` on insert/patch. After both fixes the repro
(sign-in → `twoFactorRedirect` → `verify-totp` with the `two_factor` cookie) returns 200 with a
session. Regression tests in `packages/better-auth/src/convex/db.test.ts`.
