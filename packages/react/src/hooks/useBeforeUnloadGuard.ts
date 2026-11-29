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
