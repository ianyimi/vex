---
status: in-progress
spec_id: 2026-11-27-admin-connection-pill-config-banner
touches: ["packages/core/src/config/summarizeVexConfigError.ts", "packages/core/src/config/summarizeVexConfigError.test.ts", "packages/core/src/config/loadVexConfigModule.ts", "packages/core/src/config/loadVexConfigModule.test.ts", "packages/core/src/config/config.ts", "packages/core/src/config/config.test.ts", "packages/core/src/config/index.ts", "packages/core/src/config/types.ts", "packages/core/src/components/types.ts", "packages/react/src/hooks/useVexConnectionStatus.ts", "packages/react/src/hooks/useVexConnectionStatus.test.tsx", "packages/react/src/hooks/useBeforeUnloadGuard.ts", "packages/react/src/hooks/index.ts", "packages/react/src/documents/useUnsavedChangesGuard.ts", "packages/react/src/admin/AdminConnectionStatus.tsx", "packages/react/src/admin/AdminConnectionStatus.test.tsx", "packages/react/src/admin/AdminTopNav.tsx", "packages/react/src/admin/index.ts", "packages/react/src/config/VexConfigErrorBanner.tsx", "packages/react/src/config/VexConfigErrorBanner.test.tsx", "packages/react/src/testing/convex/bridge.ts", "packages/react/src/testing/viewSuite.ts", "packages/react/src/index.ts", "packages/react/src/adminEntry.ts", "apps/test/src/app/layout.tsx", "apps/test/src/app/global-error.tsx", "apps/test/src/app/(vexcms)/admin/[[...path]]/page.tsx", "apps/test/src/app/(vexcms)/admin/error.tsx", "apps/www/src/app/layout.tsx", "apps/www/src/app/global-error.tsx", "apps/www/src/app/(vexcms)/admin/[[...path]]/page.tsx", "apps/www/src/app/(vexcms)/admin/error.tsx", "packages/create-vexcms/templates/base-nextjs/src/app/layout.tsx", "packages/create-vexcms/templates/base-nextjs/src/app/global-error.tsx", "packages/create-vexcms/templates/base-nextjs/src/app/(vexcms)/admin/[[...path]]/page.tsx", "packages/create-vexcms/templates/base-nextjs/src/app/(vexcms)/admin/error.tsx", "packages/create-vexcms/templates/marketing-site/src/app/layout.tsx", "apps/docs/src/content/docs/guides/config-errors.mdx", "apps/docs/src/content/docs/guides/admin-customization.mdx", ".changeset/admin-connection-status-config-banner.md"]
prompt_version: 1
---

# 2026-11-27-admin-connection-pill-config-banner — Spec

## Overview

Two admin onboarding aids. A connection pill in `AdminTopNav` shows the Convex client's
connection (connecting / connected / reconnecting / offline) from `connectionState()` and
`subscribeToConnectionState()`, without polling. When the VexCMS config fails to load, the app renders a
server-side banner explaining it instead of a crashed route. Today config errors throw while
`vex.config.ts` / `vex.config.server.ts` evaluate, and both are imported statically by the root client
providers and the admin page, so nothing can catch them.

## Design Decisions

1. **Pill always visible, muted "Connecting…" at first paint.** The SSR client never opens a socket, so
   "connected" can never be the first paint. The pill sits in the server HTML and swaps label in place.
2. **Grace 2 s, offline at 10 s.** A drop shows "Connected" for 2 s, then "Reconnecting…", then
   "Offline" at 10 s. Never connecting at all also escalates to "Offline" at 10 s. Implemented with two
   `setTimeout`s keyed on `isWebSocketConnected`; there is no polling.
3. **Own `useSyncExternalStore` hook, not convex's `useConvexConnectionState()`.** Convex's hook calls
   `connectionState()` during SSR, which constructs `BaseConvexClient` and opens a WebSocket from the
   Node server on every request (`browser/sync/client.js` has no `window` guard around
   `WebSocketManager`). `useVexConnectionStatus` returns a fixed never-connected server snapshot instead.
   The snapshot is cached by its JSON, the same dedupe convex applies before notifying.
4a. **Centred label, pulsing live dot.** The active label is centred within the shared label cell beside
   the dot. No balancing spacer: that widened the pill from 131 px to 153 px. While connected, a translucent green ring (`bg-green-500/50`,
   `animate-ping` at 1.6 s) pulses out of the dot to show the page is live. Reduced-motion users get a
   static dot through the package's global `prefers-reduced-motion` rule and `motion-safe:`.
4. **Zero layout shift by grid stacking.** All four labels share one grid cell, with only the active one
   visible, so the pill is as wide as its longest label with no magic pixel width. Below `lg` it shows the
   dot only, mirroring `AuthControl`/`CurrentUserDisplay`'s `hidden lg:*` viewport breakpoint. That is a
   deliberate deviation from a container query, made to match this bar's existing convention.
