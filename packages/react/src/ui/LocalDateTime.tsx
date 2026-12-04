"use client";

import type { ReactNode } from "react";
import { useIsHydrated } from "../hooks/useIsHydrated";

/**
 * Renders a timestamp formatted in the viewer's own timezone and clock,
 * without failing hydration.
 *
 * The server formats in ITS timezone (UTC on most hosts) and at its own
 * `Date.now()`, so its text can differ from the browser's. A text mismatch
 * makes React discard the server HTML up to the nearest `<Suspense>`
 * boundary — in the admin that is the document root, which strips `<html>`'s
 * `.dark` class and re-creates every element (buttons then animate through
 * the light theme).
 *
 * - **Server render:** the server-formatted text, so the slot already has
 *   its settled size on first paint (no layout shift).
 * - **Hydration render:** a placeholder the `suppressHydrationWarning` span
 *   tolerates; React keeps the server text in the DOM instead of patching it.
 * - **After hydration** (and on every client-only mount): the
 *   browser-formatted text replaces it.
 *
 * @param props.value - Unix timestamp in milliseconds.
 * @param props.format - Formats `value` for display (e.g. `formatDateFieldValue`,
 *   `formatDistanceToNow`). Called on the server and after hydration only.
 * @returns A `<span>` holding the formatted timestamp.
 */
export function LocalDateTime(props: { value: number; format: (value: number) => string }): ReactNode {
  const hydrated = useIsHydrated();
  const isServer = typeof window === "undefined";
  return (
    <span suppressHydrationWarning>{isServer || hydrated ? props.format(props.value) : ""}</span>
  );
}
