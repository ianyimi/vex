# PAY — Manual checklist (developer)

The agent checked everything on the left in this session (see `sandbox-tests.md`). These checks need
human eyes, or need the developer's accounts.

| # | Check | Where | Status |
|---|---|---|---|
| 1 | Make one sandbox purchase yourself on :3030 `/founding`, filling in a GitHub username and ticking the README box. Check that the form (pay button shows a spinner while the overlay opens), the overlay and the success panel (spinner, then "Bug reports from @… get priority." and the listed line) feel right in light and dark. Reload the page afterwards — the paid checkout must not reopen (the completed `_ptxn` is stripped from the URL). | browser | ☐ |
| 1b | Buy again leaving the GitHub username and README box empty. The success panel must offer the opt-in details form (no data was collected to report back), same as a payment-link purchase. | browser | ☐ |
| 1c | Layout: the error line under the form and the status line in the success panel hold their height whether or not they're showing text (no shift when an error appears, or between the pending spinner and the settled status). | browser | ☐ |
| 2 | Paddle sends the sandbox receipt email (Paddle doesn't email `example.com`; use your own address). | inbox | ☐ |
| 3 | Copy on the block: heading, subheading, the GitHub and README fields, button, note, sold-out, success, saved-username and over-cap text, and the FAQ items (`apps/www/convex/seed.ts`, block `founding-checkout`). Review it in the phase-G REVIEW pass, against the terms and refund policy. | seed | ☐ |
| 4 | Keyboard only: Tab to the button, Enter opens the overlay, Esc closes it and returns focus; after paying, focus lands on the success heading. | browser | ☐ |
| 5 | Screen reader: the panel announces the pending, listed and over-cap states (`role="status"`). | VoiceOver | ☐ |
| 6 | Admin: `foundingMembers`, `foundingListings` and `paddleEvents` are read-only for admin and absent for others. | :3030 admin | ☐ |
| 7 | Delete the sandbox test rows on dev if you don't want them (`foundingMembers`, `foundingListings`, `paddleEvents`; they come from 7 sandbox buyers). | Convex dashboard | ☐ |
| 8 | The sandbox runtime key has only `customer.read` + `adjustment.write`. | Paddle sandbox | ☐ |
| 9 | Commit: the new package, `scripts/paddle.mjs`, the www wiring and the docs. No secrets are tracked: `.env.local` and `paddle-catalog.json` are git-ignored. | lazygit | ☐ |
| 10 | Phase E and Release: follow `go-live.md` (§ 0b, then §§ 1–6). | — | ☐ |

Verified by the agent:
- 17 sandbox scenarios;
- prod-build CSP through a full purchase with 0 violations;
- axe on `/founding`, idle in light and dark plus the success panel, with 0 violations;
- www: 279 tests pass, typecheck and lint clean;
- `@vexcms/paddle`: 41 tests pass, typecheck clean.
