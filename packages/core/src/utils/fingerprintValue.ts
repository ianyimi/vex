/**
 * A short, deterministic fingerprint of a Convex value: equal for structurally equal values
 * (object key order and `undefined` object entries are ignored, as Convex stores neither), and
 * different for different values with overwhelming probability (53-bit cyrb53).
 *
 * The client and the server compute it identically, so a writer can name the value its edit
 * started from in about 11 characters instead of re-sending the value — the stale-write guard's
 * `base` (see `assertFreshBase`).
 *
 * @param value - Any Convex value, or `undefined` for a missing field.
 * @returns A base-36 fingerprint.
 * @example
 * ```ts
 * fingerprintValue({ b: 1, a: [true] }) === fingerprintValue({ a: [true], b: 1 }); // true
 * fingerprintValue({ a: undefined }) === fingerprintValue({}); // true
 * fingerprintValue(1) === fingerprintValue("1"); // false
 * ```
 */
export function fingerprintValue(value: unknown): string {
  return cyrb53(canonicalConvexValue(value)).toString(36);
}

function canonicalConvexValue(value: unknown): string {
  if (value === undefined) return "u";
  if (value === null) return "z";
  if (typeof value === "boolean") return value ? "t" : "f";
  if (typeof value === "number") return `n${Object.is(value, -0) ? "-0" : String(value)}`;
  if (typeof value === "bigint") return `i${value.toString()}`;
  if (typeof value === "string") return `s${JSON.stringify(value)}`;
  if (value instanceof ArrayBuffer) {
    return `b${Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  }
  if (Array.isArray(value)) return `[${value.map(canonicalConvexValue).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalConvexValue(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return `x${String(value)}`;
}

function cyrb53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
