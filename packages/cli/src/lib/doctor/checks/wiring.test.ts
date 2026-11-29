import { afterEach, describe, expect, it } from "vitest";

import { createProjectFixture, type ProjectFixture } from "../test/projectFixture";
import { CONVEX_HTTP_CHECK, CONVEX_SCHEMA_CHECK, GLOBAL_STYLES_CHECK, PATH_ALIAS_CHECK } from "./wiring";

const FRAMEWORK_TABLES = `
  vex_globals: defineTable({ slug: v.string() }),
  organization: defineTable({}),
  team: defineTable({}),
  teamMember: defineTable({}),
  member: defineTable({}),
  invitation: defineTable({}),
  [TABLE_SLUG_ACCOUNTS]: defineTable({}),`;

describe("wiring checks", () => {
  let fixture: ProjectFixture;
  afterEach(() => fixture.cleanup());

  it("path-aliases accepts a root-level ~/* and requires @convex/* to point at ./convex", async () => {
    fixture = createProjectFixture({
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "~/*": ["./*"], "@convex/*": ["./convex/*"] } } }),
    });
    expect(await fixture.run(PATH_ALIAS_CHECK)).toEqual({ status: "pass", detail: "~/* → ./*" });

    fixture.write({ "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }) });
    expect(await fixture.run(PATH_ALIAS_CHECK)).toMatchObject({
      status: "fail",
      detail: 'tsconfig.json paths: no "~/*" entry; "@convex/*" doesn\'t point to ./convex/*.',
    });
  });

  it("convex-http fails without the file and warns without the auth route", async () => {
    fixture = createProjectFixture();
    expect((await fixture.run(CONVEX_HTTP_CHECK)).status).toBe("fail");

    fixture.write({ "convex/http.ts": "const http = httpRouter();\nexport default http;\n" });
    expect((await fixture.run(CONVEX_HTTP_CHECK)).status).toBe("warn");

    fixture.write({ "convex/http.ts": 'http.route({ handler: (ctx) => createAuth(ctx), pathPrefix: "/api/auth/" });\n' });
    expect((await fixture.run(CONVEX_HTTP_CHECK)).status).toBe("pass");
  });

  it("convex-schema names the missing framework tables beside the app's own", async () => {
    fixture = createProjectFixture({
      "convex/schema.ts": `export default defineSchema({\n  tasks: defineTable({}),\n  vex_globals: defineTable({}),\n});\n`,
    });

    expect(await fixture.run(CONVEX_SCHEMA_CHECK)).toEqual({
      status: "fail",
      detail: "convex/schema.ts doesn't define: organization, team, teamMember, member, invitation, account",
      fix: "Add the tables from the guide's Convex schema step.",
    });

    fixture.write({ "convex/schema.ts": `export default defineSchema({\n  tasks: defineTable({}),${FRAMEWORK_TABLES}\n});\n` });
    expect((await fixture.run(CONVEX_SCHEMA_CHECK)).status).toBe("pass");
  });

  it("convex-schema only warns when a spread may hold the tables", async () => {
    fixture = createProjectFixture({ "convex/schema.ts": "export default defineSchema({\n  ...appTables,\n});\n" });

    expect((await fixture.run(CONVEX_SCHEMA_CHECK)).status).toBe("warn");
  });

  it("global-styles fails without the VexCMS stylesheet", async () => {
    fixture = createProjectFixture({ "app/globals.css": '@import "tailwindcss";\n' });
    expect((await fixture.run(GLOBAL_STYLES_CHECK)).status).toBe("fail");

    fixture.write({ "app/globals.css": '@import "tailwindcss";\n@import "@vexcms/next/styles";\n' });
    expect((await fixture.run(GLOBAL_STYLES_CHECK)).status).toBe("pass");
  });
});
