import { type ProjectSnapshot, toProjectPath } from "./projectSnapshot.js";

const ROUTE_GROUP_SEGMENT = /\/\([^.)][^)]*\)(?=\/)/g;

/**
 * The scaffold files from `files` that this project doesn't have. A leading `src/` resolves
 * against the source root, and route groups under `app/` are ignored on both sides, so
 * `src/app/(vexcms)/admin/layout.tsx` is satisfied by `app/admin/layout.tsx` or
 * `app/(cms)/admin/layout.tsx`.
 * @param props.snapshot - The project being inspected.
 * @param props.files - Scaffold paths.
 * @returns The missing files, as project paths.
 */
export function findMissingFiles(props: { snapshot: ProjectSnapshot; files: readonly string[] }): string[] {
  const appDir = toProjectPath({ snapshot: props.snapshot, path: "src/app" });
  let groupFreeAppFiles: Record<string, true> | undefined;
  return props.files
    .map((path) => toProjectPath({ snapshot: props.snapshot, path }))
    .filter((path) => {
      if (props.snapshot.exists(path)) return false;
      if (!path.startsWith(`${appDir}/`)) return true;
      groupFreeAppFiles ??= Object.fromEntries(
        props.snapshot.listFiles(appDir).map((file) => [file.replace(ROUTE_GROUP_SEGMENT, ""), true as const]),
      );
      return !groupFreeAppFiles[path.replace(ROUTE_GROUP_SEGMENT, "")];
    });
}

/**
 * Parse the `major.minor.patch` core of a version or the first version in a range
 * (`^16.1.0` → `[16, 1, 0]`); prerelease tags are ignored.
 * @param version - A version or semver range.
 * @returns The three numbers, or `undefined` when none is present (`catalog:`, `workspace:*`, `latest`).
 */
export function parseVersion(version: string): [number, number, number] | undefined {
  const match = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(version);
  if (!match) return undefined;
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
}

/**
 * Compare two parsed versions.
 * @param props.left - The first version.
 * @param props.right - The second version.
 * @returns Negative when `left < right`, zero when equal, positive when `left > right`.
 */
export function compareVersions(props: { left: [number, number, number]; right: [number, number, number] }): number {
  const { left, right } = props;
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

/**
 * The version doctor judges a package by: the installed one, else the floor of the declared
 * range.
 * @param props.snapshot - The project being inspected.
 * @param props.pkg - Package name.
 * @returns The version string and where it came from, or `undefined` when neither exists.
 */
export function resolvePackageVersion(props: {
  snapshot: ProjectSnapshot;
  pkg: string;
}): { version: string; source: "installed" | "declared" } | undefined {
  const installed = props.snapshot.installedVersion(props.pkg);
  if (installed) return { version: installed, source: "installed" };
  const declared =
    props.snapshot.packageJson.dependencies?.[props.pkg] ?? props.snapshot.packageJson.devDependencies?.[props.pkg];
  return declared ? { version: declared, source: "declared" } : undefined;
}
