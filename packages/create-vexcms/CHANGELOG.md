# create-vexcms

## 0.1.0-alpha.45

### Patch Changes

- 36597db: Every collection/global lifecycle hook (`beforeChange`/`beforeDelete`/`afterChange`/
  `afterDelete`) now receives `vex: VexCallbackApi` alongside `ctx` — the same read-only API
  a field's `validate()` and a live-preview resolver already receive. A hook that needs to
  read another collection or global no longer has to reach into `ctx.db` directly (P-031) or
  import the app's bound `~/vexcms/api`, which is a circular import from inside a collection
  file.

  `VexCallbackApi` itself grew to read parity with the bound server API's read side: `find`/
  `search` now accept `unique: true` (resolving to `Doc | null`), plus `findIterator`,
  `normalizeId`, and `system.get`/`system.find`. It stays read-only — no `create`/`update`/
  `remove`.

  The `base-nextjs` template's `posts` collection `beforeChange` hook now reads the `users`
  collection through `vex.find({ ..., unique: true, access: { bypass: true } })` instead of
  raw `ctx.db.query(...)`, so it no longer needs the P-031 lint exemption.

## 0.1.0-alpha.44

## 0.1.0-alpha.43

### Patch Changes

- ba4f320: **Connection status in the admin top bar.** A pill beside the signed-in user shows the Convex
  client's connection: Connecting…, Connected, Reconnecting… (after 2 s down) or Offline (after
  10 s). It is server-rendered and keeps a fixed width, so the bar never shifts. While writes wait on
  a dropped socket it shows a warning with the count, and a reload or tab close asks for
  confirmation. Set `admin.connectionStatus: false` to show it only while reconnecting or offline,
  or replace it through the new `admin.components.connectionStatus` override chain
  (`SLOT_IDS.shell.connectionStatus`). The state
  is available as `useVexConnectionStatus()` from `@vexcms/react`.

  **Config errors render a banner instead of crashing.** `loadVexConfigModule({ load })` from
  `@vexcms/core` loads a config module through a dynamic import and turns anything thrown while it
  evaluates into a serializable summary. `VexConfigErrorBanner` from `@vexcms/react` renders it. The
  scaffolded root layout and admin page now load `vex.config.ts` and `vex.config.server.ts` this way,
  and new `global-error.tsx` and admin `error.tsx` files catch the rest. Development shows the error
  and its message; production shows only the category and a link to
  https://docs.vexcms.dev/guides/config-errors/, and logs the full error on the server.
  `isVexConfigError()` and `summarizeVexConfigError()` are exported for your own error files.

  Existing projects: copy the root `layout.tsx`, `proxy.ts`, admin `page.tsx`, admin `error.tsx` and
  `global-error.tsx` changes from a fresh scaffold. Without them the pill still appears, but a config
  error still crashes the route. `proxy.ts` matters most in production, where a proxy that imports
  `~/vex.config` statically fails every request.

  `defineConfig` now throws `VexConfigError` (was a plain `Error`) for an invalid
  `admin.livePreview.expiredSessions` and for `schema.autoMigrate`.

- ba4f320: Scaffolds now build inside npm, yarn and bun workspaces, not just pnpm ones.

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

- ba4f320: Writes a random project id to the scaffolded `package.json#vexcms.projectId` before sending
  the `create` telemetry event, so later `vex dev`/`vex deploy` runs and the deployed site's
  admin panel report under the same project. No template ships a committed id.
- ba4f320: Bumped `patch` despite being breaking, per the `alpha` pre-release convention.

  **Breaking: `createVexDraftModeRoute` now requires `getRequestAuth` and `config`.** A session alone no
  longer turns on Draft Mode. The route resolves the caller and requires that they could preview at
  least one collection or global with live preview configured: `readDrafts` on one with drafts,
  `read` on one without. A signed-in caller who can't, such as an anonymous demo session, is sent
  back to the page without `vexLivePreview=1` and Draft Mode stays off, so they can no longer make
  public pages skip the static cache for an hour. The check is the new `canAccessLivePreview()` in
  `@vexcms/core`.

  Update `app/api/vex/live-preview/route.ts`:

  ```ts
  import { createVexDraftModeRoute } from "@vexcms/next/livePreview";
  import { getToken, getUserOrgForVexApi } from "~/auth/server";
  import config from "~/vex.config.server";

  export const { GET } = createVexDraftModeRoute({
    getToken,
    getRequestAuth: getUserOrgForVexApi,
    config,
  });
  ```

## 0.1.0-alpha.42

### Patch Changes

- 42c12e6: A failed `git init` no longer fails the scaffold. On a machine without git `user.name`/`user.email`
  (a fresh machine, a container, a CI runner), the initial commit failed and `create-vexcms` exited
  with an error after every file was already written. It now warns and keeps the repository with
  every file staged, so `git commit` is all that's left; a missing `git` warns and skips the
  repository.
- 3597ac4: Scaffolds now install and run with npm, pnpm, yarn and bun, and with Deno on a best-effort
  basis. Before this, only pnpm worked on alpha.41: npm stopped on a `better-call` peer conflict
  (`ERESOLVE`), pnpm 11+ ignored the template's `package.json#pnpm` settings and stopped on
  blocked build scripts, yarn 4 refused the day-old `@vexcms/*` release and installed Plug'n'Play,
  yarn left `better-auth-ui`'s peers uninstalled, and Deno got an invalid `"packageManager": "npm@?"`.

  - The project is set up for the package manager that ran `create-vexcms`, detected from
    `npm_config_user_agent` (Deno from its runtime); `--use-npm`, `--use-pnpm`, `--use-yarn`,
    `--use-bun` and `--use-deno` choose another. `--monorepo` implies pnpm.
  - `README.md`, `vex:update` and the next steps the CLI prints at the end use that manager's
    commands (`npm run dev`, `pnpm convex …`, `bunx convex …`, `deno task dev`, …).
  - `packageManager` is written only when the manager reported an exact version, never for Deno.
  - Version pins live where each manager reads them: `pnpm-workspace.yaml` (with the build
    allowlist and peer rules) for pnpm, `resolutions` for yarn, `overrides` for npm, bun and Deno.
  - yarn gets a `.yarnrc.yml` with `nodeLinker: node-modules` and `@vexcms/*` exempt from yarn 4's
    one-day release-age gate; Deno gets a `deno.json` exempting `@vexcms/*` from Deno 2.9's.
  - The base template declares `@daveyplate/better-auth-ui`'s peers and `@better-auth/core`/
    `better-call` directly, and pins the `@typescript-eslint/*` family, so every manager resolves
    the same tree and `lint` passes.
  - marketing-site: `src/lib/metadata.ts` no longer casts pages to `Record<string, unknown>[]`,
    which stopped `build` from compiling once `vex dev` had regenerated `src/vex.types.ts`.
  - marketing-site: the hero's install command gets a package-manager select joined to its left;
    the command and the copy button follow the choice, the row never resizes, and the copy icon
    is visible on the dark code surface.

## 0.1.0-alpha.41

## 0.1.0-alpha.40

### Patch Changes

- 595318e: Admin sign-out now full-reloads the current page (`window.location.reload()`) instead of
  hard-navigating to `config.auth.signOut.redirectTo`. The reload re-requests the exact URL
  the caller was on, so the app's own server-side access guards decide what it shows signed
  out — the same page if it's readable by `anonRole` (a public, read-only admin page), a
  redirect to sign-in, or `/unauthorized`, same as any other fresh request to that URL. This
  replaces the previous fixed-destination hard navigation, which always sent a signed-out
  admin visitor to `redirectTo` even when the page they signed out from was itself readable
  by `anonRole` — losing their place in the panel for no reason.

  `FrameworkAuthAdapter.signOut`'s contract changes accordingly: it must sign out, then
  full-reload the current document, never `router.push`/`router.refresh`/a navigation to a
  different destination. `apps/test`, `apps/www`, and the `base-nextjs` template's
  `BetterAuthClientProvider.signOut` all switch from
  `window.location.href = config.auth.signOut.redirectTo` to `window.location.reload()`, and
  no longer import `~/vex.config` for this.

  `config.auth.signOut.redirectTo` itself is unchanged in `@vexcms/core` — it is no longer
  read by any of the reference `signOut` wrappers this change ships, but the option remains
  available on `defineConfig()` for a project that wants to resolve its own custom
  destination inside a hand-written `signOut`.

## 0.1.0-alpha.39

### Patch Changes

- dc4302b: `useCanAccessAdminPanel()` now works on public pages, not just inside `/admin`.

  **Root cause.** The hook read `VexAuthContext`, seeded only by `VexAuthProvider` in the
  admin server layout — on a site header (every public route) no provider was mounted, so
  the hook silently returned `false` for every visitor, including a real signed-in admin.
  `create-vexcms`'s `marketing-site` template hit this directly: its seeded header called the
  hook to gate an "Admin" link, and the link could never render for anyone.

  **Fix.** The hook now resolves the caller from either of two sources, picked by whether a
  `VexAuthProvider` ancestor exists:

  - **Inside `/admin`** — unchanged: the server-resolved `{ user, organization }`
    `VexAuthProvider` seeds, synchronous, `isPending` always `false`.
  - **Outside `/admin`** — new `VexSessionAdapterProvider`/`VexSessionAdapter`, a thin bridge
    around the host app's own reactive client session (Better Auth's
    `authClient.useSession()`, typically), mounted once at the app root beside the existing
    root `VexConfigProvider` (which already carries `access` to every route per P-004).

  **Breaking:** the hook now returns `{ canAccess: boolean; isPending: boolean }` instead of a
  plain `boolean` — a public-page caller resolves asynchronously, so a header has to decide
  what to render _before_ the session settles. Reserve the link's own fixed-size slot
  invisibly (`aria-hidden`, same classes, no text) while `isPending`, instead of omitting it,
  so the link never pops in after the rest of the header has already painted (zero layout
  shift) — the same "always occupy the slot" treatment `SessionButton`-style sign-in/out
  controls already use. Both branches still fail closed: no access config, no adapter
  mounted, a resolved signed-out caller, or a resolved role lacking `adminPanel.access` all
  answer `{ canAccess: false, isPending: false }`.

  `apps/test`, `apps/www`, and both `create-vexcms` templates (`base-nextjs`,
  `marketing-site`) now mount `VexSessionAdapterProvider` at the app root. The
  `marketing-site` template's seeded header updates to the new tri-state return and the
  zero-layout-shift placeholder.

