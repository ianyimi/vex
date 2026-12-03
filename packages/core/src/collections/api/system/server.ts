import type {
  DocumentByName,
  GenericDataModel,
  GenericIndexFields,
  GenericMutationCtx,
  GenericQueryCtx,
  IndexNames,
  IndexRange,
  IndexRangeBuilder,
  NamedTableInfo,
  SystemDataModel,
  SystemTableNames,
} from "convex/server";
import type { GenericId } from "convex/values";

/**
 * Server-side args for `system.get`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam Table - The system table name (`"_storage"` or `"_scheduled_functions"`).
 */
export interface SystemGetServerArgs<DataModel extends GenericDataModel, Table extends SystemTableNames> {
  /** Convex query or mutation context. */
  ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;
  /** The system table to read — `"_storage"` or `"_scheduled_functions"`. */
  table: Table;
  /** The document's own `Id<Table>`. */
  id: GenericId<Table>;
}

/**
 * Reads one row of a Convex system table (`_storage` file metadata,
 * `_scheduled_functions` scheduled-function state) by id — a thin,
 * read-only wrapper around `ctx.db.system.get`. Server-side only.
 *
 * There is no access layer here: callers (admin-only server code) are
 * responsible for gating who may call `system.get`/`system.find` — unlike
 * every collection op, there is no `VexConfig.access` resource for a
 * system table to check against.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam Table - The system table name.
 * @param args - `{ ctx, table, id }`.
 * @returns The row, or `null` when no document exists for `id`.
 * @example
 * ```ts
 * import { system } from "@vexcms/core/server";
 *
 * const file = await system.get({ ctx, table: "_storage", id: storageId });
 * // file?.sha256, file?.size, file?.contentType
 * ```
 */
export async function get<DataModel extends GenericDataModel, Table extends SystemTableNames>(
  args: SystemGetServerArgs<DataModel, Table>,
): Promise<DocumentByName<SystemDataModel, Table> | null> {
  return args.ctx.db.system.get(args.table, args.id);
}

/**
 * Server-side args for `system.find`.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @typeParam Table - The system table name.
 * @typeParam IndexName - The chosen index name, inferred from `withIndex.name`.
 */
export interface SystemFindServerArgs<
  DataModel extends GenericDataModel,
  Table extends SystemTableNames,
  IndexName extends IndexNames<NamedTableInfo<SystemDataModel, Table>> = IndexNames<
    NamedTableInfo<SystemDataModel, Table>
  >,
> {
  /** Convex query or mutation context. */
  ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;
  /** The system table to read — `"_storage"` or `"_scheduled_functions"`. */
  table: Table;
  /**
   * Queries by one of the system indexes Convex declares on `Table` in its
   * own `SystemDataModel` — every system table only has the two indexes
   * every Convex table gets automatically (`by_creation_time`, `by_id`);
   * neither `_storage` nor `_scheduled_functions` declares a custom one.
   */
  withIndex?: {
    name: IndexName;
    range?: (q: IndexRangeBuilder<DocumentByName<SystemDataModel, Table>, GenericIndexFields>) => IndexRange;
  };
  /** Result order. Convex default is ascending (insertion order). */
  order?: "asc" | "desc";
}

// Overload 1: no `first`/`unique` — the default, every matching row (optionally capped by `limit`).
export async function find<
  DataModel extends GenericDataModel,
  Table extends SystemTableNames,
  const IndexName extends IndexNames<NamedTableInfo<SystemDataModel, Table>> = IndexNames<
    NamedTableInfo<SystemDataModel, Table>
  >,
>(
  args: SystemFindServerArgs<DataModel, Table, IndexName> & {
    limit?: number;
    first?: false;
    unique?: false;
  },
): Promise<DocumentByName<SystemDataModel, Table>[]>;

// Overload 2: `first: true` — the first matching row, or `null`.
export async function find<
  DataModel extends GenericDataModel,
  Table extends SystemTableNames,
  const IndexName extends IndexNames<NamedTableInfo<SystemDataModel, Table>> = IndexNames<
    NamedTableInfo<SystemDataModel, Table>
  >,
>(
  args: SystemFindServerArgs<DataModel, Table, IndexName> & { first: true },
): Promise<DocumentByName<SystemDataModel, Table> | null>;

// Overload 3: `unique: true` — the single matching row, or `null`; throws if more than one matches.
export async function find<
  DataModel extends GenericDataModel,
  Table extends SystemTableNames,
  const IndexName extends IndexNames<NamedTableInfo<SystemDataModel, Table>> = IndexNames<
    NamedTableInfo<SystemDataModel, Table>
  >,
>(
  args: SystemFindServerArgs<DataModel, Table, IndexName> & { unique: true },
): Promise<DocumentByName<SystemDataModel, Table> | null>;

/**
 * Queries a Convex system table (`_storage`, `_scheduled_functions`) — a
 * thin, read-only wrapper around `ctx.db.system.query`. Server-side only.
 *
 * Minimal on purpose: `withIndex` over one of the table's own system
 * indexes, `order`, `limit` (`.take(n)`), and `first`/`unique` — the cheap
 * Convex query terminators. `limit: 0` means "return everything" — the
 * same `0 = all` convention collection `find` uses — not an empty page.
 * No `where`, `populate`, pagination, or access layer; see {@link get} for
 * the access-layer note.
 *
 * @typeParam DataModel - Convex data model (inferred from `args.ctx`).
 * @typeParam Table - The system table name.
 * @typeParam IndexName - The chosen index name, inferred from `withIndex.name`.
 * @param args - `{ ctx, table, withIndex?, order?, limit?, first?, unique? }`.
 * @returns Every matching row (optionally capped by `limit`), or a single
 *   row (`first`/`unique`) — see the overloads.
 * @throws Whatever Convex's own `.unique()` throws when `unique: true` matches more than one row.
 * @example
 * ```ts
 * import { system } from "@vexcms/core/server";
 *
 * const scheduled = await system.find({
 *   ctx,
 *   table: "_scheduled_functions",
 *   order: "desc",
 *   limit: 20,
 * });
 * ```
 */
export async function find<
  DataModel extends GenericDataModel,
  Table extends SystemTableNames,
  const IndexName extends IndexNames<NamedTableInfo<SystemDataModel, Table>> = IndexNames<
    NamedTableInfo<SystemDataModel, Table>
  >,
>(
  args: SystemFindServerArgs<DataModel, Table, IndexName> & {
    limit?: number;
    first?: boolean;
    unique?: boolean;
  },
): Promise<DocumentByName<SystemDataModel, Table>[] | DocumentByName<SystemDataModel, Table> | null> {
  const base = args.ctx.db.system.query(args.table);
  const indexed = args.withIndex ? base.withIndex(args.withIndex.name, args.withIndex.range as never) : base;
  const ordered = args.order ? indexed.order(args.order) : indexed;
  if (args.unique) return ordered.unique();
  if (args.first) return ordered.first();
  if (args.limit !== undefined && args.limit > 0) return ordered.take(args.limit);
  return ordered.collect();
}
