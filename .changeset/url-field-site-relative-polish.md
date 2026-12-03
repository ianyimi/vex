---
"@vexcms/core": patch
"@vexcms/react": patch
---

`url()` field JSDoc now documents site-relative paths alongside absolute URLs,
matching `urlFieldToInputSchema`'s existing contract. `@vexcms/core` exports
`isValidUrlFieldValue` (and `SITE_RELATIVE_PATH_PATTERN`) so consumers can
reuse the same acceptance rule. `@vexcms/react`'s `UrlField` open-link button
now uses `isValidUrlFieldValue` to gate the button, so it enables for
site-relative paths (e.g. `/brand/logo.svg`) instead of only absolute URLs,
while still rejecting protocol-relative paths (`//host/...`) and malformed
values.
