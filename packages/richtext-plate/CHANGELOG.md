# @vexcms/richtext

## 0.1.0-alpha.45

## 0.1.0-alpha.44

### Patch Changes

- 6647fa3: `RichText` (`@vexcms/richtext-plate/render`) now renders stored content as plain React elements
  instead of running Plate's static editor. A page that only displays rich text no longer ships the
  editor: the renderer goes from about 421 KB to about 4 KB minified. Output is deterministic, so
  content stored without node ids (seeded or written by hand) no longer fails hydration in a
  server-rendered client component. Every node the editor saves still renders: headings,
  paragraphs, indent and legacy lists, blockquotes, code blocks, links, images, horizontal rules,
  tables and the bold/italic/underline/strikethrough/code marks. Bulleted and numbered lists are
  indented by their stored `indent` level, so their markers are no longer clipped inside a
  container with `overflow: hidden`.

  **Breaking:** `getStaticComponents` is removed. To render a single node yourself, use the new
  `StaticNode`, `StaticLeaf` and `StaticChildren` exports. The `<div>` wrapper `RichText` renders no
  longer carries Plate's `slate-editor` class or `data-slate-*` attributes; style it through
  `className`.

## 0.1.0-alpha.43

## 0.1.0-alpha.42

## 0.1.0-alpha.41

## 0.1.0-alpha.40

## 0.1.0-alpha.39

### Patch Changes

- dc4302b: Read-only fields now mute their filled values, matching the existing muted label treatment
  (the same `opacity-50` a disabled label/input already gets). A relationship field's single
  or `hasMany` item name text, an upload field's filename/alt text, a rich text field's
  rendered content, a blocks field's block-type badge, and a select field's chip/tag text all
  dim to `opacity-50` when their field is read-only — the relationship/upload thumbnail image
  and the color field's swatch block are deliberately left untouched. The JSON/code editor's
  own read-only dimming is corrected from `opacity-80` to the same `opacity-50` every other
  read-only control uses. The date and color fields already muted their filled value correctly
  (a `disabled`-styled native `<input>`/trigger) and needed no change.

## 0.1.0-alpha.38

## 0.1.0-alpha.37

## 0.1.0-alpha.36

## 0.1.0-alpha.35

## 0.1.0-alpha.34

## 0.1.0-alpha.33

## 0.1.0-alpha.32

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

## 0.1.0-alpha.30

### Patch Changes

- a4fea41: Rich text editor upgraded to Plate 53, with fixes:

  - **Plate 53.** `platejs` and every `@platejs/*` dependency moved to 53.x (`platejs` 53.5.2).
  - **Blockquotes.** Plate 53 stores a blockquote as a container of paragraphs. The toolbar's quote button now wraps and unwraps blocks, so a quote can be toggled off again. Quotes saved before the upgrade are converted to the new shape when the editor opens, so toggling one off no longer deletes its text. Opening a document does not mark it as edited.
  - **Rendered lists.** `RichText` renders bulleted and numbered lists again. Plate 53 had moved the list wrapper out of the plugin it uses.
  - **Valid markup.** `RichText` no longer puts lists or links inside a `<p>`, which fixes React hydration errors on rendered pages and in the list-view peek panel. Links now stay inline in their paragraph instead of breaking onto their own line.
  - **Sticky toolbar.** The editor toolbar now pins flush to the top of the admin form while you scroll. It reads the new `--vex-form-sticky-top` CSS variable, which the admin's form scroll area sets to cancel its own top padding.
  - **Read-only blocks.** "Collapse all" and "Expand all" stay usable on a read-only blocks field, matching array fields. They only change which blocks are open, never the value.

## 0.1.0-alpha.29

## 0.1.0-alpha.28

### Patch Changes

- aa9f68d: Re-recorded the case-only renames of `components/Elements.tsx`, `components/Leaves.tsx`
  and `components/EditorElements.tsx` — macOS's case-insensitive filesystem had hidden them from
  git, so case-sensitive checkouts (Linux CI, builds from source) failed to resolve the imports.

