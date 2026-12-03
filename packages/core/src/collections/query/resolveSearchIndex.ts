import type { VexConfig } from "../../config";
import { findCollectionConfig } from "../../db/documents";
import type { VexWhereNode } from "../../db/queryArgs";
import { getDataFields } from "../../fields";
import { resolveTitleSearchIndex } from "../validator";
import type { CollectionConfig } from "../types";

/**
 * A collection's search index, resolved from its field declarations —
 * `search`'s `searchField`/filter-field default source.
 */
export interface ResolvedSearchIndexConfig {
  /** The field key the index is built on. */
  searchField: string;
  /** Fields the index accepts as in-index equality filters. */
  filterFields: readonly string[];
}

/**
 * Resolves a collection's search index by name — the field key it is built
 * on (`searchField`) and the fields it accepts as in-index equality
 * filters (`filterFields`) — from the collection's own field declarations,
 * the same source `collectionConfigToVexSchema` reads to generate the
 * Convex `.searchIndex(...)` call.
 *
 * Checked in two steps: first every data field's own `searchIndex` (`text`,
 * `textarea`, `email` — see {@link FieldSearchIndex}), matched by name; then,
 * only when nothing matched, the collection's auto-generated `useAsTitle`
 * index (`resolveTitleSearchIndex`, generated for relationship/upload
 * pickers), which always has `filterFields: []`.
 *
 * @param props - Input props.
 * @param props.config - The resolved `VexConfig`; `undefined` resolves
 *   nothing (the permissive fallback every other `where`/index helper here
 *   takes when a caller has no config handy).
 * @param props.collection - The collection slug being searched.
 * @param props.searchIndexName - The `.searchIndex()` name to resolve.
 * @returns The resolved index, or `undefined` when `collection` is unknown
 *   or no declared index — field-level or the auto-generated title index —
 *   carries this name.
 */
export function resolveSearchIndexConfig(props: {
  config?: VexConfig;
  collection: string;
  searchIndexName: string;
}): ResolvedSearchIndexConfig | undefined {
  const collectionConfig = findCollectionConfig({ config: props.config, slug: props.collection });
  if (collectionConfig === undefined) return undefined;
  for (const [fieldKey, field] of Object.entries(getDataFields({ fields: collectionConfig.fields }))) {
    if ("searchIndex" in field && field.searchIndex !== undefined && field.searchIndex.name === props.searchIndexName) {
      return { searchField: fieldKey, filterFields: field.searchIndex.filterFields };
    }
  }
  const titleIndex = resolveTitleSearchIndex({ collection: collectionConfig as CollectionConfig });
  if (titleIndex !== undefined && titleIndex.indexName === props.searchIndexName) {
    return { searchField: titleIndex.searchField, filterFields: [] };
  }
  return undefined;
}

/** One equality `search`'s compiled search filter applies via `q.eq(field, value)`, inside the index. */
export interface SearchIndexEquality {
  /** The filter field's name — one of the index's declared `filterFields`. */
  field: string;
  /** The value to compare it against. */
  value: unknown;
}

/** {@link splitSearchFilterFields}'s result. */
export interface SplitSearchFilterFieldsResult<S extends string = string> {
  /** Top-level `where` equalities on a declared filter field, to apply with `q.eq(...)` inside the search index chain. */
  indexFilters: SearchIndexEquality[];
  /** `where`, minus the parts `indexFilters` already covers; `undefined` when fully consumed or `where` was absent. */
  remainder?: VexWhereNode<S>;
}

/**
 * Splits a `where` tree's top-level, AND-combined equality predicates into
 * the subset a search index's declared `filterFields` can absorb (compiled
 * into the search filter chain, `q.search(field, text).eq(...)`) and
 * everything else, which stays a post-`.filter()` predicate.
 *
 * Only `eq` conditions in `where`'s TOP-LEVEL `and` part (or a single
 * unwrapped condition, treated as one) are eligible — an `or` group, a
 * `not`, a nested `and`, or a non-`eq` comparison can never be pushed,
 * matching {@link resolveQueryIndex}'s own pushdown-eligibility rule for
 * `find`'s index-range equalities.
 *
 * Pure and config-independent: `search` calls this only when it is about
 * to run a real `withSearchIndex` query (a non-empty `query` text) —
 * `filterFields` is otherwise irrelevant, since an empty `query` never
 * touches the search index at all and the WHOLE `where` must stay in
 * `.filter()` unchanged.
 *
 * @param props - Input props.
 * @param props.where - The caller's plain `where`, already normalized; `undefined` passes through.
 * @param props.filterFields - The search index's declared `filterFields` (from {@link resolveSearchIndexConfig}).
 * @returns `indexFilters` (possibly empty) and the `remainder` to compile into `.filter()`.
 */
export function splitSearchFilterFields<S extends string = string>(props: {
  where?: VexWhereNode<S>;
  filterFields: readonly string[];
}): SplitSearchFilterFieldsResult<S> {
  if (props.where === undefined || props.filterFields.length === 0) {
    return { indexFilters: [], remainder: props.where };
  }
  const filterFieldSet = new Set(props.filterFields);
  const parts: VexWhereNode<S>[] = "and" in props.where ? [...props.where.and] : [props.where];
  const indexFilters: SearchIndexEquality[] = [];
  const remainingParts: VexWhereNode<S>[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (
      "field" in part &&
      part.op === "eq" &&
      part.value !== undefined &&
      filterFieldSet.has(part.field as string) &&
      !seen.has(part.field as string)
    ) {
      seen.add(part.field as string);
      indexFilters.push({ field: part.field as string, value: part.value });
    } else {
      remainingParts.push(part);
    }
  }
  const remainder: VexWhereNode<S> | undefined =
    remainingParts.length === 0
      ? undefined
      : remainingParts.length === 1
        ? remainingParts[0]
        : ({ and: remainingParts } as VexWhereNode<S>);
  return { indexFilters, remainder };
}
