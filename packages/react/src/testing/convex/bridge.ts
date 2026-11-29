import {
  anyApi,
  getFunctionName,
  type FunctionReference,
  type GenericMutationCtx,
  type GenericSchema,
  type SchemaDefinition,
} from "convex/server";
import type { GenericId } from "convex/values";
import type { TestConvex } from "convex-test";
import { find, get, search } from "@vexcms/core/server";
import type { PaginationOptions, PaginationResult, VexConfig, VexWhere } from "@vexcms/core";

import schema, { type TestDataModel, type TestDoc } from "./schema";

/**
 * The instance `convexTest()` returns, generic over any schema. Named here
 * (rather than `ReturnType<typeof convexTest>`) because `convexTest`'s own
 * declared return type already is a named generic — `TestConvex<Schema>` —
 * so there is no reason to re-derive it structurally.
 */
export type ConvexTestInstance = TestConvex<SchemaDefinition<GenericSchema, boolean>>;

/**
 * A fake query handler runs inside `t.run()` against convex-test's mock
 * backend — the same execution path
 * `docs/standards/testing/convex-integration-testing.md` documents for
 * `@vexcms/core`'s own suite — rather than a registered Convex `query()`
 * function. This test kit ships no `convex/` function files at all (only
 * `schema.ts`), so `t.query()`/`t.mutation()` have nothing to resolve;
 * `createFakeConvexClient` bridges that gap by dispatching on the
 * function-name string `@convex-dev/react-query` already extracts.
 */
type FakeQueryHandler = (
  ctx: GenericMutationCtx<TestDataModel>,
  args: Record<string, unknown>,
) => Promise<unknown>;

/**
 * A fake mutation handler, same shape and same `t.run()` context as
 * {@link FakeQueryHandler} — writes go through `ctx.db` directly rather than
 * `@vexcms/core/server`'s `create`, which requires a resolved `VexConfig`
 * (for its access check) this data-shape kit deliberately does not stand up.
 */
type FakeMutationHandler = FakeQueryHandler;

/**
 * Media collection slugs this kit's `media` table backs. A media collection's
 * slug is a config-level name ("images"), not a table name, so the generic
 * `vex:*` handlers below resolve it to a table rather than passing it straight
 * through to `ctx.db`.
 */
const MEDIA_COLLECTION_SLUGS: ReadonlySet<string> = new Set(["images", "media"]);

/**
 * Resolves a call's `collection` argument to one of this schema's two tables:
 * a media collection slug reads/writes `media`, anything else `documents`.
 *
 * @param args - The Convex call's args, as received by a handler.
 * @returns The table the call operates on.
 */
function resolveTable(args: Record<string, unknown>): "documents" | "media" {
  const collection = args.collection ?? args.collectionSlug;
  return typeof collection === "string" && MEDIA_COLLECTION_SLUGS.has(collection)
    ? "media"
    : "documents";
}

/**
 * Function-name → handler lookup table. Keys are the exact string
 * `getFunctionName()` produces for a `"modulePath:exportName"` reference —
 * the same string `convexQuery()` embeds in its query key
 * (`getFunctionName(funcRef) as unknown as typeof funcRef`, see
 * `@convex-dev/react-query`'s `src/index.ts`) and the same string
 * `ConvexQueryClient.queryFn()` reads back out of that query key before
 * calling `this.convexClient.query(func, args)`. Extend this table — never
 * `createFakeConvexClient`'s signature, which is frozen across every step
 * that consumes it — when a later step needs another fake query.
 */
/**
 * Per-collection `admin.view.state` overrides the `"vex:find"` fake handler
 * folds into a minimal `VexConfig` it hands `find()`. Production `find`
 * resolves `admin.view.state.countLimit` from a server-held `VexConfig`, never
 * from the wire — this kit otherwise never builds a
 * `VexConfig` at all (see `FakeMutationHandler`'s own doc comment above),
 * so a test exercising config-driven server behavior (the count cap) sets
 * an entry here, keyed by table name, instead of mutating a client-side
 * `CollectionConfig` fixture the server never sees. Cleared by the test
 * that sets it once its assertions finish, since this kit has no
 * `afterEach` hook to do it automatically.
 */
