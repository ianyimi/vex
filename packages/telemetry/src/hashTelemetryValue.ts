import { createHash } from "node:crypto";

import { TELEMETRY_HASH_LENGTH } from "./constants";

/**
 * Derives a non-reversible, stable identifier from a salted value — the
 * shared primitive behind every hashed telemetry id (project, deployment,
 * resource, editor).
 *
 * @param props.salt - Value namespacing the hash so the same `value` under
 *   a different salt never collides.
 * @param props.value - The value being hashed.
 * @returns The first {@link TELEMETRY_HASH_LENGTH} hex characters of the
 *   sha256 digest of `salt + "\0" + value`.
 */
export function hashTelemetryValue(props: { salt: string; value: string }): string {
  return createHash("sha256")
    .update(`${props.salt}\0${props.value}`)
    .digest("hex")
    .slice(0, TELEMETRY_HASH_LENGTH);
}