- dc4302b: `base-nextjs` (and the `marketing-site` overlay, which inherits its `package.json`) now loads
  Geist via `next/font/local` from the `geist` package instead of `next/font/google`. Google
  Fonts intermittently serves extensionless `/l/font?kit=…&skey=…` URLs that hang with no
  timeout under Next 16.4.5 + Turbopack dev and wedge the whole dev server after a few requests
  (vercel/next.js#99114). `--font-sans` and `--font-geist-mono` keep the same variable names, so
  no CSS changes.

## 0.1.0-alpha.38

### Patch Changes

- 637ce11: **Fix (regression from the raw-API `config`-required change):** `convex/auth/api.ts`'s
  `getUserOrg` resolves WHO the caller is — it reads the session/user/organization rows
  by the Convex-identity-supplied ids before any permission check can even run — so its
  three `get()` calls now pass `access: { bypass: true }`, in `apps/www`, `apps/test` and
  the `base-nextjs` template. Once those calls started threading a real `config` (required
  per the raw-API change), the deny-by-default access posture applied to them too: `session`/
  `user`/`organization` are never declared `defineAccess` resources, so every caller — admin
  included — was denied and the admin panel became unreachable on a fresh scaffold.
- 637ce11: Live preview now survives navigation inside the preview. Once the gate opens through
  `?vexLivePreview=1`, the provider names its window `LIVE_PREVIEW_WINDOW_NAME` (new in
  `@vexcms/core`), and the gate accepts that name in place of the query param. Links, back/forward
  and reloads inside the panel or pop-out tab keep the overlay on, and a freshly loaded page
  announces itself with a ready message that every open edit view answers immediately. The
  per-document mount handshake is gone.

  New `useIsLivePreviewActive()` hook in `@vexcms/react`: the same gate the provider uses
  (session-verified cookie plus the query param or the preview window name), `false` during
  server render and hydration. Use it to pick a draft-reading query while previewing; it replaces
  the per-app `useSitePreviewMode` copy.

  `create-vexcms`: the `base-nextjs` template (and so `--bare`) now ships the preview wiring: the
  `<LivePreviewProvider>` mount, `/api/vex/live-preview` (`createVexDraftModeRoute`), and the
  proxy hand-off, which runs only for a verified session. It stays inert until a collection sets
  `admin.livePreview.url`. The marketing-site template's `src/lib/useSitePreviewMode.ts` is
  removed in favour of the hook.

- 637ce11: Fixes a live-preview bug where signing out — in the pop-out preview tab, or in any tab
  while a preview was open elsewhere — left the `__prerender_bypass` (Next Draft Mode)
  and `vex-live-preview` marker cookies set. A public page's `getBySlugPreview` query,
  now running for an anonymous caller, used to come back `[]` under those stale cookies,
  so the page rendered its "not found"/welcome fallback instead of the published content.

  **`getBySlugPreview` no longer denies the published row.** Every project's
  `convex/pages.ts` and `convex/posts.ts` (apps, and the `create-vexcms` templates) passed
  `drafts: true` alongside an explicit `access: { action: DRAFT_ACTIONS.readDrafts }` —
  that override made `find`'s own published-row fallback run under the `readDrafts`
  action too, so a caller without that permission (anonymous included) was denied the
  query outright instead of falling back to the published row. Dropping the override
  restores `find`'s normal per-caller behavior: a session with `readDrafts` still gets the
  draft-merged row; everyone else gets the published row, or `[]` if none exists — never
  draft content either way.

  **New `@vexcms/next/livePreview/client` export: `disableLivePreview(path?)`.** Call it from
  every sign-out entry point, alongside the existing identity-transition hook and before
  the hard navigation/refresh that follows. It issues a same-origin, credentialed,
  non-following `GET <path>?disable=1` (default path `/api/vex/live-preview`) against the
  project's Draft Mode route, clearing both cookies. Fire-and-forget and never throws, so
  a failed request can never block sign-out. `apps/www`, `apps/test`, and both
  `create-vexcms` templates' sign-out wrappers (`BetterAuthClientProvider`'s `signOut`,
  and `SessionButton`) now call it.

  **New setting: `admin.livePreview.expiredSessions: "allow" | "deny"`** (default
  `"allow"`, matching today's behavior). Setting it to `"deny"` closes the remaining gap
  for a preview left open in an unrelated tab: every `proxy.ts` now checks the session
  once on any request carrying either preview cookie — with or without
  `?vexLivePreview=1` — and redirects an unauthenticated one through
  `/api/vex/live-preview?disable=1&redirect=<path>` before it reaches your route
  handlers, reloading the page published.

## 0.1.0-alpha.37

### Patch Changes

- `base-nextjs` (and the `marketing-site` overlay, which inherits its `package.json`) now ships a
  `vex:deploy` script (`vex deploy`) instead of only documenting `npx convex deploy` in the
  README. The scaffold README's `## Deployment` section and the root `create-vexcms` README now
  point at the new [deployment guide](https://docs.vexcms.dev/guides/deployment/) and the
  `pnpm vex:deploy --cmd 'pnpm build'` Vercel build command instead of a three-step
  `npx convex deploy` recipe.
- The template's `src/env.mjs` now skips validation inside the Convex runtime too, not just
  under `SKIP_ENV_VALIDATION`: `convex/vex.ts` bundles registered admin components into the
  Convex deployment, and a Convex push never sets `NEXT_PUBLIC_*`, so every `vex dev`/`vex
deploy` push failed with "Invalid environment variables" the moment a project registered one.
  Detected via `CONVEX_CLOUD_URL`, a Convex-only variable Next never sets.

  Scaffolder hygiene fixes:

  - A custom `--port` now rewrites `.env.example`'s placeholder origin too, not just
    `.env.local`/`README.md` — a cloned project's committed template pointed at the wrong origin
    otherwise.
  - The generated Better Auth secret now lands only in `.env.local`; `.env.example` (committed to
    version control) keeps `BETTER_AUTH_SECRET=""` rather than a real secret.
  - The template `.gitignore`'s `.env.*` rule now carries the same `!.env.example` negation as
    root/apps, so the committed placeholder file is no longer silently gitignored.
  - `package.json` now carries a `packageManager` field (Corepack `pm@version`) when
    `npm_config_user_agent` actually identifies one; omitted rather than guessed when it doesn't,
    since a wrong guess breaks the next install under a different package manager's Corepack check.
  - The `@better-auth/passkey` version pin (needed to avoid an `npm install` ERESOLVE against
    `@daveyplate/better-auth-ui`) is now mirrored into top-level `overrides` (npm) and
    `resolutions` (yarn), not just `pnpm.overrides`.
  - `--bare` no longer ships a `"seed": "convex run seed:init"` script with no `convex/seed.ts`
    to run it against; the marketing overlay adds the script back since it ships the seed file.

- `convex/schema.ts` imports the `user` table from the generated
  `convex/vex.schema.ts` instead of redeclaring it by hand, in `apps/www`,
  `apps/test` and both `create-vexcms` templates (`base-nextjs`,
  `marketing-site`). A field added to the `users`/`user` collection now reaches
  `Doc<"user">` and the deployed schema with no second edit — previously it
  reached the generated schema but not the hand-written table.

  The generated `user` tables in `apps/www`/`apps/test` were also missing the
  `by_email_name`/`by_name`/`by_userId` indexes Better Auth needs (the adapter's
  collection definition already computes them; the checked-in files had not
  been regenerated since that indexing landed).

## 0.1.0-alpha.36

### Patch Changes

- 2427139: New projects pin `shadcn` 4.23.0 (was 3.6.3). It is a devDependency read only by
  `globals.css` (`@import "shadcn/tailwind.css"`); 4.x keeps that stylesheet's existing rules
  and depends on `zod` 4 instead of the vulnerable `zod` 3.25.76.

## 0.1.0-alpha.35

### Patch Changes

- 61982b1: Upgrade `better-auth` to 1.7.18 and `@convex-dev/better-auth` to 0.13.0. 1.6.x carries
  critical GHSA-965c-763c-88jm and high GHSA-r4xp-prcw-77qf / GHSA-q84f-53jg-9ppm, fixed only
  in >=1.7.7; only 0.13.0 accepts better-auth 1.7 (peer `>=1.7.16 <1.8.0`).

  `betterAuthCollections()` drops the separate `mcp` and `oidcProvider` plugin descriptors —
  Better Auth 1.7 removed both from `better-auth/plugins` — for one `oauthProvider` descriptor
  modelling the tables `@better-auth/oauth-provider` registers (`oauthClient`,
  `oauthResource`, `oauthClientResource`, `oauthClientAssertion`, `oauthAccessToken`,
  `oauthConsent`, `oauthRefreshToken`). Projects using `@better-auth/mcp` enable `oauthProvider: true` — `mcp()`
  composes `oauthProvider` internally and declares no tables of its own. Breaking for any
  project whose `authSchema.plugins` named `mcp` or `oidcProvider` directly.

  The root `getToken`-path patch is re-created against 0.13.0's `dist/nextjs/index.js`: upstream
  fixed the route-handler half of get-convex/better-auth#422 in 0.12.6 (GHSA-pgx2-m66h-x29f),
  but `cachedGetToken`'s own header remap was never ported, so the patch now carries only that
  hunk.

  `@better-auth/passkey`'s pinned override and the scaffold template's dependency pins move to
  1.7.18 in lockstep.

  `vex dev`/`vex deploy`/`vex generate` no longer filter the `oidc-provider` deprecation warning
  while loading `vex.config.server.ts`: `@convex-dev/better-auth` 0.13.0 no longer emits it.

- 61982b1: `betterAuthAdapter()` now emits the same Convex indexes `@convex-dev/better-auth` 0.13.0 generates:
  compound indexes Better Auth queries on every password set/change/reset and session cleanup
  (`account` `[accountId, providerId, userId]`, `[providerId, userId]`; `session`
  `[userId, expiresAt]`; `verification` `expiresAt`; `user` `name`, `[email, name]`), plus the
  table-level `indexes` Better Auth 1.7 plugins declare (`deviceCode`, `oauthClientResource`).
  Those lookups previously fell back to a full-table scan with a "Querying without an index"
  warning. The Convex adapter's index lookup also stops prefixing range and sort fields with
  `_`, which kept any equality-plus-range or equality-plus-sort query (listing a user's live
  sessions, for example) from matching an index. Regenerate your schema (`vex generate`) to pick them up.

  `mergeAuthCollections` now unions an auth collection's `indexes` with the project
  collection's by name (the project's entry wins on a name clash) instead of replacing the
  adapter's list. New projects scaffold with the regenerated schema and an `engines.node`
  floor of `>=22.0.0`.

- 61982b1: New projects lint with `eslint-config-next` 16 (native flat config) instead of the Next 15
  config through `FlatCompat`; `@eslint/eslintrc` and `@next/eslint-plugin-next` are no longer
  template devDependencies.
- 856b7e5: New projects declare a `zod` peer for `@hookform/resolvers` (pulled in by
  `@daveyplate/better-auth-ui`) through `pnpm.packageExtensions`. The package imports
  `zod/v4/core` without declaring `zod`, so it only resolved when pnpm happened to hoist a
  compatible copy; production builds could fail with "Can't resolve 'zod/v4/core'".
- 61982b1: Same-major dependency refresh. `@vexcms/react`: `@codemirror/view` 6.43.14 → 6.43.15,
  `@tanstack/react-form` 1.33.1 → 1.33.5, `@uiw/react-color-sketch` 2.9.6 → 2.10.3,
  `tailwind-merge` 3.5.0 → 3.7.0, `use-mask-input` 3.14.2 → 3.14.3, `@base-ui/react` 1.2.0 →
  1.9.0; no import or prop changes. `@vexcms/react`'s testing setup (`@vexcms/react/testing`)
  now polyfills `window.PointerEvent` when jsdom has none, since Base UI 1.9's keyboard
  activation dispatches a real `PointerEvent` before the synthetic click.
  `create-vexcms`: `fs-extra` 11.3.6 → 11.4.1, `yaml` 2.9.0 → 2.9.1, and new projects scaffold
  with `convex` 1.49.0, React 19.2.9, TanStack Query 5.106.1 and Form 1.33.5, `convex-helpers`
  0.1.134, `nuqs` 2.10.2, `@base-ui/react` 1.9.0 and (marketing scaffolds) `shiki` 4.6.0.
  `convex` 1.49 requires Node.js 22 or newer.
- 61982b1: Security: `zod` 4.4.3 → 4.6.7 (GHSA-mrhx-c7xc-m3w5, memory exhaustion validating oversized
  constrained collections, fixed in 4.6.6). New projects scaffold with `next` 16.4.5 instead of
  16.3.3, which carried critical remote-code-execution advisories in the image optimizer,
  `use cache` functions and `next/og`.
- 61982b1: New projects list `shadcn` and `tw-animate-css` under `devDependencies`: only `globals.css`
  imports them, at build time.

## 0.1.0-alpha.34

### Patch Changes

- b96a81b: `AdminNotFound` is vertically centered in its content area. Scaffolded apps detect a signed-in
  session from a `<meta name="vex-session">` hint emitted by the admin layout and Draft Mode pages
  instead of reading Better Auth's httpOnly cookie (never visible to `document.cookie`), so the
  Convex client now waits for auth instead of flashing anonymous results; Draft Mode pages render
  the preview query on first paint, and the not-found page is vertically centered.

## 0.1.0-alpha.33

### Patch Changes

- 8cf0b32: Fixed lint errors in the scaffolded `src/components/providers/convex.tsx`
  (`@typescript-eslint/no-empty-function` on the no-op `onChange` passed to
  `convex.setAuth()`; `@typescript-eslint/no-unnecessary-type-assertion` on
  `session?.user?.id`, whose type is already `string | undefined`) and
  `src/lib/useSitePreviewMode.ts` (`react-hooks/set-state-in-effect`: replaced
  the `useState` + `useEffect(() => setPreviewMode(...))` pattern with
  `useSyncExternalStore`, matching the SSR-safe `() => false` server snapshot).
  Scaffolded projects now pass `eslint .` out of the box.

## 0.1.0-alpha.32

### Patch Changes

- 9959fc1: The scaffolded templates (`base-nextjs`, `marketing-site`) stop shipping admin panel and
  auth-UI weight to public pages:

  - The auth-UI provider (`AuthUIProvider`, previously mounted at the app root through
    `BetterAuthClientProvider`) now mounts only around the two routes that render an
    `AuthView` — the `/auth/[pathname]` page and the intercepting `@auth` modal route. Every
    other route no longer loads `better-auth-ui`, react-hook-form, hcaptcha or qrcode. The
    installer's `updateOAuthUIConfig` target moved with it: it now edits
    `src/auth/AuthViewProvider.tsx`, the single `AuthUIProvider` mount point, instead of the
    old root-level provider file.
  - Icons scaffolded into blocks (`Features`, `HowItWorks`, `Footer`, `Split`) and
    `SessionButton` go through `@vexcms/react`'s lazy `Icon` (loads one icon per name on
    demand) instead of importing `lucide-react`'s `icons` map directly, except
    `SessionButton`'s sign-out icon, which stays a static `import { LogOut } from
