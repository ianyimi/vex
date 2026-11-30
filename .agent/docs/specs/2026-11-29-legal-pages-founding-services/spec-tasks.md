---
status: draft
spec_id: 2026-11-29-legal-pages-founding-services
touches: []
prompt_version: 1
---

# 2026-11-29-legal-pages-founding-services — Tasks

LEGAL (`v0.1.0-final-sprint.md` § 4): Paddle-ready terms, refund policy and privacy notice on
`apps/www`, plus the `/founding` and `/services` pages, so Paddle's account and domain review can
pass and both business pages exist at launch. Agent-implemented (developer, 2026-11-29).

Prices, page copy and custom terms are read from the git-ignored
`.agent/docs/business/plan/04-pricing.md` and `07-legal-and-ops.md` and written ONLY into
`apps/www/convex/seed.ts`. This spec, the board and every other tracked file name sections, never
wording or numbers.

Verified current behaviour (2026-11-29):
- `apps/www` has no `mailto:` link and no `<form>` (src and convex).
- The privacy page is a `pages` row (Hero + FAQ, `seed.ts` `privacyPageDoc`). Its FAQ answers
  "Does this site use cookies?" and names hello@vexcms.dev; the accessibility page's contact
  answer copies the privacy wording ("Questions about privacy or this page").
- FAQ `answer` is `text()`, `v.string()` in `vex.schema.ts`, rendered as `{faq.answer}`. Markdown
  and URLs render literally (LI-13).
- The only "Sponsors section" is `README.md` `## Sponsors` / `### Founding members`.
- Base UI's accordion unmounts closed panels; only the first FAQ answer is in SSR HTML.
- `@auth/(.)auth/[pathname]` is the app's intercepting-route modal (Dialog, `router.back()` on
  close); a direct load renders the full page.
- `posts` (slug + richtext `body`, drafts, live preview, `getBySlug`/`getBySlugPreview`/
  `publishedSlugs`) is the closest collection to a policy document.
- `RichText` (`@vexcms/richtext-plate/render`) renders `a` nodes as plain `<a href>`, so an
  internal link inside richtext hard-navigates.
- Prod Convex (`usable-bee-730`) already holds seeded `pages` rows with string FAQ answers.

## Step 1 — Board rows and locks [agent]
Why: the coordination board is the shared-file protocol; `seed.ts`, `e2e/routes.data.js` and the
root layout are shared.
Verify: `.agent/docs/product/launch-coordination.md` carries a `### LEGAL` table whose rows match
Steps 2–8, and the session table lists LEGAL.
- [ ] Add LEGAL to the session table and a `### LEGAL — legal pages, /founding, /services` status table (LEGAL-1…LEGAL-8)
- [ ] Add `apps/www/e2e/routes.data.js` to § Locks (the lock row names `routes.ts`, the file is `routes.data.js`)

## Step 2 — Richtext node builders and `RichTextContent` [agent]
Why: seed content and FAQ defaults need a readable way to write Plate nodes (paragraphs, headings,
bullet items, links). Internal links inside richtext must soft-navigate so `/terms`, `/refunds`
and `/privacy` open in the modal.
Verify: `pnpm --filter www test -- richTextNodes RichTextContent` green; `pnpm --filter www typecheck`.
- [ ] `apps/www/src/lib/richTextNodes.ts` + `richTextNodes.test.ts`
- [ ] `apps/www/src/components/RichTextContent.tsx` + `RichTextContent.test.tsx`

