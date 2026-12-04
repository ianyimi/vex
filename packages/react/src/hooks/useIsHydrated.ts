"use client";

import { useSyncExternalStore } from "react";

/**
 * No-op subscription: the snapshot never changes after hydration.
 *
 * @returns The (no-op) unsubscribe function.
 */
function subscribe(): () => void {
  return () => {};
}

/**
 * Whether this render is past hydration — `false` during SSR and the first
 * (hydration-matching) client render, `true` from the next commit onward
 * and on every client-only mount.
 *
 * Gate any output that depends on the client's environment (the local
 * timezone, `localStorage`, …) on this. A text mismatch during hydration
 * makes React discard the server HTML up to the nearest `<Suspense>` boundary
 * — in the admin that is the document root, which strips `<html>`'s `.dark`
 * class and re-creates every element on the page.
 *
 * @returns `true` once the client has hydrated.
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
