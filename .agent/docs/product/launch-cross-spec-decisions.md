# Launch specs — cross-spec decisions (2026-11-07)

Binding for `2026-11-06-quality-pass`, `2026-11-06-launch-infrastructure`,
`2026-11-06-public-presence` and `2026-11-06-launch-kit-final-review`. These came out of a
consistency review of all four specs, and the developer made each one. Where a spec disagrees
with this file, the spec is what changes.

| # | Topic | Decision | Specs that change |
|---|---|---|---|
| 1 | Announcement publish timing | **D1 morning.** Release (T-1, Sunday) ships with `/posts/vexcms-0-1-0` still a draft. It's published from the admin on D1 morning, and the seed's `vex_status` flips to `"published"` the same day. | public-presence (decision 21, step 18) |
| 2 | Release-day copy flip | **Launch-kit's `copy-flip.patch`** (launch-kit step 11, reviewed in L step 21) is the flip. Release applies it unchanged. Public-presence step 18 shrinks to: apply the patch, create the `v0.1.0` GitHub Release. Its own `rg` stays only as a post-apply check. | public-presence (step 18) |
| 3 | Draft routes in the audit list | `apps/www/e2e/routes.ts` exports `QUALITY_ROUTES: { path, draft?: true }[]`. CI (`CI` set) skips `draft` routes. Before L, each draft is audited locally: publish on the dev deployment, run the suite with `CI` unset, record the result in quality-pass `findings.md`, unpublish. The `draft` flag is removed in the same edit that publishes the document for real. A spec adds its routes if the file exists; otherwise quality-pass `inventory.md` already lists them. | public-presence (steps 13, 14), launch-kit (step 9) |
| 4 | Footer links | **One canonical ordered list in `2026-11-06-public-presence/public-copy.md` § Footer**: every `links` and `socialLinks` entry on www, including Privacy, Accessibility, Brand, Licence, Discussions, Release emails, Sponsor and Buy Me a Coffee. Every seed edit inserts its entry at that position. | public-presence (step 1, 10, 13), launch-infra (step 13), quality-pass (step 11) |
| 5 | Contact + newsletter lines on legal pages | `public-copy.md` gains § Privacy contact (`hello@vexcms.dev`) and § Release emails privacy entry (one line: Buttondown runs the list, linked to Buttondown's privacy policy). `/privacy` (launch-infra step 13) and `/accessibility` (quality-pass step 11) quote them verbatim, so both run **after public-presence steps 1–2**. The "GitHub Discussions until R creates an address" wording is gone. | public-presence (step 1, decision 9), launch-infra (decision 14, step 13) |
| 6 | `marketing-site` template contents (N) | **Exclude everything vexcms-specific:** the `posts` collection and `/posts/[slug]` (base-nextjs already has posts, and `@vexcms/richtext-plate` stays out of the marketing template), plus the `privacy`, `accessibility`, `brand` and `launch-week` pages, `/tour`, every post document, the Privacy/Accessibility/Brand/Discussions/Release emails/Sponsor/Buy Me a Coffee footer links and the Sponsors `socialLinks` entry. ~~The roadmap and FAQ copy is replaced with generic template copy (no `public-copy.md` strings).~~ **Amended 2026-11-09 (developer, D1):** the starter keeps VexCMS's own copy everywhere — hero, header, footer, CTA, roadmap and FAQ — as a worked example; the exclusions above (pages, routes, posts, those footer/social links) still apply. **Amended 2026-11-29 (LEGAL):** `@vexcms/richtext-plate` is in the templates: base depends on it and `marketing-site` sets `editor: plateEditor()` since the 2026-11-27 `posts` example sync, and the FAQ block's `answer` is richtext in both www and `marketing-site`. The policies, `/founding`, `/services` and their footer links are excluded like the pages above. | launch-infra (decision 17, steps 17–19), public-presence (out of scope) |
| 7 | `/tour` screenshots | `/tour` ships now with today's screenshots. The **4 screenshots are recaptured in the shared media session** (public-presence step 16 + launch-kit step 8), blocked on quality-pass steps 6–7, and copied into both `apps/www/public/tour/` and `apps/test/public/tour/`. | launch-infra (step 10), public-presence (step 16), launch-kit (step 8) |
| 8 | Bookkeeping | **Each spec's final step edits `v0.1.0-launch-plan.md` and `backlog.md` directly.** The "don't edit" rule applied only while the specs were being written. `bookkeeping.md` proposal files are dropped. Handoffs to sibling specs were applied through this review, not at the end. | launch-infra (decision 18, step 21), launch-kit (decision 7, step 23) |
| 9 | Re-seeding | **`seed:reinit`** (patch mode, `apps/www/convex/seed.ts`) everywhere. P-021 in `standards/preferences.md` is amended to name it; public-presence step 10 makes that edit. | public-presence (steps 10, 13, 14, 18), launch-kit (step 9), all verify lines |
| 10 | Private plans out of the public repo | **Amended 2026-11-22 (developer):** `.agent/` stays tracked. Private business files live only in the git-ignored `.agent/docs/business/` (moved there 2026-11-17); the cleanup ships with the next normal commit. No history rewrite. Customer names are not private. (Was Option A: move the whole `.agent/` to the central `../agents` link.) | public-presence (step 15), launch-kit (decision 7 wording) |

## Dependency edges these decisions add

- launch-infra step 13 (`/privacy`) and quality-pass step 11 (`/accessibility`) → after public-presence steps 1–2.
- launch-infra steps 17–20 (N) → after quality-pass step 12, M committed, **and** public-presence steps 10, 13 and 14. That way N's exclusion list (decision 6) runs against the final www and no second sync is needed. Launch-kit step 9 is **not** required (amended 2026-11-07): its posts and the `launch-week` page are excluded from the templates by type, and L step 18 checks the scaffold.
- public-presence step 17 (README quick start) → after launch-infra step 19.
- Shared media session (public-presence 16, launch-kit 8, launch-infra `/tour` recapture) → after quality-pass steps 6–7.
- quality-pass step 13 (K conformance review) → after M committed, launch-infra step 7 and public-presence step 14. Its scope widened to cover launch-infra steps 2–7 and public-presence step 14 (developer, 2026-11-07). launch-infra steps 17–20 (N) → also after quality-pass step 13.
- Presence and the viewer facepile stay off every public surface, as public-presence decision 5 says (developer, 2026-11-07). They remain an internal post-0.1.0 item (`backlog.md`, `post-v0.1.0-plan.md`).

## LEGAL (2026-11-29)

Binding for the LEGAL, PAY and NOTIFY specs and the phase-E deploy (`v0.1.0-final-sprint.md`).

| # | Topic | Decision | Specs that change |
|---|---|---|---|
| L1 | Legal entity on the site | `LEGAL_ENTITY_NAME` in `apps/www/convex/seed.ts` is `VexCMS LLC` from the start (developer, 2026-11-29). Submit the domain to Paddle's review only after the state confirms the LLC-2 rename and Paddle's name of record is updated. | PAY, phase C/E |
| L2 | Founding members listing | Opt-in after checkout; a display name the buyer chooses, never the billing name; opt-out by email to business@; removed on refund. | PAY |
| L3 | Discord | Receives no personal data, only the event type, amount and a dashboard link. The privacy notice doesn't name Discord. | NOTIFY |
| L4 | Prod `pages` wipe | FAQ `answer` is richtext, so prod `pages` is emptied before the deploy that ships it, then reseeded (final sprint § 7). | phase E |
| L5 | Policies | Terms, refunds and privacy are `policies` documents at `/terms`, `/refunds` and `/privacy`, and open in a modal on soft navigation. The old `privacy` page row is gone. | REVIEW |
| L6 | `/services` inquiries | `mailto:agency@vexcms.dev`; no form, so nothing is stored and NOTIFY has no inquiry hook. | NOTIFY |

## PAY (2026-12-02)

Binding for NOTIFY, phase E and Release. Details: `.agent/docs/specs/2026-12-01-paddle-founding-checkout/`.

| # | Topic | Decision | Specs that change |
|---|---|---|---|
| P1 | NOTIFY hook | `apps/www/convex/founding/notify.ts` `notifyFoundingEvent` (internal action) is the single hook. The webhook schedules it fire-and-forget on a status change. Its payload is `{ type, transactionId, amount, currency }`, with `type` one of `sale`, `refund`, `partialRefund`, `dispute`, `disputeReversed`, `disputeWarning` or `overCapRefundFailed`. It never carries a name or email (L3). Today it logs one JSON line; NOTIFY replaces the body with its Discord post. | NOTIFY |
| P2 | Environment switch | Production runs on the sandbox until Release. The switch is env only: the Convex vars `PADDLE_ENV`, `PADDLE_API_KEY` (runtime, `customer.read` + `adjustment.write`), `PADDLE_WEBHOOK_SECRET`, `PADDLE_FOUNDING_PRODUCT_ID`, `PADDLE_FOUNDING_PRICE_ID` and `FOUNDING_SEAT_CAP`, plus Vercel `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`/`NEXT_PUBLIC_PADDLE_ENV`. The order is in `go-live.md`. | phase E, Release |
| P3 | Webhook URL | `https://<deployment>.convex.site/paddle/webhook` (a Convex HTTP action, not a www route). `scripts/paddle.mjs destination` owns its creation and the secret. | phase E, Release |
| P4 | CSP | `apps/www/src/lib/csp.ts` allows the Paddle CDN (`script-src`/`style-src`/`connect-src`) and the `buy` frames (`frame-src`), both sandbox and live, as measured on a prod build. | REVIEW |
| P5 | Privacy promise | Paddle.js loads only when a buyer opens a checkout, so there's no PricePreview. Any later pricing UI must keep this. | REVIEW, NOTIFY |
| P6 | What founding membership sells | Developer, 2026-12-02 (revised the same day). Until Pro launches, members get priority on their own **bug reports** (feature requests excluded), and their votes on roadmap and feature-request discussions count **10×**. When Pro launches, the bug priority ends and members get Pro free for their own projects. The free Pro licence is a stated thank-you, not the purchase. The GitHub username and the optional README display name are collected **before payment** on `/founding` and sent as Paddle checkout `customData`; the webhook re-validates them and stores them (`foundingMembers.githubUsername`, `foundingListings`). Payment-link checkouts get the same form after paying. The 2027-12-31 "nothing shipped" refund clause is removed; the 14-day refund remains. Changed: `/founding`, Terms, Refunds, Privacy (Paddle carries the username and display name), and the Paddle product copy. Still open: `04-pricing.md`; Paddle's written answer on the pre-order question and the tax category (`go-live.md` § 1); how the 10× votes are tallied. | REVIEW, Release |
