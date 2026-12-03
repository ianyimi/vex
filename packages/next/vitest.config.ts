import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const nextPackageVersion = (
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }
).version;
const corePackageVersion = (
  JSON.parse(readFileSync(new URL("../core/package.json", import.meta.url), "utf8")) as { version: string }
).version;

export default defineConfig({
  define: {
    __VEX_NEXT_VERSION__: JSON.stringify(nextPackageVersion),
    __VEX_CORE_VERSION__: JSON.stringify(corePackageVersion),
  },
  test: {
    // Threads, not `forks`: fork workers outlive a crashed/interrupted run.
    // See packages/core/vitest.config.ts.
    pool: "threads",
    coverage: {
      // Deliberately NOT `enabled: true`. Coverage belongs to the `coverage`
      // script (which passes `--coverage`) and to turbo's `coverage` task,
      // which declares `coverage/**` as its outputs. Enabling it here made the
      // plain `test` script compute coverage too, which cost time and — because
      // vitest wipes `coverage/.tmp` at startup — meant two concurrent runs in
      // one package deleted each other's in-flight temp files and BOTH died on
      // `readCoverageFiles` ENOENT with every test passing.
    },
    // `node`, not `edge-runtime`: none of this package's tests touch the DOM or
    // need Convex's runtime semantics — they exercise pure functions and a
    // mocked `ConvexHttpClient`.
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    passWithNoTests: true,
  },
});