5. **Unsaved writes: warning plus `beforeunload`.** `hasUnsavedWrites = hasInflightRequests &&
   !isWebSocketConnected`. The pill swaps its dot for a warning icon with a tooltip ("N changes not saved
   yet"). The guard reuses a new shared `useBeforeUnloadGuard` that `useUnsavedChangesGuard` now calls too.
   It is mounted in `AdminTopNav` independently of the pill's visibility. In-app navigation is not blocked:
   the Convex client is a page singleton and keeps queued writes across client navigation.
6. **App control: quiet flag plus override chain.** `admin.connectionStatus: false` (revised 2026-11-28,
   developer decision) keeps the pill out of the bar while connecting or connected and shows it only while
   reconnecting or offline. `admin.components.connectionStatus` is an override chain under the new
   `SLOT_IDS.shell.connectionStatus`, rendered by the existing `SlotOverrideOutlet`. This mirrors
   `field.label`/`field.description`, and duplicate ids are rejected at `defineConfig` time. The
   `useVexConnectionStatus()` hook is exported.
7a. **Root-layout pre-check is development only (2026-11-28, developer decision).** Importing `~/vex.config`
   into the root layout's server graph (dynamic `import()` or `require()` alike) makes Next ship every
   `"use client"` module the config reaches to every route. `next analyze` on apps/test measured `/` at
   2536 KB against a 1956 KB budget (Plate editor 554 KB), against 1853 KB at HEAD. Gating on
   `process.env.NODE_ENV === "development"` lets the production build strip the import, bringing `/` back
   to 1853 KB. Production relies on `next build` failing for configs that always throw, and on
   `global-error.tsx` for runtime-only throws.
7. **Config errors: validated into a result at the import boundary, backed by error files.**
   `loadVexConfigModule({ load })` wraps `await import()` in try/catch. Root `layout.tsx` (client config)
   and admin `page.tsx` (server config, after the auth gate) use it and render `VexConfigErrorBanner`
   server-side. Admin `error.tsx` and new `global-error.tsx` handle browser-only throws.
   Builders keep throwing: the CLI and Convex functions still fail fast.
8. **Production shows category only.** `summarizeVexConfigError` runs on the server; `detail`
   (name + message) is included only when `NODE_ENV === "development"`. Production gets the category,
   a docs anchor and a digest. The full error is `console.error`ed on the server. Classification is
   by `error.name` (survives duplicate bundles), mirroring telemetry's `classifyTelemetryError`. The map is
   parallel rather than shared because telemetry's root entry must stay type-only against core (AP-025).
9. **Non-Vex errors while loading also get the banner**, categorized `unexpected`.
10. **Gating.** Server-config failures gate with the client config's `access` (the server config spreads
   the same object), so signed-out callers still redirect. Client-config failures have nothing to gate with;
   everyone sees the category-only banner.
11. **The two plain `Error`s in `defineConfig` become `VexConfigError`.**

## Out of Scope

- Reparenting the five config error classes under one base class.
- Converting other plain `Error`s in field builders (e.g. `number()` min/max); they classify as `unexpected`.
- A reconnect/retry button; persisting writes across reloads.
- The pill on the public site.
- CLI `vex dev` error output.
- (Moved into scope after a production check, 2026-11-28.) `src/proxy.ts` imported `~/vex.config`
  statically. In `next start` a middleware module that throws at load fails every request, `/admin` included,
  whatever its matcher says, so the banner never rendered in production. All four proxies now load the config
  through `loadVexConfigModule` inside the handler and treat an invalid config as `expiredSessions` not
  `"deny"`, keeping the base template's session gate intact.

## Implementation

### Step 1 — Core: config error summary and guarded config loader [agent]

- [x] `summarizeVexConfigError.ts` + test
- [x] `loadVexConfigModule.ts` + test
- [x] `config.ts`: `VexConfigError` for `expiredSessions` and `autoMigrate`
- [x] `config/index.ts` exports

#### packages/core/src/config/summarizeVexConfigError.ts

```ts
/**
 * Every config-time error class Vex throws, keyed by its `name`, mapped to the category the admin's
 * config-error banner shows. Matched by `name` rather than `instanceof` so a duplicated bundle copy
 * of `@vexcms/core` still classifies its own errors.
 */
export const VEX_CONFIG_ERROR_CATEGORIES = {
  VexConfigError: "config",
  VexAccessConfigError: "access",
  VexAuthConfigError: "auth",
  VexComponentConfigError: "components",
  VexStorageConfigError: "storage",
} as const;

/** Category for anything thrown while a config module loads that is not a Vex config error. */
export const VEX_CONFIG_ERROR_UNEXPECTED = "unexpected";

/** The banner category of a config load failure. */
export type VexConfigErrorCategory =
  | (typeof VEX_CONFIG_ERROR_CATEGORIES)[keyof typeof VEX_CONFIG_ERROR_CATEGORIES]
  | typeof VEX_CONFIG_ERROR_UNEXPECTED;

/** Guide the banner links to; each category is an anchor on the page. */
export const VEX_CONFIG_ERRORS_GUIDE_URL = "https://docs.vexcms.dev/guides/config-errors/";

/**
 * Serializable description of a config load failure — safe to pass from a server component to a
 * client one. `detail` is present only when the caller opted in (development); production
 * summaries carry the category, the docs link and the framework digest, never the message, which
 * can echo slugs and config values.
 */
export interface VexConfigErrorSummary {
  /** Which part of the config failed. */
  category: VexConfigErrorCategory;
  /** Docs anchor for this category. */
  docsUrl: string;
  /** The error's own name and message. Development only. */
  detail?: { name: string; message: string };
  /** The framework's opaque error digest (Next.js), when the error carries one. */
  digest?: string;
}

/**
 * Whether `error` is one of the config-time errors Vex throws.
 *
 * @param error - Any caught value.
 * @returns `true` for an `Error` whose `name` is a key of {@link VEX_CONFIG_ERROR_CATEGORIES}.
 */
export function isVexConfigError(error: unknown): error is Error {
  return error instanceof Error && Object.hasOwn(VEX_CONFIG_ERROR_CATEGORIES, error.name);
}

/**
 * Reduces a config load failure to a {@link VexConfigErrorSummary}.
 *
 * @param props.error - The caught value.
 * @param props.includeDetail - Include the error's name and message. Pass `true` only in
 *   development: messages can contain config values.
 * @returns The summary; a non-Vex error is categorized `"unexpected"`.
 */
export function summarizeVexConfigError(props: {
  error: unknown;
  includeDetail: boolean;
}): VexConfigErrorSummary {
  const category: VexConfigErrorCategory = isVexConfigError(props.error)
    ? VEX_CONFIG_ERROR_CATEGORIES[props.error.name as keyof typeof VEX_CONFIG_ERROR_CATEGORIES]
    : VEX_CONFIG_ERROR_UNEXPECTED;
  const summary: VexConfigErrorSummary = {
    category,
    docsUrl: `${VEX_CONFIG_ERRORS_GUIDE_URL}#${category}`,
  };
  if (props.includeDetail) {
    summary.detail =
      props.error instanceof Error
        ? { name: props.error.name, message: props.error.message }
        : { name: typeof props.error, message: String(props.error) };
  }
  const digest =
    typeof props.error === "object" && props.error !== null && "digest" in props.error
      ? props.error.digest
      : undefined;
  if (typeof digest === "string") summary.digest = digest;
  return summary;
}
```

#### packages/core/src/config/summarizeVexConfigError.test.ts

```ts
import { describe, expect, it } from "vitest";

