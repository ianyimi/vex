/**
 * Ledger for the `security-review` skill: which Dependabot alerts and
 * Dependabot pull requests on the repo were reviewed, and which need a
 * review now.
 *
 * `pending` prints `{ securityUpdates, alerts, overdue, pullRequests }` as JSON:
 * - `securityUpdates`: whether the repo's "Dependabot security updates"
 *   setting is on (when off, no alert ever gets an automatic pull request).
 * - `alerts`: open alerts never reviewed (`reason: "new"`), or reviewed
 *   before their advisory last changed (`reason: "advisory updated"`).
 * - `overdue`: open alerts recorded as `fix` more than `OVERDUE_DAYS` ago —
 *   the plan said fix, and the alert is still open.
 * - `pullRequests`: open pull requests authored by Dependabot that were never
 *   reviewed, or whose head moved since their review.
 *
 * `record --alert <n> | --pr <n> --verdict <verdict> --report <path>` stores
 * a review of the item's current state, stamped now.
 *
 * The ledger is `docs/security/ledger.json` in the harness directory that
 * holds this skill, resolved from this file's real path so it works when
 * `.agent` is a symlink. Exit codes: `0` ok, `1` bad arguments, `2` a `gh`
 * call failed.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const agentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ledgerPath = path.join(agentDir, "docs/security/ledger.json");

export const VERDICTS = {
  alert: ["fix", "dismiss", "no-fix", "blocked", "needs-maintainer"],
  pr: ["merge", "reland", "close", "needs-maintainer"],
};

export const OVERDUE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reduces one alert from the REST API to the fields a review reads.
 *
 * @param {object} alert - One element of `GET /repos/{owner}/{repo}/dependabot/alerts`.
 * @returns {object} The flattened alert.
 */
export function summarizeAlert(alert) {
  const advisory = alert.security_advisory;
  const vulnerability = alert.security_vulnerability;
  return {
    number: alert.number,
    url: alert.html_url,
    severity: advisory.severity,
    ghsa: advisory.ghsa_id,
    cve: advisory.cve_id,
    summary: advisory.summary,
    package: alert.dependency.package.name,
    ecosystem: alert.dependency.package.ecosystem,
    manifest: alert.dependency.manifest_path,
    relationship: alert.dependency.relationship,
    scope: alert.dependency.scope,
    vulnerableRange: vulnerability.vulnerable_version_range,
    patched: vulnerability.first_patched_version?.identifier ?? null,
    createdAt: alert.created_at,
    advisoryUpdatedAt: advisory.updated_at,
  };
}

/**
 * Picks the open alerts that need a review: never reviewed, or reviewed
 * before their advisory last changed (a widened range, a new patched version).
 *
 * @param {{ alerts: object[], ledger: object }} props - Summarized open alerts and the ledger.
 * @returns {object[]} The alerts to review, each with a `reason`.
 */
export function findPendingAlerts(props) {
  const { alerts, ledger } = props;
  return alerts.flatMap((alert) => {
    const entry = ledger.items[`alert#${alert.number}`];
    if (!entry) return [{ ...alert, reason: "new" }];
    if (Date.parse(alert.advisoryUpdatedAt) > Date.parse(entry.reviewedAt)) {
      return [{ ...alert, reason: "advisory updated", lastVerdict: entry.verdict, lastReport: entry.report }];
    }
    return [];
  });
}

/**
 * Finds open alerts whose review said `fix` more than `OVERDUE_DAYS` ago.
 *
 * @param {{ alerts: object[], ledger: object, now: number }} props - Summarized open alerts, the ledger, and the current time in ms.
 * @returns {object[]} One row per overdue alert.
 */
export function findOverdue(props) {
  const { alerts, ledger, now } = props;
  return alerts.flatMap((alert) => {
    const entry = ledger.items[`alert#${alert.number}`];
    if (entry?.verdict !== "fix") return [];
    const days = Math.floor((now - Date.parse(entry.reviewedAt)) / DAY_MS);
    return days > OVERDUE_DAYS ? [{ number: alert.number, package: alert.package, days, report: entry.report }] : [];
  });
}

/**
 * Picks the open Dependabot pull requests that need a review: never
 * reviewed, or whose head commit changed since (Dependabot rebased it).
 *
 * @param {{ pullRequests: object[], ledger: object }} props - Open Dependabot pull requests and the ledger.
 * @returns {object[]} The pull requests to review, each with a `reason`.
 */
