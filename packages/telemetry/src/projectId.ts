import { createHash } from "node:crypto";

/**
 * Derives the hashed `projectId` sent on every telemetry event from the
 * committed project secret.
 *
 * @param props.projectSecret - The secret from `package.json#vexcms.projectId`.
 * @returns The full 64-character lowercase hex sha256 digest of
 *   `"vexcms-project\0" + projectSecret`.
 */
export function createProjectId(props: { projectSecret: string }): string {
  return createHash("sha256").update(`vexcms-project\0${props.projectSecret}`).digest("hex");
}
