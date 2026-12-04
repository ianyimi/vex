# @vexcms/paddle

## 0.0.1-alpha.0

### Patch Changes

- 36597db: **Webhook validation failures now answer `500`, not `400`.** `handlePaddleWebhook` treats a
  missing `Paddle-Signature` header or an empty body the same as a bad or stale signature: every
  pre-`onEvent` failure returns `500` so Paddle retries, instead of the `400` it used to send for
  just those two cases.

  **`reduceFoundingMember` no longer fetches the buyer's email for a sale it doesn't leave `active`.**
  An over-cap sale and a sale whose transaction arrives after an adjustment already moved the
  member off `active` (refunded, disputed) now skip the `fetchEmail` effect, matching the events
  table: only a plain `active` sale fetches the email.
