---
status: draft
spec_id: 2026-11-28-runtime-telemetry
touches:
  - packages/telemetry/**
  - packages/core/src/config/**
  - packages/cli/src/**
  - packages/cli/README.md
  - packages/create-vexcms/src/**
  - packages/create-vexcms/README.md
  - packages/next/src/NextAdminPage.tsx
  - packages/next/package.json
  - apps/www/convex/**
  - apps/www/src/**
  - apps/www/package.json
  - apps/test/convex/**
  - apps/test/src/vexcms/collections/**
  - apps/test/src/db/constants/index.ts
  - apps/test/src/auth/access.ts
  - apps/test/package.json
  - apps/test/vitest.config.ts
  - apps/docs/src/content/docs/guides/telemetry.mdx
  - .changeset/**
  - .agent/docs/product/v0.1.0-launch-plan.md
  - .agent/docs/product/v0.1.0-final-sprint.md
  - .agent/docs/business/plan/06-go-to-market.md
prompt_version: 1
---

# 2026-11-28-runtime-telemetry — Spec

## Overview

Finishes launch-plan **M** as **TEL** (task 25b, D14-2/D14-3). CLI events today carry a
per-machine project id and post to a hostname that has no DNS record, so nothing has ever been
received. This spec commits a random project secret to `package.json`, gives CLI config payloads
stable hashed resource ids, adds Payload-style runtime events (`server-init`, `admin-init`) from
`NextAdminPage`, and ships the production receiver on www behind `telemetry.vexcms.dev`. It is the
data source for the north star, weekly active admin deployments.

## Design Decisions

1. **The project secret lives in `package.json#vexcms.projectId`; events send only
   `projectId = sha256("vexcms-project\0" + secret)`.** The raw secret salts the CLI's resource-id
   hashes, so the receiver, which only ever sees the hash, can't reverse slug hashes with a
   dictionary. Public repos already publish their config, so nothing extra leaks there.
2. **`create-vexcms` writes the secret; `vex dev` writes it silently when missing, plus one line
   on stderr.** Templates never ship one. `vex deploy` and `vex telemetry status` read it but
   never write it: CI must not mutate the tree.
3. **Nothing new is written in user projects and no user code changes.** Next's output tracing
   doesn't include `package.json` in the admin page's function (checked:
   `apps/www/.next/server/app/(vexcms)/admin/[[...path]]/page.js.nft.json`), so the running site
   never has the secret. Instead it sends
   `deploymentId = sha256("vexcms-deployment\0" + <Convex deployment name>)`, taken from
   `NEXT_PUBLIC_CONVEX_URL`, which the admin already needs. This replaces the plan's
   "copied into the generated module" (developer, 2026-11-28).
4. **CLI events carry both `projectId` and `deploymentId`.** The receiver keeps a deployment →
   project map. `vex dev` reads the dev deployment from `resolveConvexUrl`, and `vex deploy` reads
   the prod deployment from `CONVEX_DEPLOY_KEY` (`prod:<name>|…`). Preview deploy keys carry no
   deployment name, so their events have no `deploymentId`.
5. **`vex deploy` sends in CI (`deploy` events only); `dev` stays off in CI.** Each production
   deploy then reports the production config and refreshes the deployment link.
6. **Payload v2 (`schemaVersion: 2`).** The receiver drops v1 with a 204. No v1 data exists, and
   published alphas keep posting v1, so they can never double-count.
7. **Runtime events match Payload's shape.** `server-init` fires on the first `NextAdminPage`
   render per server process and carries a positional config snapshot. `admin-init` fires at
   most once per server process per editor per UTC day. Payload's own code has no daily dedupe;
   the dedupe comes from D14-3.
8. **Runtime hashing never relies on a guessable input.**
   - `editorId = hashTelemetryValue({ salt: deploymentName, value: userId })`. Convex and Better
     Auth user ids are random, so the hash can't be reversed even though the salt is guessable.
   - No domain hash. `hostKind` (`localhost` / `vercelPreview` / `custom` / `unknown`) replaces
     it, because domains are guessable.
   - Runtime config snapshots use positional ids (`c1`, `g1`, …). The running site has no
     secret, and hashing slugs with the deployment name would be reversible. Day-over-day
     growth shows in counts and features.
9. **Resource ids in hashed mode.** Collections are `c_<16 hex>` from `"collection:" + slug`; the
   same pattern gives `g_` globals, `m_` media and `k_` block definitions. Fields stay positional
   inside their parent (`c_ab12….f3`): field names are the easiest to guess, and a stable parent
   is enough to follow growth. Hashes are truncated to 16 hex characters (64 bits) to keep `fields`
   paths short.
10. **Sending.** `NextAdminPage` reads `host` before rendering and hands the send to Next's
    `after()`. The send is never awaited in render, and `after` keeps it alive on serverless
    (Payload's bare `void fetch` can be cut off when the function freezes). Peer `next >=15.1.0`.
11. **One framework-agnostic runtime sender (`@vexcms/telemetry/runtime`).** The adapter supplies
    the host, the caller, the config, the Convex URL and a `schedule` callback, so the future
    TanStack adapter is one call.
12. **Opt-outs.**
    - `DO_NOT_TRACK` and `VEX_TELEMETRY_DISABLED` work everywhere.
    - `defineServerConfig({ server: { telemetry: false } })` resolves to
      `config.telemetry.enabled === false`. It covers runtime events and every CLI event sent
      after the config loads. It can't cover failures before the config loads, or
      `create-vexcms`; the docs say so.
    - Runtime has no CI detection, because Vercel sets `VERCEL=1` at runtime.
    - `VEX_TELEMETRY_DEBUG` prints instead of sending.
13. **Receiver on www's Convex deployment, as four VexCMS collections.** The tables are
    `telemetryCliEvents`, `telemetryProjects`, `telemetryDeployments` and
    `telemetryDeploymentDays`; this mirrors apps/test's receiver.
    - **Who sees them:** the signed-in `admin` role reads them (saved views included) and can
      never write. The `user` role, which `anonRole` resolves to (the public demo), is denied
      by its existing `"*": false`.
    - **Retired:** the separate production Convex project and the apps/test receiver.
14. **Routing.** `DEFAULT_TELEMETRY_ENDPOINT = "https://telemetry.vexcms.dev"`. Vercel routes that
    host to `vexcms.dev/api/telemetry`. The Next route forwards to Convex's `/telemetry/events`
    HTTP action with the attested-IP headers, mirroring `withClientIpAttestation` and its
    `AUTH_PROXY_SECRET`.
15. **Abuse handling.**
    - Validation: Convex validators that reject unknown keys; `config` stays `v.any()`.
    - A 512 KB body cap.
    - `@convex-dev/rate-limiter` with three limits: per attested IP, keyed by `hashClientIp`; per
      `projectId`/`deploymentId`; one global ceiling. Unattested requests share one bucket.
      Nothing stores an IP.
    - A Vercel Firewall rule on `/api/telemetry` (a [dev] step).
16. **Counting.**
    - Runtime events upsert one `telemetryDeploymentDays` row per (`deploymentId`, UTC `day`,
      `nodeEnv`). Each row holds:
      - an increment per event received;
      - distinct `editorIds`, capped at `TELEMETRY_DAY_EDITOR_CAP`, plus `editorCount`;
      - the `hostKinds` seen;
      - `latestConfig`, the last `server-init` snapshot that day.
    - CLI events go into the raw `telemetryCliEvents` log and update the derived
      `telemetryProjects` row (ported).
    - North star: distinct `deploymentId`s with at least one `nodeEnv: "production"` day row
      where `adminInitCount > 0` in the trailing 7 days. Development use is recorded but not
      counted.
17. **Retention: indefinite. Deletion by email (hello@vexcms.dev) with the id `vex telemetry
    status` prints.** An internal mutation, `deleteTelemetryProject`, removes every row tied to
    a `projectId`. `deleteTelemetryDeployment` does the same for a `deploymentId` that has no
    project link.
18. **Wording is "pseudonymous"** (developer, 2026-11-28, revised from "anonymous" the same
    day). The ids are stable on purpose, and `editorId` is a per-person hash the site owner
    could re-link, so under the GDPR this is pseudonymous personal data: collected on
    legitimate interest, held by the maintainers only, deletable on request. No IP, raw user
    id, domain or reversible hash is sent. The consent/legal review confirms the wording and
    the legal basis before Release.
19. **www opts out** (`telemetry: false`), so the vendor's own demo never counts.

Mirrors: CLI wiring mirrors `2026-10-26-build-time-telemetry` (`recordTelemetryEvent`, the
notice, the settings file). The receiver mirrors `apps/test/convex/{http.ts,telemetry/*}` and its
collections. Rate limiting mirrors `apps/www/convex/auth/rateLimits.ts`. The proxy route mirrors
`withClientIpAttestation` in `apps/www/src/auth/serverUtils.ts`.

## Out of Scope

- TanStack runtime events (no TanStack admin adapter exists).
- A `VEXCMS_SECRET` shared with auth adapters (separate spec if wanted; adding fields later means
  schemaVersion 3).
- Self-serve deletion (`vex telemetry forget`).
- Linking telemetry to a customer (post-0.1.0, opt-in, paid).
- The weekly metrics dashboard (§ 7 item; reads `telemetryDeploymentDays`).
- Per-collection tracking in runtime snapshots (positional by decision 8).
- Changing the per-machine settings file, `machineId` or the first-run notice mechanism.

## Implementation

### Step 1 — Project secret, ids and payload v2 constants [agent]
Why: every later step needs the committed project secret, the hashed `projectId`, the hashed `deploymentId` and schemaVersion 2.

- [ ] `constants.ts`: `TELEMETRY_SCHEMA_VERSION = 2`; `TELEMETRY_EVENTS` = `dev`/`deploy`/`create`; `TELEMETRY_RUNTIME_EVENTS` = `server-init`/`admin-init`; `DEFAULT_TELEMETRY_ENDPOINT = "https://telemetry.vexcms.dev"` (Vercel routes that host to `vexcms.dev/api/telemetry`); `TELEMETRY_HASH_LENGTH = 16`
- [ ] `src/hashTelemetryValue.ts`: `hashTelemetryValue({ salt, value })` = sha256(salt + "\0" + value), hex truncated to `TELEMETRY_HASH_LENGTH`
- [ ] `src/projectSecret.ts`: `readProjectSecret({ projectDir })` reads `package.json#vexcms.projectId`; `ensureProjectSecret({ projectDir })` writes a random 32-byte hex one when missing (keeps the file's indent and trailing newline), returns `{ projectSecret, isCreated }`; unreadable/unwritable → `undefined`, never throws
- [ ] `src/projectId.ts`: `createProjectId({ projectSecret })` = full sha256 hex of `"vexcms-project\0" + secret` (replaces the per-machine salt+path id)
- [ ] `src/deploymentId.ts`: `resolveConvexDeploymentName({ convexUrl })` (first host label for `*.convex.cloud`/`*.convex.site`, else the whole host), `parseDeployKeyDeploymentName({ deployKey })` (`prod:<name>|…`, `dev:<name>|…`; preview keys → `undefined`), `createDeploymentId({ deploymentName })` = sha256 of `"vexcms-deployment\0" + name`
- [ ] Tests for each, with exact digests

`recordTelemetryEvent.ts`'s `createProjectId` call site is patched here to the new signature so the package keeps typechecking; it is a stopgap — Step 4 replaces `buildTelemetryEvent`/`recordTelemetryEvent` wholesale (`projectSecret`, `deploymentName`, `isConfigDisabled` props, `TelemetryEvent` → `CliTelemetryEvent`, optional `projectId`). `anonymizeConfig`'s callers (`packages/cli/src/commands/{dev,deploy,telemetry}.ts`) are untouched by this step and by Step 2 — their `anonymizeConfig({ config })` calls break only `@vexcms/cli`'s typecheck, which Step 2's `Verify` does not run; Step 4 updates them alongside the CLI's own event-building rewrite.

#### packages/telemetry/src/constants.ts

4 edits; everything else (the doc comments on `TELEMETRY_DOCS_URL`, `TELEMETRY_TIMEOUT_MS`, `TELEMETRY_DEV_TIMEOUT_MS`, `TELEMETRY_MAX_BODY_BYTES`, `TELEMETRY_ENV`) is unchanged.

**1 — `TELEMETRY_SCHEMA_VERSION`.**

```ts
/** Current shape version stamped on every outgoing `CliTelemetryEvent`/`RuntimeTelemetryEvent`. */
export const TELEMETRY_SCHEMA_VERSION = 2;
```

**2 — `DEFAULT_TELEMETRY_ENDPOINT`.**

```ts
/** HTTP endpoint telemetry events are POSTed to unless overridden by `VEX_TELEMETRY_ENDPOINT`. Vercel routes this host to `vexcms.dev/api/telemetry`. */
export const DEFAULT_TELEMETRY_ENDPOINT = "https://telemetry.vexcms.dev";
```

**3 — new `TELEMETRY_HASH_LENGTH`, beside `TELEMETRY_MAX_BODY_BYTES`.**

```ts
/** Hex characters kept from a sha256 digest produced by `hashTelemetryValue` — 64 bits, short enough to keep `fields` paths and hashed resource ids compact. */
export const TELEMETRY_HASH_LENGTH = 16;
```

**4 — new `TELEMETRY_RUNTIME_EVENTS`, directly after `TELEMETRY_EVENTS`.**

```ts
/** Runtime (deployed-admin) events each server process emits at most once per dedupe key. */
export const TELEMETRY_RUNTIME_EVENTS = ["server-init", "admin-init"] as const;
```

#### packages/telemetry/src/hashTelemetryValue.ts

```ts
import { createHash } from "node:crypto";

import { TELEMETRY_HASH_LENGTH } from "./constants";

/**
 * Derives a non-reversible, stable identifier from a salted value — the
 * shared primitive behind every hashed telemetry id (project, deployment,
 * resource, editor).
 *
 * @param props.salt - Value namespacing the hash so the same `value` under
 *   a different salt never collides.
 * @param props.value - The value being hashed.
 * @returns The first {@link TELEMETRY_HASH_LENGTH} hex characters of the
 *   sha256 digest of `salt + "\0" + value`.
 */
export function hashTelemetryValue(props: { salt: string; value: string }): string {
  return createHash("sha256")
    .update(`${props.salt}\0${props.value}`)
    .digest("hex")
    .slice(0, TELEMETRY_HASH_LENGTH);
}
```

#### packages/telemetry/src/hashTelemetryValue.test.ts

```ts
import { describe, expect, it } from "vitest";

import { hashTelemetryValue } from "./hashTelemetryValue";

describe("hashTelemetryValue", () => {
  it("matches the known digest of \"fixed-salt\\0hello\", truncated to 16 hex characters", () => {
    expect(hashTelemetryValue({ salt: "fixed-salt", value: "hello" })).toBe("929d1a2d7944bd52");
  });

  it("matches the known digest of \"a\\0b\", truncated to 16 hex characters", () => {
    expect(hashTelemetryValue({ salt: "a", value: "b" })).toBe("59b271ae1bbcb1d3");
  });

  it("returns exactly 16 lowercase hex characters", () => {
    expect(hashTelemetryValue({ salt: "salt", value: "value" })).toMatch(/^[0-9a-f]{16}$/);
  });

  it("is deterministic for the same salt and value", () => {
    const first = hashTelemetryValue({ salt: "salt", value: "value" });
    const second = hashTelemetryValue({ salt: "salt", value: "value" });

    expect(first).toBe(second);
  });

  it("differs when the salt differs", () => {
    expect(hashTelemetryValue({ salt: "salt-a", value: "value" })).not.toBe(
      hashTelemetryValue({ salt: "salt-b", value: "value" }),
    );
  });

  it("differs when the value differs", () => {
    expect(hashTelemetryValue({ salt: "salt", value: "value-a" })).not.toBe(
      hashTelemetryValue({ salt: "salt", value: "value-b" }),
    );
  });
});
```

#### packages/telemetry/src/projectSecret.ts

```ts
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
```

#### packages/telemetry/src/projectSecret.test.ts

```ts
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ensureProjectSecret, readProjectSecret } from "./projectSecret";

describe("readProjectSecret / ensureProjectSecret", () => {
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), "vex-telemetry-secret-"));
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
  });

  function writePackageJson(contents: string): string {
    const path = join(projectDir, "package.json");
    writeFileSync(path, contents);
    return path;
  }

  it("readProjectSecret returns the committed secret", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": {\n    "projectId": "abc123"\n  }\n}\n');

    expect(readProjectSecret({ projectDir })).toBe("abc123");
  });

  it("readProjectSecret returns undefined when package.json has no vexcms.projectId", () => {
    writePackageJson('{\n  "name": "app"\n}\n');

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when projectId is an empty string", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": { "projectId": "" }\n}\n');

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when package.json is missing", () => {
    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("readProjectSecret returns undefined when package.json is invalid JSON", () => {
    writePackageJson("{ not json");

    expect(readProjectSecret({ projectDir })).toBeUndefined();
  });

  it("ensureProjectSecret writes a 64-character hex secret when missing, preserving 2-space indent and trailing newline", () => {
    const path = writePackageJson('{\n  "name": "app",\n  "version": "1.0.0"\n}\n');

    const result = ensureProjectSecret({ projectDir });

    expect(result?.isCreated).toBe(true);
    expect(result?.projectSecret).toMatch(/^[0-9a-f]{64}$/);
    const raw = readFileSync(path, "utf8");
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw).toContain('\n  "vexcms"');
    expect(JSON.parse(raw).vexcms.projectId).toBe(result?.projectSecret);
  });

  it("ensureProjectSecret preserves tab indent and no trailing newline", () => {
    const path = writePackageJson('{\n\t"name": "app"\n}');

    ensureProjectSecret({ projectDir });

    const raw = readFileSync(path, "utf8");
    expect(raw.endsWith("\n")).toBe(false);
    expect(raw).toContain('\n\t"vexcms"');
  });

  it("ensureProjectSecret leaves an existing secret untouched and reports isCreated: false", () => {
    writePackageJson('{\n  "name": "app",\n  "vexcms": { "projectId": "existing-secret" }\n}\n');

    const result = ensureProjectSecret({ projectDir });

    expect(result).toEqual({ projectSecret: "existing-secret", isCreated: false });
  });

  it("ensureProjectSecret returns undefined, never throws, when package.json is missing", () => {
    expect(() => ensureProjectSecret({ projectDir })).not.toThrow();
    expect(ensureProjectSecret({ projectDir })).toBeUndefined();
  });

  it("ensureProjectSecret returns undefined, never throws, when package.json is invalid JSON", () => {
    writePackageJson("{ not json");

    expect(() => ensureProjectSecret({ projectDir })).not.toThrow();
    expect(ensureProjectSecret({ projectDir })).toBeUndefined();
  });
});
```

#### packages/telemetry/src/projectId.ts

Full rewrite — the id no longer derives from a per-machine salt and the project's filesystem path; it derives from the committed project secret.

```ts
import { createHash } from "node:crypto";

/**
 * Derives the hashed `projectId` sent on every telemetry event from the
 * committed project secret.
 *
 * @param props.projectSecret - The secret from `package.json#vexcms.projectId`.
 * @returns The full 64-character lowercase hex sha256 digest of
 *   `"vexcms-project\0" + projectSecret`.
 */
export function createProjectId(props: { projectSecret: string }): string {
  return createHash("sha256").update(`vexcms-project\0${props.projectSecret}`).digest("hex");
}
```

#### packages/telemetry/src/projectId.test.ts

Full rewrite — the old symlink/filesystem-path tests no longer apply; the id is a pure function of the secret string.

```ts
import { describe, expect, it } from "vitest";

import { createProjectId } from "./projectId";

describe("createProjectId", () => {
  it("returns a 64-character lowercase hex string", () => {
    expect(createProjectId({ projectSecret: "abc123" })).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches the known digest of "vexcms-project\\0abc123"', () => {
    expect(createProjectId({ projectSecret: "abc123" })).toBe(
      "7c3b83da3a3a455a3cc7060c8415cefbdea1f77bc3efe17d14261cdaa0a8bd55",
    );
  });

  it("is deterministic for the same secret", () => {
    const first = createProjectId({ projectSecret: "test-secret-value" });
    const second = createProjectId({ projectSecret: "test-secret-value" });

    expect(first).toBe(second);
  });

  it("differs when the secret differs", () => {
    expect(createProjectId({ projectSecret: "secret-a" })).not.toBe(
      createProjectId({ projectSecret: "secret-b" }),
    );
  });
});
```

#### packages/telemetry/src/deploymentId.ts

```ts
import { createHash } from "node:crypto";

const CONVEX_CLOUD_SUFFIX = ".convex.cloud";
const CONVEX_SITE_SUFFIX = ".convex.site";
const DEPLOY_KEY_PATTERN = /^(?:prod|dev):([^|]+)\|/;

/**
 * Extracts the Convex deployment name from a Convex client URL.
 *
 * @param props.convexUrl - A Convex client URL, e.g.
 *   `https://happy-animal-123.convex.cloud`.
 * @returns The first host label for a `*.convex.cloud`/`*.convex.site`
 *   origin, the whole hostname for any other origin, or `undefined` when
 *   `convexUrl` does not parse as a URL.
 */
export function resolveConvexDeploymentName(props: { convexUrl: string }): string | undefined {
  let host: string;
  try {
    host = new URL(props.convexUrl).hostname;
  } catch {
    return undefined;
  }
  if (host.endsWith(CONVEX_CLOUD_SUFFIX)) {
    return host.slice(0, -CONVEX_CLOUD_SUFFIX.length);
  }
  if (host.endsWith(CONVEX_SITE_SUFFIX)) {
    return host.slice(0, -CONVEX_SITE_SUFFIX.length);
  }
  return host;
}

/**
 * Extracts the Convex deployment name from a `CONVEX_DEPLOY_KEY`.
 *
 * @param props.deployKey - A deploy key of the form `prod:<name>|…` or
 *   `dev:<name>|…`. Preview deploy keys carry no deployment name.
 * @returns The deployment name, or `undefined` when the key has no
 *   `prod:`/`dev:` prefix.
 */
export function parseDeployKeyDeploymentName(props: { deployKey: string }): string | undefined {
  const match = DEPLOY_KEY_PATTERN.exec(props.deployKey);
  return match ? match[1] : undefined;
}

/**
 * Derives the hashed `deploymentId` sent on every runtime and CLI telemetry
 * event.
 *
 * @param props.deploymentName - A Convex deployment name, resolved via
 *   {@link resolveConvexDeploymentName} or {@link parseDeployKeyDeploymentName}.
 * @returns The full 64-character lowercase hex sha256 digest of
 *   `"vexcms-deployment\0" + deploymentName`.
 */
export function createDeploymentId(props: { deploymentName: string }): string {
  return createHash("sha256").update(`vexcms-deployment\0${props.deploymentName}`).digest("hex");
}
```

#### packages/telemetry/src/deploymentId.test.ts

```ts
import { describe, expect, it } from "vitest";

import { createDeploymentId, parseDeployKeyDeploymentName, resolveConvexDeploymentName } from "./deploymentId";

describe("resolveConvexDeploymentName", () => {
  it("strips a .convex.cloud suffix", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.convex.cloud" })).toBe(
      "happy-animal-123",
    );
  });

  it("strips a .convex.site suffix", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.convex.site" })).toBe(
      "happy-animal-123",
    );
  });

  it("returns the whole host for a non-Convex origin", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://custom.example.com" })).toBe("custom.example.com");
  });

  it("returns undefined for an unparseable URL", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "not a url" })).toBeUndefined();
  });
});

describe("parseDeployKeyDeploymentName", () => {
  it("extracts the name from a prod deploy key", () => {
    expect(
      parseDeployKeyDeploymentName({ deployKey: "prod:happy-animal-123|eyJ2MiI6MX0=" }),
    ).toBe("happy-animal-123");
  });

  it("extracts the name from a dev deploy key", () => {
    expect(parseDeployKeyDeploymentName({ deployKey: "dev:my-deployment|eyJ2MiI6MX0=" })).toBe(
      "my-deployment",
    );
  });

  it("returns undefined for a preview deploy key", () => {
    expect(
      parseDeployKeyDeploymentName({ deployKey: "preview:happy-animal-123|eyJ2MiI6MX0=" }),
    ).toBeUndefined();
  });

  it("returns undefined for a malformed key with no pipe separator", () => {
    expect(parseDeployKeyDeploymentName({ deployKey: "prod:happy-animal-123" })).toBeUndefined();
  });
});

describe("createDeploymentId", () => {
  it("returns a 64-character lowercase hex string", () => {
    expect(createDeploymentId({ deploymentName: "happy-animal-123" })).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches the known digest of "vexcms-deployment\\0happy-animal-123"', () => {
    expect(createDeploymentId({ deploymentName: "happy-animal-123" })).toBe(
      "9d733797ec46ffbcccedae58f2b713b5341d43832ef4a9af7cec07293ba07056".slice(0, 64),
    );
  });

  it("is deterministic for the same deployment name", () => {
    const first = createDeploymentId({ deploymentName: "my-deployment" });
    const second = createDeploymentId({ deploymentName: "my-deployment" });

    expect(first).toBe(second);
  });

  it("differs when the deployment name differs", () => {
    expect(createDeploymentId({ deploymentName: "deployment-a" })).not.toBe(
      createDeploymentId({ deploymentName: "deployment-b" }),
    );
  });
});
```

#### packages/telemetry/src/recordTelemetryEvent.ts

1 edit, a stopgap patching the broken `createProjectId` call; everything else is unchanged (superseded by Step 4).

**1 — import and the `projectId` line inside `buildTelemetryEvent`.**

Add the import beside the existing `createProjectId` import:

```ts
import { readProjectSecret } from "./projectSecret";
```

Replace the `projectId` line:

```ts
    projectId: createProjectId({
      projectSecret: readProjectSecret({ projectDir: props.projectDir }) ?? props.settings.salt,
    }),
```

#### packages/telemetry/src/index.ts

1 edit — add the new modules' exports beside the existing `createProjectId` re-export.

```ts
export { hashTelemetryValue } from "./hashTelemetryValue";
export { readProjectSecret, ensureProjectSecret } from "./projectSecret";
export { createProjectId } from "./projectId";
export { resolveConvexDeploymentName, parseDeployKeyDeploymentName, createDeploymentId } from "./deploymentId";
```

Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/projectSecret.test.ts src/projectId.test.ts src/deploymentId.test.ts src/hashTelemetryValue.test.ts && pnpm --filter @vexcms/telemetry run typecheck` green.

### Step 2 — anonymizeConfig id modes [agent]
Why: CLI events get stable hashed resource/block ids; runtime snapshots stay positional (no secret at runtime).

- [ ] `anonymizeConfig({ config, ids })`, `ids: { kind: "hashed"; projectSecret } | { kind: "positional" }`. Hashed: collections `c_<hash("collection:"+slug)>`, globals `g_…`, media `m_…`, block definitions `k_…`; fields stay positional (`.f<n>`, `.t<n>`, `.b<n>`, `.i`). Positional: today's `c1`/`g1`/`m1`/`k1`
- [ ] `AnonymizedConfig.idKind: "hashed" | "positional"`
- [ ] Tests: hashed ids stable across declaration reorder; two secrets → different ids; leak test runs in both modes; existing positional expectations unchanged

`anonymizeConfig` stays unreachable from the package's root barrel (`index.ts` never imports it — only `config.ts` does, per `AP-025`), so this step changes no public export surface outside `@vexcms/telemetry/config`. Its only in-repo callers today (`packages/cli/src/commands/{dev,deploy,telemetry}.ts`, all calling `anonymizeConfig({ config })`) are left as-is: they break `@vexcms/cli`'s typecheck, which is outside this step's `Verify` (`@vexcms/telemetry` only) and is fixed in Step 4, which rewrites those same call sites to pass `ids: { kind: "hashed", projectSecret }`.

#### packages/telemetry/src/types.ts

2 edits.

**1 — new `AnonymizeIds` type, directly above `AnonymizedConfig`.**

```ts
/** Resource/block id strategy: `"hashed"` for CLI events (stable per-project, salted by the committed secret); `"positional"` for runtime snapshots sent from a deployed admin, which never has the secret. */
export type AnonymizeIds = { kind: "hashed"; projectSecret: string } | { kind: "positional" };
```

