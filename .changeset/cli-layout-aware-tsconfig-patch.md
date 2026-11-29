---
"@vexcms/cli": patch
---

`vex dev` now builds the `~/*` alias in `convex/tsconfig.json` from your project's own layout.
It uses the root tsconfig's `~/*` target, and falls back to `src/` when that folder exists or
the project root when it doesn't. The `vex.types.ts` include follows `types.outputPath`. Before,
both were hardcoded to `src/`, which broke apps created without a `src/` folder (the default for
`create-next-app`). An existing `~/*` entry is still left alone.