export const fakeCollectionAdminViewOverrides: Record<string, { countLimit?: number }> = {};

/**
 * Builds the minimal `VexConfig` every raw `find`/`search`/`get` call now
 * requires (`config` is a required argument — see `@vexcms/core`'s
 * `GenericQueryServerParams`), folding in a per-collection
 * {@link fakeCollectionAdminViewOverrides} entry when one is set.
 */
const FAKE_COLLECTION_FIELDS: Record<"documents" | "media", Record<string, { type: string }>> = {
  documents: {
    status: { type: "text" },
    title: { type: "text" },
    related: { type: "relationship" },
    viewCount: { type: "number" },
  },
  media: {
    adapter: { type: "text" },
    alt: { type: "text" },
    collectionSlug: { type: "text" },
    deleted: { type: "checkbox" },
    filename: { type: "text" },
    mimeType: { type: "text" },
    size: { type: "number" },
    src: { type: "text" },
    storageId: { type: "text" },
    width: { type: "number" },
    height: { type: "number" },
  },
};

function buildFakeConfig(collection: "documents" | "media"): VexConfig {
  const adminViewOverride = fakeCollectionAdminViewOverrides[collection];
  return {
    collections: [
      {
        slug: collection,
        fields: FAKE_COLLECTION_FIELDS[collection],
        admin: adminViewOverride ? { view: { state: adminViewOverride } } : {},
      },
    ],
  } as unknown as VexConfig;
}
const QUERY_HANDLERS: Record<string, FakeQueryHandler> = {
  "documents:list": async (ctx) => ctx.db.query("documents").collect(),
  "vex:search": async (ctx, args) => {
    const paginationOpts = args.paginationOpts as PaginationOptions | undefined;
    const collection = resolveTable(args);
    const config = buildFakeConfig(collection);
    const where = args.where as VexWhere<"documents" | "media"> | undefined;
    const drafts = args.drafts as boolean | undefined;
    const query = args.query as string;
    const searchIndexName = args.searchIndexName as string;
    const searchField = args.searchField as string;
    return paginationOpts
      ? search({ ctx, config, collection, query, searchIndexName, searchField, where, drafts, paginationOpts })
      : search({ ctx, config, collection, query, searchIndexName, searchField, where, drafts });
  },
  "vex:get": async (ctx, args) => {
    const collection = resolveTable(args);
    return get({ ctx, config: buildFakeConfig(collection), id: args.id as GenericId<"documents">, collection });
  },
  // No `vex_globals` table exists in this test schema (every current fixture tests a
  // global either via `initialData` — never calling this at all, since `initialData`
  // seeds the cache before `queryFn` would ever run — or specifically tests the "never
  // saved yet" state) — `getGlobal`'s own real contract is "`null` if not yet saved"
  // (`globals/api/get/server.ts`), so this mirrors that exactly rather than needing a
  // schema change. A caller that DOES seed a `vex_globals`-backed row would need a real
  // table + lookup here instead — none does yet.
  "vex/globals:get": async () => null,
  // No `vex_views` table exists in this test schema either — `listViews`'s real
  // implementation (`collections/api/listViews/server.ts`) queries `vex_views` by
  // `by_collection`/`by_collection_org`, neither of which this schema defines. Every
  // caller reading shared views (`useSavedListViews`'s own `listViews({ collection })` query)
  // needs SOME resolution here — without a registered handler this threw
  // "no fake query handler registered for 'vex:listViews'" as an UNCAUGHT error with no
  // error boundary around that Suspense boundary (prior to adding `QueryErrorBoundary`
  // wiring), which surfaced as either a crashed render or — combined with React's Suspense
  // retry/reconciliation around a rejected-but-never-resolved thrown promise — a hang in
  // `act()`'s flush loop in several test files (`CollectionListView.columnsSync.test.tsx`,
  // `ListViewPeek.test.tsx`, `testing/viewSuite.ts`, 2026-10-31 investigation). `[]` (no shared
  // views) matches the real function's own "denied/no rows" contract — the safe default any
  // caller without a `vex_views`-backed fixture should see; a caller that DOES need to
  // test real shared-view rows would need a schema change to add that table first.
  "vex:listViews": async () => [],
  "vex:find": async (ctx, args) => {
    const paginationOpts = args.paginationOpts as PaginationOptions | undefined;
    const collection = resolveTable(args);
    const where = args.where as VexWhere<"documents" | "media"> | undefined;
    const config = buildFakeConfig(collection);
    return paginationOpts
      ? find({ ctx, collection, paginationOpts, where, config })
      : find({ ctx, collection, where, config });
  },
  // The unpublish confirmation dialog loads the version timeline to say which
  // version will be promoted; an empty list reads as "none" (go offline).
  "vex/versions:listVersions": async (ctx, args) => {
    const documentId = (args.id ?? args.global) as string;
    const rows = await ctx.db.query("vex_versions").collect();
    return rows
      .filter((row) => row.documentId === documentId)
      .sort((a, b) => (b.version as number) - (a.version as number))
      .map((row) => ({
        version: row.version,
        status: row.status,
        createdAt: row._creationTime,
        createdBy: row.createdBy ?? null,
        publishedAt: row.publishedAt ?? null,
        parentVersion: row.parentVersion ?? null,
        restoredFrom: row.restoredFrom ?? null,
      }));
  },
};

