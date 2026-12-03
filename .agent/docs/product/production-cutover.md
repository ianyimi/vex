# Production cutover runbook

Email and account moves, then the production deploy. It combines the final sprint § 5 (email and
accounts) and § 7 (deploy) with what PAY adds (`specs/2026-12-01-paddle-founding-checkout/go-live.md`
§ 0b). Production keeps running on the Paddle **sandbox** until Release.

Work top to bottom. Each part assumes the earlier parts are done.

---

## Part 1 — Email (Google Workspace)

One paid user, `zaye@vexcms.dev`. Every other address is a free Google Group that delivers to it.
SPF and DKIM are already set up (done during the Gmail setup).

### 1.1 Groups

Create each group in **Google Admin → Directory → Groups → Create group**:

| Address | Used for |
| --- | --- |
| `support@` | Terms and Refunds contact, general support |
| `security@` | `SECURITY.md`, README |
| `hello@` | Code of conduct, privacy notice |
| `agency@` | `/services` inquiries |
| `business@` | `/founding`, founding-listing opt-outs |
| `billing@` | Vendor billing and alert contact (Vercel, Convex, Paddle, …) |
| `dmarc@` | DMARC reports (Part 1.3) |

For each group:
- [ ] **Access settings → Who can post → Anyone on the web.** Without this, mail from outside the
      domain bounces.
- [ ] Make `zaye@` a member, with delivery set to **Each email**.
- [ ] In Gmail (as `zaye@`): **Settings → Accounts → Send mail as → Add another email address**.
      Enter the group address and leave "Treat as an alias" ticked, so you can reply as that address.
- [ ] Gmail filter: `to:(<address>)` → apply the label `<address>`, so each inbox is separable.

### 1.2 Account safety

- [ ] **Admin → Security → 2-Step Verification**: enforce it, and turn it on for `zaye@`.
- [ ] Put the backup codes and the recovery phone/email in the password-manager vault.
- [ ] Onboarding card: a profile photo on `zaye@`, the V mark as the Workspace logo, and a
      text-only signature ("Name, Founder, VexCMS, vexcms.dev").
- [ ] Test every address: send from an outside account (a personal Gmail), check it arrives with
      the right label, then reply **as** that address and check the outside account receives it.

### 1.3 DMARC

**What it is.** SPF lists the servers allowed to send mail as `@vexcms.dev`. DKIM signs each message
so receivers can check it wasn't forged or changed. DMARC is the policy on top. It tells receiving
servers (Gmail, Outlook, …) what to do with mail that claims to be from `vexcms.dev` but fails both
SPF and DKIM, and where to send daily reports of what they saw. Without DMARC, anyone can spoof
`billing@vexcms.dev` more easily, and Gmail and Yahoo increasingly spam-folder or reject bulk mail
from domains without it.

**The policy (`p=`) has three levels:**
- `none`: deliver everything as usual, just send reports. This is safe to start with, because
  nothing you send can break.
- `quarantine`: mail that fails goes to spam.
- `reject`: mail that fails is refused.

You start at `none`, read the reports for a few weeks to confirm that only Google sends as
`vexcms.dev`, then tighten.