## 0.1.0-alpha.27

### Patch Changes

- 6764c26: Field input consistency pass. New fields: `email()`, `textarea()`, `json()`, and the
  non-stored layout fields `tabs()`, `collapsible()`, `row()` and `ui()` (flattened by
  `getDataFields()`; a named tab stores its fields as one group-shaped value). Every field
  accepts `admin.condition({ data, siblingData })`, enforced in the admin form and on the
  server (a hidden field skips `required`/`validate`). `admin.mask` on text/email/number/url
  plus project defaults in `fields.inputMasks`. `min`/`max` take `number | [number, string]`;
  `admin.width` takes any CSS width. Experimental extension points: per-field
  `admin.components` overrides and contributions, project-wide `fields.<type>` overrides, and
  `blocks`/`array` action contribution lists. Admin: responsive form layout driven by the form
  column width, array/blocks item actions (duplicate, move, insert, remove, collapse all), a
  block clipboard across fields/documents/collections, relationship overhaul, tabs that open on
  the first error, and focus on the first invalid field after a failed save.

  Breaking: `array()` drops `labels` (its `label` is the plural, `items.label` the singular);
  `min`/`max` `{ value, error }` objects and `admin.width: "half" | "full"` are removed;
  `FieldAdminConfigInput`/`FieldAdminConfig` take `<TCollectionSlug, TComponent>` and the
  per-type admin types that only added `condition` (array, checkbox, color, date, json,
  richtext, textarea, upload, row, tabs) are deleted.

## 0.1.0-alpha.26

### Patch Changes

- 7d51f56: Richtext field shipped end to end (`richtext()`, root `editor:` adapter contract,
  inline images through the media collection, image resize/crop, upload-from-editor),
  and unpublish reworked to demote-and-promote: no history row is written; the
  previous published version's snapshot is promoted onto the live row in place, the
  taken-down version loses its `publishedAt`, and a confirmation dialog names the
  version that will take over. Old versions can be republished (or restored as the
  current draft) verbatim without creating new history rows; the new
  `vex_activeVersion` live-row pointer drives the history dropdown's Active marker.

## 0.1.0-alpha.25

### Patch Changes

- Updated dependencies [9994049]
  - @vexcms/core@0.1.0-alpha.25

## 0.1.0-alpha.24

### Patch Changes

- Updated dependencies [865f360]
- Updated dependencies [ff79cc3]
- Updated dependencies [865f360]
  - @vexcms/core@0.1.0-alpha.24

## 0.1.0-alpha.23

### Patch Changes

- Updated dependencies [649cafa]
  - @vexcms/core@0.1.0-alpha.23

## 0.1.0-alpha.22

### Patch Changes

- Updated dependencies [09d733d]
  - @vexcms/core@0.1.0-alpha.22

## 0.1.0-alpha.21

### Patch Changes

- Updated dependencies [b5263dc]
  - @vexcms/core@0.1.0-alpha.21

## 0.1.0-alpha.20

### Patch Changes

- Updated dependencies [9e5cd80]
  - @vexcms/core@0.1.0-alpha.20

## 0.1.0-alpha.19

### Patch Changes

- Updated dependencies [54636f9]
  - @vexcms/core@0.1.0-alpha.19

## 0.1.0-alpha.18

### Patch Changes

- Updated dependencies [ed502a9]
  - @vexcms/core@0.1.0-alpha.18

## 0.1.0-alpha.17

### Patch Changes

- Updated dependencies [d7384b6]
  - @vexcms/core@0.1.0-alpha.17

## 0.1.0-alpha.16

### Patch Changes

- Updated dependencies
  - @vexcms/core@0.1.0-alpha.16

## 0.1.0-alpha.15

### Patch Changes

- Updated dependencies
  - @vexcms/core@0.1.0-alpha.15

