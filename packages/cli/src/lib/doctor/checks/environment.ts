import { compareVersions, parseVersion, resolvePackageVersion } from "../checkHelpers.js";
import type { ProjectSnapshot } from "../projectSnapshot.js";
import type { DoctorCheck, DoctorCheckOutcome } from "../types.js";

type Version = [number, number, number];

const UNSUPPORTED_AUTH_GUIDE = "https://docs.vexcms.dev/guides/custom-auth-adapter/";
const MIGRATE_BETTER_AUTH_GUIDE = "https://docs.vexcms.dev/guides/migrate-convex-better-auth/";

function checkPackageRange(props: {
  snapshot: ProjectSnapshot;
  pkg: string;
  min: Version;
  below?: Version;
  label: string;
}): DoctorCheckOutcome {
  const found = resolvePackageVersion({ snapshot: props.snapshot, pkg: props.pkg });
  const fix = `Install ${props.pkg} ${props.label}.`;
  if (!found) return { status: "fail", detail: `${props.pkg} is not installed.`, fix };
  const parsed = parseVersion(found.version);
  if (!parsed) return { status: "warn", detail: `Couldn't read a version from "${found.version}"; install dependencies and re-run.` };
  const inRange =
    compareVersions({ left: parsed, right: props.min }) >= 0 && (props.below === undefined || compareVersions({ left: parsed, right: props.below }) < 0);
  const detail = `${props.pkg} ${found.version} (${found.source})`;
  return inRange ? { status: "pass", detail } : { status: "fail", detail, fix };
}

/** Versions, router, project layout and auth stack: what has to be true before any file is added. */
export const ENVIRONMENT_CHECKS: DoctorCheck[] = [
  {
    id: "node-version",
    title: "Node.js 22 or later",
    tier: "required",
    docsAnchor: "before-you-start",
    run: () => {
      const current = process.versions.node;
      const parsed = parseVersion(current);
      return parsed && parsed[0] >= 22
        ? { status: "pass", detail: `Node.js ${current}` }
        : { status: "fail", detail: `Node.js ${current}`, fix: "Use Node.js 22 or later." };
    },
  },
  {
    id: "next-version",
    title: "Next.js 16",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => {
      const found = resolvePackageVersion({ snapshot, pkg: "next" });
      if (!found) return { status: "fail", detail: "next is not installed.", fix: "This guide adds VexCMS to an existing Next.js app." };
      const parsed = parseVersion(found.version);
      if (!parsed) return { status: "warn", detail: `Couldn't read a version from "${found.version}"; install dependencies and re-run.` };
      const detail = `next ${found.version} (${found.source})`;
      if (parsed[0] >= 16) return { status: "pass", detail };
      if (compareVersions({ left: parsed, right: [15, 1, 0] }) >= 0) {
        return {
          status: "warn",
          detail: `${detail} — VexCMS is tested on Next.js 16.`,
          fix: "Upgrade to Next.js 16, or keep 15 and name the proxy file `middleware.ts`.",
        };
      }
      return { status: "fail", detail, fix: "Upgrade to Next.js 16." };
    },
  },
  {
    id: "cache-components",
    title: "Cache Components off",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => {
      const configFile = ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs"].find((file) =>
        snapshot.exists(file),
      );
      const source = configFile ? snapshot.readText(configFile) : undefined;
      if (!configFile || !source || !/cacheComponents\s*:\s*true/.test(source)) return { status: "pass" };
      return {
        status: "fail",
        detail: `${configFile} sets cacheComponents: true.`,
        fix: "Remove cacheComponents (or set it to false). VexCMS's routes use route segment config, which Cache Components rejects.",
      };
    },
  },
  {
    id: "convex-version",
    title: "Convex 1.44 or later",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => checkPackageRange({ snapshot, pkg: "convex", min: [1, 44, 0], below: [2, 0, 0], label: ">=1.44.0 <2" }),
  },
  {
    id: "better-auth-version",
    title: "Better Auth 1.7",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) =>
      checkPackageRange({ snapshot, pkg: "better-auth", min: [1, 7, 16], below: [1, 8, 0], label: ">=1.7.16 <1.8.0" }),
  },
  {
    id: "tailwind-version",
    title: "Tailwind CSS 4",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => checkPackageRange({ snapshot, pkg: "tailwindcss", min: [4, 0, 0], below: [5, 0, 0], label: "4" }),
  },
  {
    id: "app-router",
    title: "App Router",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => {
      const appDir = snapshot.sourceRoot === "." ? "app" : `${snapshot.sourceRoot}/app`;
      return snapshot.exists(appDir)
        ? { status: "pass", detail: appDir }
        : {
            status: "fail",
            detail: `No ${appDir}/ folder.`,
            fix: "VexCMS needs the App Router. A Pages Router app can add an app/ folder beside pages/.",
          };
    },
  },
  {
    id: "convex-folder",
    title: "Convex functions in this package",
    tier: "required",
    docsAnchor: "before-you-start",
    run: ({ snapshot }) => {
      const convexJson = snapshot.readText("convex.json");
      let parsed: unknown;
      try {
        parsed = convexJson ? JSON.parse(convexJson) : undefined;
      } catch {
        return { status: "warn", detail: "convex.json doesn't parse." };
      }
      const functionsDir =
        parsed && typeof parsed === "object" && "functions" in parsed && typeof parsed.functions === "string"
          ? parsed.functions
          : undefined;
      const normalized = functionsDir?.replace(/^\.\//, "").replace(/\/$/, "");
      if (normalized !== undefined && normalized !== "convex") {
        return {
          status: "fail",
          detail: `convex.json sets "functions": "${functionsDir}".`,
          fix: "VexCMS expects Convex functions in ./convex. Run vex from the package that holds them.",
        };
      }
      return snapshot.exists("convex")
        ? { status: "pass" }
        : {
            status: "fail",
            detail: "No convex/ folder in this package.",
            fix: "Run vex from the package that holds both the Next.js app and convex/. Convex in a separate workspace package isn't supported yet.",
          };
    },
  },
  {
    id: "existing-auth",
    title: "Auth stack VexCMS can use",
    tier: "required",
    docsAnchor: "apps-that-already-have-auth",
    run: ({ snapshot }) => {
      const declared = [
        ...Object.keys(snapshot.packageJson.dependencies ?? {}),
        ...Object.keys(snapshot.packageJson.devDependencies ?? {}),
      ];
      const clerk = declared.filter((name) => name.startsWith("@clerk/"));
      if (clerk.length > 0) {
        return {
          status: "fail",
          detail: `Clerk (${clerk.join(", ")}) isn't supported.`,
          fix: `Write an auth adapter: ${UNSUPPORTED_AUTH_GUIDE}`,
        };
      }
      if (declared.includes("@convex-dev/auth")) {
        return {
          status: "fail",
          detail: "Convex Auth (@convex-dev/auth) isn't supported.",
          fix: `Write an auth adapter: ${UNSUPPORTED_AUTH_GUIDE}`,
        };
      }
      if (snapshot.readText("convex/convex.config.ts")?.includes("@convex-dev/better-auth/convex.config")) {
        return {
          status: "fail",
          detail: "Better Auth runs as the @convex-dev/better-auth component; VexCMS keeps auth tables in your app schema.",
          fix: `Migrate off the component: ${MIGRATE_BETTER_AUTH_GUIDE}`,
        };
      }
      return { status: "pass" };
    },
  },
];