**2 — `AnonymizedConfig.idKind`, plus the doc comment describing both id strategies.**

```ts
/**
 * Privacy-reviewed shape of `VexConfig` sent as `CliTelemetryEvent.config`
 * (hashed ids) or `RuntimeTelemetryEvent.config` (positional ids). Every
 * collection/global/media/block/field NAME is replaced by a generated path.
 * In positional mode resources are `c<n>` / `g<n>` / `m<n>` (1-based
 * declaration order) and block DEFINITIONS are `k<n>` (1-based, numbered by
 * first appearance walking collections → globals → media depth-first). In
 * hashed mode resources are `c_<hash>` / `g_<hash>` / `m_<hash>` / block
 * DEFINITIONS `k_<hash>`, each `hash` the first `TELEMETRY_HASH_LENGTH` hex
 * characters of `hashTelemetryValue({ salt: projectSecret, value: "<kind>:" + slug })`
 * — stable across declaration reorder, different per project. A field's
 * path is always its parent's path plus `.f<n>` (1-based, local to that
 * parent) — `.t<n>` for a tabs field's nth tab, `.b<n>` for a blocks
 * field's nth placement, `.i` for an array field's single `items` row (no
 * index — every row shares one shape); fields are never hashed, even in
 * hashed mode. No collection, field, block, or role NAME ever appears in
 * this shape, only paths, counts, booleans, numbers, and allowlisted enum
 * literals.
 */
export interface AnonymizedConfig {
```

Add the new field directly after `storageAdapterKinds`:

```ts
  storageAdapterKinds: StorageAdapterProtocol[];
  idKind: "hashed" | "positional";
```

#### packages/telemetry/src/anonymizeConfig.ts

5 edits — the whole-body rewrites are `buildSlugPathMap`, `registerBlockPlacement` and `anonymizeConfig`; `AnonymizeContext` gains one field; imports gain two names.

**1 — imports: `hashTelemetryValue` and the `AnonymizeIds` type.**

```ts
import { hashTelemetryValue } from "./hashTelemetryValue";
import type { AnonymizeIds, AnonymizedBlock, AnonymizedConfig, AnonymizedField, AnonymizedResource } from "./types";
```

**2 — `AnonymizeContext` gains `ids`.**

```ts
interface AnonymizeContext {
  collectionPaths: Map<string, string>;
  mediaPaths: Map<string, string>;
  blockDefinitions: Map<string, BlockDefinition>;
  blockCounter: { value: number };
  fields: AnonymizedField[];
  flags: { conditions: boolean; slots: boolean; inputMasks: boolean };
  ids: AnonymizeIds;
}
```

**3 — new `resolveResourceId` helper, directly above `buildSlugPathMap`; `buildSlugPathMap` rewritten to route through it.**

```ts
function resolveResourceId(props: {
  ids: AnonymizeIds;
  prefix: "c" | "g" | "m" | "k";
  hashKind: "collection" | "global" | "media" | "block";
  slug: string;
  positionalId: string;
}): string {
  if (props.ids.kind === "positional") {
    return props.positionalId;
  }
  const hash = hashTelemetryValue({ salt: props.ids.projectSecret, value: `${props.hashKind}:${props.slug}` });
  return `${props.prefix}_${hash}`;
}

function buildSlugPathMap(props: {
  slugs: string[];
  prefix: "c" | "g" | "m";
  hashKind: "collection" | "global" | "media";
  ids: AnonymizeIds;
}): Map<string, string> {
  const map = new Map<string, string>();
  props.slugs.forEach((slug, index) => {
    map.set(
      slug,
      resolveResourceId({
        ids: props.ids,
        prefix: props.prefix,
        hashKind: props.hashKind,
        slug,
        positionalId: `${props.prefix}${index + 1}`,
      }),
    );
  });
  return map;
}
```

**4 — `registerBlockPlacement` rewritten to hash the block definition id.**

```ts
function registerBlockPlacement(props: { block: BlockConfig; context: AnonymizeContext; placementPath: string }): void {
  const { block, context, placementPath } = props;
  let definition = context.blockDefinitions.get(block.blockType);
  if (!definition) {
    context.blockCounter.value += 1;
    const id = resolveResourceId({
      ids: context.ids,
      prefix: "k",
      hashKind: "block",
      slug: block.blockType,
      positionalId: `k${context.blockCounter.value}`,
    });
    definition = { id, paths: [], defaultCollapsed: block.admin?.defaultCollapsed };
    context.blockDefinitions.set(block.blockType, definition);
    walkFields({ fields: block.fields, context, parentPath: definition.id });
  }
  definition.paths.push(placementPath);
}
```

**5 — `anonymizeConfig` rewritten: new `ids` prop, globals routed through `buildSlugPathMap` (hashed ids must be stable across declaration reorder, same as collections/media), `idKind` on the return.**

```ts
export function anonymizeConfig(props: { config: VexConfig; ids: AnonymizeIds }): AnonymizedConfig {
  const { config, ids } = props;
  const collectionPaths = buildSlugPathMap({
    slugs: config.collections.map((collection) => collection.slug),
    prefix: "c",
    hashKind: "collection",
    ids,
  });
  const mediaPaths = buildSlugPathMap({
    slugs: config.mediaCollections.map((media) => media.slug),
    prefix: "m",
    hashKind: "media",
    ids,
  });
  const globalPaths = buildSlugPathMap({
    slugs: config.globals.map((global) => global.slug),
    prefix: "g",
    hashKind: "global",
    ids,
  });
  const context: AnonymizeContext = {
    collectionPaths,
    mediaPaths,
    blockDefinitions: new Map(),
    blockCounter: { value: 0 },
    fields: [],
    flags: { conditions: false, slots: false, inputMasks: false },
    ids,
  };

  const resources: AnonymizedResource[] = [
    ...config.collections.map((collection) =>
      anonymizeCollectionLike({
        resource: collection,
        path: collectionPaths.get(collection.slug) as string,
        kind: "collection",
        context,
      }),
    ),
    ...config.globals.map((global) =>
      anonymizeGlobal({ global, path: globalPaths.get(global.slug) as string, context }),
    ),
    ...config.mediaCollections.map((media) => {
      const adapter = config.storage.adapters.find((candidate) => candidate.name === media.meta.storageAdapter);
      return anonymizeCollectionLike({
        resource: media,
        path: mediaPaths.get(media.slug) as string,
        kind: "media",
        context,
        storageAdapterKind: adapter?.type,
      });
    }),
  ];

  const blocks: AnonymizedBlock[] = [...context.blockDefinitions.values()];
  const nonMediaResources = resources.filter((resource) => resource.kind !== "media");

  return {
    collectionCount: config.collections.length,
    globalCount: config.globals.length,
    mediaCollectionCount: config.mediaCollections.length,
    blockCount: blocks.length,
    fieldCount: context.fields.length,
    resources,
    blocks,
    fields: context.fields,
    features: {
      drafts: nonMediaResources.some((resource) => resource.drafts),
      livePreview:
        config.admin.livePreview.allowedOrigins.length > 0 ||
        Object.keys(config.admin.livePreview.collections).length > 0 ||
        Object.keys(config.admin.livePreview.globals).length > 0 ||
        nonMediaResources.some((resource) => resource.livePreview),
      conditions: context.flags.conditions,
      slots: context.flags.slots || hasRootSlotOverrides(config.admin),
      inputMasks: context.flags.inputMasks || Object.keys(config.fields.inputMasks).length > 0,
      localization: false,
      auth: config.auth.adapter !== undefined,
      authAdapter: anonymizeAuthAdapter(config.auth.adapter),
      access: anonymizeAccess(config.access),
      hookCount: resources.reduce(
        (sum, resource) => sum + Object.values(resource.hookCounts).reduce((a, b) => a + b, 0),
        0,
      ),
    },
    storageAdapterKinds: [...new Set(config.storage.adapters.map((adapter) => adapter.type))],
    idKind: ids.kind,
  };
}
```

#### packages/telemetry/src/anonymizeConfig.test.ts

Mechanical edit across the whole file: every existing `anonymizeConfig({ config })` call becomes `anonymizeConfig({ config, ids: { kind: "positional" } })`, and the one `anonymizeConfig({ config: scalarConfig })` call (inside the `"records schemaValidator for a scalar relationship/upload field…"` test) becomes `anonymizeConfig({ config: scalarConfig, ids: { kind: "positional" } })` — 22 call sites, no other change to any of those tests; every expected value (including every `"exact shape"` fixture and the `GENERATED_PATH_PATTERN`-driven leak test) is unchanged because positional ids are unchanged.

Add one new `HASHED_PATH_PATTERN` constant beside the existing `GENERATED_PATH_PATTERN`, and one new `describe` block, placed directly after the existing `describe("anonymizeConfig — leak test", …)` block.

**1 — new pattern constant, directly below `GENERATED_PATH_PATTERN`.**

```ts
const GENERATED_PATH_PATTERN = /^(c|g|m|k)\d+(\.(f\d+|t\d+|b\d+|i))*$/;
const HASHED_PATH_PATTERN = /^(c|g|m|k)_[0-9a-f]{16}(\.(f\d+|t\d+|b\d+|i))*$/;
```

**2 — new `describe` block, after the leak-test block.**

```ts
describe("anonymizeConfig — id modes", () => {
  const alphaCollection = defineCollection({
    slug: "alpha",
    timestamps: false,
    fields: { title: text({ required: true }) },
  });
  const betaCollection = defineCollection({
    slug: "beta",
    timestamps: false,
    fields: { title: text({ required: true }) },
  });

  it("hashed ids are stable across declaration reorder", () => {
    const configForward = defineServerConfig({
      config: defineConfig({ collections: [alphaCollection, betaCollection] }),
    });
    const configReversed = defineServerConfig({
      config: defineConfig({ collections: [betaCollection, alphaCollection] }),
    });
    const ids = { kind: "hashed" as const, projectSecret: "reorder-secret" };

    const forward = anonymizeConfig({ config: configForward, ids });
    const reversed = anonymizeConfig({ config: configReversed, ids });

    const forwardAlpha = forward.resources.find((resource) => resource.path.startsWith("c_"))!;
    const reversedAlpha = reversed.resources.find(
      (resource) => resource.path === forwardAlpha.path,
    );

    expect(reversedAlpha).toBeDefined();
  });

  it("two different project secrets produce different hashed ids for the same config", () => {
    const config = defineServerConfig({ config: defineConfig({ collections: [alphaCollection] }) });

    const outputA = anonymizeConfig({
      config,
      ids: { kind: "hashed", projectSecret: "secret-a" },
    });
    const outputB = anonymizeConfig({
      config,
      ids: { kind: "hashed", projectSecret: "secret-b" },
    });

    expect(outputA.resources[0]!.path).not.toBe(outputB.resources[0]!.path);
  });

  it("hashed mode sets idKind and generates c_/g_/m_/k_ paths; positional mode keeps c1/g1/m1/k1", () => {
    const widgetBlock = defineBlock({
      blockType: "widget",
      fields: { heading: text() },
    });
    const config = defineServerConfig({
      config: defineConfig({
        collections: [alphaCollection],
        globals: [defineGlobal({ slug: "settings", label: "Settings", fields: { tagline: text() } })],
        fields: { blocksField: blocks({ blocks: [widgetBlock] }) } as never,
      }),
    });

    const positional = anonymizeConfig({ config, ids: { kind: "positional" } });
    const hashed = anonymizeConfig({ config, ids: { kind: "hashed", projectSecret: "mode-secret" } });

    expect(positional.idKind).toBe("positional");
    expect(hashed.idKind).toBe("hashed");
    expect(positional.resources[0]!.path).toBe("c1");
    expect(hashed.resources[0]!.path).toMatch(/^c_[0-9a-f]{16}$/);
  });

  it("leak test runs in hashed mode too — no secret slug ever appears, and every string is a generated path or an allowlisted literal", () => {
    const secretCollection = defineCollection({
      slug: "leakTestHashedSecretSlug",
      timestamps: false,
      fields: { title: text({ required: true, label: "Leak test hashed secret label" }) },
    });
    const config = defineServerConfig({ config: defineConfig({ collections: [secretCollection] }) });

    const output = anonymizeConfig({
      config,
      ids: { kind: "hashed", projectSecret: "leak-test-secret" },
    });
    const serialized = JSON.stringify(output);

    expect(serialized).not.toContain("leakTestHashedSecretSlug");
    expect(serialized).not.toContain("Leak test hashed secret label");

    const strings = collectStrings(output);
    for (const value of strings) {
      const allowed =
        HASHED_PATH_PATTERN.test(value) || ALLOWED_FIELD_TYPES.has(value) || ALLOWED_ENUM_VALUES.has(value);
      expect(allowed).toBe(true);
    }
  });
});
```

Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/anonymizeConfig.test.ts && pnpm --filter @vexcms/telemetry run typecheck` green, leak test included.

### Step 3 — `server: { telemetry: false }` in core [agent]

Why: the config opt-out (D14-3) has to exist before the CLI and the admin read it.

- [ ] `VexServerConfigInput.telemetry?: false | { hideLogs?: boolean }`; resolved `VexConfig.telemetry: { enabled: boolean; hideLogs: boolean }`; JSDoc states what the flag covers (runtime events, CLI events after the config loads) and what it can't (failures before config load, `create-vexcms`)
- [ ] Tests: omitted → `{ enabled: true, hideLogs: false }`; `false` → `{ enabled: false, hideLogs: false }`; `{ hideLogs: true }` → `{ enabled: true, hideLogs: true }`

#### packages/core/src/config/types.ts

2 edits. Everything else in the file is unchanged.

**1 — `VexServerConfigInput.telemetry`.** Replace the `telemetry?: { hideLogs?: boolean }` group (and its JSDoc) with the opt-out union:

```ts
  /**
   * Anonymous telemetry for this project. Covers runtime events
   * (`server-init`, `admin-init`, sent from the deployed admin) and every
   * CLI event (`vex dev`/`vex deploy`) sent after this config loads. It
   * cannot cover a CLI failure before the config loads (resolving or
   * parsing the config itself) or `create-vexcms`, which runs before any
   * project config exists — see `@vexcms/telemetry` and `vex telemetry
   * enable|disable|status`, plus the `DO_NOT_TRACK` / `VEX_TELEMETRY_DISABLED`
   * environment variables for machine-wide opt-outs.
   *
   * `false` disables telemetry entirely for this project. An object only
   * adjusts CLI log display and leaves telemetry enabled.
   */
  telemetry?:
    | false
    | {
        /**
         * Hides the one-line per-run anonymous-telemetry reminder that `vex dev`
         * and `vex deploy` print to stderr after every attempted send. Default
         * `false`.
         *
         * This ONLY silences that log line — it does not disable telemetry. To
         * actually opt out, set `telemetry: false`, use `vex telemetry disable`,
         * `DO_NOT_TRACK=1`, or `VEX_TELEMETRY_DISABLED=1`.
         */
        hideLogs?: boolean;
      };
```

**2 — `VexConfig.telemetry`.** Replace the resolved `telemetry: { hideLogs: boolean }` field (and its JSDoc):

```ts
  /**
   * Resolved anonymous-telemetry settings — always fully populated after
   * defaults are applied. `enabled` gates every runtime event and every
   * CLI event sent after this config loads (see
   * {@link VexServerConfigInput.telemetry}); `hideLogs` only silences the
   * CLI's per-run reminder line and has no effect when `enabled` is `false`.
   */
  telemetry: { enabled: boolean; hideLogs: boolean };
```

#### packages/core/src/config/config.ts

1 edit — `defineServerConfig`'s resolved `telemetry` field. Everything else in the function (the storage-adapter check, the auth-collection divergence check, the rest of the returned object) is unchanged.

```ts
  const telemetryInput = server?.telemetry;

  return {
    ...config,
    auth: {
      ...config.auth,
      ...(server?.auth ? { adapter: server.auth.adapter } : {}),
    },
    storage: {
      clientUploads: config.storage.clientUploads,
      adapters: server?.storage?.adapters ?? [],
    },
    telemetry: {
      enabled: telemetryInput !== false,
      hideLogs: telemetryInput === false ? false : (telemetryInput?.hideLogs ?? false),
    },
  };
}
```

#### packages/core/src/config/config.test.ts

1 edit — replace the `describe("defineServerConfig — telemetry.hideLogs", …)` block with the `enabled` cases.

```ts
describe("defineServerConfig — telemetry", () => {
  it("defaults to enabled with hideLogs false when telemetry is omitted", () => {
    const server = defineServerConfig({ config: defineConfig() });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: false });
  });

  it("disables telemetry entirely for telemetry: false", () => {
    const server = defineServerConfig({ config: defineConfig(), server: { telemetry: false } });
    expect(server.telemetry).toEqual({ enabled: false, hideLogs: false });
  });

  it("passes through an explicit hideLogs: true while staying enabled", () => {
    const server = defineServerConfig({
      config: defineConfig(),
      server: { telemetry: { hideLogs: true } },
    });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: true });
  });

  it("resolves hideLogs: false when the group is present but hideLogs is omitted", () => {
    const server = defineServerConfig({
      config: defineConfig(),
      server: { telemetry: {} },
    });
    expect(server.telemetry).toEqual({ enabled: true, hideLogs: false });
  });
});
```

Verify: `pnpm --filter @vexcms/core exec vitest run src/config/config.test.ts && pnpm --filter @vexcms/core run typecheck` green.

### Step 4 — CLI events v2 [agent]

Why: CLI events carry the committed project id and the deployment link; `vex deploy` reports from CI.

- [ ] `types.ts`: `TelemetryEvent` → `CliTelemetryEvent` (`schemaVersion: 2`, `projectId?` absent only when package.json is unreadable, `deploymentId?`, `isCi`); `machineId` kept
- [ ] `isTelemetryEnabled({ env, settings, allowCi? })`: `allowCi` lets `deploy` through in CI
- [ ] `buildTelemetryEvent`/`recordTelemetryEvent`: take `projectSecret`, `deploymentName`, `isConfigDisabled`; `config` factory receives the secret; a disabled config sends nothing
- [ ] `showTelemetryProjectIdNotice()`: one line printed when `vex dev` creates the id ("Added vexcms.projectId to package.json — commit it; it ties dev and production telemetry to one project. Docs: …")
- [ ] `showTelemetryNotice` text: mentions deployed-admin events and the config opt-out
- [ ] `dev.ts`: `ensureProjectSecret` before the first event; deployment name from `resolveConvexUrl`; skip when `config.telemetry.enabled === false`
- [ ] `deploy.ts`: deployment name from `CONVEX_DEPLOY_KEY`, `allowCi: true`
- [ ] `telemetry.ts` `status`: prints project id source (package.json present/missing), `--json` payload v2
- [ ] Tests: v2 envelope; CI + deploy sends, CI + dev doesn't; `telemetry: false` sends nothing; missing package.json → no `projectId`, event still sent

#### packages/telemetry/src/types.ts

1 edit — rename `TelemetryEvent` to `CliTelemetryEvent` and widen its id/CI fields. Everything else in the file (the field/resource/block/config shapes, `TelemetryEnvironment`, etc.) is unchanged.

```ts
/** The full payload one `vex dev`/`vex deploy`/`create-vexcms` run sends to the telemetry endpoint. */
export interface CliTelemetryEvent {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  event: TelemetryEventName;
  machineId: string;
  projectId?: string;
  deploymentId?: string;
  isCi: boolean;
  sentAt: string;
  environment: TelemetryEnvironment;
  outcome: TelemetryOutcome;
  config?: AnonymizedConfig;
  timings?: TelemetryTimings;
  create?: TelemetryCreateOptions;
}
```

#### packages/telemetry/src/isTelemetryEnabled.ts

1 edit — the exported function's signature and its CI branch. Everything else (`TELEMETRY_STATUS_REASONS`, `isEnvFlagSet`) is unchanged.

```ts
/**
 * Resolve whether telemetry should fire, and which rule decided it.
 * @param props.env - Environment to read the override variables from.
 * @param props.settings - Stored per-machine telemetry settings.
 * @param props.allowCi - When `true`, a detected CI environment doesn't by
 *   itself disable telemetry (`vex deploy` reports from CI; `vex dev` never
 *   sets this).
 * @returns `enabled` and the deciding `reason`.
 */
export function isTelemetryEnabled(props: {
  env: TelemetryEnv;
  settings: TelemetrySettings;
  allowCi?: boolean;
}): { enabled: boolean; reason: TelemetryStatusReason } {
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.doNotTrack })) {
    return { enabled: false, reason: "doNotTrack" };
  }
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.disabled })) {
    return { enabled: false, reason: "envDisabled" };
  }
  if (isCi({ env: props.env }) && !props.allowCi) {
    return { enabled: false, reason: "ci" };
  }
  if (props.settings.enabled === false) {
    return { enabled: false, reason: "userDisabled" };
  }
  if (props.settings.enabled === true) {
    return { enabled: true, reason: "userEnabled" };
  }
  return { enabled: true, reason: "default" };
}
```

#### packages/telemetry/src/isTelemetryEnabled.test.ts

1 edit — append `allowCi` cases to the `describe` block, after the existing `"disables in CI"` test.

```ts
  it("stays disabled in CI even with allowCi when DO_NOT_TRACK is set", () => {
    expect(
      isTelemetryEnabled({
        env: { CI: "true", DO_NOT_TRACK: "1" },
        settings: { ...baseSettings, enabled: true },
        allowCi: true,
      }),
    ).toEqual({ enabled: false, reason: "doNotTrack" });
  });

  it("lets a CI run through when allowCi is set", () => {
    expect(
      isTelemetryEnabled({ env: { CI: "true" }, settings: baseSettings, allowCi: true }),
    ).toEqual({ enabled: true, reason: "default" });
  });

  it("still disables in CI when allowCi is false", () => {
    expect(
      isTelemetryEnabled({ env: { CI: "true" }, settings: baseSettings, allowCi: false }),
    ).toEqual({ enabled: false, reason: "ci" });
  });
```

#### packages/telemetry/src/showTelemetryProjectIdNotice.ts

New file. Printed by `recordTelemetryEvent` the one time `ensureProjectSecret` creates `vexcms.projectId`, so the developer knows to commit it.

```ts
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
```

#### packages/telemetry/src/showTelemetryProjectIdNotice.test.ts

New file.

```ts
import { describe, expect, it, vi } from "vitest";
import { TELEMETRY_DOCS_URL } from "./constants";
import { showTelemetryProjectIdNotice } from "./showTelemetryProjectIdNotice";

describe("showTelemetryProjectIdNotice", () => {
  it("prints the exact one-line notice", () => {
    const writeSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    showTelemetryProjectIdNotice();

    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(writeSpy.mock.calls[0]?.[0]).toBe(
      `[vex] Added vexcms.projectId to package.json — commit it; it ties dev and production telemetry to one project. Docs: ${TELEMETRY_DOCS_URL}\n`,
    );

    writeSpy.mockRestore();
  });
});
```

#### packages/telemetry/src/showTelemetryNotice.ts

1 edit — `buildNoticeText`'s body, to mention runtime events and the config opt-out. Everything else in the file is unchanged.

```ts
function buildNoticeText(): string {
  return [
    "vex collects anonymous telemetry: config shape (field types and enabled",
    "features, never collection/field/block names), environment (OS, Node,",
    "package manager, @vexcms/* versions), one event per `vex dev`/`vex deploy`",
    "run, and — once deployed — one event per admin sign-in from the running",
    "site. No personal data, file contents, or project names are ever sent.",
    `Docs: ${TELEMETRY_DOCS_URL}`,
    `Disable with "vex telemetry disable", ${TELEMETRY_ENV.doNotTrack}=1, or server: { telemetry: false } in your config.`,
  ].join("\n");
}
```

#### packages/telemetry/src/showTelemetryNotice.test.ts

1 edit — the first test's substring assertions, to match the new text. Everything else (the second test) is unchanged.

```ts
  it("prints the complete notice text once and stamps noticeShownAt", () => {
    const writeSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    const stamped = showTelemetryNotice({ env, settings });

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const printed = writeSpy.mock.calls[0]?.[0] as string;
    expect(printed).toContain("anonymous telemetry");
    expect(printed).toContain("once deployed");
    expect(printed).toContain("telemetry: false");
    expect(printed).toContain(TELEMETRY_DOCS_URL);
    expect(printed).toContain("vex telemetry disable");
    expect(printed).toContain("DO_NOT_TRACK");
    expect(stamped.noticeShownAt).toBeDefined();

    writeSpy.mockRestore();
  });
```

#### packages/telemetry/src/sendTelemetryEvent.ts

1 edit — the type import, renamed. Everything else (`isDebugEnabled`, the send logic) is unchanged.

```ts
import type { TelemetryEnv, CliTelemetryEvent } from "./types";
```

And the one parameter type it's used in:

```ts
export async function sendTelemetryEvent(props: { event: CliTelemetryEvent; env: TelemetryEnv; timeoutMs?: number }): Promise<void> {
```

#### packages/telemetry/src/fitTelemetryEvent.ts

1 edit — the renamed type, used in the import and both signature positions. Everything else (the truncation logic) is unchanged.

```ts
import { TELEMETRY_MAX_BODY_BYTES } from "./constants";
import type { CliTelemetryEvent } from "./types";

export function fitTelemetryEvent(props: { event: CliTelemetryEvent }): CliTelemetryEvent | undefined {
  const { event } = props;
  if (Buffer.byteLength(JSON.stringify(event), "utf8") <= TELEMETRY_MAX_BODY_BYTES) {
    return event;
  }
  if (!event.config) {
    return undefined;
  }

  const truncatedEvent: CliTelemetryEvent = {
    ...event,
    config: { ...event.config, resources: [], blocks: [], fields: [], truncated: true },
  };
  if (Buffer.byteLength(JSON.stringify(truncatedEvent), "utf8") <= TELEMETRY_MAX_BODY_BYTES) {
    return truncatedEvent;
  }
  return undefined;
}
```

#### packages/telemetry/src/recordTelemetryEvent.ts

3 edits — imports, `buildTelemetryEvent`, and `recordTelemetryEvent`. Everything else in the file is unchanged.

**1 — imports.** Add the id/notice helpers this step wires in, and the renamed type.

```ts
import { collectEnvironment } from "./collectEnvironment";
import { createDeploymentId } from "./deploymentId";
import { isCi } from "./isCi";
import { createProjectId } from "./projectId";
import { ensureProjectSecret, readProjectSecret } from "./projectSecret";
import { readTelemetrySettings } from "./settings";
import { isDebugEnabled, sendTelemetryEvent } from "./sendTelemetryEvent";
import { showTelemetryNotice } from "./showTelemetryNotice";
import { showTelemetryProjectIdNotice } from "./showTelemetryProjectIdNotice";
import { showTelemetryRunNotice } from "./showTelemetryRunNotice";
import { isTelemetryEnabled } from "./isTelemetryEnabled";
import { TELEMETRY_SCHEMA_VERSION } from "./constants";
import type {
  AnonymizedConfig,
  CliTelemetryEvent,
  TelemetryCreateOptions,
  TelemetryEnv,
  TelemetryEventName,
  TelemetryOutcome,
  TelemetrySettings,
  TelemetryTimings,
} from "./types";
```

**2 — `buildTelemetryEvent`.** Takes the resolved `projectId`/`deploymentId`/`isCi` instead of deriving a project id from `projectDir` + salt.

```ts
/**
 * Assembles the full telemetry payload for one event, deterministic given
 * its inputs so the CLI can also use it for `vex telemetry status --json`.
 *
 * @param props.event The event name.
 * @param props.projectDir Absolute path to the project directory, read for environment facts only.
 * @param props.settings The machine's telemetry settings.
 * @param props.outcome Whether the run succeeded, or failed with a stage and error code.
 * @param props.projectId Hashed project id, omitted when no project secret exists.
 * @param props.deploymentId Hashed deployment id, omitted when no deployment name was resolved.
 * @param props.isCi Whether the process is running in a known CI environment.
 * @param props.config Optional already-anonymized project config.
 * @param props.timings Optional build/dev timing data.
 * @param props.create Optional `create-vexcms` scaffold options.
 * @returns The complete {@link CliTelemetryEvent}.
 */
export function buildTelemetryEvent(props: {
  event: TelemetryEventName;
  projectDir: string;
  settings: TelemetrySettings;
  outcome: TelemetryOutcome;
  projectId?: string;
  deploymentId?: string;
  isCi: boolean;
  config?: AnonymizedConfig;
  timings?: TelemetryTimings;
  create?: TelemetryCreateOptions;
}): CliTelemetryEvent {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    event: props.event,
    machineId: props.settings.machineId,
    ...(props.projectId ? { projectId: props.projectId } : {}),
    ...(props.deploymentId ? { deploymentId: props.deploymentId } : {}),
    isCi: props.isCi,
    sentAt: new Date().toISOString(),
    environment: collectEnvironment({ projectDir: props.projectDir }),
    outcome: props.outcome,
    ...(props.config ? { config: props.config } : {}),
    ...(props.timings ? { timings: props.timings } : {}),
    ...(props.create ? { create: props.create } : {}),
  };
}
```

**3 — `recordTelemetryEvent`.** Resolves `allowCi`/`isConfigDisabled` first, then the project secret (`projectSecretMode`, defaulting to the read-only path), then the deployment id, then hands the secret to the `config` factory.

```ts
/**
 * Records one telemetry event: resolves enablement, shows the first-run
 * notice when needed, builds the payload and sends it, then — unless this
 * was the first-run notice run, `hideRunNotice` is set, or debug mode made
 * the send a no-op print — shows the one-line per-run reminder. Never
 * rejects and never throws — a telemetry failure never affects the calling
 * command.
 *
 * @param props.event The event name.
 * @param props.projectDir Absolute path to the project directory.
 * @param props.outcome Whether the run succeeded, or failed with a stage and error code.
 * @param props.env Environment to resolve settings/enablement against;
 *   defaults to `process.env`.
 * @param props.allowCi Forwarded to `isTelemetryEnabled` — lets `vex deploy`
 *   report from CI; `vex dev` leaves this unset.
 * @param props.isConfigDisabled Set from `config.telemetry.enabled === false`;
 *   when `true`, nothing is read, built, or sent.
 * @param props.projectSecretMode `"ensure"` creates `vexcms.projectId` when
 *   missing and prints {@link showTelemetryProjectIdNotice} once on the run
 *   that creates it (`vex dev`, `create-vexcms`); `"read"` (the default)
 *   never writes (`vex deploy`, `vex telemetry status` — CI must not mutate
 *   the tree).
 * @param props.deploymentName Convex deployment name, hashed into
 *   `deploymentId` when given.
 * @param props.config Optional factory producing the already-anonymized
 *   project config, called with the resolved project secret so it can
 *   choose hashed vs. positional resource ids. Called only after the
 *   enablement check — so a disabled run never pays for anonymizing a
 *   config nobody sends — and only inside a try/catch: a throw sends the
 *   event without `config` (the outcome is unaffected; it only covers
 *   vex-owned stages) rather than failing the caller's otherwise-successful
 *   command.
 * @param props.timings Optional build/dev timing data.
 * @param props.create Optional `create-vexcms` scaffold options.
 * @param props.timeoutMs Milliseconds to wait before aborting the send;
 *   defaults to `sendTelemetryEvent`'s own default.
 * @param props.hideRunNotice Suppresses the per-run reminder for this call;
 *   defaults to `false`. Set from the project's `telemetry.hideLogs` config.
 */
