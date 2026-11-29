import { createHash } from "node:crypto";

const CONVEX_HOST_SUFFIXES = [".convex.cloud", ".convex.site"] as const;
const DEPLOY_KEY_PATTERN = /^(?:prod|dev):([^|]+)\|/;
const PROD_DEPLOYMENT_PATTERN = /^prod:([^\s|#]+)/;

/**
 * Extracts the Convex deployment name from a Convex client URL.
 *
 * @param props.convexUrl - A Convex client URL, e.g.
 *   `https://happy-animal-123.convex.cloud`.
 * @returns The first host label for a `*.convex.cloud`/`*.convex.site`
 *   origin (regional hosts like `name.eu-west-1.convex.cloud` included, so
 *   the name matches the one in a deploy key), the whole hostname for any
 *   other origin, or `undefined` when `convexUrl` does not parse as a URL.
 */
export function resolveConvexDeploymentName(props: { convexUrl: string }): string | undefined {
  let host: string;
  try {
    host = new URL(props.convexUrl).hostname;
  } catch {
    return undefined;
  }
  if (CONVEX_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return host.split(".")[0];
  }
  return host;
}

/**
 * Extracts the Convex deployment name from a `CONVEX_DEPLOY_KEY`.
 *
 * @param props.deployKey - A deploy key of the form `prod:<name>|…` or
 *   `dev:<name>|…`. Preview deploy keys carry no deployment name.
 * @returns The deployment name, or `undefined` when the key has no
 *   `prod:`/`dev:` prefix.
 */
export function parseDeployKeyDeploymentName(props: { deployKey: string }): string | undefined {
  const match = DEPLOY_KEY_PATTERN.exec(props.deployKey);
  return match ? match[1] : undefined;
}

/**
 * Extracts the production deployment name from `CONVEX_DEPLOYMENT`, which a
 * local `convex deploy` after `convex login` uses instead of a deploy key.
 *
 * @param props.convexDeployment - The variable's value, e.g.
 *   `prod:happy-animal-123 # team: …`.
 * @returns The name for a `prod:` value; `undefined` otherwise (a `dev:`
 *   value names the dev deployment, not the one `convex deploy` targets).
 */
export function parseConvexDeploymentProdName(props: { convexDeployment: string }): string | undefined {
  const match = PROD_DEPLOYMENT_PATTERN.exec(props.convexDeployment.trim());
  return match ? match[1] : undefined;
}

/**
 * Derives the hashed `deploymentId` sent on every runtime and CLI telemetry
 * event.
 *
 * @param props.deploymentName - A Convex deployment name, resolved via
 *   {@link resolveConvexDeploymentName} or {@link parseDeployKeyDeploymentName}.
 * @returns The full 64-character lowercase hex sha256 digest of
 *   `"vexcms-deployment\0" + deploymentName`.
 */
export function createDeploymentId(props: { deploymentName: string }): string {
  return createHash("sha256").update(`vexcms-deployment\0${props.deploymentName}`).digest("hex");
}
