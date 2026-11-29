import { afterEach, describe, expect, it } from "vitest";

import { ADOPTION_STEPS } from "../adoptionSteps";
import { createProjectFixture, type ProjectFixture } from "../test/projectFixture";
import { fileCheck } from "./files";

const filesOf = (id: string, transform: (path: string) => string = (path) => path) =>
  Object.fromEntries((ADOPTION_STEPS.find((step) => step.id === id)?.files ?? []).map((path) => [transform(path), ""]));

describe("file checks", () => {
  let fixture: ProjectFixture;
  afterEach(() => fixture.cleanup());

  it("fails a required step, listing the missing files", async () => {
    fixture = createProjectFixture({ "src/app/page.tsx": "", "convex/vex.ts": "", "convex/vex/firstUser.ts": "" });

    expect(await fileCheck("convex-functions").run({ snapshot: fixture.snapshot() })).toEqual({
      status: "fail",
      detail: "Missing: convex/vex/globals.ts, convex/vex/media.ts, convex/vex/versions.ts",
      fix: 'Add the files from the guide\'s "Convex functions" step.',
    });
  });

  it("finds source files in a project without src/", async () => {
    fixture = createProjectFixture({
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "~/*": ["./*"] } } }),
      ...filesOf("nextjs-auth", (path) => path.replace(/^src\//, "")),
    });

    expect((await fixture.run(fileCheck("nextjs-auth"))).status).toBe("pass");
  });

  it("reports an optional step that isn't set up as skip", async () => {
    fixture = createProjectFixture({ "src/app/page.tsx": "" });

    expect(await fixture.run(fileCheck("live-preview"))).toEqual({ status: "skip", detail: "Not set up." });
  });

  it("warns when the root layout doesn't mount the providers", async () => {
    fixture = createProjectFixture({
      ...filesOf("root-providers"),
      "src/app/layout.tsx": "export default function RootLayout({ children }) { return children }\n",
    });
    expect((await fixture.run(fileCheck("root-providers"))).status).toBe("warn");

    fixture.write({
      "src/app/layout.tsx":
        'import ClientProviders from "~/components/providers/client"\nimport ServerProviders from "~/components/providers/server"\n',
    });
    expect((await fixture.run(fileCheck("root-providers"))).status).toBe("pass");
  });

  it("throws for an unknown step id", () => {
    expect(() => fileCheck("nope")).toThrow("Unknown adoption step: nope");
  });
});