export async function recordTelemetryEvent(props: {
  event: TelemetryEventName;
  projectDir: string;
  outcome: TelemetryOutcome;
  env?: TelemetryEnv;
  allowCi?: boolean;
  isConfigDisabled?: boolean;
  projectSecretMode?: "ensure" | "read";
  deploymentName?: string;
  config?: (props: { projectSecret: string | undefined }) => AnonymizedConfig;
  timings?: TelemetryTimings;
  create?: TelemetryCreateOptions;
  timeoutMs?: number;
  hideRunNotice?: boolean;
}): Promise<void> {
  const env = props.env ?? process.env;
  const settings = readTelemetrySettings({ env });
  const { enabled } = isTelemetryEnabled({ env, settings, allowCi: props.allowCi });
  if (!enabled || props.isConfigDisabled) {
    return;
  }

  let projectSecret: string | undefined;
  if (props.projectSecretMode === "ensure") {
    const ensured = ensureProjectSecret({ projectDir: props.projectDir });
    if (ensured) {
      projectSecret = ensured.projectSecret;
      if (ensured.isCreated) {
        showTelemetryProjectIdNotice();
      }
    }
  } else {
    projectSecret = readProjectSecret({ projectDir: props.projectDir });
  }

  const deploymentId = props.deploymentName
    ? createDeploymentId({ deploymentName: props.deploymentName })
    : undefined;

  let config: AnonymizedConfig | undefined;
  if (props.config) {
    try {
      config = props.config({ projectSecret });
    } catch {
      config = undefined;
    }
  }

  const isFirstRun = !settings.noticeShownAt;
  const noticedSettings = showTelemetryNotice({ env, settings });
  const event = buildTelemetryEvent({
    event: props.event,
    projectDir: props.projectDir,
    settings: noticedSettings,
    outcome: props.outcome,
    projectId: projectSecret ? createProjectId({ projectSecret }) : undefined,
    deploymentId,
    isCi: isCi({ env }),
    config,
    timings: props.timings,
    create: props.create,
  });
  await sendTelemetryEvent({ event, env, timeoutMs: props.timeoutMs });

  if (!props.hideRunNotice && !isFirstRun && !isDebugEnabled(env)) {
    showTelemetryRunNotice();
  }
}
```

#### packages/telemetry/src/recordTelemetryEvent.test.ts

2 edits — update the schemaVersion/projectId test for v2, and append new v2 coverage after the last existing test (`"never calls the config factory when telemetry is disabled"`). Every other existing test is unchanged.

**1 — the schemaVersion test**, renamed and updated for the now-optional `projectId`.

```ts
  it("sends a v2 event with isCi and no projectId when package.json is missing", async () => {
    const received: { body: string } = { body: "" };
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        received.body = Buffer.concat(chunks).toString("utf8");
        res.writeHead(204);
        res.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const env: TelemetryEnv = {
      XDG_CONFIG_HOME: configHome,
      VEX_TELEMETRY_ENDPOINT: `http://127.0.0.1:${port}/events`,
    };

    await recordTelemetryEvent({ event: "dev", projectDir, env, outcome: { status: "ok" } });

    expect(received.body).not.toContain(projectDir);
    const event = JSON.parse(received.body);
    expect(event.schemaVersion).toBe(TELEMETRY_SCHEMA_VERSION);
    expect(event.event).toBe("dev");
    expect(event.projectId).toBeUndefined();
    expect(event.isCi).toBe(false);

    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
```

**2 — new tests**, appended to the `describe` block.

```ts
  it("resolves projectId from an ensured project secret and prints the project id notice", async () => {
    writeFileSync(join(projectDir, "package.json"), "{}\n");
    const server = createServer((_req, res) => {
      res.writeHead(204);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    writeTelemetrySettings({
      env: { XDG_CONFIG_HOME: configHome },
      settings: { machineId: "machine-1", salt: "salt-1", noticeShownAt: new Date().toISOString() },
    });
    const env: TelemetryEnv = {
      XDG_CONFIG_HOME: configHome,
      VEX_TELEMETRY_ENDPOINT: `http://127.0.0.1:${port}/events`,
    };
    const writeSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    await recordTelemetryEvent({
      event: "dev",
      projectDir,
      env,
      outcome: { status: "ok" },
      projectSecretMode: "ensure",
    });

    const projectSecret = readProjectSecret({ projectDir });
    expect(projectSecret).toBeDefined();
    expect(
      writeSpy.mock.calls.some((call) => String(call[0]).includes("Added vexcms.projectId")),
    ).toBe(true);

    writeSpy.mockRestore();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("sends nothing when isConfigDisabled is true", async () => {
    const env: TelemetryEnv = { XDG_CONFIG_HOME: configHome };
    const configFactory = vi.fn(() => {
      throw new Error("should never run");
    });

    await recordTelemetryEvent({
      event: "dev",
      projectDir,
      env,
      outcome: { status: "ok" },
      isConfigDisabled: true,
      config: configFactory,
    });

    expect(configFactory).not.toHaveBeenCalled();
  });

  it("sends in CI only when allowCi is set, matching deploy vs. dev", async () => {
    let requestCount = 0;
    const server = createServer((_req, res) => {
      requestCount += 1;
      res.writeHead(204);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const env: TelemetryEnv = {
      XDG_CONFIG_HOME: configHome,
      CI: "true",
      VEX_TELEMETRY_ENDPOINT: `http://127.0.0.1:${port}/events`,
    };

    await recordTelemetryEvent({ event: "dev", projectDir, env, outcome: { status: "ok" } });
    expect(requestCount).toBe(0);

    await recordTelemetryEvent({ event: "deploy", projectDir, env, outcome: { status: "ok" }, allowCi: true });
    expect(requestCount).toBe(1);

    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
```

Add the matching imports to the top of the file:

```ts
import { writeFileSync } from "node:fs";
import { readProjectSecret } from "./projectSecret";
```

Verify: `pnpm --filter @vexcms/telemetry run test && pnpm --filter @vexcms/cli run test && pnpm -r --filter @vexcms/telemetry --filter @vexcms/cli run typecheck` green; `VEX_TELEMETRY_DEBUG=1 node packages/cli/dist/index.js telemetry status --json --cwd apps/test` prints a v2 `dev` payload with `projectId`, `deploymentId`, hashed ids.

#### packages/telemetry/src/index.ts

1 edit — add the new notice export alongside the others. Everything else is unchanged.

```ts
export * from "./showTelemetryProjectIdNotice";
```

#### packages/cli/src/commands/dev.ts

2 edits.

**1 — resolve the deployment name once, right after `cwd`/`convexArgs`.**

```ts
import { resolveConvexDeploymentName } from "@vexcms/telemetry";
import { resolveConvexUrl } from "../lib/resolveConvexUrl.js";
```

```ts
  const cwd = options.cwd ? resolve(process.cwd(), options.cwd) : process.cwd();
  const convexArgs = options.convexArgs ?? [];
  const convexUrl = resolveConvexUrl(cwd);
  const deploymentName = convexUrl ? resolveConvexDeploymentName({ convexUrl }) : undefined;
```

**2 — every `recordTelemetryEvent` call** (the `resolveConfigPath`, `loadConfig` and `generateAndWrite` catch blocks, the `--once` failure/success sends, and the watch-mode send) adds `projectSecretMode: "ensure"` and `deploymentName`; the three calls made after `config` has loaded also add `isConfigDisabled: config.telemetry.enabled === false` and switch the `config` factory to take the secret:

```ts
    await recordTelemetryEvent({
      event: "dev",
      projectDir: cwd,
      projectSecretMode: "ensure",
      deploymentName,
      outcome: { status: "failed", stage: "resolveConfig", errorCode: classifyTelemetryError({ error }) },
    });
```

```ts
    await recordTelemetryEvent({
      event: "dev",
      projectDir: cwd,
      projectSecretMode: "ensure",
      deploymentName,
      outcome: { status: "failed", stage: "loadConfig", errorCode: classifyTelemetryError({ error }) },
    });
```

```ts
    await recordTelemetryEvent({
      event: "dev",
      projectDir: cwd,
      projectSecretMode: "ensure",
      deploymentName,
      isConfigDisabled: config.telemetry.enabled === false,
      outcome: { status: "failed", stage: "generateSchema", errorCode: classifyTelemetryError({ error }) },
      hideRunNotice: config.telemetry.hideLogs,
    });
```

```ts
      await recordTelemetryEvent({
        event: "dev",
        projectDir: cwd,
        projectSecretMode: "ensure",
        deploymentName,
        isConfigDisabled: config.telemetry.enabled === false,
        config: ({ projectSecret }) =>
          anonymizeConfig({ config, ids: projectSecret ? { kind: "hashed", projectSecret } : { kind: "positional" } }),
        timings: { configLoadMs, schemaGenMs, schemaChanged: result.written },
        outcome: { status: "ok" },
        hideRunNotice: config.telemetry.hideLogs,
      });
```

(the same shape applies to the `--once` success send and the watch-mode `.then(async (deployed) => { … })` send — both replace their existing `config: () => anonymizeConfig({ config })` with the factory above and add `projectSecretMode: "ensure"`, `deploymentName`, and `isConfigDisabled: config.telemetry.enabled === false`).

#### packages/cli/src/commands/deploy.ts

2 edits.

**1 — resolve the deployment name from `CONVEX_DEPLOY_KEY`.**

```ts
import { parseDeployKeyDeploymentName } from "@vexcms/telemetry";
```

```ts
  const cwd = options.cwd ?? process.cwd();
  const convexArgs = options.convexArgs ?? [];
  const deployKey = process.env.CONVEX_DEPLOY_KEY;
  const deploymentName = deployKey ? parseDeployKeyDeploymentName({ deployKey }) : undefined;
```

**2 — every `recordTelemetryEvent` call** adds `allowCi: true` and `deploymentName`; the two calls made after `config` has loaded add `isConfigDisabled: config.telemetry.enabled === false` and the secret-aware `config` factory.

```ts
    await recordTelemetryEvent({
      event: "deploy",
      projectDir: cwd,
      allowCi: true,
      deploymentName,
      outcome: { status: "failed", stage: "resolveConfig", errorCode: classifyTelemetryError({ error }) },
    });
```

```ts
    await recordTelemetryEvent({
      event: "deploy",
      projectDir: cwd,
      allowCi: true,
      deploymentName,
      outcome: { status: "failed", stage: "loadConfig", errorCode: classifyTelemetryError({ error }) },
    });
```

```ts
    await recordTelemetryEvent({
      event: "deploy",
      projectDir: cwd,
      allowCi: true,
      deploymentName,
      isConfigDisabled: config.telemetry.enabled === false,
      outcome: { status: "failed", stage: "generateSchema", errorCode: classifyTelemetryError({ error }) },
      hideRunNotice: config.telemetry.hideLogs,
    });
```

```ts
  await recordTelemetryEvent({
    event: "deploy",
    projectDir: cwd,
    allowCi: true,
    deploymentName,
    isConfigDisabled: config.telemetry.enabled === false,
    config: ({ projectSecret }) =>
      anonymizeConfig({ config, ids: projectSecret ? { kind: "hashed", projectSecret } : { kind: "positional" } }),
    outcome: { status: "ok" },
    hideRunNotice: config.telemetry.hideLogs,
  });
```

#### packages/cli/src/commands/deploy.test.ts

1 edit — assert `deploy.ts` reports `allowCi` and the resolved deployment name, by replacing the `vi.mock("@vexcms/telemetry", …)` call with a spy and adding one test.

```ts
const { deployToProduction } = vi.hoisted(() => ({ deployToProduction: vi.fn(() => true) }));
const { recordTelemetryEvent } = vi.hoisted(() => ({ recordTelemetryEvent: vi.fn(async () => {}) }));

vi.mock("@vexcms/telemetry", () => ({
  classifyTelemetryError: () => "unknown",
  recordTelemetryEvent,
  parseDeployKeyDeploymentName: ({ deployKey }: { deployKey: string }) =>
    deployKey.startsWith("prod:") ? deployKey.slice("prod:".length).split("|")[0] : undefined,
}));
```

```ts
  it("reports deploy telemetry with allowCi and the deploy-key deployment name", async () => {
    const envSpy = vi.spyOn(process, "env", "get").mockReturnValue({ CONVEX_DEPLOY_KEY: "prod:happy-otter-123|abc" });

    await deployCommand({ cwd: "/project", convexArgs: [] });

    expect(recordTelemetryEvent).toHaveBeenCalledWith(
      expect.objectContaining({ allowCi: true, deploymentName: "happy-otter-123" }),
    );

    envSpy.mockRestore();
  });
```

#### packages/cli/src/commands/telemetry.ts

1 edit — the `status` case reads the project secret and resolves the deployment id for the `--json` v2 payload, and reports the id's source in the plain summary.

```ts
import { resolve } from "node:path";

import {
  buildTelemetryEvent,
  fitTelemetryEvent,
  isCi,
  isTelemetryEnabled,
  readProjectSecret,
  readTelemetrySettings,
  resolveConvexDeploymentName,
  resolveSettingsPath,
  writeTelemetrySettings,
} from "@vexcms/telemetry";
import { anonymizeConfig } from "@vexcms/telemetry/config";

import { loadConfig } from "../lib/loadConfig.js";
import { logger } from "../lib/logger.js";
import { resolveConvexUrl } from "../lib/resolveConvexUrl.js";
import { isServerConfigPath, resolveConfigPath } from "../lib/resolveConfigPath.js";
```

```ts
    case "status": {
      const settings = readTelemetrySettings({ env });
      const { enabled, reason } = isTelemetryEnabled({ env, settings });
      const projectSecret = readProjectSecret({ projectDir: cwd });

      if (props.json) {
        const configPath = resolveConfigPath(cwd);
        if (!isServerConfigPath(configPath)) {
          logger.error(
            `vex telemetry status --json requires vex.config.server.ts. Found only a client config at ${configPath} — add a server config alongside it.`,
          );
          process.exit(1);
        }
        const config = await loadConfig({ configPath, projectDir: cwd });
        const convexUrl = resolveConvexUrl(cwd);
        const deploymentName = convexUrl ? resolveConvexDeploymentName({ convexUrl }) : undefined;
        const event = buildTelemetryEvent({
          event: "dev",
          projectDir: cwd,
          settings,
          outcome: { status: "ok" },
          projectId: projectSecret ? createProjectId({ projectSecret }) : undefined,
          deploymentId: deploymentName ? createDeploymentId({ deploymentName }) : undefined,
          isCi: isCi({ env }),
          config: anonymizeConfig({
            config,
            ids: projectSecret ? { kind: "hashed", projectSecret } : { kind: "positional" },
          }),
        });
        const fittedEvent = fitTelemetryEvent({ event });
        if (!fittedEvent) {
          logger.error("Telemetry payload exceeds the size cap even after truncation — nothing would be sent.");
          process.exit(1);
        }
        console.log(JSON.stringify(fittedEvent, null, 2));
        return;
      }

      logger.info(`Telemetry: ${enabled ? "enabled" : "disabled"} (${reason})`);
      logger.info(`Settings file: ${settingsPath}`);
      logger.info(
        projectSecret
          ? "Project id: set (package.json#vexcms.projectId)"
          : "Project id: not set — run `vex dev` to create it",
      );
      return;
    }
```

Add `createDeploymentId` and `createProjectId` to the `@vexcms/telemetry` import above alongside `readProjectSecret`.

Verify: `pnpm --filter @vexcms/telemetry run test && pnpm --filter @vexcms/cli run test && pnpm -r --filter @vexcms/telemetry --filter @vexcms/cli run typecheck` green; `VEX_TELEMETRY_DEBUG=1 node packages/cli/dist/index.js telemetry status --json --cwd apps/test` prints a v2 `dev` payload with `projectId`, `deploymentId`, hashed ids.

### Step 5 — create-vexcms writes the project secret [agent]

Why: every new project is born with its id; templates must never ship one.

- [ ] After `initProject`, before the `create` event: `ensureProjectSecret({ projectDir: targetDir })`; event carries `projectId`
- [ ] Test: no template `package.json` contains `vexcms.projectId`

#### packages/create-vexcms/src/index.ts

1 edit — the success `recordTelemetryEvent` call after `initProject` resolves adds `projectSecretMode: "ensure"`, so the project secret is created (and `showTelemetryProjectIdNotice` printed) before the event is built; the failure call before it is unchanged, since a scaffold failure may leave no `package.json` to write into.

```ts
  await recordTelemetryEvent({
    event: 'create',
    projectDir: targetDir,
    projectSecretMode: 'ensure',
    outcome: { status: 'ok' },
    create: {
      framework: options.framework,
      template: options.bare ? 'base' : 'marketing',
      bare: options.bare,
      auth: {
        emailPassword: options.emailPasswordAuth,
        oauthProviderCount: options.oauthProviders.length,
        orgs: options.orgs,
      },
      monorepo: options.monorepo,
      initGit: options.initGit,
      installDependencies: options.installDependencies,
    },
  });
```

#### packages/create-vexcms/src/__tests__/telemetryProjectSecret.test.ts

New file. Templates are files on disk, not a freshly scaffolded project, so they must never carry the `vexcms.projectId` that only `ensureProjectSecret` writes.

```ts
import { describe, expect, it } from 'vitest';
import fs from 'fs-extra';
import path from 'path';

const templatesDir = process.env.VEX_TEMPLATES_DIR_OVERRIDE
  ? path.resolve(process.env.VEX_TEMPLATES_DIR_OVERRIDE)
  : path.resolve(import.meta.dirname, '../../templates');

describe('template package.json files', () => {
  it('base-nextjs never ships a vexcms.projectId', () => {
    const packageJsonPath = path.join(templatesDir, 'base-nextjs', 'package.json');
    const packageJson = fs.readJsonSync(packageJsonPath) as { vexcms?: { projectId?: string } };

    expect(packageJson.vexcms?.projectId).toBeUndefined();
  });
});
```

Verify: `pnpm --filter create-vexcms run test` green; `VEX_TELEMETRY_DEBUG=1 node packages/create-vexcms/dist/index.js /tmp/tel-check --yes …` prints a `create` event whose `projectId` = sha256 of the scaffold's `package.json#vexcms.projectId`.

### Step 6 — Runtime sender [agent]
Why: one framework-agnostic sender so the TanStack adapter later is one call.
- [ ] `src/runtime/types.ts`: `RuntimeTelemetryEvent` (`schemaVersion: 2`, `event: "server-init" | "admin-init"`, `deploymentId`, `sentAt`, `nodeEnv`, `nodeVersion`, `framework`, `vexVersions`, `hostKind`, `editorId?` (admin-init), `config?` (server-init, positional))
- [ ] `src/runtime/resolveHostKind.ts`: `localhost`/`127.*`/`::1`/`*.local` → `"localhost"`; `*.vercel.app` → `"vercelPreview"`; else `"custom"`; missing → `"unknown"`
- [ ] `src/runtime/isRuntimeTelemetryEnabled.ts`: `DO_NOT_TRACK`, `VEX_TELEMETRY_DISABLED`, `config.telemetry.enabled`; no CI detection (Vercel sets `VERCEL=1` at runtime)
- [ ] `src/runtime/recordRuntimeTelemetryEvents.ts`: `recordRuntimeTelemetryEvents({ config, convexUrl, host, user, schedule, env })` — module-level state: `server-init` once per process; `admin-init` once per (editor hash, UTC day) per process; `editorId = hashTelemetryValue({ salt: deploymentName, value: String(user._id ?? user.id) })`; anonymous caller → `editorId` absent, deduped under one key; work handed to `schedule` (never awaited by the caller); debug prints; send errors swallowed, timeout `TELEMETRY_TIMEOUT_MS`
- [ ] `vexVersions` from each package's own version constant (`@vexcms/next` passes its own, plus core's)
- [ ] `package.json`/`tsup.config.ts`: `./runtime` export
- [ ] Tests: dedupe across calls and day rollover (fake timers), opt-outs, hostKind table, editor hash stable and salt-dependent, no `config` on admin-init, schedule called not awaited

`recordRuntimeTelemetryEvents` never reads `vexVersions` itself — the calling adapter supplies it, already resolved from its own build (Step 7 shows `@vexcms/next`'s `tsup.config.ts`/`vitest.config.ts` injection; the telemetry package carries no build-time version constant of its own).

#### packages/telemetry/src/runtime/types.ts

```ts
import type { TELEMETRY_RUNTIME_EVENTS, TELEMETRY_SCHEMA_VERSION } from "../constants";
import type { AnonymizedConfig } from "../types";

/** Derived from {@link TELEMETRY_RUNTIME_EVENTS}. */
export type RuntimeTelemetryEventName = (typeof TELEMETRY_RUNTIME_EVENTS)[number];

/**
 * Coarse bucket for the host a runtime event was recorded on — never the
 * domain itself, since domains are guessable and would make the receiver a
 * reverse-lookup of a project's real hostnames.
 */
export type TelemetryHostKind = "localhost" | "vercelPreview" | "custom" | "unknown";

/** The full payload one `server-init`/`admin-init` runtime event sends. */
export interface RuntimeTelemetryEvent {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  event: RuntimeTelemetryEventName;
  deploymentId: string;
  sentAt: string;
  nodeEnv: string;
  nodeVersion: string;
  framework: "next";
  vexVersions: Record<string, string>;
  hostKind: TelemetryHostKind;
  /** Present only on `admin-init`, and only for a signed-in caller. */
  editorId?: string;
  /** Present only on `server-init` — a positional snapshot, never hashed (no secret at runtime). */
  config?: AnonymizedConfig;
}
```

#### packages/telemetry/src/runtime/resolveHostKind.ts

```ts
import type { TelemetryHostKind } from "./types";

const LOOPBACK_IPV4_PATTERN = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

function stripPort(host: string): string {
  if (host.startsWith("[")) {
    const closeBracket = host.indexOf("]");
    return closeBracket === -1 ? host.slice(1) : host.slice(1, closeBracket);
  }
  const lastColon = host.lastIndexOf(":");
  if (lastColon === -1) return host;
  const afterColon = host.slice(lastColon + 1);
  return /^\d+$/.test(afterColon) ? host.slice(0, lastColon) : host;
}

/**
 * Buckets a `Host` header value into a {@link TelemetryHostKind}, never the
 * domain itself.
 * @param props.host The raw `Host` header value, or `null` when unavailable.
 * @returns `"localhost"` for loopback hosts, `"vercelPreview"` for
 *   `*.vercel.app`, `"custom"` for anything else, `"unknown"` for a missing host.
 */
export function resolveHostKind(props: { host: string | null }): TelemetryHostKind {
  if (!props.host) return "unknown";
  const hostname = stripPort(props.host).toLowerCase();
  if (!hostname) return "unknown";
  if (
    hostname === "localhost" ||
    hostname === "::1" ||
    LOOPBACK_IPV4_PATTERN.test(hostname) ||
    hostname.endsWith(".local")
  ) {
    return "localhost";
  }
  if (hostname.endsWith(".vercel.app")) return "vercelPreview";
  return "custom";
}
```

#### packages/telemetry/src/runtime/resolveHostKind.test.ts

```ts
import { describe, expect, it } from "vitest";
import { resolveHostKind } from "./resolveHostKind";

describe("resolveHostKind", () => {
  const cases: Array<[string | null, string]> = [
    ["localhost:3000", "localhost"],
    ["localhost", "localhost"],
    ["127.0.0.1:3000", "localhost"],
    ["127.0.0.1", "localhost"],
    ["[::1]:3000", "localhost"],
    ["my-machine.local", "localhost"],
    ["preview-abc123.vercel.app", "vercelPreview"],
    ["admin.vexcms.dev", "custom"],
    ["admin.vexcms.dev:443", "custom"],
    [null, "unknown"],
    ["", "unknown"],
  ];

  it.each(cases)("resolves %s to %s", (host, expected) => {
    expect(resolveHostKind({ host })).toBe(expected);
  });
});
```

#### packages/telemetry/src/runtime/isRuntimeTelemetryEnabled.ts

```ts
import type { VexConfig } from "@vexcms/core";
import { TELEMETRY_ENV } from "../constants";
import type { TelemetryEnv } from "../types";

function isEnvFlagSet(props: { env: TelemetryEnv; key: string }): boolean {
  const value = props.env[props.key];
  return value !== undefined && value !== "" && value !== "0" && value.toLowerCase() !== "false";
}

/**
 * Resolves whether a runtime telemetry event should fire. No per-machine
 * settings and no CI detection — the running process has neither a settings
 * file nor `CI` set the way a terminal does, and Vercel sets `VERCEL=1` at
 * runtime rather than `CI`.
 * @param props.config The resolved server config, carrying the opt-out.
 * @param props.env Environment to read `DO_NOT_TRACK`/`VEX_TELEMETRY_DISABLED` from.
 * @returns `true` when nothing disables runtime telemetry.
 */
export function isRuntimeTelemetryEnabled(props: { config: VexConfig; env: TelemetryEnv }): boolean {
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.doNotTrack })) return false;
  if (isEnvFlagSet({ env: props.env, key: TELEMETRY_ENV.disabled })) return false;
  return props.config.telemetry.enabled;
}
```

#### packages/telemetry/src/runtime/sendRuntimeTelemetryEvent.ts

```ts
import { DEFAULT_TELEMETRY_ENDPOINT, TELEMETRY_ENV, TELEMETRY_TIMEOUT_MS } from "../constants";
import { isDebugEnabled } from "../sendTelemetryEvent";
import type { TelemetryEnv } from "../types";
import type { RuntimeTelemetryEvent } from "./types";

/**
 * Sends one runtime telemetry event over HTTP, never throwing and never
 * delaying its caller beyond {@link TELEMETRY_TIMEOUT_MS}. In debug mode the
 * event is printed to stderr instead of being sent. Reads no settings file
 * and touches no filesystem — the running site may have neither.
 * @param props.event The event to send.
 * @param props.env Environment used to resolve `VEX_TELEMETRY_ENDPOINT` and
 *   `VEX_TELEMETRY_DEBUG`.
 */
export async function sendRuntimeTelemetryEvent(props: { event: RuntimeTelemetryEvent; env: TelemetryEnv }): Promise<void> {
  if (isDebugEnabled(props.env)) {
    process.stderr.write(`[vex telemetry] ${JSON.stringify(props.event, null, 2)}\n`);
    return;
  }

  const endpoint = props.env[TELEMETRY_ENV.endpoint] ?? DEFAULT_TELEMETRY_ENDPOINT;
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(props.event),
      signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
    });
  } catch {
    return;
  }
}
```

#### packages/telemetry/src/runtime/recordRuntimeTelemetryEvents.ts

```ts
import type { VexConfig } from "@vexcms/core";
import { anonymizeConfig } from "../anonymizeConfig";
import { TELEMETRY_SCHEMA_VERSION } from "../constants";
import { createDeploymentId, resolveConvexDeploymentName } from "../deploymentId";
import { hashTelemetryValue } from "../hashTelemetryValue";
import type { AnonymizedConfig, TelemetryEnv } from "../types";
import { isRuntimeTelemetryEnabled } from "./isRuntimeTelemetryEnabled";
import { resolveHostKind } from "./resolveHostKind";
import { sendRuntimeTelemetryEvent } from "./sendRuntimeTelemetryEvent";
import type { RuntimeTelemetryEvent } from "./types";

let hasSentServerInit = false;
const sentAdminInitKeys = new Set<string>();

/**
 * Resets this module's process-level dedupe state. Test-only — never
 * re-exported from `src/runtime/index.ts`, since no caller outside a test
 * should ever re-arm a process's own telemetry.
 */
export function _resetRuntimeTelemetryStateForTests(): void {
  hasSentServerInit = false;
  sentAdminInitKeys.clear();
}

function resolveEditorId(props: { user: Record<string, unknown> | null; deploymentName: string }): string | undefined {
  if (!props.user) return undefined;
  const userId = props.user._id ?? props.user.id;
  if (typeof userId !== "string" || userId.length === 0) return undefined;
  return hashTelemetryValue({ salt: props.deploymentName, value: userId });
}

function resolveAnonymizedConfig(props: { config: VexConfig }): AnonymizedConfig | undefined {
  try {
    return anonymizeConfig({ config: props.config, ids: { kind: "positional" } });
  } catch {
    return undefined;
  }
}

/**
 * Records this process's `server-init` and, when a caller is known or
 * explicitly anonymous, `admin-init` runtime events — framework-agnostic, so
 * a future adapter besides `@vexcms/next` is one call. `server-init` fires
 * at most once per process; `admin-init` fires at most once per process per
 * (editor, UTC day). Every send is handed to `props.schedule`, never
 * awaited here, so this function itself never delays its caller's render.
 *
 * @param props.config The resolved server `VexConfig`.
 * @param props.convexUrl The project's Convex deployment URL, or `undefined`
 *   when unresolved — no event is recorded without it (no `deploymentId`).
 * @param props.host The request's `Host` header value, or `null`.
 * @param props.user The resolved caller, or `null` for an anonymous request.
 * @param props.vexVersions The calling adapter's own package versions, keyed by package name.
 * @param props.schedule Runs one send after the response is sent — typically Next's `after`.
 * @param props.env Environment to resolve enablement/debug/endpoint against; defaults to `process.env`.
 */
export function recordRuntimeTelemetryEvents(props: {
  config: VexConfig;
  convexUrl: string | undefined;
  host: string | null;
  user: Record<string, unknown> | null;
  vexVersions: Record<string, string>;
  schedule: (task: () => Promise<void>) => void;
  env?: TelemetryEnv;
}): void {
  const env = props.env ?? process.env;
  if (!isRuntimeTelemetryEnabled({ config: props.config, env })) return;
  if (!props.convexUrl) return;

  const deploymentName = resolveConvexDeploymentName({ convexUrl: props.convexUrl });
  if (!deploymentName) return;

  const deploymentId = createDeploymentId({ deploymentName });
  const hostKind = resolveHostKind({ host: props.host });
  const now = new Date();
  const editorId = resolveEditorId({ user: props.user, deploymentName });

  if (!hasSentServerInit) {
    hasSentServerInit = true;
    const anonymizedConfig = resolveAnonymizedConfig({ config: props.config });
    const event: RuntimeTelemetryEvent = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      event: "server-init",
      deploymentId,
      sentAt: now.toISOString(),
      nodeEnv: env.NODE_ENV ?? "unknown",
      nodeVersion: process.version,
      framework: "next",
      vexVersions: props.vexVersions,
      hostKind,
      ...(anonymizedConfig ? { config: anonymizedConfig } : {}),
    };
    props.schedule(() => sendRuntimeTelemetryEvent({ event, env }));
  }

  const dayKey = `${editorId ?? "anonymous"}:${now.toISOString().slice(0, 10)}`;
  if (!sentAdminInitKeys.has(dayKey)) {
    sentAdminInitKeys.add(dayKey);
    const event: RuntimeTelemetryEvent = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      event: "admin-init",
      deploymentId,
      sentAt: now.toISOString(),
      nodeEnv: env.NODE_ENV ?? "unknown",
      nodeVersion: process.version,
      framework: "next",
      vexVersions: props.vexVersions,
      hostKind,
      ...(editorId ? { editorId } : {}),
    };
    props.schedule(() => sendRuntimeTelemetryEvent({ event, env }));
  }
}
```

#### packages/telemetry/src/runtime/recordRuntimeTelemetryEvents.test.ts

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VexConfig } from "@vexcms/core";
import { resolveConvexDeploymentName } from "../deploymentId";
import { hashTelemetryValue } from "../hashTelemetryValue";
import type { AnonymizedConfig } from "../types";
import type { RuntimeTelemetryEvent } from "./types";

const anonymizedConfigStub: AnonymizedConfig = {
  collectionCount: 0,
  globalCount: 0,
  mediaCollectionCount: 0,
  blockCount: 0,
  fieldCount: 0,
  resources: [],
  blocks: [],
  fields: [],
  features: {
    drafts: false,
    livePreview: false,
    conditions: false,
    slots: false,
    inputMasks: false,
    localization: false,
    auth: false,
    authAdapter: "none",
    access: {
      enabled: false,
      roleCount: 0,
      ruleCount: 0,
      fieldPermissionRuleCount: 0,
      queryConstraintRuleCount: 0,
      callbackRuleCount: 0,
      customActionCount: 0,
      customResourceCount: 0,
      organizations: false,
    },
    hookCount: 0,
  },
  storageAdapterKinds: [],
};

const anonymizeConfigMock = vi.fn(() => anonymizedConfigStub);
vi.mock("../anonymizeConfig", () => ({ anonymizeConfig: () => anonymizeConfigMock() }));

const sendRuntimeTelemetryEventMock = vi.fn(async () => {});
vi.mock("./sendRuntimeTelemetryEvent", () => ({
  sendRuntimeTelemetryEvent: (...args: unknown[]) => sendRuntimeTelemetryEventMock(...args),
}));

import { _resetRuntimeTelemetryStateForTests, recordRuntimeTelemetryEvents } from "./recordRuntimeTelemetryEvents";

const CONVEX_URL = "https://happy-animal-123.convex.cloud";
const OTHER_CONVEX_URL = "https://other-deployment-456.convex.cloud";
const DEPLOYMENT_NAME = resolveConvexDeploymentName({ convexUrl: CONVEX_URL }) as string;

function buildConfig(props: { telemetryEnabled?: boolean } = {}): VexConfig {
  return { telemetry: { enabled: props.telemetryEnabled ?? true, hideLogs: false } } as unknown as VexConfig;
}

function createSchedule() {
  const tasks: Array<() => Promise<void>> = [];
  const schedule = vi.fn((task: () => Promise<void>) => {
    tasks.push(task);
  });
  return { schedule, tasks };
}

async function sentEvents(tasks: Array<() => Promise<void>>): Promise<RuntimeTelemetryEvent[]> {
  const before = sendRuntimeTelemetryEventMock.mock.calls.length;
  await Promise.all(tasks.map((task) => task()));
  return sendRuntimeTelemetryEventMock.mock.calls
    .slice(before)
    .map(([arg]) => (arg as { event: RuntimeTelemetryEvent }).event);
}

describe("recordRuntimeTelemetryEvents", () => {
  beforeEach(() => {
    _resetRuntimeTelemetryStateForTests();
    anonymizeConfigMock.mockClear();
    sendRuntimeTelemetryEventMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("schedules both events on the first call, without awaiting the send", async () => {
    const { schedule, tasks } = createSchedule();

    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: "admin.example.com",
      user: { _id: "user-1" },
      vexVersions: { "@vexcms/next": "0.1.0" },
      schedule,
      env: {},
    });

    expect(schedule).toHaveBeenCalledTimes(2);
    expect(sendRuntimeTelemetryEventMock).not.toHaveBeenCalled();

    const [serverInit, adminInit] = await sentEvents(tasks);
    expect(serverInit?.event).toBe("server-init");
    expect(serverInit?.config).toEqual(anonymizedConfigStub);
    expect(adminInit?.event).toBe("admin-init");
    expect(adminInit?.config).toBeUndefined();
    expect(adminInit?.editorId).toBe(hashTelemetryValue({ salt: DEPLOYMENT_NAME, value: "user-1" }));
  });

  it("sends no server-init again on later calls in the same process", () => {
    const { schedule } = createSchedule();
    const call = () =>
      recordRuntimeTelemetryEvents({
        config: buildConfig(),
        convexUrl: CONVEX_URL,
        host: null,
        user: { _id: "user-1" },
        vexVersions: {},
        schedule,
        env: {},
      });

    call();
    expect(schedule).toHaveBeenCalledTimes(2);
    call();
    expect(schedule).toHaveBeenCalledTimes(2);
  });

  it("sends a new admin-init once per UTC day, resending after rollover", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T23:59:59.000Z"));
    const { schedule } = createSchedule();
    const call = () =>
      recordRuntimeTelemetryEvents({
        config: buildConfig(),
        convexUrl: CONVEX_URL,
        host: null,
        user: { id: "user-2" },
        vexVersions: {},
        schedule,
        env: {},
      });

    call();
    expect(schedule).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-11-28T23:59:59.500Z"));
    call();
    expect(schedule).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-11-29T00:00:00.100Z"));
    call();
    expect(schedule).toHaveBeenCalledTimes(3);
  });

  it("dedupes anonymous callers under one key and omits editorId", async () => {
    const { schedule, tasks } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });

    expect(schedule).toHaveBeenCalledTimes(2);
    const [, adminInit] = await sentEvents(tasks);
    expect(adminInit?.editorId).toBeUndefined();
  });

  it("hashes the same user id to the same editorId, and a different hash per deployment", () => {
    const { schedule: scheduleA, tasks: tasksA } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: { _id: "user-3" },
      vexVersions: {},
      schedule: scheduleA,
      env: {},
    });

    _resetRuntimeTelemetryStateForTests();
    const { schedule: scheduleB, tasks: tasksB } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: OTHER_CONVEX_URL,
      host: null,
      user: { _id: "user-3" },
      vexVersions: {},
      schedule: scheduleB,
      env: {},
    });

    const firstEditorId = scheduleA.mock.calls[1]?.[0];
    const secondEditorId = scheduleB.mock.calls[1]?.[0];
    expect(firstEditorId).toBeDefined();
    expect(secondEditorId).toBeDefined();
    expect(tasksA).toBeDefined();
    expect(tasksB).toBeDefined();
    const expectedFirst = hashTelemetryValue({ salt: DEPLOYMENT_NAME, value: "user-3" });
    const otherDeploymentName = resolveConvexDeploymentName({ convexUrl: OTHER_CONVEX_URL }) as string;
    const expectedSecond = hashTelemetryValue({ salt: otherDeploymentName, value: "user-3" });
    expect(expectedFirst).not.toBe(expectedSecond);
  });

  it("sends nothing when convexUrl is undefined", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: undefined,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when config.telemetry.enabled is false", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig({ telemetryEnabled: false }),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when DO_NOT_TRACK is set", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: { DO_NOT_TRACK: "1" },
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when VEX_TELEMETRY_DISABLED is set", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: { VEX_TELEMETRY_DISABLED: "1" },
    });
    expect(schedule).not.toHaveBeenCalled();
  });
});
```

#### packages/telemetry/src/runtime/index.ts

```ts
export type { RuntimeTelemetryEvent, RuntimeTelemetryEventName, TelemetryHostKind } from "./types";
export { isRuntimeTelemetryEnabled } from "./isRuntimeTelemetryEnabled";
export { recordRuntimeTelemetryEvents } from "./recordRuntimeTelemetryEvents";
export { resolveHostKind } from "./resolveHostKind";
```

#### packages/telemetry/package.json

1 edit — `exports` gains `./runtime` beside the existing `"."`/`"./config"` entries.

**1 — `exports`.** Add after `"./config"`:

```json
    "./runtime": {
      "import": "./dist/runtime/index.js",
      "types": "./dist/runtime/index.d.ts"
    }
