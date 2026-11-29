import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProjectFixture, type ProjectFixture } from "../test/projectFixture";
import { ENV_CHECKS, NEXT_ENV_VARS } from "./env";

const [envLocalCheck, convexEnvCheck] = ENV_CHECKS;

describe("env checks", () => {
  let fixture: ProjectFixture;

  beforeEach(() => {
    for (const name of [...NEXT_ENV_VARS, "CONVEX_DEPLOYMENT"]) vi.stubEnv(name, undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fixture.cleanup();
  });

  it("reads .env.local and .env, naming only what's missing", async () => {
    fixture = createProjectFixture({
      ".env": "NEXT_PUBLIC_SITE_URL=http://localhost:3000\n",
      ".env.local": 'NEXT_PUBLIC_CONVEX_URL="https://happy-otter-1.convex.cloud"\nBETTER_AUTH_SECRET=s3cret\n',
    });

    const outcome = await fixture.run(envLocalCheck!);

    expect(outcome).toEqual({
      status: "fail",
      detail: "Not set in the environment, .env.local or .env: NEXT_PUBLIC_CONVEX_SITE_URL",
      fix: "Add them to .env.local.",
    });
    expect(JSON.stringify(outcome)).not.toContain("s3cret");
  });

  it("counts variables already in the process environment", async () => {
    for (const name of NEXT_ENV_VARS) vi.stubEnv(name, "set");
    fixture = createProjectFixture();

    expect((await fixture.run(envLocalCheck!)).status).toBe("pass");
  });

  it("skips the deployment check without CONVEX_DEPLOYMENT", async () => {
    fixture = createProjectFixture();

    expect((await fixture.run(convexEnvCheck!)).status).toBe("skip");
  });
});
