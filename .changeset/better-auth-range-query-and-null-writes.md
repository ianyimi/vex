---
"@vexcms/better-auth": patch
---

Two-factor sign-in now works. The TOTP check after a password sign-in used to fail with
`INVALID_TWO_FACTOR_COOKIE`. The Convex adapter ignored the bound in a query that had only a
range (such as `expiresAt < now`), so Better Auth's expired-verification cleanup deleted every
verification row, including live sign-in challenges and, likely, pending email-verification and
password-reset tokens. Writes that set a field to `null` (Better Auth clearing
`twoFactor.lockedUntil`) now unset the field instead of failing schema validation.