/**
 * Function-name → handler lookup table for mutations, the write-side
 * counterpart of {@link QUERY_HANDLERS}. `ConvexReactClient.mutation(func,
 * args)` is what `useConvexMutation` (and therefore `useVexMutation`) calls,
 * so a component that writes runs its real mutation path against convex-test
 * data here instead of a spy — assertions read the written row back out of the
 * table (see `schema.ts`'s `readTable`).
 */
const MUTATION_HANDLERS: Record<string, FakeMutationHandler> = {
  "vex:create": async (ctx, args) =>
    ctx.db.insert(resolveTable(args), args.data as Record<string, never>),
  "vex/media:createMediaDocument": async (ctx, args) =>
    ctx.db.insert("media", {
      adapter: args.adapter as string,
      alt: (args.alt as string | undefined) ?? "",
      collectionSlug: args.collectionSlug as string,
      deleted: false,
      filename: args.filename as string,
      mimeType: args.mimeType as string,
      size: args.size as number,
      storageId: args.storageId as string,
      ...(args.width !== undefined ? { width: args.width as number } : {}),
      ...(args.height !== undefined ? { height: args.height as number } : {}),
    }),
  // Mints a fixed stand-in for a signed upload URL: no adapter in this kit
  // ever fetches it, the URL is only handed to the caller-supplied
  // `storage.clientUploads` upload function.
  "vex/media:generateUploadUrl": async () => ({ url: "https://example.com/fake-upload-url" }),
};

/**
 * `documents:list`'s function reference, typed for `convexQuery()` call
 * sites. Built the same way `@vexcms/core`'s own `vexConvexApi` builds
 * references without generated codegen (`packages/core/src/api/convex.ts`):
 * `anyApi.<module>.<export>` cast to the exact `FunctionReference` shape.
 * `anyApi` is a `Proxy` that manufactures a `"module:export"` name for any
 * property path without a real registered Convex function behind it — this
 * name only ever gets resolved back through `QUERY_HANDLERS` above, never
 * against a real backend.
 */
export const documentsListQuery = anyApi.documents.list as FunctionReference<
  "query",
  "public",
  Record<string, never>,
  TestDoc<"documents">[]
>;

