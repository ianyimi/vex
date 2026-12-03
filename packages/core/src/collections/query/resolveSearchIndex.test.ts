import { describe, expect, test } from "vitest";

import type { VexConfig } from "../../config";
import type { VexWhereNode } from "../../db/queryArgs";
import { defineCollection, text, checkbox } from "../../index";
import { resolveSearchIndexConfig, splitSearchFilterFields } from "./resolveSearchIndex";

describe("resolveSearchIndexConfig", () => {
  test("resolves searchField + filterFields from a field's own declared searchIndex", () => {
    const posts = defineCollection({
      slug: "posts",
      fields: {
        title: text({ searchIndex: { name: "search_title", filterFields: ["featured", "author"] } }),
        featured: checkbox(),
      },
    });
    const config = { collections: [posts] } as unknown as VexConfig;
    expect(
      resolveSearchIndexConfig({ config, collection: "posts", searchIndexName: "search_title" }),
    ).toEqual({ searchField: "title", filterFields: ["featured", "author"] });
  });

  test("falls back to the auto-generated useAsTitle index with empty filterFields", () => {
    const authors = defineCollection({
      slug: "authors",
      fields: { name: text() },
      admin: { useAsTitle: "name" },
    });
    const posts = defineCollection({
      slug: "posts",
      fields: { name: text() },
    });
    const config = { collections: [authors, posts] } as unknown as VexConfig;
    expect(
      resolveSearchIndexConfig({ config, collection: "authors", searchIndexName: "search_name" }),
    ).toEqual({ searchField: "name", filterFields: [] });
  });

  test("returns undefined when no field or title index declares the name", () => {
    const posts = defineCollection({ slug: "posts", fields: { title: text() } });
    const config = { collections: [posts] } as unknown as VexConfig;
    expect(
      resolveSearchIndexConfig({ config, collection: "posts", searchIndexName: "search_missing" }),
    ).toBeUndefined();
  });

  test("returns undefined when the collection is unknown or config is absent", () => {
    expect(resolveSearchIndexConfig({ collection: "posts", searchIndexName: "search_title" })).toBeUndefined();
    const config = { collections: [] } as unknown as VexConfig;
    expect(
      resolveSearchIndexConfig({ config, collection: "posts", searchIndexName: "search_title" }),
    ).toBeUndefined();
  });
});

describe("splitSearchFilterFields", () => {
  test("pulls a top-level eq on a declared filter field out of `where`", () => {
    const { indexFilters, remainder } = splitSearchFilterFields({
      where: { and: [{ field: "featured", op: "eq", value: true }, { field: "author", op: "eq", value: "a1" }] },
      filterFields: ["featured"],
    });
    expect(indexFilters).toEqual([{ field: "featured", value: true }]);
    expect(remainder).toEqual({ field: "author", op: "eq", value: "a1" });
  });

  test("a single unwrapped eq on a filter field is fully consumed, leaving no remainder", () => {
    const { indexFilters, remainder } = splitSearchFilterFields({
      where: { field: "featured", op: "eq", value: true },
      filterFields: ["featured"],
    });
    expect(indexFilters).toEqual([{ field: "featured", value: true }]);
    expect(remainder).toBeUndefined();
  });

  test("leaves an `or`, a `not`, a nested `and`, and a non-eq comparison in the remainder untouched", () => {
    const where: VexWhereNode<string> = {
      and: [
        { or: [{ field: "featured", op: "eq", value: true }, { field: "featured", op: "eq", value: false }] },
        { not: { field: "author", op: "eq", value: "a1" } },
        { field: "score", op: "gt", value: 5 },
      ],
    };
    const { indexFilters, remainder } = splitSearchFilterFields({
      where,
      filterFields: ["featured", "score"],
    });
    expect(indexFilters).toEqual([]);
    expect(remainder).toEqual(where);
  });

  test("never pulls out a field that isn't declared as a filter field", () => {
    const { indexFilters, remainder } = splitSearchFilterFields({
      where: { field: "author", op: "eq", value: "a1" },
      filterFields: ["featured"],
    });
    expect(indexFilters).toEqual([]);
    expect(remainder).toEqual({ field: "author", op: "eq", value: "a1" });
  });

  test("passes `where` through untouched when there are no declared filterFields", () => {
    const where = { field: "featured", op: "eq" as const, value: true };
    expect(splitSearchFilterFields({ where, filterFields: [] })).toEqual({ indexFilters: [], remainder: where });
  });

  test("passes an absent `where` through untouched", () => {
    expect(splitSearchFilterFields({ filterFields: ["featured"] })).toEqual({ indexFilters: [], remainder: undefined });
  });

  test("only the first eq per field is taken; a later duplicate stays in the remainder", () => {
    const { indexFilters, remainder } = splitSearchFilterFields({
      where: { and: [{ field: "featured", op: "eq", value: true }, { field: "featured", op: "eq", value: false }] },
      filterFields: ["featured"],
    });
    expect(indexFilters).toEqual([{ field: "featured", value: true }]);
    expect(remainder).toEqual({ field: "featured", op: "eq", value: false });
  });
});