```

#### packages/telemetry/tsup.config.ts

1 edit — `entry` gains the runtime barrel.

**1 — `entry`.** Replace the array:

```ts
  entry: ["src/index.ts", "src/config.ts", "src/runtime/index.ts"],
```

Verify: `pnpm --filter @vexcms/telemetry exec vitest run src/runtime && pnpm --filter @vexcms/telemetry run build` green; `@vexcms/telemetry/runtime` export resolves.

### Step 7 — Wire runtime events into NextAdminPage [agent]
Why: the admin page is the one place every deployed VexCMS admin runs.
- [ ] `@vexcms/next` depends on `@vexcms/telemetry` (`workspace:^`); peer `next >=15.1.0` (`after`)
- [ ] `NextAdminPage`: read `host` from `headers()`, then call `recordRuntimeTelemetryEvents({ …, schedule: after })` after the auth promise resolves, without awaiting the send
- [ ] Test: the page module passes `after` as `schedule` and never awaits the send (mock)

`after()` (`next/server`) reads its request context from `AsyncLocalStorage` at the moment it is called — calling it later from a detached, un-awaited `.then()` continuation risks running after that context has already been torn down for the request, which is why the Next docs restrict calling `after` to "during render" rather than from a floating microtask. `after()` itself can be called synchronously anywhere inside `NextAdminPage`'s own render, including before any particular branch's own `await authPromise` — and nesting one `after()` call inside another is explicitly supported, which is what lets the outer `after()` wait on `authPromise` (a plain promise, not a request-time API) before calling `recordRuntimeTelemetryEvents`, itself scheduling the real send via a second, inner `after()` call. `host` is still read via `headers()` before any `after()` call, since Server Components cannot call request APIs from inside one.

#### packages/next/src/telemetry/vexVersions.ts

```ts
declare const __VEX_NEXT_VERSION__: string;
declare const __VEX_CORE_VERSION__: string;

/**
 * `@vexcms/next` and `@vexcms/core`'s own published versions, injected at
 * build time (`tsup.config.ts`'s `define`, mirrored for tests by
 * `vitest.config.ts`) from each package's own `package.json` — never read
 * from disk at runtime, since the running admin bundle has no filesystem
 * access to either file.
 */
export const VEX_VERSIONS: Record<string, string> = {
  "@vexcms/next": __VEX_NEXT_VERSION__,
  "@vexcms/core": __VEX_CORE_VERSION__,
};
```

#### packages/next/tsup.config.ts

2 edits — read both packages' versions at config-load time, then inject them for the server-components entry (the one bundling `NextAdminPage.tsx`).

**1 — imports.** Add before `defineConfig`:

```ts
import { readFileSync } from "node:fs";
import { defineConfig } from "tsup";

const nextPackageVersion = (
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }
).version;
const corePackageVersion = (
  JSON.parse(readFileSync(new URL("../core/package.json", import.meta.url), "utf8")) as { version: string }
).version;
```

**2 — server-components config block.** Add `define` beside the existing `clean: true` in the first (`NextAdminPage`/`NextAdminLayout`/…) config object:

```ts
    clean: true,
    define: {
      __VEX_NEXT_VERSION__: JSON.stringify(nextPackageVersion),
      __VEX_CORE_VERSION__: JSON.stringify(corePackageVersion),
    },
```

#### packages/next/vitest.config.ts

1 edit — mirror the same `define` so `vexVersions.ts` resolves under `vitest run` the same way it does from the built bundle.

**1 — imports and `define`.** Replace the top of the file:

```ts
import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const nextPackageVersion = (
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }
).version;
const corePackageVersion = (
  JSON.parse(readFileSync(new URL("../core/package.json", import.meta.url), "utf8")) as { version: string }
).version;

