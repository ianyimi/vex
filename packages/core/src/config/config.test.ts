import { describe, it, expect } from "vitest";
import {
  defineConfig,
  defineServerConfig,
  defineCollection,
  defineAccess,
  text,
  upload,
  richtext,
  WILDCARD_KEY,
  DEFAULT_LIVE_PREVIEW_BREAKPOINTS,
} from "../";
import type {
  MediaCollectionConfig,
  VexAuthAdapter,
  VexRouteMapper,
  VexStorageAdapter,
  VexEditorAdapter,
} from "../";
import { VexStorageConfigError } from "../media";
import { VexAuthConfigError } from "../auth/types";
import { VexConfigError } from "../errors";

// ── Minimal inline mocks ─────────────────────────────────────────────────────
// Avoids importing @vexcms/file-storage-convex (circular dev dep).
// Only the fields that defineConfig / defineServerConfig read.

function makeMockMediaCollection(slug: string, storageAdapter = "convex"): MediaCollectionConfig {
  return {
    slug,
    fields: {
      alt: text({ required: true }),
      filename: text({ required: true }),
    },
    labels: { singular: slug, plural: slug },
    admin: { useAsTitle: "_id", components: {} },
    meta: { storageAdapter },
  } as unknown as MediaCollectionConfig;
}

function makeMockStorageAdapter(name = "convex"): VexStorageAdapter {
  return {
    name,
    type: "presigned-url",
    admin: { softDelete: false },
    generateUploadUrl: async () => ({ url: "" }),
    createMediaDocument: async () => "",
    deleteMedia: async () => true,
    getUrl: async () => ({ url: "" }),
    uploadFile: async () => ({ storageId: "" }),
  } as unknown as VexStorageAdapter;
}

function makeMockAuthAdapter(
  collections: VexAuthAdapter["collections"] = [],
  clientWritableUserFields?: readonly string[],
): VexAuthAdapter {
  return {
    name: "mock-auth",
    collections,
    userCollection: "users",
    clientWritableUserFields,
  } as unknown as VexAuthAdapter;
}

// ── Schema defaults ───────────────────────────────────────────────────────────

describe("defineConfig — schema defaults", () => {
  it("applies all schema defaults when schema is omitted", () => {
    const config = defineConfig();
    expect(config.schema.outputPath).toBe("/convex/vex.schema.ts");
    expect(config.types.outputPath).toBe("/src/vex.types.ts");
  });

  it("merges partial schema overrides", () => {
    const config = defineConfig({
      schema: { outputPath: "/backend/vex.schema.ts" },
    });
    expect(config.schema.outputPath).toBe("/backend/vex.schema.ts");
    expect(config.types.outputPath).toBe("/src/vex.types.ts");
  });
});

// ── Live preview defaults ─────────────────────────────────────────────────────

describe("defineConfig — live preview defaults", () => {
  it("defaults to an empty allowlist when livePreview is omitted", () => {
    const config = defineConfig();
    expect(config.admin.livePreview.allowedOrigins).toEqual([]);
  });

  it("passes through a configured allowlist unchanged", () => {
    const config = defineConfig({
      admin: { livePreview: { allowedOrigins: ["https://admin.example.com"] } },
    });
    expect(config.admin.livePreview.allowedOrigins).toEqual(["https://admin.example.com"]);
  });

  it("defaults breakpoints to the standard viewport matrix when omitted", () => {
    const config = defineConfig();
    expect(config.admin.livePreview.breakpoints).toEqual(DEFAULT_LIVE_PREVIEW_BREAKPOINTS);
  });

  it("passes through configured breakpoints unchanged", () => {
    const config = defineConfig({
      admin: { livePreview: { allowedOrigins: [], breakpoints: [{ label: "narrow", width: 320 }] } },
    });
    expect(config.admin.livePreview.breakpoints).toEqual([{ label: "narrow", width: 320 }]);
  });
});

describe("defineConfig — admin.livePreview.expiredSessions", () => {
  it("defaults to \"allow\" when omitted", () => {
    const config = defineConfig();
    expect(config.admin.livePreview.expiredSessions).toBe("allow");
  });

  it("passes through an explicit \"deny\" unchanged", () => {
    const config = defineConfig({ admin: { livePreview: { allowedOrigins: [], expiredSessions: "deny" } } });
    expect(config.admin.livePreview.expiredSessions).toBe("deny");
  });

  it("throws for an invalid value", () => {
    const invalid = () =>
      defineConfig({
        admin: { livePreview: { allowedOrigins: [], expiredSessions: "nope" as never } },
      });
    expect(invalid).toThrow(VexConfigError);
    expect(invalid).toThrow(/admin\.livePreview\.expiredSessions/);
  });
});

