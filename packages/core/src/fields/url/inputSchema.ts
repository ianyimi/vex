import * as z from "zod";
import type { ZodType } from "zod";
import { UrlField } from "./types";
import { applyBaseInputSchemaMeta } from "../inputSchemas/utils";

/**
 * Matches a site-relative path: a string starting with exactly one `/`
 * (`/brand/logo.svg`). Rejects protocol-relative paths (`//host/...`) and
 * backslash-led paths (`/\evil.com`, `/\/evil.com`), both of which browsers
 * resolve against the current scheme/host and therefore behave like an
 * absolute URL to an arbitrary host.
 */
export const SITE_RELATIVE_PATH_PATTERN = /^\/(?![/\\])/;

/**
 * Checks whether a URL field value is acceptable: either a site-relative
 * path ({@link SITE_RELATIVE_PATH_PATTERN}) or an absolute URL accepted by
 * `z.url()`.
 *
 * @param value - The candidate value.
 * @returns `true` when `value` is a site-relative path or a valid absolute URL.
 */
export function isValidUrlFieldValue(value: string): boolean {
  return SITE_RELATIVE_PATH_PATTERN.test(value) || z.url().safeParse(value).success;
}

/**
 * Format schema piped after the length/required stages: accepts a
 * site-relative path or an absolute URL, reporting "Invalid URL" otherwise.
 * @see {@link isValidUrlFieldValue}
 */
const urlFormatSchema = z.string().refine(isValidUrlFieldValue, { error: "Invalid URL" });

/**
 * Builds a Zod schema for validating a URL field value in the admin form.
 *
 * Required fields check emptiness *before* URL format:
 * `z.string({ error: "This field is required." }).min(1, "This field is
 * required.").pipe(urlFormatSchema)` — the `.min(1)` stage runs on the plain
 * string and short-circuits the pipe, so an empty required field reports
 * "This field is required." instead of "Invalid URL" (CORE-2; previously
 * `z.url().min(1, ...)` ran the format check first, and `new URL("")`
 * always threw before `.min()` ever ran). Required fields never receive
 * `.default()` — unlike `text()`, the url field has no implicit
 * empty-string default even when non-required. `.default(field.defaultValue)`
 * is applied only for non-required fields with an explicit `defaultValue`.
 * Wraps in `.optional()` for non-required fields via
 * `applyBaseInputSchemaMeta`.
 *
 * `field.min`/`field.max` (character-length constraints) are composed onto
 * the same `z.string()` chain, before `.pipe(urlFormatSchema)`, so a
 * too-short or too-long value reports the length message rather than
 * "Invalid URL".
 *
 * Accepts either an absolute URL (`z.url()` — trims whitespace, imposes no
 * protocol restriction, `mailto:`/`ftp://` pass) or a site-relative path
 * starting with a single `/` ({@link SITE_RELATIVE_PATH_PATTERN}).
 * Protocol-relative paths (`//host/...`) are rejected.
 *
 * @param props - Input props.
 * @param props.field - The resolved URL field definition.
 * @returns A Zod URL schema. Optional fields are wrapped in `.optional()`. A
 * `.default()` is only added when `field.defaultValue` is not `undefined`.
 *
 * @example
 * ```ts
 * // Required — rejects a missing/empty value with "This field is required.", not "Invalid URL"
 * urlFieldToInputSchema({ field: url({ required: true }) })
 *
 * // Site-relative path — accepted alongside absolute URLs
 * urlFieldToInputSchema({ field: url() }).safeParse("/brand/logo.svg").success // → true
 *
 * // Optional with explicit default
 * urlFieldToInputSchema({ field: url({ required: false, defaultValue: "https://example.com" }) })
 * // → z.union([urlFormatSchema, z.literal("")]).default("https://example.com")
 * ```
 */
export function urlFieldToInputSchema(props: { field: UrlField }): ZodType {
  const { field } = props;
  const requiredError = "This field is required.";

  let stringSchema = field.required
    ? z.string({ error: requiredError }).min(1, requiredError)
    : z.string();

  if (field.min) {
    stringSchema = stringSchema.min(field.min[0], field.min[1]);
  }
  if (field.max) {
    stringSchema = stringSchema.max(field.max[0], field.max[1]);
  }

  if (field.required) {
    return applyBaseInputSchemaMeta({
      field,
      inputSchema: stringSchema.pipe(urlFormatSchema),
    });
  }

  const inputSchema =
    field.defaultValue !== undefined
      ? z.union([stringSchema.pipe(urlFormatSchema), z.literal("")]).default(field.defaultValue)
      : stringSchema.pipe(urlFormatSchema);

  return applyBaseInputSchemaMeta({ field, inputSchema });
}