export default defineConfig({
  define: {
    __VEX_NEXT_VERSION__: JSON.stringify(nextPackageVersion),
    __VEX_CORE_VERSION__: JSON.stringify(corePackageVersion),
  },
  test: {
```

#### packages/next/package.json

1 edit — `dependencies` gains `@vexcms/telemetry`.

**1 — `dependencies`.** Add beside `@vexcms/core`:

```json
    "@vexcms/telemetry": "workspace:^",
```

#### pnpm-workspace.yaml

1 edit — the `peers` catalog's `next` floor moves to the first version carrying stable `after`.

**1 — `catalogs.peers`.** Replace the `next` line:

```yaml
    # `after` (next/server) became stable in 15.1.0 — the runtime telemetry sender needs it.
    next: ">=15.1.0"
```

#### packages/next/src/NextAdminPage.tsx

2 edits.

**1 — imports.** Replace the value-import block after the `@vexcms/react/admin` import:

```ts
import { dehydrate } from "@tanstack/react-query";
import { recordRuntimeTelemetryEvents } from "@vexcms/telemetry/runtime";
import { fetchQuery } from "convex/nextjs";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";

import { HydrationBoundaryClient } from "./HydrationBoundaryClient";
import { convexServerQueryKey, getServerQueryClient } from "./serverQueryClient";
import { VEX_VERSIONS } from "./telemetry/vexVersions";
```

**2 — `NextAdminPage` body.** Add after the `authPromise` fallback (`const authPromise: Promise<VexApiAuth> = props.authPromise ?? Promise.resolve({ user: null });`), before `if (path.length === 0) {`:

```ts
  const host = (await headers()).get("host");
  after(async () => {
    const auth = await authPromise;
    recordRuntimeTelemetryEvents({
      config: props.config,
      convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
      host,
      user: auth.user,
      vexVersions: VEX_VERSIONS,
      schedule: after,
    });
  });

```

#### packages/next/src/NextAdminPage.test.ts

2 edits.

**1 — hoisted mocks.** Replace the hoisted block and its `vi.mock` calls:

```ts
const { fetchQueryMock, notFoundMock, afterMock, recordRuntimeTelemetryEventsMock, headersGetMock } = vi.hoisted(() => ({
  fetchQueryMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  afterMock: vi.fn((_task: () => Promise<void>) => {}),
  recordRuntimeTelemetryEventsMock: vi.fn(),
  headersGetMock: vi.fn((_name: string): string | null => null),
}));

vi.mock("convex/nextjs", () => ({ fetchQuery: fetchQueryMock }));
vi.mock("next/navigation", () => ({ notFound: notFoundMock }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: headersGetMock }),
}));
vi.mock("next/server", () => ({ after: afterMock }));
vi.mock("@vexcms/telemetry/runtime", () => ({ recordRuntimeTelemetryEvents: recordRuntimeTelemetryEventsMock }));
```

**2 — new describe block.** Add after the file's last `describe` block (`NextAdminPage — server auth (auth is optional)`):

```ts

describe("NextAdminPage — runtime telemetry", () => {
  beforeEach(() => {
    afterMock.mockClear();
    recordRuntimeTelemetryEventsMock.mockClear();
    headersGetMock.mockClear();
    fetchQueryMock.mockReset().mockResolvedValue({ page: [], isDone: true, continueCursor: "" });
  });

  it("schedules runtime telemetry via `after`, passing `after` itself as `schedule`, without awaiting the send", async () => {
    headersGetMock.mockImplementation((name: string) => (name === "host" ? "admin.example.com" : null));
    const auth: VexApiAuth = { user: { _id: "user-1" } };

    await render([], {}, { auth });

    expect(afterMock).toHaveBeenCalledOnce();
    expect(recordRuntimeTelemetryEventsMock).not.toHaveBeenCalled();

    const scheduledTask = afterMock.mock.calls[0]?.[0] as () => Promise<void>;
    await scheduledTask();

    expect(recordRuntimeTelemetryEventsMock).toHaveBeenCalledOnce();
    const call = recordRuntimeTelemetryEventsMock.mock.calls[0]?.[0] as {
      host: string | null;
      user: VexApiAuth["user"];
      schedule: unknown;
      vexVersions: Record<string, string>;
    };
    expect(call.host).toBe("admin.example.com");
    expect(call.user).toEqual(auth.user);
    expect(call.schedule).toBe(afterMock);
    expect(call.vexVersions).toEqual(VEX_VERSIONS);
  });

  it("calls `after` once per render regardless of which branch runs", async () => {
    await render(["collections", "posts"], {});
    expect(afterMock).toHaveBeenCalledOnce();
  });
});
```

This file also needs `VEX_VERSIONS` imported for the assertion above — add it beside the existing local imports:

```ts
import { VEX_VERSIONS } from "./telemetry/vexVersions";
```

Verify: `pnpm --filter @vexcms/next run test && pnpm --filter @vexcms/next run typecheck` green; `VEX_TELEMETRY_DEBUG=1 pnpm --filter test dev`, open `/admin` twice → one `server-init` and one `admin-init` printed.

### Step 8 — Receiver on www [agent]
Why: the production receiver, ported from apps/test, behind `/api/telemetry`.
- [ ] `src/db/constants/telemetry.ts`: table slugs, rate-limit names, body cap, editor-hash cap per day row
- [ ] VexCMS collections (ported from apps/test, so the signed-in admin browses them; the anonymous demo `user` role never sees them): `telemetryCliEvents` (raw CLI events), `telemetryProjects` (one row per `projectId`, ported derived columns and saved views), `telemetryDeployments` (`deploymentId` → `projectId`, first/last seen), `telemetryDeploymentDays` (`deploymentId` + UTC `day` + `nodeEnv`: `serverInitCount`, `adminInitCount`, `editorIds` capped, `editorCount`, `hostKinds`, `vexVersions`, `latestConfig`); indexes for every lookup and deletion path; registered in `vex.config.ts`
- [ ] `src/auth/access.ts`: register the four resources; `admin` gets read + saved views only (no create/update/delete); `user` (and so `anonRole`) stays denied by its existing `"*": false`
- [ ] `convex/telemetry/validators.ts`: v2 CLI and runtime validators (unknown keys rejected; `config` stays `v.any()` behind the size cap)
- [ ] `convex/telemetry/deriveTelemetryProject.ts` + test (ported from apps/test, plain columns)
- [ ] `convex/telemetry/ingest.ts`: `ingestCliEvent` (raw insert + project upsert + deployment link), `ingestRuntimeEvent` (day-row upsert)
- [ ] `convex/telemetry/rateLimits.ts`: per attested hashed IP (reuses `hashClientIp`), per project/deployment id, global; never stores an IP
- [ ] `convex/telemetry/deleteTelemetryProject.ts`: `internalMutation` deleting every row tied to a `projectId` (events, project row, deployment links, those deployments' day rows)
- [ ] `convex/http.ts`: `POST /telemetry/events` — attestation, 413/400/429, v1 → 204 drop, 204 on success
- [ ] `src/app/api/telemetry/route.ts`: `POST` forwards the body to the Convex HTTP action with the attested-IP headers (mirrors `withClientIpAttestation`)
- [ ] `vex.config.server.ts`: `telemetry: false`
- [ ] [dev] `vex dev --once` in apps/www regenerates `vex.schema.ts` with the four tables
- [ ] Tests (convex-test): v1 dropped, v2 CLI event creates project + deployment link, runtime events increment one day row, editor cap, oversize 413, rate limit 429, deletion removes every row, no stored document has an IP-like field; access test: `user` role reads none of the four, `admin` reads all and can't write

`vex.schema.ts` carries the `⚠️ AUTO-GENERATED BY VEX CMS — DO NOT EDIT ⚠️` banner and is normally produced by `vex dev`/`vex generate` against a live Convex deployment — this agent has neither, so it cannot run the generator to pick up the four new tables. The edit below hand-writes the exact output `generateVexSchema` produces for the field maps declared in this step (confirmed against this same file's existing `testimonials`/`products`/`leads` tables — identical `select`/`checkbox`/`json`/compound-`indexes` codegen shapes), so every other file in this step that imports `Doc<"telemetryCliEvents">` etc. typechecks without a live deployment. The `[dev]` bullet is the real source of truth: the developer runs `vex dev --once` in `apps/www` once a deployment exists, and the generator either reproduces this block byte-for-byte or this block is replaced with whatever it actually emits.

#### apps/www/src/db/constants/telemetry.ts

```ts
import { TELEMETRY_MAX_BODY_BYTES } from "@vexcms/telemetry"

export const TABLE_SLUG_TELEMETRY_CLI_EVENTS = "telemetryCliEvents" as const
export const TABLE_SLUG_TELEMETRY_PROJECTS = "telemetryProjects" as const
export const TABLE_SLUG_TELEMETRY_DEPLOYMENTS = "telemetryDeployments" as const
export const TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS = "telemetryDeploymentDays" as const

export { TELEMETRY_MAX_BODY_BYTES }

/**
 * `telemetryDeploymentDays.editorIds` cap: `ingestRuntimeEvent` stops adding
 * new distinct editor hashes to a day row once it holds this many, so one
 * busy deployment can never grow a day row past Convex's document size
 * limit. `editorCount` mirrors `editorIds.length`, so it is bounded by the
 * same cap.
 */
export const TELEMETRY_DAY_EDITOR_CAP = 500

/** `telemetryRateLimiter` limit names (`convex/telemetry/rateLimits.ts`). */
export const TELEMETRY_RATE_LIMIT_NAMES = {
  perIp: "telemetryPerIp",
  unattested: "telemetryUnattested",
  perResource: "telemetryPerResource",
  global: "telemetryGlobal",
} as const
```

#### apps/www/src/db/constants/index.ts

1 edit — re-exports the new constants module.

**1 — beside the existing `export * from "./auth"` re-export.**

```ts
export * from "./auth"
export * from "./telemetry"
```

#### apps/www/src/vexcms/collections/telemetryCliEvents.ts

```ts
import { checkbox, defineCollection, json, number, select, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_CLI_EVENTS } from "~/db/constants";

export const telemetryCliEvents = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_CLI_EVENTS,
  interfaceName: "TelemetryCliEvent",
  timestamps: false,
  labels: {
    singular: "Telemetry CLI Event",
    plural: "Telemetry CLI Events",
  },
  admin: {
    useAsTitle: "event",
    icon: "Radar",
    view: {
      sort: { field: "_creationTime", order: "desc" },
      columns: [
        { field: "event", width: 110 },
        { field: "projectId", width: 220 },
        { field: "deploymentId", width: 220 },
        { field: "outcomeStatus", width: 110 },
        { field: "failureStage", width: 150 },
        { field: "errorCode", width: 170 },
        { field: "framework", width: 110 },
        { field: "vexCoreVersion", width: 150 },
        { field: "isCi", width: 70 },
        { field: "machineId", hidden: true },
        { field: "schemaVersion", hidden: true },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    event: select({
      label: "Event",
      required: true,
      options: [
        { label: "Dev", value: "dev" },
        { label: "Deploy", value: "deploy" },
        { label: "Create", value: "create" },
      ],
    }),
    schemaVersion: number({
      label: "Schema Version",
      required: true,
    }),
    machineId: text({
      label: "Machine ID",
      required: true,
    }),
    projectId: text({
      label: "Project ID",
      index: "by_projectId",
    }),
    deploymentId: text({
      label: "Deployment ID",
      index: "by_deploymentId",
    }),
    isCi: checkbox({
      label: "CI",
      required: true,
    }),
    outcomeStatus: select({
      label: "Outcome",
      required: true,
      options: [
        { label: "Ok", value: "ok" },
        { label: "Failed", value: "failed" },
      ],
    }),
    failureStage: select({
      label: "Failure Stage",
      options: [
        { label: "Resolve Config", value: "resolveConfig" },
        { label: "Load Config", value: "loadConfig" },
        { label: "Generate Schema", value: "generateSchema" },
        { label: "Scaffold", value: "scaffold" },
      ],
    }),
    errorCode: select({
      label: "Error Code",
      options: [
        { label: "Config Error", value: "configError" },
        { label: "Access Config Error", value: "accessConfigError" },
        { label: "Auth Config Error", value: "authConfigError" },
        { label: "Component Config Error", value: "componentConfigError" },
        { label: "Storage Config Error", value: "storageConfigError" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    framework: select({
      label: "Framework",
      required: true,
      options: [
        { label: "Next.js", value: "next" },
        { label: "TanStack", value: "tanstack" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    vexCoreVersion: text({
      label: "vex Core Version",
    }),
    payload: json({
      label: "Payload",
      required: true,
    }),
  },
});
```

#### apps/www/src/vexcms/collections/telemetryProjects.ts

Ported verbatim from `apps/test/src/vexcms/collections/telemetryProjects.ts` (build-time-telemetry spec) — same fields, same `admin.views`, only the slug import now resolves against www's own `~/db/constants`.

```ts
import { ADMIN_FIELDS, checkbox, date, defineCollection, json, number, select, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_PROJECTS } from "~/db/constants";

export const telemetryProjects = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_PROJECTS,
  interfaceName: "TelemetryProject",
  timestamps: false,
  labels: {
    singular: "Telemetry Project",
    plural: "Telemetry Projects",
  },
  admin: {
    useAsTitle: "projectId",
    icon: "Gauge",
    view: {
      sort: { field: "lastSeenAt", order: "desc" },
      columns: [
        { field: "projectId", pinned: "left", width: 220 },
        { field: "framework", width: 110 },
        { field: "packageManager", width: 110 },
        { field: "devEventCount", width: 90 },
        { field: "deployEventCount", width: 100 },
        { field: "createEventCount", width: 100 },
        { field: "failedEventCount", width: 90 },
        { field: "lastOutcomeStatus", width: 110 },
        { field: "collectionCount", width: 100 },
        { field: "fieldCount", width: 90 },
        { field: "lastSeenAt", width: 170 },
      ],
      bulkActions: { delete: false },
    },
    views: [
      {
        viewId: "recently-active",
        name: "Recently Active",
        description: "Every known project, newest activity first.",
        state: {
          sort: { field: "lastSeenAt", order: "desc" },
          columns: [
            "projectId",
            "framework",
            "devEventCount",
            "deployEventCount",
            "createEventCount",
            "lastOutcomeStatus",
            "lastSeenAt",
          ],
        },
      },
      {
        viewId: "failing-setups",
        name: "Failing Setups",
        description: "Projects whose most recent event failed.",
        state: {
          where: { field: "lastOutcomeStatus", op: "eq", value: "failed" },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "framework", "lastFailureStage", "lastErrorCode", "failedEventCount", "lastSeenAt"],
        },
      },
      {
        viewId: "uses-drafts",
        name: "Uses Drafts",
        description: "Projects with at least one draft-enabled collection or global.",
        state: {
          where: { field: "featureDrafts", op: "eq", value: true },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "framework", "collectionCount", "fieldCount", "lastSeenAt"],
        },
      },
      {
        viewId: "uses-rbac",
        name: "Uses RBAC",
        description: "Projects with access control enabled.",
        state: {
          where: { field: "accessEnabled", op: "eq", value: true },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "framework", "accessRoleCount", "accessRuleCount", "lastSeenAt"],
        },
      },
      {
        viewId: "query-constraint-access",
        name: "Query-Constraint Access",
        description: "Projects declaring at least one query-constraint access rule.",
        state: {
          where: { field: "accessQueryConstraintRuleCount", op: "gt", value: 0 },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "accessQueryConstraintRuleCount", "accessRuleCount", "lastSeenAt"],
        },
      },
      {
        viewId: "largest-apps",
        name: "Largest Apps",
        description: "Projects ranked by field count.",
        state: {
          sort: { field: "fieldCount", order: "desc" },
          columns: [
            "projectId",
            "collectionCount",
            "fieldCount",
            "globalCount",
            "mediaCollectionCount",
            "blockCount",
            "lastSeenAt",
          ],
        },
      },
      {
        viewId: "most-collections",
        name: "Most Collections",
        description: "Projects ranked by collection count.",
        state: {
          sort: { field: "collectionCount", order: "desc" },
          columns: ["projectId", "collectionCount", "framework", "lastSeenAt"],
        },
      },
      {
        viewId: "most-globals",
        name: "Most Globals",
        description: "Projects ranked by global count.",
        state: {
          sort: { field: "globalCount", order: "desc" },
          columns: ["projectId", "globalCount", "framework", "lastSeenAt"],
        },
      },
      {
        viewId: "nextjs",
        name: "Next.js",
        description: "Projects running the Next.js framework.",
        state: {
          where: { field: "framework", op: "eq", value: "next" },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "packageManager", "devEventCount", "lastSeenAt"],
        },
      },
      {
        viewId: "tanstack",
        name: "TanStack",
        description: "Projects running the TanStack Start framework.",
        state: {
          where: { field: "framework", op: "eq", value: "tanstack" },
          sort: { field: "lastSeenAt", order: "desc" },
          columns: ["projectId", "packageManager", "devEventCount", "lastSeenAt"],
        },
      },
      {
        viewId: "custom-hooks",
        name: "Custom Hooks",
        description: "Projects declaring at least one collection/global lifecycle hook.",
        state: {
          where: { field: "hookCount", op: "gt", value: 0 },
          sort: { field: "hookCount", order: "desc" },
          columns: ["projectId", "hookCount", "framework", "lastSeenAt"],
        },
      },
    ],
  },
  fields: {
    projectId: text({
      label: "Project ID",
      required: true,
      index: "by_projectId",
    }),
    firstSeenAt: date({
      label: "First Seen At",
      required: true,
    }),
    lastSeenAt: date({
      label: "Last Seen At",
      required: true,
      index: "by_lastSeenAt",
      admin: { enableSorting: true },
    }),
    devEventCount: number({
      label: "Dev Event Count",
      required: true,
    }),
    deployEventCount: number({
      label: "Deploy Event Count",
      required: true,
    }),
    createEventCount: number({
      label: "Create Event Count",
      required: true,
    }),
    failedEventCount: number({
      label: "Failed Event Count",
      required: true,
    }),
    lastEvent: select({
      label: "Last Event",
      required: true,
      options: [
        { label: "Dev", value: "dev" },
        { label: "Deploy", value: "deploy" },
        { label: "Create", value: "create" },
      ],
    }),
    lastOutcomeStatus: select({
      label: "Last Outcome",
      required: true,
      options: [
        { label: "Ok", value: "ok" },
        { label: "Failed", value: "failed" },
      ],
    }),
    lastFailureStage: select({
      label: "Last Failure Stage",
      options: [
        { label: "Resolve Config", value: "resolveConfig" },
        { label: "Load Config", value: "loadConfig" },
        { label: "Generate Schema", value: "generateSchema" },
        { label: "Scaffold", value: "scaffold" },
      ],
    }),
    lastErrorCode: select({
      label: "Last Error Code",
      options: [
        { label: "Config Error", value: "configError" },
        { label: "Access Config Error", value: "accessConfigError" },
        { label: "Auth Config Error", value: "authConfigError" },
        { label: "Component Config Error", value: "componentConfigError" },
        { label: "Storage Config Error", value: "storageConfigError" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    framework: select({
      label: "Framework",
      required: true,
      options: [
        { label: "Next.js", value: "next" },
        { label: "TanStack", value: "tanstack" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    packageManager: select({
      label: "Package Manager",
      required: true,
      options: [
        { label: "pnpm", value: "pnpm" },
        { label: "npm", value: "npm" },
        { label: "Yarn", value: "yarn" },
        { label: "Bun", value: "bun" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    os: text({
      label: "OS",
      required: true,
    }),
    nodeMajor: number({
      label: "Node Major Version",
      required: true,
    }),
    vexCoreVersion: text({
      label: "vex Core Version",
    }),
    scaffoldTemplate: select({
      label: "Scaffold Template",
      options: [
        { label: "Base", value: "base" },
        { label: "Marketing", value: "marketing" },
      ],
    }),
    scaffoldBare: checkbox({
      label: "Scaffold Bare",
    }),
    scaffoldMonorepo: checkbox({
      label: "Scaffold Monorepo",
    }),
    scaffoldEmailPassword: checkbox({
      label: "Scaffold Email/Password Auth",
    }),
    scaffoldOauthProviderCount: number({
      label: "Scaffold OAuth Provider Count",
    }),
    scaffoldOrgs: checkbox({
      label: "Scaffold Organizations",
    }),
    collectionCount: number({
      label: "Collection Count",
      index: "by_collectionCount",
      admin: { enableSorting: true },
    }),
    globalCount: number({
      label: "Global Count",
      index: "by_globalCount",
      admin: { enableSorting: true },
    }),
    mediaCollectionCount: number({
      label: "Media Collection Count",
      index: "by_mediaCollectionCount",
      admin: { enableSorting: true },
    }),
    blockCount: number({
      label: "Block Count",
      index: "by_blockCount",
      admin: { enableSorting: true },
    }),
    fieldCount: number({
      label: "Field Count",
      index: "by_fieldCount",
      admin: { enableSorting: true },
    }),
    fieldTypes: select({
      label: "Field Types",
      hasMany: true,
      options: Object.values(ADMIN_FIELDS).map((field) => ({ label: `${field.type}()`, value: field.type })),
    }),
    featureDrafts: checkbox({
      label: "Uses Drafts",
    }),
    featureLivePreview: checkbox({
      label: "Uses Live Preview",
    }),
    featureConditions: checkbox({
      label: "Uses Conditional Fields",
    }),
    featureSlots: checkbox({
      label: "Uses Admin Slots",
    }),
    featureInputMasks: checkbox({
      label: "Uses Input Masks",
    }),
    featureAuth: checkbox({
      label: "Uses Auth",
    }),
    authAdapter: select({
      label: "Auth Adapter",
      options: [
        { label: "None", value: "none" },
        { label: "Better Auth", value: "betterAuth" },
        { label: "Custom", value: "custom" },
      ],
    }),
    hookCount: number({
      label: "Hook Count",
      index: "by_hookCount",
      admin: { enableSorting: true },
    }),
    accessEnabled: checkbox({
      label: "Access Enabled",
    }),
    accessRoleCount: number({
      label: "Access Role Count",
    }),
    accessRuleCount: number({
      label: "Access Rule Count",
      index: "by_accessRuleCount",
      admin: { enableSorting: true },
    }),
    accessFieldPermissionRuleCount: number({
      label: "Access Field-Permission Rule Count",
    }),
    accessQueryConstraintRuleCount: number({
      label: "Access Query-Constraint Rule Count",
    }),
    accessCallbackRuleCount: number({
      label: "Access Callback Rule Count",
    }),
    accessCustomActionCount: number({
      label: "Access Custom Action Count",
    }),
    accessCustomResourceCount: number({
      label: "Access Custom Resource Count",
    }),
    accessOrganizations: checkbox({
      label: "Access Organizations",
    }),
    storageUsesPresignedUrl: checkbox({
      label: "Storage Uses Presigned URL",
    }),
    configTruncated: checkbox({
      label: "Config Truncated",
    }),
    latestConfig: json({
      label: "Latest Config",
    }),
  },
});
```

#### apps/www/src/vexcms/collections/telemetryDeployments.ts

```ts
import { date, defineCollection, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_DEPLOYMENTS } from "~/db/constants";

export const telemetryDeployments = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
  interfaceName: "TelemetryDeployment",
  timestamps: false,
  labels: {
    singular: "Telemetry Deployment",
    plural: "Telemetry Deployments",
  },
  admin: {
    useAsTitle: "deploymentId",
    icon: "Server",
    view: {
      sort: { field: "lastSeenAt", order: "desc" },
      columns: [
        { field: "deploymentId", pinned: "left", width: 220 },
        { field: "projectId", width: 220 },
        { field: "firstSeenAt", width: 170 },
        { field: "lastSeenAt", width: 170 },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    deploymentId: text({
      label: "Deployment ID",
      required: true,
      index: "by_deploymentId",
    }),
    projectId: text({
      label: "Project ID",
      index: "by_projectId",
    }),
    firstSeenAt: date({
      label: "First Seen At",
      required: true,
    }),
    lastSeenAt: date({
      label: "Last Seen At",
      required: true,
      index: "by_lastSeenAt",
      admin: { enableSorting: true },
    }),
  },
});
```

#### apps/www/src/vexcms/collections/telemetryDeploymentDays.ts

```ts
import { defineCollection, json, number, select, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS } from "~/db/constants";

export const telemetryDeploymentDays = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
  interfaceName: "TelemetryDeploymentDay",
  timestamps: false,
  labels: {
    singular: "Telemetry Deployment Day",
    plural: "Telemetry Deployment Days",
  },
  admin: {
    useAsTitle: "day",
    icon: "BarChart3",
    view: {
      sort: { field: "day", order: "desc" },
      columns: [
        { field: "deploymentId", pinned: "left", width: 220 },
        { field: "day", width: 110 },
        { field: "nodeEnv", width: 110 },
        { field: "serverInitCount", width: 110 },
        { field: "adminInitCount", width: 110 },
        { field: "editorCount", width: 100 },
        { field: "hostKinds", width: 160 },
      ],
      bulkActions: { delete: false },
    },
  },
  indexes: [
    {
      name: "by_deploymentId_day_nodeEnv",
      fields: ["deploymentId", "day", "nodeEnv"],
    },
  ],
  fields: {
    deploymentId: text({
      label: "Deployment ID",
      required: true,
      index: "by_deploymentId",
    }),
    day: text({
      label: "Day",
      required: true,
    }),
    nodeEnv: text({
      label: "Node Env",
      required: true,
    }),
    serverInitCount: number({
      label: "Server Init Count",
      required: true,
    }),
    adminInitCount: number({
      label: "Admin Init Count",
      required: true,
    }),
    editorIds: json({
      label: "Editor IDs",
      required: true,
    }),
    editorCount: number({
      label: "Editor Count",
      required: true,
    }),
    hostKinds: select({
      label: "Host Kinds",
      required: true,
      hasMany: true,
      options: [
        { label: "Localhost", value: "localhost" },
        { label: "Vercel Preview", value: "vercelPreview" },
        { label: "Custom", value: "custom" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    vexVersions: json({
      label: "vex Versions",
    }),
    latestConfig: json({
      label: "Latest Config",
    }),
  },
});
```

#### apps/www/src/vexcms/collections/index.ts

1 edit — exports the four new collection modules in alphabetical order.

**1 — between the existing `./products` and `./testimonials` re-exports.**

```ts
export * from "./products"
export * from "./telemetryCliEvents"
export * from "./telemetryDeploymentDays"
export * from "./telemetryDeployments"
export * from "./telemetryProjects"
export * from "./testimonials"
```

#### apps/www/src/vex.config.ts

2 edits — import and register the four new collections.

**1 — the `~/vexcms/collections` import.**

```ts
import {
  footers,
  headers,
  images,
  leads,
  pages,
  posts,
  products,
  telemetryCliEvents,
  telemetryDeploymentDays,
  telemetryDeployments,
  telemetryProjects,
  testimonials,
  themes,
  users,
} from "~/vexcms/collections";
```

**2 — the `collections` array.**

```ts
  collections: [
    users,
    pages,
    posts,
    headers,
    footers,
    themes,
    testimonials,
    products,
    leads,
    telemetryCliEvents,
    telemetryProjects,
    telemetryDeployments,
    telemetryDeploymentDays,
  ],
```

#### apps/www/src/auth/access.ts

2 edits — register the four resources and the `admin` role's read-only override for them.

**1 — the `~/vexcms/collections` import.**

```ts
import {
  footers,
  headers,
  images,
  leads,
  pages,
  posts,
  products,
  telemetryCliEvents,
  telemetryDeploymentDays,
  telemetryDeployments,
  telemetryProjects,
  testimonials,
  themes,
  users,
} from "~/vexcms/collections";
```

**2 — the `resources` array and the `[USER_ROLES.admin]` permission map.**

```ts
  resources: [
    images,
    users,
    pages,
    posts,
    siteSettings,
    themes,
    headers,
    footers,
    testimonials,
    products,
    leads,
    telemetryCliEvents,
    telemetryProjects,
    telemetryDeployments,
    telemetryDeploymentDays,
  ],
  permissions: {
    [USER_ROLES.admin]: {
      "*": true,
      telemetryCliEvents: {
        "*": false,
        read: true,
        readViews: true,
      },
      telemetryProjects: {
        "*": false,
        read: true,
        readViews: true,
      },
      telemetryDeployments: {
        "*": false,
        read: true,
        readViews: true,
      },
      telemetryDeploymentDays: {
        "*": false,
        read: true,
        readViews: true,
      },
    },
```

`[USER_ROLES.user]` is untouched: its existing `"*": false` already denies every action on a resource it does not name, so the four new resources stay invisible to it (and to `anonRole`, which resolves to `user`) without a new entry.

#### apps/www/convex/telemetry/validators.ts

```ts
import { v } from "convex/values"
import type { PropertyValidators } from "convex/values"

import { TELEMETRY_ERROR_CODES, TELEMETRY_EVENTS, TELEMETRY_FAILURE_STAGES, TELEMETRY_RUNTIME_EVENTS, TELEMETRY_SCHEMA_VERSION } from "@vexcms/telemetry"

const TELEMETRY_FRAMEWORKS = ["next", "tanstack", "unknown"] as const
const TELEMETRY_PACKAGE_MANAGERS = ["pnpm", "npm", "yarn", "bun", "unknown"] as const
const TELEMETRY_CREATE_TEMPLATES = ["base", "marketing"] as const
const TELEMETRY_HOST_KINDS = ["localhost", "vercelPreview", "custom", "unknown"] as const

export const outcomeValidator = v.union(
  v.object({ status: v.literal("ok") }),
  v.object({
    status: v.literal("failed"),
    stage: v.union(...TELEMETRY_FAILURE_STAGES.map((stage) => v.literal(stage))),
    errorCode: v.union(...TELEMETRY_ERROR_CODES.map((code) => v.literal(code))),
  }),
)

export const environmentValidator = v.object({
  vexVersions: v.record(v.string(), v.string()),
  nodeVersion: v.string(),
  os: v.string(),
  arch: v.string(),
  packageManager: v.union(...TELEMETRY_PACKAGE_MANAGERS.map((packageManager) => v.literal(packageManager))),
  framework: v.union(...TELEMETRY_FRAMEWORKS.map((framework) => v.literal(framework))),
})

export const createValidator = v.object({
  framework: v.string(),
  template: v.union(...TELEMETRY_CREATE_TEMPLATES.map((template) => v.literal(template))),
  bare: v.boolean(),
  auth: v.object({
    emailPassword: v.boolean(),
    oauthProviderCount: v.number(),
    orgs: v.boolean(),
  }),
  monorepo: v.boolean(),
  initGit: v.boolean(),
  installDependencies: v.boolean(),
})

export const timingsValidator = v.object({
  configLoadMs: v.number(),
  schemaGenMs: v.number(),
  schemaChanged: v.boolean(),
})

export const hostKindValidator = v.union(...TELEMETRY_HOST_KINDS.map((kind) => v.literal(kind)))

/**
 * `ingestCliEvent`'s Convex args — every `CliTelemetryEvent` field.
 * `config`/`timings` stay deliberately unstructured (`v.optional(v.any())`):
 * they are the stable contract across `schemaVersion`s, so an old or skewed
 * CLI build's `config` shape is never pinned down at this layer. Every OTHER
 * key is strict — Convex's object validator rejects a body carrying a key
 * this shape does not name.
 */
export const cliEventArgs: PropertyValidators = {
  schemaVersion: v.literal(TELEMETRY_SCHEMA_VERSION),
  event: v.union(...TELEMETRY_EVENTS.map((name) => v.literal(name))),
  machineId: v.string(),
  projectId: v.optional(v.string()),
  deploymentId: v.optional(v.string()),
  isCi: v.boolean(),
  sentAt: v.string(),
  environment: environmentValidator,
  outcome: outcomeValidator,
  config: v.optional(v.any()),
  timings: v.optional(timingsValidator),
  create: v.optional(createValidator),
}

/**
 * `ingestRuntimeEvent`'s Convex args — every `RuntimeTelemetryEvent` field.
 * `config` stays `v.optional(v.any())` for the same reason as
 * {@link cliEventArgs} — a runtime snapshot is positional-only (no project
 * secret at runtime to hash slugs with), so its shape is validated by
 * `anonymizeConfig`'s own caller, not re-validated here.
 */
export const runtimeEventArgs: PropertyValidators = {
  schemaVersion: v.literal(TELEMETRY_SCHEMA_VERSION),
  event: v.union(...TELEMETRY_RUNTIME_EVENTS.map((name) => v.literal(name))),
  deploymentId: v.string(),
  sentAt: v.string(),
  nodeEnv: v.string(),
  nodeVersion: v.string(),
  framework: v.literal("next"),
  vexVersions: v.record(v.string(), v.string()),
  hostKind: hostKindValidator,
  editorId: v.optional(v.string()),
  config: v.optional(v.any()),
}
```

#### apps/www/convex/telemetry/deriveTelemetryProject.ts

Ported from `apps/test/convex/telemetry/deriveTelemetryProject.ts` (build-time-telemetry spec). The column logic is unchanged — the only structural difference is `CliTelemetryEvent["projectId"]` being optional in v2: `deriveTelemetryProject` takes the caller's already-narrowed `projectId` as a separate param instead of reading `event.projectId` directly.

```ts
import { STORAGE_ADAPTER_PROTOCOLS, type AdminFieldType } from "@vexcms/core"
import type {
  AnonymizedConfig,
  CliTelemetryEvent,
  TelemetryCreateOptions,
  TelemetryEnvironment,
  TelemetryErrorCode,
  TelemetryEventName,
  TelemetryFailureStage,
  TelemetryOutcome,
} from "@vexcms/telemetry"

import type { Doc } from "../_generated/dataModel"

interface ScaffoldColumns {
  scaffoldTemplate?: TelemetryCreateOptions["template"][]
  scaffoldBare?: boolean
  scaffoldMonorepo?: boolean
  scaffoldEmailPassword?: boolean
  scaffoldOauthProviderCount?: number
  scaffoldOrgs?: boolean
}

interface ConfigColumns {
  collectionCount?: number
  globalCount?: number
  mediaCollectionCount?: number
  blockCount?: number
  fieldCount?: number
  fieldTypes?: AdminFieldType[]
  featureDrafts?: boolean
  featureLivePreview?: boolean
  featureConditions?: boolean
  featureSlots?: boolean
  featureInputMasks?: boolean
  featureAuth?: boolean
  authAdapter?: AnonymizedConfig["features"]["authAdapter"][]
  hookCount?: number
  accessEnabled?: boolean
  accessRoleCount?: number
  accessRuleCount?: number
  accessFieldPermissionRuleCount?: number
  accessQueryConstraintRuleCount?: number
  accessCallbackRuleCount?: number
  accessCustomActionCount?: number
  accessCustomResourceCount?: number
  accessOrganizations?: boolean
  storageUsesPresignedUrl?: boolean
  configTruncated?: boolean
  latestConfig?: AnonymizedConfig
}

export interface TelemetryProjectPatch extends ConfigColumns, ScaffoldColumns {
  projectId: string
  firstSeenAt: number
  lastSeenAt: number
  devEventCount: number
  deployEventCount: number
  createEventCount: number
  failedEventCount: number
  lastEvent: TelemetryEventName[]
  lastOutcomeStatus: TelemetryOutcome["status"][]
  lastFailureStage?: TelemetryFailureStage[]
  lastErrorCode?: TelemetryErrorCode[]
  framework: TelemetryEnvironment["framework"][]
  packageManager: TelemetryEnvironment["packageManager"][]
  os: string
  nodeMajor: number
  vexCoreVersion?: string
}

function parseNodeMajor(nodeVersion: string): number {
  const match = /^v?(\d+)\./.exec(nodeVersion)
  return match?.[1] === undefined ? 0 : Number(match[1])
}

function deriveConfigColumns(config: AnonymizedConfig, existing: Doc<"telemetryProjects"> | null): ConfigColumns {
  return {
    collectionCount: config.collectionCount,
    globalCount: config.globalCount,
    mediaCollectionCount: config.mediaCollectionCount,
    blockCount: config.blockCount,
    fieldCount: config.fieldCount,
    fieldTypes: config.truncated
      ? existing?.fieldTypes
      : [...new Set(config.fields.map((field) => field.type))].sort(),
    featureDrafts: config.features.drafts,
    featureLivePreview: config.features.livePreview,
    featureConditions: config.features.conditions,
    featureSlots: config.features.slots,
    featureInputMasks: config.features.inputMasks,
    featureAuth: config.features.auth,
    authAdapter: [config.features.authAdapter],
    hookCount: config.features.hookCount,
    accessEnabled: config.features.access.enabled,
    accessRoleCount: config.features.access.roleCount,
    accessRuleCount: config.features.access.ruleCount,
    accessFieldPermissionRuleCount: config.features.access.fieldPermissionRuleCount,
    accessQueryConstraintRuleCount: config.features.access.queryConstraintRuleCount,
    accessCallbackRuleCount: config.features.access.callbackRuleCount,
    accessCustomActionCount: config.features.access.customActionCount,
    accessCustomResourceCount: config.features.access.customResourceCount,
    accessOrganizations: config.features.access.organizations,
    storageUsesPresignedUrl: config.storageAdapterKinds.includes(STORAGE_ADAPTER_PROTOCOLS.presignedUrl),
    configTruncated: config.truncated,
    latestConfig: config,
  }
}

function previousConfigColumns(existing: Doc<"telemetryProjects"> | null): ConfigColumns {
  return {
    collectionCount: existing?.collectionCount,
    globalCount: existing?.globalCount,
    mediaCollectionCount: existing?.mediaCollectionCount,
    blockCount: existing?.blockCount,
    fieldCount: existing?.fieldCount,
    fieldTypes: existing?.fieldTypes,
    featureDrafts: existing?.featureDrafts,
    featureLivePreview: existing?.featureLivePreview,
    featureConditions: existing?.featureConditions,
    featureSlots: existing?.featureSlots,
    featureInputMasks: existing?.featureInputMasks,
    featureAuth: existing?.featureAuth,
    authAdapter: existing?.authAdapter,
    hookCount: existing?.hookCount,
    accessEnabled: existing?.accessEnabled,
    accessRoleCount: existing?.accessRoleCount,
    accessRuleCount: existing?.accessRuleCount,
    accessFieldPermissionRuleCount: existing?.accessFieldPermissionRuleCount,
    accessQueryConstraintRuleCount: existing?.accessQueryConstraintRuleCount,
    accessCallbackRuleCount: existing?.accessCallbackRuleCount,
    accessCustomActionCount: existing?.accessCustomActionCount,
    accessCustomResourceCount: existing?.accessCustomResourceCount,
    accessOrganizations: existing?.accessOrganizations,
    storageUsesPresignedUrl: existing?.storageUsesPresignedUrl,
    configTruncated: existing?.configTruncated,
    latestConfig: existing?.latestConfig as AnonymizedConfig | undefined,
  }
}

function deriveScaffoldColumns(
  create: TelemetryCreateOptions | undefined,
  existing: Doc<"telemetryProjects"> | null,
): ScaffoldColumns {
  if (!create) {
    return {
      scaffoldTemplate: existing?.scaffoldTemplate,
      scaffoldBare: existing?.scaffoldBare,
      scaffoldMonorepo: existing?.scaffoldMonorepo,
      scaffoldEmailPassword: existing?.scaffoldEmailPassword,
      scaffoldOauthProviderCount: existing?.scaffoldOauthProviderCount,
      scaffoldOrgs: existing?.scaffoldOrgs,
    }
  }
  return {
    scaffoldTemplate: [create.template],
    scaffoldBare: create.bare,
    scaffoldMonorepo: create.monorepo,
    scaffoldEmailPassword: create.auth.emailPassword,
    scaffoldOauthProviderCount: create.auth.oauthProviderCount,
    scaffoldOrgs: create.auth.orgs,
  }
}

/**
 * Derives the full `telemetryProjects` column patch for one ingested v2 CLI
 * event. Always returns every column — an event carrying no `config` (a
 * failed load, or a `dev`/`deploy` event whose load never reached config
 * resolution) reuses `existing`'s config-derived columns unchanged; an event
 * carrying no `create` reuses `existing`'s scaffold columns unchanged.
 *
 * @param props.event - The ingested, already-validated telemetry event.
 * @param props.projectId - `event.projectId`, narrowed to defined by the
 *   caller — `CliTelemetryEvent.projectId` is optional in v2, and
 *   `ingestCliEvent` only calls this once it has confirmed the event
 *   carries one.
 * @param props.existing - The project's current row, or `null` for a
 *   project's first-ever event.
 * @returns The complete column set for `ctx.db.insert`/`ctx.db.patch`.
 */
export function deriveTelemetryProject(props: {
  event: CliTelemetryEvent
  projectId: string
  existing: Doc<"telemetryProjects"> | null
}): TelemetryProjectPatch {
  const { event, projectId, existing } = props
  const { outcome } = event
  const now = Date.now()

  return {
    projectId,
    firstSeenAt: existing?.firstSeenAt ?? now,
    lastSeenAt: now,
    devEventCount: (existing?.devEventCount ?? 0) + (event.event === "dev" ? 1 : 0),
    deployEventCount: (existing?.deployEventCount ?? 0) + (event.event === "deploy" ? 1 : 0),
    createEventCount: (existing?.createEventCount ?? 0) + (event.event === "create" ? 1 : 0),
    failedEventCount: (existing?.failedEventCount ?? 0) + (outcome.status === "failed" ? 1 : 0),
    lastEvent: [event.event],
    lastOutcomeStatus: [outcome.status],
    lastFailureStage: outcome.status === "failed" ? [outcome.stage] : existing?.lastFailureStage,
    lastErrorCode: outcome.status === "failed" ? [outcome.errorCode] : existing?.lastErrorCode,
    framework: [event.environment.framework],
    packageManager: [event.environment.packageManager],
    os: event.environment.os,
    nodeMajor: parseNodeMajor(event.environment.nodeVersion),
    vexCoreVersion: event.environment.vexVersions["@vexcms/core"] ?? existing?.vexCoreVersion,
    ...deriveScaffoldColumns(event.create, existing),
    ...(event.config ? deriveConfigColumns(event.config, existing) : previousConfigColumns(existing)),
  }
}

/**
 * Guards {@link deriveTelemetryProject} against a malformed `config` (an old
 * or skewed CLI build, since `config`/`timings` are `v.optional(v.any())` in
 * `validators.ts`'s `cliEventArgs` and so reach here with no structural
 * check at all). Returns `undefined` instead of throwing — `ingest.ts` calls
 * this instead of `deriveTelemetryProject` directly so a bad `config` can't
 * roll back the raw `telemetryCliEvents` insert that already landed earlier
 * in the same (atomic) mutation; it skips the project upsert for this event
 * entirely rather than attempt a partial, config-independent patch.
 */
export function safeDeriveTelemetryProject(props: {
  event: CliTelemetryEvent
  projectId: string
  existing: Doc<"telemetryProjects"> | null
}): TelemetryProjectPatch | undefined {
  try {
    return deriveTelemetryProject(props)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return undefined
  }
}
```

#### apps/www/convex/telemetry/deriveTelemetryProject.test.ts

```ts
import { describe, expect, it, vi } from "vitest"
import type { CliTelemetryEvent } from "@vexcms/telemetry"

import type { Doc, Id } from "../_generated/dataModel"
import { deriveTelemetryProject, safeDeriveTelemetryProject, type TelemetryProjectPatch } from "./deriveTelemetryProject"

function asExistingRow(patch: TelemetryProjectPatch): Doc<"telemetryProjects"> {
  const existingId = "scratch-project" as Id<"telemetryProjects">
  return { _id: existingId, _creationTime: 0, ...patch }
}

const baseEnvironment = {
  vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
  nodeVersion: "v20.11.0",
  os: "darwin",
  arch: "arm64",
  packageManager: "pnpm",
  framework: "next",
} satisfies CliTelemetryEvent["environment"]

const sampleConfig = {
  collectionCount: 1,
  globalCount: 0,
  mediaCollectionCount: 0,
  blockCount: 0,
  fieldCount: 2,
  idKind: "hashed",
  resources: [
    {
      path: "c_ab12cd34ef56ab12",
      kind: "collection",
      drafts: false,
      livePreview: false,
      timestamps: true,
      indexCount: 0,
      hookCounts: { beforeChange: 0, beforeDelete: 0, afterChange: 1, afterDelete: 0 },
      savedViewCount: 1,
      defaultSortIsCustom: true,
      bulkDelete: true,
    },
  ],
  blocks: [],
  fields: [
    { path: "c_ab12cd34ef56ab12.f1", type: "text", required: true },
    { path: "c_ab12cd34ef56ab12.f2", type: "select", hasMany: false, optionCount: 2 },
  ],
  features: {
    drafts: false,
    livePreview: false,
    conditions: false,
    slots: false,
    inputMasks: false,
    localization: false,
    auth: true,
    authAdapter: "betterAuth",
    access: {
      enabled: true,
      roleCount: 2,
      ruleCount: 3,
      fieldPermissionRuleCount: 1,
      queryConstraintRuleCount: 1,
      callbackRuleCount: 1,
      customActionCount: 0,
      customResourceCount: 0,
      organizations: false,
    },
    hookCount: 1,
  },
  storageAdapterKinds: ["presigned-url"],
} satisfies NonNullable<CliTelemetryEvent["config"]>

describe("deriveTelemetryProject", () => {
  it("produces a complete patch for a project's first (config-bearing) event", () => {
    const event: CliTelemetryEvent = {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
      config: sampleConfig,
    }

    const patch = deriveTelemetryProject({ event, projectId: "project-1", existing: null })

    expect(patch).toMatchObject({
      projectId: "project-1",
      devEventCount: 1,
      deployEventCount: 0,
      createEventCount: 0,
      failedEventCount: 0,
      lastEvent: ["dev"],
      lastOutcomeStatus: ["ok"],
      lastFailureStage: undefined,
      lastErrorCode: undefined,
      framework: ["next"],
      packageManager: ["pnpm"],
      os: "darwin",
      nodeMajor: 20,
      vexCoreVersion: "0.1.0-alpha.41",
      collectionCount: 1,
      fieldCount: 2,
      fieldTypes: ["select", "text"],
      hookCount: 1,
      accessEnabled: true,
      accessRuleCount: 3,
      storageUsesPresignedUrl: true,
      configTruncated: undefined,
    })
    expect(patch.latestConfig).toEqual(sampleConfig)
  })

  it("carries forward config-derived and scaffold columns when a later event has no config (a failed load)", () => {
    const createEvent: CliTelemetryEvent = {
      schemaVersion: 2,
      event: "create",
      machineId: "machine-1",
      projectId: "project-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
      config: sampleConfig,
      create: {
        framework: "nextjs",
        template: "base",
        bare: true,
        auth: { emailPassword: true, oauthProviderCount: 1, orgs: false },
        monorepo: false,
        initGit: true,
        installDependencies: false,
      },
    }
    const existing = asExistingRow(
      deriveTelemetryProject({ event: createEvent, projectId: "project-1", existing: null }),
    )

    const failedEvent: CliTelemetryEvent = {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      isCi: true,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "failed", stage: "loadConfig", errorCode: "configError" },
    }

    const patch = deriveTelemetryProject({ event: failedEvent, projectId: "project-1", existing })

    expect(patch).toMatchObject({
      failedEventCount: 1,
      devEventCount: 1,
      createEventCount: 1,
      lastOutcomeStatus: ["failed"],
      lastFailureStage: ["loadConfig"],
      lastErrorCode: ["configError"],
      collectionCount: 1,
      fieldCount: 2,
      fieldTypes: ["select", "text"],
      scaffoldTemplate: ["base"],
      scaffoldBare: true,
    })
    expect(patch.latestConfig).toEqual(sampleConfig)
    expect(patch.firstSeenAt).toBe(existing.firstSeenAt)
  })

  it("throws for a config missing features/fields", () => {
    const malformedConfig = { collectionCount: 1 } as unknown as NonNullable<CliTelemetryEvent["config"]>
    const event: CliTelemetryEvent = {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
      config: malformedConfig,
    }

    expect(() => deriveTelemetryProject({ event, projectId: "project-1", existing: null })).toThrow()
  })

  it("safeDeriveTelemetryProject does not throw for the same malformed config, logging instead and returning undefined", () => {
    const malformedConfig = { collectionCount: 1 } as unknown as NonNullable<CliTelemetryEvent["config"]>
    const event: CliTelemetryEvent = {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
      config: malformedConfig,
    }
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined)

    const patch = safeDeriveTelemetryProject({ event, projectId: "project-1", existing: null })

    expect(patch).toBeUndefined()
    expect(errorSpy).toHaveBeenCalledTimes(1)
    errorSpy.mockRestore()
  })
})
```

#### apps/www/convex/telemetry/ingest.ts

```ts
import type { CliTelemetryEvent, RuntimeTelemetryEvent } from "@vexcms/telemetry"

import { TELEMETRY_DAY_EDITOR_CAP } from "~/db/constants"

import type { MutationCtx } from "../_generated/server"

import { internalMutation } from "../_generated/server"
import { safeDeriveTelemetryProject } from "./deriveTelemetryProject"
import { cliEventArgs, runtimeEventArgs } from "./validators"

/** Derives the UTC calendar day (`YYYY-MM-DD`) an event's `sentAt` falls on — the day half of `telemetryDeploymentDays`' natural key. */
function deriveTelemetryDay(props: { sentAt: string }): string {
  return new Date(props.sentAt).toISOString().slice(0, 10)
}

/** Upserts `telemetryDeployments`' first/last-seen row for one `deploymentId`, linking `projectId` when the caller has one. */
async function upsertTelemetryDeployment(props: {
  ctx: MutationCtx
  deploymentId: string
  projectId: string | undefined
  seenAt: number
}): Promise<void> {
  const existing = await props.ctx.db
    .query("telemetryDeployments")
    .withIndex("by_deploymentId", (q) => q.eq("deploymentId", props.deploymentId))
    .unique()

  if (existing) {
    await props.ctx.db.patch(existing._id, {
      lastSeenAt: props.seenAt,
      projectId: props.projectId ?? existing.projectId,
    })
    return
  }

  await props.ctx.db.insert("telemetryDeployments", {
    deploymentId: props.deploymentId,
    firstSeenAt: props.seenAt,
    lastSeenAt: props.seenAt,
    projectId: props.projectId,
  })
}

/**
 * Ingests one v2 CLI telemetry event: inserts the raw row into
 * `telemetryCliEvents` unconditionally, derives/upserts the `telemetryProjects`
 * row when `event.projectId` is present, and upserts the `telemetryDeployments`
 * link when `event.deploymentId` is present. Ported from apps/test's `ingest` —
 * `safeDeriveTelemetryProject` (never throws) keeps a malformed `config` from
 * rolling back the raw insert that already landed earlier in this same
 * (atomic) mutation.
 */
export const ingestCliEvent = internalMutation({
  args: cliEventArgs,
  handler: async (ctx, args) => {
    const event = args as CliTelemetryEvent
    const { outcome } = event
    const now = Date.now()

    await ctx.db.insert("telemetryCliEvents", {
      event: [event.event],
      schemaVersion: event.schemaVersion,
      machineId: event.machineId,
      projectId: event.projectId,
      deploymentId: event.deploymentId,
      isCi: event.isCi,
      outcomeStatus: [outcome.status],
      failureStage: outcome.status === "failed" ? [outcome.stage] : undefined,
      errorCode: outcome.status === "failed" ? [outcome.errorCode] : undefined,
      framework: [event.environment.framework],
      vexCoreVersion: event.environment.vexVersions["@vexcms/core"],
      payload: event,
    })

    if (event.deploymentId !== undefined) {
      await upsertTelemetryDeployment({
        ctx,
        deploymentId: event.deploymentId,
        projectId: event.projectId,
        seenAt: now,
      })
    }

    if (event.projectId === undefined) return
    const projectId = event.projectId

    const existing = await ctx.db
      .query("telemetryProjects")
      .withIndex("by_projectId", (q) => q.eq("projectId", projectId))
      .unique()

    const patch = safeDeriveTelemetryProject({ event, projectId, existing })
    if (!patch) return

    if (existing) {
      await ctx.db.patch(existing._id, patch)
    } else {
      await ctx.db.insert("telemetryProjects", patch)
    }
  },
})

/**
 * Ingests one v2 runtime telemetry event: upserts `telemetryDeployments`'
 * first/last-seen row for `event.deploymentId`, then upserts the
 * `telemetryDeploymentDays` row for (`deploymentId`, UTC day, `nodeEnv`) —
 * incrementing the matching counter, recording `hostKind`, and (for
 * `admin-init`) adding `event.editorId` to the capped, deduped `editorIds`
 * set. `server-init` additionally refreshes `vexVersions` and `latestConfig`.
 */
export const ingestRuntimeEvent = internalMutation({
  args: runtimeEventArgs,
  handler: async (ctx, args) => {
    const event = args as RuntimeTelemetryEvent
    const now = Date.now()

    await upsertTelemetryDeployment({
      ctx,
      deploymentId: event.deploymentId,
      projectId: undefined,
      seenAt: now,
    })

    const day = deriveTelemetryDay({ sentAt: event.sentAt })

    const existing = await ctx.db
      .query("telemetryDeploymentDays")
      .withIndex("by_deploymentId_day_nodeEnv", (q) =>
        q.eq("deploymentId", event.deploymentId).eq("day", day).eq("nodeEnv", event.nodeEnv),
      )
      .unique()

    const existingHostKinds = existing?.hostKinds ?? []
    const hostKinds = existingHostKinds.includes(event.hostKind) ? existingHostKinds : [...existingHostKinds, event.hostKind]

    const existingEditorIds = (existing?.editorIds as string[] | undefined) ?? []
    const editorIds =
      event.event === "admin-init" && event.editorId !== undefined && !existingEditorIds.includes(event.editorId)
        ? [...existingEditorIds, event.editorId].slice(0, TELEMETRY_DAY_EDITOR_CAP)
        : existingEditorIds

    const patch = {
      deploymentId: event.deploymentId,
      day,
      nodeEnv: event.nodeEnv,
      serverInitCount: (existing?.serverInitCount ?? 0) + (event.event === "server-init" ? 1 : 0),
      adminInitCount: (existing?.adminInitCount ?? 0) + (event.event === "admin-init" ? 1 : 0),
      editorIds,
      editorCount: editorIds.length,
      hostKinds,
      vexVersions: event.event === "server-init" ? event.vexVersions : (existing?.vexVersions as Record<string, string> | undefined),
      latestConfig: event.event === "server-init" ? event.config : existing?.latestConfig,
    }

    if (existing) {
      await ctx.db.patch(existing._id, patch)
    } else {
      await ctx.db.insert("telemetryDeploymentDays", patch)
    }
  },
})
```

#### apps/www/convex/telemetry/ingest.test.ts

```ts
// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { internal } from "../_generated/api"

import { TELEMETRY_DAY_EDITOR_CAP } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"

const baseEnvironment = {
  vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
  nodeVersion: "v20.11.0",
  os: "darwin",
  arch: "arm64",
  packageManager: "pnpm",
  framework: "next",
} as const

describe("ingestCliEvent", () => {
  it("creates a telemetryProjects row and a telemetryDeployments link for a v2 event carrying both ids", async () => {
    const t = createConvexTest()

    await t.mutation(internal.telemetry.ingest.ingestCliEvent, {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      projectId: "project-1",
      deploymentId: "deployment-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
    })

    const project = await t.run((ctx) =>
      ctx.db.query("telemetryProjects").withIndex("by_projectId", (q) => q.eq("projectId", "project-1")).unique(),
    )
    const deployment = await t.run((ctx) =>
      ctx.db
        .query("telemetryDeployments")
        .withIndex("by_deploymentId", (q) => q.eq("deploymentId", "deployment-1"))
        .unique(),
    )

    expect(project?.devEventCount).toBe(1)
    expect(deployment?.projectId).toBe("project-1")
  })

  it("inserts the raw row but skips the project upsert when projectId is absent", async () => {
    const t = createConvexTest()

    await t.mutation(internal.telemetry.ingest.ingestCliEvent, {
      schemaVersion: 2,
      event: "dev",
      machineId: "machine-1",
      isCi: false,
      sentAt: new Date().toISOString(),
      environment: baseEnvironment,
      outcome: { status: "ok" },
    })

    const events = await t.run((ctx) => ctx.db.query("telemetryCliEvents").collect())
    const projects = await t.run((ctx) => ctx.db.query("telemetryProjects").collect())

    expect(events).toHaveLength(1)
    expect(projects).toHaveLength(0)
  })
})

describe("ingestRuntimeEvent", () => {
  it("increments one telemetryDeploymentDays row across a server-init and two admin-inits", async () => {
    const t = createConvexTest()
    const sentAt = "2026-11-28T12:00:00.000Z"

    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "server-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: { "@vexcms/next": "0.1.0-alpha.41" },
      hostKind: "custom",
    })
    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "admin-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: {},
      hostKind: "custom",
      editorId: "editor-1",
    })
    await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
      schemaVersion: 2,
      event: "admin-init",
      deploymentId: "deployment-1",
      sentAt,
      nodeEnv: "production",
      nodeVersion: "v20.11.0",
      framework: "next",
      vexVersions: {},
      hostKind: "custom",
      editorId: "editor-2",
    })

    const days = await t.run((ctx) => ctx.db.query("telemetryDeploymentDays").collect())

    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({
      day: "2026-11-28",
      nodeEnv: "production",
      serverInitCount: 1,
      adminInitCount: 2,
      editorCount: 2,
    })
  })

  it("caps editorIds at TELEMETRY_DAY_EDITOR_CAP distinct editors", async () => {
    const t = createConvexTest()
    const sentAt = "2026-11-28T12:00:00.000Z"

    for (let i = 0; i < TELEMETRY_DAY_EDITOR_CAP + 1; i++) {
      await t.mutation(internal.telemetry.ingest.ingestRuntimeEvent, {
        schemaVersion: 2,
        event: "admin-init",
        deploymentId: "deployment-1",
        sentAt,
        nodeEnv: "production",
        nodeVersion: "v20.11.0",
        framework: "next",
        vexVersions: {},
        hostKind: "custom",
        editorId: `editor-${i}`,
      })
    }

    const days = await t.run((ctx) => ctx.db.query("telemetryDeploymentDays").collect())

    expect(days).toHaveLength(1)
    expect(days[0]?.editorCount).toBe(TELEMETRY_DAY_EDITOR_CAP)
    expect(days[0]?.adminInitCount).toBe(TELEMETRY_DAY_EDITOR_CAP + 1)
  })
})
```

#### apps/www/convex/telemetry/rateLimits.ts

Mirrors `apps/www/convex/auth/rateLimits.ts`: a dedicated `RateLimiter` on the same `components.rateLimiter` component, attested the same way, reusing `hashClientIp`.

```ts
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter"

import { AUTH_RATE_LIMIT_HEADERS, TELEMETRY_RATE_LIMIT_NAMES } from "~/db/constants"

import type { ActionCtx, MutationCtx } from "../_generated/server"

import { components } from "../_generated/api"
import { hashClientIp } from "../auth/rateLimits"

/**
 * Rate limits for `POST /telemetry/events`, keyed per attested client IP
 * (`hashClientIp`) or per `projectId`/`deploymentId`, on top of a global
 * ceiling.
 *
 * - `perIp`: a token bucket, so a burst up to `capacity` succeeds immediately
 *   and the rest refill at `rate`/`period`.
 * - `unattested`: one fixed-window bucket shared by every request
 *   `limitTelemetryRequest` cannot verify came through the Next proxy.
 * - `perResource`: a token bucket keyed by `projectId` (falling back to
 *   `deploymentId`), so one noisy project cannot starve the rest.
 * - `global`: one fixed-window bucket shared by all attested and unattested
 *   traffic together.
 */
export const telemetryRateLimiter = new RateLimiter(components.rateLimiter, {
  [TELEMETRY_RATE_LIMIT_NAMES.perIp]: { capacity: 20, kind: "token bucket", period: HOUR, rate: 60 },
  [TELEMETRY_RATE_LIMIT_NAMES.unattested]: { kind: "fixed window", period: HOUR, rate: 60 },
  [TELEMETRY_RATE_LIMIT_NAMES.perResource]: { capacity: 30, kind: "token bucket", period: HOUR, rate: 120 },
  [TELEMETRY_RATE_LIMIT_NAMES.global]: { kind: "fixed window", period: HOUR, rate: 500 },
})

/**
 * Enforces `telemetryRateLimiter` on a `POST /telemetry/events` request —
 * called from `convex/http.ts` before the body is handed to `ingestCliEvent`/
 * `ingestRuntimeEvent`.
 *
 * A request is attested only when `AUTH_RATE_LIMIT_HEADERS.proxySecret`
 * matches `AUTH_PROXY_SECRET` — anything else, including a forged
 * `AUTH_RATE_LIMIT_HEADERS.clientIp` on a direct `.convex.site` call, draws
 * from the shared `unattested` bucket instead of a per-IP one. No IP is ever
 * stored — only `hashClientIp`'s digest is used as a limiter key.
 *
 * @param props.ctx the `httpAction` ctx in production; a mutation ctx in tests.
 * @param props.request the incoming `Request`.
 * @param props.resourceId the event's `projectId` or `deploymentId`, when
 *   the caller has parsed one out of the body; `undefined` skips the
 *   `perResource` check.
 * @returns `null` when every applicable limit passes; a `429 Response` with
 *   a `Retry-After` header (seconds, rounded up) otherwise.
 * @throws never — rate-limit failures are returned as a `Response`, not thrown.
 */
export async function limitTelemetryRequest(props: {
  ctx: ActionCtx | MutationCtx
  request: Request
  resourceId: string | undefined
}): Promise<null | Response> {
  const secret = process.env.AUTH_PROXY_SECRET
  const attested = secret !== undefined && props.request.headers.get(AUTH_RATE_LIMIT_HEADERS.proxySecret) === secret

  const ipResult = attested
    ? await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.perIp, {
        key: await hashClientIp({ ip: props.request.headers.get(AUTH_RATE_LIMIT_HEADERS.clientIp) ?? "", secret }),
      })
    : await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.unattested, {})

  if (!ipResult.ok) {
    return new Response(null, { headers: { "Retry-After": String(Math.ceil(ipResult.retryAfter / 1000)) }, status: 429 })
  }

  if (props.resourceId !== undefined) {
    const resourceResult = await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.perResource, {
      key: props.resourceId,
    })
    if (!resourceResult.ok) {
      return new Response(null, {
        headers: { "Retry-After": String(Math.ceil(resourceResult.retryAfter / 1000)) },
        status: 429,
      })
    }
  }

  const globalResult = await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.global, {})
  if (!globalResult.ok) {
    return new Response(null, {
      headers: { "Retry-After": String(Math.ceil(globalResult.retryAfter / 1000)) },
      status: 429,
    })
  }

  return null
}
```

#### apps/www/convex/telemetry/rateLimits.test.ts

```ts
// @vitest-environment edge-runtime
import type schema from "@convex/schema"
import type { TestConvex } from "convex-test"

import { afterEach, describe, expect, it, vi } from "vitest"

import { AUTH_RATE_LIMIT_HEADERS, TELEMETRY_RATE_LIMIT_NAMES } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"

import { hashClientIp } from "../auth/rateLimits"
import { limitTelemetryRequest, telemetryRateLimiter } from "./rateLimits"

const SECRET = "test-proxy-secret"

function attestedRequest(props: { ip: string }) {
  return new Request("https://example.convex.site/telemetry/events", {
    headers: {
      [AUTH_RATE_LIMIT_HEADERS.clientIp]: props.ip,
      [AUTH_RATE_LIMIT_HEADERS.proxySecret]: SECRET,
    },
    method: "POST",
  })
}

function forgedRequest(props: { ip: string }) {
  return new Request("https://example.convex.site/telemetry/events", {
    headers: {
      [AUTH_RATE_LIMIT_HEADERS.clientIp]: props.ip,
      [AUTH_RATE_LIMIT_HEADERS.proxySecret]: "wrong-secret",
    },
    method: "POST",
  })
}

/**
 * Runs `limitTelemetryRequest` inside `t.run` and reduces its
 * `Response | null` result to a plain, Convex-serializable shape — `t.run`'s
 * callback round-trips its return value through `convexToJson`, which throws
 * on a real Fetch API `Response` (mirrors `auth/rateLimits.test.ts`'s
 * `runLimitAuthRequest`).
 */
async function runLimitTelemetryRequest(
  t: TestConvex<typeof schema>,
  request: Request,
  resourceId: string | undefined,
): Promise<null | { retryAfter: null | string; status: number }> {
  return t.run(async (ctx) => {
    const response = await limitTelemetryRequest({ ctx, request, resourceId })
    return response === null ? null : { retryAfter: response.headers.get("Retry-After"), status: response.status }
  })
}

describe("limitTelemetryRequest", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("allows 20 attested requests from one IP, then 429s the 21st with a positive Retry-After", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    for (let i = 0; i < 20; i++) {
      const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.7" }), undefined)
      expect(result).toBeNull()
    }

    const twentyFirst = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.7" }), undefined)

    expect(twentyFirst).not.toBeNull()
    expect(twentyFirst?.status).toBe(429)
    expect(Number(twentyFirst?.retryAfter)).toBeGreaterThan(0)
  })

  it("draws a forged client-IP header with the wrong secret from the shared unattested bucket, regardless of the claimed IP", async () => {
    const t = createConvexTest()

    for (let i = 0; i < 60; i++) {
      const result = await runLimitTelemetryRequest(t, forgedRequest({ ip: `203.0.113.${i}` }), undefined)
      expect(result).toBeNull()
    }

    const sixtyFirst = await runLimitTelemetryRequest(t, forgedRequest({ ip: "203.0.113.99" }), undefined)

    expect(sixtyFirst?.status).toBe(429)
  })

  it("allows 30 attested requests for one resourceId, then 429s the 31st even from a fresh IP", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    for (let i = 0; i < 30; i++) {
      const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: `203.0.113.${i}` }), "project-shared")
      expect(result).toBeNull()
    }

    const thirtyFirst = await runLimitTelemetryRequest(t, attestedRequest({ ip: "198.51.100.1" }), "project-shared")

    expect(thirtyFirst?.status).toBe(429)
  })

  it("429s on the global ceiling once exhausted, even for fresh per-IP and per-resource buckets", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    await t.run(async (ctx) => {
      for (let i = 0; i < 500; i++) {
        const result = await telemetryRateLimiter.limit(ctx, TELEMETRY_RATE_LIMIT_NAMES.global, {})
        expect(result.ok).toBe(true)
      }
    })

    const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.200" }), "project-fresh")

    expect(result).not.toBeNull()
    expect(result?.status).toBe(429)
  })
})

