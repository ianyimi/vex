import { describe, expect, it } from "vitest";

import type { AdminField, CommitTsField, NumberField } from "../fields";
import { defineCollection, number, text } from "../index";
import { beforeChangeHook } from "./hooks";

describe("defineCollection — updatedAt injection", () => {
  it("injects an optional updatedAt commitTs field by default", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    const field = posts.fields.updatedAt as CommitTsField | undefined;
    expect(field).toBeDefined();
    expect(field?.type).toBe("commitTs");
    expect(field?.required).toBe(false);
    expect(field?.on).toBe("save");
  });

  it("marks the injected field read-only so the form cannot edit it", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.fields.updatedAt?.admin.readOnly).toBe(true);
    expect(posts.fields.updatedAt?.admin.position).toBe("sidebar");
  });

  it("resolves the injected field's admin format and read-only default", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    const field = posts.fields.updatedAt as CommitTsField | undefined;
    expect(field?.admin.format).toBe("datetime");
    expect(field?.admin.readOnly).toBe(true);
  });

  it("omits updatedAt when timestamps: false", () => {
    const log = defineCollection({
      slug: "log",
      fields: { message: text({ required: true }) },
      timestamps: false,
    });
    expect(log.fields.updatedAt).toBeUndefined();
  });

  it("injects into a collection declaring no fields at all", () => {
    const empty = defineCollection({ slug: "empty", fields: {} });
    expect(empty.fields.updatedAt).toBeDefined();
  });

  it("stamps the injected field's meta.collectionSlug like every other field", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.fields.updatedAt?.meta).toMatchObject({ collectionSlug: "posts" });
  });

  it("throws at runtime when a user field is literally named updatedAt", () => {
    const fields: Record<string, AdminField> = { updatedAt: text({ label: "Updated At" }) };
    expect(() => defineCollection({ slug: "posts", fields })).toThrow(/reserved/);
  });

  it("never mutates the caller's fields object, so one input can be reused", () => {
    const fields = { title: text({ required: true }) };
    defineCollection({ slug: "posts", fields });
    expect("updatedAt" in fields).toBe(false);
    // A second call against the same input must behave identically, not throw
    // a reserved-key error from the first call's injection.
    expect(defineCollection({ slug: "pages", fields }).fields.updatedAt).toBeDefined();
  });

  it("lets a field's compound index list the injected updatedAt", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { slug: text({ index: { name: "by_slug_updatedAt", additionalFields: ["updatedAt"] } }) },
      }),
    ).not.toThrow();
  });

  it("still rejects updatedAt in additionalFields when timestamps: false", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        timestamps: false,
        fields: { slug: text({ index: { name: "by_slug_updatedAt", additionalFields: ["updatedAt"] } }) },
      }),
    ).toThrow(/updatedAt/);
  });
});

describe("defineCollection — versions defaults", () => {
  it("defaults versions.drafts to false, versions.autosave to disabled, and versions.cascadeDelete to true when versions is omitted", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.versions).toEqual({
      drafts: false,
      defaultStatus: "draft",
      autosave: { enabled: false, debounceMs: 1000 },
      cascadeDelete: true,
    });
  });

  it("resolves versions.drafts: true when declared, defaulting autosave to disabled and cascadeDelete to true", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true },
    });
    expect(posts.versions).toEqual({
      drafts: true,
      defaultStatus: "draft",
      autosave: { enabled: false, debounceMs: 1000 },
      cascadeDelete: true,
    });
  });

  it("enables autosave alongside drafts, defaulting debounceMs when omitted", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true, autosave: { enabled: true } },
    });
    expect(posts.versions).toEqual({
      drafts: true,
      defaultStatus: "draft",
      autosave: { enabled: true, debounceMs: 1000 },
      cascadeDelete: true,
    });
  });

  it("honors an explicit autosave.debounceMs override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true, autosave: { enabled: true, debounceMs: 250 } },
    });
    expect(posts.versions.autosave).toEqual({ enabled: true, debounceMs: 250 });
  });

  it("honors an explicit cascadeDelete: false override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true, cascadeDelete: false },
    });
    expect(posts.versions).toEqual({
      drafts: true,
      defaultStatus: "draft",
      autosave: { enabled: false, debounceMs: 1000 },
      cascadeDelete: false,
    });
  });

  it("honors an explicit defaultStatus: 'published' override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true, defaultStatus: "published" },
    });
    expect(posts.versions.defaultStatus).toBe("published");
  });
});

