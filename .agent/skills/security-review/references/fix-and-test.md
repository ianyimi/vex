# Fix and test: build the candidate change, prove it breaks nothing

Every `fix` (and every `blocked` that claims "the gate fails") is backed by a gate run on a
throwaway worktree. Nothing touches the developer's working tree, `dev`, or GitHub.

## 1. Worktree

```bash
W=/tmp/vex-sec-$(date +%F)
git worktree add --detach "$W" dev
# next build reads these; they are gitignored, so the worktree has none
for f in .env.local apps/test/.env.local apps/www/.env.local; do [ -f "$f" ] && cp "$f" "$W/$f"; done
```

Agent shells here export `CI=true`, which makes a bare `pnpm install` frozen. Every resolving
install below passes `--no-frozen-lockfile` explicitly.

## 2. Pick the version

- Newest release on the patched line that is **older than `minimumReleaseAge`**
  (`pnpm-workspace.yaml`, 4320 min = 72 h): `npm view <pkg> time --json`. pnpm refuses younger
  ones anyway.
- Same major as today. A fix that needs a new major is `blocked`, not this skill's change.

## 3. Apply — pick the recipe by where the version comes from

| Source of the version | Recipe | Diff |
|---|---|---|
| Catalog pin (`catalog:` in `pnpm-workspace.yaml`) | Edit the pin, then `pnpm install --no-frozen-lockfile` | `pnpm-workspace.yaml` + lockfile |
| Exact pin in a `package.json` | Edit it, then `pnpm install --no-frozen-lockfile`. Published package or template manifest → `needs-maintainer` + changeset | that manifest + lockfile |
| Transitive, patched version **inside** the parent's semver range | Temporary-override refresh (below) | lockfile only |
| Transitive, patched version **outside** the parent's range | Bump the parent if a patch/minor of it widens the range; otherwise a permanent `pnpm.overrides` entry scoped with `parent>child` (like the existing `get-uri>basic-ftp`) and a comment saying why and when to drop it | `package.json` + lockfile |

**Temporary-override refresh.** Do NOT use `pnpm update -r --depth Infinity <pkg>`: it re-resolves
unrelated packages too (2026-12-02: asked for `glob minimatch`, it also moved `@inquirer/*`,
`tldts`, `superjson`, `@types/node`, … — 15 extra packages). Instead pin only the vulnerable range
for one install, then remove the pin; the lockfile keeps the new resolution because it satisfies
the parent's range:

```bash
cp package.json /tmp/pkg.json
node -e 'const fs=require("fs"),p=JSON.parse(fs.readFileSync("package.json"));p.pnpm.overrides={...p.pnpm.overrides,"<pkg>@<vulnerable range>":"<fixed>"};fs.writeFileSync("package.json",JSON.stringify(p,null,2)+"\n")'
pnpm install --no-frozen-lockfile
cp /tmp/pkg.json package.json
pnpm install --no-frozen-lockfile
git diff --stat   # package.json must be unchanged; lockfile only
```

## 4. Prove the diff is only what you meant

```bash
keys(){ grep -E "^  '?[@a-z0-9./-]+@[0-9][^(:]*'?:$" "$1" | sed -E "s/^  '?([^']+)'?:$/\1/" | sort -u; }
git show HEAD:pnpm-lock.yaml > /tmp/base-lock.yaml
diff <(keys /tmp/base-lock.yaml) <(keys pnpm-lock.yaml)
for p in <pkg>...; do pnpm why -r "$p" | grep -E "^$p@"; done   # no version left in the vulnerable range
```

Every added/removed package must be the target or a dependency of the target's new version.
Anything else → find which step pulled it in and redo that step.

## 5. Gate

Run, in the worktree, **every `run:` step of `.github/workflows/ci.yml` in file order** (read the
file each time; it changes), with the non-fork branch of any `if: env.FORK_PR` pair. Then the
commit checklist's dependency-relevant items
(`.agent/skills/commit/references/commit-checklist.md`):

- `pnpm install --frozen-lockfile` — always, first.
- `pnpm check:vercel` — when the lockfile change reaches `apps/www` (`pnpm why -r` shows `www`).
- `node scripts/verify-scaffold.mjs` (after building the publishable packages) — when a
  published package's `package.json` or a template manifest changed.

Log each step to its own file and print one line per step:

```bash
run(){ n="$1"; shift; t=$SECONDS; if "$@" >"/tmp/vex-sec-gate-$n.log" 2>&1; then echo "PASS $n ($((SECONDS-t))s)"; else echo "FAIL $n → /tmp/vex-sec-gate-$n.log"; fi; }
```

Add a smoke check for the surface the package touches, e.g. the docs page count after
`pnpm --filter docs build` against the main tree's `apps/docs/dist`, or importing the bumped
package from its parent's directory and calling the patched function.

**A failure is not automatically the fix's fault.** Rerun the failing step in a clean worktree
of `dev` (no change applied). Fails there too → pre-existing; report it separately and judge the
fix on the other steps.

## 6. Hand off and clean up

```bash
git -C "$W" diff > .agent/docs/security/reviews/<date>.patch
git worktree remove --force "$W"
```

The report gives the developer: `git apply .agent/docs/security/reviews/<date>.patch` on `dev`,
`pnpm install --frozen-lockfile`, and the commit message. If `dev` moved and the lockfile hunk
no longer applies, re-run the recipe instead of hand-merging the lockfile.

Changeset: when the change reaches a published package's manifest — a `packages/*/package.json`
edit, or a catalog pin that a `packages/*` `dependencies`/`peerDependencies` entry references
(`catalog:` is rewritten to the pinned version at publish). A lockfile-only change, or a catalog
pin used only by private apps (`apps/*`) and devDependencies, ships nothing to npm.
