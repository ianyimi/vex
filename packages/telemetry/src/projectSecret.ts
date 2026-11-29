import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function resolvePackageJsonPath(projectDir: string): string {
  return join(projectDir, "package.json");
}

function detectIndent(raw: string): string {
  const match = /\n([ \t]+)"/.exec(raw);
  return match ? match[1]! : "  ";
}

function readVexcmsProjectId(parsed: unknown): string | undefined {
  if (typeof parsed !== "object" || parsed === null) {
    return undefined;
  }
  const vexcms = (parsed as Record<string, unknown>).vexcms;
  if (typeof vexcms !== "object" || vexcms === null) {
    return undefined;
  }
  const projectId = (vexcms as Record<string, unknown>).projectId;
  return typeof projectId === "string" && projectId.length > 0 ? projectId : undefined;
}

/**
 * Reads the committed project secret from `package.json#vexcms.projectId`.
 *
 * @param props.projectDir - Absolute path to the project root.
 * @returns The secret, or `undefined` when `package.json` is unreadable,
 *   not valid JSON, or the field is missing, empty, or not a string.
 */
export function readProjectSecret(props: { projectDir: string }): string | undefined {
  try {
    const raw = readFileSync(resolvePackageJsonPath(props.projectDir), "utf8");
    return readVexcmsProjectId(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

/**
 * Ensures `package.json#vexcms.projectId` holds a secret, writing a random
 * 32-byte hex one when missing. The write preserves the file's detected
 * indentation and trailing newline. Never throws: any read, parse, or write
 * failure resolves to `undefined` rather than propagating.
 *
 * @param props.projectDir - Absolute path to the project root.
 * @returns The secret and whether this call created it, or `undefined` on
 *   failure.
 */
export function ensureProjectSecret(props: {
  projectDir: string;
}): { projectSecret: string; isCreated: boolean } | undefined {
  const path = resolvePackageJsonPath(props.projectDir);
  try {
    const raw = readFileSync(path, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return undefined;
    }
    const existing = readVexcmsProjectId(parsed);
    if (existing) {
      return { projectSecret: existing, isCreated: false };
    }
    const pkg = parsed as Record<string, unknown>;
    const vexcms = typeof pkg.vexcms === "object" && pkg.vexcms !== null ? (pkg.vexcms as Record<string, unknown>) : {};
    const projectSecret = randomBytes(32).toString("hex");
    pkg.vexcms = { ...vexcms, projectId: projectSecret };
    const indent = detectIndent(raw);
    const trailingNewline = raw.endsWith("\n") ? "\n" : "";
    writeFileSync(path, `${JSON.stringify(pkg, null, indent)}${trailingNewline}`);
    return { projectSecret, isCreated: true };
  } catch {
    return undefined;
  }
}
