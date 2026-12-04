import { expect, test } from "@playwright/test";

import { discoverAdminRoutes } from "./adminRoutes";
import { settlePage } from "./settlePage";

/**
 * Records every `class` change on `<html>` from the first parsed byte, as
 * "had `.dark` before → has it after" pairs. Installed as an init script.
 */
function recordDarkClassChanges(): void {
  const changes: string[] = [];
  (window as unknown as { __darkClassChanges: string[] }).__darkClassChanges = changes;
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.target !== document.documentElement) {
        continue;
      }
      const before = (record.oldValue ?? "").split(/\s+/).includes("dark");
      const after = document.documentElement.classList.contains("dark");
      changes.push(`${before ? "dark" : "light"}→${after ? "dark" : "light"}:${record.oldValue === null ? "cleared" : "set"}`);
    }
  }).observe(document, { attributes: true, attributeFilter: ["class"], attributeOldValue: true, subtree: true });
}

/**
 * Regression (prod, developer report): admin buttons flashed the light theme
 * on load in dark mode. Two causes, both covered here on every admin route:
 *
 * - A timestamp formatted in the server's timezone failed hydration, and React
 *   rebuilt the page from the root, clearing every attribute on `<html>` —
 *   `.dark` included. The browser runs in a timezone the server can't share
 *   (UTC+14), so any timezone-dependent server text would mismatch.
 * - `ThemeProvider` applied its `"system"` default for a painted frame before
 *   restoring the stored theme. The stored theme (`dark`) differs from the
 *   emulated OS preference (`light`) to expose that frame.
 *
 * Once `ThemeScript` sets `.dark`, nothing may clear `<html>`'s class or
 * remove `.dark` for the rest of the load.
 */
test.describe("admin theme stability on load", () => {
  test.use({ colorScheme: "light", timezoneId: "Pacific/Kiritimati" });

  test("no admin route removes .dark from <html> after the theme script sets it", async ({ page }) => {
    test.setTimeout(300_000);
    const routes = await discoverAdminRoutes({ page });
    await page.addInitScript(() => localStorage.setItem("vex-theme", "dark"));
    await page.addInitScript(recordDarkClassChanges);

    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    for (const route of routes) {
      pageErrors.length = 0;
      await page.goto(route);
      await settlePage({ page });
      const changes = await page.evaluate(
        () => (window as unknown as { __darkClassChanges: string[] }).__darkClassChanges,
      );
      const afterFirstDark = changes.slice(changes.findIndex((change) => change.endsWith("→dark:set")) + 1);
      expect(afterFirstDark.filter((change) => change.includes("→light") || change.endsWith(":cleared")), route).toEqual([]);
      expect(pageErrors.filter((message) => /Minified React error #4(18|19|21|23|25)|Hydration/i.test(message)), route).toEqual([]);
    }
  });
});
