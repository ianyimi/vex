import { test } from "node:test";
import assert from "node:assert/strict";

import { OVERDUE_DAYS, findOverdue, findPendingAlerts, findPendingPullRequests } from "./alerts.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEWED_AT = "2026-12-02T10:00:00Z";

const alert = (overrides) => ({
  number: 310,
  package: "astro",
  advisoryUpdatedAt: "2026-11-14T03:04:26Z",
  ...overrides,
});

const ledgerWith = (items) => ({ version: 1, items });

test("an alert never reviewed is pending as new", () => {
  assert.deepEqual(
    findPendingAlerts({ alerts: [alert()], ledger: ledgerWith({}) }).map((row) => row.reason),
    ["new"],
  );
});

test("a reviewed alert stays quiet until its advisory changes after the review", () => {
  const ledger = ledgerWith({ "alert#310": { verdict: "dismiss", reviewedAt: REVIEWED_AT, report: "r.md" } });
  assert.deepEqual(findPendingAlerts({ alerts: [alert()], ledger }), []);

  const updated = alert({ advisoryUpdatedAt: "2026-12-05T00:00:00Z" });
  const [row] = findPendingAlerts({ alerts: [updated], ledger });
  assert.equal(row.reason, "advisory updated");
  assert.equal(row.lastVerdict, "dismiss");
});

test("only fix verdicts older than OVERDUE_DAYS are overdue", () => {
  const now = Date.parse(REVIEWED_AT) + (OVERDUE_DAYS + 1) * DAY_MS;
  const ledger = ledgerWith({
    "alert#310": { verdict: "fix", reviewedAt: REVIEWED_AT, report: "r.md" },
    "alert#311": { verdict: "dismiss", reviewedAt: REVIEWED_AT, report: "r.md" },
    "alert#312": { verdict: "fix", reviewedAt: new Date(now - DAY_MS).toISOString(), report: "r.md" },
  });
  const alerts = [alert(), alert({ number: 311 }), alert({ number: 312 })];
  assert.deepEqual(
    findOverdue({ alerts, ledger, now }).map((row) => row.number),
    [310],
  );
});

test("a reviewed Dependabot pull request is pending again once its head moves", () => {
  const ledger = ledgerWith({ "pr#94": { verdict: "merge", reviewedAt: REVIEWED_AT, headSha: "aaa" } });
  assert.deepEqual(findPendingPullRequests({ pullRequests: [{ number: 94, headSha: "aaa" }], ledger }), []);
  const [row] = findPendingPullRequests({ pullRequests: [{ number: 94, headSha: "bbb" }], ledger });
  assert.equal(row.reason, "new commits");
});
