
import { CollectionConfig } from "../collections";
import { AuthCollectionConfig, VexAuthAdapter } from "../auth/types";
import { MediaCollectionConfig, VexStorageAdapter } from "../media";
import { StorageAdapterSlug } from "../types";
import { GlobalConfig } from "../globals";
import { VexAccessConfig } from "../access";
import { VexRoutesConfig } from "../routes";
import { LivePreviewConfig, LivePreviewConfigInput } from "../livePreview";
import { DataFieldType } from "../fields";
import type {
  ComponentContributionInput,
  ComponentOverrideInput,
  ComponentHKT,
  EditComponentsConfig,
  EditComponentsConfigInput,
} from "../components/types";
import { VexEditorAdapter } from "../editor";
import type { FieldMaskInput, MaskableFieldType } from "../fields/mask";

/**
 * User-facing configuration input for the VexCMS admin panel.
 *
 * All properties are optional — omitted properties fall back to the defaults below.
 *
 * **Defaults applied by `defineConfig()`:**
 * ```ts
 * {
 *   sidebar: {
 *     side: "left", // sidebar rendered on the left side of the viewport
 *   }
 * }
 * ```
 *
 * @example
 * ```ts
 * // Move the sidebar to the right side
 * defineConfig({
 *   admin: { sidebar: { side: "right" } },
 *   collections: [posts],
 * })
 * ```
 *
 * @see {@link AdminConfig} for the resolved type after defaults are applied
 * @see {@link defineConfig} for the config function
 */
/**
 * Root-level admin extension points (S1) — type-erased to the base `ComponentHKT`, the same
 * pattern `VexClientConfigInput.editor` already uses, since `defineConfig()` itself has no
 * framework-typed wrapper (only `relationship()`/`defineCollection()` in `@vexcms/react` do).
 *
 * Experimental: breaking changes are still possible before this stabilizes.
 */
export interface AdminComponentsInput {
  /** Project-wide per-field-TYPE overrides (S6) — `fields.text.Input` applies to every `text()` field unless that field's own `admin.components.Input` chain wraps it further. */
  fields?: {
    [K in DataFieldType]?: {
      Input?: ComponentOverrideInput<ComponentHKT, unknown>[];
      Field?: ComponentOverrideInput<ComponentHKT, unknown>[];
      Cell?: ComponentOverrideInput<ComponentHKT, unknown>[];
    };
  };
  /** `blocks()` field action-menu/header slot defaults, project-wide. */
  blocks?: {
    itemActions?: ComponentContributionInput<ComponentHKT, unknown>[];
    headerActions?: ComponentContributionInput<ComponentHKT, unknown>[];
  };
  /** `array()` field item-action slot defaults, project-wide. */
  array?: {
    itemActions?: ComponentContributionInput<ComponentHKT, unknown>[];
  };
  /** `edit.*` slot defaults, project-wide — merged with each collection/global's own config by `resolveEditSlot` at render time. */
  edit?: EditComponentsConfigInput<ComponentHKT>;
  /**
   * Override chain for the admin top bar's connection-status pill (`SLOT_IDS.shell.connectionStatus`).
   * Each override receives `{ status }` (`useVexConnectionStatus()`'s value) and `renderDefault`;
   * returning `null` hides the pill. To show it only while the connection is down, set
   * `admin.connectionStatus: false` instead; the chain then renders only in those states.
   */
  connectionStatus?: ComponentOverrideInput<ComponentHKT, unknown>[];
}

/**
 * Root-level admin panel input configuration accepted by `defineConfig()` — live preview,
 * sidebar, and admin extension-point (`components`) settings before defaults are applied.
 */
