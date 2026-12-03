import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/collections/index.ts", "src/server/index.ts", "src/client/index.ts"],
  format: ["esm"],
  tsconfig: "tsconfig.build.json",
  dts: false, // Declarations come from `tsc --emitDeclarationOnly` in the build script, like every other package.
  sourcemap: true,
  clean: true,
  external: ["@vexcms/core", "@paddle/paddle-js"],
});
