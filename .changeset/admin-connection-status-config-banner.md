---
"@vexcms/core": patch
"@vexcms/react": patch
"create-vexcms": patch
---

**Connection status in the admin top bar.** A pill beside the signed-in user shows the Convex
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