describe("defineConfig — admin connection status", () => {
  it("shows the pill with no overrides by default", () => {
    const config = defineConfig();
    expect(config.admin.connectionStatus).toBe(true);
    expect(config.admin.components.connectionStatus).toEqual([]);
  });

  it("passes through the hide flag and an override chain", () => {
    const Pill = () => null;
    const config = defineConfig({
      admin: {
        connectionStatus: false,
        components: { connectionStatus: [{ id: "app.pill", component: Pill }] },
      },
    });
    expect(config.admin.connectionStatus).toBe(false);
    expect(config.admin.components.connectionStatus).toEqual([{ id: "app.pill", component: Pill }]);
  });

  it("rejects two overrides with one id", () => {
    const Pill = () => null;
    expect(() =>
      defineConfig({
        admin: {
          components: {
            connectionStatus: [
              { id: "app.pill", component: Pill },
              { id: "app.pill", component: Pill },
            ],
          },
        },
      }),
    ).toThrow(/Slot "shell\.connectionStatus": duplicate override id "app\.pill"/);
  });
});

// ── Sign-out redirect defaults ────────────────────────────────────────────────

describe("defineConfig — sign-out redirect defaults", () => {
  it("defaults redirectTo to the main site when auth.signOut is omitted", () => {
    const config = defineConfig();
    expect(config.auth.signOut.redirectTo).toBe("/");
  });

  it("honours a configured redirectTo", () => {
    const config = defineConfig({
      auth: { signOut: { redirectTo: "/goodbye" } },
    });
    expect(config.auth.signOut.redirectTo).toBe("/goodbye");
  });
});

// ── Media collections ─────────────────────────────────────────────────────────

describe("defineConfig with media collections", () => {
  it("works without media collections and without upload fields", () => {
    const config = defineConfig({
      collections: [
        defineCollection({
          slug: "posts",
          fields: { title: text() },
        }),
      ],
    });
    expect(config.storage.clientUploads).toEqual({});
    expect(config.mediaCollections).toEqual([]);
  });

  it("throws when upload fields reference a media collection that is not declared", () => {
    expect(() =>
      defineConfig({
        collections: [
          defineCollection({
            slug: "posts",
            fields: {
              image: upload({ to: "images" }),
            },
          }),
        ],
      }),
    ).toThrow(VexStorageConfigError);
  });

  it("accepts upload fields whose target is declared in mediaCollections", () => {
    const config = defineConfig({
      mediaCollections: [makeMockMediaCollection("images")],
      collections: [
        defineCollection({
          slug: "posts",
          fields: {
            image: upload({ to: "images" }),
          },
        }),
      ],
    });

    expect(config.mediaCollections.length).toBe(1);
    expect(config.mediaCollections[0].slug).toBe("images");
    expect(config.mediaCollections[0].meta?.storageAdapter).toBe("convex");
  });

  it("throws on slug collision between collection and media collection", () => {
    expect(() =>
      defineConfig({
        mediaCollections: [makeMockMediaCollection("images")],
        collections: [
          defineCollection({
            slug: "images", // collision
            fields: { name: text() },
          }),
        ],
      }),
    ).toThrow(VexStorageConfigError);
  });

  it("throws when a richtext field's mediaCollectionSlug is not declared", () => {
    expect(() =>
      defineConfig({
        collections: [
          defineCollection({
            slug: "posts",
            fields: { body: richtext({ mediaCollectionSlug: "images" }) },
          }),
        ],
      }),
    ).toThrow(VexStorageConfigError);
  });

  it("accepts a richtext field whose mediaCollectionSlug is declared", () => {
    const config = defineConfig({
      mediaCollections: [makeMockMediaCollection("images")],
      collections: [
        defineCollection({
          slug: "posts",
          fields: { body: richtext({ mediaCollectionSlug: "images" }) },
        }),
      ],
    });
    expect(config.mediaCollections[0].slug).toBe("images");
  });

  it("accepts a richtext field without mediaCollectionSlug and no media collections", () => {
    const config = defineConfig({
      collections: [
        defineCollection({
          slug: "posts",
          fields: { body: richtext() },
        }),
      ],
    });
    expect(config.mediaCollections).toEqual([]);
  });
});

// ── Revalidate defaults ────────────────────────────────────────────────────

