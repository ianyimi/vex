/**
 * Formats a policy's `lastUpdated` timestamp (Unix ms) as e.g. `"November 29, 2026"`.
 *
 * Fixed `"en-US"` locale and `timeZone: "UTC"` on purpose: `PolicyPage`
 * renders this on the server and `PolicyContent`/`PolicyModal` re-render it
 * on the client, and the two must produce byte-identical output regardless
 * of the visitor's locale or timezone, or React throws a hydration
 * mismatch.
 *
 * @param timestamp - The policy's `lastUpdated` field, in Unix milliseconds.
 * @returns A deterministic, human-readable date string.
 */
export function formatPolicyDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  }).format(timestamp)
}
