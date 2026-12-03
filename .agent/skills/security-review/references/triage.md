# Triage: is the alert real for us, and what happens to it

Answer three questions per alert, each with evidence (command + output, or `path:line`).

## 1. Is the advisory real?

- Read it: `gh api /advisories/<GHSA>` (`description`, `vulnerabilities`, `references`,
  `cvss_severities`, `withdrawn_at`). A non-null `withdrawn_at` → verdict `dismiss`
  (`inaccurate`).
- GitHub-reviewed GHSAs with a patched version and a fix commit are real. What varies is
  whether they apply to us — questions 2 and 3.
- Note the **preconditions** the description states: a specific adapter, plugin, option,
  OS, or an attacker who controls an input (a pattern, a path, a URL). Those decide question 3.

## 2. Where does the package sit in our tree?

Dependabot's `relationship` and `scope` are unreliable for this pnpm workspace: it reports
catalog-pinned direct dev dependencies as `transitive` and everything as `runtime` (alert
#310, `astro`, a direct devDependency of `apps/docs`, came in as `transitive`/`runtime`).
Use the lockfile instead:

```bash
pnpm why -r <package>            # every version, and which workspace project pulls each in
grep -n '<package>' pnpm-workspace.yaml package.json   # catalog pin? override? patch?
```

Map the chain to the **highest** exposure class it reaches:

| Class | Means | Examples in this repo |
|---|---|---|
| **shipped** | Installed by every consumer of a published package or scaffold | `dependencies`/`peerDependencies` of `packages/*` (published `@vexcms/*`, `create-vexcms`); `packages/create-vexcms/templates/*/package.json` |
| **deployed** | Runs in our production apps on Vercel | `apps/www` and `apps/test` server/client runtime; `apps/docs` *build output* (static; no server adapter) |
| **build-time** | Runs during a build over our own trusted inputs | Astro/Starlight/TypeDoc building `apps/docs`; tsup; Next's compiler |
| **dev tooling** | Runs on a developer machine or CI only | eslint, vitest, playwright, `@lhci/cli`/lighthouse, changesets |
| **not installed** | Only in a stale manifest or an unused optional branch | an orphaned lockfile (the 155 alerts from `apps/test/pnpm-lock.yaml`, 2026-11-09) |

The 2026-11-09 triage (`.agent/docs/research/pre-launch-dependency-review.md` § Dependabot
triage) is the worked example of this table across 297 alerts.

## 3. Is the vulnerable path reachable?

Check the advisory's preconditions against our code and config, e.g.:
- needs a specific adapter/plugin → grep the app config (`astro.config.mjs`, `next.config.ts`,
  `vex.config*.ts`) and `pnpm why -r <adapter>`;
- needs attacker-controlled input → find who calls the function and with what (patterns written
  in our own source, CI config, or a user request?);
- needs an OS / filesystem property → where does it run (Vercel Linux, CI ubuntu, dev macOS)?

## Verdict

| Verdict | When | Plan of action |
|---|---|---|
| `fix` | A patched version exists and lands without a major bump of anything we depend on directly | Fix commit on `dev`, tested first (`fix-and-test.md`). **Default whenever the fix is in range or a patch/minor of a pin — even when exposure is nil.** A tested lockfile bump is cheaper than carrying and re-reviewing the alert. |
| `blocked` | The fix needs a major upgrade of a direct dependency, or the tested fix fails the gate | Name the blocker and the work it needs (a `dev-spec` for majors). If exposure is dev tooling / build-time, add a dismissal (`tolerable_risk`) so the count tracks real work. |
| `no-fix` | No patched version published | Exposure nil → dismissal (`tolerable_risk` or `not_used`). Exposure real → `needs-maintainer` with the mitigation options (override to a fork, drop the dependency, config workaround). |
| `dismiss` | Withdrawn, the vulnerable package isn't installed, or the alert is a false match | Dismissal command with reason `inaccurate` / `not_used`. |
| `needs-maintainer` | Exposure is **shipped** or **deployed** and reachable, or the fix changes a published package's dependency ranges | The decision and the options; still test the candidate fix. |

Dismissals are drafted, never run. Format (reasons: `fix_started`, `inaccurate`, `no_bandwidth`,
`not_used`, `tolerable_risk`):

```bash
gh api -X PATCH repos/<owner>/<repo>/dependabot/alerts/<n> -f state=dismissed \
  -f dismissed_reason=<reason> -f dismissed_comment="<one line: exposure class + why unreachable>"
```

Several alerts on one package (e.g. two `minimatch` advisories) share one fix: take the highest
`patched` among them.
