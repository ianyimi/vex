# Legal pages, /founding and /services — manual checklist

Verifies the terms, refund policy and privacy notice (the `policies` collection and its modal),
the `/founding` and `/services` pages, richtext FAQ answers, the footer, and the stale-copy
pass. Run it on `apps/www` at http://localhost:3030 against the dev deployment
`strong-anteater-637`. Rows 32–34 use `apps/test` at :3020, and row 35 uses a fresh scaffold.

The Agent column is ✅ for rows the agent ran on 2026-11-29 and saw pass. Rows marked ☐ were not
run by the agent; the reason is in brackets. Re-run the ✅ rows too if anything changed since.

## Setup

- Running: `pnpm www:dev:vex` (one instance only; a second watcher doubles every log line) and
  `next dev` for www on :3030. Rows 32–34 also need `next dev` for `apps/test` on :3020.
- Content seeded: `pnpm --filter www seed:reinit`. It should list `policy:terms`,
  `policy:refunds`, `policy:privacy`, `page:founding` and `page:services`, and no `page:privacy`.
- Admin rows (24–27): sign in at `/auth/sign-in` with an admin account on the dev deployment.
- Browser devtools open on the Console tab. Any red error, or the Next.js "Issue" badge in the
  bottom-left corner, fails the row you're on.

## Checks

### Policies: full pages

| #   | Area     | Steps                                         | Expected                                                                                                                                                                          | Agent |
| --- | -------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1   | Terms    | Open http://localhost:3030/terms in a new tab | Full page with site header and footer; h1 "Terms of service"; "Last updated November 29, 2026"; sections from "Who we are" to "Contact"; no dialog                                   | ✅    |
| 2   | Refunds  | Open http://localhost:3030/refunds            | Full page; h1 "Refund policy"; sections "14 days, no questions asked" … "Contact"                                                                                                  | ✅    |
| 3   | Privacy  | Open http://localhost:3030/privacy            | Full page; h1 "Privacy notice"; it opens with "Who we are" and the registered address. The old Privacy FAQ page (accordion) is gone                                                 | ✅    |
| 4   | SSR      | View page source (`Cmd+Option+U`) on `/terms` | The text "Paddle.com is the merchant of record" is in the HTML source, not only after JavaScript runs                                                                              | ✅    |
| 5   | Sitemap  | Open http://localhost:3030/sitemap.xml        | Contains `/terms`, `/refunds`, `/privacy`, `/founding` and `/services`                                                                                                             | ✅    |

### Policies: modal

