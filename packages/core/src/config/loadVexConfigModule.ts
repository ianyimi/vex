import { summarizeVexConfigError, type VexConfigErrorSummary } from "./summarizeVexConfigError";

/** Outcome of {@link loadVexConfigModule}. */
export type VexConfigModuleResult<TConfig> =
  | { status: "loaded"; config: TConfig }
  | { status: "invalid"; error: VexConfigErrorSummary };

/**
 * Loads a config module through a dynamic import and turns anything it throws while evaluating —
 * `defineConfig`, `defineServerConfig`, `defineCollection`, a field builder, or a plain runtime
 * error — into a result the caller can render instead of a crashed route.
 *
 * Config errors are thrown at module evaluation, so a static `import config from "~/vex.config"`
 * fails before any component renders and no error boundary can catch it. Call this from a server
 * component (root layout, admin page) with `() => import("~/vex.config")`. The full error is
 * logged with `console.error`; the returned summary carries the message only when `includeDetail`
 * is `true`.
 *
 * @param props.load - Imports the config module, e.g. `() => import("~/vex.config.server")`.
 * @param props.includeDetail - Include the error's name and message in the summary. Defaults to
 *   `process.env.NODE_ENV === "development"`.
 * @returns `{ status: "loaded", config }` with the module's default export, or
 *   `{ status: "invalid", error }`.
 */
export async function loadVexConfigModule<TConfig>(props: {
  load: () => Promise<{ default: TConfig }>;
  includeDetail?: boolean;
}): Promise<VexConfigModuleResult<TConfig>> {
  try {
    const configModule = await props.load();
    return { status: "loaded", config: configModule.default };
  } catch (error) {
    console.error("[vex] The VexCMS config failed to load:", error);
    return {
      status: "invalid",
      error: summarizeVexConfigError({
        error,
        includeDetail:
          props.includeDetail ??
          (typeof process !== "undefined" && process.env.NODE_ENV === "development"),
      }),
    };
  }
}
