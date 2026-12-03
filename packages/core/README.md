# @vexcms/core

The foundational package for [VEX CMS](https://github.com/ianyimi/vex) — a headless content management system built for [Convex](https://convex.dev).

`@vexcms/core` provides the configuration API, field type system, schema generation, type generation, and all core utilities that power the VEX CMS ecosystem. It has no direct Convex dependency — Convex is a peer dependency only.

## Quick Start

The easiest way to get started is with the `create-vexcms` CLI:

<details open>
<summary>npm</summary>

```bash
npm create vexcms@alpha
```

</details>

<details>
<summary>pnpm</summary>

```bash
pnpm create vexcms@alpha
```

</details>

<details>
<summary>yarn</summary>

```bash
yarn create vexcms@alpha   # yarn 1: npx create-vexcms@alpha --use-yarn
```

</details>

<details>
<summary>bun</summary>

```bash
bun create vexcms@alpha
```

</details>

<details>
<summary>deno</summary>

```bash
deno run -A npm:create-vexcms@alpha
```

</details>

This scaffolds a complete project with all `@vexcms/*` packages, authentication, and an admin panel. See the [create-vexcms README](https://www.npmjs.com/package/create-vexcms) for full setup instructions.

### Manual Installation

<details open>
<summary>npm</summary>

```bash
npm install @vexcms/core@alpha @vexcms/cli@alpha @vexcms/next@alpha @vexcms/react@alpha @vexcms/better-auth@alpha @vexcms/file-storage-convex@alpha
# Rich text editor package — attaches to a `richtext()` field via `editor: plateEditor()`
npm install @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>pnpm</summary>

```bash
pnpm add @vexcms/core@alpha @vexcms/cli@alpha @vexcms/next@alpha @vexcms/react@alpha @vexcms/better-auth@alpha @vexcms/file-storage-convex@alpha
# Rich text editor package — attaches to a `richtext()` field via `editor: plateEditor()`
pnpm add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>yarn</summary>

```bash
yarn add @vexcms/core@alpha @vexcms/cli@alpha @vexcms/next@alpha @vexcms/react@alpha @vexcms/better-auth@alpha @vexcms/file-storage-convex@alpha
# Rich text editor package — attaches to a `richtext()` field via `editor: plateEditor()`
yarn add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>bun</summary>

```bash
bun add @vexcms/core@alpha @vexcms/cli@alpha @vexcms/next@alpha @vexcms/react@alpha @vexcms/better-auth@alpha @vexcms/file-storage-convex@alpha
# Rich text editor package — attaches to a `richtext()` field via `editor: plateEditor()`
bun add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>deno</summary>

```bash
deno add npm:@vexcms/core@alpha npm:@vexcms/cli@alpha npm:@vexcms/next@alpha npm:@vexcms/react@alpha npm:@vexcms/better-auth@alpha npm:@vexcms/file-storage-convex@alpha
# Rich text editor package — attaches to a `richtext()` field via `editor: plateEditor()`
deno add npm:@vexcms/richtext-plate@alpha
```

</details>

## Features

### Configuration API

Define your CMS structure with a type-safe, declarative API:

```typescript
import { defineConfig, defineCollection, text, richtext, select } from "@vexcms/core"

const posts = defineCollection({
  slug: "posts",
  labels: { singular: "Post", plural: "Posts" },
  fields: {
    title: text({ label: "Title", required: true }),
    // Rich prose uses the `richtext` field; see the Field Types section below.
    body: richtext({ label: "Body" }),
    category: select({
      label: "Category",
      options: [
        { label: "Engineering", value: "engineering" },
        { label: "Design", value: "design" },
      ],
      // `select` defaultValue is always an array, even when `hasMany` is false.
      defaultValue: ["engineering"],
    }),
  },
})

export default defineConfig({
  collections: [posts],
  admin: { user: "user" },
  basePath: "/admin",
})
```

### Client / Server Configuration Split

`defineConfig()` resolves a **client-safe** `VexClientConfig` — nothing in it may reach a
server SDK, an environment variable, or a class instance, since the browser imports this
module directly (`vex.config.ts`). Auth adapters and storage adapters are server-only, so they
layer on separately via `defineServerConfig()`, which resolves a `VexConfig` for every
server-side and Convex reader (`vex.config.server.ts`):

```typescript
// vex.config.server.ts
import { betterAuthAdapter } from "@vexcms/better-auth"
import { defineServerConfig } from "@vexcms/core"
import { convexFileStorage } from "@vexcms/file-storage-convex"

import { authOptions } from "./auth/options"

import vexConfig from "./vex.config"

export default defineServerConfig({
  config: vexConfig,
  server: {
    auth: { adapter: betterAuthAdapter({ config: authOptions }) },
    storage: { adapters: [convexFileStorage()] },
  },
})
```

`defineConfig()` validates `config.access` against the resolved collections (including
`authCollections`) as soon as it runs, since those are already in hand at client-config eval
time. `defineServerConfig()` validates that every media collection's storage adapter is
registered, and — when `server.auth.adapter` is registered — throws `VexAuthConfigError` when
the client config's `authCollections` (built by the auth package's client-safe builder, e.g.
`betterAuthCollections()` from `@vexcms/better-auth/client`) has drifted from what the live
auth adapter would produce today. Registering the adapter is optional; omitting `server.auth`
skips that check.

### Field Types

16 built-in field types with full TypeScript inference:

| Field | Description |
|-------|-------------|
| `text` | String with optional min/max length (`number \| [number, string]`) |
| `email` | Email string with format validation |
| `textarea` | Multi-line string, with a character counter |
| `json` | Arbitrary structured JSON, edited with a CodeMirror editor |
| `url` | URL string |
| `number` | Numeric with optional min/max/step |
| `checkbox` | Boolean toggle |
| `select` | Single or multi-value enum with options; `defaultValue` is always an array |
| `date` | Date stored as epoch milliseconds |
| `color` | Colour value, used by the theming system |
| `upload` | Reference to media collection documents; stores an array of media ids |
| `relationship` | Reference to another collection; stores `Id<collection>[]` |
| `group` | Named group of nested fields, stored as an object |
| `array` | Wraps any field type in an array |
| `blocks` | Ordered array of block instances (discriminated union) |
| `richtext` | Rich text document edited with Plate.js (`@vexcms/richtext-plate`) |

Non-persisted layout fields — `tabs`, `collapsible`, `row`, `ui` — organize the
edit form and are legal anywhere a `fields` record is (top-level, inside a
`group`, a `blocks()` block, or a group-shaped `array()` item); `getDataFields()`
flattens them away for every non-rendering consumer. Every field, data or
layout, takes `admin.condition({ data, siblingData }) => boolean` to show or
hide it, enforced on the client and the server alike.

There is no `imageUrl` field — use `upload` with the media library, or a `url`
field.

### Blocks System

Define reusable content blocks for flexible page building:

```typescript
import { defineBlock, text } from "@vexcms/core"

const heroBlock = defineBlock({
  slug: "hero",
  label: "Hero Section",
  fields: {
    heading: text({ label: "Heading", required: true }),
    body: text({ label: "Body" }),
  },
})
```

### Collections, Globals & Media

- **Collections** — Content types with typed fields, database indexes, search indexes, and admin UI configuration
- **Globals** — Singleton settings (site config, navigation, etc.) with the same field system
- **Media Collections** — File storage with auto-injected fields (storageId, filename, mimeType, size, url, alt, width, height)

### Schema & Type Generation

Generates Convex schema and TypeScript types from your config:

```typescript
import { generateVexSchema, generateVexTypes } from "@vexcms/core"

const schemaSource = generateVexSchema(config)  // → vex.schema.ts
const typesSource = generateVexTypes(config)     // → vex.types.ts
```

### Versioning & Drafts

`versions.drafts: true` on a collection or global turns on a draft/publish workflow: a
**published** row keeps its `_id` for the life of the document, and at most one **draft**
row (`vex_publishedId` pointing back at it) tracks unpublished edits. Publishing merges the
draft's fields into the published row and deletes the draft — the published row's `_id`
never changes, so relationships, permalinks, and the admin edit URL survive every publish.
Unpublishing flips the published row back to `draft` and is rejected while an outstanding
draft row exists. Every draft save and publish snapshots into `vex_versions`, an immutable,
unbounded history table read only when the version-history menu opens.

```typescript
import { defineCollection } from "@vexcms/core"
import { versionsApi } from "@vexcms/core/server"

export const posts = defineCollection({
  slug: "posts",
  fields: {/* ... */},
  versions: {
    drafts: true,
    autosave: { enabled: true }, // debounced saveDraft on settled form changes only
  },
})

// convex/vex/versions.ts — its own file, the same split convex/vex/globals.ts uses;
// that file placement is what makes `api.vex.versions.*` a distinct path.
export const {
  saveDraft,
  publish,
  unpublish,
  listVersions,
  getVersionSnapshot,
  deleteVersion,
} = versionsApi({ config, query, mutation, getAuth })
```

Each operation takes `{ collection, id }` for a collection document or `{ global }` for a
global. `saveDraft` validates leniently — a draft may be incomplete. `publish` re-validates
the full merged document with the same strength as `create` and rejects, naming the
missing field, before promoting; nothing is written on rejection. Five actions —
`readDrafts`, `saveDraft`, `publish`, `unpublish`, `deleteVersions` — join the usual CRUD set
on a versioned resource's permission matrix. Reads (`find`, `get`, `search`, `globals.get`)
exclude draft rows by default — even under `access.bypass`, since the status filter is data
integrity, not a permission rule — unless the caller passes `drafts: true` **and** holds
`readDrafts`.

**Migrating off a hand-rolled `status` field.** Turn on `versions.drafts`, run the one-shot
`backfillStatus` function (`@vexcms/core/server`, wrapped in your own `internalMutation`)
until it reports `isDone: true` to stamp `vex_status: "published"` on every row that
predates the toggle, then delete the old field and repoint whatever query filtered on it at
the built-in `drafts` argument instead.

See the [Versioning & Drafts guide](https://docs.vexcms.dev/guides/versioning-and-drafts/)
for the RBAC table, autosave, version history/restore, and the live-preview interaction.

### Access Control (RBAC)

Role-based permissions at the document and field level:

```typescript
import { defineAccess } from "@vexcms/core"

const access = defineAccess({
  roles: ["user", "admin"],
  resources: [posts, users, media],
  userCollectionSlug: "users",
  userRolesField: "roles",
  permissions: {
    admin: {
      "*": true,
    },
    user: {
      "*": false,
      posts: {
        create: true,
        read: true,
        update: ({ data, user }) => data.author === user._id,
        delete: false,
      },
      // Field-level permissions: a filter callback may return a map instead of a
      // boolean, restricting the check to specific fields. "*" sets the default
      // for every field not named explicitly — and is optional: a map with no
      // "*" is still valid, and any field it omits is denied.
      users: {
        "*": false,
        read: true,
        update: () => ({ name: true }),
      },
    },
  },
})
```

See the [Access Control guide](https://docs.vexcms.dev/guides/access-control/) for the full
permission check shapes, the field-map wildcard rule, and how `hasPermission` resolves a map
against a write, a read, or a quantified check.

### Convex Integration Utilities

Generic document CRUD operations (`create`, `find`, `get`, `remove`, `search`) —
framework-agnostic. `versionsApi` (see `### Versioning & Drafts` above) mirrors
`globalsApi`'s factory pattern, and registers nothing at all for a config with no
`versions.drafts` anywhere — a project that never opts in exposes no draft surface. Version
history has no automatic pruning: `deleteVersion` removes one row at a time, by design,
since these rows are read only when the history menu opens.

### Lifecycle Hooks & Validation

A field's `validate()` is fully typed from one type argument — the owning collection's
or global's slug, which is also the field factory's first type parameter:

```ts
import { text, VexError } from "@vexcms/core"

slug: text<typeof TABLE_SLUG_PAGES>({
  validate: async ({ value, doc, vex }) => {
    const existing = await vex.find({
      collection: "pages",
      withIndex: { name: "by_slug", range: (q) => q.eq("slug", value) },
      unique: true,
      access: { bypass: true },
    })
    if (existing && existing._id !== doc._id) {
      throw new VexError({ code: "SLUG_CONFLICT", message: "Slug already in use." })
    }
  },
})
```

`doc` narrows to that resource's generated document, `value` to the field's own type, and
`ctx` to the project's Convex context (`vex generate` emits the `DataModel` into the
`@vexcms/core` augmentation).

Alongside `ctx`, every callback receives **`vex`** — a read-only VexCMS API: `vex.find`,
`vex.get`, `vex.search`, `vex.globals.get`, `vex.globals.find`. Use `ctx.db` for a single
indexed probe; use `vex` when the document shape or the access rules matter, since it
returns flat globals and populated relationships and shares the real access resolver.
Reads only — a callback that writes is a design error, and `ctx` remains for anything
else. Access **bypasses by default** (a uniqueness check that skipped rows the editor
cannot read would let a duplicate through); pass `access` to opt into the rules. **Reject by throwing** — a plain `Error`, your own subclass,
or a `VexError` with structured data; `validateFields` attaches the field key and
re-throws it with that data intact. Returning normally accepts the value.

The `xValidator` helpers (`textValidator`, `numberValidator`, …) remain exported for
typing a validator declared away from its field, but no config needs them.

Collections run a shared write pipeline: `hasPermission` → `beforeChange` (may transform the
payload or reject the write by throwing) → the generated Zod schema → each field's own
`validate()` (async, server-only, receives `ctx` and `vex` — safe for a `vex.find`
uniqueness query because Convex mutations are transactional) → the write → `afterChange` /
`afterDelete`. `beforeDelete` runs the same way ahead of a hard delete.

```typescript
import { defineCollection, text, beforeChangeHook, textValidator, VexError } from "@vexcms/core"
import type { DataModel } from "../convex/_generated/dataModel"

const TABLE_SLUG_POSTS = "posts"

const posts = defineCollection({
  slug: TABLE_SLUG_POSTS,
  labels: { singular: "Post", plural: "Posts" },
  fields: {
    title: text({ label: "Title", required: true }),
    slug: text({
      label: "Slug",
      required: true,
      validate: textValidator<typeof TABLE_SLUG_POSTS, DataModel>(
        TABLE_SLUG_POSTS,
        async ({ value, doc, ctx, field }) => {
          const existing = await ctx.db
            .query("posts")
            .withIndex("by_slug", (q) => q.eq("slug", value))
            .first()
          if (existing && existing._id !== doc._id) {
            throw new VexError({ message: `${field.label} must be unique.` })
          }
        },
      ),
    }),
  },
  hooks: {
    beforeChange: beforeChangeHook<typeof TABLE_SLUG_POSTS, DataModel>(
      TABLE_SLUG_POSTS,
      ({ doc }) => ({ ...doc, slug: doc.slug || doc.title.toLowerCase().replace(/\s+/g, "-") }),
    ),
  },
})
```

`afterChange` / `afterDelete` are convex-helpers triggers, so they only fire for writes made
through Convex mutations built with `createVexMutations` — never for a Convex dashboard edit,
`npx convex import`, or a raw `_generated/server` mutation. Wrap your app's `mutation` /
`internalMutation` builders once:

```typescript
// convex/triggers.ts
import { createVexMutations } from "@vexcms/core/server"
import { mutation, internalMutation } from "./_generated/server"
import vexConfig from "../vex.config.server"

export const { mutation: wrappedMutation, internalMutation: wrappedInternalMutation } =
  createVexMutations({ config: vexConfig, mutation, internalMutation })
```

then import `mutation/internalMutation` from `./triggers` everywhere a generated
`collectionsApi`/`globalsApi`/`mediaApi` is built, instead of from `./_generated/server`.

`min`/`max` on `text`, `number`, `date`, `array`, `blocks`, `upload`, and `relationship` are
enforced here too — a write through the Local API that violates a declared constraint is
rejected, not just a form. The [Lifecycle Hooks guide](https://docs.vexcms.dev/guides/lifecycle-hooks/)
covers the hook-coverage caveats and the BFS trigger-recursion note.

### Live Preview

Ships a dual-transport (`postMessage` + `BroadcastChannel`) overlay: `admin.livePreview.url`
on a collection or global is the public URL its preview should render — a literal path
(`url: "/"`) when the document always previews in one place, or a resolver from the
document, typed to the exact generated document interface for that collection/global.
`admin.livePreview` also accepts `debounceMs`, `defaultOpen`, and `breakpoints` (overriding
the root `admin.livePreview.breakpoints` list). The admin panel's edit views render a resizable split
pane (full-screen on mobile) that iframes the resolved URL and streams the form's unsaved
values into it via `<LivePreviewProvider>` / `useLivePreview` / `useLivePreviewQuery` /
`useLivePreviewDocumentQuery`. `LivePreviewProvider` takes no props — it reads collections,
globals, and `allowedOrigins` from `VexConfigContext`, so mount `VexConfigProvider` once at
the app root and it serves the admin panel and the public site alike. Globals preview on the
same path as collections: their overlay is keyed by the global's slug, and the hooks accept a
global slug wherever they accept a collection one. The embedded panel's breakpoint toggle row scales the
iframe to a simulated device width without distorting it. The previewed page itself
renders no extra chrome — the admin panel frames the preview and owns its controls.

Preview settings may be declared per collection/global (`admin.livePreview`) or in one
root block (`admin.livePreview.collections` / `.globals`); the collection's own block
wins field by field. `url` accepts a literal path, a `(doc) => string` resolver, or a
server resolver (`{ server: ({ doc, ctx }) => … }`), which runs on Convex with a real
query context for URLs that need a database read. No generic and no wrapper: `vex generate`
emits the project's `DataModel` into the `@vexcms/core` augmentation, so `ctx` is typed
wherever the resolver is written, and `doc` comes from the map key or the sibling `slug`.

The panel appends `?vexLivePreview=1` to the resolved URL; the listener attaches only when the
project's own middleware has also verified an admin session and set the `vex-live-preview`
marker cookie (`LIVE_PREVIEW_COOKIE`). See the
[Live Preview guide](https://docs.vexcms.dev/guides/live-preview/) for the security
requirements any project embedding a preview surface must configure.

## Peer Dependencies

- `convex` — Convex backend
- `react` — React 18+
- `@tanstack/react-table` — Table utilities for admin column generation