describe("defineConfig — revalidate defaults", () => {
  it("leaves revalidate undefined when omitted", () => {
    const config = defineConfig();
    expect(config.routes).toBeUndefined();
  });

  it("passes a supplied routes config through untouched", () => {
    const map: VexRouteMapper = () => [];
    const config = defineConfig({ routes: { map } });
    expect(config.routes).toEqual({ map });
  });

  it("leaves routes undefined when the project never configured it", () => {
    expect(defineConfig({}).routes).toBeUndefined();
  });
});

describe("defineConfig — editor", () => {
  it("passes a configured editor adapter through unchanged", () => {
    const editor: VexEditorAdapter = {
      type: "plate",
      editorComponent: () => null,
      renderComponent: () => null,
    };
    const config = defineConfig({ editor });
    expect(config.editor).toBe(editor);
  });

  it("leaves editor undefined when omitted", () => {
    const config = defineConfig();
    expect(config.editor).toBeUndefined();
  });
});

describe("defineConfig — fields.inputMasks", () => {
  it("defaults to an empty map when fields is omitted", () => {
    const config = defineConfig();
    expect(config.fields.inputMasks).toEqual({});
  });

  it("passes through configured project-wide masks unchanged", () => {
    const config = defineConfig({
      fields: { inputMasks: { number: "decimal", text: "(999) 999-9999" } },
    });
    expect(config.fields.inputMasks).toEqual({
      number: "decimal",
      text: "(999) 999-9999",
    });
  });
});

// ── Purity ──────────────────────────────────────────────────────────────────

describe("defineConfig — purity", () => {
  it("produces deep-equal, reference-unequal output across two calls with the same input", () => {
    const input = {
      collections: [defineCollection({ slug: "posts", fields: { title: text() } })],
      mediaCollections: [makeMockMediaCollection("images")],
    };
    const first = defineConfig(input);
    const second = defineConfig(input);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first.collections).not.toBe(second.collections);
  });
});

// ── Collection merge order ───────────────────────────────────────────────────

// `mergeAuthCollections` appends unmatched auth collections AFTER user
// collections per its own documented contract, so the merged order is user
// collections first.
describe("defineConfig — collection merge order", () => {
  it("merges user collections, then unmatched authCollections, then internalCollections in that order", () => {
    const authCollection = defineCollection({
      slug: "users",
      fields: { email: text() },
    });
    const userCollection = defineCollection({
      slug: "posts",
      fields: { title: text() },
    });
    const config = defineConfig({
      authCollections: [authCollection] as never,
      collections: [userCollection],
    });
    const slugs = config.collections.map((c) => c.slug);
    expect(slugs.slice(0, 2)).toEqual(["posts", "users"]);
    expect(config.authCollections).toEqual([authCollection]);
  });
});

// ── defineServerConfig ────────────────────────────────────────────────────────