export interface AdminConfigInput {
  /**
   * Live-preview config: the `postMessage` origin allowlist, the simulated
   * viewport breakpoints, and per-collection/per-global settings.
   *
   * Lives under `admin` because that is where a collection declares its own
   * `admin.livePreview`, and layered settings should be found in the same place
   * at both levels.
   *
   * @see {@link LivePreviewConfigInput} for all available options
   */
  livePreview?: LivePreviewConfigInput;
  /**
   * Navigation sidebar configuration for the admin panel.
   *
   * Controls the sidebar that houses collection links and navigation items.
   * All properties are optional; omitted values fall back to the defaults below.
   *
   * **Defaults applied by `defineConfig()`:**
   * ```ts
   * { side: "left" } // sidebar rendered on the left side of the viewport
   * ```
   */
  sidebar?: {
    /**
     * Which side of the viewport the admin sidebar is anchored to.
     *
     * - `"left"` — sidebar sits on the left (default)
     * - `"right"` — sidebar sits on the right
     */
    side?: "left" | "right";
    /**
     * How the sidebar in the admin panel collapses
     *
     * - `"offcanvas"` — A collapsible sidebar that slides in from the left or right.
     * - `"icon"` — A sidebar that collapses to icons.
     * - `"none"` — A non-collapsible sidebar.
     */
    collapsible?: "offcanvas" | "none" | "icon";
  };
  /**
   * Whether the admin top bar always shows the connection-status pill (connecting / connected /
   * reconnecting / offline). `false` keeps the bar quiet while the connection is healthy: the pill
   * appears only once the socket has been down for 2 s (reconnecting) and stays through offline,
   * then leaves again when it reconnects. The unsaved-writes `beforeunload` guard runs either way.
   *
   * Default: `true`
   */
  connectionStatus?: boolean;
  /**
   * Root-level admin extension points (S1) — resolved once by `defineConfig()`, merging
   * `BUILTIN_CONTRIBUTION_IDS` defaults with this project's own lists.
   *
   * Experimental: breaking changes are still possible before this stabilizes.
   */
  components?: AdminComponentsInput;
}

/**
 * Resolved admin panel configuration after defaults are applied by `defineConfig()`.
 *
 * @see {@link AdminConfigInput} for the user-facing input type
 * @see {@link defineConfig} for the config function
 */
export interface AdminConfig {
  /** Resolved live-preview config. Always present; defaults applied by `defineConfig()`. */
  livePreview: LivePreviewConfig;
  /** Navigation sidebar configuration — always present after defaults are applied. */
  sidebar: {
    /** Which side of the viewport the admin sidebar is anchored to. */
    side: "left" | "right";
    /**
     * How the sidebar in the admin panel collapses
     */
    collapsible: "offcanvas" | "none" | "icon";
  };
  /** `true`: the pill is always shown; `false`: only while reconnecting or offline. Defaults to `true`. */
  connectionStatus: boolean;
  /** Resolved root-level admin extension points — always present, every list defaulted and ordered. */
  components: {
    fields: {
      [K in DataFieldType]?: {
        Input: ComponentOverrideInput<ComponentHKT, unknown>[];
        Field: ComponentOverrideInput<ComponentHKT, unknown>[];
        Cell: ComponentOverrideInput<ComponentHKT, unknown>[];
      };
    };
    blocks: {
      itemActions: ComponentContributionInput<ComponentHKT, unknown>[];
      headerActions: ComponentContributionInput<ComponentHKT, unknown>[];
    };
    array: { itemActions: ComponentContributionInput<ComponentHKT, unknown>[] };
    edit: EditComponentsConfig<ComponentHKT>;
    connectionStatus: ComponentOverrideInput<ComponentHKT, unknown>[];
  };
}

/**
 * User-facing schema generation configuration for `defineConfig()`.
 *
 * Controls where the generated `vex.schema.ts` is written. All properties are
 * optional; omitted properties fall back to the defaults listed below.
 *
 * **Defaults applied by `defineConfig()`:**
 * ```ts
 * {
 *   outputPath: "/convex/vex.schema.ts", // vex.schema.ts output location
 * }
 * ```
 *
 * Automatic migration on schema change is **not implemented**. `autoMigrate` is
 * deliberately absent from this type; passing `autoMigrate: true` through an untyped
 * config throws at `defineConfig()` rather than silently migrating nothing.
 *
 * @see {@link SchemaConfig} for the resolved type after defaults are applied
 */