export function findPendingPullRequests(props) {
  const { pullRequests, ledger } = props;
  return pullRequests.flatMap((pr) => {
    const entry = ledger.items[`pr#${pr.number}`];
    if (!entry) return [{ ...pr, reason: "new" }];
    if (entry.headSha !== pr.headSha) return [{ ...pr, reason: "new commits", lastVerdict: entry.verdict }];
    return [];
  });
}

function gh(args) {
  try {
    return execFileSync("gh", args, { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const detail = error.code === "ENOENT" ? "gh is not installed" : error.stderr?.toString().trim() || error.message;
    process.stderr.write(`alerts: gh ${args.slice(0, 2).join(" ")} failed — ${detail}\n`);
    process.exit(2);
  }
}

function repoName() {
  return process.env.GITHUB_REPOSITORY ?? JSON.parse(gh(["repo", "view", "--json", "nameWithOwner"])).nameWithOwner;
}

function listOpenAlerts(repo) {
  // `--paginate --slurp` returns one array per page.
  const pages = JSON.parse(gh(["api", "--paginate", "--slurp", `repos/${repo}/dependabot/alerts?state=open&per_page=100`]));
  return pages.flat().map(summarizeAlert);
}

function listDependabotPullRequests(repo) {
  const fields = "number,title,url,baseRefName,headRefName,headRefOid,createdAt,labels";
  const rows = JSON.parse(gh(["pr", "list", "--repo", repo, "--author", "app/dependabot", "--state", "open", "--json", fields]));
  return rows.map((pr) => ({
    number: pr.number,
    title: pr.title,
    url: pr.url,
    base: pr.baseRefName,
    head: pr.headRefName,
    headSha: pr.headRefOid,
    createdAt: pr.createdAt,
    labels: pr.labels.map((label) => label.name),
  }));
}

function readLedger() {
  if (!fs.existsSync(ledgerPath)) return { version: 1, items: {} };
  return JSON.parse(fs.readFileSync(ledgerPath, "utf-8"));
}

function writeLedger(ledger) {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function fail(message) {
  process.stderr.write(`alerts: ${message}\n`);
  process.exit(1);
}

function pending() {
  const repo = repoName();
  const alerts = listOpenAlerts(repo);
  const pullRequests = listDependabotPullRequests(repo);
  const ledger = readLedger();
  const result = {
    securityUpdates: JSON.parse(gh(["api", `repos/${repo}/automated-security-fixes`])).enabled,
    alerts: findPendingAlerts({ alerts, ledger }),
    overdue: findOverdue({ alerts, ledger, now: Date.now() }),
    pullRequests: findPendingPullRequests({ pullRequests, ledger }),
  };
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

function record(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      alert: { type: "string" },
      pr: { type: "string" },
      verdict: { type: "string" },
      report: { type: "string" },
    },
  });
  if (Boolean(values.alert) === Boolean(values.pr)) fail("pass exactly one of --alert <n> or --pr <n>");
  const kind = values.alert ? "alert" : "pr";
  const number = Number(values.alert ?? values.pr);
  if (!Number.isInteger(number) || number <= 0) fail(`--${kind} must be a positive integer`);
  if (!VERDICTS[kind].includes(values.verdict)) fail(`--verdict for ${kind} must be one of ${VERDICTS[kind].join(", ")}`);
  if (!values.report) fail("--report <path> is required (the run's report under docs/security/reviews/)");

  const repo = repoName();
  const entry = { kind, number, verdict: values.verdict, reviewedAt: new Date().toISOString(), report: values.report };
  if (kind === "alert") {
    const alert = summarizeAlert(JSON.parse(gh(["api", `repos/${repo}/dependabot/alerts/${number}`])));
    Object.assign(entry, { package: alert.package, ghsa: alert.ghsa });
  } else {
    const pr = JSON.parse(gh(["pr", "view", String(number), "--repo", repo, "--json", "title,headRefOid"]));
    Object.assign(entry, { title: pr.title, headSha: pr.headRefOid });
  }

  const ledger = readLedger();
  ledger.items[`${kind}#${number}`] = entry;
  writeLedger(ledger);
  process.stdout.write(`alerts: recorded ${kind} #${number} as ${values.verdict} (${values.report})\n`);
}

function main() {
  const [command, ...argv] = process.argv.slice(2);
  if (command === "pending") pending();
  else if (command === "record") record(argv);
  else fail("usage: alerts.mjs pending | record (--alert <n> | --pr <n>) --verdict <verdict> --report <path>");
}

if (fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