"lucide-react"` since it is the same icon on every render.

  No config or route changes required for an already-scaffolded project — these are starting
  points for newly scaffolded ones.

## 0.1.0-alpha.31

### Patch Changes

- 910f2e7: Accessibility pass on the admin panel against WCAG 2.2 AA and the WAI-ARIA APG patterns.
  Sidebar actions, multi-select chips, pagination, date/time pickers, resizable panels and
  data-table labels expose correct names, roles and keyboard support; data-table column
  resize is keyboard-operable (arrows, Home/End) and capped at 90% of the table container.
  Array fields, timestamps, media and relationship inputs, and the richtext toolbar gain
  accessible names and status regions; dialogs set initial focus; `ThemeProvider` applies
  the stored theme before paint in client-only renders.

  Both `create-vexcms` templates are re-synced from the reference apps: production-only CSP
  and security headers, root `not-found` pages, drafts and live preview on the
  marketing-site `pages` collection, and a session button in the site header.

- 910f2e7: Scaffolded `user.additionalFields.roles` now carries `input: false`. Without it, Better
  Auth 1.6.23 writes any `roles` value a caller sends on `/sign-up/email` or `/update-user`
  straight onto the user row — `additionalFields` only sets a _default_, not a block on
  caller-supplied input. A visitor who knows the field name can `POST` `{ "roles": ["admin"] }`
  during sign-up and become an admin on first request, no further exploit needed.

  Existing projects: add `input: false` next to `roles` in `src/auth/schema.ts` (or wherever
  your scaffold's `authSchema.user.additionalFields` lives) and redeploy. Any other
  `additionalFields` entry the server sets itself — never one a sign-up or profile-update
  form should carry — needs the same flag.

- The marketing-site template's browser code highlighter (`highlightCodeInBrowser`, used
  when live content misses the server-built highlight map) now applies the same
  `CODE_COLOR_REPLACEMENTS` as the server. Before, those panes shipped Tokyo Night's raw
  comment colour `#51597D`, which is 3.00:1 on `--color-code-bg` and fails WCAG AA.

- The marketing-site template's header `SessionButton` no longer breaks hydration. Better
  Auth's `useSession()` is an external store, so when the session request settled before
  React hydrated, the first client render produced a "Sign in" link where the server had
  rendered the pending button. React then threw error #418 and client-rendered the whole
  page, which delayed LCP. The button now renders its pending state until hydration
  finishes.

- The scaffolded browser auth client (`src/auth/client.tsx`) now calls `/api/auth` on
  `window.location.origin` instead of `NEXT_PUBLIC_SITE_URL`. On a Vercel preview the
  deployment URL differs from the configured site URL, and the CSP's `connect-src 'self'`
  blocked the session request. Server renders still use `NEXT_PUBLIC_SITE_URL`.

- Both template highlighters (marketing-site `highlight.ts` / `highlightClient.ts`) share
  a 5 s per-line `tokenizeTimeLimit` instead of Shiki's 500 ms default. A cold first
  highlight under load could stop partway through a line, and everything after a `//`
  comment then rendered as comment.

- The marketing-site CTA block renders actions that point at a file (`/brand/logo.svg`)
  as plain anchors. `next/link` prefetched them as routes (`?_rsc=…`) and logged a 404
  for each one.

- The scaffolded client providers set Zod to `jitless` in the browser (`src/lib/zodJitless.ts`).
  Zod 4's `new Function` probe on the first form parse was blocked by the production CSP and
  logged a CSP violation on every auth page.

## 0.1.0-alpha.30

### Patch Changes

- 32277bf: Sends one anonymous `create` event per scaffold: framework, template, `--bare`/`--monorepo`,
  auth choices as booleans plus a provider count, and the git/install flags, never the project
  name or path. Off in CI and with `DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1` or
  `vex telemetry disable`. Prints the first-run notice, then a two-line reminder with
  the opt-out instructions. See https://docs.vexcms.dev/guides/telemetry/.

## 0.1.0-alpha.29

### Patch Changes

- b714992: Template auth changes (`base-nextjs` and `marketing-site`):

  - **Sign-in modal.** The intercepting sign-in modal moves from `app/(frontend)/@auth` to the app root (`app/@auth`, intercepting via `(.)auth`). The admin panel's "Sign in" now opens it as a dialog as well. A null `[...catchAll]` slot page clears the modal on soft navigation away.
  - **Proxy.** `proxy.ts` no longer gates `/admin` (the matcher excludes it). The admin `page.tsx` now does the gating:
    - its redirect keeps the full deep link in `redirectTo`;
    - a failed session check sends the user to `/unauthorized` instead of letting them through.

    This also removes the Edge-runtime `BroadcastChannel` build warning.

  - **Convex provider.** The Convex client provider passes `expectAuth: hasSessionCookie()`. It also resumes the socket when the session cookie is stale. Previously an anonymous visitor's socket stayed paused forever.

## 0.1.0-alpha.28

### Patch Changes