import { VexAccessConfigError } from "../access";
import { VexAuthConfigError } from "../auth/types";
import { VexComponentConfigError } from "../components";
import { VexConfigError } from "../errors";
import { VexStorageConfigError } from "../media";
import { isVexConfigError, summarizeVexConfigError } from "./summarizeVexConfigError";

describe("isVexConfigError", () => {
  it.each([
    new VexConfigError("x"),
    new VexAccessConfigError("x"),
    new VexAuthConfigError("x"),
    new VexComponentConfigError("x"),
    new VexStorageConfigError("x"),
  ])("recognizes %s", (error) => {
    expect(isVexConfigError(error)).toBe(true);
  });

  it("recognizes a structurally separate copy by name", () => {
    const copy = new Error("x");
    copy.name = "VexStorageConfigError";
    expect(isVexConfigError(copy)).toBe(true);
  });

  it("rejects plain errors, inherited Object keys, and non-errors", () => {
    expect(isVexConfigError(new TypeError("x"))).toBe(false);
    const inherited = new Error("x");
    inherited.name = "toString";
    expect(isVexConfigError(inherited)).toBe(false);
    expect(isVexConfigError({ name: "VexConfigError", message: "x" })).toBe(false);
  });
});

describe("summarizeVexConfigError", () => {
  it("omits the message when detail is off", () => {
    const error = new VexStorageConfigError('Media collection "images" → "s3" is unregistered');
    expect(summarizeVexConfigError({ error, includeDetail: false })).toEqual({
      category: "storage",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#storage",
    });
  });

  it("includes name and message when detail is on", () => {
    const error = new VexAuthConfigError("roles field is client-writable");
    expect(summarizeVexConfigError({ error, includeDetail: true })).toEqual({
      category: "auth",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#auth",
      detail: { name: "VexAuthConfigError", message: "roles field is client-writable" },
    });
  });

  it("categorizes a non-Vex error as unexpected", () => {
    expect(
      summarizeVexConfigError({ error: new TypeError("posts is undefined"), includeDetail: true }),
    ).toEqual({
      category: "unexpected",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected",
      detail: { name: "TypeError", message: "posts is undefined" },
    });
  });

  it("describes a thrown non-Error value in detail mode", () => {
    expect(summarizeVexConfigError({ error: "boom", includeDetail: true }).detail).toEqual({
      name: "string",
      message: "boom",
    });
  });

  it("copies a framework digest in both modes", () => {
    const error = Object.assign(new Error("An error occurred in the Server Components render."), {
      digest: "1234567",
    });
    expect(summarizeVexConfigError({ error, includeDetail: false })).toEqual({
      category: "unexpected",
      docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected",
      digest: "1234567",
    });
  });
});
```

#### packages/core/src/config/loadVexConfigModule.ts

```ts
import { summarizeVexConfigError, type VexConfigErrorSummary } from "./summarizeVexConfigError";

/** Outcome of {@link loadVexConfigModule}. */
export type VexConfigModuleResult<TConfig> =
  | { status: "loaded"; config: TConfig }
  | { status: "invalid"; error: VexConfigErrorSummary };

/**
 * Loads a config module through a dynamic import and turns anything it throws while evaluating —
 * `defineConfig`, `defineServerConfig`, `defineCollection`, a field builder, or a plain runtime
 * error — into a result the caller can render instead of a crashed route.
 *
 * Config errors are thrown at module evaluation, so a static `import config from "~/vex.config"`
 * fails before any component renders and no error boundary can catch it. Call this from a server
 * component (root layout, admin page) with `() => import("~/vex.config")`. The full error is
 * logged with `console.error`; the returned summary carries the message only when `includeDetail`
 * is `true`.
 *
 * @param props.load - Imports the config module, e.g. `() => import("~/vex.config.server")`.
 * @param props.includeDetail - Include the error's name and message in the summary. Defaults to
 *   `process.env.NODE_ENV === "development"`.
 * @returns `{ status: "loaded", config }` with the module's default export, or
 *   `{ status: "invalid", error }`.
 */
export async function loadVexConfigModule<TConfig>(props: {
  load: () => Promise<{ default: TConfig }>;
  includeDetail?: boolean;
}): Promise<VexConfigModuleResult<TConfig>> {
  try {
    const configModule = await props.load();
    return { status: "loaded", config: configModule.default };
  } catch (error) {
    console.error("[vex] The VexCMS config failed to load:", error);
    return {
      status: "invalid",
      error: summarizeVexConfigError({
        error,
        includeDetail:
          props.includeDetail ??
          (typeof process !== "undefined" && process.env.NODE_ENV === "development"),
      }),
    };
  }
}
```

#### packages/core/src/config/loadVexConfigModule.test.ts

```ts
import { afterEach, describe, expect, it, vi } from "vitest";

