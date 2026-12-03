---
name: security-review
description: Review new Dependabot security alerts and Dependabot pull requests on the GitHub
  repo, decide whether each one is real for this codebase, test the candidate fix on a throwaway
  worktree, and return a plan of action. Triggers on "/security-review", "review the security
  alerts", "new dependabot alerts", "are these security reports legit", "should I merge the
  dependabot PR". A ledger limits each run to alerts and pull requests not yet reviewed. Changes
  nothing on GitHub or on `dev`; the developer applies the plan.
harness_model_role: default
---

# Security Review

## Policy: fix on `dev`, not through Dependabot pull requests

- **Security fixes land as our own `fix(deps): …` commit on `dev`**, tested by the gate in
  `references/fix-and-test.md`, then ship through the normal `dev` → `master` release.
- **Why not Dependabot security update PRs:** they always target the default branch (`master`);
  `target-branch` in `dependabot.yml` applies to version updates only
  ([options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#target-branch-),
  confirmed in [github/docs#46515](https://github.com/github/docs/issues/46515)). Merging one
  bypasses `dev` and forces a `master` → `dev` back-merge. They also fail on this workspace's
  catalog + patches setup: 10 of the 11 npm security jobs on 2026-11-09 failed in
  `update_files`, `astro` among them (the one success, `zod`, became #78 and was closed). The
  repo's "Dependabot security updates" setting is off; alerts stay on and feed this skill.
- **Dependabot version-update PRs** (github-actions only; npm has
  `open-pull-requests-limit: 0`): review the diff, check the action's release notes for breaking
  inputs, verify the pinned SHA is the tag's commit
  (`gh api repos/<owner>/<action>/git/ref/tags/<tag> -q .object.sha`), and note which workflow
  runs the action — PR CI never exercises `release.yml`. Verdict `merge` (into `master`, then
  merge `master` back into `dev`) or `reland` on `dev`.
- **Not Dependabot:** `chore: version packages (alpha)` PRs by `app/vexcms-release` come from
  our own Release workflow (changesets). Out of scope here.

## Preflight
1. `.agent/manifest.json` missing → stop; tell the user to run `harness init`.
2. `gh auth status` succeeds; otherwise stop and ask the developer to log in.
3. Working directory is the `dev` worktree.

## Steps
1. **List the work.** `node .agent/skills/security-review/scripts/alerts.mjs pending` prints JSON:
   `securityUpdates` (repo setting), `alerts` (new, or advisory updated since its review),
   `overdue` (recorded `fix` > 7 days ago, alert still open), `pullRequests` (open Dependabot
   PRs, new or with new commits). All of `alerts`, `overdue`, `pullRequests` empty → report
   "nothing new" and stop. `securityUpdates: true` → flag it: it contradicts the policy above.
2. **Triage each alert** with `references/triage.md`: is the advisory real, which exposure class
   the package reaches, is the vulnerable path reachable, verdict. Group alerts that share a
   package; they share one fix.
3. **Build and test one candidate change for all `fix` alerts together** with
   `references/fix-and-test.md`: one throwaway worktree of `dev`, minimal lockfile diff, full
   gate, smoke check, failures rerun on clean `dev`. A failing fix becomes `blocked` with the
   failing step and log excerpt. Test the candidate even for `needs-maintainer` alerts, so the
   decision comes with evidence.
4. **Review each Dependabot PR**: base branch, diff (`gh pr diff <n>`), CI state
   (`gh pr checks <n>`), the policy above.
5. **Write the report** `.agent/docs/security/reviews/<YYYY-MM-DD>.md` (format below), and the
   tested patch next to it as `<YYYY-MM-DD>.patch` when there is one. A second run the same day
   appends `-2`. Both are untracked until committed — tell the developer to commit them with
   the fix, or they are lost to a `git clean`.
6. **Record every item**, after the report exists:
   `node .agent/skills/security-review/scripts/alerts.mjs record --alert <n> --verdict <v> --report <path>`
   (`--pr <n>` for pull requests).
7. **Report** to the developer: the summary table, the plan of action in order, the gate table,
   and every command they need (apply, commit message, dismissals, PR actions). The developer
   applies the patch, commits, dismisses, merges and closes; this skill does none of it.

## Report format

```markdown
# Security review — <YYYY-MM-DD>

Alerts: <n open> · reviewed this run: <list> · Dependabot security updates: <on|off>

## Summary
| Alert | Package | Severity | Exposure | Reachable | Verdict | Fix |
|---|---|---|---|---|---|---|

## Findings
### #<n> <package> — <GHSA> — <verdict>
- Advisory: <what is vulnerable, preconditions> — <link>
- In our tree: <chain from `pnpm why -r`> — exposure class
- Reachable: <yes/no> — evidence: <command + output, or path:line>
- Fix: <version, recipe>

## Candidate fix
- Diff: <files, package version changes from the key diff>
- Patch: `.agent/docs/security/reviews/<date>.patch`

| Gate step | Result | Time |
|---|---|---|

## Dependabot pull requests
- #<n> <title> — <verdict>: <reason>

## Plan of action
1. <ordered, concrete; commands in fenced blocks>
```

## Verdicts
| Kind | Verdicts |
|---|---|
| alert | `fix`, `dismiss`, `no-fix`, `blocked`, `needs-maintainer` |
| pr | `merge`, `reland`, `close`, `needs-maintainer` |

Definitions and when each applies: `references/triage.md` § Verdict.
