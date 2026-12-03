/**
 * Every config-time error class Vex throws, keyed by its `name`, mapped to the category the admin's
 * config-error banner shows. Matched by `name` rather than `instanceof` so a duplicated bundle copy
 * of `@vexcms/core` still classifies its own errors.
 */
export const VEX_CONFIG_ERROR_CATEGORIES = {
  VexConfigError: "config",
  VexAccessConfigError: "access",
  VexAuthConfigError: "auth",
  VexComponentConfigError: "components",
  VexStorageConfigError: "storage",
} as const;

/** Category for anything thrown while a config module loads that is not a Vex config error. */
export const VEX_CONFIG_ERROR_UNEXPECTED = "unexpected";

/** The banner category of a config load failure. */
export type VexConfigErrorCategory =
  | (typeof VEX_CONFIG_ERROR_CATEGORIES)[keyof typeof VEX_CONFIG_ERROR_CATEGORIES]
  | typeof VEX_CONFIG_ERROR_UNEXPECTED;

/** Guide the banner links to; each category is an anchor on the page. */
export const VEX_CONFIG_ERRORS_GUIDE_URL = "https://docs.vexcms.dev/guides/config-errors/";

/**
 * Serializable description of a config load failure — safe to pass from a server component to a
 * client one. `detail` is present only when the caller opted in (development); production
 * summaries carry the category, the docs link and the framework digest, never the message, which
 * can echo slugs and config values.
 */
export interface VexConfigErrorSummary {
  /** Which part of the config failed. */
  category: VexConfigErrorCategory;
  /** Docs anchor for this category. */
  docsUrl: string;
  /** The error's own name and message. Development only. */
  detail?: { name: string; message: string };
  /** The framework's opaque error digest (Next.js), when the error carries one. */
  digest?: string;
}

/**
 * Whether `error` is one of the config-time errors Vex throws.
 *
 * Returns a plain boolean rather than a type predicate: narrowing to `Error` would turn the
 * `false` branch of an `Error`-typed value (a framework error file's `error` prop) into `never`.
 *
 * @param error - Any caught value.
 * @returns `true` for an `Error` whose `name` is a key of {@link VEX_CONFIG_ERROR_CATEGORIES}.
 */
export function isVexConfigError(error: unknown): boolean {
  return error instanceof Error && Object.hasOwn(VEX_CONFIG_ERROR_CATEGORIES, error.name);
}

/**
 * Reduces a config load failure to a {@link VexConfigErrorSummary}.
 *
 * @param props.error - The caught value.
 * @param props.includeDetail - Include the error's name and message. Pass `true` only in
 *   development: messages can contain config values.
 * @returns The summary; a non-Vex error is categorized `"unexpected"`.
 */
export function summarizeVexConfigError(props: {
  error: unknown;
  includeDetail: boolean;
}): VexConfigErrorSummary {
  const vexName =
    props.error instanceof Error && Object.hasOwn(VEX_CONFIG_ERROR_CATEGORIES, props.error.name)
      ? (props.error.name as keyof typeof VEX_CONFIG_ERROR_CATEGORIES)
      : undefined;
  const category: VexConfigErrorCategory = vexName ? VEX_CONFIG_ERROR_CATEGORIES[vexName] : VEX_CONFIG_ERROR_UNEXPECTED;
  const summary: VexConfigErrorSummary = {
    category,
    docsUrl: `${VEX_CONFIG_ERRORS_GUIDE_URL}#${category}`,
  };
  if (props.includeDetail) {
    summary.detail =
      props.error instanceof Error
        ? { name: props.error.name, message: props.error.message }
        : { name: typeof props.error, message: String(props.error) };
  }
  const digest =
    typeof props.error === "object" && props.error !== null && "digest" in props.error
      ? props.error.digest
      : undefined;
  if (typeof digest === "string") summary.digest = digest;
  return summary;
}
