---
"@vexcms/cli": patch
---

New `vex doctor` command. It checks that a Next.js + Convex app has every piece VexCMS needs
and prints what's missing, with a link to the matching step of the
[add-to-existing-app guide](https://docs.vexcms.dev/guides/add-to-existing-app/). It never
changes a file. It exits 0 when every required step is in place, 1 when one is missing, and 2
when it can't inspect the project. `--json` prints the full report for CI and agents. `vex dev`
runs the offline checks on start and prints one line when a required one fails.