describe("defineCollection — reserved versioning field keys", () => {
  it("throws at runtime when a user field is literally named vex_status", () => {
    const fields: Record<string, AdminField> = {
      vex_status: text({ label: "Status" }),
    };
    expect(() => defineCollection({ slug: "posts", fields })).toThrow(/reserved/);
  });

  it("throws at runtime when a user field is literally named vex_publishedAt", () => {
    const fields: Record<string, AdminField> = {
      vex_publishedAt: text({ label: "Published At" }),
    };
    expect(() => defineCollection({ slug: "posts", fields })).toThrow(/reserved/);
  });

  it("throws at runtime when a user field is literally named vex_publishedId", () => {
    const fields: Record<string, AdminField> = {
      vex_publishedId: text({ label: "Published Id" }),
    };
    expect(() => defineCollection({ slug: "posts", fields })).toThrow(/reserved/);
  });

  it("is a compile-time error to declare a field literally named vex_status", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        // @ts-expect-error — vex_status is reserved; defineCollection injects it
        fields: { vex_status: text({ label: "Status" }) },
      }),
    ).toThrow(/reserved/);
  });
});

describe("defineCollection — auth-owned collections are skipped", () => {
  // `betterAuthAdapter` marks every auth table except `user` with
  // `meta.protected`. vexcms's `create`/`update` never write those rows, so a
  // column here would appear in the schema and generated types for a value
  // nothing ever populates.
  it("does not inject into a meta.protected collection", () => {
    const jwks = defineCollection({
      slug: "jwks",
      fields: { publicKey: text({ required: true }) },
      meta: { protected: true },
    });
    expect(jwks.fields.updatedAt).toBeUndefined();
  });

  it("still injects into an unprotected collection with other meta", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      meta: { icon: "File" },
    });
    expect(posts.fields.updatedAt).toBeDefined();
  });
});

describe("defineCollection — an already-declared updatedAt is left alone", () => {
  // Mirrors how `betterAuthAdapter` calls `defineCollection`: a `fields` object
  // typed as a widened `Record<string, AdminField>` (not a field literal),
  // already carrying its OWN locked `updatedAt` from the auth table's real
  // schema attribute. Injecting over it would clobber a field the external
  // system owns.
  const lockedUpdatedAt = number({
    admin: { readOnly: true },
    meta: { locked: true },
    required: false,
  });
  const authFields: Record<string, AdminField> = {
    email: text({ required: true }),
    updatedAt: lockedUpdatedAt,
  };

  it("preserves the declared field's own settings rather than replacing it", () => {
    const user = defineCollection({ slug: "user", fields: authFields });
    const updatedAt = user.fields.updatedAt as NumberField | undefined;
    // Fields are cloned by meta stamping, so this asserts the surviving
    // contract rather than reference identity: `locked` is what keeps the
    // write paths from stamping over the auth adapter's value.
    expect(updatedAt?.meta).toMatchObject({ collectionSlug: "user", locked: true });
    expect(updatedAt?.defaultValue).toBe(lockedUpdatedAt.defaultValue);
  });

  it("does not throw for the widened-Record caller shape", () => {
    expect(() => defineCollection({ slug: "user", fields: authFields })).not.toThrow();
  });
});

describe("defineCollection — label derivation (CORE-LABEL-1)", () => {
  // `singular` is derived by singularizing the slug before title-casing it;
  // `plural` is just the title-cased slug itself, since slugs are plural by
  // convention. `it.each` pins the exact strings so a regression back to
  // title-casing the raw slug for `singular` (dropping "Posts" instead of
  // "Post"), or reintroducing `plural()` at this call site (compounding
  // "Posts" into "Postses"), fails loudly.
  it.each([
    // regular
    ["posts", "Post", "Posts"],
    ["pages", "Page", "Pages"],
    // irregular
    ["people", "Person", "People"],
    ["children", "Child", "Children"],
    ["shelves", "Shelf", "Shelves"],
    // uncountable
    ["media", "Media", "Media"],
    ["news", "News", "News"],
    ["series", "Series", "Series"],
  ])("derives labels for slug %j when labels are omitted", (slug, singular, plural) => {
    const collection = defineCollection({ slug, fields: { title: text({ required: true }) } });
    expect(collection.labels).toEqual({ singular, plural });
  });

  it("passes explicitly-provided labels through verbatim, untouched by derivation", () => {
    const collection = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      labels: { singular: "Article", plural: "Articles" },
    });
    expect(collection.labels).toEqual({ singular: "Article", plural: "Articles" });
  });

  it("derives the omitted half when only one of singular/plural is provided", () => {
    const collection = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      labels: { singular: "Article" },
    });
    expect(collection.labels).toEqual({ singular: "Article", plural: "Posts" });
  });
});

