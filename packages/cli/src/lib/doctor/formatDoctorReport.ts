import type { DoctorCheckStatus, DoctorReport } from "./types.js";

const STATUS_SYMBOLS: Record<DoctorCheckStatus, string> = {
  pass: "✔",
  fail: "✖",
  warn: "!",
  skip: "–",
};

/**
 * Render a doctor report for the terminal: one line per check, with the detail, fix and guide
 * link indented under every `fail` and `warn`, then a summary line.
 * @param props.report - The report from `runDoctor`.
 * @param props.cwd - The inspected directory, shown in the heading.
 * @returns Plain text (no color codes), ending without a trailing newline.
 */
export function formatDoctorReport(props: { report: DoctorReport; cwd: string }): string {
  const lines = [`VexCMS setup check — ${props.cwd}`, ""];
  for (const check of props.report.checks) {
    const title = check.tier === "optional" ? `${check.title} (optional)` : check.title;
    const isProblem = check.status === "fail" || check.status === "warn";
    lines.push(`${STATUS_SYMBOLS[check.status]} ${title}${!isProblem && check.detail ? ` — ${check.detail}` : ""}`);
    if (!isProblem) continue;
    if (check.detail) lines.push(`    ${check.detail}`);
    if (check.fix) lines.push(`    Fix: ${check.fix}`);
    lines.push(`    Guide: ${check.docsUrl}`);
  }
  const failed = props.report.checks.filter((check) => check.tier === "required" && check.status === "fail").length;
  const warned = props.report.checks.filter((check) => check.status === "warn").length;
  lines.push("");
  lines.push(
    failed === 0 && warned === 0
      ? "Every required step is in place."
      : `${failed} required ${failed === 1 ? "check" : "checks"} failed, ${warned} ${warned === 1 ? "warning" : "warnings"}.`,
  );
  return lines.join("\n");
}