- b937b2b: `NextAdminPage`'s access gate now runs BEFORE anything streams, exactly like the existing
  token check: `canAccessAdminPanel` is awaited, and a denied caller is redirected — the route
  never streams any admin shell or content to them. The real shell streams exactly as it did
  before this change (real title/tabs/toolbar/controls/checkboxes for an allowed caller, only
  row data still resolves behind its own `<Suspense>` skeleton).

  An earlier version of this change gated the content area behind a generic
  `AdminContentSkeleton` instead of awaiting the check — reverted after a live review found it
  made the loading state worse (layout shift, row-selection spinners, phantom skeletons,
  pop-in). `AdminContentSkeleton` is deleted; there is no replacement component.

- b937b2b: New sign-in/out control in the admin top bar, enabled by anonymous admin access via
  `anonRole`: a visitor browsing the admin panel anonymously now has a visible way to sign
  in, and a signed-in user a visible way to sign out, right from `AdminTopNav`.

  `@vexcms/react`'s `FrameworkComponents` (`useFrameworkComponents`) gains an optional
  `auth` field — a `{ signInHref, signOut }` adapter. Omitted (the default), the control
  renders nothing, same as before this release. The signed-in/out determination itself
  comes from the existing `useVexAuth()` (`{ user, organization }`, server-resolved, no
  client-only flash) — `user === null` or `user.isAnonymous === true` (Better Auth's
  `anonymous()` plugin convention) both render "Sign in"; anything else renders "Sign out".

  Placement: the opposite edge of the bar from the sidebar-trigger/breadcrumbs/"View site"
  cluster, derived from the SAME `config.admin.sidebar.side` the cluster itself reads — a
  `"right"` sidebar puts the control at the far left, a `"left"`/default sidebar at the far
  right.

  `@vexcms/next` provides the Next.js adapter: `VexAdminAuthAdapterProvider`/
  `useVexAdminAuthAdapter` from the new `@vexcms/next/auth` subpath. A context, not a prop
  threaded through `NextAdminLayout`/your admin `layout.tsx`, because both of those are
  server components and the sign-in href builder/`signOut` function are app-specific client
  values that cannot cross that boundary as props — mount the provider anywhere above
  `NextAdminLayout` in your own client tree (e.g. alongside your Better Auth client
  provider) instead. See `VexAdminAuthAdapterContext`'s own doc comment for a full example.

  `apps/test`, `apps/www`, and the `create-vexcms` `base-nextjs` template (inherited
  unchanged by the `marketing-site` overlay) now wire this up in their own
  `BetterAuthClientProvider`, so every scaffolded project gets the control by default with
  no per-app configuration beyond the generated auth client itself.