describe("defineCollection — hooks", () => {
  it("defaults hooks to an empty object", () => {
    const posts = defineCollection({ slug: "posts", fields: { title: text() } });
    expect(posts.hooks).toEqual({});
  });

  it("passes through provided hooks unchanged", () => {
    const beforeChange = beforeChangeHook("posts", ({ doc }) => doc);
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text() },
      hooks: { beforeChange },
    });
    expect(posts.hooks.beforeChange).toBe(beforeChange);
  });
});

describe("defineCollection — draftStatus validation", () => {
  it("throws when a collection-level index declares draftStatus without versions.drafts: true", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        indexes: [{ name: "by_title", fields: ["title"], draftStatus: true } as never],
      }),
    ).toThrow(/draftStatus/);
  });

  it("throws when a field's index.draftStatus is set without versions.drafts: true", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { slug: text({ required: true, index: { name: "by_slug", draftStatus: true } }) },
      }),
    ).toThrow(/declares index\.draftStatus but versions\.drafts is not true/);
  });

  it("allows draftStatus on a collection-level index when versions.drafts: true", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      versions: { drafts: true },
      indexes: [{ name: "by_title", fields: ["title"], draftStatus: "both" }],
    });
    expect(posts.indexes?.[0]).toMatchObject({ name: "by_title", draftStatus: "both" });
  });

  it("allows index.draftStatus on a field's own index when versions.drafts: true", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { slug: text({ required: true, index: { name: "by_slug", draftStatus: true } }) },
      versions: { drafts: true },
    });
    expect(posts.fields.slug?.index).toEqual({ name: "by_slug", draftStatus: true });
  });
});

describe("defineCollection — admin.view field-slug typing", () => {
  it("rejects a searchFields entry that is not one of the collection's own fields", () => {
    // `validateSavedListViewConfig` also rejects "nope" at runtime (it has no
    // searchIndex) — this test only exercises the compile-time field-slug
    // rejection via @ts-expect-error, so the runtime throw is tolerated.
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        admin: {
          view: {
            // @ts-expect-error — "nope" is not a field slug on this collection
            searchFields: ["nope"],
          },
        },
      }),
    ).toThrow();
  });

  it("rejects an admin.view.sort.field that is not a field slug or _creationTime, and accepts _creationTime", () => {
    // `validateSavedListViewConfig` also rejects "nope" at runtime (it leads no
    // index) — this test only exercises the compile-time field-slug
    // rejection via @ts-expect-error, so the runtime throw is tolerated.
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        admin: {
          view: {
            // @ts-expect-error — "nope" is not a field slug or "_creationTime"
            sort: { field: "nope", order: "asc" },
          },
        },
      }),
    ).toThrow();
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        admin: { view: { sort: { field: "_creationTime", order: "asc" } } },
      }),
    ).not.toThrow();
  });

  it("rejects an admin.view.columns entry that is not one of the collection's own fields", () => {
    // `validateSavedListViewConfig` also rejects "nope" at runtime (unknown
    // column) — this test only exercises the compile-time field-slug
    // rejection below, so the runtime throw is tolerated.
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        admin: {
          view: {
            // @ts-expect-error — "nope" is not a field slug on this collection
            columns: ["nope"],
          },
        },
      }),
    ).toThrow();
  });

  it("defaults admin.view.state.pageSize to 10", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.view.state.pageSize).toBe(10);
  });

  it("accepts an explicit admin.view.pageSize override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: { view: { pageSize: 25 } },
    });
    expect(posts.admin.view.state.pageSize).toBe(25);
  });

  it("adds a custom pageSize to the default pageSizeOptions, sorted, for the default view and views that inherit them", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: { view: { pageSize: 20 }, views: [{ viewId: "v", name: "V", state: {} }] },
    });
    expect(posts.admin.view.state.pageSizeOptions).toEqual([10, 20, 25, 50, 100]);
    expect(posts.admin.views[0]?.state.pageSizeOptions).toEqual([10, 20, 25, 50, 100]);
  });

  it("uses explicit pageSizeOptions exactly as given — [] stays empty, a custom pageSize is not added", () => {
    const hidden = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: { view: { pageSize: 20, pageSizeOptions: [] } },
    });
    expect(hidden.admin.view.state.pageSizeOptions).toEqual([]);
    const explicit = defineCollection({
      slug: "articles",
      fields: { title: text({ required: true }) },
      admin: { view: { pageSize: 20, pageSizeOptions: [10, 50] } },
    });
    expect(explicit.admin.view.state.pageSizeOptions).toEqual([10, 50]);
  });

  it("defaults admin.hidden to false", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.hidden).toBe(false);
  });

  it("keeps an explicit admin.hidden: true", () => {
    const queue = defineCollection({
      slug: "jobQueue",
      fields: { title: text({ required: true }) },
      admin: { hidden: true },
    });
    expect(queue.admin.hidden).toBe(true);
  });

  it("defaults admin.view.state.searchField to admin.view.state.searchFields[0] when unset", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true, searchIndex: { name: "search_title", filterFields: [] } }) },
      admin: { view: { searchFields: ["title"] } },
    });
    expect(posts.admin.view.state.searchField).toBe("title");
  });

  it("leaves admin.view.state.searchField undefined when admin.view.state.searchFields is unset", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.view.state.searchField).toBeUndefined();
  });

  it("accepts an explicit admin.view.searchField override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: {
        title: text({ required: true, searchIndex: { name: "search_title", filterFields: [] } }),
        body: text({ required: true, searchIndex: { name: "search_body", filterFields: [] } }),
      },
      admin: { view: { searchFields: ["title", "body"], searchField: "body" } },
    });
    expect(posts.admin.view.state.searchField).toBe("body");
  });

  it("resolves admin.view.viewId to the fixed, reserved \"default\" id and name to \"All\" by default", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.view.viewId).toBe("default");
    expect(posts.admin.view.name).toBe("All");
  });

  it("accepts an explicit admin.view.name override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: { view: { name: "Everything" } },
    });
    expect(posts.admin.view.name).toBe("Everything");
  });

  it("defaults admin.views to an empty array", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.views).toEqual([]);
  });

  it("defaults admin.view.state.countLimit to 10000", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.view.state.countLimit).toBe(10000);
  });

  it("accepts an explicit admin.view.countLimit override", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: { view: { countLimit: 5000 } },
    });
    expect(posts.admin.view.state.countLimit).toBe(5000);
  });

  it("admin.views[n]'s own collection-wide settings fall back to admin.view's resolved value, then the global default", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: {
        view: { serverPageSize: 50 },
        views: [
          { viewId: "featured", name: "Featured", state: {} },
          { viewId: "custom", name: "Custom", state: { serverPageSize: 200 } },
        ],
      },
    });
    expect(posts.admin.views[0]?.state.serverPageSize).toBe(50);
    expect(posts.admin.views[0]?.state.pageSizeOptions).toEqual([10, 25, 50, 100]);
    expect(posts.admin.views[1]?.state.serverPageSize).toBe(200);
  });
});

