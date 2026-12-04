import { render } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { formatDateFieldValue } from "../fields/date/utils";
import { hydrateAndAssert, renderToServerString } from "../testing/ssrHydration";
import { LocalDateTime } from "./LocalDateTime";

const TIME = {
  hidden: false,
  use12HourFormat: true,
  timePicker: { hour: true, minute: true, second: true },
} as const;

function format(value: number): string {
  return formatDateFieldValue({ value, time: TIME });
}

describe("LocalDateTime", () => {
  // The server runs in another timezone than the browser (simulated by
  // shifting local hours during `renderToString`; the test process is UTC).
  it("renders the server text on the server and hydrates to the browser text without a mismatch", async () => {
    const value = Date.UTC(2026, 8, 2, 23, 1, 42);
    const element = createElement(LocalDateTime, { value, format });

    const getHours = vi.spyOn(Date.prototype, "getHours").mockReturnValue(7);
    const serverHtml = renderToServerString(element);
    getHours.mockRestore();
    expect(serverHtml).toContain("Sep 2, 2026 7:01:42 AM");
    await hydrateAndAssert(serverHtml, element, async (hydrated) => {
      expect(hydrated).toHaveTextContent("Sep 2, 2026 11:01:42 PM");
    });
  });

  it("formats in the browser immediately on a client-only mount", () => {
    const value = Date.UTC(2026, 8, 2, 23, 1, 42);
    const { container } = render(createElement(LocalDateTime, { value, format }));
    expect(container).toHaveTextContent("Sep 2, 2026 11:01:42 PM");
  });
});
