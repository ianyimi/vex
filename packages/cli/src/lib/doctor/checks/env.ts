import { listConvexEnvNames } from "../../convexProcess.js";
import type { DoctorCheck } from "../types.js";

/** Variables `src/env.mjs` validates at build and run time. */
export const NEXT_ENV_VARS = [
  "NEXT_PUBLIC_CONVEX_URL",
  "NEXT_PUBLIC_CONVEX_SITE_URL",
  "NEXT_PUBLIC_SITE_URL",
  "BETTER_AUTH_SECRET",
] as const;

/** Variables `convex/auth/options.ts` reads on the Convex deployment. */
export const CONVEX_ENV_VARS = ["SITE_URL", "BETTER_AUTH_SECRET"] as const;

/** Local and deployment environment variables. Output names variables, never values. */
export const ENV_CHECKS: DoctorCheck[] = [
  {
    id: "env-local",
    title: "Next.js environment variables",
    tier: "required",
    docsAnchor: "environment-variables",
    run: ({ snapshot }) => {
      const missing = NEXT_ENV_VARS.filter((name) => !snapshot.env[name]);
      if (missing.length === 0) return { status: "pass" };
      return {
        status: "fail",
        detail: `Not set in the environment, .env.local or .env: ${missing.join(", ")}`,
        fix: "Add them to .env.local.",
      };
    },
  },
  {
    id: "convex-env",
    title: "Convex deployment environment variables",
    tier: "required",
    docsAnchor: "environment-variables",
    isNetwork: true,
    run: ({ snapshot }) => {
      if (!snapshot.env.CONVEX_DEPLOYMENT) {
        return { status: "skip", detail: "CONVEX_DEPLOYMENT isn't set, so there's no deployment to check." };
      }
      const names = listConvexEnvNames({ cwd: snapshot.cwd });
      if (!names) return { status: "warn", detail: "`convex env list` failed, so the deployment's variables weren't checked." };
      const missing = CONVEX_ENV_VARS.filter((name) => !names.includes(name));
      if (missing.length === 0) return { status: "pass" };
      return {
        status: "fail",
        detail: `Not set on the Convex deployment: ${missing.join(", ")}`,
        fix: missing.map((name) => `npx convex env set ${name} <value>`).join("; "),
      };
    },
  },
];
