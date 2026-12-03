import type { ReactNode } from "react";
import { createElement } from "react";
import { render, type RenderResult } from "@testing-library/react";
import {
  defineAccess,
  defineCollection,
  defineConfig,
  text,
  type VexAccessConfig,
  type VexApiAuth,
  type VexClientConfig,
} from "@vexcms/core";
import { VexConfigProvider } from "../../config/VexConfigContext";
import { VexAuthProvider } from "../../auth/VexAuthContext";

/**
 * One collection, one shared `defineAccess` matrix, three roles — reused by every
 * factory that needs a real RBAC/collection pair to render against instead of a
 * mock. Generalizes the inline setup proven in `hooks/usePermission.test.tsx`.
 *
 * Two fields, deliberately: one indexed (`status`, which the doc-scoped role's
 * constraint ranges over) and one plain (`title`). A single-field collection
 * cannot express a per-FIELD test at all — field permissions, column filtering
 * and diff submits each need one field to keep and another to drop — so every
 * view suite would otherwise have to patch a second field in locally.
 *
 * Both are backed by real columns in `testing/convex/schema.ts`, so components
 * that write through the real `vex:create` mutation still satisfy Convex.
 */
export const testCollection = defineCollection({
  slug: "posts",
  fields: {
    status: text({ index: "by_status" }),
    title: text({ required: false }),
  },
});

/**
 * App-owned table that goes through vex (full schema/types/server API) but is
 * never CMS content — `admin.hidden: true` keeps it out of every admin nav/index
 * surface while leaving access rules untouched.
 */
export const hiddenTestCollection = defineCollection({
  slug: "jobQueue",
  admin: { hidden: true },
  fields: {
    status: text({ index: "by_status" }),
  },
});

const access = defineAccess({
  roles: ["denied", "allowed", "scoped"] as const,
  resources: [testCollection],
  userCollectionSlug: "users",
  userRolesField: "roles",
  permissions: {
    // No grants declared for `posts` — every action fails closed.
    denied: { posts: {} },
    // Role-level allow-all — the documented posture for "grants everything".
    allowed: { posts: { "*": true } },
    // Doc-scoped: only documents with `status: "published"` are readable.
    scoped: {
      posts: {
        read: { withIndex: { name: "by_status", range: (ix) => ix.eq("status", "published") } },
      },
    },
  },
});

/**
 * One entry per RBAC scenario every factory in this package renders against.
 * `anonymous`/`denied`/`allowed`/`scoped` all point at the same shared `access`
 * matrix — what distinguishes a scenario is which `testUsers` role (if any) is
 * paired with it at the call site, not a different config per key.
 */
export const testAccess: {
  none: undefined;
  anonymous: VexAccessConfig;
  denied: VexAccessConfig;
  allowed: VexAccessConfig;
  scoped: VexAccessConfig;
} = {
  none: undefined,
  anonymous: access,
  denied: access,
  allowed: access,
  scoped: access,
};

/**
 * Fake users, one per role that needs a signed-in caller (`none`/`anonymous` render with
 * no user). Typed `Record<string, unknown>` to match `VexApiAuth["user"]`, the same shape
 * `usePermission.test.tsx`'s own `asUser` helper returns.
 */
export const testUsers: {
  denied: Record<string, unknown>;
  allowed: Record<string, unknown>;
  scoped: Record<string, unknown>;
} = {
  denied: { _id: "u1", roles: "denied" },
  allowed: { _id: "u2", roles: "allowed" },
  scoped: { _id: "u3", roles: "scoped" },
};

/**
 * Wraps `ui` in the real `VexConfigProvider`/`VexAuthProvider` pair — the same
 * providers `usePermission` reads through in the app, so every factory renders
 * against actual RBAC resolution instead of a stubbed context value.
 *
 * @param ui - The tree to render inside both providers.
 * @param options - Optional scenario wiring.
 * @param options.config - The client config to provide (carries `access`). Defaults to
 *   `defineConfig({ collections: [testCollection], access: options.access })`.
 * @param options.access - Shorthand for the default config's `access`; ignored when
 *   `options.config` is supplied. Omit both to leave RBAC unconfigured.
 * @param options.auth - The `{ user }` caller to provide; defaults to `{ user: null }`.
 * @returns The `@testing-library/react` render result.
 */
export function renderWithVexProviders(
  ui: ReactNode,
  options?: { config?: VexClientConfig; access?: VexAccessConfig; auth?: VexApiAuth },
): RenderResult {
  const auth = options?.auth ?? { user: null };
  const config =
    options?.config ?? defineConfig({ collections: [testCollection], access: options?.access });
  // `children` goes in the props object, not positionally: both providers declare
  // `children` as a required prop, and `createElement`'s positional-children overload
  // does not satisfy it for a non-generic component (tsc rejects the third argument
  // even though React assigns it at runtime).
  return render(
    createElement(VexConfigProvider, {
      config,
      children: createElement(VexAuthProvider, { value: auth, children: ui }),
    }),
  );
}
