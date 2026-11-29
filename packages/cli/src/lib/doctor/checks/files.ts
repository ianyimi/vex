import { type AdoptionStep, ADOPTION_STEPS } from "../adoptionSteps.js";
import { findMissingFiles } from "../checkHelpers.js";
import { type ProjectSnapshot, toProjectPath } from "../projectSnapshot.js";
import type { DoctorCheck, DoctorCheckOutcome } from "../types.js";

function rootLayoutMountsProviders(snapshot: ProjectSnapshot): DoctorCheckOutcome {
  const layoutPath = toProjectPath({ snapshot, path: "src/app/layout.tsx" });
  const layout = snapshot.readText(layoutPath);
  if (layout?.includes("providers/client") && layout.includes("providers/server")) return { status: "pass" };
  return {
    status: "warn",
    detail: `${layoutPath} doesn't import ~/components/providers/server and ~/components/providers/client.`,
    fix: "Wrap the root layout's children in ServerProviders and ClientProviders.",
  };
}

const EXTRA_CHECKS: Record<string, (snapshot: ProjectSnapshot) => DoctorCheckOutcome> = {
  "root-providers": rootLayoutMountsProviders,
};

function toFileCheck(step: AdoptionStep): DoctorCheck {
  return {
    id: step.id,
    title: step.title,
    tier: step.tier,
    docsAnchor: step.docsAnchor,
    run: ({ snapshot }) => {
      const missing = findMissingFiles({ snapshot, files: step.files });
      if (step.tier === "optional") {
        return missing.length === 0
          ? { status: "pass" }
          : { status: "skip", detail: missing.length === step.files.length ? "Not set up." : `Missing: ${missing.join(", ")}` };
      }
      if (missing.length > 0) {
        return {
          status: "fail",
          detail: `Missing: ${missing.join(", ")}`,
          fix: `Add the files from the guide's "${step.title}" step.`,
        };
      }
      return EXTRA_CHECKS[step.id]?.(snapshot) ?? { status: "pass" };
    },
  };
}

const checksById: Record<string, DoctorCheck> = Object.fromEntries(
  ADOPTION_STEPS.map((step) => [step.id, toFileCheck(step)]),
);

/**
 * The file check for one adoption step.
 * @param id - An `ADOPTION_STEPS` id.
 * @returns The check.
 * @throws {Error} When `id` is not an adoption step.
 */
export function fileCheck(id: string): DoctorCheck {
  const check = checksById[id];
  if (!check) throw new Error(`Unknown adoption step: ${id}`);
  return check;
}