import { defineCollection, defineConfig, text } from "../";
import { VexConfigError } from "../errors";
import { loadVexConfigModule } from "./loadVexConfigModule";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("loadVexConfigModule", () => {
  it("returns the module's default export", async () => {
    const config = defineConfig({
      collections: [defineCollection({ slug: "posts", fields: { title: text() } })],
    });
    const result = await loadVexConfigModule({ load: async () => ({ default: config }) });
    expect(result).toEqual({ status: "loaded", config });
  });

  it("turns a throw during module evaluation into a summary and logs the full error", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new VexConfigError("schema.autoMigrate is not implemented");
    const result = await loadVexConfigModule({
      load: async () => {
        throw error;
      },
      includeDetail: false,
    });
    expect(result).toEqual({
      status: "invalid",
      error: { category: "config", docsUrl: "https://docs.vexcms.dev/guides/config-errors/#config" },
    });
    expect(consoleError).toHaveBeenCalledWith("[vex] The VexCMS config failed to load:", error);
  });

  it("catches a real defineConfig throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadVexConfigModule({
      load: async () => ({
        default: defineConfig({ schema: { autoMigrate: true } as never }),
      }),
      includeDetail: true,
    });
    expect(result.status).toBe("invalid");
    expect(result.status === "invalid" && result.error.detail?.name).toBe("VexConfigError");
  });

  it("includes detail by default only in development", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = async (): Promise<{ default: never }> => {
      throw new VexConfigError("secret-ish value");
    };

    vi.stubEnv("NODE_ENV", "production");
    const production = await loadVexConfigModule({ load });
    expect(production.status === "invalid" && production.error.detail).toBeUndefined();

    vi.stubEnv("NODE_ENV", "development");
    const development = await loadVexConfigModule({ load });
    expect(development.status === "invalid" && development.error.detail).toEqual({
      name: "VexConfigError",
      message: "secret-ish value",
    });
  });
});
```

#### packages/core/src/config/config.ts

Two edits; everything else unchanged. **1 — import** `VexConfigError` from `../errors`. **2 — throws:** the
`expiredSessions` and `schema.autoMigrate` checks throw `new VexConfigError(...)` with unchanged messages.

#### packages/core/src/config/index.ts

```ts
export * from "./summarizeVexConfigError";
export * from "./loadVexConfigModule";
```

Verify: `pnpm --filter @vexcms/core exec vitest run src/config/` and `pnpm --filter @vexcms/core typecheck`.

### Step 2 — Core: connection-status config surface [agent]

- [x] `SLOT_IDS.shell.connectionStatus` + `SlotId` union
- [x] `AdminConfigInput.connectionStatus`, `AdminComponentsInput.connectionStatus`, resolved `AdminConfig`
- [x] `defineConfig` defaults (`true`, `[]` resolved through `resolveComponentOverrides`)
- [x] config tests

#### packages/core/src/components/types.ts

Beside the `list` group in `SLOT_IDS`:

```ts
  shell: {
    connectionStatus: "shell.connectionStatus",
  },
```

and `| (typeof SLOT_IDS.shell)[keyof typeof SLOT_IDS.shell]` on `SlotId`.

#### packages/core/src/config/types.ts

`AdminComponentsInput.connectionStatus?: ComponentOverrideInput<ComponentHKT, unknown>[]`,
`AdminConfigInput.connectionStatus?: boolean`, resolved `AdminConfig.connectionStatus: boolean` and
`AdminConfig.components.connectionStatus: ComponentOverrideInput<ComponentHKT, unknown>[]`.

#### packages/core/src/config/config.ts

In `defineConfig`'s `admin` block, after `sidebar`:

```ts
      connectionStatus: config?.admin?.connectionStatus ?? true,
```

and after `components.edit`:

```ts
        connectionStatus: resolveComponentOverrides({
          slotId: SLOT_IDS.shell.connectionStatus,
          overrides: config?.admin?.components?.connectionStatus ?? [],
        }),
```

#### packages/core/src/config/config.test.ts

New `describe("defineConfig — admin connection status")`: defaults, pass-through, duplicate-id rejection;
the `expiredSessions` test also asserts `VexConfigError`.

Verify: `pnpm --filter @vexcms/core exec vitest run src/config/`.

### Step 3 — React: `useVexConnectionStatus` [dev]

- [x] hook + test
- [x] `hooks/index.ts`, root `index.ts` exports
- [x] fake client `connectionState`/`subscribeToConnectionState` in `testing/convex/bridge.ts`

#### packages/react/src/hooks/useVexConnectionStatus.ts

```ts
"use client";

import type { ConnectionState } from "convex/browser";
import { useConvex } from "convex/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

/** Every state the connection-status pill can show, in escalation order. */
export const VEX_CONNECTION_STATES = ["connecting", "connected", "reconnecting", "offline"] as const;

/** One of {@link VEX_CONNECTION_STATES}. */
export type VexConnectionState = (typeof VEX_CONNECTION_STATES)[number];

/** Value of {@link useVexConnectionStatus}. */
export interface VexConnectionStatus {
  /** What the pill shows. */
  state: VexConnectionState;
  /** Mutations plus actions sent but not yet acknowledged by the backend. */
  pendingWriteCount: number;
  /** Writes are pending while the WebSocket is down; a reload now would drop them. */
  hasUnsavedWrites: boolean;
}

const reconnectingDelayMs = 2_000;
const offlineAfterMs = 10_000;

const serverConnectionState: ConnectionState = {
  hasInflightRequests: false,
  isWebSocketConnected: false,
  timeOfOldestInflightRequest: null,
  hasEverConnected: false,
  connectionCount: 0,
  connectionRetries: 0,
  inflightMutations: 0,
  inflightActions: 0,
};