describe("defineServerConfig", () => {
  it("throws when a media collection names an unregistered adapter", () => {
    const client = defineConfig({
      mediaCollections: [makeMockMediaCollection("images", "convex")],
    });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { storage: { adapters: [makeMockStorageAdapter("s3")] } },
      }),
    ).toThrow(VexStorageConfigError);
  });

  it("accepts a media collection whose adapter is registered", () => {
    const client = defineConfig({
      mediaCollections: [makeMockMediaCollection("images", "convex")],
    });
    const server = defineServerConfig({
      config: client,
      server: { storage: { adapters: [makeMockStorageAdapter("convex")] } },
    });
    expect(server.storage.adapters.map((a) => a.name)).toEqual(["convex"]);
    expect(server.mediaCollections).toBe(client.mediaCollections);
  });

  it("throws naming the missing field when the declaration lags the live adapter", () => {
    const declaredCollection = defineCollection({
      slug: "users",
      fields: { email: text() },
    });
    const liveCollection = defineCollection({
      slug: "users",
      fields: { email: text(), phone: text() },
    });
    const client = defineConfig({ authCollections: [declaredCollection] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([liveCollection] as never) } },
      }),
    ).toThrow(VexAuthConfigError);
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([liveCollection] as never) } },
      }),
    ).toThrow(/"users" is missing field\(s\) "phone"/);
  });

  it("throws naming the missing collection when the adapter gained one", () => {
    const users = defineCollection({ slug: "users", fields: { email: text() } });
    const sessions = defineCollection({ slug: "sessions", fields: { token: text() } });
    const client = defineConfig({ authCollections: [users] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([users, sessions] as never) } },
      }),
    ).toThrow(/missing collection\(s\) "sessions"/);
  });

  it("accepts declared auth collections when no adapter is registered to verify them", () => {
    const collection = defineCollection({ slug: "users", fields: { email: text() } });
    const client = defineConfig({ authCollections: [collection] as never });
    const server = defineServerConfig({ config: client });
    expect(server.auth.adapter).toBeUndefined();
    expect(server.collections.map((c) => c.slug)).toContain("users");
  });

  it("does not throw when the declaration matches the live adapter", () => {
    const collection = defineCollection({ slug: "users", fields: { email: text() } });
    const client = defineConfig({ authCollections: [collection] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([collection] as never) } },
      }),
    ).not.toThrow();
  });

  it("spreads every client field onto the resolved server config", () => {
    const postCollection = defineCollection({ slug: "posts", fields: { title: text() } });
    const client = defineConfig({ collections: [postCollection], basePath: "/cms" });
    const server = defineServerConfig({ config: client });
    expect(server.basePath).toBe("/cms");
    expect(server.collections.map((c) => c.slug)).toContain("posts");
    expect(server.admin).toEqual(client.admin);
  });

  it("carries the client config's codegen settings through to VexConfig unchanged", () => {
    const client = defineConfig({ schema: { outputPath: "/convex/custom.schema.ts" } });
    const server = defineServerConfig({ config: client });
    expect(server.schema).toEqual(client.schema);
    expect(server.types).toEqual(client.types);
  });

  it("leaves auth.adapter undefined when no adapter is registered, but keeps signOut resolved", () => {
    const server = defineServerConfig({ config: defineConfig() });
    expect(server.auth.adapter).toBeUndefined();
    expect(server.auth.signOut).toEqual({ redirectTo: "/" });
  });

  it("carries the registered adapter through on the resolved auth group", () => {
    const adapter = makeMockAuthAdapter([]);
    const server = defineServerConfig({
      config: defineConfig(),
      server: { auth: { adapter } },
    });
    expect(server.auth).toEqual({ adapter, signOut: { redirectTo: "/" } });
  });

  const usersWithRoles = defineCollection({
    slug: "users",
    fields: { email: text(), roles: text() },
  });

  const rolesAccess = defineAccess({
    roles: ["admin", "user"] as const,
    resources: [usersWithRoles],
    userCollectionSlug: "users",
    userRolesField: "roles",
    permissions: { admin: { [WILDCARD_KEY]: true }, user: {} },
  });

  it("throws when the access role field is client-writable on the adapter's user collection", () => {
    const client = defineConfig({ access: rolesAccess, authCollections: [usersWithRoles] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([usersWithRoles] as never, ["roles"]) } },
      }),
    ).toThrow(VexAuthConfigError);
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([usersWithRoles] as never, ["roles"]) } },
      }),
    ).toThrow(/"roles" is client-writable through the "mock-auth" adapter/);
  });

  it("does not throw when the role field is not in the adapter's client-writable list", () => {
    const client = defineConfig({ access: rolesAccess, authCollections: [usersWithRoles] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([usersWithRoles] as never, ["name"]) } },
      }),
    ).not.toThrow();
  });

  it("does not throw when the adapter omits clientWritableUserFields", () => {
    const client = defineConfig({ access: rolesAccess, authCollections: [usersWithRoles] as never });
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: makeMockAuthAdapter([usersWithRoles] as never) } },
      }),
    ).not.toThrow();
  });

  it("does not throw when the adapter's user collection differs from access.userCollectionSlug", () => {
    const client = defineConfig({ access: rolesAccess, authCollections: [usersWithRoles] as never });
    const differentUserCollectionAdapter = {
      name: "mock-auth",
      collections: [usersWithRoles] as never,
      userCollection: "accounts",
      clientWritableUserFields: ["roles"],
    } as unknown as VexAuthAdapter;
    expect(() =>
      defineServerConfig({
        config: client,
        server: { auth: { adapter: differentUserCollectionAdapter } },
      }),
    ).not.toThrow();
  });
});

describe("defineServerConfig — telemetry", () => {
  it("defaults to enabled with hideLogs false when telemetry is omitted", () => {
    const server = defineServerConfig({ config: defineConfig() });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: false });
  });

  it("disables telemetry entirely for telemetry: false", () => {
    const server = defineServerConfig({ config: defineConfig(), server: { telemetry: false } });
    expect(server.telemetry).toEqual({ enabled: false, hideLogs: false });
  });

  it("passes through an explicit hideLogs: true while staying enabled", () => {
    const server = defineServerConfig({
      config: defineConfig(),
      server: { telemetry: { hideLogs: true } },
    });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: true });
  });

  it("resolves hideLogs: false when the group is present but hideLogs is omitted", () => {
    const server = defineServerConfig({
      config: defineConfig(),
      server: { telemetry: {} },
    });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: false });
  });
});