## 0.1.0-alpha.14

### Patch Changes

- Updated dependencies
  - @vexcms/core@0.1.0-alpha.14

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies
  - @vexcms/core@0.1.0-alpha.13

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

- Updated dependencies [454e7a8]
  - @vexcms/core@0.1.0-alpha.12

## 0.1.0-alpha.11

### Patch Changes

- @vexcms/core@0.1.0-alpha.11

## 0.1.0-alpha.10

### Patch Changes

- @vexcms/core@0.1.0-alpha.10

## 0.1.0-alpha.9

### Patch Changes

- @vexcms/core@0.1.0-alpha.9

## 0.1.0-alpha.8

### Patch Changes

- Updated dependencies
  - @vexcms/core@0.1.0-alpha.8

## 0.1.0-alpha.7

### Patch Changes

- Updated dependencies [84f09e4]
  - @vexcms/core@0.1.0-alpha.7

## 0.1.0-alpha.6

### Patch Changes

- @vexcms/core@0.1.0-alpha.6

## 0.1.0-alpha.5

### Patch Changes

- @vexcms/core@0.1.0-alpha.5

## 0.1.0-alpha.4

### Patch Changes

- Updated dependencies [b111985]
  - @vexcms/core@0.1.0-alpha.4

## 0.1.0-alpha.3

### Patch Changes

- @vexcms/core@0.1.0-alpha.3

## 0.1.0-alpha.2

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

- 9e68058: Ship type declarations. Published packages contained no `.d.ts` at all.

  Every `tsup.config.ts` carried `dts: false` — tsup's rollup-dts pegs the CPU on this
  dependency graph — so `types: "./dist/index.d.ts"` pointed at a file that was never
  emitted. Installing any `@vexcms/*` package gave you `any`.

  Declarations now come from `tsc -p tsconfig.build.json --emitDeclarationOnly`, run after
  tsup in each package's `build` script. `dts: false` stays, deliberately: tsup builds JS,
  tsc builds types.

  The blocker was TS6059 (`File is not under rootDir`). Workspace deps resolved through the
  `source` export condition, pulling sibling `src/` into each program. The build configs now
  set `"customConditions": []` so deps resolve through their published `types` entry
  instead; Turbo's `dependsOn: ["^build"]` guarantees upstream `dist/` exists first. Dev
  configs are untouched and still resolve through `source`.

  Also exports `AuthFieldMeta` from `@vexcms/core`. `@vexcms/better-auth` had been importing
  it through `../../core/src/auth/types`, a cross-package source path that cannot produce a
  correct declaration.

- b67c8ab: Publish under Apache-2.0 with full package metadata.

  Every published manifest now carries `license: "Apache-2.0"` (root `LICENSE` +
  `NOTICE` added), `description`, `keywords`, `author`, `homepage`, and
  `repository` with per-package `directory`. `sideEffects: false` is declared
  where verified side-effect-free; `@vexcms/next` declares `["*.css"]` because it
  exports `./styles`. Packages publish to the `alpha` dist-tag
  (`publishConfig.tag`), leaving `latest` untouched until promotion.

- Updated dependencies [8f75ecb]
- Updated dependencies [fb55d58]
- Updated dependencies [58265ed]
- Updated dependencies
- Updated dependencies [24a3058]
- Updated dependencies [4270b82]
- Updated dependencies [40efb79]
- Updated dependencies [aa56f38]
- Updated dependencies [bde8141]
- Updated dependencies [07924de]
- Updated dependencies [9e68058]
- Updated dependencies [7b1fa3c]
- Updated dependencies [b67c8ab]
  - @vexcms/core@0.1.0-alpha.2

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

- Updated dependencies [ba4663b]
  - @vexcms/core@0.0.20

## 0.0.19

### Patch Changes

- 70a9c37: fix permissions bug and hydration error bug
- Updated dependencies [70a9c37]
  - @vexcms/core@0.0.19

