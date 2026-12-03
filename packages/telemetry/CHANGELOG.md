# @vexcms/telemetry

## 0.1.0-alpha.29

### Patch Changes

- ba4f320: **Payload v2.** Every event now carries `schemaVersion: 2`; the receiver drops `v1` events
  with a 204. CLI events (`CliTelemetryEvent`) add a committed `projectId`
  (`package.json#vexcms.projectId`), a `deploymentId` derived from the Convex deployment name,
  and `isCi`. Resource ids inside `config` are now hashed (`c_`/`g_`/`m_`/`k_`, salted with the
  project secret) instead of positional, unless no secret is available.

  **New `@vexcms/telemetry/runtime` export.** `recordRuntimeTelemetryEvents` sends `server-init`
  (once per process) and `admin-init` (once per process per editor per UTC day) events from a
  running VexCMS admin, framework-agnostic behind a `schedule` callback.

## 0.1.0-alpha.28

### Patch Changes

- 595318e: `anonymizeConfig` now reports three more field attributes, all booleans/enums/counts per the
  existing privacy allowlist (never a value, name, or label): `nullable` (any data field),
  `schemaValidator` (`number`/`select`/`relationship`/`upload` fields with a storage override —
  which override, never the stored data), and `keyKind`/`hasDiscriminator`/`variantCount` for the
  three new field types (`bytes` reuses the existing `max`/`hasAccept` rows for `maxSize`/
  `accept`). The size cap and truncation behavior (`fitTelemetryEvent.ts`) are unchanged — these
  are small per-field scalars added to the existing flat `fields` array, not a new top-level
  payload section.

  No migration: additive fields only, allowlisted the same way every existing field attribute is.
