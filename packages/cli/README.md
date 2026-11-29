# @vexcms/cli

The CLI tool for [VEX CMS](https://github.com/ianyimi/vex) — handles schema generation, type generation, file watching, auto-migration, and Convex process management during development and deployment.

## Installation

<details open>
<summary>npm</summary>

```bash
npm install -D @vexcms/cli@alpha
```

</details>

<details>
<summary>pnpm</summary>

```bash
pnpm add -D @vexcms/cli@alpha
```

</details>

<details>
<summary>yarn</summary>

```bash
yarn add -D @vexcms/cli@alpha
```

</details>

<details>
<summary>bun</summary>

```bash
bun add -d @vexcms/cli@alpha
```

</details>

<details>
<summary>deno</summary>

```bash
deno add -D npm:@vexcms/cli@alpha
```

</details>

The CLI is exposed as the `vex` binary.

## Commands

### `vex dev`

Starts the development workflow:

```bash
vex dev [--once] [--cwd <dir>] [convex dev flags…]
```

1. Loads your `vex.config.ts`
2. Generates Convex schema (`vex.schema.ts`) and types (`vex.types.ts`)
3. Starts `convex dev` in the background
4. Watches for config changes and regenerates on save
5. Traces import dependencies to watch only relevant files

Use it instead of `convex dev`. Every flag vex doesn't own is forwarded to `convex dev`
unchanged: `--tail-logs`, `--run`, `--configure`, `--env-file`, `--typecheck`, and the rest.
`--start '<command>'` runs your app server alongside it, so one terminal is enough:

```bash
vex dev --start 'next dev'
```

**`--once`** — Generate schema, push to Convex, and exit (no long-running watch). The push is
`convex dev --once` with `--typecheck disable --codegen disable` unless you pass your own
`--typecheck` or `--codegen`, plus every forwarded flag. When auto-migration needs interim
pushes, they skip `--run`, `--run-component` and `--start`, which run once, on the final push.

**`--cwd <dir>`** — Run as if started from `<dir>`. vex consumes it; Convex never sees it.

### `vex deploy`

Handles production deployment:

```bash
vex deploy [--cwd <dir>] [convex deploy flags…]
```

1. Generates schema for production
2. Runs auto-migration if enabled (interim schema → mutations → final schema)
3. Executes `convex deploy`

Use this instead of `convex deploy` directly to ensure VEX schema is up to date. Every flag
vex doesn't own (`--cmd`, `--preview-create`, …) is forwarded to `convex deploy`; interim
migration pushes skip `--cmd` and `--cmd-url-env-var-name`, so your build runs once.

### `vex generate`

Regenerates `vex.types.ts` from the vex config. Schema emission and deploys stay with
`vex dev` / `vex deploy`; the runtime API needs no generated files — it is registered by the
factory functions (`collectionsApi`, the globals and media factories) in your `convex/`
directory. Auth collections are never generated — the client config builds them itself via its
auth package's client-safe builder (e.g. `betterAuthCollections()` from
`@vexcms/better-auth/client`); see the [Authentication guide](https://docs.vexcms.dev/guides/auth/).

```bash
vex generate
```

### `vex doctor`

Checks that a Next.js + Convex app has every piece VexCMS needs and prints what's missing, each
with a link to the matching step of the
[add-to-existing-app guide](https://docs.vexcms.dev/guides/add-to-existing-app/). It never
changes a file.

```bash
vex doctor [--cwd <dir>] [--json]
```

Exits 0 when every required step is in place (warnings allowed), 1 when one is missing, and 2
when it can't inspect the project. `--json` prints the full report for CI and agents. `vex dev`
runs the offline checks on start and prints one line when a required one fails.

### `vex telemetry`

Manages pseudonymous telemetry (stable random ids, never names, emails or IPs), on by default for both the CLI (`dev`, `deploy`, `create`) and
every deployed site's admin panel (`server-init`, `admin-init`). `vex dev` commits a random
project id to `package.json#vexcms.projectId` on first run (printed once) — commit it, it
ties your dev and production events to one project.

```bash
vex telemetry enable
vex telemetry disable
vex telemetry status [--json]
```

`status` shows whether telemetry is enabled, why, the settings file path, and your project's
`projectId`/`deploymentId`; `--json` prints the exact payload `vex dev` / `vex deploy` would
send for the current project, without sending it. `DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1`,
or `telemetry: false` in `defineServerConfig`'s `server` config also disable it (the config
flag also covers runtime events), and CLI events are always off in CI except `vex deploy`,
which sends from CI by design. A telemetry failure never fails a command. Every field sent is
listed in the [Telemetry guide](https://docs.vexcms.dev/guides/telemetry/).

## What It Generates

| Output | Path | Description |
|--------|------|-------------|
| VEX Schema | `convex/vex.schema.ts` | Convex `defineTable()` exports for all collections |
| VEX Types | `convex/vex.types.ts` | TypeScript types for all collections |
| Schema sync | `convex/schema.ts` | Auto-updated to import VEX tables |

## File Watching

- Uses **Chokidar** for file system monitoring with debouncing
- Traces imports from `vex.config.ts` to build a dependency tree
- Only watches files that your config actually imports
- Re-traces imports after each regeneration to pick up new dependencies

## Auto-Migration

When schema changes are detected during `vex dev` or `vex deploy`:

1. Diffs old vs new schema
2. Creates an interim schema (new required fields become optional, removed fields re-added as optional)
3. Deploys interim schema
4. Executes field removal and backfill mutations
5. Deploys final schema

## Config Resolution

`vex dev`, `vex generate`, and `vex deploy` all require a **server** config —
`vex.config.server.ts` / `.mts` / `.js` / `.mjs` — because they need server-only fields
(`auth`, `storage.adapters`). Each is searched for in the current directory, then `src/`,
before falling back to the client-only family (`vex.config.ts` / `.mts` / `.js` / `.mjs`,
searched the same way) — a client-only fallback still resolves for tooling that only needs
`VexClientConfig`, but the three commands above reject it with a clear error naming the
missing `vex.config.server.*` file. Neither family found anywhere throws, naming every path
tried. Uses **Jiti** for dynamic TypeScript loading with tsconfig path alias support.

## Peer Dependencies

- `@vexcms/core` — Core VEX CMS types and utilities
- `convex` — Convex backend (>=1.0.0)
