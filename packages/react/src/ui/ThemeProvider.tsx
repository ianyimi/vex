"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";

import { globalSingleton } from "../utils/globalSingleton";
import { useIsomorphicLayoutEffect } from "./datetime/input";

/**
 * Theme mode: light, dark, or system (respects `prefers-color-scheme`).
 */
export type Theme = "light" | "dark" | "system";

/**
 * Context value for the theme provider.
 */
interface ThemeContextValue {
  /** Current theme setting (may be "system"). */
  theme: Theme;
  /** Resolved theme (never "system" — either "light" or "dark"). */
  resolvedTheme: "light" | "dark";
  /** Set the theme and persist to localStorage. */
  setTheme: (theme: Theme) => void;
  /**
   * `false` on the server and the client's first render, `true` once the
   * provider's client effects have run. Only safe for UI rendered in the
   * provider's own commit: content inside a streamed `<Suspense>` boundary
   * can hydrate after this is already `true` and mismatch the server. Gate
   * such content on its own hydration instead (as `ThemeToggle` does).
   */
  mounted: boolean;
}

export const ThemeContext = globalSingleton("ui/ThemeProvider/ThemeContext", () =>
  createContext<ThemeContextValue | undefined>(undefined),
);

const STORAGE_KEY = "vex-theme";

/**
 * Reads the persisted theme, tolerating an absent or throwing Web Storage.
 *
 * `localStorage` is not universally reachable from a browser-like context:
 * Safari's private mode and any "block all cookies" setting make the property
 * access itself throw a `SecurityError`, and a jsdom/worker test environment
 * can expose the global without a backing store at all. An unguarded read
 * throws during the mount effect, which unmounts the whole admin shell — a
 * persisted colour preference is not worth that, so a failed read degrades to
 * "no stored preference" and leaves `defaultTheme` in place.
 *
 * Reached through `window`, never the bare global: Node exposes its own
 * experimental `globalThis.localStorage` that logs
 * "localStorage is not available because --localstorage-file was not provided"
 * on first touch, so a bare reference turns every server render into a warning.
 *
 * @param storageKey - The `localStorage` key holding the persisted theme.
 * @returns The stored theme, or `null` when unset, invalid, or unreadable.
 */
function readStoredTheme(storageKey: string): Theme | null {
  try {
    const stored =
      typeof window === "undefined" ? null : window.localStorage?.getItem(storageKey);
    return stored === "light" || stored === "dark" || stored === "system" ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Persists the theme, tolerating an absent or throwing Web Storage.
 *
 * Same failure modes as {@link readStoredTheme}, plus `QuotaExceededError`.
 * A failed write only costs persistence across reloads — the in-memory theme
 * still applies — so it is swallowed rather than propagated into the click
 * handler that triggered it.
 *
 * @param storageKey - The `localStorage` key to write.
 * @param theme - The theme to persist.
 */
function writeStoredTheme(storageKey: string, theme: Theme): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.setItem(storageKey, theme);
  } catch {
    // Persistence is best-effort; the applied theme is already in React state.
  }
}

/**
 * Framework-agnostic theme provider.
 *
 * Manages the `.dark` class on `<html>` and persists the user's preference to
 * `localStorage`. Respects the system `prefers-color-scheme` media query when
 * theme is set to `"system"`.
 *
 * **Does NOT depend on `next-themes`** — works in any React framework.
 *
 * Both effects are layout effects, not passive ones: a route the framework
 * renders entirely client-side (e.g. a thrown `notFound()` under `next dev`,
 * where the initial document is a minimal error shell and the real tree
 * streams in afterward) never ran `ThemeScript`'s inline script — a `<script>`
 * element React itself renders is never executed — so there is no
 * server-applied `.dark` class to agree or disagree with. A passive effect's
 * class write would still land one full post-paint tick late in that case; a
 * layout effect's write is part of the same pre-paint commit.
 *
 * @param props - Component props.
 * @param props.children - Child elements.
 * @param props.defaultTheme - Initial theme (default: `"system"`).
 * @param props.storageKey - localStorage key (default: `"vex-theme"`).
 * @returns The provider wrapping children with theme context.
 *
 * @example
 * ```tsx
 * // Wrap your app root
 * <ThemeProvider>
 *   <App />
 * </ThemeProvider>
 * ```
 */
export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = STORAGE_KEY,
  ...divProps
}: {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
} & ComponentPropsWithRef<"div">) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const [mounted, setMounted] = useState(false);

  // Restore the persisted theme BEFORE paint. The `.dark` effect below is a
  // layout effect too, and it runs first with `defaultTheme`: if the stored
  // theme only landed in a passive effect, a frame with the default theme's
  // `.dark` state could paint whenever the stored theme differs from it (and
  // every `transition-all` button visibly animates through that frame).
  // Setting state in a layout effect re-renders synchronously, before paint.
  useIsomorphicLayoutEffect(() => {
    const stored = readStoredTheme(storageKey);
    if (stored) {
      setThemeState(stored);
    }
  }, [storageKey]);

  // `mounted` flips in a plain `useEffect`, NOT a layout effect: a layout
  // effect is scheduled with the Suspense boundary it sits above
  // (`AdminLayout`'s sidebar, resolved via `use(authPromise)`), and React
  // defers/re-fires layout effects around a boundary's reveal
  // (`react.dev/reference/react/Suspense`) — the flip could stall. A passive
  // effect is guaranteed to run for every committed mount.
  useEffect(() => {
    setMounted(true);
  }, []);

  useIsomorphicLayoutEffect(() => {
    const html = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    function applyTheme() {
      const isDark = theme === "dark" || (theme === "system" && mediaQuery.matches);

      if (isDark) {
        html.classList.add("dark");
        setResolvedTheme("dark");
      } else {
        html.classList.remove("dark");
        setResolvedTheme("light");
      }
    }

    applyTheme();

    // Listen for system preference changes when theme is "system"
    if (theme === "system") {
      mediaQuery.addEventListener("change", applyTheme);
      return () => mediaQuery.removeEventListener("change", applyTheme);
    }
    return;
  }, [theme]);

  function setTheme(newTheme: Theme) {
    setThemeState(newTheme);
    writeStoredTheme(storageKey, newTheme);
  }

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, mounted }}>
      <div {...divProps}>{children}</div>
    </ThemeContext.Provider>
  );
}

/**
 * Hook to access the current theme and theme setter.
 *
 * Must be used inside a `<ThemeProvider>`.
 *
 * @returns The theme context value.
 * @throws {Error} When used outside `<ThemeProvider>`.
 *
 * @example
 * ```tsx
 * const { theme, setTheme } = useTheme();
 * setTheme("dark");
 * ```
 */
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
