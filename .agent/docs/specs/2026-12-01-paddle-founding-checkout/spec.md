---
status: draft
spec_id: 2026-12-01-paddle-founding-checkout
touches:
  - .gitignore
  - .agent/docs/specs/2026-12-01-paddle-founding-checkout/**
  - .agent/docs/product/launch-coordination.md
  - .agent/docs/product/launch-cross-spec-decisions.md
  - .agent/docs/product/v0.1.0-final-sprint.md
  - .agent/docs/standards/naming-conventions.md
  - .agent/docs/product/tech-stack.md
  - packages/paddle/**
  - scripts/paddle.mjs
  - pnpm-workspace.yaml
  - pnpm-lock.yaml
  - turbo.json
  - apps/www/package.json
  - apps/www/.env.example
  - apps/www/next.config.ts
  - apps/www/src/env.mjs
  - apps/www/src/lib/csp.ts
  - apps/www/src/lib/csp.test.ts
  - apps/www/src/vex.config.ts
  - apps/www/src/vex.types.ts
  - apps/www/src/auth/access.ts
  - apps/www/src/vexcms/blocks/**
  - apps/www/convex/schema.ts
  - apps/www/convex/vex.schema.ts
  - apps/www/convex/http.ts
  - apps/www/convex/founding/**
  - apps/www/convex/foundingAccess.test.ts
  - apps/www/convex/seed.ts
prompt_version: 1
---

# 2026-12-01-paddle-founding-checkout — Spec

## Overview

PAY (`v0.1.0-final-sprint.md` § 6) integrates the founding pack with Paddle, on the **sandbox only**,
in Paddle's setup order: catalog, then the pricing page and checkout, then fulfillment, then sandbox
testing, then a go-live audit. A private workspace package, `@vexcms/paddle`, holds the plain exports:
collection definitions, the webhook pieces and a checkout helper. `apps/www` wires them: a
`FoundingCheckout` block on `/founding`, Convex functions, and a Convex HTTP route for Paddle's
webhooks. Production keeps running on the sandbox through the REVIEW and switches to live by env at
Release; the live submission and the live catalog stay with the developer (`go-live.md`).

Sources (fetched 2026-11-30 unless noted). Paddle builder skills from
`https://developer.paddle.com/.well-known/skills/index.json`: paddle-catalog-setup,
paddle-checkout-web, paddle-pricing-pages, paddle-webhooks, paddle-sandbox-testing and
paddle-onboarding. Paddle docs:
`https://developer.paddle.com/sdks/ai/paddle-mcp.md`,
`https://developer.paddle.com/sdks/ai/agent-skills.md`,
`https://developer.paddle.com/webhooks/about/signature-verification.md`,
`https://developer.paddle.com/webhooks/adjustments/adjustment-created`,
`https://developer.paddle.com/build/transactions/create-transaction-adjustments`,
`https://developer.paddle.com/build/go-live-checklist` and `https://developer.paddle.com/llms.txt`.
Paddle.js v2 (`https://cdn.paddle.com/paddle/v2/paddle.js`) was read for its hosts.
`@paddle/paddle-js` 1.6.6 was published 2026-11-04.

## Design Decisions

1. **The catalog comes from a tracked script whose data file is git-ignored.**
   `scripts/paddle.mjs catalog --env sandbox|live` reads `.agent/docs/business/paddle-catalog.json` and
   is idempotent: each product and price carries `custom_data.vexcmsKey`, which the script matches
   on. It creates what's missing and sets each status to the file's value. It never changes the
   amount of an existing price; on a mismatch it stops with a diff. Why: the same command
   recreates live exactly at Release, and amounts never land in a tracked file. The script's
   API key comes from `apps/www/.env.local` (`PADDLE_API_KEY`, the local admin key). Skill
   deviation: the skill ranks the MCP first. The developer declined the MCP (Q2), and the script
   is the reproducible artifact the prompt asks for.
2. **Catalog contents.**
   - **Founding member** (`standard`): the entry price active, the two later ramp prices archived.
   - **Pro**: monthly and yearly prices.
   - **Agency hub**: monthly and yearly prices.
   - **Client site licence**: a one-time price, plus a volume price (per licence, `quantity.minimum` 5).
   - Every future-tier product and its prices are archived.
   - Every price is USD, with `tax_mode: "internal"` (tax included: the buyer pays the price on the page).
   - Nothing for Enterprise or services.

   Why: the business plan (04-pricing § a, § a2) and the developer's tax choice (Q8). Setting
   `tax_mode` per price makes it reproducible without an account setting.
3. **No MCP server.** The same script also runs `audit`, `destination`, `simulate` and `replay` over
   the REST API with `fetch`. Why: one tool, and nothing new holds the key (Q2).
4. **Package `@vexcms/paddle`, `private: true`**, published at the plugin launch. Its subpaths are
   `./collections` (definitions and slug constants, with values from `@vexcms/core`), `./server` (Web
   Crypto signature verification, the webhook request handler, event parsing, the founding-member
   reducer and the REST client, with no Convex import) and `./client` (`openPaddleCheckout`, a lazy
   Paddle.js loader). Why: plain exports that www imports (D12-8); no Convex or React dependency
   leaks into the server or collections code, so the plugin wrapper can reuse it (Q12). It mirrors
   `@vexcms/better-auth` (collections plus adapter exports) and `@vexcms/telemetry` (a private
   workspace package).
5. **Webhook URL: a Convex HTTP action**, `POST <deployment>.convex.site/paddle/webhook`, in
   `convex/http.ts` beside `/telemetry/events`. It reads `request.text()` (the raw body), verifies
   HMAC-SHA256 over `ts:rawBody` with Web Crypto, accepts any `h1`, and allows 5 seconds of
   timestamp skew. Any failure returns 500, so Paddle retries. Why: the developer's choice (Q5).
   Convex's default runtime has `crypto.subtle`, and the dev deployment is public, so no tunnel
   is needed. Skill deviation: the skill uses a Next route handler and the Node SDK's
   `unmarshal`, neither of which fits a Convex HTTP action.
6. **Idempotency and order (Q9).**
   - **Ledger.** `paddleEvents` keyed by `eventId`, written in the same mutation as its effects,
     so a duplicate delivery is a no-op.
   - **Order.** Status changes apply only when the event's `occurred_at` is newer than the
     member's `lastEventAt`.
   - **Early adjustments.** An adjustment that arrives before its transaction creates the member
     row without `purchasedAt`. The transaction later fills in `purchasedAt`/`customerId` and
     leaves the newer status alone — and fetches the email only when that status is `active`;
     an already-refunded or -disputed member never gets its email fetched.
   - **Effects run only on a status transition**, so they never run twice.
7. **Events (Q10).**

   | Event | Condition | Member | Effects |
   | --- | --- | --- | --- |
   | `transaction.completed` | an item's `price.product_id` is the founding product | `active` | NOTIFY `sale`, fetch the email |
   | the same, seats taken ≥ cap | — | `overCap` | auto full refund, NOTIFY `sale` |
   | `adjustment.*`, `refund`, `type: full`, `status: approved` | — | `refunded` | delete the listing, NOTIFY `refund` |
   | the same, `type: partial` | — | unchanged | NOTIFY `partialRefund` |
   | `adjustment.*`, `chargeback` | — | `disputed` | listing hidden, NOTIFY `dispute` |
   | `adjustment.*`, `chargeback_reverse` | — | `active` | listing visible again if still consented, NOTIFY `disputeReversed` |
   | `adjustment.*`, `chargeback_warning` | — | unchanged | NOTIFY `disputeWarning` |

   A refund still `pending_approval` does nothing; it acts when `adjustment.updated` approves it.
   Seats taken = members that are `active` or `disputed`.
8. **The seat cap (Q3).** `founding.checkout.availability` (a public query) returns `open`, `soldOut`
   or `unavailable` (env not configured), plus the price ID. The block opens no checkout unless the
   query says `open`. The webhook backstop marks a sale over the cap `overCap` and refunds it in
   full through `POST /adjustments`. That covers the last-seat race and any checkout opened
   outside the page. There are no reservations.
9. **The buyer record stores only (Q11, extended by P6):** `transactionId`, `customerId`, `email`,
   `githubUsername`, `status`, `purchasedAt` and `lastEventAt`. The email comes from
   `GET /customers/{id}`, scheduled after the webhook so the response stays inside Paddle's
   5-second window. Failed lookups are retried after 1 min, 10 min, 1 h and 6 h, then NOTIFY gets
   `emailFetchFailed`. The listing is a separate `foundingListings` row (`transactionId`,
   `displayName`), deleted on refund or opt-out. Nothing stores a billing name, country, amount or
   price. This stays inside what the privacy notice says PAY receives.
10. **The ramp (Q4).** The price ID lives in Convex env (`PADDLE_FOUNDING_PRICE_ID`) and reaches the
    block through `availability`. The developer runs the ramp:
    1. `scripts/paddle.mjs ramp --env <env> --to <vexcmsKey>` unarchives the next price and archives the old one.
    2. `convex env set PADDLE_FOUNDING_PRICE_ID <new id>`.
    3. The seed copy edit and `seed:reinit`.

    A checkout already open at the switch completes at its price. The webhook matches the founding
    **product**, so it's honoured.
11. **USD only, no PricePreview (Q6).** The block shows the price from the seed copy. Paddle.js
    loads only when the buyer clicks, or when the URL carries `_ptxn` (a Paddle payment link),
    which opens a checkout too. Why: LEGAL's privacy notice promises that Paddle.js loads only when a
    checkout opens. Skill deviation: paddle-pricing-pages' PricePreview loads Paddle.js when the
    page loads.
12. **Founding details are collected before payment (Q13, revised 2026-12-02).** Paddle has no
    custom checkout fields. So the left column of the block has an optional GitHub username, an
    unticked "list me in the README" box and a display-name field, which stays visible but is
    disabled until the box is ticked. They travel with the checkout as Paddle `customData`
    (`githubUsername`, `listingName`, the latter only with consent; built by
    `buildFoundingCheckoutData`). On `transaction.completed` the webhook re-validates them
    (`readFoundingCheckoutData`) and stores them, but only for a sale that leaves the member
    `active` (never `overCap`).

    No redirect: on `checkout.completed` the overlay closes, `_ptxn` is stripped from the URL
    (`history.replaceState`, other params kept) so a reload never reopens the paid checkout, and
    the left column becomes the success panel. The panel says Paddle emails the receipt and shows
    `listing.status`. That is a public query keyed by the checkout's transaction ID, returning
    `{ state, githubUsername }`:
    - `state` is `pending` (centered spinner, the status line's height constant with the settled
      states) until the webhook has recorded the buyer, then `eligible`, `listed`, `overCap` (the
      seeded `overCapBody` refund notice) or `ineligible`;
    - `githubUsername` (when saved) is shown through the seeded `githubSavedLabel`, so the buyer can
      spot a typo.

    A buyer who left both optional fields empty collected nothing to report back (`customData` was
    empty), so the success panel offers the same details form a payment-link checkout does. A
    Paddle payment-link checkout (`?_ptxn=`) can't carry `customData` at all, so its success panel
    always offers it. It calls `listing.saveDetails`, a mutation that requires an `active`
    member, a valid GitHub username and/or a 1–60 character name.

    `listing.readme`, an internal query, prints the names for the README. `listing.removeByEmail`, an
    internal mutation, carries out an opt-out emailed to business@: it tries the `by_email` index
    for an exact match, then falls back to a full scan for a differently-cased stored email — the
    stored email is Paddle's as-is, not lowercased. This is LEGAL's decision L2.
13. **Access.** The three collections are admin `read`/`readViews` only (they mirror the telemetry
    collections). The demo `user` role, which is also the anonymous role, gets nothing: P-007's
    default deny, pinned by a test. Why: buyer email addresses are personal data, and the www admin
    has a public demo.
14. **NOTIFY hook.** `convex/founding/notify.ts` exports `notifyFoundingEvent`, an internal action. The
    reducer's effects schedule it with `{ type, transactionId, amount?, currency? }`; it carries no
    email and no name (cross-spec decision L3). It logs one structured line today, and NOTIFY replaces
    its body with the Discord post. It's fire-and-forget through `ctx.scheduler`, so it never blocks the webhook.
15. **CSP.** `script-src`, `style-src` and `connect-src` add `https://cdn.paddle.com` and
    `https://sandbox-cdn.paddle.com`. Paddle.js loads `paddle.css` both as a `<link>` and by
    `fetch`. `frame-src` adds `https://buy.paddle.com` and `https://sandbox-buy.paddle.com`. The
    `api` and `create-checkout` hosts were dropped: on the Step 7 production build, every API call
    ran inside the checkout frame under Paddle's own policy, and a full purchase showed 0
    violations. Why: Paddle documents no CSP list. Profitwell is left out (Retain only).
16. **Env.**

    | Where | Name | Notes |
    | --- | --- | --- |
    | www (Vercel / `.env.local`) | `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_PADDLE_ENV` (`sandbox`, `production`) | optional in `env.mjs`; without them the block shows its unavailable label, so CI and placeholder builds keep working (P-020) |
    | Convex | `PADDLE_ENV` | |
    | Convex | `PADDLE_API_KEY` | the runtime key: `customer.read`, `adjustment.write` |
    | Convex | `PADDLE_WEBHOOK_SECRET` | |
    | Convex | `PADDLE_FOUNDING_PRODUCT_ID`, `PADDLE_FOUNDING_PRICE_ID` | |
    | Convex | `FOUNDING_SEAT_CAP` | |
    | Local only, `apps/www/.env.local` | `PADDLE_API_KEY` | the script's admin key |
17. **Page UI is a seeded block (P-018).** `FoundingCheckout` carries every label as a field, plus
    the heading, subheading and FAQ items. It uses the FAQ block's two-column layout, and the
    accordion is shared through `src/components/FaqAccordion.tsx`. The seed places it on `/founding`
    and owns the price-bearing button label (LEGAL D18: prices only in `seed.ts`).

    Zero layout shift: the sold-out and unavailable notices sit in the same grid cell as the form,
    which stays `invisible` and `inert` underneath. So the column keeps one height whichever state
    the client-only `availability` query settles on (measured at 390 and 1280 px). Ticking the
    consent box enables the display-name field in place. The pay button shows a spinner
    (`LoaderCircle`) while the overlay opens, without changing size. The error line under the form
    and the success panel's `role="status"` line both reserve their height, so an error appearing
    or the pending state settling never shifts anything. The success panel replaces the column only
    after a user action.
18. **Spec code.** This spec is agent-implemented in the same session. It gives contracts,
    signatures and tests' expected behaviour rather than full file bodies; the code is the source
    of truth, and sync-spec aligns this spec afterwards. Deviation from `code-rules.md`'s "full code
    for new files", for the developer's review.
19. **Mirrored systems.**
    - `convex/founding/*` → `convex/telemetry/*`: HTTP action → internal mutation, validators file, colocated convex-test tests.
    - The package → `packages/telemetry` (private, tsup + `tsc --emitDeclarationOnly`, source condition).
    - The block → `CTA` (config + renderer + registry).
    - The access entries → the telemetry collections.
    - The script → `scripts/sync-labels.mjs` (node, subcommands, exit codes).
20. **What founding membership sells (P6, developer 2026-12-02).** Until Pro launches: priority on
    the buyer's own bug reports (feature requests excluded). With no end date: extra weight on
    their roadmap and feature-request votes, counted by hand against
    `foundingMembers.githubUsername`. When Pro launches: Pro free for their own projects, as a
    stated thank-you rather than the purchase. Checkout shows the product name, the price name
    (which carries this summary, because Paddle's overlay doesn't show the product description) and
    the product image (the VexCMS mark).
21. **Paddle calls retry.** `fetchMemberEmail` and `refundOverCap` retry after 1 min, 10 min, 1 h
    and 6 h. After the last failure NOTIFY gets `emailFetchFailed` / `overCapRefundFailed`.
    `createPaddleApiClient` keeps the HTTP status when an error body isn't JSON.

## Edge cases

Each one is covered by a test (`convex/founding/webhook.test.ts`, the package tests, the block test)
or by `sandbox-tests.md`.

- Two sales at the last seat: Convex mutations are serializable, so one becomes `overCap` and is
  refunded.
- A checkout opened before the cap was reached and paid after: `overCap` + auto-refund. Its
  details and email are not stored.
- A refund or chargeback that arrives before its `transaction.completed` keeps its status.
- A stale adjustment (older `occurred_at` than the member's last event) changes nothing.
- An `overCap` member's own refund keeps `overCap` and doesn't notify.
- A duplicate or replayed delivery is a no-op (`paddleEvents` ledger).
- A bad or missing signature, a malformed body, or missing env: HTTP 500, so Paddle retries.
- An email lookup or over-cap refund failure: retried, then NOTIFY.
- An invalid GitHub username: blocks the checkout with an inline error. If it arrives through
  `customData` anyway, it is dropped.
- A display name without consent is never sent. One that is too long is rejected (form) or dropped
  (webhook).
- A payment-link checkout: the details form after paying.
- Sold out or unavailable: the notice replaces the form in place, and no checkout opens.
- A declined card: Paddle handles it inside the overlay. No webhook, no member.
- A disputed member is hidden from the README until the chargeback is reversed.

## Out of Scope

- Anything on the Paddle **live** account (`go-live.md` lists it for the developer).
- The live verification submission, the domain review, payouts, and recreating the live catalog
  (Release, final sprint § 11).
- NOTIFY's Discord posting (only the hook).
- Writing the README `### Founding members` entries (the developer runs `listing.readme`).
- Localized prices, PricePreview, Paddle Retain and checkout recovery.
- Pro licence keys or claiming (the record only keeps what a later claim needs).
- Enterprise and services billing (Stripe, the developer's).
- Publishing `@vexcms/paddle` to npm; the plugin wrapper.
- Porting anything to `apps/test` or the templates (www-only business feature).

## Implementation

### Step 1 — Setup: skills, env names, board rows [agent]

- [ ] `.agents/skills/paddle-{catalog-setup,checkout-web,pricing-pages,webhooks,sandbox-testing,onboarding}/SKILL.md`
      (re-fetch: the loop in `https://developer.paddle.com/sdks/ai/agent-skills.md` § Manual installation)
- [ ] `.gitignore`: `.agents/skills/paddle*`
- [ ] `apps/www/.env.example`: `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=`, `NEXT_PUBLIC_PADDLE_ENV=`
- [ ] Board: PAY session + table

Verify: `git check-ignore .agents/skills/paddle-webhooks/SKILL.md`; `node --env-file=apps/www/.env.local scripts/paddle.mjs whoami --env sandbox` prints `sandbox` and the permissions (Step 2 adds `whoami`).

### Step 2 — Catalog [agent]

#### scripts/paddle.mjs

A Node 22 ESM script with no dependencies. Usage: `node --env-file=apps/www/.env.local scripts/paddle.mjs <command> --env sandbox|live [...]`.
`--env live` asks for an interactive confirmation; this spec never runs it.

| Command | Does |
| --- | --- |
| `whoami` | `GET /`: prints the environment, account and permissions |
| `catalog [--check]` | applies or diffs `.agent/docs/business/paddle-catalog.json`; prints `vexcmsKey → id`, never an amount |
| `ramp --to <priceKey>` | activates `<priceKey>`, archives every other price of the same product |
| `destination --url <url>` | creates or updates the `url` destination (`traffic_source: all`; `transaction.completed`, `adjustment.created`, `adjustment.updated`), then pipes `endpoint_secret_key` into `pnpm --filter www exec convex env set PADDLE_WEBHOOK_SECRET` (stdin, never printed) |
| `simulate --type <event> [--payload file]` | single-event simulation against the destination; prints run event statuses |
| `notifications [--txn id]`, `replay <ntf_id>` | delivery logs and replays |
| `refund <txn_id>` | full refund adjustment (sandbox testing) |
| `audit` | the paddle-onboarding read-only audit; drops `endpoint_secret_key` |

#### .agent/docs/business/paddle-catalog.json (git-ignored, not shown)

Shape: `{ products: [{ key, name, description, taxCategory, status, prices: [{ key, description, name, amount, currency, taxMode, status, billingCycle?, quantity? }] }] }`.

Verify: as spec-tasks.md.

### Step 3 — Package and collections [agent]

#### packages/paddle/package.json

`private: true`, `type: module`, exports `./collections`, `./server`, `./client` (each `source`/`import`/`types`),
scripts `build` (tsup + `tsc --emitDeclarationOnly`), `dev`, `typecheck`, `test`. Peer `@vexcms/core: workspace:^`;
dependency `@paddle/paddle-js: catalog:` (the client entry only).

#### packages/paddle/src/collections/index.ts

Exports `TABLE_SLUG_FOUNDING_MEMBERS = "foundingMembers"`, `TABLE_SLUG_FOUNDING_LISTINGS = "foundingListings"`,
`TABLE_SLUG_PADDLE_EVENTS = "paddleEvents"`, `FOUNDING_MEMBER_STATUSES`, and the three `defineCollection`s:
- `foundingMembers`: `transactionId` (text, required, `by_transactionId`), `customerId` (text), `email` (email),
  `status` (select of `FOUNDING_MEMBER_STATUSES`, required), `purchasedAt` (date), `lastEventAt` (date, required); `timestamps: false`, `disableCreate`
- `foundingListings`: `transactionId` (text, required, `by_transactionId`), `displayName` (text, required, max 60); `disableCreate`
- `paddleEvents`: `eventId` (text, required, `by_eventId`), `eventType` (text, required), `occurredAt` (date, required); `timestamps: false`, `disableCreate`

#### apps/www wiring

- `src/vex.config.ts` + `src/auth/access.ts`: register the three; admin `{ "*": false, read: true, readViews: true }` each.
- `convex/schema.ts`: import the three from `./vex.schema`.
- `next.config.ts`: add `"paddle"` to `packageDirs` (lock).
- `convex/foundingAccess.test.ts`: an anonymous caller and a demo `user` both get a denial from `vex:find` on each collection; an admin reads.

### Step 4 — Pricing page and checkout [agent]

#### packages/paddle/src/client/openPaddleCheckout.ts

`openPaddleCheckout(props: { token; environment; priceId?; transactionId?; theme; onCompleted(transactionId); onClosed(); onError(message) }): Promise<void>`.
On first call it initializes Paddle.js once through `initializePaddle` (module singleton) with an `eventCallback` that routes
`checkout.completed` / `checkout.closed` / `checkout.error` to the current call's handlers. It then calls `Checkout.open({ items: [{ priceId, quantity: 1 }] | transactionId, settings: { variant: "one-page", theme, displayMode: "overlay" } })`.
Tests mock `@paddle/paddle-js`: one initialization across two opens; the completed transaction ID reaches `onCompleted`; an init failure calls `onError`.

#### apps/www/convex/founding/checkout.ts

`availability` (public query, no args) → `{ status: "open" | "soldOut" | "unavailable"; priceId: string | null }`.
`unavailable` when `FOUNDING_SEAT_CAP`, `PADDLE_FOUNDING_PRICE_ID` or `PADDLE_FOUNDING_PRODUCT_ID` is missing; `soldOut` when seats taken ≥ cap.

#### apps/www/src/vexcms/blocks/FoundingCheckout/

`config.ts` (`BLOCK_SLUG_FOUNDING_CHECKOUT = "founding_checkout"`). Fields:
- `heading`, `subheading`, `items` (FAQ question + richtext answer);
- `buttonLabel`, `note`, `soldOutLabel`, `unavailableLabel`, `errorLabel`;
- `githubUsernameLabel`, `githubUsernameHint`, `githubUsernameError`, `consentLabel`, `displayNameLabel`;
- `successHeading`, `successBody`, `pendingLabel`, `listedBody`, `savedBody`, `githubSavedLabel` (`{username}` placeholder), `overCapBody`;
- `optInHeading`, `optInBody`, `optInButtonLabel` (the payment-link details form).

`index.tsx` (a client component) reads `availability`, `NEXT_PUBLIC_PADDLE_*`, and handles `_ptxn` on
mount. `useFoundingDetails` holds the details state shared by both forms.

#### apps/www/src/lib/csp.ts

The Paddle origins from Design Decision 15; `csp.test.ts` pins them.

#### apps/www/convex/seed.ts

`/founding`: the hero, then the `founding_checkout` block, which carries the founding FAQ items (the
separate FAQ block is gone). Labels from the business plan draft and P6.

### Step 5 — Fulfillment [agent]

#### packages/paddle/src/server/

- `verifyPaddleSignature({ rawBody, signature, secret, nowSeconds?, toleranceSeconds? }) → Promise<boolean>`
- `parsePaddleEvent(rawBody) → PaddleEvent` (a discriminated union over `transaction.completed` and `adjustment.created`/`adjustment.updated`, plus `other`); it throws on malformed JSON or a missing `event_id`/`event_type`/`occurred_at`
- `handlePaddleWebhook({ request, secret, onEvent }) → Promise<Response>`: 400 on an empty body or missing header, 500 on a bad signature or a throw from `onEvent`, 200 otherwise
- `reduceFoundingMember({ member, event, foundingProductId, seatsTaken, seatCap }) → { member, effects }`; the table in Design Decision 7 is its test matrix
- `createPaddleApiClient({ apiKey, environment, fetch? })` → `getCustomerEmail(customerId)`, `refundTransaction({ transactionId, reason })`; the error keeps the HTTP status for non-JSON bodies

#### packages/paddle/src/collections/foundingCheckoutData.ts

`FOUNDING_CHECKOUT_DATA_KEYS`, `normalizeGithubUsername`, `isValidGithubUsername`,
`normalizeListingName`, `buildFoundingCheckoutData` (page → `customData`) and
`readFoundingCheckoutData` (`custom_data` → `{ githubUsername, listingName }`, re-validated).

#### apps/www/convex/founding/

- `ingest.ts`: `applyPaddleEvent` (an internal mutation: ledger check, reducer, persist, store the checkout details for an `active` sale, schedule effects)
- `paddleApi.ts`: `fetchMemberEmail`, `refundOverCap` (internal actions, retried with backoff, then NOTIFY)
- `listing.ts`: `saveMemberDetails` (helper), `status` (query → `{ state, githubUsername }`), `saveDetails` (mutation), `readme` (internal query), `removeByEmail` (internal mutation)
- `notify.ts`: `notifyFoundingEvent`
- `validators.ts`, `env.ts`
- `http.ts`: `POST /paddle/webhook` → `handlePaddleWebhook` → `runMutation(applyPaddleEvent)`

### Step 6 — Sandbox testing [agent]

Scenarios and evidence in `sandbox-tests.md`. Test cards: `4242 4242 4242 4242` (success),
`4000 0000 0000 0002` (decline), from `https://developer.paddle.com/sdks/sandbox.md#test-cards`.

### Step 7 — Live verification [agent]

Scoped P-024 exception (developer, 2026-12-01, Q14): `pnpm --filter www build` then `next start -p 3031` once, for the
CSP check only; stopped afterwards. :3030 and the developer's deployments stay as they are.

### Step 8 — Go-live readiness [agent]

`go-live.md`: the audit table (Done / Missing / Can't tell, linked to the checklist anchors), then the
live-only items in order, with what each needs from the developer.

### Step 9 — Records [agent]

Cross-spec PAY entries, the naming rule, tech stack, board.

### Step 10 — Manual checklist [agent]

`manual-checklist.md` from the code as built.

## Verification

`pnpm --filter @vexcms/paddle build test typecheck`, `pnpm --filter www typecheck test lint`, then the
spec's `manual-checklist.md`.
