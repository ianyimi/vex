import { resolve } from "node:path";

import { formatDoctorReport } from "../lib/doctor/formatDoctorReport.js";
import { runDoctor } from "../lib/doctor/runDoctor.js";
import { DoctorUsageError } from "../lib/doctor/types.js";

/** Options controlling how `vex doctor` runs. */
export interface DoctorOptions {
  cwd?: string;
  /** Print the report as JSON (`DoctorReport`) instead of text. */
  json?: boolean;
}

/**
 * Run `vex doctor`: check that this project has every piece VexCMS needs and print what's
 * missing. Reads files and, when `CONVEX_DEPLOYMENT` is set, lists the deployment's variable
 * names; never writes anything.
 * @param options - Working-directory and output-format overrides.
 * @returns The exit code: 0 when no required check failed, 1 when one did, 2 when the project
 *   couldn't be inspected.
 */
export async function doctorCommand(options: DoctorOptions = {}): Promise<number> {
  const cwd = options.cwd ? resolve(process.cwd(), options.cwd) : process.cwd();
  try {
    const report = await runDoctor({ cwd, includeNetwork: true });
    console.log(options.json ? JSON.stringify(report, null, 2) : formatDoctorReport({ report, cwd }));
    return report.ok ? 0 : 1;
  } catch (error) {
    if (!(error instanceof DoctorUsageError)) throw error;
    if (options.json) {
      console.log(JSON.stringify({ schemaVersion: 1, error: error.message }, null, 2));
    } else {
      console.error(error.message);
    }
    return 2;
  }
}
