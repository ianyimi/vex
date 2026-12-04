import { within } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { hydrateAndAssert, renderToServerString } from "../../../testing/ssrHydration";
import { DataTableFooter } from "./DataTableFooter";

describe("DataTableFooter", () => {
  // Regression: counts used the runtime's default locale, so a server and a
  // browser with different locales ("1,234" vs "1.234") failed hydration.
  it("hydrates its counts without a mismatch when the server's default locale differs", async () => {
    const element = createElement(DataTableFooter, {
      dataLength: 1200,
      totalCount: 4321,
      isInitialLoading: false,
      isDone: true,
    });
    const toLocaleString = Number.prototype.toLocaleString;
    // Simulate a server whose default locale groups with "." (e.g. de-DE).
    const spy = vi.spyOn(Number.prototype, "toLocaleString").mockImplementation(function (
      this: number,
      ...args: Parameters<number["toLocaleString"]>
    ) {
      return args[0] === undefined ? toLocaleString.call(this, "de-DE") : toLocaleString.apply(this, args);
    });
    const serverHtml = renderToServerString(element);
    spy.mockRestore();
    await hydrateAndAssert(serverHtml, element, async (container) => {
      expect(within(container).getByText(/Showing 1,200 of 4,321/)).toBeInTheDocument();
    });
  });
});
