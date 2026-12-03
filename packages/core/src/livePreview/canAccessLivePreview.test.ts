import { describe, expect, it } from "vitest";

import { defineAccess } from "../access/config";
import { defineCollection } from "../collections";
import { defineConfig } from "../config";
import { text } from "../fields";
import { canAccessLivePreview } from "./canAccessLivePreview";

const posts = defineCollection({
  slug: "posts",
  fields: { title: text(), slug: text() },
  versions: { drafts: true },
  admin: { livePreview: { url: "/" } },
});
const notes = defineCollection({ slug: "notes", fields: { title: text() } });

const access = defineAccess({
  roles: ["editor", "reader", "guest"] as const,
  resources: [posts, notes],
  userCollectionSlug: "users",
  userRolesField: "roles",
  permissions: {
    editor: { posts: { read: true, readDrafts: true } },
    reader: { posts: { read: true } },
    guest: { notes: { read: true } },
  },
} as never);

const config = defineConfig({ collections: [posts, notes], access: access as never });

describe("canAccessLivePreview", () => {
  it("allows a caller who can read drafts of a previewable, versioned collection", () => {
    expect(canAccessLivePreview({ config, user: { _id: "u1", roles: "editor" } })).toBe(true);
  });

  it("denies read-only access to a versioned collection, since previews show drafts", () => {
    expect(canAccessLivePreview({ config, user: { _id: "u2", roles: "reader" } })).toBe(false);
  });

  it("denies a caller whose only access is to resources without live preview", () => {
    expect(canAccessLivePreview({ config, user: { _id: "u3", roles: "guest" } })).toBe(false);
    expect(canAccessLivePreview({ config, user: null })).toBe(false);
  });

  it("allows everyone when RBAC is off, and no one when nothing has live preview", () => {
    expect(canAccessLivePreview({ config: defineConfig({ collections: [posts] }), user: null })).toBe(true);
    expect(canAccessLivePreview({ config: defineConfig({ collections: [notes] }), user: null })).toBe(false);
  });
});