- b937b2b: Bumped `patch` despite being breaking, per this track's own convention (see
  `config-client-server-split`'s changeset): the `alpha` pre-release keeps every package on the
  `0.1.0` base, and the breaking surface is itemized here and in the commit's `BREAKING CHANGE:`
  footer.

  Removed `admin.table`/`CollectionTableConfigInput`/`CollectionTableConfig` entirely.
  `admin.view` (the default view) and `admin.views` (preset views) now carry everything that
  used to live on `admin.table`, not just view identity: `name?`, `description?`, `where?`,
  `sort?`, `pageSize?`, `searchField?`, `columns?`, plus the collection-wide settings
  `searchFields?` (renamed, plural, from the old `admin.table.searchField` — it was colliding
  with this same shape's own per-view singular `searchField`), `pageSizeOptions?`,
  `countLimit?`, `serverPageSize?`, and `bulkActions?`. `admin.views[n]` accepts the identical
  shape — a preset view can override any collection-wide setting too, falling back to
  `admin.view`'s own resolved value, then the global default.

  **`@vexcms/core`.** `columns` entries are now `ColumnEntry<TFieldSlug> = TFieldSlug |
{ field, width?, pinned?, hidden?, enableSorting?, enableHiding? }` — order, visibility, pin
  side, width, and the sortable/hideable capability flags are all one array, one per-field
  entry; a view's own entry always wins over `field.admin.*`, which is only consulted when
  unset. `field.admin.width` is renamed `columnWidth` (the existing `width` key is the field's
  own CSS row-width in the edit form, an unrelated axis). The reserved id for the always-first
  selection-checkbox column is `"select"`; a versioned collection's synthetic `vex_status`
  status column is a full `ColumnEntry` participant (reorderable/hideable/pinnable/resizable),
  with an existing saved view's absence of `vex_status` back-filling as unpinned-but-visible,
  first position — not hidden, so no pre-existing view silently loses its status badge.
  `validateTableConfig.ts` is renamed `validateViewConfig.ts`; its checks now run per view
  (`admin.view` and every `admin.views[n]`), and a view's own `enableSorting: true` override
  still must lead a declared index, same as a field's.

  **`@vexcms/react`.** Every `visibleColumns`/`columnOrder`/`columnPinning` consumer collapses
  onto the one `columns: ColumnEntry[]` prop/state; `getCollectionColumnDefs` now resolves each
  field's `enableSorting`/`enableHiding` through `resolveColumnConfig` (the view's own entry can
  override a field's own default) instead of reading `field.admin.*` directly.

  **Migration:** every `admin.table.*` config key, column ordering/visibility/pinning state, and
  reader across core/react/next is moved — there is no shim or dual-read period.

- b937b2b: The scaffolded `admin/[[...path]]/page.tsx` no longer hard-redirects to sign-in before
  checking `canAccessAdminPanel` — it awaits `getUserOrg()` (already safe with no session)
  and checks authorization first, only redirecting to sign-in when a caller is BOTH
  unauthenticated and denied. The marketing-site template's `proxy.ts` middleware gate gets
  the matching fix: it checks `canAccessAdminPanel({ access, user: null })` before its own
  session-verification round trip, skipping it entirely when the result is `true`.

  This makes anonymous, read-only admin access a pure `access.ts` config decision — set
  `anonRole` to a role that grants `adminPanel.access` plus field-scoped reads, and
  anonymous visitors reach `/admin` directly with no sign-in detour, seeing only what that
  role can read (enforced server-side on every query/mutation, identically to any other
  role). An app that hasn't configured this gets byte-identical behavior to before on both
  the route and the middleware gate — this is additive, not a breaking change.

  The `base-nextjs` (private-app) template's own whole-app middleware gate is intentionally
  unchanged — a private app has no public surface to carve an exception into, so its
  `page.tsx` gains the same route-level fix for consistency but the app itself stays fully
  gated end to end.

  See the "Read-only public admin via `anonRole`" section of the Access Control guide for
  the full pattern, including the middleware-layer check most Next.js apps also need.

- 30b4c10: Fix dark-mode focus rings silently disappearing on `variant="outline"` buttons (and anything
  else carrying `shadow-xs`). Tailwind v4 composes `box-shadow` as a 5-layer `var()` list; a bare
  `none` keyword for any one layer is invalid inside a comma-separated shadow list, so the whole
  composed declaration fails to parse at compute time and `box-shadow` collapses to its initial
  value — silently eating the valid `focus-visible:ring-3` layer along with the (deliberately
  absent) elevation shadow. `--shadow-xs-val`/`--shadow-sm-val`/`--shadow-md-val`/
  `--shadow-lg-val` now resolve to `0 0 #0000` (zero-spread, transparent — visually identical to
  `none`, but valid inside the composed list) in dark mode, in `apps/www/src/app/globals.css` and
  both `create-vexcms` templates (`base-nextjs`, `marketing-site`).

## 0.1.0-alpha.27

### Patch Changes

- a4b9d68: Scaffolded apps now give Better Auth a per-project cookie prefix
  (`AUTH_COOKIE_PREFIX` in `src/db/constants/auth.ts`, derived from the project
  name). Browsers share one cookie jar across every `localhost` port, so another
  Better Auth app's `__Secure-better-auth.session_token` was read by the proxy
  first, failed verification, and bounced every sign-in back to the form until
  site data was cleared. The proxy and `getSessionToken()` now read the session
  with Better Auth's `getSessionCookie()` under that prefix, and the proxy expires
  the `__Secure-` cookie with `secure: true` — without it browsers ignored the
  delete, so a stale session cookie on https could never be cleared.

  Existing projects: add `advanced: { cookiePrefix }` to `convex/auth/options.ts`
  and update `src/proxy.ts` / `src/auth/serverUtils.ts` to match. Changing the
  prefix signs every user out once.

## 0.1.0-alpha.26

## 0.1.0-alpha.25

## 0.1.0-alpha.24

## 0.1.0-alpha.23

### Patch Changes

- 1948f9c: `marketing-site`: the admin theme no longer follows the visitor back to the
  public site.

  `<ThemeStyle scope="admin" />` rendered its block with `href` + `precedence`,
  which makes it a React 19 stylesheet _resource_ — react-dom keeps resources in
  `<head>` for the life of the document and, on unmount, only decrements their
  refcount (`commitDeletionEffectsOnFiber`, fiber tag 26). The admin layout's
  `:root:root` block therefore outlived the admin layout: navigate from `/admin`
  back to `/` with the in-panel "View site" link and the marketing site rendered
  in the admin palette until a full reload. Only the admin scope was affected —
  the site block is document-wide, so keeping it is correct.

  The admin block now renders in place inside the admin layout, so React removes
  it with that layout. Nothing about first paint changes: it still streams ahead
  of any admin markup, and `:root:root` outranks the site's `:root` wherever both
  apply, whatever the document order.

  `<ThemeLive />` follows: it appends its `<style>` to the end of `<body>` rather
  than `<head>`, the one position that follows both server blocks — the hoisted
  site block in `<head>` and the admin layout's in-tree block — so live theme
  edits still win at equal specificity.

- 649cafa: Live preview reaches globals, resolves URLs on the server, and hands config callbacks a
  typed `vex` api. Several pieces of this were unreachable before: a global's unsaved values
  never applied at all, and a server-resolved preview URL loaded an ordinary page.

  **Globals are previewable.** `LivePreviewProvider` matched an incoming `collectionSlug`
  against `collections` only and returned early on a miss, so every global update was dropped
  before validation. It now falls through to `globals` and validates with
  `getGlobalInputSchema(...).partial()`. The overlay map is keyed by preview key — `_id` for a
  collection document, the slug for a global, matching what `GlobalEditView` sends — and
  `useLivePreview`/`useLivePreviewDocumentQuery` accept a `VexResourceSlug`, so a global slug
  is no longer a compile error.

  **`LivePreviewProvider` takes no props.** It reads `collections`, `globals`, and
  `admin.livePreview.allowedOrigins` from `VexConfigContext`. Mount `VexConfigProvider` once
  at the app root — it now serves the admin panel and the public site — and render
  `<LivePreviewProvider>` directly.

  **Server-resolved preview URLs carry the preview params.** `appendLivePreviewParams` moved
  into `@vexcms/core` and `NextAdminPage` applies it to what `livePreviewUrl` returns;
  previously the iframe was handed a plain public URL and silently listened to nothing.
  `useLivePreviewServerUrl` holds the last resolved URL while a later edit's query is in
  flight (`keepPreviousData`) instead of reverting to the server-rendered one, which was
  changing the iframe `src` and reloading the preview between edits.

  **Root `admin.livePreview.collections`/`.globals` maps.** Preview settings may be declared
  centrally or on the collection/global, resolved by one precedence function. `url` accepts a
  `{ server }` resolver that reads the database, invoked with `ctx` and a read-only `vex` api.

  **`VexCallbackApi`.** Config callbacks receive `vex` — `find`, `get`, `search`, and
  `globals.get`/`globals.find` — bound to the caller's `ctx` and config, access-bypassed by
  default so a uniqueness check cannot miss rows the caller may not read.

  **Typed `ctx` without type parameters.** `vex generate` emits the project's `DataModel` into
  the `GeneratedVexTypes` augmentation, so `VexQueryCtx`/`VexMutationCtx` name the project's
  own context and every `TCtx`/`TDataModel` parameter on config callbacks is gone. A project
  that generated types before this must run `vex generate` once, or `ctx` stays
  `GenericDataModel`.

  **`validate()` throws.** A field validator raises a `ConvexError` instead of returning a
  string; `validateFields` normalizes every failure to one error shape. Field generics are
  slug-first (`VexResourceSlug`, `DocumentByResourceSlug`).

  **Removed:** the floating `LivePreviewIndicator`. The previewed page renders no chrome of
  its own — the admin panel frames the preview and owns its controls.

## 0.1.0-alpha.22

### Patch Changes

- 09d733d: Live preview follow-ups found in the manual verification pass.

  **`useLivePreviewDocumentQuery`.** The overlay only reaches documents a consumer hands it,
  and the existing `useLivePreviewQuery` sugar assumes a `getBySlug`-style array — so a
  component reading a singleton through a plain `useQuery` was invisible to live preview.
  Editing a `headers` document while previewing `/` changed nothing. The new sibling hook
  wraps a query that already resolves to ONE document (a `getFirst`-style read or a lookup
  by id), collapsing `null` into `undefined` so consumers have a single "nothing to render"
  case. Exported alongside its `LivePreviewDocumentQueryResult` result type; the
  `marketing-site` template's `SiteHeader` and `SiteFooter` now use it.

  **`admin.livePreview.url` accepts a literal path.** A collection or global that always
  previews in one place declares `url: "/"` rather than `url: () => "/"`.
  `LivePreviewUrlResolver` is now declared through a method-syntax/index-access indirection
  to keep `TDoc` bivariant: as a plain function type in property position it is strictly
  contravariant, which stops a still-generic `CollectionConfig` assigning to the concrete
  union the admin views hold, and method shorthand is not available to a member of a union.

  **The selected breakpoint survives the panel closing.** It is persisted per collection or
  global under `vex-live-preview-breakpoint:<slug>`, restored after mount rather than in a
  `useState` initializer — the admin page is server-rendered, and reading `localStorage`
  during render produced markup the server never emitted, leaving the restored button
  rendered inactive on the hydration mismatch.

  **The split re-measures when the preview is opened.** `useLivePreviewPanelMinSize` returned
  a `RefObject` and measured in a mount-only effect, so a split that mounts later — every
  time the editor opens the preview — kept the default floors. It now returns a callback ref
  and keys the `ResizeObserver` effect on the measured element.

  **Admin chrome.** Breadcrumbs render the collection's `admin.icon` beside its label, and
  the "View site" button sits immediately left of the breadcrumbs instead of being pushed to
  the opposite edge.

## 0.1.0-alpha.21

### Patch Changes

- b5263dc: Add live preview (ADR-012) — the editor's unsaved values streamed into the document's own
  public page.

  **`@vexcms/core`.** New `livePreview` module. A collection or global declares
  `admin.livePreview.url`, a resolver from the document to the public URL its preview should
  render, typed to that slug's exact generated document interface (`AdminCollectionConfig`
  and `GlobalAdminConfig` gain a trailing `TCollectionSlug`/`TGlobalSlug` generic, inferred
  from the sibling `slug`; a new `DocumentByGlobalSlug` mirrors `DocumentByCollectionSlug`).
  `admin.livePreview` also accepts `debounceMs`, `defaultOpen` and per-collection
  `breakpoints`. Root config gains `livePreview.allowedOrigins` (the `postMessage` origin
  allowlist — empty by default, so the transport accepts nothing until configured) and
  `livePreview.breakpoints`, defaulting to `DEFAULT_LIVE_PREVIEW_BREAKPOINTS`. Protocol
  constants (`LIVE_PREVIEW_QUERY_PARAM`, `LIVE_PREVIEW_COOKIE`, the temp-id params, the
  panel/layout cookie names) are exported so the name can never drift between the middleware
  that sets it and the client that reads it, alongside pure helpers
  (`readLivePreviewPanelCookie`, `readLivePreviewLayoutCookie`,
  `resolveLivePreviewPanelMinSize`).

  **`@vexcms/react`.** `<LivePreviewProvider>` keeps an `id → unsaved values` map fed by two
  transports at once: `postMessage` to a held window reference, and a shared
  `BroadcastChannel` for surfaces no reference exists for (a duplicated tab, a link-opened
  tab, a second monitor). Every payload is validated against the target collection's Zod
  schema, and only the keys the sender actually sent are overlaid — `.partial()` still
  applies field defaults, which would otherwise blank untouched fields. Consumers read it
  through `useLivePreview(doc, slug)` or the `useLivePreviewQuery` sugar, which narrows a
  `getBySlug`-style array to the single overlaid document. The admin side ships
  `LivePreviewPanel` (resizable split pane, full-screen overlay on mobile, breakpoint buttons
  that scale the frame without distorting it) wired into `CollectionEditView` and
  `GlobalEditView`, `useLivePreviewSync` (debounced full-snapshot posts plus an immediate
  reply to a newly-mounted surface's handshake), and a floating `LivePreviewIndicator` that
  marks a page opened in its own tab as a preview.

  The admin shell now owns its own scrollbar (`main` is the single scroll container) rather
  than scrolling the window, which removes the layout shift when the preview toggles;
  `.vex-scroll-area` styles those scrollers with a transparent track and a permanently
  visible thumb. New shadcn `ui/resizable` primitive, wrapping `react-resizable-panels`.

  **`@vexcms/next`.** `NextAdminPage` reads the per-slug panel open/closed and split-position
  cookies server-side and threads them into the edit views, so a remembered layout renders on
  the first paint instead of snapping into place after hydration.

  **`create-vexcms`.** The `marketing-site` template mirrors `apps/www`'s wiring: a
  `SiteLivePreviewProvider` client component that owns the config import, `proxy.ts` granting
  preview mode only after verifying an admin session, `admin.livePreview.url` on `pages`, and
  `PageContent` reading through `useLivePreviewQuery`.

  Preview mode is gated, not ambient: the panel appends `?vexLivePreview=1`, and the listener
  attaches only when the project's own middleware has also verified an admin session and set
  the `vex-live-preview` marker cookie. The public route fails open — a stale session renders
  the normal published page rather than redirecting.

## 0.1.0-alpha.20

### Patch Changes

- 9e5cd80: Add lifecycle hooks and server-side field validation (ADR-010, ADR-011).

  **`@vexcms/core`.** Collections gain `beforeChange`/`beforeDelete` (run inline in the write
  path, may reject a write by throwing) and `afterChange`/`afterDelete` (run via
  `convex-helpers` triggers, after the write commits). Author them inline in
  `defineCollection({ hooks: {...} })` or via the new `beforeChangeHook`/`beforeDeleteHook`/
  `afterChangeHook`/`afterDeleteHook` factories (`packages/core/src/collections/hooks.ts`),
  which type `doc`/`ctx`/`collection` against the real `DataModel` and collection config
  without a cast. `after*` hooks require wrapping the app's Convex `mutation`/`internalMutation`
  builders with the new `createVexMutations` (`@vexcms/core/server`) — they never fire for a
  write through the raw `_generated/server` builder, the dashboard, or `npx convex import`.
  Shared hook plumbing (`BaseHookProps`) moves to a new `hooks/` package folder so upcoming
  global and media-collection hooks can share it.

  Fields gain an async, server-only `validate()` — run after the generated Zod schema passes,
  with `ctx` for a uniqueness check via `ctx.db.query(...).withIndex(...)` inside the mutation's
  transaction. Each field type's own `validator.ts` exports a typed wrapper (`textValidator`,
  `numberValidator`, `arrayValidator`, etc., built on the shared `fieldValidator` factory) so
  `value`, `doc`, and `field` are typed against the real collection/`DataModel`/field config
  instead of `unknown`.

  **Fix:** `min`/`max` on `array`/`blocks`/`upload`/`relationship` (new on the latter) previously
  either ignored `required` entirely or coupled to it incorrectly — an optional field's own
  empty/default value could fail its own `min`, or a required field's custom `min`/`max` message
  could be unreachable when its threshold matched the required floor. `min`/`max` now runs
  whenever a value is supplied; only an empty array on an _optional_ field skips the check.

  **`@vexcms/react`.** `useVexMutation`'s `onError` now surfaces a toast (via `sonner`) for any
  rejected write, including the new validation `ConvexError`s — `getVexErrorMessage` extracts
  the most specific available message. `AdminLayout` mounts the shared `<Toaster>`, which
  detects an ancestor `<Toaster>` (rendered by the host app) and skips mounting a duplicate.
  `CreateDocumentModal` now renders only a collection's required fields (a quick create);
  `RenderFieldInputComponents` gained a `fieldKeys` filter to support it.

  **`create-vexcms`.** The `base-nextjs` template's `convex/vex.ts`/`vex/globals.ts`/
  `vex/media.ts` now wrap their mutation builders with `createVexMutations`, so a freshly
  scaffolded project gets `afterChange`/`afterDelete` by default instead of needing to
  discover the wrapper by hand. The `marketing-site` overlay's `pages.ts` also gets a
  `textValidator` uniqueness check on `slug`, matching `apps/www`'s.

