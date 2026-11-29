import { describe, expect, it, vi } from "vitest";
import { TELEMETRY_DOCS_URL } from "./constants";
import { showTelemetryProjectIdNotice } from "./showTelemetryProjectIdNotice";

describe("showTelemetryProjectIdNotice", () => {
  it("prints the exact one-line notice", () => {
    const writeSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    showTelemetryProjectIdNotice();

    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(writeSpy.mock.calls[0]?.[0]).toBe(
      `[vex] Added vexcms.projectId to package.json — commit it; it ties dev and production telemetry to one project. Docs: ${TELEMETRY_DOCS_URL}\n`,
    );

    writeSpy.mockRestore();
  });
});
