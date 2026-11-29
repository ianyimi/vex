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
