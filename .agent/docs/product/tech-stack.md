---
verified_at: 262fedb2a66c6f3ffaaa91633e496d5d3aa6147f
---

# Tech Stack

## Language + Runtime
- Language: TypeScript 6.0 (strict; catalog `^6.0.0`, installed 6.0.3)
- Runtime: Node.js >= 22
- Package manager: pnpm 10.30.2 (`packageManager` field)

## Repo Structure
- Type: monorepo (Turborepo + pnpm workspaces, catalog-pinned deps in pnpm-workspace.yaml)
- Worktree layout: bare git repo at vex.git/, working branch rebuild checked out at dev/

### Workspace Packages

Names/paths below are workspace-internal (pnpm-workspace.yaml globs), not root `package.json`
dependencies — left unbackticked so they read as repo paths, not literal root deps.

| Name | Path | Purpose |
|------|------|---------|
| test | apps/test | Next.js 16 dogfood + admin host app (primary dev target, port **3020**; the www name is reserved for WP-3's scaffolded marketing site) |
| docs | apps/docs | Astro 7 + Starlight docs site (port 4321) |
| @vexcms/core | packages/core | Framework-agnostic schema, field system, hooks, config, RBAC (`defineCollection`, `defineConfig`, `defineGlobal`, `defineAccess`) |
| @vexcms/cli | packages/cli | `vex dev` / codegen / Convex schema generation |
| @vexcms/next | packages/next | Next.js adapter — `NextAdminPage`, `NextAdminLayout`, route handlers |
| @vexcms/react | packages/react | Framework-agnostic admin UI (Base UI + TanStack Form/Table) |
| @vexcms/better-auth | packages/better-auth | Better Auth <-> Convex adapter (peer: catalog `>=1.7.16 <1.8.0`) |
| @vexcms/file-storage-convex | packages/file-storage-convex | Convex file-storage adapter |
| @vexcms/richtext-plate | packages/richtext-plate | Plate-based richtext field |
| create-vexcms | packages/create-vexcms | `pnpm create vexcms` scaffolder |
| @vexcms/tsconfig | packages/tsconfig | Shared tsconfig base |
| @vexcms/paddle (private) | packages/paddle | www's founding checkout on Paddle Billing: collections (`foundingMembers`, `foundingListings`, `paddleEvents`), webhook verification/parsing/reducer (`./server`), lazy overlay checkout (`./client`). Generalizing it is in the product backlog |

Root tooling lives in `package.json` / `turbo.json` / `eslint.config.mjs`.

## Core Libraries

Library names below are per-package dependencies, not root `package.json` dependencies —
left unbackticked for the same reason as the workspace table above.

| Library | Purpose |
|---------|---------|
| Next.js 16 | Admin host framework (App Router, React 19) |
| React 19 | UI runtime (React Compiler via babel plugin) |
| Convex (catalog 1.49.0, exact) | Real-time DB, serverless functions, file storage |
| Better Auth >=1.7.16 <1.8.0 (+ @convex-dev/better-auth) | Auth (OAuth, sessions) |
| TanStack Query (+ @convex-dev/react-query) | Server state with Convex subscriptions |
| TanStack Form | Form state in admin |
| TanStack Table | Admin data tables |
| Tailwind CSS 4 | Styling |
| Base UI (@base-ui/react) + shadcn CLI + lucide-react | Component primitives |
| nuqs | URL query state |
| Plate 52 (@vexcms/richtext-plate) | Richtext editor |
| Zod 4 | Input validation / field input schemas |
| Astro 7 + Starlight (+ starlight-typedoc) | Docs site (apps/docs) |
| @convex-dev/rate-limiter 0.3.2 | Convex component, www auth rate limits (pinned; 0.4.x is now resolvable with `convex` 1.49.0, upgrade owned by the launch-infrastructure spec) |
| @vercel/speed-insights 2.0.0 | www, sampled Core Web Vitals from real visitors |
| @paddle/paddle-js 1.6.6 (catalog) | www founding checkout overlay; loaded only when a buyer opens a checkout. Account tooling: scripts/paddle.mjs (REST, no SDK) |

## Dev Tooling

| Tool | Purpose |
|------|---------|
| Turborepo 2 | Task orchestration (build, dev, test, typecheck, coverage, test:e2e, clean) |
| tsup | Library bundling (all @vexcms/* packages) |
| Vitest 4 + @vitest/coverage-v8 | Unit/integration tests |
| convex-test | In-memory Convex for tests |
| @testing-library/react + jsdom | Component tests |
| Playwright | E2E tests (`test:e2e`) |
| ESLint 9 flat config (`@typescript-eslint/eslint-plugin`, jsdoc, perfectionist, import-x, react-hooks, convex) | Linting |
| Prettier | Formatting |
| Changesets | Versioning + release notes |
| TypeDoc + starlight-typedoc | API reference generation |
