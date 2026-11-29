import { afterEach, describe, expect, it } from "vitest";

import { compareVersions, findMissingFiles, parseVersion } from "./checkHelpers";
import { createProjectFixture, type ProjectFixture } from "./test/projectFixture";

describe("findMissingFiles", () => {
  let fixture: ProjectFixture;
  afterEach(() => fixture.cleanup());

  it("resolves src/ against a root-level source root", () => {
    fixture = createProjectFixture({
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "~/*": ["./*"] } } }),
      "auth/client.tsx": "",
      "app/layout.tsx": "",
    });

    expect(findMissingFiles({ snapshot: fixture.snapshot(), files: ["src/auth/client.tsx", "src/auth/server.ts"] })).toEqual([
      "auth/server.ts",
    ]);
  });

  it("matches app routes regardless of route groups", () => {
    fixture = createProjectFixture({
      "src/app/admin/[[...path]]/page.tsx": "",
      "src/app/(site)/auth/[pathname]/page.tsx": "",
    });

    expect(
      findMissingFiles({
        snapshot: fixture.snapshot(),
        files: [
          "src/app/(vexcms)/admin/[[...path]]/page.tsx",
          "src/app/(frontend)/auth/[pathname]/page.tsx",
          "src/app/(vexcms)/admin/layout.tsx",
        ],
      }),
    ).toEqual(["src/app/(vexcms)/admin/layout.tsx"]);
  });

  it("keeps intercepting-route segments significant", () => {
    fixture = createProjectFixture({ "src/app/@auth/auth/[pathname]/page.tsx": "" });

    expect(
      findMissingFiles({ snapshot: fixture.snapshot(), files: ["src/app/@auth/(.)auth/[pathname]/page.tsx"] }),
    ).toEqual(["src/app/@auth/(.)auth/[pathname]/page.tsx"]);
  });
});

describe("parseVersion", () => {
  it.each([
    ["16.4.6", [16, 4, 6]],
    ["^15.1.0", [15, 1, 0]],
    ["~0.1.0-alpha.41", [0, 1, 0]],
    [">=1.44", [1, 44, 0]],
  ])("parses %s", (input, expected) => {
    expect(parseVersion(input)).toEqual(expected);
  });

  it("returns undefined for protocols without a version", () => {
    expect(parseVersion("catalog:")).toBeUndefined();
    expect(parseVersion("workspace:*")).toBeUndefined();
  });

  it("orders versions by major, minor, patch", () => {
    expect(compareVersions({ left: [15, 9, 9], right: [16, 0, 0] })).toBeLessThan(0);
    expect(compareVersions({ left: [1, 44, 0], right: [1, 44, 0] })).toBe(0);
    expect(compareVersions({ left: [1, 7, 18], right: [1, 7, 16] })).toBeGreaterThan(0);
  });
});