## 0.1.0-alpha.19

## 0.1.0-alpha.18

### Patch Changes

- ed502a9: Bumped `patch` despite being breaking: the `alpha` pre-release track keeps every package on
  the `0.1.0` base so `changeset pre exit` lands on `0.1.0`. The breaking surface is itemized
  below and in the commit's `BREAKING CHANGE:` footer.

  Split the config in two: `vex.config.ts` is client-safe and imported directly by the browser, `vex.config.server.ts` layers on the auth adapter and storage adapters.

  `sanitizeConfigForClient` nulled every function it sent across the RSC boundary and dropped `access` entirely, so field `validate`, `condition`, and custom `components` were always `null` on the client and three providers existed only to smuggle live values around that hole. The boundary is gone rather than worked around.

  **`@vexcms/core`.** `defineConfig(input): VexClientConfig` now resolves the client half; the new `defineServerConfig({ config, server })` layers on `server.auth.adapter` and `server.storage.adapters` and returns `VexConfig`, which still spreads every client field so existing `config.collections` readers compile unchanged. `sanitizeConfigForClient`, `stripNonSerializable`, and `ClientVexConfig` are deleted. `VexConfigInput` is replaced by `VexClientConfigInput` / `VexServerConfigInput`. `schema` and `types` live on the client config — they are inert path strings, and `vex.config.ts` is the one file a developer edits for settings.

  **`@vexcms/react`.** `VexAccessProvider` and `StorageAdapterContextProvider` are removed; one `VexConfigProvider` replaces all three contexts, with `useVexAccess()` and `useStorageAdapterMap()` kept as derived reads of `useVexConfig()`. `useVexConfig()` now throws outside the provider instead of returning an empty config. Every config-shaped prop crossing the server→client boundary is deleted: `AdminLayout`, `AppSidebar`, `AdminTopNav`, `DashboardView`, and `GlobalsListView` read the config from context, and the view/modal `collection` / `global` props now take a slug the component resolves from context rather than a full config object.

  **`@vexcms/next`.** `NextAdminLayout` and `NextAdminLayoutClient` no longer take `config`; the admin panel's client tree gets it from the app's own `VexConfigProvider` mount. `NextAdminPage` keeps `config` — it is a server component handing data to another server function.

  **`@vexcms/better-auth`.** New client-safe `./client` entry exporting `betterAuthCollections(schema)`, which builds the admin panel's auth collections from a declarative plugin-descriptor map without instantiating a single Better Auth plugin (~1 KB in the browser instead of ~154 KB gzipped). `betterAuthAdapter` stays server-only and becomes the verifier: `defineServerConfig` compares its collections against the client config's declaration and throws `VexAuthConfigError` naming the divergence.

  **`@vexcms/file-storage-convex`.** New `./client` entry exporting `defineMediaCollection` and `uploadFile`, so declaring a media collection no longer drags the Convex server SDK into the browser graph. Media collections move onto the client config's `mediaCollections`, and `convexFileStorage()` no longer accepts a collection list.

  **`@vexcms/cli`.** `vex dev` / `vex generate` / `vex deploy` resolve `vex.config.server.*` before falling back to `vex.config.*`, and fail with a clear message when only a client config exists.

## 0.1.0-alpha.17

## 0.1.0-alpha.16

## 0.1.0-alpha.15

## 0.1.0-alpha.14

## 0.1.0-alpha.13

### Minor Changes

- Public pages can now be prerendered and cached, and an admin-panel write purges
  the paths it invalidated.

  **Why they could not be cached before.** A `cookies()` read reached every route
  through the root layout's `AuthServerProvider`, and `fetchQuery`
  (`convex/nextjs`) hard-codes `cache: "no-store"`. Either alone forces a route
  dynamic. `AuthServerProvider` now mounts in `app/(vexcms)/admin/layout.tsx`,
  where a cookie read belongs, and server reads go through a new cached client.

  **`@vexcms/next` gains two entry points.** `@vexcms/next/cache` exports
  `createVexServerClient` — a server-only Convex read client that never sets
  `no-store` and dedupes per request via `React.cache`, so a page and its
  `generateMetadata` share one round trip — and `createVexRevalidateRoute`, a
  session-authorized `POST` handler that purges affected paths. `@vexcms/next/seo`
  exports `vexStaticParams`, `createVexSitemap`, `createVexRobots`, and
  `vexMetadata`; each tolerates an unreachable deployment so a build with
  placeholder env still succeeds.

  **`@vexcms/core` gains route mapping and revalidation vocabulary.** `routes.map`
  in `vex.config.ts` answers "which public paths render this document?".
  `resolveTargets` invokes it once per document _state_, so renaming a slug purges
  both the old and the new path. The wire contract
  (`VexRevalidateChange`, `VexRevalidateRequest`/`Response`,
  `VEX_REVALIDATE_BATCH_SIZE`) lives here because `@vexcms/react` builds it and
  `@vexcms/next` parses it, and neither depends on the other. Also new:
  `publishedSlugs`, a bypass-access slug reader for sitemaps and
  `generateStaticParams`.

  **`@vexcms/react` gains the write-side purge.** `useVexMutation` wraps a Convex
  mutation and fires a purge after it succeeds — fire-and-forget, because a failed
  purge is a stale page but a failed save is lost work. `useVexRevalidate` and
  `RevalidateButton` add a user-initiated purge (mounted in `CollectionEditView`
  and `CollectionListView`) whose failures surface, covering what a client-driven
  purge cannot reach: Convex dashboard edits, `npx convex import`, or a tab closed
  mid-request.

  **Automatic `updatedAt`.** `defineCollection` now injects an optional
  `updatedAt` number field on every content collection, and `create`/`update`
  stamp it. Auth-adapter-owned collections (`meta.protected`) and collections
  opting out with `{ timestamps: false }` never receive it, and a field the auth
  adapter declares itself (`meta.locked`) is never overwritten.

  **`create-vexcms`** templates carry all of the above, and
  `base-nextjs/package.json` gained the `pnpm.overrides` +
  `peerDependencyRules` block the monorepo already used — without it a fresh
  scaffold's `pnpm install` failed outright once `@better-auth/passkey` published
  a minor whose peer range excluded the pinned `better-auth`.

  BREAKING CHANGE: `defineCollection` injects an `updatedAt` field into every
  content collection, so `convex/vex.schema.ts` and `src/vex.types.ts` must be
  regenerated and the schema pushed — run `vex dev` (or `vex dev --once`) before
  the next write, or Convex rejects the stamped column. A collection that already
  declares its own field named `updatedAt` is now a compile-time and runtime
  error: rename it, or opt the collection out with `{ timestamps: false }`. The
  ISR window is not configurable through `vex.config.ts`; Next reads
  `export const revalidate` by static analysis before any module executes, so it
  must be an inline literal in each route file.

## 0.1.0-alpha.12

### Patch Changes

- 454e7a8: Deny caller-scoped rules in query-shaping, not just per-document, when the
  caller has no user; tie Better Auth's anonymous plugin to `anonRole` by role
  string instead of by accident; and clean up the docs.

  **`resolveAccessRule`'s query-shaping pass now shares `hasPermission`'s
  sentinel guard.** `anon-constraint-fail-closed` (an earlier changeset) fixed
  `hasPermission`'s per-document pass so a caller-scoped rule reached through
  `anonRole` denies, rather than crashing or silently widening, when there is no
  user to scope to. `resolveAccessIndex`/`resolveAccessConstraint` — the sibling
  pass that decides which `withIndex`/`.filter()` a query gets — still defaulted
  to a plain `{}`, so a rule like `base-nextjs`'s own
  `fq.eq("email", user.email)` compiled `eq("email", undefined)` for a
  sessionless caller. Convex reads `undefined` as "field is absent," so `find`
  and `search` read a widened range before the per-document check (correctly)
  threw the rows away — safe, but reading more than the rule permits. The
  sentinel-`Proxy` technique is now extracted into a shared
  `createUserReadSentinel` (`@vexcms/core/access/userReadSentinel`) used by
  both passes, so they can no longer disagree about which rows a rule
  describes. Two new tests in `resolveAccessRule.test.ts` pin the query-shaping
  side the way the original three pin the per-document side.

  **That guard was previously unreachable from every real server call.**
  `create`, `get`, `update`, `remove`, both `globals` write paths, both `media`
  API files, and `find`/`search`'s own per-document filters all normalized
  `user: args.auth?.user ?? {}` before calling `hasPermission` — collapsing a
  sessionless caller's `null` to `{}` upstream defeats a `null`-keyed sentinel
  before it ever runs. All 19 call sites across `@vexcms/core`'s API layer now
  pass `?? null` through, matching what `find`/`search` already did for their
  index-resolution calls, so the sentinel actually protects every write and
  per-document read path, not only `find`'s indexed query.

  **`@vexcms/better-auth` gains `anonRoleDatabaseHook(role)`.** Better Auth's
  `additionalFields` default-fills `roles` on every new user regardless of
  `isAnonymous`, so an anonymous-plugin visitor silently lands in whatever role
  every other new signup gets — `anonRole` never actually applies to it, only
  to a caller with no session at all. The new hook is a
  `databaseHooks.user.create.before` that stamps the SAME role string passed to
  `defineAccess({ anonRole })` onto anonymous-plugin users specifically,
  keeping the two in lockstep by construction instead of by coincidence. Wired
  into `apps/www` and the `base-nextjs` template's `auth/options.ts`, both
  still assigning anonymous visitors the existing `"user"` role — no
  permission-matrix change, just an explicit, inspectable stamp instead of an
  implicit shared default.

  **Docs.** Stopped documenting patterns versioning & drafts will supersede and
  API that does not exist: example collections no longer hand-roll
  `status`/`publishedAt` fields; three published READMEs (`@vexcms/next`,
  `@vexcms/react`, `@vexcms/richtext-plate`) now use their real package names
  instead of pre-rename ones; unshipped feature sections (versioning & drafts,
  live preview, impersonation) are now roadmap notes; documented exports that
  were never exported are removed from every table and example; `@vexcms/core`'s
  field-type table lists the 12 shipped types instead of a mix of 13 wrong ones.
  `GlobalEditView`'s heading now renders the global's label in `text-primary`,
  matching how the rest of the admin panel distinguishes a document's identity
  from its chrome.

