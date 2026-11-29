declare const __VEX_NEXT_VERSION__: string;
declare const __VEX_CORE_VERSION__: string;

/**
 * `@vexcms/next` and `@vexcms/core`'s own published versions, injected at
 * build time (`tsup.config.ts`'s `define`, mirrored for tests by
 * `vitest.config.ts`) from each package's own `package.json` — never read
 * from disk at runtime, since the running admin bundle has no filesystem
 * access to either file.
 */
export const VEX_VERSIONS: Record<string, string> = {
  // `typeof` guards: apps that compile this package from source (the monorepo's apps via
  // `transpilePackages`) never run tsup's `define`, so the globals don't exist there.
  "@vexcms/next": typeof __VEX_NEXT_VERSION__ === "string" ? __VEX_NEXT_VERSION__ : "local",
  "@vexcms/core": typeof __VEX_CORE_VERSION__ === "string" ? __VEX_CORE_VERSION__ : "local",
};
