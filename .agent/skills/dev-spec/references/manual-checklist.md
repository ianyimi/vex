# Manual Checklist — the developer's acceptance pass

Every spec ends with `manual-checklist.md` in its spec directory: the steps the developer follows,
by hand, to confirm the implementation does what they expect. Tests prove the code; this proves
the product. It is an addition, never a substitute: every other step still runs first, including
the agent's own live in-browser verification of every change. The spec plans the checklist as its
last task group; implementation writes it from what actually shipped and hands it over.

## When it is written

- **dev-spec**: the final task group of every spec is `Manual checklist [agent]`. spec-tasks.md
  lists the behaviours it will cover (one line each, from the Design Decisions and every group's
  `Verify:`). No rows are written yet: the implementation can still change.
- **Implementation** (the implement skill, or any "then implement" run): only after every other
  group is done, including the live in-browser verification group, where the agent exercises
  every change itself and fixes what fails. Then write the file from the code as built, never from
  the spec's plan. A row's ✅ comes from that verification or a re-run of it (browser tool against
  the developer's running app, CLI, `convex data`). Present the path and the ☐/❌ rows to the
  developer before the commit handoff.
- A spec changed after the checklist exists (developer correction, follow-up fix): add or edit
  the rows for what changed in the same turn.

## File layout

```markdown
# <Feature> — manual checklist

<One paragraph: what this verifies, which app and port, which deployment.>

## Setup
- Exact commands and state needed first: servers to have running (never "start" them for the
  developer; say which), seed/reinit commands, builds, sign-in account, env vars, URLs.
- Anything that must be reset afterwards.

## Checks

| #  | Area | Steps | Expected | Agent |
| -- | ---- | ----- | -------- | ----- |
| 1  | …    | …     | …        | ✅ / ☐ / ❌ |

## Not covered
- What this checklist deliberately leaves out, and where it is covered instead (a later spec,
  production-only, an external account).

## Results
- Date, who ran it, ❌ rows with what happened. The developer fills this in.
```

## Writing rows

- **One observable outcome per row.** Steps are exact: the URL, the click target by its visible
  label, the keys, the command. Expected is what the developer sees: text, URL, HTTP status, a
  value in `convex data`, an element gone or present. Never "works correctly".
- **Cover, in this order:**
  1. every user-visible behaviour the spec adds or changes, its happy path first;
  2. each Design Decision that has a visible effect (one row per decision at least);
  3. edge cases the spec names: empty, missing, invalid, unauthorised, a reload or a direct URL
     load, a narrow viewport where layout matters;
  4. data: what is stored, read back with `convex data <table>` or the admin panel;
  5. regressions: the nearest existing features the change touched (shared components, shared
     seed, schema migrations) still behave;
  6. content the developer must approve (copy, legal wording, prices): one row per page that
     says "read it", with what to look for.
- **Agent column**: ✅ the agent ran it and it passed; ❌ the agent ran it and it failed (say what
  happened in Results); ☐ not run by the agent, with the reason in a parenthesis when it is not
  obvious ("needs a real email inbox", "production only"). Every ✅ is a row the agent actually
  executed this session; never inferred from a test.
- **Scope**: the checklist is about the developer's expectations, not test coverage. Don't
  repeat a unit test as a row unless the behaviour is user-visible.
- **Wording**: plain, imperative, no planning labels (decision numbers, step ids) in a row's
  steps or expected text (AP-024); file paths and commands in backticks.
- **Private content**: rows name a page and what to check, never quote prices or terms that
  live only in git-ignored files.
