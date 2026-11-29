# Existing app — add VexCMS to a Next.js + Convex project

Goal: the app's own pages keep working, `vex doctor` reports every required step in place, and the
user is signed in as admin at `/admin`. Never change an existing Convex table or schema entry,
and never delete or overwrite a file the app already has. Merge into it instead.

The guide is https://docs.vexcms.dev/guides/add-to-existing-app/. Every file it shows is what
`create-vexcms` writes for the published version. Read it from
https://docs.vexcms.dev/llms-full.txt (search for `# Add VexCMS to an existing Next.js app`), which
holds the same file contents as plain text.

## 1. Check what the app has

Run, from the folder that holds the app's `package.json`:

```bash
npx vex doctor --json        # before the CLI is installed: npx @vexcms/cli@alpha doctor --json
```

It changes nothing. Read the JSON: `ok`, then each entry of `checks` (`id`, `status`, `detail`,
`fix`, `docsUrl`). Exit code `1` means a required step is missing; `2` means it couldn't read the
folder. In that case, check the path.

Stop and tell the user, without changing anything, when any of these fail:

- `existing-auth`: the app uses Clerk, Convex Auth, or Better Auth through the
  `@convex-dev/better-auth` component. Give them the link from `fix`. The component case has a
  migration guide; the others need a custom auth adapter, which this skill doesn't write.
- `convex-folder`: Convex lives in another workspace package. Not supported yet.
- `app-router`: no `app/` folder. Ask before adding one beside `pages/`.
- `next-version`, `convex-version` or `node-version` with status `fail`: the user has to decide
  whether to upgrade. Ask first.

## 2. Follow the guide, one step at a time

Work through the guide's sections in order: install dependencies, path aliases, shared modules,
Convex auth, Convex schema, VexCMS config, Convex functions, Next.js auth, admin route, providers
and styles, environment variables. After each section, run `npx vex doctor --json` again and
check that the matching check ids now pass before moving on.

- New files: write them exactly as the guide shows. Without a `src/` folder, drop the `src/`
  prefix (the `path-aliases` check's `detail` shows where `~/*` points).
- Files the app already has (`tsconfig.json`, `package.json`, the root layout, the global CSS file,
  `convex/schema.ts`, `convex/http.ts`): add only what the guide says to add.
- `convex/schema.ts`: add only the tables the guide lists. `vex dev` adds the generated ones.
- Optional pieces (`status: "skip"` with `tier: "optional"`): skip them unless the user asks.
- A check with `status: "warn"` means doctor couldn't confirm it. Read `detail`; if the step is
  done in a way doctor doesn't recognize, leave it.
- Secrets: generate `BETTER_AUTH_SECRET` with `openssl rand -base64 32`, put it in `.env.local`,
  and pass it to `convex env set` without echoing it into the chat.

## 3. Run it and create the admin

Start `vex dev` (the `vex:dev` script) and the app's own dev server, each in the background.
Then:

- **User**: ask them to open `<site URL>/auth/sign-up` and create their account, and to tell you
  the email they used.
- Promote it: `npx convex run vex/firstUser:promoteFirstAdmin --identity '{"email":"<email>"}'`.
- `npx vex doctor --json` prints `"ok": true` (`convex-env` included, now that
  `CONVEX_DEPLOYMENT` is set).
- **User**: ask them to open `<site URL>/admin`.

Then return to step 9 of `SKILL.md` (report, then checkpoint).
