import type { ProjectSnapshot } from "./projectSnapshot.js";

/** Every status a doctor check can report, in severity order. */
export const DOCTOR_CHECK_STATUSES = ["pass", "fail", "warn", "skip"] as const;

/**
 * - `pass` — the step is in place.
 * - `fail` — a required step is missing; `vex doctor` exits 1.
 * - `warn` — a heuristic couldn't confirm the step (e.g. a renamed import); never fails the run.
 * - `skip` — an optional step isn't set up, or the check couldn't run here (network off).
 */
export type DoctorCheckStatus = (typeof DOCTOR_CHECK_STATUSES)[number];

/** `required` checks decide the exit code; `optional` ones only report `pass` or `skip`. */
export type DoctorCheckTier = "required" | "optional";

/** What one check reports about the project. */
export interface DoctorCheckOutcome {
  status: DoctorCheckStatus;
  /** What was found or missing, e.g. the missing file paths. Never a secret value. */
  detail?: string;
  /** The action that resolves a `fail`/`warn`. */
  fix?: string;
}

/** One setup step `vex doctor` verifies. Ids are stable: the JSON output and `vex init` key on them. */
export interface DoctorCheck {
  id: string;
  title: string;
  tier: DoctorCheckTier;
  /** Heading anchor of the step in the add-to-existing-app guide. */
  docsAnchor: string;
  /** Reaches the network (the Convex deployment); skipped when network checks are off. */
  isNetwork?: boolean;
  run: (props: { snapshot: ProjectSnapshot }) => DoctorCheckOutcome | Promise<DoctorCheckOutcome>;
}

/** One check's outcome as it appears in the report. */
export interface DoctorCheckResult extends DoctorCheckOutcome {
  id: string;
  title: string;
  tier: DoctorCheckTier;
  docsUrl: string;
}

/** The full `vex doctor` result; `vex doctor --json` prints exactly this. */
export interface DoctorReport {
  schemaVersion: 1;
  /** `true` when no required check has status `fail`. */
  ok: boolean;
  checks: DoctorCheckResult[];
}

/** Doctor could not inspect the project at all (e.g. `--cwd` doesn't exist); `vex doctor` exits 2. */
export class DoctorUsageError extends Error {
  override name = "DoctorUsageError";
}
