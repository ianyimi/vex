import { ADOPTION_GUIDE_URL } from "./adoptionSteps.js";
import { DEPENDENCY_CHECKS } from "./checks/dependencies.js";
import { ENV_CHECKS } from "./checks/env.js";
import { ENVIRONMENT_CHECKS } from "./checks/environment.js";
import { fileCheck } from "./checks/files.js";
import { CONVEX_HTTP_CHECK, CONVEX_SCHEMA_CHECK, GLOBAL_STYLES_CHECK, PATH_ALIAS_CHECK } from "./checks/wiring.js";
import { createProjectSnapshot } from "./projectSnapshot.js";
import type { DoctorCheck, DoctorCheckResult, DoctorReport } from "./types.js";

/** Every check, in the order the guide's steps run. */
export const DOCTOR_CHECKS: readonly DoctorCheck[] = [
  ...ENVIRONMENT_CHECKS,
  ...DEPENDENCY_CHECKS,
  PATH_ALIAS_CHECK,
  fileCheck("shared-modules"),
  fileCheck("convex-auth"),
  CONVEX_HTTP_CHECK,
  CONVEX_SCHEMA_CHECK,
  fileCheck("vex-config"),
  fileCheck("convex-functions"),
  fileCheck("nextjs-auth"),
  fileCheck("admin-route"),
  fileCheck("root-providers"),
  GLOBAL_STYLES_CHECK,
  ...ENV_CHECKS,
  fileCheck("auth-modal"),
  fileCheck("live-preview"),
  fileCheck("revalidate-route"),
  fileCheck("theme-script"),
  fileCheck("global-error"),
  fileCheck("access-helpers"),
];

/**
 * Run every doctor check against a project. Reads files only; never writes.
 * @param props.cwd - Absolute project directory.
 * @param props.includeNetwork - Run checks that reach the Convex deployment; when `false` they report `skip`.
 * @param props.checks - Checks to run; defaults to {@link DOCTOR_CHECKS}.
 * @returns The report. A check that throws is reported as `fail` with the error message.
 * @throws {DoctorUsageError} When `cwd` isn't a directory.
 */
export async function runDoctor(props: {
  cwd: string;
  includeNetwork: boolean;
  checks?: readonly DoctorCheck[];
}): Promise<DoctorReport> {
  const snapshot = createProjectSnapshot({ cwd: props.cwd });
  const checks: DoctorCheckResult[] = [];
  for (const check of props.checks ?? DOCTOR_CHECKS) {
    const base = {
      id: check.id,
      title: check.title,
      tier: check.tier,
      docsUrl: `${ADOPTION_GUIDE_URL}#${check.docsAnchor}`,
    };
    if (check.isNetwork && !props.includeNetwork) {
      checks.push({ ...base, status: "skip", detail: "Network checks are off." });
      continue;
    }
    try {
      checks.push({ ...base, ...(await check.run({ snapshot })) });
    } catch (error) {
      checks.push({
        ...base,
        status: "fail",
        detail: `The check crashed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
  return {
    schemaVersion: 1,
    ok: !checks.some((check) => check.tier === "required" && check.status === "fail"),
    checks,
  };
}
