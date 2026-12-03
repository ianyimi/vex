import type { VexCallbackApi } from "../server";
import { beforeChangeHook, beforeDeleteHook, afterChangeHook, afterDeleteHook } from "./hooks";

/**
 * Compile-time pin: every collection lifecycle hook's props include `vex:
 * VexCallbackApi` — the same read-only API a field's `validate()` and a
 * live-preview resolver receive — so a hook can read another collection
 * without importing the app's bound `~/vexcms/api` (a circular import from
 * a collection file) or reaching into `ctx.db` directly (P-031).
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
void beforeChangeHook("posts", ({ vex, doc }) => {
  const vexPin: VexCallbackApi = vex;
  void vexPin;
  return doc;
});

void beforeDeleteHook("posts", ({ vex }) => {
  const vexPin: VexCallbackApi = vex;
  void vexPin;
});

void afterChangeHook("posts", ({ vex }) => {
  const vexPin: VexCallbackApi = vex;
  void vexPin;
});

void afterDeleteHook("posts", ({ vex }) => {
  const vexPin: VexCallbackApi = vex;
  void vexPin;
});