/**
 * The admin's view of the Convex client's connection, for the top bar's status pill and any
 * replacement an app registers under `admin.components.connectionStatus`.
 *
 * Reads `ConvexReactClient.connectionState()` and re-renders from `subscribeToConnectionState()`;
 * the only timers are the two escalation timeouts below, never polling. The server render (and the
 * hydrating client render) use a fixed never-connected snapshot instead of calling
 * `connectionState()`, which would construct the client's sync layer and open a WebSocket from
 * the server on every request — the reason this does not use convex's own
 * `useConvexConnectionState()`.
 *
 * States:
 * - `connecting` — never connected yet (first paint, or an `expectAuth` socket waiting for auth).
 * - `connected` — socket open, and also for the first 2 s after a drop so brief blips don't flicker.
 * - `reconnecting` — dropped for 2 s or more after having connected.
 * - `offline` — disconnected for 10 s, whether or not it ever connected.
 *
 * Must render under convex's `ConvexProvider`.
 *
 * @returns The current {@link VexConnectionStatus}.
 */
export function useVexConnectionStatus(): VexConnectionStatus {
  const convex = useConvex();
  const store = useMemo(() => {
    let snapshot: ConnectionState | undefined;
    let serialized = "";
    return {
      subscribe: (onChange: () => void) => convex.subscribeToConnectionState(onChange),
      getSnapshot: () => {
        const next = convex.connectionState();
        const nextSerialized = JSON.stringify(next);
        if (snapshot === undefined || nextSerialized !== serialized) {
          snapshot = next;
          serialized = nextSerialized;
        }
        return snapshot;
      },
    };
  }, [convex]);
  const connection = useSyncExternalStore(store.subscribe, store.getSnapshot, () => serverConnectionState);

  const isConnected = connection.isWebSocketConnected;
  const [elapsed, setElapsed] = useState<"grace" | "reconnecting" | "offline">("grace");
  useEffect(() => {
    if (isConnected) {
      setElapsed("grace");
      return;
    }
    const reconnecting = setTimeout(() => setElapsed("reconnecting"), reconnectingDelayMs);
    const offline = setTimeout(() => setElapsed("offline"), offlineAfterMs);
    return () => {
      clearTimeout(reconnecting);
      clearTimeout(offline);
    };
  }, [isConnected]);

  let state: VexConnectionState;
  if (isConnected) state = "connected";
  else if (elapsed === "offline") state = "offline";
  else if (!connection.hasEverConnected) state = "connecting";
  else state = elapsed === "reconnecting" ? "reconnecting" : "connected";

  return {
    state,
    pendingWriteCount: connection.inflightMutations + connection.inflightActions,
    hasUnsavedWrites: connection.hasInflightRequests && !isConnected,
  };
}
```

#### packages/react/src/hooks/useVexConnectionStatus.test.tsx

```tsx
import { act, renderHook } from "@testing-library/react";
import type { ConnectionState } from "convex/browser";
import { ConvexProvider, type ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVexConnectionStatus } from "./useVexConnectionStatus";

const disconnected: ConnectionState = {
  hasInflightRequests: false,
  isWebSocketConnected: false,
  timeOfOldestInflightRequest: null,
  hasEverConnected: false,
  connectionCount: 0,
  connectionRetries: 0,
  inflightMutations: 0,
  inflightActions: 0,
};

/**
 * A client exposing only the two connection-state methods, returning a fresh object per call the
 * way `ConvexReactClient.connectionState()` does.
 */