/**
 * `vexConvexApi.findPaginated`'s function reference, typed for direct
 * `convexQuery()` call sites against this test kit's `documents` table.
 * Built from `anyApi.vex.find` — the exact same underlying reference
 * `vexConvexApi.findPaginated` casts in `packages/core/src/api/convex.ts`,
 * since one registered Convex `find` query serves both the array and
 * paginated shapes (overloaded server-side on `paginationOpts`). Its
 * `getFunctionName()` output is therefore `"vex:find"`, identical to
 * `vexConvexApi.find`'s — see the `"vex:find"` entry above, which now
 * forwards `paginationOpts` when present.
 */
export const findPaginatedQuery = anyApi.vex.find as FunctionReference<
  "query",
  "public",
  { paginationOpts: PaginationOptions },
  PaginationResult<TestDoc<"documents">>
>;

/**
 * Adapts a `convex-test` instance into the minimal `ConvexReactClient` shape
 * `ConvexQueryClient` needs at runtime: `.query(func, args)` for `queryFn`'s
 * one-shot fetch (what actually resolves `useQuery`'s `data`), and
 * `.watchQuery(func, args, opts)` for the `QueryCache` subscription
 * `ConvexQueryClient` sets up on every `"added"` cache event once it's
 * `.connect()`-ed to a `QueryClient`. Cast the result to `ConvexReactClient`
 * at the call site.
 *
 * `watchQuery` is a no-op stub: it never pushes a live update. Real-time
 * subscription updates are the one behavior this bridge does not attempt —
 * `queryFn`'s one-shot fetch is what this spike proves resolves real data;
 * nothing in this test kit asserts an update arriving *after* the initial
 * render. A future step that needs live-update assertions must replace this
 * stub with one that actually re-queries and calls `onUpdate`.
 *
 * `.connectionState()` always reports an open, idle socket and
 * `.subscribeToConnectionState()` never fires, so the admin top bar's
 * connection pill renders "Connected".
 *
 * `.mutation(func, args)` dispatches through {@link MUTATION_HANDLERS}, so a
 * component's real write path (`useVexMutation` → `useConvexMutation` →
 * `client.mutation`) lands in convex-test's tables and can be asserted by
 * reading the row back.
 *
 * @param t - The `convexTest()` instance to dispatch fake queries against.
 * @returns A `ConvexReactClient`-shaped object — cast at the call site.
 */
export function createFakeConvexClient(t: ConvexTestInstance): unknown {
  // `t`'s frozen parameter type is intentionally schema-erased (every other
  // step's call site is written against it with no knowledge of this file's
  // schema). This bridge's own lookup table is written against ITS OWN
  // schema, so re-asserting that specific, already-known schema here is safe.
  const typedT = t as TestConvex<typeof schema>;

  return {
    query: async (
      func: FunctionReference<"query"> | string,
      args: Record<string, unknown> = {},
    ) => {
      const name = typeof func === "string" ? func : getFunctionName(func);
      const handler = QUERY_HANDLERS[name];
      if (!handler) {
        throw new Error(`createFakeConvexClient: no fake query handler registered for "${name}"`);
      }
      return typedT.run((ctx) => handler(ctx, args));
    },
    mutation: async (
      func: FunctionReference<"mutation"> | string,
      args: Record<string, unknown> = {},
    ) => {
      const name = typeof func === "string" ? func : getFunctionName(func);
      const handler = MUTATION_HANDLERS[name];
      if (!handler) {
        throw new Error(
          `createFakeConvexClient: no fake mutation handler registered for "${name}"`,
        );
      }
      return typedT.run((ctx) => handler(ctx, args));
    },
    watchQuery: () => ({
      onUpdate: () => () => {},
      localQueryResult: () => undefined,
    }),
    connectionState: () => ({
      hasInflightRequests: false,
      isWebSocketConnected: true,
      timeOfOldestInflightRequest: null,
      hasEverConnected: true,
      connectionCount: 1,
      connectionRetries: 0,
      inflightMutations: 0,
      inflightActions: 0,
    }),
    subscribeToConnectionState: () => () => {},
  };
}
