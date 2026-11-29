import { CRUD_ACTIONS, DRAFT_ACTIONS, PERMISSION_SCOPES } from "../access/constants";
import { hasPermission } from "../access/hasPermission";
import type { VexClientConfig } from "../config/types";
import { resolveLivePreviewSettings } from "./resolveSettings";

/**
 * Answers whether a caller may enter preview mode on the public site at all: the coarse gate the
 * Draft Mode hand-off route applies before enabling Draft Mode.
 *
 * `true` when the caller could preview at least one collection or global that has live preview
 * configured: `readDrafts` on a resource with drafts, `read` on one without. Evaluated with
 * `scope: "any"`, since no single document is in play. A preview URL does not reliably name the
 * resource it shows (a page can render several), so this is deliberately not per-resource; the
 * draft content itself stays behind each query's own permission check.
 *
 * @param props.config - The resolved config (client or server); only `access`, `collections`,
 *   `globals` and `admin.livePreview` are read.
 * @param props.user - The authenticated caller, or `null`.
 * @param props.organization - The caller's active organization, forwarded to permission callbacks.
 * @returns Whether the caller may enter preview mode. Always `true` when `access` is not
 *   configured, and always `false` when nothing has live preview configured.
 */
export function canAccessLivePreview(props: {
  config: Pick<VexClientConfig, "access" | "collections" | "globals" | "admin">;
  user: Record<string, unknown> | null;
  organization?: Record<string, unknown>;
}): boolean {
  const resources = [
    ...props.config.collections.map((resource) => ({ kind: "collection" as const, resource })),
    ...props.config.globals.map((resource) => ({ kind: "global" as const, resource })),
  ].filter(
    ({ kind, resource }) =>
      resolveLivePreviewSettings({
        config: props.config.admin.livePreview,
        kind,
        slug: resource.slug,
        admin: resource.admin?.livePreview,
      }) !== undefined,
  );
  if (resources.length === 0) return false;
  if (props.config.access === undefined) return true;
  const access = props.config.access;
  return resources.some(({ resource }) =>
    hasPermission({
      access,
      user: props.user,
      organization: props.organization,
      resource: resource.slug,
      action: resource.versions?.drafts ? DRAFT_ACTIONS.readDrafts : CRUD_ACTIONS.read,
      scope: PERMISSION_SCOPES.any,
    }),
  );
}