## 0.1.0-alpha.11

## 0.1.0-alpha.10

### Patch Changes

- Sync both templates with `apps/www`, which is the source of truth for the
  marketing overlay.

  **The scaffolded favicon was Next.js's own mark.**
  `base-nextjs/public/favicons/favicon.ico` shipped the framework's default
  black circle and white triangle, so every scaffolded project put Next's logo
  in the tab strip. It is now the VexCMS chevron at 16/32/48, and the marketing
  overlay adds `public/favicon.svg` plus
  `public/favicons/apple-touch-icon.png` with `src/app/layout.tsx` declaring
  all three — SVG first, since every current engine reads `image/svg+xml` and
  the `.ico` only serves older ones. These are placeholder branding in exactly
  the sense `BrandMark` and the seeded "VexCMS" site name already were; the
  layout's doc comment says which files to replace and why two must stay
  raster.

  **Install copy pointed at a tag that would downgrade the project.** The
  marketing seed, `Hero`, `FAQ` and `HowItWorks` defaults, and base's
  `component-example.tsx` all told users to run `create vexcms@latest`. Only
  the `0.1.0-alpha.*` line carries the current API; `latest` still resolves to
  the old `0.0.20` release. Every install string now uses `@alpha`.

  **Docs links resolved to nothing.** The `Header`, `Footer` and `CTA` block
  defaults linked a relative `/docs`, which no scaffolded route serves. They
  now point at `https://docs.vexcms.dev`.

  **`CodeShowcase` logged a React key warning on every render.** Its pane map
  returned a bare `<>` with keys on the fragment's children, which React does
  not count — now a keyed `Fragment`.

  **The home code showcase demonstrates the wrong thing.** It paired a block
  definition with the interface generated from it. It now shows a blog `posts`
  collection beside the Convex schema `vex dev` emits from it, taken verbatim
  from the generator — including the `by_author` index vex infers from the
  relationship.

  **Not synced, deliberately.** `apps/www`'s always-visible admin button and
  its `AdminDemoButton` stay in the app. It works by minting a Better Auth
  anonymous session, which is right for a public demo of the CMS and wrong for
  a user's own project: base's access matrix sets `adminPanel.access: false`
  for the `user` role, so the button would land a visitor on `/unauthorized`,
  and granting the access instead would make every scaffolded project's panel
  publicly readable. The template keeps its `useCanAccessAdminPanel()` gate,
  and the seeded header keeps an `Admin` nav item as the owner's route in.

## 0.1.0-alpha.9

### Patch Changes

- Fix the scaffolded `getSessionToken()` missing the session cookie in production.

  Better Auth prefixes its cookies with `__Secure-` whenever the resolved
  `baseURL` is https (`better-auth/dist/cookies`: the prefix is applied when
  `baseURLString.startsWith("https://")`). Over http the cookie is
  `better-auth.session_token`; on a real domain it is
  `__Secure-better-auth.session_token`.

  The template's `src/auth/serverUtils.ts` read only the bare name, so it worked
  on localhost and returned `null` on every deployed site. Nothing threw and
  nothing logged — `getCurrentUser()` simply resolved to `null`, the admin layout
  passed `user={undefined}` across the server→client boundary, and client-side
  `hasPermission` then resolved the caller through `anonRole` instead of their real
  roles. The result was an admin panel that authenticated fine, rendered its shell,
  and showed an empty dashboard with no collections, no globals, and no errors
  anywhere.

  The route gate did not catch it because it uses `getToken()` from
  `@convex-dev/better-auth/nextjs`, which handles the prefix — so the server
  admitted the user while the client denied them everything. `src/proxy.ts` in the
  same template already read both names; only `serverUtils.ts` was wrong.

  It now checks the prefixed name first and falls back to the bare one, matching
  both Better Auth's own reader and the existing proxy.

## 0.1.0-alpha.8

## 0.1.0-alpha.7

### Patch Changes

- 84f09e4: Rebuild the marketing template around the VexCMS site design, and fix five
  defects that made a scaffolded marketing site unusable.

  **Defects fixed**

  - `next.config.ts` pinned `turbopack.root` to the app directory, which is
    correct standalone but breaks every `--monorepo` scaffold: dependencies are
    hoisted into the workspace root store, so `next build` failed with "Could not
    find the Next.js package". It now walks up for `pnpm-workspace.yaml` and falls
    back to the app directory.
  - The marketing overlay's `(frontend)/(site)/page.tsx` collided with base's
    `(frontend)/page.tsx` — both resolve to `/`, and base's bare bootstrap page
    won, so the seeded marketing home page was unreachable. The installer now
    removes base's home route when the overlay is applied.
  - The marketing site inherited base's fail-closed session gate, which guards
    every route but `/`. `/features`, `/roadmap` and every other CMS page
    redirected anonymous visitors to sign-in. The overlay now ships its own
    `proxy.ts` guarding `/admin/:path*`; base's remains fail-closed.
  - `anyApi` was used for client-side reads in `PageContent`, `SiteHeader` and
    `SiteFooter`, discarding types in a project that has a fully generated `api`.
    All reads now go through `@convex/_generated/api`.
  - `logoImage` was passed straight to `<img src>`, but an `upload()` field stores
    an array of media ids — the logo never rendered. A new `MediaImage` component
    resolves the id through the storage adapter and renders `next/image`.

  **Template**

  - Three new blocks — `Stats`, `CodeShowcase` (shiki-highlighted, server-rendered)
    and `Split`.
  - `Hero` gains `variant` (`full` / `compact`) and `installCommand`;
    `Roadmap`'s `status` becomes `shipped | in-progress | planned | exploring`.
  - All eight existing renderers rebuilt against the design; new shared
    `Container`, `SectionHeader`, `BrandMark`, `CopyButton`, `InstallCommand`,
    `CodePane` and `MediaImage` components.
  - Renderers now import their generated block types from `vex.types.ts` instead
    of re-declaring field shapes by hand.
  - `shiki` is added by the installer for marketing scaffolds only, so `--bare`
    does not pay for it.
  - A fresh scaffold now passes `lint` with zero problems; previously it reported
    17 errors and 214 warnings before any code was written.

  **Admin readability.** Every collection and global in the marketing template
  now declares `admin.icon`, so the sidebar reads as labelled sections rather
  than a list of identical entries — `pages` `FileText`, `headers` `PanelTop`,
  `footers` `PanelBottom`, alongside the existing `themes` `Palette`, `images`
  `Image`, `users` `Users` and `siteSettings` `Settings`. Every field across
  every collection, global and block config now carries an explicit `label`
  (`users.name` was the last one relying on key inference), and the seeded home
  hero sets its `variant` and `installCommand` values so no shipped block leaves
  a field blank that the design expects filled.

  The array item headers were the worst of it: `FormLabel` falls back to the
  field's path when a field has no label, and `group()` defaults `label` to `""`
  (only `defineCollection` infers one), so every repeatable item rendered as
  `[10] - blocks[3].items[9]`. The `group()` passed as each array's `items` now
  carries a singular label, so the admin reads `[10] - Roadmap Item`,
  `[2] - Feature`, `[3] - Menu Item` and so on across all 12 array fields.

## 0.1.0-alpha.6

## 0.1.0-alpha.5

### Patch Changes

- Three small fixes found while dogfooding a live scaffold post-alpha.4.

  `FilledInput`'s per-item remove button now respects the upload field's
  `readOnly` config (`disabled={readOnly || Boolean(accessError)}`) instead of
  only disabling on an access error — collection views that mark the field
  read-only could still delete uploaded media.

  `AccordionTrigger`'s `postIconChildren` now render as a `Header` sibling
  instead of nested inside `AccordionPrimitive.Trigger`. The Trigger renders a
  native `<button>`, so a `<Button>` (or other interactive element) passed as
  `postIconChildren` produced invalid `<button>` nesting and a hydration error;
  moving it outside also drops the need for `e.stopPropagation()` to keep the
  action clickable without toggling the accordion.

  `create-vexcms`'s `base-nextjs` template auto-derives `next.config.ts`'s
  `images.remotePatterns` Convex hostname from `NEXT_PUBLIC_CONVEX_URL` instead
  of leaving a commented-out placeholder for the developer to fill in by hand;
  falls back to an empty list when the URL is unset or unparsable (e.g. a
  deployment-less build with `SKIP_ENV_VALIDATION`).

## 0.1.0-alpha.4

### Patch Changes

- b111985: Template iteration round proven in a live scaffold: the marketing overlay wires the theme
  system end to end (overlay root layout + admin layout with scoped `ThemeStyle`/`ThemeLive`,
  `ThemeScript` in base kills the light-mode flash) and gains a headless `FirstAdminBootstrap`;
  `next.config.ts` pins `turbopack.root` so scaffolds nested inside an outer monorepo stop
  adopting the outer lockfile; Tailwind's `@source` scan narrows to package `dist` output and
  excludes `public/`; the users collection gains a `name` field with `useAsTitle`; marketing
  seed data adds features/roadmap pages and corrects block defaults (GitHub links, alpha badge).

## 0.1.0-alpha.3

### Patch Changes

