# PAY-6 — Sandbox test record

Run 2026-12-02 against Paddle **sandbox** (account `slr_01m8fr3g8rbv0135awszv0pbtg`), Convex dev
`strong-anteater-637`, `next dev` on :3030. Destination `ntfset_01m8t5qq9wd23k138ccz8wh3j4` →
`https://strong-anteater-637.convex.site/paddle/webhook`, traffic `all`, events
`transaction.completed`, `adjustment.created`, `adjustment.updated`.

Test cards: success `4242 4242 4242 4242`, decline `4000 0000 0000 0002` (any future expiry, CVV `100`).

| # | Scenario | How | Result |
|---|---|---|---|
| 1 | Catalog | `scripts/paddle.mjs catalog --env sandbox`, then `--check` | ✅ created; rerun "no drift". founding product `pro_01m8t5n1enc7qbepteea5jdeq4`, active price founding-1 `pri_01m8t5n1jfs3xz417n5f7e7w54` |
| 2 | Default payment link | `scripts/paddle.mjs payment-link --url https://vexcms.dev/founding` | ✅ set |
| 3 | No Paddle before click | request log on `/founding` before clicking | ✅ zero `paddle.com` requests; after click: `cdn`, `sandbox-cdn`, `sandbox-buy` |
| 4 | Overlay opens | click the founding button | ✅ one-page overlay, Test Mode, founding product, tax-inclusive |
| 5 | Signature: good / bad | `simulate --type transaction.completed`; then wrong `PADDLE_WEBHOOK_SECRET` | ✅ 200; ❌-secret → 500; restored via `destination` → 200 |
| 6 | Purchase | card 4242 | ✅ member `active`, `purchasedAt` set, ledger row per event |
| 7 | Success panel | after paying | ✅ **bug found & fixed**: overlay stayed on Paddle's success screen; now `Checkout.close()` on completion, heading focused, panel live-updates `pending` → `eligible` |
| 8 | Email fetch | runtime key (`customer.read` + `adjustment.write`) in Convex env | ✅ email stored after the sale |
| 9 | Opt-in + README | name `"  Sandbox Studio  "`, consent ticked | ✅ stored trimmed; `founding/listing:readme` returns it |
| 10 | Full refund | `scripts/paddle.mjs refund <txn>` | ✅ `pending_approval` → approved in ~1 min (`adjustment.updated`); member `refunded`, listing deleted, readme drops it |
| 11 | Chargeback warning | simulated `adjustment.created` payload | ✅ 200, member unchanged |
| 12 | Chargeback / reverse | simulated payloads on an opted-in member | ✅ `disputed`, listing hidden from readme, status `ineligible`; reverse → `active`, listing back |
| 13 | Duplicate delivery | `replay <ntf>` of a delivered `transaction.completed` | ✅ 200, one ledger row, refunded member stays refunded |
| 14 | Retry after outage | wrong secret during a real purchase, restored after ~40 s | ✅ attempts `[500]` → `needs_retry` → delivered `[200,500]`; member `active` |
| 15 | Sold out | cap = seats taken | ✅ `availability` `soldOut`; button replaced by the sold-out line |
| 16 | Over-cap backstop | checkout opened at cap 30, cap set to 2 before paying | ✅ `overCap`, refund adjustment created via runtime key, no email fetched. **Gap found & fixed**: buyer saw only "thank you"; `listing.status` now returns `overCap` and the panel shows the seeded `overCapBody` refund notice |
| 17 | Declined card | card 4000…0002 | ✅ Paddle shows the decline in the overlay; no webhook, no member. `checkout.payment.error` no longer routed to the block's "couldn't open" message (the overlay owns retry) |

## Operational notes

- A **replayed** notification is delivered once and never retried; to recover, replay the
  **original** notification ID again (replaying a replay returns 404).
- Sandbox refunds approved within about a minute here (Paddle documents up to ~10).
- Restoring the webhook secret = rerun `scripts/paddle.mjs destination --env sandbox` (re-pipes the
  same secret; it doesn't rotate).
- Dev `FOUNDING_SEAT_CAP` left at 30 (D13-1).
