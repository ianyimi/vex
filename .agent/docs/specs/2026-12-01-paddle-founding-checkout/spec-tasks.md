---
status: draft
spec_id: 2026-12-01-paddle-founding-checkout
touches: []
prompt_version: 1
---

# 2026-12-01-paddle-founding-checkout — Tasks

PAY (`v0.1.0-final-sprint.md` § 6): the founding pack on Paddle's **sandbox**, in Paddle's own setup
order (catalog → pricing page and checkout → fulfillment → sandbox testing → go-live audit).
Agent-implemented (developer, 2026-12-01). The live account is never touched.

Prices, the seat cap and the catalog amounts are read from the git-ignored
`.agent/docs/business/plan/04-pricing.md` and live only in the git-ignored
`.agent/docs/business/paddle-catalog.json`, in Convex env (`FOUNDING_SEAT_CAP`) and in
`apps/www/convex/seed.ts` (LEGAL's rule). This spec, the board and every other tracked file never
carry them.

Verified current behaviour (2026-12-01):
- `apps/www/src/lib/csp.ts`: `script-src 'self' 'unsafe-inline'`, `frame-src 'self'`,
  `connect-src 'self'` + Convex. The headers are set only when `NODE_ENV=production`, so `next dev` (:3030) sends no CSP.
- `/founding` is a seeded `pages` row (Hero + FAQ, `seed.ts`), with no buy button (LEGAL D14).
- LEGAL's privacy notice promises that Paddle.js loads only when a checkout opens.
- `convex/http.ts` routes `/api/auth/*` and `/telemetry/events`. The dev deployment's `.convex.site` URL is public.
- `next.config.ts` hard-codes the list of workspace packages it aliases to source in dev (`packageDirs`).
- Paddle's docs (fetched 2026-11-30) have no CSP page. Paddle.js v2's source references
  `{sandbox-,}cdn`, `{sandbox-,}buy`, `{sandbox-,}api` and `{sandbox-,}create-checkout`, all under `.paddle.com`.

## Step 1 — Setup: skills, env names, board rows [agent]
Why: Paddle's builder skills guide every later step; the keys and the coordination board come first.
Verify: `.agents/skills/paddle-*/SKILL.md` present and git-ignored; the sandbox key's
`GET /` answers with `environment: sandbox` and its permission list; the board carries the PAY table.
- [ ] Six Paddle skills in `.agents/skills/` (index fetched 2026-11-30); `.gitignore` gets `.agents/skills/paddle*`
- [ ] `apps/www/.env.example`: the Paddle variable names, no values
- [ ] Board: PAY session row + `### PAY` table; human-queue item for the keys if missing

## Step 2 — Catalog (paddle-catalog-setup) [agent]
Why: every other step needs the product and price IDs; the catalog must be recreatable on live at Release.
Verify: `node scripts/paddle.mjs catalog --env sandbox` creates the catalog, then a second run creates
nothing; `catalog --env sandbox --check` lists the founding entry price as active and every other price and future-tier
product as archived; Convex env has the product and price IDs.
- [ ] `.agent/docs/business/paddle-catalog.json` (git-ignored): products, prices, tax mode, statuses
- [ ] `scripts/paddle.mjs`: `catalog`, `ramp` (idempotent, keyed by `custom_data.vexcmsKey`)
- [ ] Run against sandbox; `convex env set PADDLE_FOUNDING_PRODUCT_ID / PADDLE_FOUNDING_PRICE_ID`

## Step 3 — `@vexcms/paddle` package and collections [agent]
Why: the plain-exports package the plugin launch later wraps; the collections hold buyers, listings and the event ledger.
Verify: `pnpm --filter @vexcms/paddle build test typecheck`; `vex generate` clean; www typecheck; the
anonymous/demo role is denied every Paddle collection (convex-test).
- [ ] `packages/paddle/` scaffold (private, `./collections`, `./server`, `./client`)
- [ ] `collections`: `foundingMembers`, `foundingListings`, `paddleEvents`
- [ ] www: `vex.config.ts`, `auth/access.ts`, `convex/schema.ts`, regenerated schema/types, `next.config.ts` `packageDirs`
- [ ] `apps/www/convex/foundingAccess.test.ts`

## Step 4 — Pricing page and checkout (paddle-pricing-pages, paddle-checkout-web) [agent]
Why: /founding gets its buy button: an overlay checkout that loads Paddle.js only on click and refuses when the cap is reached.
Verify: unit tests (client helper, CSP, availability); on :3030 `/founding` shows the button with no
`paddle.com` request before the click; the click opens the sandbox overlay.
- [ ] `packages/paddle/src/client/openPaddleCheckout.ts` + test
- [ ] `apps/www/convex/founding/checkout.ts` (`availability`) + test; `founding/env.ts`
- [ ] `FoundingCheckout` block (config, renderer, constants, registry, `pageBlocks`)
- [ ] `src/env.mjs` (optional client token + env); `src/lib/csp.ts` + test
- [ ] Seed: the block on `/founding`; `seed:reinit` on dev
- [ ] Sandbox default payment link (developer confirms the URL first)

## Step 5 — Fulfillment (paddle-webhooks) [agent]
Why: the webhook is the source of truth: it records the buyer, enforces the cap, applies listing consent and calls the NOTIFY hook.
Verify: package + www tests; a simulated `transaction.completed` reaches the dev deployment and returns 200; a bad signature returns 500.
- [ ] `packages/paddle/src/server/`: `verifyPaddleSignature`, `handlePaddleWebhook`, `parsePaddleEvent`, `reduceFoundingMember`, `createPaddleApiClient` + tests
- [ ] `apps/www/convex/founding/`: `ingest.ts`, `paddleApi.ts`, `listing.ts`, `notify.ts`, `validators.ts` + tests
- [ ] `apps/www/convex/http.ts`: `POST /paddle/webhook`
- [ ] `scripts/paddle.mjs destination`: the sandbox notification destination, secret piped into Convex env
- [ ] Block: success panel + listing opt-in

## Step 6 — Sandbox testing (paddle-sandbox-testing) [agent]
Why: every money path proven end to end before go-live.
Verify: `sandbox-tests.md` in the spec folder, one row per scenario with the IDs and the observed result.
- [ ] Purchase (4242) → webhook → buyer record → email fetched
- [ ] Listing opt-in → README listing query
- [ ] Refund → `refunded` + listing removed; dispute (simulated chargeback) → `disputed`, reversal → `active`
- [ ] Cap: sold-out refusal; over-cap auto-refund
- [ ] Retries (bad secret then restore) and duplicate delivery (replay)

## Step 7 — Live verification [agent]
Why: the CSP and the overlay only show on a production build; the QP axe check covers www.
Verify: under the scoped P-024 exception, `next build` + `next start -p 3031` once: the overlay opens on
`/founding` with zero CSP violations; axe 0 violations on `/founding` (light, dark), the success panel included.
- [ ] Production-build CSP check on :3031, then stop it
- [ ] axe on `/founding` (:3030)

## Step 8 — Go-live readiness (paddle-onboarding) [agent]
Why: the developer submits live verification later; everything live-only must be listed with its order and inputs.
Verify: `go-live.md` in the spec folder: the sandbox audit table plus every live-only item, what it needs from the developer, and the order.
- [ ] `scripts/paddle.mjs audit --env sandbox` (read-only)
- [ ] `go-live.md`

## Step 9 — Records [agent]
Why: NOTIFY, phase E and Release inherit PAY's decisions.
Verify: each file carries the change; no price or cap in a tracked file outside `seed.ts`.
- [ ] `launch-cross-spec-decisions.md` PAY entries; final sprint § 6/§ 7/§ 11 references
- [ ] `naming-conventions.md` `paddle-package-files` rule; `tech-stack.md`
- [ ] Board rows, log line

## Step 10 — Manual checklist [agent]
Why: the developer's own acceptance pass, written after live verification has passed.
Verify: `manual-checklist.md` exists, every row ✅/❌/☐, ☐ rows handed to the developer.
- [ ] Behaviours: button + lazy Paddle.js, overlay purchase, success panel, opt-in, README listing, sold-out,
      over-cap refund, refund removal, dispute and reversal, duplicate delivery, admin read-only + demo denied,
      CSP on a production build, catalog re-run idempotent, ramp command, go-live.md read-through