describe("limitTelemetryRequest IP handling", () => {
  it("never stores the raw client IP: the per-IP bucket key is a hash", async () => {
    const key = await hashClientIp({ ip: "203.0.113.7", secret: SECRET })

    expect(key).not.toContain("203.0.113.7")
  })
})
```

#### apps/www/convex/telemetry/deleteTelemetryProject.ts

```ts
import { v } from "convex/values"

import type { MutationCtx } from "../_generated/server"

import { internalMutation } from "../_generated/server"

async function deleteTelemetryDeploymentDays(props: { ctx: MutationCtx; deploymentId: string }): Promise<void> {
  const days = await props.ctx.db
    .query("telemetryDeploymentDays")
    .withIndex("by_deploymentId", (q) => q.eq("deploymentId", props.deploymentId))
    .collect()
  for (const day of days) {
    await props.ctx.db.delete(day._id)
  }
}

/**
 * Deletes every row this app stores for one `projectId`: its raw
 * `telemetryCliEvents` rows, its `telemetryProjects` row, every
 * `telemetryDeployments` row linked to it, and those deployments'
 * `telemetryDeploymentDays` rows. Runtime-only rows (a deployment that never
 * linked to this project) are untouched — {@link deleteTelemetryDeployment}
 * covers those.
 */