## Step 3 — FAQ answers become richtext (www) [agent]
Why: answers need real links (the "What does it cost?" FAQ links `/founding` and `/services`;
LI-13's literal URLs); the developer chose a richtext field over autolinking.
Verify: `vex generate` clean; `pnpm --filter www typecheck && pnpm --filter www test`; on dev,
after the migration, `/`, `/accessibility` and `/privacy` render every FAQ answer with clickable
links.
- [ ] `apps/www/src/vexcms/blocks/FAQ/config.ts` — `answer: richtext(...)`, defaults through the builders
- [ ] `apps/www/src/vexcms/blocks/FAQ/index.tsx` — renders `RichTextContent`
- [ ] Regenerate `apps/www/convex/vex.schema.ts`, `apps/www/src/vex.types.ts`
- [ ] `apps/www/convex/seed.ts` — every existing FAQ answer through the builders (same words; existing URLs become links; the accessibility contact answer names accessibility)
- [ ] Update every test that builds FAQ data with string answers
- [ ] Dev migration: empty the `pages` table (`convex import --table pages --replace`), let the running `convex dev` push, `seed:reinit`

## Step 4 — `policies` collection, queries, routes and modal [agent]
Why: terms, refunds and privacy are long richtext documents an editor maintains in the admin, at
public URLs that return 200 (Paddle), opening in a scrollable modal on soft navigation.
Verify: `vex generate` clean; `pnpm --filter www typecheck && pnpm --filter www test`; the admin
lists Policies; `/terms` returns 404 until Step 5 seeds it.
- [ ] `apps/www/src/db/constants/index.ts` — `TABLE_SLUG_POLICIES`, `POLICY_SLUGS`
- [ ] `apps/www/src/vexcms/collections/policies.ts` + barrel, `vex.config.ts`, `auth/access.ts` (demo `user` role read-only)
- [ ] `apps/www/convex/policies.ts` — `getBySlug`, `getBySlugPreview`, `publishedSlugs`
- [ ] `apps/www/src/components/PolicyContent.tsx` (full page, live preview) and `PolicyModal.tsx` (Dialog)
- [ ] Routes: `(frontend)/(site)/{terms,refunds,privacy}/page.tsx`
- [ ] Slot: `app/@policy/{default,page}.tsx`, `[...catchAll]/page.tsx`, `(.)terms`, `(.)refunds`, `(.)privacy`; root `layout.tsx` renders `policy`
- [ ] `apps/www/src/lib/metadata.ts` — `generatePolicyMetadata`
- [ ] `apps/www/src/app/sitemap.ts` — policy entries
- [ ] `apps/www/e2e/routes.data.js` — `/terms`, `/refunds`, `/founding`, `/services`

## Step 5 — Seed content [agent]
Why: the pages Paddle reviews and the business pages, built from Paddle's minimums plus the
business plan's decided wording.
Verify: `seed:reinit` on dev reports `policy:terms`, `policy:refunds`, `policy:privacy`,
`page:founding`, `page:services` created and `page:privacy` absent; every route returns 200 on
:3030; the footer shows the new links.
- [ ] Entity constants: legal name, registered address, last-updated date
- [ ] Policies: terms, refund policy, privacy notice (structure in spec.md Step 5; `// LAWYER REVIEW:` above each marked clause)
- [ ] Pages: `/founding` (no buy button), `/services` (mailto CTA); old `privacy` page doc removed from the seed
- [ ] Home "What does it cost?" answer links `/founding` and `/services`
- [ ] Footer: Terms, Refunds, Founding, Services
- [ ] `apps/www/convex/seed.test.ts` — the reinit report lists the new documents

## Step 6 — Template port: richtext FAQ in `marketing-site` [agent]
Why: `apps/www` is the marketing overlay's source of truth; the FAQ block must not drift
(developer chose to port in this spec).
Verify: `node scripts/template-diff.mjs --app apps/www` shows no FAQ/richtext drift;
`node scripts/scaffold-smoke.mjs --bare` and `node scripts/scaffold-smoke.mjs` exit 0.
- [ ] Template `richTextNodes.ts`, `RichTextContent.tsx`, FAQ `config.ts` + `index.tsx`
- [ ] Template `convex/seed.ts` FAQ answers through the builders
- [ ] Regenerate template `convex/_generated/*`, `convex/vex.schema.ts`, `src/vex.types.ts`
- [ ] Translation-table row in the wp2 spec if missing; `harness-changelog.md` line

## Step 7 — Docs and cross-spec records [agent]
Why: other sessions (PAY, NOTIFY, phase E deploy) inherit LEGAL's decisions.
Verify: each listed file carries the change; no price or terms wording in any tracked file
other than `apps/www/convex/seed.ts`.
- [ ] `README.md` `## Sponsors` — one line linking `/founding` and `/services`
- [ ] `v0.1.0-final-sprint.md` — § 5 groups add `business@`; § 7 prod `pages` wipe before the deploy; NOTIFY prompt: no personal data to Discord; PAY prompt: listing consent per LEGAL
- [ ] `launch-cross-spec-decisions.md` — LEGAL entries
- [ ] `backlog.md` — nothing (template port is in scope)

## Step 8 — Live verification [agent]
Why: route, modal, SSR and accessibility behaviour only show on the running app.
Verify: every check below observed on :3030.
- [x] `/terms`, `/refunds`, `/privacy`, `/founding`, `/services` return 200 with full text in the HTML
- [x] Footer link → modal opens with the URL changed; Esc/close returns; reload renders the full page
- [x] A `/terms` link inside richtext opens the modal
- [x] axe on the five new routes (light and dark), 0 violations

## Step 9 — Manual checklist [agent]
Why: the developer's own acceptance pass, written after live verification has passed.
Verify: `manual-checklist.md` exists, every row marked ✅/❌/☐, the ☐ rows handed to the developer.
- [x] `manual-checklist.md`: policy pages and modal, richtext FAQ, /founding and /services, admin and data, content approval, stale-copy pass
