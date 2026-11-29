import { readFileSync } from "node:fs";
import { defineConfig } from "tsup";

const nextPackageVersion = (
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }
).version;
const corePackageVersion = (
  JSON.parse(readFileSync(new URL("../core/package.json", import.meta.url), "utf8")) as { version: string }
).version;
export default defineConfig([
  // Server components — no "use client" banner.
  // NextAdminLayout is a server component: it sanitizes the config before
  // handing it to the client leaf. The client leaf is marked external so its
  // own "use client" module boundary is preserved (not inlined here).
  {
    entry: {
      NextAdminPage: "src/NextAdminPage.tsx",
      NextAdminLayout: "src/NextAdminLayout.tsx",
      // The root barrel carried only type re-exports until the cache/SEO
      // surface landed; it now has value exports, so it needs JS emitted or
      // the `"."` export condition resolves to a missing file. Same for the
      // two new subpath barrels.
      "cache/index": "src/cache/index.ts",
      index: "src/index.ts",
      "livePreview/index": "src/livePreview/index.ts",
      "livePreview/client": "src/livePreview/client.ts",
      "seo/index": "src/seo/index.ts",
      // Test kit re-export (`@vexcms/next/testing`) — runs in a vitest/Node
      // process, never in a React Server Components graph, so it belongs in
      // this no-banner entry, not the "use client" block below.
      "testing/index": "src/testing/index.ts",
    },
    format: ["esm"],
    tsconfig: "tsconfig.build.json",
    dts: false, // Declarations come from `tsc --emitDeclarationOnly` in the build script — tsup's rollup-dts pegs the CPU on this graph.
    sourcemap: true,
    clean: true,
    define: {
      __VEX_NEXT_VERSION__: JSON.stringify(nextPackageVersion),
      __VEX_CORE_VERSION__: JSON.stringify(corePackageVersion),
    },
    skipNodeModulesBundle: true,
    external: [
      "react",
      "react-dom",
      "next",
      "nuqs",
      /^nuqs\//,
      "lucide-react",
      "@vexcms/core",
      "@vexcms/react",
      "@vexcms/react/testing",
      // Keep the client leaves as separate modules so their "use client" banners
      // survive — do not inline them into the server bundle.
      "./NextAdminLayoutClient",
      /NextAdminLayoutClient/,
      "./HydrationBoundaryClient",
      /HydrationBoundaryClient/,
    ],
    // `@vexcms/telemetry` is private (never published) — inline it, as `@vexcms/cli` does,
    // so the packed manifest never depends on it.
    noExternal: ["@vexcms/telemetry", /^@vexcms\/telemetry\//],
  },
  // Client components — needs "use client" banner.
  {
    entry: {
      NextAdminLayoutClient: "src/NextAdminLayoutClient.tsx",
      HydrationBoundaryClient: "src/HydrationBoundaryClient.tsx",
      "auth/index": "src/auth/index.ts",
    },
    format: ["esm"],
    tsconfig: "tsconfig.build.json",
    dts: false, // Declarations come from `tsc --emitDeclarationOnly` in the build script — tsup's rollup-dts pegs the CPU on this graph.
    sourcemap: true,
    clean: false,
    skipNodeModulesBundle: true,
    external: [
      "react",
      "react-dom",
      "next",
      "nuqs",
      /^nuqs\//,
      "lucide-react",
      "@vexcms/core",
      "@vexcms/react",
    ],
    banner: {
      js: '"use client";',
    },
  },
]);