export interface SchemaConfigInput {
  /**
   * Path (relative to project root) where `vex.schema.ts` is written.
   *
   * Default: `"/convex/vex.schema.ts"`
   */
  outputPath?: string;
}

/**
 * Resolved schema generation configuration after defaults are applied.
 *
 * @see {@link SchemaConfigInput} for the user-facing input type
 */
export interface SchemaConfig {
  /** Path where `vex.schema.ts` is written. Always set after defaults are applied. */
  outputPath: string;
}

/**
 * User-facing type generation configuration for `defineConfig()`.
 *
 * Controls where the generated `vex.types.ts` is written. All properties are
 * optional; omitted properties fall back to the defaults listed below.
 *
 * **Defaults applied by `defineConfig()`:**
 * ```ts
 * {
 *   outputPath: "/src/vex.types.ts", // vex.types.ts output location
 * }
 * ```
 *
 * @see {@link TypesConfig} for the resolved type after defaults are applied
 */
export interface TypesConfigInput {
  /**
   * Path (relative to project root) where `vex.types.ts` is written.
   *
   * Default: `"/src/vex.types.ts"`
   */
  outputPath?: string;
}

/**
 * Resolved schema generation configuration after defaults are applied.
 *
 * @see {@link SchemaConfigInput} for the user-facing input type
 */
export interface TypesConfig {
  /** Path where `vex.types.ts` is written. Always set after defaults are applied. */
  outputPath: string;
}

/**
 * Client-side upload functions for each registered presigned-url adapter.
 *
 * Keys are `StorageAdapterSlug` — only adapters whose `type` is
 * `"presigned-url"` and whose `name` appears in the config are valid.
 * After `vex generate`, this is narrowed to the exact set of adapter
 * names in the project.
 *
 * @example
 * ```ts
 * // vex.config.ts — one entry per registered adapter
 * import { uploadFile } from "@vexcms/file-storage-convex/client";
 *
 * export default defineConfig({
 *   storage: { clientUploads: { convex: uploadFile } },
 * });
 * ```
 */
export type ClientUploadMap = Record<
  StorageAdapterSlug,
  (
    file: any,
    uploadUrl: string,
  ) => Promise<{
    storageId: string;
    url?: string;
    [key: string]: unknown;
  }>
>;

/**
 * Project-wide `admin.mask` defaults, keyed by maskable field type.
 *
 * A field's own `admin.mask` overrides its entry here entirely; `admin.mask:
 * false` disables the default for that one field (contract item 8).
 *
 * @see {@link VexFieldsConfig} for the resolved type after defaults are applied
 */
export interface VexFieldsConfigInput {
  /**
   * Default `admin.mask` per maskable field type (`text`, `email`, `number`, `url`).
   *
   * Default: `{}` (no project-wide masks).
   */
  inputMasks?: Partial<Record<MaskableFieldType, FieldMaskInput>>;
}

/**
 * Resolved field-wide configuration after `defineConfig()` applies defaults.
 *
 * @see {@link VexFieldsConfigInput} for the user-facing input type
 */
export interface VexFieldsConfig {
  /** Resolved project-wide `admin.mask` defaults. Always present; defaults to `{}`. */
  inputMasks: Partial<Record<MaskableFieldType, FieldMaskInput>>;
}