export const deleteTelemetryProject = internalMutation({
  args: { projectId: v.string() },
  handler: async (ctx, args) => {
    const events = await ctx.db
      .query("telemetryCliEvents")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .collect()
    for (const event of events) {
      await ctx.db.delete(event._id)
    }

    const project = await ctx.db
      .query("telemetryProjects")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .unique()
    if (project) {
      await ctx.db.delete(project._id)
    }

    const deployments = await ctx.db
      .query("telemetryDeployments")
      .withIndex("by_projectId", (q) => q.eq("projectId", args.projectId))
      .collect()
    for (const deployment of deployments) {
      await deleteTelemetryDeploymentDays({ ctx, deploymentId: deployment.deploymentId })
      await ctx.db.delete(deployment._id)
    }
  },
})

/**
 * Deletes a `telemetryDeployments` row and its `telemetryDeploymentDays`
 * rows for a `deploymentId` that carries no `projectId` link (e.g. a
 * deployment nobody ever ran a CLI `dev`/`deploy` event against from this
 * machine). Leaves `telemetryCliEvents`/`telemetryProjects` untouched —
 * {@link deleteTelemetryProject} covers those.
 */
export const deleteTelemetryDeployment = internalMutation({
  args: { deploymentId: v.string() },
  handler: async (ctx, args) => {
    const deployment = await ctx.db
      .query("telemetryDeployments")
      .withIndex("by_deploymentId", (q) => q.eq("deploymentId", args.deploymentId))
      .unique()
    if (!deployment) return

    await deleteTelemetryDeploymentDays({ ctx, deploymentId: args.deploymentId })
    await ctx.db.delete(deployment._id)
  },
})
```

#### apps/www/convex/telemetry/deleteTelemetryProject.test.ts

```ts
// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { internal } from "../_generated/api"

import { createConvexTest } from "~/testing/createConvexTest"

describe("deleteTelemetryProject", () => {
  it("removes every row tied to a projectId: raw events, the project row, linked deployments and their day rows", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await ctx.db.insert("telemetryCliEvents", {
        event: ["dev"],
        schemaVersion: 2,
        machineId: "machine-1",
        projectId: "project-1",
        isCi: false,
        outcomeStatus: ["ok"],
        framework: ["next"],
        payload: {},
      })
      await ctx.db.insert("telemetryProjects", {
        projectId: "project-1",
        firstSeenAt: 1,
        lastSeenAt: 1,
        devEventCount: 1,
        deployEventCount: 0,
        createEventCount: 0,
        failedEventCount: 0,
        lastEvent: ["dev"],
        lastOutcomeStatus: ["ok"],
        framework: ["next"],
        packageManager: ["pnpm"],
        os: "darwin",
        nodeMajor: 20,
      })
      await ctx.db.insert("telemetryDeployments", {
        deploymentId: "deployment-1",
        projectId: "project-1",
        firstSeenAt: 1,
        lastSeenAt: 1,
      })
      await ctx.db.insert("telemetryDeploymentDays", {
        deploymentId: "deployment-1",
        day: "2026-11-28",
        nodeEnv: "production",
        serverInitCount: 1,
        adminInitCount: 0,
        editorIds: [],
        editorCount: 0,
        hostKinds: ["custom"],
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryProject, { projectId: "project-1" })

    const [events, projects, deployments, days] = await t.run((ctx) =>
      Promise.all([
        ctx.db.query("telemetryCliEvents").collect(),
        ctx.db.query("telemetryProjects").collect(),
        ctx.db.query("telemetryDeployments").collect(),
        ctx.db.query("telemetryDeploymentDays").collect(),
      ]),
    )

    expect(events).toHaveLength(0)
    expect(projects).toHaveLength(0)
    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
  })

  it("deleteTelemetryDeployment removes a deployment and its day rows but leaves unrelated projects untouched", async () => {
    const t = createConvexTest()

    await t.run(async (ctx) => {
      await ctx.db.insert("telemetryProjects", {
        projectId: "project-2",
        firstSeenAt: 1,
        lastSeenAt: 1,
        devEventCount: 1,
        deployEventCount: 0,
        createEventCount: 0,
        failedEventCount: 0,
        lastEvent: ["dev"],
        lastOutcomeStatus: ["ok"],
        framework: ["next"],
        packageManager: ["pnpm"],
        os: "darwin",
        nodeMajor: 20,
      })
      await ctx.db.insert("telemetryDeployments", {
        deploymentId: "deployment-2",
        firstSeenAt: 1,
        lastSeenAt: 1,
      })
      await ctx.db.insert("telemetryDeploymentDays", {
        deploymentId: "deployment-2",
        day: "2026-11-28",
        nodeEnv: "development",
        serverInitCount: 1,
        adminInitCount: 0,
        editorIds: [],
        editorCount: 0,
        hostKinds: ["localhost"],
      })
    })

    await t.mutation(internal.telemetry.deleteTelemetryProject.deleteTelemetryDeployment, {
      deploymentId: "deployment-2",
    })

    const [deployments, days, projects] = await t.run((ctx) =>
      Promise.all([
        ctx.db.query("telemetryDeployments").collect(),
        ctx.db.query("telemetryDeploymentDays").collect(),
        ctx.db.query("telemetryProjects").collect(),
      ]),
    )

    expect(deployments).toHaveLength(0)
    expect(days).toHaveLength(0)
    expect(projects).toHaveLength(1)
  })
})
```

#### apps/www/convex/telemetry/access.test.ts

```ts
// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { api } from "../_generated/api"

import { USER_ROLES } from "~/db/constants"
import { createConvexTest, insertTestUser } from "~/testing/createConvexTest"

const TELEMETRY_COLLECTIONS = [
  "telemetryCliEvents",
  "telemetryProjects",
  "telemetryDeployments",
  "telemetryDeploymentDays",
] as const

async function insertTelemetryDoc(t: ReturnType<typeof createConvexTest>, collection: (typeof TELEMETRY_COLLECTIONS)[number]) {
  return t.run((ctx) => {
    switch (collection) {
      case "telemetryCliEvents":
        return ctx.db.insert("telemetryCliEvents", {
          event: ["dev"],
          schemaVersion: 2,
          machineId: "machine-1",
          isCi: false,
          outcomeStatus: ["ok"],
          framework: ["next"],
          payload: {},
        })
      case "telemetryProjects":
        return ctx.db.insert("telemetryProjects", {
          projectId: "project-1",
          firstSeenAt: 1,
          lastSeenAt: 1,
          devEventCount: 1,
          deployEventCount: 0,
          createEventCount: 0,
          failedEventCount: 0,
          lastEvent: ["dev"],
          lastOutcomeStatus: ["ok"],
          framework: ["next"],
          packageManager: ["pnpm"],
          os: "darwin",
          nodeMajor: 20,
        })
      case "telemetryDeployments":
        return ctx.db.insert("telemetryDeployments", {
          deploymentId: "deployment-1",
          firstSeenAt: 1,
          lastSeenAt: 1,
        })
      case "telemetryDeploymentDays":
        return ctx.db.insert("telemetryDeploymentDays", {
          deploymentId: "deployment-1",
          day: "2026-11-28",
          nodeEnv: "production",
          serverInitCount: 1,
          adminInitCount: 0,
          editorIds: [],
          editorCount: 0,
          hostKinds: ["custom"],
        })
    }
  })
}

describe("telemetry resources access", () => {
  it.each(TELEMETRY_COLLECTIONS)("a user-role caller reads none of %s", async (collection) => {
    const t = createConvexTest()
    await insertTelemetryDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.user], email: "user@test.local" })

    const docs = await t.withIdentity(identity).query(api.vex.find, { collection })

    expect(docs).toHaveLength(0)
  })

  it.each(TELEMETRY_COLLECTIONS)("an admin-role caller reads %s but cannot create into it", async (collection) => {
    const t = createConvexTest()
    await insertTelemetryDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.admin], email: "admin@test.local" })

    const docs = await t.withIdentity(identity).query(api.vex.find, { collection })
    expect(docs).toHaveLength(1)

    await expect(
      t.withIdentity(identity).mutation(api.vex.create, { collection, data: {} }),
    ).rejects.toThrow()
  })
})
```

#### apps/www/convex/http.ts

2 edits — attest and route `/telemetry/events` to the new ingest mutations.

**1 — imports.**

```ts
import { httpRouter, type FunctionArgs } from "convex/server"
import { TELEMETRY_RUNTIME_EVENTS, TELEMETRY_SCHEMA_VERSION } from "@vexcms/telemetry"

import { TELEMETRY_MAX_BODY_BYTES } from "~/db/constants"

import { internal } from "./_generated/api"
import { httpAction } from "./_generated/server"
import { createAuth } from "./auth"
import { limitAuthRequest } from "./auth/rateLimits"
import { limitTelemetryRequest } from "./telemetry/rateLimits"
```

**2 — the telemetry handler and route, just before `export default http`.**

```ts
const telemetryEventsHandler = httpAction(async (ctx, request) => {
  const contentLength = request.headers.get("content-length")
  if (contentLength !== null && Number(contentLength) > TELEMETRY_MAX_BODY_BYTES) {
    return new Response(null, { status: 413 })
  }

  const bodyText = await request.text()
  if (new TextEncoder().encode(bodyText).length > TELEMETRY_MAX_BODY_BYTES) {
    return new Response(null, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(bodyText)
  } catch {
    return new Response(null, { status: 400 })
  }

  if (typeof body !== "object" || body === null || !("schemaVersion" in body) || !("event" in body)) {
    return new Response(null, { status: 400 })
  }
  if (body.schemaVersion !== TELEMETRY_SCHEMA_VERSION) {
    return new Response(null, { status: 204 })
  }

  const resourceId =
    "projectId" in body && typeof body.projectId === "string"
      ? body.projectId
      : "deploymentId" in body && typeof body.deploymentId === "string"
        ? body.deploymentId
        : undefined

  const limited = await limitTelemetryRequest({ ctx, request, resourceId })
  if (limited) return limited

  const isRuntimeEvent = (TELEMETRY_RUNTIME_EVENTS as readonly string[]).includes(body.event as string)

  try {
    if (isRuntimeEvent) {
      await ctx.runMutation(
        internal.telemetry.ingest.ingestRuntimeEvent,
        body as FunctionArgs<typeof internal.telemetry.ingest.ingestRuntimeEvent>,
      )
    } else {
      await ctx.runMutation(
        internal.telemetry.ingest.ingestCliEvent,
        body as FunctionArgs<typeof internal.telemetry.ingest.ingestCliEvent>,
      )
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return new Response(null, { status: 400 })
  }

  return new Response(null, { status: 204 })
})

http.route({
  handler: telemetryEventsHandler,
  method: "POST",
  path: "/telemetry/events",
})
```

#### apps/www/convex/http.test.ts

```ts
// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "./vex"

import { TELEMETRY_SCHEMA_VERSION } from "@vexcms/telemetry"

import { createConvexTest } from "~/testing/createConvexTest"

function cliEventBody(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    event: "dev",
    machineId: "machine-1",
    projectId: "project-1",
    isCi: false,
    sentAt: new Date().toISOString(),
    environment: {
      vexVersions: { "@vexcms/core": "0.1.0-alpha.41" },
      nodeVersion: "v20.11.0",
      os: "darwin",
      arch: "arm64",
      packageManager: "pnpm",
      framework: "next",
    },
    outcome: { status: "ok" },
    ...overrides,
  }
}

describe("POST /telemetry/events", () => {
  it("drops a v1 payload with a 204 and inserts nothing", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify({ ...cliEventBody(), schemaVersion: 1 }),
      method: "POST",
    })

    expect(response.status).toBe(204)
    const events = await t.run((ctx) => ctx.db.query("telemetryCliEvents").collect())
    expect(events).toHaveLength(0)
  })

  it("413s a body over the byte cap without inserting anything", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody({ create: { padding: "x".repeat(600_000) } })),
      method: "POST",
    })

    expect(response.status).toBe(413)
    const events = await t.run((ctx) => ctx.db.query("telemetryCliEvents").collect())
    expect(events).toHaveLength(0)
  })

  it("accepts a valid v2 CLI event with a 204 and stores the raw row", async () => {
    const t = createConvexTest()

    const response = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody()),
      method: "POST",
    })

    expect(response.status).toBe(204)
    const events = await t.run((ctx) => ctx.db.query("telemetryCliEvents").collect())
    expect(events).toHaveLength(1)
    expect(events[0]?.projectId).toBe("project-1")
  })

  it("429s once the unattested bucket is exhausted", async () => {
    const t = createConvexTest()

    for (let i = 0; i < 60; i++) {
      const response = await t.fetch("/telemetry/events", {
        body: JSON.stringify(cliEventBody({ projectId: `project-${i}` })),
        method: "POST",
      })
      expect(response.status).toBe(204)
    }

    const limited = await t.fetch("/telemetry/events", {
      body: JSON.stringify(cliEventBody({ projectId: "project-last" })),
      method: "POST",
    })

    expect(limited.status).toBe(429)
  })
})
```

#### apps/www/src/app/api/telemetry/route.ts

```ts
import { AUTH_RATE_LIMIT_HEADERS } from "~/db/constants"
import { env } from "~/env.mjs"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * `POST /api/telemetry` — forwards a CLI or runtime telemetry event to
 * Convex's `/telemetry/events` HTTP action, attesting the caller's client IP
 * the same way `withClientIpAttestation` does for `/api/auth/*` so
 * `convex/telemetry/rateLimits.ts` can rate-limit per real IP instead of a
 * forgeable header on a direct `.convex.site` call.
 *
 * `DEFAULT_TELEMETRY_ENDPOINT` (`https://telemetry.vexcms.dev`) is routed to
 * this host's `/api/telemetry` by a Vercel rewrite (a [dev] step), so this
 * handler is the one place a CLI run or a deployed admin's runtime event
 * actually lands.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await request.text()
  const clientIp = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? ""

  const response = await fetch(`${env.NEXT_PUBLIC_CONVEX_SITE_URL}/telemetry/events`, {
    body,
    headers: {
      "content-type": "application/json",
      [AUTH_RATE_LIMIT_HEADERS.clientIp]: clientIp,
      [AUTH_RATE_LIMIT_HEADERS.proxySecret]: env.AUTH_PROXY_SECRET,
    },
    method: "POST",
  })

  return new Response(null, { status: response.status })
}
```

#### apps/www/src/vex.config.server.ts

1 edit — opts www's own demo out (Design Decision 19).

**1 — the `server` object.**

```ts
const config = defineServerConfig({
  config: vexConfig,
  server: {
    auth: { adapter: betterAuthAdapter({ config: authOptions }) },
    storage: {
      adapters: [convexFileStorage()],
    },
    telemetry: false,
  },
})
```

#### apps/www/package.json

1 edit — the telemetry package's types/constants, devDependency-only (mirrors `apps/test`'s existing `@vexcms/telemetry` entry).

**1 — `devDependencies`, alongside the existing `@vexcms/cli` entry.**

```json
    "@vexcms/cli": "workspace:*",
    "@vexcms/telemetry": "workspace:*",
```

#### apps/www/convex/vex.schema.ts

4 edits — hand-written generator output for the four new tables (see the note above this step's file list). Each new `export const` is inserted alphabetically alongside the file's existing table exports; nothing else in the file changes.

**1 — after `export const session = …` and before `export const account = …`, insert `telemetryCliEvents`.**

```ts
export const telemetryCliEvents = defineTable({
  event: v.array(v.union(v.literal("dev"), v.literal("deploy"), v.literal("create"))),
  schemaVersion: v.number(),
  machineId: v.string(),
  projectId: v.optional(v.string()),
  deploymentId: v.optional(v.string()),
  isCi: v.boolean(),
  outcomeStatus: v.array(v.union(v.literal("ok"), v.literal("failed"))),
  failureStage: v.optional(
    v.array(
      v.union(
        v.literal("resolveConfig"),
        v.literal("loadConfig"),
        v.literal("generateSchema"),
        v.literal("scaffold")
      )
    )
  ),
  errorCode: v.optional(
    v.array(
      v.union(
        v.literal("configError"),
        v.literal("accessConfigError"),
        v.literal("authConfigError"),
        v.literal("componentConfigError"),
        v.literal("storageConfigError"),
        v.literal("unknown")
      )
    )
  ),
  framework: v.array(v.union(v.literal("next"), v.literal("tanstack"), v.literal("unknown"))),
  vexCoreVersion: v.optional(v.string()),
  payload: v.any(),
})
  .index("by_projectId", ["projectId"])
  .index("by_deploymentId", ["deploymentId"])
```

**2 — immediately after `telemetryCliEvents`, insert `telemetryProjects`.**

```ts
export const telemetryProjects = defineTable({
  projectId: v.string(),
  firstSeenAt: v.number(),
  lastSeenAt: v.number(),
  devEventCount: v.number(),
  deployEventCount: v.number(),
  createEventCount: v.number(),
  failedEventCount: v.number(),
  lastEvent: v.array(v.union(v.literal("dev"), v.literal("deploy"), v.literal("create"))),
  lastOutcomeStatus: v.array(v.union(v.literal("ok"), v.literal("failed"))),
  lastFailureStage: v.optional(
    v.array(
      v.union(
        v.literal("resolveConfig"),
        v.literal("loadConfig"),
        v.literal("generateSchema"),
        v.literal("scaffold")
      )
    )
  ),
  lastErrorCode: v.optional(
    v.array(
      v.union(
        v.literal("configError"),
        v.literal("accessConfigError"),
        v.literal("authConfigError"),
        v.literal("componentConfigError"),
        v.literal("storageConfigError"),
        v.literal("unknown")
      )
    )
  ),
  framework: v.array(v.union(v.literal("next"), v.literal("tanstack"), v.literal("unknown"))),
  packageManager: v.array(
    v.union(
      v.literal("pnpm"),
      v.literal("npm"),
      v.literal("yarn"),
      v.literal("bun"),
      v.literal("unknown")
    )
  ),
  os: v.string(),
  nodeMajor: v.number(),
  vexCoreVersion: v.optional(v.string()),
  scaffoldTemplate: v.optional(v.array(v.union(v.literal("base"), v.literal("marketing")))),
  scaffoldBare: v.optional(v.boolean()),
  scaffoldMonorepo: v.optional(v.boolean()),
  scaffoldEmailPassword: v.optional(v.boolean()),
  scaffoldOauthProviderCount: v.optional(v.number()),
  scaffoldOrgs: v.optional(v.boolean()),
  collectionCount: v.optional(v.number()),
  globalCount: v.optional(v.number()),
  mediaCollectionCount: v.optional(v.number()),
  blockCount: v.optional(v.number()),
  fieldCount: v.optional(v.number()),
  fieldTypes: v.optional(
    v.array(
      v.union(
        v.literal("text"),
        v.literal("email"),
        v.literal("textarea"),
        v.literal("url"),
        v.literal("color"),
        v.literal("number"),
        v.literal("checkbox"),
        v.literal("date"),
        v.literal("commitTs"),
        v.literal("select"),
        v.literal("relationship"),
        v.literal("array"),
        v.literal("group"),
        v.literal("keyValue"),
        v.literal("blocks"),
        v.literal("upload"),
        v.literal("richtext"),
        v.literal("json"),
        v.literal("variant"),
        v.literal("bytes"),
        v.literal("tabs"),
        v.literal("collapsible"),
        v.literal("row"),
        v.literal("ui")
      )
    )
  ),
  featureDrafts: v.optional(v.boolean()),
  featureLivePreview: v.optional(v.boolean()),
  featureConditions: v.optional(v.boolean()),
  featureSlots: v.optional(v.boolean()),
  featureInputMasks: v.optional(v.boolean()),
  featureAuth: v.optional(v.boolean()),
  authAdapter: v.optional(
    v.array(v.union(v.literal("none"), v.literal("betterAuth"), v.literal("custom")))
  ),
  hookCount: v.optional(v.number()),
  accessEnabled: v.optional(v.boolean()),
  accessRoleCount: v.optional(v.number()),
  accessRuleCount: v.optional(v.number()),
  accessFieldPermissionRuleCount: v.optional(v.number()),
  accessQueryConstraintRuleCount: v.optional(v.number()),
  accessCallbackRuleCount: v.optional(v.number()),
  accessCustomActionCount: v.optional(v.number()),
  accessCustomResourceCount: v.optional(v.number()),
  accessOrganizations: v.optional(v.boolean()),
  storageUsesPresignedUrl: v.optional(v.boolean()),
  configTruncated: v.optional(v.boolean()),
  latestConfig: v.optional(v.any()),
})
  .index("by_projectId", ["projectId"])
  .index("by_lastSeenAt", ["lastSeenAt"])
  .index("by_collectionCount", ["collectionCount"])
  .index("by_globalCount", ["globalCount"])
  .index("by_mediaCollectionCount", ["mediaCollectionCount"])
  .index("by_blockCount", ["blockCount"])
  .index("by_fieldCount", ["fieldCount"])
  .index("by_hookCount", ["hookCount"])
  .index("by_accessRuleCount", ["accessRuleCount"])
```

**3 — immediately after `telemetryProjects`, insert `telemetryDeployments`.**

```ts
export const telemetryDeployments = defineTable({
  deploymentId: v.string(),
  projectId: v.optional(v.string()),
  firstSeenAt: v.number(),
  lastSeenAt: v.number(),
})
  .index("by_deploymentId", ["deploymentId"])
  .index("by_projectId", ["projectId"])
  .index("by_lastSeenAt", ["lastSeenAt"])
```

**4 — immediately after `telemetryDeployments`, insert `telemetryDeploymentDays`.**

```ts
export const telemetryDeploymentDays = defineTable({
  deploymentId: v.string(),
  day: v.string(),
  nodeEnv: v.string(),
  serverInitCount: v.number(),
  adminInitCount: v.number(),
  editorIds: v.any(),
  editorCount: v.number(),
  hostKinds: v.array(
    v.union(
      v.literal("localhost"),
      v.literal("vercelPreview"),
      v.literal("custom"),
      v.literal("unknown")
    )
  ),
  vexVersions: v.optional(v.any()),
  latestConfig: v.optional(v.any()),
})
  .index("by_deploymentId", ["deploymentId"])
  .index("by_deploymentId_day_nodeEnv", ["deploymentId", "day", "nodeEnv"])
