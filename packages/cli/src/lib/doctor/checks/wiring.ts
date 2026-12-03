import { resolve } from "node:path";

import { readSchemaEntries } from "../../schemaSource.js";
import type { DoctorCheck } from "../types.js";

/**
 * Tables the template's `convex/schema.ts` writes by hand because `vex dev` only generates them
 * for some configs. The template keys `account` as `[TABLE_SLUG_ACCOUNTS]`, so a computed key
 * naming an account constant counts as `account`.
 */
export const HAND_WRITTEN_TABLES = [
  "vex_globals",
  "organization",
  "team",
  "teamMember",
  "member",
  "invitation",
  "account",
] as const;

/** tsconfig aliases the template files import through. */
export const PATH_ALIAS_CHECK: DoctorCheck = {
  id: "path-aliases",
  title: "Path aliases",
  tier: "required",
  docsAnchor: "path-aliases",
  run: ({ snapshot }) => {
    const problems: string[] = [];
    if (!snapshot.aliases["~"]) problems.push('no "~/*" entry');
    if (snapshot.aliases["@convex"] !== resolve(snapshot.cwd, "convex")) problems.push('"@convex/*" doesn\'t point to ./convex/*');
    if (problems.length === 0) return { status: "pass", detail: `~/* → ${snapshot.sourceRoot}/*` };
    return {
      status: "fail",
      detail: `tsconfig.json paths: ${problems.join("; ")}.`,
      fix: 'Add "~/*": ["./src/*"] (or ["./*"] without a src/ folder) and "@convex/*": ["./convex/*"] to compilerOptions.paths.',
    };
  },
};

/** Better Auth's HTTP routes on the Convex deployment. */
export const CONVEX_HTTP_CHECK: DoctorCheck = {
  id: "convex-http",
  title: "Convex HTTP auth routes",
  tier: "required",
  docsAnchor: "convex-auth",
  run: ({ snapshot }) => {
    const http = snapshot.readText("convex/http.ts");
    if (http === undefined) {
      return { status: "fail", detail: "Missing: convex/http.ts", fix: "Route /api/auth/ to createAuth(ctx).handler in convex/http.ts." };
    }
    if (http.includes("createAuth") && http.includes("/api/auth/")) return { status: "pass" };
    return {
      status: "warn",
      detail: "convex/http.ts doesn't mention createAuth and /api/auth/.",
      fix: "Route GET and POST /api/auth/ to createAuth(ctx).handler.",
    };
  },
};

/** The hand-written framework tables in `convex/schema.ts`. */
export const CONVEX_SCHEMA_CHECK: DoctorCheck = {
  id: "convex-schema",
  title: "Convex schema",
  tier: "required",
  docsAnchor: "convex-schema",
  run: ({ snapshot }) => {
    const source = snapshot.readText("convex/schema.ts");
    if (source === undefined) {
      return { status: "fail", detail: "Missing: convex/schema.ts", fix: "Create convex/schema.ts with the tables from the guide." };
    }
    const entries = readSchemaEntries({ source });
    if (!entries) {
      return { status: "warn", detail: "Couldn't read the defineSchema({ ... }) object in convex/schema.ts." };
    }
    const names: Record<string, true> = {};
    for (const entry of entries) {
      if (entry.kind === "shorthand" || entry.kind === "property") names[entry.name] = true;
      if (entry.kind === "computed" && /ACCOUNT/i.test(entry.key)) names.account = true;
    }
    const missing = HAND_WRITTEN_TABLES.filter((table) => !names[table]);
    if (missing.length > 0) {
      const isOpaque = entries.some((entry) => entry.kind === "opaque" || entry.kind === "computed");
      return {
        status: isOpaque ? "warn" : "fail",
        detail: `convex/schema.ts doesn't define: ${missing.join(", ")}`,
        fix: "Add the tables from the guide's Convex schema step.",
      };
    }
    return { status: "pass" };
  },
};

/** The admin stylesheet in the app's CSS. The VexCMS stylesheets declare their own `@source`. */
export const GLOBAL_STYLES_CHECK: DoctorCheck = {
  id: "global-styles",
  title: "Admin styles",
  tier: "required",
  docsAnchor: "providers-and-styles",
  run: ({ snapshot }) => {
    const cssFiles = snapshot
      .listFiles(snapshot.sourceRoot)
      .filter((file) => file.endsWith(".css"))
      .map((file) => snapshot.readText(file) ?? "");
    if (!cssFiles.some((css) => css.includes("@vexcms/next/styles"))) {
      return {
        status: "fail",
        detail: 'No stylesheet imports "@vexcms/next/styles".',
        fix: "Add the guide's lines to your global CSS file.",
      };
    }
    return { status: "pass" };
  },
};