/**
 * User-facing, client-safe configuration input passed to `defineConfig()`.
 *
 * Every property here is safe to import directly into a browser bundle: no
 * server SDKs, no environment variables, no class instances. Auth
 * collections reach this input as plain data — built by the auth package's
 * own client-safe builder (e.g. `betterAuthCollections()` from
 * `@vexcms/better-auth/client`) — never as the live auth adapter, which
 * requires the full server-side auth options object.
 *
 * @example
 * ```ts
 * // Register a collection
 * defineConfig({
 *   collections: [
 *     defineCollection({ slug: "posts", fields: { title: text() } }),
 *   ],
 * });
 *
 * // Register collections and customise the admin panel
 * defineConfig({
 *   admin: { sidebar: { side: "right" } },
 *   collections: [posts, authors],
 * });
 * ```
 *
 * @see {@link VexClientConfig} for the resolved return type
 * @see {@link VexServerConfigInput} for the server-only half layered on by `defineServerConfig()`
 * @see {@link defineConfig} for the config function
 */
export interface VexClientConfigInput {
  /**
   * Admin panel configuration. All properties are optional — omitted values fall back to defaults.
   *
   * **Defaults applied by `defineConfig()`:**
   * ```ts
   * { sidebar: { side: "left" } }
   * ```
   *
   * @see {@link AdminConfigInput} for all available options
   */
  admin?: AdminConfigInput;
  /**
   * Client-safe auth settings — currently just the admin panel's post-sign-out
   * destination. The live auth adapter instance (`auth.adapter`) stays on the
   * SERVER config (`VexServerConfigInput.auth`, layered on by
   * `defineServerConfig()`); this group holds only the plain-data settings a
   * signed-out browser needs, so they merge into the SAME resolved
   * `config.auth` without duplicating the group name across client/server.
   *
   * **Defaults applied by `defineConfig()`:**
   * ```ts
   * { signOut: { redirectTo: "/" } } // lands on the main site
   * ```
   */
  auth?: {
    /**
     * Post-sign-out destination for the admin panel's top-bar "Sign out"
     * control (`AdminTopNav`'s `AuthControl`).
     *
     * The admin shell must never render in a signed-out state — once the
     * session cookie is cleared, the framework adapter's `signOut()` performs
     * a hard, full-document navigation (never a client-side transition)
     * straight to this destination, so there is no intermediate "admin
     * sidebar with no session" flash and no sign-in screen in between,
     * unless `redirectTo` itself points at the sign-in page.
     */
    signOut?: {
      /**
       * Path (or full URL) to hard-navigate to once sign-out completes.
       * Accepts the sign-in page itself, for a project that wants a visible
       * "you are signed out" screen instead of landing on the main site.
       *
       * Default: `"/"`
       */
      redirectTo?: string;
    };
  };
  access?: VexAccessConfig;
  /** Content collections to register with the CMS. Defaults to `[]` if omitted. */
  collections?: CollectionConfig[];
  /** Singleton global documents. Each produced by `defineGlobal()`. Slugs must be unique. */
  globals?: GlobalConfig[];
  /**
   * Media collections declared directly on the client config. Each entry
   * is the output of a storage package's `defineMediaCollection()`
   * (e.g. {@link file-storage-convex/src!defineMediaCollection} from
   * `@vexcms/file-storage-convex/client`), which is itself client-safe.
   * `defineServerConfig()` checks that every entry's `meta.storageAdapter`
   * names a registered adapter.
   *
   * @see {@link MediaCollectionConfig} for the resolved shape
   */
  mediaCollections?: MediaCollectionConfig[];
  /**
   * Auth collections the project's auth package derived from its auth schema
   * — e.g. `betterAuthCollections(authSchema)` from
   * `@vexcms/better-auth/client`. `defineConfig()` treats a missing value as
   * `[]`, which is the correct shape for a project with no auth.
   *
   * Authoring these by hand is possible but pointless: they are merged with
   * `collections` exactly as the live adapter merges them, and
   * `defineServerConfig()` throws when they disagree with the registered
   * adapter.
   *
   * @see {@link AuthCollectionConfig} for the shape
   * @see {@link mergeAuthCollections} for the merge logic
   */
  authCollections?: AuthCollectionConfig[];
  /**
   * URL prefix for all admin panel routes.
   *
   * Default: `"/admin"`. Override when mounting the admin UI at a custom path
   * (e.g. `"/cms"` or `"/dashboard/admin"`).
   */
  basePath?: string;
  /**
   * Maps documents to the public paths that render them. Omit for a project
   * with no public pages, or whose public pages read no CMS documents.
   *
   * Cache revalidation is its first consumer — a save purges the paths `map`
   * returns — but the same answer also drives admin "View page" links, sitemap
   * URLs, and preview links, so it is named for what it describes rather than
   * for one user of it.
   *
   * @see {@link VexRoutesConfig} for all available options
   */
  routes?: VexRoutesConfig;
  /**
   * Client-side upload functions, keyed by storage adapter slug.
   *
   * These are the only storage-adapter-shaped values allowed on the client
   * config — plain functions, never the adapter class instance.
   * `useStorageAdapterMap()` reads this map directly.
   *
   * @see {@link ClientUploadMap} for the value shape
   */
  storage?: {
    clientUploads?: ClientUploadMap;
  };
  /**
   * Schema generation configuration — output path and auto-migration flags.
   * All properties are optional; omitted values fall back to defaults.
   *
   * Read only by the CLI (`packages/cli/src/lib/generateSchema.ts`), never by
   * the browser — but it lives here rather than on the server config because
   * it is a plain settings object that breaks nothing in a client bundle, and
   * `vex.config.ts` is the one file the developer edits for settings.
   *
   * @see {@link SchemaConfigInput} for all available options
   */
  schema?: SchemaConfigInput;
  /**
   * Type generation configuration — where `vex.types.ts` is written.
   *
   * @see {@link TypesConfigInput} for all available options
   */
  types?: TypesConfigInput;
  /**
   * Root rich-text editor adapter, used by every `richtext()` field in every
   * collection — there is exactly one editor per project (ADR-013), set once
   * here rather than per-field.
   *
   * Type-erased to `ComponentHKT` at this level, the same way
   * `collections: CollectionConfig[]` already erases each collection's own
   * `TComponent` binding — a concrete adapter (e.g. `plateEditor()` from
   * `@vexcms/richtext-plate`, typed `VexEditorAdapter<ReactHKT>`) is still
   * assignable here because its component slots resolve to a real component
   * type, and any real type is assignable into this slot's erased `unknown`.
   *
   * Omitted entirely for a project with no rich-text fields. A collection
   * that declares a `richtext()` field while this is absent renders a
   * configuration error in the admin Input instead of crashing or falling
   * back to a plain textarea.
   *
   * @see {@link VexEditorAdapter} for the adapter shape
   * @see {@link RelationshipFieldAdminInput.components.preview} for the same
   *   `ComponentHKT` erasure pattern on a per-field (rather than root) slot
   */
  editor?: VexEditorAdapter<ComponentHKT>;
  /**
   * Project-wide field behavior defaults.
   *
   * **Defaults applied by `defineConfig()`:**
   * ```ts
   * { inputMasks: {} }
   * ```
   *
   * @see {@link VexFieldsConfigInput} for all available options
   */
  fields?: VexFieldsConfigInput;
}