function createConnectionClient(initial: Partial<ConnectionState>) {
  let current: ConnectionState = { ...disconnected, ...initial };
  const listeners = new Set<(state: ConnectionState) => void>();
  const connectionState = vi.fn(() => ({ ...current }));
  const fake = {
    connectionState,
    subscribeToConnectionState: (listener: (state: ConnectionState) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const client = fake as unknown as ConvexReactClient;
  return {
    client,
    connectionState,
    update(next: Partial<ConnectionState>) {
      current = { ...current, ...next };
      act(() => listeners.forEach((listener) => listener({ ...current })));
    },
    wrapper: ({ children }: { children: ReactNode }) => <ConvexProvider client={client}>{children}</ConvexProvider>,
  };
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useVexConnectionStatus", () => {
  it("renders connecting on the server without touching the client", () => {
    const fake = createConnectionClient({ isWebSocketConnected: true, hasEverConnected: true });
    function Probe() {
      return <span>{useVexConnectionStatus().state}</span>;
    }
    const html = renderToString(
      <ConvexProvider client={fake.client}>
        <Probe />
      </ConvexProvider>,
    );
    expect(html).toBe("<span>connecting</span>");
    expect(fake.connectionState).not.toHaveBeenCalled();
  });

  it("reports connected while the socket is open", () => {
    const fake = createConnectionClient({ isWebSocketConnected: true, hasEverConnected: true });
    const { result } = renderHook(() => useVexConnectionStatus(), { wrapper: fake.wrapper });
    expect(result.current).toEqual({ state: "connected", pendingWriteCount: 0, hasUnsavedWrites: false });
  });

  it("shows connecting until the first connection, and offline after 10 s without one", () => {
    const fake = createConnectionClient({});
    const { result } = renderHook(() => useVexConnectionStatus(), { wrapper: fake.wrapper });
    expect(result.current.state).toBe("connecting");
    advance(9_999);
    expect(result.current.state).toBe("connecting");
    advance(1);
    expect(result.current.state).toBe("offline");
    fake.update({ isWebSocketConnected: true, hasEverConnected: true });
    expect(result.current.state).toBe("connected");
  });

  it("holds connected for 2 s after a drop, then reconnecting, then offline at 10 s", () => {
    const fake = createConnectionClient({ isWebSocketConnected: true, hasEverConnected: true });
    const { result } = renderHook(() => useVexConnectionStatus(), { wrapper: fake.wrapper });

    fake.update({ isWebSocketConnected: false });
    advance(1_999);
    expect(result.current.state).toBe("connected");
    advance(1);
    expect(result.current.state).toBe("reconnecting");
    advance(7_999);
    expect(result.current.state).toBe("reconnecting");
    advance(1);
    expect(result.current.state).toBe("offline");

    fake.update({ isWebSocketConnected: true });
    expect(result.current.state).toBe("connected");

    fake.update({ isWebSocketConnected: false });
    expect(result.current.state).toBe("connected");
    advance(2_000);
    expect(result.current.state).toBe("reconnecting");
  });

  it("does not escalate a blip that reconnects within the grace period", () => {
    const fake = createConnectionClient({ isWebSocketConnected: true, hasEverConnected: true });
    const { result } = renderHook(() => useVexConnectionStatus(), { wrapper: fake.wrapper });
    fake.update({ isWebSocketConnected: false });
    advance(1_500);
    fake.update({ isWebSocketConnected: true });
    advance(10_000);
    expect(result.current.state).toBe("connected");
  });

  it("flags pending writes as unsaved only while the socket is down", () => {
    const fake = createConnectionClient({ isWebSocketConnected: true, hasEverConnected: true });
    const { result } = renderHook(() => useVexConnectionStatus(), { wrapper: fake.wrapper });

    fake.update({ hasInflightRequests: true, inflightMutations: 2, inflightActions: 1 });
    expect(result.current).toEqual({ state: "connected", pendingWriteCount: 3, hasUnsavedWrites: false });

    fake.update({ isWebSocketConnected: false });
    expect(result.current).toEqual({ state: "connected", pendingWriteCount: 3, hasUnsavedWrites: true });
    advance(2_000);
    expect(result.current).toEqual({ state: "reconnecting", pendingWriteCount: 3, hasUnsavedWrites: true });
  });
});
```

Verify: `pnpm --filter @vexcms/react exec vitest run src/hooks/useVexConnectionStatus.test.tsx`.

### Step 4 — React: `AdminConnectionStatus` pill, unload guard, top-nav wiring [dev]

- [x] `hooks/useBeforeUnloadGuard.ts`; `useUnsavedChangesGuard` calls it
- [x] `admin/AdminConnectionStatus.tsx` + test
- [x] `AdminTopNav.tsx`: `ConnectionStatusOutlet` beside `CurrentUserDisplay` (both sidebar sides)
- [x] `viewSuite.ts` AdminTopNav cases: pill Connected, hidden by flag, override renders
- [x] `admin/index.ts`, `adminEntry.ts` exports

#### packages/react/src/hooks/useBeforeUnloadGuard.ts

```ts
"use client";

import { useEffect } from "react";

/**
 * Asks the browser to confirm a reload or tab close while `when` is `true`, through the native
 * `beforeunload` prompt (browsers forbid custom UI there). In-app navigation is not affected.
 *
 * @param props.when - Whether leaving the document should prompt right now.
 */
export function useBeforeUnloadGuard(props: { when: boolean }): void {
  useEffect(() => {
    if (!props.when) return;
    function handler(event: BeforeUnloadEvent): void {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [props.when]);
}
```

#### packages/react/src/admin/AdminConnectionStatus.tsx

```tsx
"use client";

import type { ReactNode } from "react";

import { VEX_CONNECTION_STATES, type VexConnectionState, type VexConnectionStatus } from "../hooks/useVexConnectionStatus";
import { Icon, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui";
import { cn } from "../utils/cn";

/** Props of {@link AdminConnectionStatus}, and of every `admin.components.connectionStatus` override. */
export interface AdminConnectionStatusProps {
  /** `useVexConnectionStatus()`'s value, read once by the top bar. */
  status: VexConnectionStatus;
  /** Positioning classes from the top bar. */
  className?: string;
}

const stateLabels: Record<VexConnectionState, string> = {
  connecting: "Connecting…",
  connected: "Connected",
  reconnecting: "Reconnecting…",
  offline: "Offline",
};

const dotClasses: Record<VexConnectionState, string> = {
  connecting: "bg-muted-foreground/60",
  connected: "bg-green-600 dark:bg-green-500",
  reconnecting: "bg-primary motion-safe:animate-pulse",
  offline: "bg-destructive",
};

/**
 * The admin top bar's connection pill: a status dot and a label (Connecting… / Connected /
 * Reconnecting… / Offline). While writes are pending on a dropped socket the dot becomes a warning
 * icon with a tooltip giving the count.
 *
 * Zero layout shift: every label is rendered into the same grid cell and only the active one is
 * visible, so the pill is always as wide as its longest label and a state change never moves its
 * neighbours. Below `lg` the label collapses to the dot alone, the same breakpoint the bar's
 * sign-out label and user name use. A visually hidden `role="status"` region, outside the tooltip
 * wrapper so it stays mounted, carries the label at every width and announces each change; being
 * absolutely positioned, it takes no flex gap in the bar.
 *
 * @param props - See {@link AdminConnectionStatusProps}.
 * @returns The pill and its live region.
 */
export function AdminConnectionStatus(props: AdminConnectionStatusProps): ReactNode {
  const { state, pendingWriteCount } = props.status;
  const showsWarning = props.status.hasUnsavedWrites && state !== "connected";
  const warningText = `${pendingWriteCount} ${pendingWriteCount === 1 ? "change" : "changes"} not saved yet`;

  const pill = (
    <span
      data-slot="connection-status"
      data-state={state}
      tabIndex={showsWarning ? 0 : undefined}
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-full border px-2.5 text-xs whitespace-nowrap text-muted-foreground",
        props.className,
      )}
    >
      <span aria-hidden="true" className="flex size-3.5 items-center justify-center">
        {showsWarning ? (
          <Icon name="TriangleAlert" size={14} className="text-destructive" />
        ) : (
          <span className={cn("size-2 rounded-full", dotClasses[state])} />
        )}
      </span>
      <span aria-hidden="true" className="hidden lg:grid">
        {VEX_CONNECTION_STATES.map((candidate) => (
          <span key={candidate} className={cn("[grid-area:1/1]", candidate === state ? "visible" : "invisible")}>
            {stateLabels[candidate]}
          </span>
        ))}
      </span>
    </span>
  );

  return (
    <>
      {showsWarning ? (
        <TooltipProvider delay={200}>
          <Tooltip>
            <TooltipTrigger render={pill} />
            <TooltipContent>{warningText}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        pill
      )}
      <span role="status" className="sr-only">
        {showsWarning ? `${stateLabels[state]}, ${warningText}` : stateLabels[state]}
      </span>
    </>
  );
}
```

#### packages/react/src/admin/AdminConnectionStatus.test.tsx

```tsx
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AdminConnectionStatus } from "./AdminConnectionStatus";

function pillOf(container: HTMLElement) {
  return container.querySelector('[data-slot="connection-status"]');
}

describe("AdminConnectionStatus", () => {
  it.each([
    ["connecting", "Connecting…"],
    ["connected", "Connected"],
    ["reconnecting", "Reconnecting…"],
    ["offline", "Offline"],
  ] as const)("announces the %s state", (state, label) => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state, pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    expect(getByRole("status")).toHaveTextContent(label);
    expect(pillOf(container)).toHaveAttribute("data-state", state);
  });

  it("renders every label into the pill and shows only the active one, so its width never changes", () => {
    const { container } = render(
      <AdminConnectionStatus status={{ state: "reconnecting", pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    const labels = Array.from(pillOf(container)?.querySelectorAll("[class*='grid-area']") ?? []);
    expect(labels.map((label) => [label.textContent, label.classList.contains("visible")])).toEqual([
      ["Connecting…", false],
      ["Connected", false],
      ["Reconnecting…", true],
      ["Offline", false],
    ]);
  });

  it("warns with the pending write count while disconnected", () => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state: "offline", pendingWriteCount: 2, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent("Offline, 2 changes not saved yet");
    expect(pillOf(container)).toHaveAttribute("tabindex", "0");
  });

  it("uses the singular for one pending write", () => {
    const { getByRole } = render(
      <AdminConnectionStatus status={{ state: "reconnecting", pendingWriteCount: 1, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent("Reconnecting…, 1 change not saved yet");
  });

  it("shows no warning during the grace period, while the pill still reads Connected", () => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state: "connected", pendingWriteCount: 1, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent(/^Connected$/);
    expect(pillOf(container)).not.toHaveAttribute("tabindex");
  });
});
```

#### packages/react/src/admin/AdminTopNav.tsx

New local component above `AdminTopNav`; rendered as
`<ConnectionStatusOutlet className="mr-2 shrink-0" />` after the left-side spacer and
`className="ml-2 shrink-0"` before the right-side spacer.

```tsx
function ConnectionStatusOutlet(props: { className?: string }): ReactNode {
  const config = useVexConfig();
  const status = useVexConnectionStatus();
  useBeforeUnloadGuard({ when: status.hasUnsavedWrites });
  if (!config.admin.connectionStatus) return null;
  return (
    <SlotOverrideOutlet
      slotId={SLOT_IDS.shell.connectionStatus}
      overrides={config.admin.components.connectionStatus as ComponentOverrideInput<ReactHKT, AdminConnectionStatusProps>[]}
      defaultComponent={AdminConnectionStatus}
      props={{ status, className: props.className }}
    />
  );
}
```

Verify: `pnpm --filter @vexcms/react exec vitest run src/admin/ src/clientDirective.test.ts`.

### Step 5 — React: `VexConfigErrorBanner` [dev]

- [x] `config/VexConfigErrorBanner.tsx` + test; root `index.ts` export

#### packages/react/src/config/VexConfigErrorBanner.tsx

```tsx
"use client";

import type { VexConfigErrorCategory, VexConfigErrorSummary } from "@vexcms/core";
import type { ReactNode } from "react";

import { Icon } from "../ui/Icon";
import { cn } from "../utils/cn";

const categoryCopy: Record<VexConfigErrorCategory, { title: string; description: string }> = {
  config: {
    title: "configuration",
    description: "A collection, field, global, or defineConfig option is invalid.",
  },
  access: {
    title: "access control",
    description: "The access rules reference a collection, field, or index that does not exist.",
  },
  auth: {
    title: "authentication",
    description: "The auth collections or the roles field disagree with the registered auth adapter.",
  },
  components: {
    title: "admin components",
    description: "An admin.components override or contribution is invalid.",
  },
  storage: {
    title: "storage",
    description:
      "A media collection or upload field references a storage adapter or media collection that is not registered.",
  },
  unexpected: {
    title: "unexpected",
    description: "Something threw while the config module was loading.",
  },
};

/**
 * Explains why the Vex config failed to load, in place of the admin (or the whole app, when the
 * client config itself failed). Renders from a {@link VexConfigErrorSummary} alone — no config
 * context, no framework components — so it works from a root layout, an admin page, or a
 * framework error file, on the server or the client.
 *
 * Shows the error's name and message only when the summary carries `detail` (development);
 * otherwise the category, the docs link and the framework digest, pointing at the server logs for
 * the rest.
 *
 * @param props.error - The summary from `loadVexConfigModule` or `summarizeVexConfigError`.
 * @param props.className - Layout classes from the caller.
 * @returns The banner.
 */
export function VexConfigErrorBanner(props: { error: VexConfigErrorSummary; className?: string }): ReactNode {
  const copy = categoryCopy[props.error.category];
  return (
    <section
      role="alert"
      data-category={props.error.category}
      className={cn(
        "mx-auto my-6 w-full max-w-2xl rounded-md border border-destructive/40 bg-destructive/5 p-5 text-sm",
        props.className,
      )}
    >
      <h2 className="flex items-center gap-2 text-base font-semibold text-destructive">
        <Icon name="TriangleAlert" size={16} aria-hidden="true" />
        The VexCMS config failed to load
      </h2>
      <p className="mt-2 text-foreground">{copy.description}</p>
      {props.error.detail ? (
        <pre className="mt-3 overflow-x-auto rounded bg-muted p-3 font-mono text-xs whitespace-pre-wrap text-foreground">
          {`${props.error.detail.name}: ${props.error.detail.message}`}
        </pre>
      ) : (
        <p className="mt-3 text-muted-foreground">The full error is in the server logs.</p>
      )}
      {props.error.digest ? (
        <p className="mt-2 font-mono text-xs text-muted-foreground">Digest: {props.error.digest}</p>
      ) : null}
      <a className="mt-3 inline-block font-medium underline underline-offset-4" href={props.error.docsUrl}>
        Fixing {copy.title} errors
      </a>
    </section>
  );
}
```

#### packages/react/src/config/VexConfigErrorBanner.test.tsx

```tsx
import { render } from "@testing-library/react";
import { VexStorageConfigError, summarizeVexConfigError } from "@vexcms/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VexConfigErrorBanner } from "./VexConfigErrorBanner";

const error = new VexStorageConfigError('Media collection(s) reference unregistered storage adapters: "images" → "s3".');

describe("VexConfigErrorBanner", () => {
  it("shows the category and docs link but never the message without detail", () => {
    const { getByRole, container } = render(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: false })} />,
    );
    expect(getByRole("alert")).toHaveTextContent("The VexCMS config failed to load");
    expect(getByRole("alert")).toHaveTextContent("The full error is in the server logs.");
    expect(getByRole("link", { name: "Fixing storage errors" })).toHaveAttribute(
      "href",
      "https://docs.vexcms.dev/guides/config-errors/#storage",
    );
    expect(container.textContent).not.toContain("images");
    expect(container.textContent).not.toContain("VexStorageConfigError");
  });

  it("shows the error's name and message with detail", () => {
    const { getByRole } = render(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: true })} />,
    );
    expect(getByRole("alert")).toHaveTextContent(
      'VexStorageConfigError: Media collection(s) reference unregistered storage adapters: "images" → "s3".',
    );
  });

  it("shows the framework digest when present", () => {
    const { getByText } = render(
      <VexConfigErrorBanner
        error={{ category: "unexpected", docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected", digest: "4242" }}
      />,
    );
    expect(getByText("Digest: 4242")).toBeInTheDocument();
  });

  it("server-renders without any provider", () => {
    const html = renderToString(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: false })} />,
    );
    expect(html).toContain("The VexCMS config failed to load");
  });
});
```

Verify: `pnpm --filter @vexcms/react exec vitest run src/config/VexConfigErrorBanner.test.tsx`.

### Step 6 — apps/test: pre-checks and error-file backstops [agent]

- [x] root `layout.tsx`: `async`, `loadVexConfigModule({ load: () => import("~/vex.config") })`, banner body on failure
- [x] admin `page.tsx`: client config before the gate (`access`), server config after; no static config import
- [x] admin `error.tsx`: banner when `isVexConfigError(error)`
- [x] `global-error.tsx` (new)

#### apps/test/src/app/global-error.tsx

```tsx
"use client";

