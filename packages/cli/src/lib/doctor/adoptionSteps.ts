/**
 * One step of adding VexCMS to an existing Next.js + Convex app: the files a fresh
 * `create-vexcms` scaffold writes for it. `vex doctor` checks these files exist, and the docs
 * guide renders the same list from the installer's output, so the two cannot disagree.
 *
 * Paths are scaffold paths. A leading `src/` means "the app's source root" (`src/` or the
 * project root); route groups under `app/` (`(vexcms)`, `(frontend)`) are matched loosely,
 * so an app may place the routes in its own groups.
 */
export interface AdoptionStep {
  id: string;
  title: string;
  tier: "required" | "optional";
  /** Heading anchor of the step in the add-to-existing-app guide. */
  docsAnchor: string;
  files: readonly string[];
  /** Example files the guide shows with the step but `vex doctor` doesn't require. */
  exampleFiles?: readonly string[];
}

/** Guide page every doctor `docsUrl` points into. */
export const ADOPTION_GUIDE_URL = "https://docs.vexcms.dev/guides/add-to-existing-app/";

/** Every file-copy step, in guide order. Files the app already owns (root layout, `globals.css`, `convex/schema.ts`) are merged, not listed. */
export const ADOPTION_STEPS: readonly AdoptionStep[] = [
  {
    id: "shared-modules",
    title: "Shared modules",
    tier: "required",
    docsAnchor: "shared-modules",
    files: [
      "src/db/constants/index.ts",
      "src/db/constants/auth.ts",
      "src/env.mjs",
      "src/lib/zodJitless.ts",
      "src/lib/authPageTitle.ts",
    ],
  },
  {
    id: "convex-auth",
    title: "Convex auth",
    tier: "required",
    docsAnchor: "convex-auth",
    files: [
      "convex/auth.config.ts",
      "convex/auth/index.ts",
      "convex/auth/options.ts",
      "convex/auth/schema.ts",
      "convex/auth/plugins/index.ts",
      "convex/auth/db.ts",
      "convex/auth/api.ts",
      "convex/auth/sessions.ts",
    ],
  },
  {
    id: "vex-config",
    title: "VexCMS config",
    tier: "required",
    docsAnchor: "vexcms-config",
    files: [
      "src/vex.config.ts",
      "src/vex.config.server.ts",
      "src/vexcms/api.ts",
      "src/vexcms/collections/index.ts",
      "src/vexcms/collections/users.ts",
      "src/vexcms/collections/images.ts",
    ],
    exampleFiles: ["src/vexcms/collections/posts.ts"],
  },
  {
    id: "convex-functions",
    title: "Convex functions",
    tier: "required",
    docsAnchor: "convex-functions",
    files: [
      "convex/vex.ts",
      "convex/vex/firstUser.ts",
      "convex/vex/globals.ts",
      "convex/vex/media.ts",
      "convex/vex/versions.ts",
    ],
  },
  {
    id: "nextjs-auth",
    title: "Next.js auth",
    tier: "required",
    docsAnchor: "nextjs-auth",
    files: [
      "src/auth/client.tsx",
      "src/auth/server.ts",
      "src/auth/access.ts",
      "src/auth/AuthViewProvider.tsx",
      "src/app/api/auth/[...all]/route.ts",
      "src/app/(frontend)/auth/[pathname]/page.tsx",
      "src/app/(frontend)/auth/[pathname]/view.tsx",
    ],
  },
  {
    id: "admin-route",
    title: "Admin route",
    tier: "required",
    docsAnchor: "admin-route",
    files: [
      "src/app/(vexcms)/admin/[[...path]]/page.tsx",
      "src/app/(vexcms)/admin/layout.tsx",
      "src/app/(vexcms)/admin/error.tsx",
      "src/app/unauthorized/page.tsx",
    ],
  },
  {
    id: "root-providers",
    title: "Providers",
    tier: "required",
    docsAnchor: "providers-and-styles",
    files: [
      "src/components/providers/client.tsx",
      "src/components/providers/server.tsx",
      "src/components/providers/convex.tsx",
    ],
  },
  {
    id: "auth-modal",
    title: "Sign-in modal",
    tier: "optional",
    docsAnchor: "sign-in-modal",
    files: [
      "src/app/@auth/default.tsx",
      "src/app/@auth/page.tsx",
      "src/app/@auth/[...catchAll]/page.tsx",
      "src/app/@auth/(.)auth/[pathname]/page.tsx",
      "src/app/@auth/(.)auth/[pathname]/view.tsx",
      "src/components/ui/button.tsx",
      "src/components/ui/dialog.tsx",
      "src/lib/utils.ts",
    ],
  },
  {
    id: "live-preview",
    title: "Live preview",
    tier: "optional",
    docsAnchor: "live-preview",
    files: ["src/app/api/vex/live-preview/route.ts"],
  },
  {
    id: "revalidate-route",
    title: "On-demand revalidation",
    tier: "optional",
    docsAnchor: "on-demand-revalidation",
    files: ["src/app/api/vex/revalidate/route.ts"],
  },
  {
    id: "theme-script",
    title: "Theme script",
    tier: "optional",
    docsAnchor: "theme-script",
    files: ["src/components/ThemeScript.tsx", "src/components/ScrollRestoreScript.tsx"],
  },
  {
    id: "global-error",
    title: "Global error page",
    tier: "optional",
    docsAnchor: "global-error-page",
    files: ["src/app/global-error.tsx"],
  },
  {
    id: "access-helpers",
    title: "Access helpers",
    tier: "optional",
    docsAnchor: "access-helpers",
    files: [
      "src/auth/hasPermission.ts",
      "src/auth/serverUtils.ts",
      "src/auth/types.ts",
      "src/components/providers/auth.tsx",
      "src/context/AuthContext.tsx",
    ],
  },
];