/**
 * Server-only configuration input passed to `defineServerConfig()`, layered
 * on top of an already-resolved `VexClientConfig`.
 *
 * A field appears in this interface only if placing it on the client config
 * would break the client bundle: `auth.adapter` and `storage.adapters` are
 * the only two.
 *
 * @see {@link VexClientConfig} for the client half this layers onto
 * @see {@link VexConfig} for the resolved return type
 * @see {@link defineServerConfig} for the config function
 */
export interface VexServerConfigInput {
  /**
   * Auth configuration — mirrors the `storage` group's shape: the adapter
   * instance under `.adapter`. The group is optional, but `adapter` is
   * required WITHIN it: `server.auth` present guarantees an adapter, so no
   * consumer needs a nested existence check.
   *
   * Omit the whole group for a project with no auth, or one that does not
   * want its client-declared `authCollections` verified.
   */
  auth?: {
    /**
     * Live auth adapter, constructed from the real server-side auth options
     * (e.g. {@link better-auth/src!betterAuthAdapter} from
     * `@vexcms/better-auth`).
     *
     * Its collections are the source of truth: `defineServerConfig()`
     * compares them against the `authCollections` the client config declared
     * and throws when the two disagree, which is the only place that check
     * can run — the browser cannot evaluate these options.
     *
     * @see {@link VexAuthAdapter} for the adapter interface
     * @see {@link better-auth/src!betterAuthAdapter} for the Better Auth implementation
     */
    adapter: VexAuthAdapter;
  };
  /**
   * Storage configuration — server-side adapter instances only. Media
   * collections themselves are declared on the client config; adapters here
   * are consulted only to confirm every `mediaCollection.meta.storageAdapter`
   * resolves to a registered instance.
   *
   * `clientUploads` is deliberately NOT accepted here. `VexConfigProvider`
   * mounts the CLIENT config, so an upload function supplied only on the
   * server config would exist server-side and never reach the browser —
   * the admin upload UI would silently have no uploader. The type forbids
   * the mistake instead of letting it fail at runtime.
   *
   * @see {@link VexStorageAdapter} for the adapter interface
   */
  storage?: {
    /** Storage adapters configured for the project. */
    adapters: VexStorageAdapter[];
  };
  /**
   * Pseudonymous telemetry for this project. Covers runtime events
   * (`server-init`, `admin-init`, sent from the deployed admin) and every
   * CLI event (`vex dev`/`vex deploy`) sent after this config loads. It
   * cannot cover a CLI failure before the config loads (resolving or
   * parsing the config itself) or `create-vexcms`, which runs before any
   * project config exists — see `@vexcms/telemetry` and `vex telemetry
   * enable|disable|status`, plus the `DO_NOT_TRACK` / `VEX_TELEMETRY_DISABLED`
   * environment variables for machine-wide opt-outs.
   *
   * `false` disables telemetry entirely for this project. An object only
   * adjusts CLI log display and leaves telemetry enabled.
   */
  telemetry?:
    | false
    | {
        /**
         * Hides the one-line per-run anonymous-telemetry reminder that `vex dev`
         * and `vex deploy` print to stderr after every attempted send. Default
         * `false`.
         *
         * This ONLY silences that log line — it does not disable telemetry. To
         * actually opt out, set `telemetry: false`, use `vex telemetry disable`,
         * `DO_NOT_TRACK=1`, or `VEX_TELEMETRY_DISABLED=1`.
         */
        hideLogs?: boolean;
      };
}