```

#### apps/www/convex/schema.ts

2 edits — the four new tables are hand-registered here (this file is NOT auto-generated — it already hand-assembles `organization`/`team`/`vex_globals` beside the generated tables it imports from `./vex.schema`).

**1 — the `./vex.schema` import.**

```ts
import {
  apikey,
  footers,
  headers,
  images,
  jwks,
  pages,
  session,
  telemetryCliEvents,
  telemetryDeploymentDays,
  telemetryDeployments,
  telemetryProjects,
  themes,
  user,
  verification,
  vex_versions,
  vex_views,
  testimonials,
  products,
  leads,
  posts,
} from "./vex.schema"
```

**2 — the `defineSchema({...})` call, alongside the existing `leads` entry.**

```ts
export default defineSchema({
  posts,
  testimonials,
  products,
  leads,
  telemetryCliEvents,
  telemetryProjects,
  telemetryDeployments,
  telemetryDeploymentDays,
  vex_views,
  vex_versions,
  pages,
```

Verify: `pnpm --filter www test -- telemetry && pnpm --filter www typecheck` green.

### Step 9 — Remove the apps/test receiver [agent]
Why: the receiver now lives on www; two receivers drift.
- [ ] Delete `telemetryEvents`/`telemetryProjects` collections, their constants, registrations and access entries, `convex/telemetry/**`, the `/telemetry/events` route, the `@vexcms/telemetry` devDependency, the `convex/**/*.test.ts` include if nothing else uses it

#### apps/test/src/vexcms/collections/telemetryEvents.ts

Delete this file.

#### apps/test/src/vexcms/collections/telemetryProjects.ts

Delete this file.

#### apps/test/src/vexcms/collections/index.ts

1 edit — drop the two deleted collections' re-exports.

**1 — removes the `./telemetryEvents` and `./telemetryProjects` lines between `./storageShapes` and `./testimonials`.**

```ts
export * from "./storageShapes";
export * from "./testimonials";
```

#### apps/test/src/db/constants/index.ts

1 edit — removes the two retired table slugs.

**1 — deletes the `TABLE_SLUG_TELEMETRY_EVENTS`/`TABLE_SLUG_TELEMETRY_PROJECTS` block between `TABLE_SLUG_TESTIMONIALS`'s type and the `TESTIMONIAL_SOURCES` doc comment.** Nothing replaces it.

#### apps/test/src/auth/access.ts

3 edits — drop the two resources and the admin role's permission overrides for them.

**1 — the `~/vexcms/collections` import drops `telemetryEvents`/`telemetryProjects`.**

```ts
import {
  articles,
  caseStudies,
  changelog,
  comments,
  fields,
  footers,
  headers,
  images,
  pages,
  posts,
  testimonials,
  themes,
  users,
} from "~/vexcms/collections";
```

**2 — the `resources` array drops the same two entries.**

```ts
  resources: [
    footers,
    headers,
    images,
    pages,
    themes,
    users,
    articles,
    caseStudies,
    changelog,
    comments,
    nav,
    siteSettings,
    posts,
    announcement,
    fields,
    testimonials,
  ],
```

**3 — `[USER_ROLES.admin]`'s `telemetryEvents`/`telemetryProjects` overrides are deleted outright (its blanket `"*": true` needs no replacement entry).**

```ts
  permissions: {
    [USER_ROLES.admin]: {
      "*": true,
    },
```

#### apps/test/convex/telemetry/

Delete this directory (`deriveTelemetryProject.ts`, `deriveTelemetryProject.test.ts`, `ingest.ts`).

#### apps/test/convex/http.ts

2 edits — drop the telemetry route and its now-unused imports/constants.

**1 — imports go back to just `createAuth`; `internal`/`FunctionArgs` are no longer used.**

```ts
import { httpRouter } from "convex/server"

import { httpAction } from "./_generated/server"
import { createAuth } from "./auth"
```

**2 — delete the `TELEMETRY_SCHEMA_VERSION`/`TELEMETRY_MAX_BODY_BYTES` constants, `telemetryEventsHandler`, and its `http.route({ path: "/telemetry/events", ... })` registration.** Nothing replaces them — `export default http` now follows directly after the auth routes.

#### apps/test/package.json

1 edit — drop the retired devDependency.

**1 — `devDependencies` loses the `@vexcms/telemetry` line** (the `@vexcms/cli` entry above it is unaffected).

#### apps/test/vitest.config.ts

1 edit — `convex/**/*.test.ts` was only ever matched by `convex/telemetry/deriveTelemetryProject.test.ts`; with that directory gone the glob matches nothing, so it is dropped rather than left as a dead pattern.

**1 — `test.include`.**

```ts
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
```

Verify: `pnpm --filter test typecheck && pnpm --filter test test` green; `vex dev --once` in apps/test regenerates the schema without the two tables.

### Step 10 — Docs, notices, privacy page, changesets [agent]
Why: every field sent is public, and the privacy page covers deployed sites.
- [ ] `guides/telemetry.mdx`: runtime events section, v2 envelope, id table (`projectId`, `deploymentId`, `machineId`, `editorId`, hashed vs positional resource ids), `hostKind`, `telemetry: false`, CI deploy events, indefinite retention + deletion by email, what is never sent (no domain, no raw user id, no IP); drop "build-time only"; regenerate the example payload
- [ ] www `seed.ts` (+ the apps/test copy): new FAQ "Does a deployed VexCMS site send telemetry?"; CLI answer updated
- [ ] `packages/cli/README.md`, `packages/create-vexcms/README.md`: runtime events, `vexcms.projectId`, opt-outs
- [ ] Changesets: `@vexcms/telemetry` minor, `@vexcms/cli` minor, `create-vexcms` minor, `@vexcms/next` minor, `@vexcms/core` minor

#### apps/docs/src/content/docs/guides/telemetry.mdx

Edit count: 9. Everything not shown below (the "The first-run notice", "The per-run reminder",
`### environment`, `### outcome`, `### timings`, `### create`, the whole "Config payload"
section including its example payload JSON, and "Debug mode") is unchanged.

**1 — intro paragraph (lines 6–13).** Drop "build/dev-time-only" and mention the two kinds of
events (CLI and runtime):

```mdx
VexCMS's CLI (`vex`), scaffolder (`create-vexcms`) and the admin panel of every deployed
VexCMS site collect anonymous, aggregate usage data so 0.1.x development targets the field
types, features and config shapes real projects actually use, and so the north star — weekly
active admin deployments — is measurable. Telemetry is **on by default** and never collects
anything that identifies a company, a person, their content, or their infrastructure. This
page lists every field ever sent, with a real example payload.

Two kinds of events exist. **CLI events** (`dev`, `deploy`, `create`) come from `vex` and
`create-vexcms`, running on your machine or in CI. **Runtime events** (`server-init`,
`admin-init`) come from the Next.js admin page of a running, deployed VexCMS site — see
[Runtime events](#runtime-events) below.
```

**2 — "Silencing the reminder"'s "no config option" paragraph (lines 60–65).** The CLI opt-out
is now covered by `telemetry: false`, so the paragraph changes from "there is no config
option" to naming it, while keeping the point that it can't cover pre-config-load failures or
`create-vexcms`:

```mdx
`telemetry: false` in `defineServerConfig`'s `server` config (instead of an object) disables
telemetry entirely — every runtime event, and every CLI event sent after the config loads. It
can't cover a `resolveConfig`/`loadConfig` failure (the config hasn't loaded yet) or
`create-vexcms` (no config exists yet). For those, opt out with `vex telemetry disable`,
`DO_NOT_TRACK=1`, or `VEX_TELEMETRY_DISABLED=1` — see [Opting out](#opting-out) below.
```

**3 — envelope table (lines 69–82), heading and intro.** Rename to `CliTelemetryEvent`, bump
`schemaVersion` to 2, and add the new fields:

```mdx
Every CLI event shares this envelope (`CliTelemetryEvent`):

| Field | Type | Description |
|---|---|---|
| `schemaVersion` | `number` | Payload schema version (currently `2`). Bumped, never silently changed, if the shape changes. Events with an older `schemaVersion` are dropped by the receiver, not misread. |
| `event` | `"dev" \| "deploy" \| "create"` | Which command sent the event. |
| `machineId` | `string` | A random id generated once per machine on first run. Not derived from any hardware identifier. |
| `projectId` | `string \| undefined` | A committed, per-project anonymous id — see [Anonymous ids](#anonymous-ids). Absent only when `package.json` couldn't be read. |
| `deploymentId` | `string \| undefined` | A per-Convex-deployment anonymous id — see [Anonymous ids](#anonymous-ids). Absent when no deployment could be resolved (e.g. a preview deploy key). |
| `isCi` | `boolean` | Whether a CI environment was detected. |
| `sentAt` | `string` | ISO-8601 timestamp of when the event was sent. |
| `environment` | `object` | Runtime environment — see [`environment`](#environment). |
| `outcome` | `object` | Whether the run succeeded or failed, and where — see [`outcome`](#outcome). |
| `config` | `object \| undefined` | Anonymized project config, present when a `vex.config.ts` was loaded — see [Config payload](#config-payload). |
| `timings` | `object \| undefined` | Build timings, present on `dev` events — see [`timings`](#timings-dev-events-only). |
| `create` | `object \| undefined` | Scaffold choices, present on `create` events — see [`create`](#create-create-events-only). |
```

**4 — new "Runtime events" section, placed directly after "## Field reference" and its
envelope table, before `### environment`.** Covers `RuntimeTelemetryEvent`, `hostKind`, and
when each fires:

```mdx
## Runtime events

Every deployed VexCMS admin panel (any site using `NextAdminPage`) sends two kinds of events,
independent of the CLI:

| Event | Fires | Timing |
|---|---|---|
| `server-init` | Once per server process, on the first admin page render. | Fire-and-forget, scheduled with Next's `after()` so it survives the response finishing on serverless. |
| `admin-init` | At most once per server process, per signed-in editor, per UTC day. An anonymous (not signed-in) viewer is deduped under one shared key, separate from any editor. | Same as `server-init`. |

Both share this envelope (`RuntimeTelemetryEvent`):

| Field | Type | Description |
|---|---|---|
| `schemaVersion` | `number` | Payload schema version (currently `2`). |
| `event` | `"server-init" \| "admin-init"` | Which runtime event this is. |
| `deploymentId` | `string` | A per-Convex-deployment anonymous id — see [Anonymous ids](#anonymous-ids). |
| `sentAt` | `string` | ISO-8601 timestamp of when the event was sent. |
| `nodeEnv` | `string` | `process.env.NODE_ENV` (e.g. `"production"`, `"development"`). |
| `nodeVersion` | `string` | `process.version`. |
| `framework` | `"next"` | Which framework adapter sent the event. Only `@vexcms/next` exists today — see Out of Scope. |
| `vexVersions` | `Record<string, string>` | Installed version of `@vexcms/next` and `@vexcms/core`. |
| `hostKind` | `"localhost" \| "vercelPreview" \| "custom" \| "unknown"` | A coarse bucket for the request's `Host` header — never the hostname itself. `localhost`/`127.*`/`::1`/`*.local` → `"localhost"`; `*.vercel.app` → `"vercelPreview"`; any other resolvable host → `"custom"`; missing → `"unknown"`. |
| `editorId` | `string \| undefined` | `admin-init` only, present only for a signed-in caller — see [Anonymous ids](#anonymous-ids). |
| `config` | `object \| undefined` | `server-init` only — a positionally anonymized config snapshot (`idKind: "positional"`, `c1`/`g1`/`m1`/`k1`-style paths, never hashed — the running site has no access to the project secret). Same shape as the CLI's [Config payload](#config-payload). |

Runtime events carry no `machineId` and no `projectId` — they're sent from a deployed site,
not a developer's machine, and are linked only to the `deploymentId`. Opt out the same way CLI
events do: `DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1`, or `telemetry: false` in
`defineServerConfig`. Runtime code never detects CI, since Vercel sets `VERCEL=1` at runtime,
which would otherwise disable every production event.
```

**5 — "Anonymous ids" (lines 1132–1146), replace in full.** Two more ids join `machineId`:

```mdx
## Anonymous ids

Four ids can appear in a payload. None of them can be reversed to a real name, path, or
domain:

- `machineId` — a random id (`crypto.randomUUID()`) generated once and stored in your local
  settings file. It identifies "the same machine sent this," nothing more.
- `projectId` — `sha256("vexcms-project\0" + secret)`, where `secret` is a random 32-byte hex
  string committed to `package.json#vexcms.projectId` (written by `create-vexcms` or silently
  by the first `vex dev` run). Commit it: it's what ties your `dev` and `deploy` CLI events,
  and every runtime event from your deployed site, to one project. Only the hash ever leaves
  your machine — the secret itself is never sent, and nothing a receiver sees can recover it.
- `deploymentId` — `sha256("vexcms-deployment\0" + name)`, where `name` is your Convex
  deployment's name (from `NEXT_PUBLIC_CONVEX_URL` at runtime, `CONVEX_DEPLOY_KEY` for
  `vex deploy`, or `resolveConvexUrl` for `vex dev`). It lets the receiver link one project's
  dev and production deployments without ever seeing the deployment name itself. A preview
  deploy key carries no resolvable name, so those events have no `deploymentId`.
- `editorId` — `admin-init` events only, present when the caller is signed in:
  `sha256(deploymentName + "\0" + userId)`. Your Convex/Better Auth user id is random, so even
  though the salt (the deployment name) is guessable, the hash can't be reversed to a real
  user. An anonymous (not signed-in) viewer sends no `editorId`.

Resource ids inside a CLI event's `config` are hashed the same way, salted with your project
secret (`c_`/`g_`/`m_`/`k_` + a 16-character hash of `"collection:"+slug` etc.) — see
[Config payload](#config-payload). Runtime `config` snapshots use plain positional ids
(`c1`, `g1`, …) instead, since the running site never has the secret.

`vex telemetry status` prints your project's `projectId` and `deploymentId` — this is the id
to send if you ever want your data deleted, see [Retention and access](#retention-and-access).
```

**6 — "Retention and access" (lines 1148–1152), replace in full.** Deletion by email replaces
the old "never shared" paragraph with an explicit deletion path:

```mdx
## Retention and access

Events are retained **indefinitely** in the vendor-owned Convex deployment that receives
them. Only the VexCMS maintainers (the vendor) can read this data — it is never shared, sold,
or made available to any other party.

To have your project's data deleted, email hello@vexcms.dev with the `projectId` and/or
`deploymentId` `vex telemetry status` prints. Every row tied to that id — CLI events, the
derived project/deployment rows, and every runtime day row for its deployments — is removed.
```

**7 — "Opting out" table (lines 1154–1169), add the config row.** Insert a `telemetry: false`
row directly after the `vex telemetry status [--json]` row, and extend the precedence
sentence:

```mdx
| `telemetry: false` in `defineServerConfig`'s `server` config | Disables runtime events and every CLI event sent after the config loads — see [Silencing the reminder](#silencing-the-reminder). |
```

```mdx
Precedence, highest first: `DO_NOT_TRACK` → `VEX_TELEMETRY_DISABLED` → CI detection (CLI
events only) → `telemetry: false` → the stored `enabled` setting (CLI events only) → on by
default. None of the overrides can force telemetry *on* — they only ever turn it off.
```

**8 — "What is never sent" (lines 1115–1130), add two bullets.** Insert after the existing "IP
address" bullet:

```mdx
- Your **domain or hostname** — only the coarse `hostKind` bucket (`localhost` /
  `vercelPreview` / `custom` / `unknown`), never the hostname itself.
- Your **raw Convex/Better Auth user id** — `editorId` is a one-way hash salted with your
  deployment name; the receiver never sees the id itself.
```

**9 — example payload regeneration note, directly above the `#### Example payload` JSON
block.** Replace the existing note paragraph (lines 280–299) with one describing both the CLI
and runtime examples, and instruct regenerating from the real v2 output:

```mdx
Real output of `vex telemetry status --json` run from inside the `apps/test` fixture project
after Step 8 lands (schema version 2, `projectId`/`deploymentId` present, hashed resource
ids). Regenerate this block by running that command against `apps/test` with
`vexcms.projectId` set to an all-zero 64-character placeholder secret, then replacing the
printed `machineId`, `projectId`, and `deploymentId` with all-zero placeholders of the same
length — never hand-edit the surrounding fields. `@vexcms/telemetry` is removed from
`vexVersions`: it's an internal workspace dependency of this monorepo's test fixture, not
something a real project installs. The `resources`/`blocks`/`fields` trimming rules from the
previous version of this page still apply. A second, smaller JSON block directly below shows
one `RuntimeTelemetryEvent` (an `admin-init` event with `editorId` set, `config` absent, since
`config` only appears on `server-init`), generated by hand from the `RuntimeTelemetryEvent`
field reference above — there is no CLI command that prints a runtime payload, since it's only
ever sent from a running admin page.
```

Verify: `pnpm --filter docs build` green; a throwaway script confirms every key of `CliTelemetryEvent`, `RuntimeTelemetryEvent` and `AnonymizedConfig` appears in the guide.

#### apps/www/convex/seed.ts

Edit count: 2, both inside the `privacy-faq` block's `items` array (lines 1713–1717 for the
first, insert after it for the second). The apps/test copy (`apps/test/convex/seed.ts`,
lines 1734–1738 / insert after) gets the identical two edits — same strings, same place in the
array. Answers are plain strings with no markdown links, since FAQ answers render literally.

**1 — "Does the CLI send telemetry?" answer, updated for v2 and the committed project id:**

```ts
            {
              question: "Does the CLI send telemetry?",
              answer:
                "create-vexcms and vex collect anonymous usage telemetry by default, tied to a random project id committed to package.json — no personal data, no IP address, no project content. Opt out at any time with vex telemetry disable, DO_NOT_TRACK=1, or VEX_TELEMETRY_DISABLED=1. Full field list: docs.vexcms.dev/guides/telemetry.",
            },
```

**2 — new FAQ item, inserted directly after it:**

```ts
            {
              question: "Does a deployed VexCMS site send telemetry?",
              answer:
                "Yes. Every deployed VexCMS admin panel sends two anonymous runtime events: one per server process, and one per signed-in editor per day, tied to a hash of your Convex deployment name, never the deployment itself. No domain, IP address, or raw user id is ever sent. Turn it off with telemetry: false in your server config. Full field list: docs.vexcms.dev/guides/telemetry.",
            },
```

Verify: `pnpm --filter www typecheck && pnpm --filter test typecheck` green (seed changes are
plain string edits, picked up by the existing seed/privacy tests if any exist, otherwise by a
manual `seed:reinit` per P-021 — out of scope for this agent step, which only edits the file).

#### packages/cli/README.md

Edit count: 1. The `### vex telemetry` section (lines 114–128) gains two sentences — the
committed project id and the config opt-out — directly after the existing "Manages anonymous
…" line and before the `status` paragraph:

```md
### `vex telemetry`

Manages anonymous telemetry, on by default for both the CLI (`dev`, `deploy`, `create`) and
every deployed site's admin panel (`server-init`, `admin-init`). `vex dev` commits a random
project id to `package.json#vexcms.projectId` on first run (printed once) — commit it, it
ties your dev and production events to one project.

```bash
vex telemetry enable
vex telemetry disable
vex telemetry status [--json]
```

`status` shows whether telemetry is enabled, why, the settings file path, and your project's
`projectId`/`deploymentId`; `--json` prints the exact payload `vex dev` / `vex deploy` would
send for the current project, without sending it. `DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1`,
or `telemetry: false` in `defineServerConfig`'s `server` config also disable it (the config
flag also covers runtime events), and CLI events are always off in CI except `vex deploy`,
which sends from CI by design. A telemetry failure never fails a command. Every field sent is
listed in the [Telemetry guide](https://docs.vexcms.dev/guides/telemetry/).
```

#### packages/create-vexcms/README.md

Edit count: 1. The `## Telemetry` section (lines 226–232) gains one sentence noting the
committed project secret:

```md
## Telemetry

`create-vexcms` sends one anonymous event per run (template, options, ok or failed), the same
opt-out telemetry the `vex` CLI uses, and writes a random project id to
`package.json#vexcms.projectId` so later `vex dev`/`vex deploy` runs and your deployed site's
admin panel report under the same project — commit it. Disable it with `DO_NOT_TRACK=1`,
`VEX_TELEMETRY_DISABLED=1`, or `vex telemetry disable` inside a scaffolded project; it is
always off in CI. Every field sent is listed in the
[Telemetry guide](https://docs.vexcms.dev/guides/telemetry/).
```

Verify: README prose only, no command — covered by the step's docs-build verify above.

#### Changesets

Five new files under `.changeset/`. `.changeset/pre.json` has `"mode": "pre"`, and every
`@vexcms/*` package plus `create-vexcms` sits in the `fixed` group (`.changeset/config.json`),
so per P-025 every bump is `patch` while pre mode is active — the "minor" in this step's
checklist names the semantic level the bump will resolve to once `changeset pre exit` runs,
not the frontmatter written here.

##### .changeset/telemetry-runtime-events.md

```md
---
"@vexcms/telemetry": patch
---

**Payload v2.** Every event now carries `schemaVersion: 2`; the receiver drops `v1` events
with a 204. CLI events (`CliTelemetryEvent`) add a committed `projectId`
(`package.json#vexcms.projectId`), a `deploymentId` derived from the Convex deployment name,
and `isCi`. Resource ids inside `config` are now hashed (`c_`/`g_`/`m_`/`k_`, salted with the
project secret) instead of positional, unless no secret is available.

**New `@vexcms/telemetry/runtime` export.** `recordRuntimeTelemetryEvents` sends `server-init`
(once per process) and `admin-init` (once per process per editor per UTC day) events from a
running VexCMS admin, framework-agnostic behind a `schedule` callback.
```

##### .changeset/cli-telemetry-v2.md

```md
---
"@vexcms/cli": patch
---

`vex dev` commits a random project id to `package.json#vexcms.projectId` on first run (one
notice, never again) and sends it with every CLI event, alongside a `deploymentId` derived
from the dev/production Convex deployment. `vex deploy` now sends in CI. `vex telemetry
status [--json]` prints the new ids. `server.telemetry: false` in `defineServerConfig`
disables every CLI event sent after the config loads.
```

##### .changeset/create-vexcms-project-secret.md

```md
---
"create-vexcms": patch
---

Writes a random project id to the scaffolded `package.json#vexcms.projectId` before sending
the `create` telemetry event, so later `vex dev`/`vex deploy` runs and the deployed site's
admin panel report under the same project. No template ships a committed id.
```

##### .changeset/next-runtime-telemetry.md

```md
---
"@vexcms/next": patch
---

`NextAdminPage` now sends anonymous `server-init` and `admin-init` runtime telemetry events
(deployment id, Node/framework versions, host kind, and, for `admin-init`, a hashed editor
id), scheduled with `after()` so the send survives the response finishing. Disable with
`DO_NOT_TRACK=1`, `VEX_TELEMETRY_DISABLED=1`, or `telemetry: false` in `defineServerConfig`.
See https://docs.vexcms.dev/guides/telemetry/.
```

##### .changeset/core-telemetry-config-flag.md

```md
---
"@vexcms/core": patch
---

New `server.telemetry` option on `defineServerConfig`: `false` disables telemetry entirely
(runtime events and every CLI event sent after the config loads); `{ hideLogs: true }` keeps
telemetry on but hides the CLI's two-line per-run reminder. The resolved
`VexConfig.telemetry: { enabled, hideLogs }` is always present.
```

Verify: `pnpm --filter @vexcms/telemetry run test && pnpm --filter @vexcms/cli run test && pnpm --filter create-vexcms run test && pnpm --filter @vexcms/next run test && pnpm --filter @vexcms/core run test` green; `pnpm changeset status` lists all five.

### Step 11 — Plan docs [agent]
Why: the plan still says separate Convex project and per-project north star.
- [ ] `v0.1.0-final-sprint.md` § 5: drop "Create the telemetry receiver's production project"; § 7: "Deploy www (receiver included); route `telemetry.vexcms.dev` to www; WAF rule; send one event"
- [ ] `v0.1.0-launch-plan.md` 25b and M: receiver on www; mark done items
- [ ] `06-go-to-market.md` north star: distinct `deploymentId`s with ≥1 production `admin-init` day row in the trailing 7 days

#### .agent/docs/product/v0.1.0-final-sprint.md

Edit count: 2.

**1 — § 5 "Account moves", the `**Convex** (LI-9)` bullet (lines 401–405).** Drop the trailing
sentence that creates the receiver's own production project — the receiver now lives on www's
existing Convex project, transferred in the same bullet:

```md
- [ ] **Convex** (LI-9): with the `zaye@` account, create the team "vexcms" and upgrade it to Starter
      (a transfer needs one paid team); invite the old account as admin; transfer the www project
      from Project Settings (`usable-bee-730` keeps its URL, data, env vars and deploy keys, so
      nothing downstream changes); set spending limits and usage alerts to `billing@`
```

**2 — § 7 "Phase E — deploy everything to production", the TEL bullet (line 471).** Replace
with the www-hosted routing and firewall steps from Step 12 of this spec:

```md
- [ ] Deploy www (the telemetry receiver ships with it); add `telemetry.vexcms.dev` to the
      www Vercel project with a rewrite to `/api/telemetry`; add the Vercel Firewall
      rate-limit rule on `/api/telemetry`; send one event and confirm it lands
```

#### .agent/docs/product/v0.1.0-launch-plan.md

Edit count: 2.

**1 — task `25b` (lines 236–244).** Replace "the production receiver (M's open item)" with the
www-hosted receiver, matching what Step 8 of this spec actually built:

```md
25b. [x] **TEL — Runtime telemetry + receiver** — dev-spec + implement; finishes M. A random
    project id committed in `package.json` (`vexcms.projectId`, created silently on `vex dev`
    with a notice); stable hashed collection ids, salted with that id; `server-init` and
    `admin-init` events from the running admin (hashed deployment id and editor,
    `admin-init` at most once per server process per editor per day, fire-and-forget), matching
    Payload's runtime telemetry; opt-outs `DO_NOT_TRACK`, `VEX_TELEMETRY_DISABLED` and
    `telemetry: false`; a debug env var that prints instead of sending; the production
    receiver, four VexCMS collections on www's own Convex deployment behind
    `telemetry.vexcms.dev`; telemetry guide and privacy page updated, consent review before
    Release. (§ 3c)
```

**2 — section `## M — Build-time telemetry`, the two open checklist items (lines 1399–1400).**
Mark both done, pointing at this spec:

```md
  - [x] Receiving endpoint on a vendor-owned Convex deployment (www's own); no IP addresses stored — **TEL** (task 25b, `2026-11-28-runtime-telemetry`)
  - [x] Runtime events (`server-init`, `admin-init`), committed project id, stable hashed collection ids — **TEL** (task 25b, `2026-11-28-runtime-telemetry`)
```

#### .agent/docs/business/plan/06-go-to-market.md

Edit count: 2, both replacing `vexcms.projectId` with `deploymentId` as the north-star unit and
adding the production-only `nodeEnv` qualifier, matching Design Decision 16.

**1 — the "Install → weekly active admin deployment (north star, D14-3)" funnel row's
assumption cell (within the table starting line 42).** Replace the `vexcms.projectId`
reference:

```md
| **Install → weekly active admin deployment (north star, D14-3)** | `[assumption — test: once TEL ships, track distinct deploymentIds with ≥1 production admin-init day row in a trailing 7-day window]` | None found; most OSS CLI adoption research measures stars or downloads, not repeat admin use — a genuine gap in the available comparables. This supersedes the handoff's own ">5 mutations/week" WAAD threshold, dropped as unneeded complexity (`decisions.md` D14-3 "Dropped") in favor of the simpler Payload-equivalent signal | Not yet measurable — TEL ships with 0.1.0 |
```

**2 — the "North star metric" paragraph right below the table.** Replace the `vexcms.projectId`
definition with `deploymentId`, scoped to production:

```md
**North star metric, added 2026-11-24 (D14-3).** Runtime telemetry — `server-init` once per
Convex deployment process, plus `admin-init` sent from the Next admin page with a hashed
deployment id and editor id, at most once per process per editor per day — makes the funnel's
weak "active project" stage concrete for the first time. A **weekly active admin deployment**
is a distinct `deploymentId` with at least one `nodeEnv: "production"` `admin-init` day row in
the trailing 7 days (development use is recorded but not counted). This is the plan's north
star: the one number that says VexCMS is actually running in someone's hands, not just
installed. It replaces the handoff's own WAAD definition (`>5 mutations/week`, dropped,
`decisions.md` D14-3) with the signal already being built for 0.1.0 (**TEL**,
`v0.1.0-final-sprint.md` §3c) — mutation counts aren't tracked, production admin page loads
are.
```

**3 — "Metrics to watch" table, the north-star row (within the second table).** Replace the
`vexcms.projectId` phrasing:

```md
| **Weekly active admin deployments (north star, D14-3)** | Runtime telemetry's `admin-init` events, received by the production receiver (`telemetryDeploymentDays`, **TEL**, `v0.1.0-final-sprint.md` §3c); distinct `deploymentId`s with ≥1 production `admin-init` day row in the trailing 7 days | Weekly → monthly |
```

Verify: `harness doctor` has no new errors.

### Step 12 — End-to-end and release gates [dev]
Why: needs real deployments, DNS and a legal call.
- [ ] Run `vex dev --once` (ok, failed, `DO_NOT_TRACK=1`) and open apps/test's admin with `VEX_TELEMETRY_ENDPOINT` pointed at www's dev `/api/telemetry`; check the four tables
- [ ] Vercel: add `telemetry.vexcms.dev` to the www project (rewrite `/:path*` → `/api/telemetry` on that host); Firewall rate-limit rule on `/api/telemetry`
- [ ] Consent/legal review of notices, guide and privacy page ("anonymous" wording, editor hash) before Release
- [ ] Version the packages

This step is developer-run against real infrastructure; no spec code ships here. The checklist
below is the acceptance gate, run in order.

1. **End-to-end against www's dev deployment.** With `apps/www`'s dev Convex deployment
   running, set `VEX_TELEMETRY_ENDPOINT` in `apps/test`'s environment to that deployment's
   `.convex.site/telemetry/events` URL (or the Next proxy's dev URL, once it exists locally).
   Run `vex dev --once` three times from `apps/test`: once to completion (`ok`), once forced to
   fail (e.g. a temporarily broken `vex.config.ts`), and once with `DO_NOT_TRACK=1` set (confirm
   nothing is sent — no new row in any of the four tables). Then open `apps/test`'s `/admin`
   twice as two different signed-in editors and once signed out, and confirm:
   - `telemetryCliEvents` has one row for each of the `ok` and failed `dev` runs, none for the
     `DO_NOT_TRACK=1` run.
   - `telemetryProjects` has one row for `apps/test`'s `projectId`.
   - `telemetryDeployments` links that `deploymentId` to the project.
   - `telemetryDeploymentDays` has one row for today with `serverInitCount` ≥ 1,
     `adminInitCount` ≥ 2 (two distinct editors), `editorCount` 2, and the anonymous viewer
     deduped separately (no `editorId` entry for it).

2. **Vercel routing.** In the www Vercel project's settings, add `telemetry.vexcms.dev` as a
   domain and configure a rewrite (`vercel.json` or the dashboard's Rewrites UI) sending
   `/:path*` on that host to `/api/telemetry`. Confirm `DEFAULT_TELEMETRY_ENDPOINT`
   (`https://telemetry.vexcms.dev`, set in Step 1) resolves end to end: `curl -i -X POST
   https://telemetry.vexcms.dev/events` (with a minimal valid v2 body) returns `204`. Add a
   Vercel Firewall rate-limit rule scoped to the `/api/telemetry` path (not the whole www
   project), tuned below the `@convex-dev/rate-limiter` ceilings from Step 8 so the Vercel
   layer is the outer guard.

3. **Legal review.** Before Release, read `guides/telemetry.mdx`, the `showTelemetryProjectIdNotice`/
   `showTelemetryNotice` text (Step 4), and the privacy page's two telemetry FAQ answers (Step
   10) end to end against GDPR/CCPA: confirm the "anonymous" wording (Design Decision 18) holds
   — no field sent is a direct identifier, `editorId` is a salted one-way hash of a random
   Convex/Better Auth user id, no IP is stored, no raw domain is stored. Apply any wording
   changes to those three surfaces and their tests before Release.

4. **Version the packages.** Run `changeset version` to consume the five changesets from Step
   10. Confirm the fixed group (`.changeset/config.json`) bumps `@vexcms/telemetry`,
   `@vexcms/cli`, `create-vexcms`, `@vexcms/next`, and `@vexcms/core` together with every other
   package in the group, per P-025's pre-mode patch shift.

Verify: rows appear in www's dev deployment; production event lands after § 7.

## Verification

```sh
pnpm -r --filter @vexcms/telemetry --filter @vexcms/core --filter @vexcms/cli --filter create-vexcms --filter @vexcms/next run build
pnpm -r --filter @vexcms/telemetry --filter @vexcms/core --filter @vexcms/cli --filter create-vexcms --filter @vexcms/next --filter www --filter test run typecheck
pnpm -r --filter @vexcms/telemetry --filter @vexcms/core --filter @vexcms/cli --filter create-vexcms --filter @vexcms/next --filter www --filter test run test
pnpm --filter docs build
```
