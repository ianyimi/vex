---
"create-vexcms": patch
---

Scaffolds now build inside npm, yarn and bun workspaces, not just pnpm ones.

- `next.config.ts` recognises a parent `package.json` with a `workspaces` field as the workspace
  root when it sets `turbopack.root`. Before, the build root stayed on the app folder while `next`
  was hoisted to the workspace root, and `next build` failed with "Could not find the Next.js
  package".
- The root layout loads Geist through the `geist` package's own `geist/font/sans` and
  `geist/font/mono` exports instead of a hard-coded `../../node_modules/geist/...` path, which
  failed when `geist` was hoisted. `globals.css` maps `--font-sans` to `--font-geist-sans`; a
  theme's `fontFamily` still overrides it.
- `globals.css` drops its `@source` lines for `@vexcms/react` and `@vexcms/next`. Those packages'
  stylesheets already point Tailwind at their own `dist` wherever they're installed, and the
  generated CSS is identical without the extra lines.