/**
 * Resolved client-side Vex CMS configuration after `defineConfig()` applies
 * defaults. Structurally contained by {@link VexConfig} — every field here
 * is also readable on a full `VexConfig`, so server code written against the
 * old monolithic shape continues to compile.
 *
 * @see {@link VexClientConfigInput} for the user-facing input type
 * @see {@link defineConfig} for the config function
 */
export interface VexClientConfig {
  /** Resolved admin panel configuration — always fully populated after defaults are applied. */
  admin: AdminConfig;
  access?: VexAccessConfig;
  /**
   * All registered content collections — user-defined collections merged
   * with `authCollections` and internal collections, in that order. Always
   * an array after defaults are applied.
   *
   * @see {@link mergeAuthCollections} for the merge order and precedence rules
   */
  collections: CollectionConfig[];
  /** Resolved global configs. Always present; defaults to `[]`. */
  globals: GlobalConfig[];
  /**
   * Media collections declared on the client config, validated against
   * `upload()` field references. Always present; defaults to `[]`.
   *
   * @see {@link MediaCollectionConfig} for the resolved shape
   */
  mediaCollections: MediaCollectionConfig[];
  /**
   * Auth collections built by the project's auth package's client-safe
   * builder (e.g. `betterAuthCollections()` from `@vexcms/better-auth/client`),
   * before merging into `collections`. Always present; defaults to `[]` for a
   * project with no auth.
   *
   * @see {@link AuthCollectionConfig} for the shape
   */
  authCollections: AuthCollectionConfig[];
  /**
   * Resolved client-safe auth settings — always fully populated after
   * defaults are applied. The adapter instance itself is layered on
   * separately by `defineServerConfig()` (`VexConfig.auth.adapter`,
   * server-only) — this resolved group holds only the plain-data settings,
   * always present regardless of whether a server config ever runs.
   */
  auth: {
    /** Post-sign-out destination the framework adapter's `signOut()` hard-navigates to. */
    signOut: {
      /** Path (or full URL) to hard-navigate to once sign-out completes. */
      redirectTo: string;
    };
  };
  /** URL prefix for all admin panel routes — always set after defaults are applied. */
  basePath: string;
  /**
   * Resolved route map. `undefined` when the project never configured
   * `routes` — it is opt-in.
   */
  routes?: VexRoutesConfig;
  /**
   * Client-side upload functions, keyed by storage adapter slug. Always
   * present; defaults to `{}`.
   *
   * @see {@link ClientUploadMap} for the value shape
   */
  storage: { clientUploads: ClientUploadMap };
  /**
   * Resolved schema generation configuration — always fully populated after
   * defaults are applied. Consumed by the CLI only; present on the client
   * config because it is inert settings data, not a bundle hazard.
   */
  schema: SchemaConfig;
  /** Resolved type generation configuration — always fully populated after defaults are applied. */
  types: TypesConfig;
  /**
   * Resolved root editor adapter — present only when the project configured
   * one. `undefined` when the project has no rich-text fields.
   *
   * @see {@link VexEditorAdapter} for the adapter shape
   */
  editor?: VexEditorAdapter<ComponentHKT>;
  /** Resolved project-wide field behavior defaults — always fully populated. */
  fields: VexFieldsConfig;
}