import "./globals.css";

import { isVexConfigError, summarizeVexConfigError } from "@vexcms/core";
import { buttonVariants, cn, VexConfigErrorBanner } from "@vexcms/react";
import { useEffect } from "react";

/**
 * Last-resort boundary for errors the root layout itself throws. The root layout already turns a
 * Vex config failure into `VexConfigErrorBanner` on the server; this covers one that only throws
 * in the browser. Anything else gets a generic message and a retry.
 *
 * @param props.error - The thrown error; logged to the console.
 * @param props.reset - Re-renders the root.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        {isVexConfigError(error) ? (
          <VexConfigErrorBanner
            error={summarizeVexConfigError({ error, includeDetail: process.env.NODE_ENV === "development" })}
          />
        ) : (
          <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
            <h1 className="text-2xl font-semibold">Something went wrong</h1>
            <button className={cn(buttonVariants({ variant: "default" }))} onClick={reset} type="button">
              Try again
            </button>
          </div>
        )}
      </body>
    </html>
  );
}
```

Verify: `pnpm --filter test typecheck`. Live check on the running app (port 3020): a throwaway route
importing a module that throws `VexStorageConfigError` rendered the banner (with detail) in the SSR HTML.
`/admin` SSR HTML carries `data-slot="connection-status" data-state="connecting"`. In the browser,
closing the Convex socket while offline produced connected → reconnecting at 2.6 s → offline at 11 s,
then connected after going back online. The pill stayed 131.3 px wide at x 148.8 throughout, and was
36 px (dot only) at a 900 px viewport.

### Step 7 — apps/www and templates [agent]

- [x] apps/www: same four files as Step 6
- [x] base-nextjs: root `layout.tsx`, admin `page.tsx`, admin `error.tsx` (new, generic retry), `global-error.tsx` (new)
- [x] marketing-site: root `layout.tsx` (the overlay owns it; it inherits base's error files and admin page)

Verify: `pnpm --filter www typecheck`;
`pnpm --filter "@vexcms/*" --filter create-vexcms build && node scripts/verify-scaffold.mjs`.

### Step 8 — Docs and changeset [agent]

- [x] `guides/config-errors.mdx` (anchors `#config`, `#access`, `#auth`, `#components`, `#storage`, `#unexpected`)
- [x] `guides/admin-customization.mdx`: "Connection status" section + slot id
- [x] `.changeset/admin-connection-status-config-banner.md` (patch: core, react, create-vexcms)

Verify: `pnpm --filter docs build`; `dist/guides/config-errors/index.html` exists.

## Verification

`pnpm --filter @vexcms/core test`, `pnpm --filter @vexcms/react test`, `pnpm --filter @vexcms/core typecheck`,
`pnpm --filter @vexcms/react typecheck`, `pnpm --filter test typecheck`, `pnpm --filter www typecheck`,
`node scripts/verify-scaffold.mjs`.