## 0.0.18

### Patch Changes

- 959b166: fix checkPermissions bug that wasnt respecting proper config for certain scenarios
- Updated dependencies [959b166]
  - @vexcms/core@0.0.18

## 0.0.17

### Patch Changes

- 82a0384: update dashboard view to show globals, update default admin permissions to allow full access to all default tables in site template
- Updated dependencies [82a0384]
  - @vexcms/core@0.0.17

## 0.0.16

### Patch Changes

- d71661c: update next to 16.2.1 in catalog
- Updated dependencies [d71661c]
  - @vexcms/core@0.0.16

## 0.0.15

### Patch Changes

- 12b02aa: fix: strip access config from sanitized client config as it includes functions
- Updated dependencies [12b02aa]
  - @vexcms/core@0.0.15

## 0.0.14

### Patch Changes

- 7227569: fix: add back onboarding flow for site template in create cli package
- 46dd320: fix: add utils to resolve slugs in pages collection for site template
- Updated dependencies [7227569]
- Updated dependencies [46dd320]
  - @vexcms/core@0.0.14

## 0.0.13

### Patch Changes

- b72d981: added dom.iterable to convex tsconfig lib in templates
- Updated dependencies [b72d981]
  - @vexcms/core@0.0.13

## 0.0.12

### Patch Changes

- fff842b: create cli: add tsconfig json for convex in all templates
- Updated dependencies [fff842b]
  - @vexcms/core@0.0.12

## 0.0.11

### Patch Changes

- d2191b0: fix: add missing dependencies in package json file for marketing site template in create cli
- Updated dependencies [d2191b0]
  - @vexcms/core@0.0.11

## 0.0.10

### Patch Changes

- 2c61dab: add missing template files for marketing site scaffold in create cli
- Updated dependencies [2c61dab]
  - @vexcms/core@0.0.10

## 0.0.9

### Patch Changes

- 7d11f3c: 0.0.9
- Updated dependencies [7d11f3c]
  - @vexcms/core@0.0.9

## 0.0.8

### Patch Changes

- f8a86a1: lock @convex-dev/better-auth package to 0.10.11 since 0.10.13 doesnt work
- Updated dependencies [f8a86a1]
  - @vexcms/core@0.0.8

## 0.0.7

### Patch Changes

- 5c4b116: update template package versions, add a script that updates teh template package json versions for @vexcms packages to match the current version being published that happens on version:packages
- Updated dependencies [5c4b116]
  - @vexcms/core@0.0.7

## 0.0.6

### Patch Changes

- 9acf057: update tsconfig so its not using workspace configs for files that dont exist outside of the workspace when in the project dev setup
- Updated dependencies [9acf057]
  - @vexcms/core@0.0.6

## 0.0.5

### Patch Changes

- bfe4eef: update create vexcms package to ship dotfiles w underscore prefixes, then rename then back after pulling from package repo
- Updated dependencies [bfe4eef]
  - @vexcms/core@0.0.5

## 0.0.4

### Patch Changes

- 91be00e: update package readmes, add installation and getting started instructions, add version selection and port specification for create vexcms package
- Updated dependencies [91be00e]
  - @vexcms/core@0.0.4

## 0.0.3

### Patch Changes

- a1ca6dd: added the create vexcms cli package for scaffolding new projects using vexcms and all packages. www apps folder is working representation of this cli. added some bug fixes around versioning for collections w drafts enabled. some livePreview x versioning bug fixes. updated onboarding experience for the marketing site template w driver.js for an onboarding tour on first user sign in for each user. automatically make first user in convex db the admin user and autoredirect to the admin panel.
- Updated dependencies [a1ca6dd]
  - @vexcms/core@0.0.3

## 0.0.2

### Patch Changes

- 8218c73: add package readmes
- Updated dependencies [8218c73]
  - @vexcms/core@0.0.2
