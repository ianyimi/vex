import { TELEMETRY_DOCS_URL } from "./constants";

/**
 * Prints the one-line notice shown the moment `vex dev` creates
 * `vexcms.projectId` in `package.json`. Printed at most once per creation
 * (`ensureProjectSecret` only reports `isCreated` on the run that writes
 * the file), never suppressed by `hideRunNotice` — it reports a file write,
 * not a telemetry reminder.
 */
export function showTelemetryProjectIdNotice(): void {
  process.stderr.write(
    `[vex] Added vexcms.projectId to package.json — commit it; it ties dev and production telemetry to one project. Docs: ${TELEMETRY_DOCS_URL}\n`,
  );
}