describe("defineCollection — admin.components list-slot resolution (list-view-overhaul step 9)", () => {
  it("defaults every list.* slot to an empty array when admin.components is omitted", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
    });
    expect(posts.admin.components.headerActions).toEqual([]);
    expect(posts.admin.components.toolbar).toEqual([]);
    expect(posts.admin.components.filters).toEqual([]);
    expect(posts.admin.components.beforeTable).toEqual([]);
    expect(posts.admin.components.afterTable).toEqual([]);
    expect(posts.admin.components.rowActions).toEqual([]);
    expect(posts.admin.components.bulkActions).toEqual([]);
  });

  it("orders a collection's own list.row.actions contributions by order, ties broken by array position", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: {
        components: {
          rowActions: [
            { id: "acme.b", component: () => null, order: 10 },
            { id: "acme.a", component: () => null },
          ],
        },
      },
    });
    expect(posts.admin.components.rowActions.map((c) => c.id)).toEqual(["acme.a", "acme.b"]);
  });

  it("throws VexComponentConfigError on a duplicate id within one collection's own list.bulkActions", () => {
    expect(() =>
      defineCollection({
        slug: "posts",
        fields: { title: text({ required: true }) },
        admin: {
          components: {
            bulkActions: [
              { id: "acme.export", component: () => null },
              { id: "acme.export", component: () => null },
            ],
          },
        },
      }),
    ).toThrow();
  });

  it("keeps the collection-level edit.* components config alongside the resolved list.* slots", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: { title: text({ required: true }) },
      admin: {
        components: {
          edit: { header: { actions: [{ id: "acme.flag", component: () => null }] } },
        },
      },
    });
    expect(posts.admin.components.edit?.header?.actions?.[0]?.id).toBe("acme.flag");
    expect(posts.admin.components.headerActions).toEqual([]);
  });
});
