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
