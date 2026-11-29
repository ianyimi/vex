---
"@vexcms/cli": patch
---

`vex dev` no longer skips a generated table, such as `user`, when `convex/schema.ts` has a
computed key like `[TABLE_SLUG_ACCOUNTS]` imported through the `~/*` alias. It now resolves the
key through the project's own tsconfig, so this works on the first run, before
`convex/tsconfig.json` has the alias. When a key still can't be resolved, the "already listed"
fallback matches whole names only, so a `userId` field no longer counts as `user`.
