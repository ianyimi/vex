import { describe, expect, it } from "vitest";

import { formatDoctorReport } from "./formatDoctorReport";

describe("formatDoctorReport", () => {
  it("prints passes inline and indents fix and guide under problems", () => {
    const text = formatDoctorReport({
      cwd: "/work/app",
      report: {
        schemaVersion: 1,
        ok: false,
        checks: [
          { id: "node-version", title: "Node.js 22 or later", tier: "required", status: "pass", detail: "Node.js 22.11.0", docsUrl: "u#a" },
          {
            id: "admin-route",
            title: "Admin route",
            tier: "required",
            status: "fail",
            detail: "Missing: app/unauthorized/page.tsx",
            fix: 'Add the files from the guide\'s "Admin route" step.',
            docsUrl: "https://docs.vexcms.dev/guides/add-to-existing-app/#admin-route",
          },
          { id: "convex-http", title: "Convex HTTP auth routes", tier: "required", status: "warn", detail: "no route", docsUrl: "u#b" },
          { id: "live-preview", title: "Live preview", tier: "optional", status: "skip", detail: "Not set up.", docsUrl: "u#c" },
        ],
      },
    });

    expect(text).toBe(
      [
        "VexCMS setup check — /work/app",
        "",
        "✔ Node.js 22 or later — Node.js 22.11.0",
        "✖ Admin route",
        "    Missing: app/unauthorized/page.tsx",
        '    Fix: Add the files from the guide\'s "Admin route" step.',
        "    Guide: https://docs.vexcms.dev/guides/add-to-existing-app/#admin-route",
        "! Convex HTTP auth routes",
        "    no route",
        "    Guide: u#b",
        "– Live preview (optional) — Not set up.",
        "",
        "1 required check failed, 1 warning.",
      ].join("\n"),
    );
  });

  it("confirms when nothing is missing", () => {
    expect(
      formatDoctorReport({ cwd: "/a", report: { schemaVersion: 1, ok: true, checks: [] } }).endsWith(
        "Every required step is in place.",
      ),
    ).toBe(true);
  });
});