| #   | Area               | Steps                                                                                         | Expected                                                                                                              | Agent                          |
| --- | ------------------ | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 6   | Open from footer   | On `/`, scroll to the footer, click **Terms**                                                 | A dialog titled "Terms of service" opens over the home page; the address bar changes to `/terms`                       | ✅                             |
| 7   | Scrolling          | In that dialog, scroll the text                                                               | Only the dialog body scrolls; the page behind stays still; the dialog fits the window                                  | ✅                             |
| 8   | Close with Esc     | Press `Esc`                                                                                   | Dialog closes; the address bar is back to `/`; the page is where you left it                                           | ✅                             |
| 9   | Close button       | Open **Privacy** from the footer, click the ✕ in the dialog                                   | Dialog closes and the URL goes back to the page you were on                                                           | ✅                             |
| 10  | Reload             | Open **Refunds** from the footer, then reload (`Cmd+R`)                                       | The full Refund policy page (row 2) loads, with no dialog                                                             | ✅                             |
| 11  | Back / Forward     | Open **Terms** from the footer on `/features`, close it, press the browser's Forward button    | The Terms dialog reopens over `/features`                                                                              | ✅                             |
| 12  | Link inside text   | On `/founding`, expand "What are the terms?", click **terms**                                 | The Terms dialog opens over `/founding`; `Esc` returns to `/founding`                                                  | ✅                             |
| 13  | Link inside modal  | Open **Terms** from the footer, click **refund policy** inside it                             | The dialog switches to "Refund policy" and the URL becomes `/refunds`. Closing it goes back to the Terms dialog; closing again returns to the page you started on (each document is one history step) | ✅                             |
| 14  | New tab            | On `/founding`, expand "What are the terms?", `Cmd+click` **terms**                           | `/terms` opens in a new tab as the full page; the current tab doesn't open a dialog                                    | ☐ (the agent's browser couldn't drive a second tab) |
| 15  | Mobile             | Devtools device toolbar at 375 × 740, open **Privacy** from the footer                         | The dialog fits the screen width with side margins and scrolls inside; no sideways page scroll                         | ✅                             |
| 16  | Keyboard           | On `/`, `Tab` to the footer **Terms** link, press `Enter`; then `Tab` inside the dialog         | Dialog opens; focus moves into it and cycles within it; the focus ring is visible; `Esc` returns focus to the page    | ☐ (not run)                    |
| 17  | Auth modal intact  | On `/`, click **Sign in** in the header, then `Esc`                                            | The sign-in dialog opens at `/auth/sign-in` and closes back to `/`, the same as before this change                      | ✅                             |
| 17a | Open as page       | Open **Terms** from the footer, click **Open as page** next to "Last updated"                  | The full Terms page loads (no dialog), URL `/terms`                                                                     | ✅                             |
| 17b | Modal load failure | Stop the Convex dev deployment (or go offline), click **Privacy** in the footer               | The current page stays; the browser loads `/privacy` as a full page (its own error state), never a blank screen        | ☐ (needs a broken backend; covered by `@policy/error.test.tsx`) |

### FAQ answers (richtext)

| #   | Area              | Steps                                                                 | Expected                                                                                                                                   | Agent |
| --- | ----------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| 18  | Cost answer links | On `/`, open the FAQ "What does it cost?"                             | A second paragraph with links **founding member** and **services**; each opens its page (normal page navigation, not a dialog)             | ✅    |
| 19  | No hydration error | Load `/`, `/founding`, `/services`, `/terms`, `/accessibility` with devtools open | No console error and no Next.js "Issue" badge on any of them                                                                  | ✅    |
| 20  | Accessibility FAQ | On `/accessibility`, open "Who do I contact about this?"              | "Questions about accessibility or this page: hello@vexcms.dev."                                                                              | ✅    |
| 21  | Admin editor      | Admin → Pages → Home → FAQ block → an answer: add a link with the editor toolbar, save, publish, reload `/` | The answer edits in the rich text editor; the link shows on `/` and works                                                    | ☐ (needs a signed-in admin) |

### /founding and /services

| #   | Area            | Steps                                                          | Expected                                                                                                                                                                       | Agent                            |
| --- | --------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| 22  | Founding page   | Open `/founding` and expand each question                      | Price, coverage, the ramp sentence, the seat cap, "today vs later", the terms bullets, the opt-in listing answer; both business@vexcms.dev mentions are `mailto:` links. **No buy button** (PAY adds it) | ☐ (content is yours to approve)  |
| 23  | Services page   | Open `/services`, expand each question, click **Email agency@vexcms.dev** | Package scope, fixed price and hour cap, hourly range, 50/50 payment, 10-business-day sign-off, the "invoiced through Stripe, not Paddle" line; the button opens your mail app addressed to agency@vexcms.dev | ☐ (mail app; content approval) |
| 24  | Not in the nav  | Look at the header on any page                                 | Header still shows only Features, Roadmap, Docs; no Founding or Services                                                                                                        | ✅                               |
| 25  | Footer order    | Look at the footer link row                                     | … Licence, Terms, Refunds, Privacy, Accessibility, Founding, Services, Convex, Convex docs                                                                                       | ☐ (seed checked, not looked at) |
| 26  | README          | Read `README.md` `## Sponsors`                                   | One line linking https://vexcms.dev/founding and https://vexcms.dev/services                                                                                                     | ✅                               |