- Fix the default (`--orgs` declined) scaffold, which failed `pnpm build` — the installer stripped
  the organization plugin but ten checked-in template files still referenced `organization`
  unconditionally. `configureOrganizations(false)` now also strips organization wiring down to the
  org-free shape (`convex/vex.ts`, `convex/vex/globals.ts`, `convex/vex/media.ts`,
  `convex/auth/api.ts`, `src/auth/access.ts`, `src/context/AuthContext.tsx`,
  `src/auth/hasPermission.ts`, `src/db/constants/index.ts`, and `src/vexcms/api.ts` for full
  scaffolds) instead of leaving them referencing a table that no longer exists once the first
  `vex dev` regen drops the organization tables from the generated registry. Every transform throws
  loudly when its expected pattern is missing, instead of silently no-opping on template drift.
  `--orgs` accepted scaffolds are untouched.

  Also: the `base-nextjs` template's `convex/tsconfig.json` drops the deprecated `baseUrl` and adds
  `types: ["node"]` (the relocated `convex/auth/options.ts` reads `process.env`) and
  `../src/vex.types.ts` to `include`, so the convex program actually sees the generated
  `vex.types.ts` module augmentation instead of typing `settings`/`user` as `{}`/`unknown`.
  `README.md`'s (and the root `create-vexcms` README's, and the docs quickstart guide's) stand-up
  sequence now documents `npx convex env set SITE_URL ...` / `npx convex env set
BETTER_AUTH_SECRET ...` — Better Auth runs inside the Convex deployment and never reads
  `.env.local`, and omitting this step is the most common cause of a `403` on first sign-in.

  Also drops the unused `motion` dependency from the `base-nextjs` template.

## 0.1.0-alpha.2

### Minor Changes

- Ship real `base-nextjs` and `marketing-site` templates, previously README stubs: auth, admin
  panel, media, users, and the first-admin bootstrap flow in `base-nextjs`; pages, headers,
  footers, themes, `siteSettings`, 8 marketing blocks, theme wiring, and seed data in the
  `marketing-site` overlay. Add `--monorepo` (catalog-aware, targets `apps/<name>` under the
  nearest `pnpm-workspace.yaml`) and `--yes` (accepts every prompt's default) flags.

### Patch Changes

- fb55d58: Publish `peerDependencies` as ranges instead of exact versions.

  `peerDependencies` previously inherited exact versions from the pnpm catalog, so
  installing alongside a newer `convex`, `lucide-react`, or `@tanstack/react-table`
  produced a peer conflict. Peers now resolve from a dedicated `peers` catalog of
  deliberate ranges, and `@vexcms/core` is peered as a compatible range rather
  than an exact version. `dependencies` are now published as exact versions instead of ranges
  (`nanoid: 5.1.16`, not `^5.1.11`), so an install cannot silently pick up a
  different transitive tree than the one tested.

  `@vexcms/next` now declares `next >=15.0.0`, correcting a `>=14.0.0` claim that
  never held — the admin page awaits `params`, which requires Next 15 typings.

- bde8141: Enforce the `adminPanel` access gate, fix two authorization defects, and add a single switch for
  turning RBAC off.

  - `@vexcms/core`: new `canAccessAdminPanel()` answers the `adminPanel.access` gate without
    callers hand-typing the subject and action — nothing consulted that subject before, so any
    authenticated caller reached the admin panel regardless of the matrix. `defineAccess()` gains
    `enabled` (default `true`), checked inside `hasPermission`, so one field on the resolved config
    turns access control off for the server guards and the admin UI together. **Security fix:**
    `update` authorized against the caller-supplied patch rather than the stored document, letting
    a per-document rule be satisfied by the request body; it now fetches and checks the stored row,
    matching `get`/`find`/`remove`. `deleteMedia` now passes the stored document too, so
    per-document delete rules are satisfiable.
  - `@vexcms/react`: new `UnauthorizedView` for callers who fail an access check. `Button` gains
    `aria-disabled:*` variants so a link-rendered button (`nativeButton={false}`) actually greys
    out and stops responding — `disabled:*` never matched the rendered `<a>`. `CollectionListView`
    had its create button's `disabled` prop inverted; bulk delete is now permission-gated in both
    the collection and media list views.
  - `@vexcms/cli`: removed the unimplemented `schema/generateSchema.ts` stub (superseded by core's
    `generateVexSchema`, and already excluded from the package's own test run). JSDoc completed
    across the package; a `pushSchemaStandalone` description that claimed to run `convex deploy`
    now matches its actual `dev --once` behavior.
  - `@vexcms/better-auth`, `@vexcms/richtext-plate`, `create-vexcms`: JSDoc completed on exported
    symbols; unused imports and bindings removed. No behavior changes.

- b67c8ab: Publish under Apache-2.0 with full package metadata.

  Every published manifest now carries `license: "Apache-2.0"` (root `LICENSE` +
  `NOTICE` added), `description`, `keywords`, `author`, `homepage`, and
  `repository` with per-package `directory`. `sideEffects: false` is declared
  where verified side-effect-free; `@vexcms/next` declares `["*.css"]` because it
  exports `./styles`. Packages publish to the `alpha` dist-tag
  (`publishConfig.tag`), leaving `latest` untouched until promotion.

## 0.0.20

### Patch Changes

- ba4663b: - Fix `hasPermission` returning denied for empty fields array (creating globals with no fields)
  - Fix `mergeRolePermissions` treating empty fields as denied instead of falling through to boolean
  - Fix `resolvePermissionCheck` returning empty object for empty fields
  - Fix `defineAccess` validation warning on `admin` permission key (built-in, not a resource)
  - Fix `sanitizeConfigForClient` stripping `access` property (contains functions that can't serialize across RSC boundary)
  - Fix auto-generated delete mutations not passing document data to `hasPermission` (dynamic callbacks received undefined)
  - Fix auto-generated update mutations not fetching existing document for permission checks
  - Fix auto-generated create mutations not passing fields data to `hasPermission`
  - Add `VexPlugin` type and plugin execution in `defineConfig`
  - Add `buildSiteMetadata` for framework-agnostic SEO metadata merging
  - Add `VexGlobal` slug type parameter for defineAccess autocomplete on globals
  - Add `admin` permission resource on roles for admin panel access control
  - Add `checkAdminAccess` function
  - Add `normalizeSlug` pattern (strips leading slashes, treats / and /home as home)
  - Fix sidebar hydration mismatch (localStorage read moved to useEffect)
  - Add external link button to live preview toolbar
  - Fix `useLocalStorage` hydration mismatch (defer localStorage read to useEffect)
  - Fix `GlobalEditView` creating documents with empty fields (now uses generateFormDefaultValues)
  - Add per-document delete permission check in CollectionsView (greyed out delete button)
  - Add duplicate document button to CollectionEditView
  - Add globals to dashboard view
  - Add "View Site" link on dashboard
  - Add server-side prefetch support (initialData props on all views)
  - Convert GlobalEditView to TanStack Query
  - Fix `convex/tsconfig.json` path aliases being overwritten by Convex during project provisioning (file watcher patches it back)
  - Add `ensureSchemaFileExists` placeholder for first-run bootstrap
  - Add `patchConvexTsconfig` to ensure ~/\* and @convex/\* aliases exist
  - Add marketing-site template (8 blocks, SSR prefetch, ThemeStyle, icon picker, access config)
  - Add `convex/tsconfig.json` with path aliases to base template
  - Add `culori` and `motion` dependencies to base template
  - Add anonymous auth plugin for demo site template
  - Fix missing ThemeImport, accordion, colorConvert files in template
  - Fix collections index removing site_settings (moved to globals)
  - Update admin layout with checkAdminAccess enforcement
  - Update proxy.ts and serverUtils.ts for \_\_Secure- cookie prefix
  - Remove legacy permissions.ts, replace with defineAccess
  - Deploy marketing site with SSR, SEO metadata, theme CSS injection
  - Add WelcomePage bootstrap flow (first user promotion)
  - Add admin button in header using checkAdminAccess
  - Fix vex.config.ts access import path
  - Move ThemeStyle to root layout (covers admin + frontend)
  - New demo site with anonymous auth, daily reset cron, permissive access
  - Protected page deletion (home, features, pricing, roadmap cannot be deleted)
  - Reset countdown banner before midnight UTC
  - Auto anonymous sign-in on first visit

## 0.0.19

### Patch Changes

- 70a9c37: fix permissions bug and hydration error bug

## 0.0.18

### Patch Changes

- 959b166: fix checkPermissions bug that wasnt respecting proper config for certain scenarios

## 0.0.17

### Patch Changes

- 82a0384: update dashboard view to show globals, update default admin permissions to allow full access to all default tables in site template

## 0.0.16

### Patch Changes

- d71661c: update next to 16.2.1 in catalog

## 0.0.15

### Patch Changes

- 12b02aa: fix: strip access config from sanitized client config as it includes functions

## 0.0.14

### Patch Changes

- 7227569: fix: add back onboarding flow for site template in create cli package
- 46dd320: fix: add utils to resolve slugs in pages collection for site template

## 0.0.13

### Patch Changes

- b72d981: added dom.iterable to convex tsconfig lib in templates

## 0.0.12

### Patch Changes

- fff842b: create cli: add tsconfig json for convex in all templates

## 0.0.11

### Patch Changes

- d2191b0: fix: add missing dependencies in package json file for marketing site template in create cli

## 0.0.10

### Patch Changes

- 2c61dab: add missing template files for marketing site scaffold in create cli

## 0.0.9

### Patch Changes

- 7d11f3c: 0.0.9

## 0.0.8

### Patch Changes

- f8a86a1: lock @convex-dev/better-auth package to 0.10.11 since 0.10.13 doesnt work

## 0.0.7

### Patch Changes

- 5c4b116: update template package versions, add a script that updates teh template package json versions for @vexcms packages to match the current version being published that happens on version:packages

## 0.0.6

### Patch Changes

- 9acf057: update tsconfig so its not using workspace configs for files that dont exist outside of the workspace when in the project dev setup

## 0.0.5

### Patch Changes

- bfe4eef: update create vexcms package to ship dotfiles w underscore prefixes, then rename then back after pulling from package repo

## 0.0.4

### Patch Changes

- 91be00e: update package readmes, add installation and getting started instructions, add version selection and port specification for create vexcms package

## 0.0.3

### Patch Changes

- a1ca6dd: added the create vexcms cli package for scaffolding new projects using vexcms and all packages. www apps folder is working representation of this cli. added some bug fixes around versioning for collections w drafts enabled. some livePreview x versioning bug fixes. updated onboarding experience for the marketing site template w driver.js for an onboarding tour on first user sign in for each user. automatically make first user in convex db the admin user and autoredirect to the admin panel.