/**
 * Resolved Vex CMS configuration after `defineServerConfig()` layers server
 * settings onto an already-resolved `VexClientConfig`. Structurally contains
 * every client field via `extends` (spread, not nested) — every existing
 * server-side or Convex `config.collections` / `config.access` reader
 * compiles unchanged against this type.
 *
 * @see {@link VexServerConfigInput} for the user-facing server input type
 * @see {@link defineServerConfig} for the config function
 */
export interface VexConfig extends VexClientConfig {
  /**
   * Resolved auth configuration — always present (client-safe `signOut`
   * settings default even with no auth provider), but `adapter` is present
   * only when the server config registered one. Mirrors `storage`'s shape:
   * adapter instance under the group, but here the group itself is never
   * absent — check `config.auth.adapter` to test whether an adapter was
   * registered, never `config.auth` itself.
   *
   * @see {@link VexAuthAdapter} for the adapter interface
   * @see {@link better-auth/src!betterAuthAdapter} for the Better Auth implementation
   */
  auth: VexClientConfig["auth"] & { adapter?: VexAuthAdapter };
  /** Storage adapters and client-side upload functions, both always resolved. */
  storage: { clientUploads: ClientUploadMap; adapters: VexStorageAdapter[] };
  /**
   * Resolved anonymous-telemetry settings — always fully populated after
   * defaults are applied. `enabled` gates every runtime event and every
   * CLI event sent after this config loads (see
   * {@link VexServerConfigInput.telemetry}); `hideLogs` only silences the
   * CLI's per-run reminder line and has no effect when `enabled` is `false`.
   */
  telemetry: { enabled: boolean; hideLogs: boolean };
}