### Admin and data

| #   | Area             | Steps                                                                              | Expected                                                                                                          | Agent              |
| --- | ---------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------ |
| 27  | Collection       | Admin sidebar → **Policies**                                                        | Three documents: Terms of service, Refund policy, Privacy notice, all published                                     | ☐ (signed-in admin) |
| 28  | Data             | `cd apps/www && npx convex data policies`                                           | 3 rows, slugs `terms`, `refunds`, `privacy`, all `vex_status: published`                                            | ✅                 |
| 29  | Draft + preview  | Edit Terms in the admin (add a word), open live preview                             | The preview at `/terms` shows the unsaved word; the public `/terms` doesn't change until you publish                  | ☐ (signed-in admin) |
| 30  | Demo visitor     | Signed out, open `/admin`                                                           | Policies is listed and read-only; no create/edit/delete                                                             | ☐ (not run)         |
| 30a | Publish purges cache | Edit and **publish** Terms in the admin, then load `/terms` in a private window             | The change shows immediately (the save purges `/terms`), not after the 1-hour cache                                   | ☐ (signed-in admin) |
| 30b | Meta description   | View source on `/terms`, `/refunds`, `/privacy`                                                | Each has its own `<meta name="description">`, matching the policy's Description field                               | ✅                  |

### Content you must approve (before Paddle sees it)

| #   | Area     | Steps                    | Expected                                                                                                                                                                                                       | Agent |
| --- | -------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 31  | Wording  | Read all of `/terms`, `/refunds`, `/privacy`, `/founding`, `/services` | The entity is "VexCMS LLC" everywhere (terms, privacy, the services payment answer) with the Sacramento registered-agent address; the merchant-of-record sentence is in the terms; refunds say 14 days plus the 2027-12-31 rule; prices match `04-pricing.md`; the liability cap (12 months' payments) and the services hero line are acceptable to you. The clauses marked for the lawyer are listed by `rg -n "LAWYER REVIEW" apps/www/convex/seed.ts` | ☐ (yours) |

### Stale-copy pass

| #   | Area                 | Steps                                                                 | Expected                                                                                                          | Agent |
| --- | -------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----- |
| 32  | Tab title            | Look at the browser tab on `/` (www) and http://localhost:3020/ (apps/test) | "Home \| VexCMS", never "Vex CMS"                                                                                  | ✅ www / ☐ test |
| 33  | Field count          | `/` stats, `/features` first card, `/roadmap` first item (www and :3020) | All say 20 / "Twenty field types" / "20 Field Types", and the lists include keyValue, bytes, variant and commitTs   | ✅ www / ✅ test roadmap |
| 34  | apps/test privacy    | http://localhost:3020/privacy → "Who do I contact about this?" and "Do you send email?" | "Questions about privacy or this notice: hello@vexcms.dev." and the Buttondown line with "Legal basis: your consent…" | ✅ contact / ☐ email line |
| 35  | Template scaffold    | `pnpm create vexcms@alpha` from the local build (or `node scripts/scaffold-smoke.mjs` then run the scaffold), open its home page | The FAQ answers render as rich text with no hydration error; the roadmap shows the shipped items; no "Vex CMS" or "generates queries" text | ☐ (scaffold-smoke checks files only) |

## Not covered

- The buy button, checkout, the opt-in for the Founding members list and refund webhooks: PAY.
- Discord and email notifications: NOTIFY.
- Production: prod `pages` must be emptied before the deploy that ships the richtext FAQ, then
  reseeded (final sprint § 7). Re-run rows 1–13, 18–20 and 22–25 on https://vexcms.dev after
  `seed:reinit --prod`.
- Whether support@, agency@ and business@ deliver: final sprint § 5.

## Results

- Date / run by:
- ❌ rows and what happened:
