---
name: polish
description: Deep code review for high-importance projects after spec implementation.
  Triggers on "run polish", "polish the code", "/polish", or after harness implement completes
  on high-importance projects. Only runs when manifest.json#workflow.importance is "high".
  Checks error handling, codepath coverage, and spec edge cases. May suggest small UX
  improvements but never applies them without approval.
harness_model_role: slow
---

# Polish

## Preflight
1. If `.agent/manifest.json` is missing → stop; tell the user to run `harness init`.
2. Run `harness doctor`. Fix 🔴 errors before proceeding.
3. Run `harness state` and read the output.

## Steps
1. Run `harness polish <slug>`. If it exits with `polish-disabled`, relay its message and stop.
   Its stdout is your working packet: spec edge cases, `touches[]` globs, checklist path.
2. Load `references/polish-checklist.md`.
3. Read the completed spec (spec.md + spec-tasks.md) — note every listed edge case.
4. Read all files matching the packet's `touches[]` globs.
5. Run the error-handling check against the checklist.
6. Run the codepath-coverage check.
7. Check every spec edge case is implemented; search the touched files for remaining
   `throw new Error("Not implemented")` stubs.
7a. Run `pnpm check:vercel` — the pristine-clone build CI and Vercel run. A local
   `pnpm build` passes on faults a fresh Linux checkout hits (unbuilt package `dist/`,
   missing hoisted deps, case-only renames git never recorded on macOS), so this is the
   only local evidence the tree builds in CI. Every failure is **BLOCKING** in the
   report unless it matches an open `tasks.md` inbox item — then report it as a WARN
   citing that item. Reviews only: never fix here, list the failing step and error.
8. Generate lightweight suggestions only (small, low-risk, no new spec required). This is a
   review: never apply changes. Nothing is edited until the developer replies to the plan.
9. Present findings in the exact output format at the end of the checklist, ending with the
   **Plan of action**: one numbered item for EVERY finding (each BLOCKING, each WARN, each
   suggestion), giving the ideal fix (the real resolution, not a waiver or a TODO), the files it
   touches, and how it will be verified. The developer usually replies "fix all". An item that
   can't be fixed without a new spec or a developer decision says so, with the options.
10. On the reply, fix the chosen items, run each item's verification (including live
   in-browser checks for UI changes), and update the spec's `manual-checklist.md` rows for what
   changed. Only items the developer explicitly defers go to the `tasks.md` inbox.