**Add the record (Namecheap):**
1. Namecheap → **Domain List** → `vexcms.dev` → **Manage** → **Advanced DNS** tab.
2. **Add new record** → type **TXT Record**.
3. **Host:** `_dmarc` (Namecheap appends `.vexcms.dev` itself; don't type the domain).
4. **Value:** `v=DMARC1; p=none; rua=mailto:dmarc@vexcms.dev`
   - `v=DMARC1`: the version tag. It must come first.
   - `p=none`: the monitor-only policy.
   - `rua=mailto:…`: where receivers send the daily aggregate reports (zipped XML). That's why
     `dmarc@` exists; give it a Gmail label and skip the inbox.
5. **TTL:** Automatic. Save with the green tick.
- [ ] Record added.
- [ ] **Check it** (DNS can take from minutes up to an hour):
  - Google Admin Toolbox **CheckMX** (`toolbox.googleapps.com/apps/checkmx/`) → enter
    `vexcms.dev`. SPF, DKIM and DMARC should all show green.
  - Or in a terminal, `dig +short TXT _dmarc.vexcms.dev`, which should print the value above.
- [ ] Send yourself a mail from `zaye@` to an outside Gmail. There, open **⋮ → Show original**.
      The header should read `SPF: PASS`, `DKIM: PASS` and `DMARC: PASS`.

**Over the next 2–4 weeks:**
- Reports start arriving at `dmarc@` within a day or two, as `.zip` / `.xml.gz` attachments, one per
  receiver per day. They are hard to read raw. A free viewer (dmarcian's XML-to-human converter, or
  Postmark's free weekly DMARC digest) shows which IPs sent as your domain, and whether each passed.
- What you want to see: every source is Google (`google.com` / `_spf.google.com`) and passes.
- Anything else that sends as `@vexcms.dev` must be added to SPF and have DKIM set up **before** you
  tighten the policy. Examples: a future newsletter or transactional email provider, or a
  `notifications@` address. Otherwise that provider's mail starts going to spam.

**Tighten (after 2–4 clean weeks):**
- [ ] Edit the same TXT record: change `p=none` to `p=quarantine`. Keep the rest unchanged.
- Later (optional), once you're confident: `p=reject`.

---

## Part 2 — Account moves (before deploying)

- [ ] **Decide whether `ianyimi/vex` moves to the `vexcms` GitHub org.** If yes, do it first as its
      own session. It touches about 100 references in 52 files, `npx skills add ianyimi/vex`,
      package `repository` fields, `FUNDING.yml` and the Vercel Git connection, and the review
      should read final URLs.
- [ ] **GitHub:** Settings → Emails → add `zaye@vexcms.dev` and verify it. Under
      Notifications → Custom routing, send the repo and org to it.
- [ ] **Vercel** (human queue LI-15):
  1. Sign in as `zaye@` and create a Pro team **VexCMS**, with `billing@` as the billing email.
  2. Invite your old account as a member.
  3. From the old account: www project → **Settings → General → Transfer** to VexCMS, then the same
     for docs. There's no downtime; env vars and domains move with the project.
  4. On the new team: reconnect Git (Settings → Git) and re-add any integrations.
  5. Remove the old account from the team once everything builds.
  6. **Spend Management:** an on-demand budget, pause production on, notifications at
     50/75/100 %, SMS at 100 %. Record the numbers in `operations.md`.
  7. DNS stays at Namecheap, so mail is unaffected. Still, send one test email afterwards.
- [ ] **Convex** (LI-9):
  1. Sign in as `zaye@` and create the team **vexcms** → Billing → upgrade to **Starter** (a transfer
     needs one paid team).
  2. Invite your old account as an admin.
  3. From the old account: www project → **Project Settings → Transfer** to `vexcms`. Production
     `usable-bee-730` keeps its URL, data, env vars and deploy keys, so nothing downstream changes,
     including the future Paddle webhook URL `https://usable-bee-730.convex.site/paddle/webhook`.
  4. **Spending limits:** a warning threshold (e.g. $20/mo) and a disable threshold (e.g. $100/mo).
     Usage email alerts go to `billing@`.
  5. Delete the leftover test projects listed in the human queue (LI 2026-11-10, SK-3, PM-3).
- [ ] **npm:** account email → `zaye@`; check the `@vexcms` org owners (add a second owner).
- [ ] **Paddle** (sandbox and later live): account and notification contacts → `business@` /
      `zaye@`; billing → `billing@`.
- [ ] **Namecheap, UptimeRobot, Buy Me a Coffee, Product Hunt, DevHunt:** account email → `zaye@`;
      billing and alert contacts → `billing@`.

---

## Part 3 — Deploy to production

1. [ ] **Commit** the outstanding work (the PAY integration is uncommitted). Push `dev` and wait for
       CI to go green.
2. [ ] Run the package-manager workflow once before the first merge to `master`:
       `gh workflow run scaffold-package-managers.yml --ref dev`.
3. [ ] **Empty production `pages` before merging.** Vercel's build runs `convex deploy`
       (`apps/www/vercel.json`), and the schema push fails while old plain-text FAQ answers exist:
       ```
       printf '' > /tmp/empty.jsonl && pnpm --filter www exec convex import --prod --table pages --replace -y /tmp/empty.jsonl
       ```
       (Or: Convex dashboard → `usable-bee-730` → Data → `pages` → Clear table.) Public pages 404
       until step 5.
4. [ ] **Merge `dev` → `master`.** Vercel builds the workspace packages (including `@vexcms/paddle`),
       runs `convex deploy` to `usable-bee-730`, then `next build`.
5. [ ] **Reseed production:** `pnpm --filter www exec convex run seed:reinit --prod`. Check that `/`,
       `/founding`, `/terms`, `/refunds` and `/privacy` render.
6. [ ] **Docs:** production deploy on the new Vercel team.
7. [ ] **Telemetry:** add the domain `telemetry.vexcms.dev` to the www Vercel project (routed to
       `/api/telemetry`), add the Vercel Firewall rate-limit rule on `/api/telemetry`, then send
       one event and confirm it lands.
8. [ ] **Agent access (LI-8):** make `npx convex run … --prod` / `npx convex data … --prod` work for
       the agent's read-only checks.
9. [ ] **PAY on the sandbox** (`go-live.md` § 0b):
   - Production Convex env (`pnpm --filter www exec convex env set <NAME> <value> --prod`):
     - `PADDLE_ENV` = `sandbox`
     - `PADDLE_FOUNDING_PRODUCT_ID` = `pro_01m8t5n1enc7qbepteea5jdeq4`
     - `PADDLE_FOUNDING_PRICE_ID` = `pri_01m8t5n1jfs3xz417n5f7e7w54`
     - `FOUNDING_SEAT_CAP` = `30`
     - `PADDLE_API_KEY`: the sandbox **runtime** key (`customer.read` + `adjustment.write`). Run
       it without a value and paste the key at the prompt.
   - Leave `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` **unset** in Vercel production. `/founding` then
     shows "The founding checkout isn't open yet." until Release.
   - Optional one-off test: set the sandbox token and `NEXT_PUBLIC_PADDLE_ENV=sandbox` in Vercel
     and redeploy. Then run
     `node --env-file=apps/www/.env.local scripts/paddle.mjs destination --env sandbox --url https://usable-bee-730.convex.site/paddle/webhook --prod`
     (this moves the sandbox webhook from dev to prod). Buy once with card `4242 4242 4242 4242`,
     check `pnpm --filter www exec convex data foundingMembers --prod`, then refund it with
     `… scripts/paddle.mjs refund --env sandbox <txn_id>`. Finally remove the token, redeploy,
     and point the webhook back at dev by rerunning `destination --env sandbox` without
     `--url`/`--prod`.
10. [ ] **Monitoring (LI-15):** UptimeRobot monitors on the production URLs, with mobile-app alerts
        (Discord comes with NOTIFY). Fill in `operations.md`.

---

## Part 4 — Later (not blocking the deploy)

- Paddle **live** verification. Submit it only after the LLC rename is confirmed, Paddle's name of
  record says VexCMS LLC, and the pages are live on vexcms.dev.
- Ask Paddle in writing whether the free-Pro promise counts as a pre-order, and which tax category
  fits.
- Legal copy review: part of the phase-G REVIEW pass.
- Release: `go-live.md` §§ 1–6 (live keys, live catalog, payment link, webhook, env switch, one
  real purchase then a refund).
