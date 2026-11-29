import { afterEach, describe, expect, it } from "vitest";

import { createProjectFixture, type ProjectFixture } from "../test/projectFixture";
import type { DoctorCheck } from "../types";
import { ENVIRONMENT_CHECKS } from "./environment";

const check = (id: string): DoctorCheck => {
  const found = ENVIRONMENT_CHECKS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`no check ${id}`);
  return found;
};

const withPackages = (dependencies: Record<string, string>) => ({
  "package.json": JSON.stringify({ dependencies }),
});

describe("environment checks", () => {
  let fixture: ProjectFixture;
  afterEach(() => fixture.cleanup());

  it("passes Next.js 16, warns on 15.1+, fails older", async () => {
    fixture = createProjectFixture(withPackages({ next: "16.4.6" }));
    expect((await fixture.run(check("next-version"))).status).toBe("pass");

    fixture.write(withPackages({ next: "^15.3.0" }));
    expect((await fixture.run(check("next-version"))).status).toBe("warn");

    fixture.write(withPackages({ next: "15.0.4" }));
    expect((await fixture.run(check("next-version"))).status).toBe("fail");
  });

  it("fails when next.config turns Cache Components on", async () => {
    fixture = createProjectFixture({ "next.config.ts": "const nextConfig = {\n  cacheComponents: true,\n};\n" });
    expect(await fixture.run(check("cache-components"))).toMatchObject({
      status: "fail",
      detail: "next.config.ts sets cacheComponents: true.",
    });

    fixture.write({ "next.config.ts": "const nextConfig = {\n  cacheComponents: false,\n};\n" });
    expect((await fixture.run(check("cache-components"))).status).toBe("pass");
  });

  it("prefers the installed version over the declared range", async () => {
    fixture = createProjectFixture({
      ...withPackages({ convex: "^1.10.0" }),
      "node_modules/convex/package.json": JSON.stringify({ version: "1.51.0" }),
    });

    expect(await fixture.run(check("convex-version"))).toEqual({ status: "pass", detail: "convex 1.51.0 (installed)" });
  });

  it("fails Convex 2 and Better Auth 1.8", async () => {
    fixture = createProjectFixture(withPackages({ convex: "2.0.0", "better-auth": "1.8.0" }));

    expect((await fixture.run(check("convex-version"))).status).toBe("fail");
    expect((await fixture.run(check("better-auth-version"))).status).toBe("fail");
  });

  it("fails a missing package with an install fix", async () => {
    fixture = createProjectFixture(withPackages({}));

    expect(await fixture.run(check("tailwind-version"))).toEqual({
      status: "fail",
      detail: "tailwindcss is not installed.",
      fix: "Install tailwindcss 4.",
    });
  });

  it("finds app/ at the project root when there is no src/", async () => {
    fixture = createProjectFixture({ "app/page.tsx": "" });
    expect(await fixture.run(check("app-router"))).toEqual({ status: "pass", detail: "app" });

    fixture.cleanup();
    fixture = createProjectFixture({ "pages/index.tsx": "" });
    expect((await fixture.run(check("app-router"))).status).toBe("fail");
  });

  it("fails when Convex functions live outside this package", async () => {
    fixture = createProjectFixture({ "convex.json": JSON.stringify({ functions: "../backend/convex/" }) });
    expect((await fixture.run(check("convex-folder"))).status).toBe("fail");

    fixture.cleanup();
    fixture = createProjectFixture({ "package.json": "{}" });
    expect((await fixture.run(check("convex-folder"))).status).toBe("fail");

    fixture.cleanup();
    fixture = createProjectFixture({ "convex.json": JSON.stringify({ functions: "./convex" }), "convex/schema.ts": "" });
    expect((await fixture.run(check("convex-folder"))).status).toBe("pass");
  });

  it("fails Clerk, Convex Auth and the Better Auth component, linking the right guide", async () => {
    fixture = createProjectFixture(withPackages({ "@clerk/nextjs": "6.0.0" }));
    expect((await fixture.run(check("existing-auth"))).fix).toContain("/guides/custom-auth-adapter/");

    fixture.write(withPackages({ "@convex-dev/auth": "0.0.90" }));
    expect((await fixture.run(check("existing-auth"))).fix).toContain("/guides/custom-auth-adapter/");

    fixture.write({
      ...withPackages({ "@convex-dev/better-auth": "0.13.0" }),
      "convex/convex.config.ts": 'import betterAuth from "@convex-dev/better-auth/convex.config";\n',
    });
    expect((await fixture.run(check("existing-auth"))).fix).toContain("/guides/migrate-convex-better-auth/");

    fixture.write({ "convex/convex.config.ts": "export default defineApp();\n" });
    expect((await fixture.run(check("existing-auth"))).status).toBe("pass");
  });
});
