import { v } from "convex/values";

import { extractVexErrorData, VexError } from "../errors";
import { ADMIN_FIELDS } from "../fields/constants";
import { getDataFields } from "../fields/utils";
import type { AdminField } from "../fields/types";
import { fingerprintValue } from "../utils/fingerprintValue";
import { valuesEqual } from "../utils/valuesEqual";
import { hasPermission } from "../access/hasPermission";
import { isFieldAllowed, resolveFieldPermissions } from "../access/resolveFieldPermissions";
import { resolveAccessCall } from "../access/resolveAccessCall";
import { DRAFT_ACTIONS } from "../access/constants";
import type { VexConfig } from "../config";
import type { AccessCallOptions, VexApiAuth } from "./types";

/** The `code` of the `VexError` a write throws when its `base` is stale. */
export const STALE_WRITE_ERROR_CODE = "STALE_WRITE";

/**
 * The `code` of the `VexError` `saveDraft`/`publish` throw when the document has a draft the
 * caller may not read — editing or publishing it would overwrite changes they cannot see.
 */
export const DRAFT_NOT_READABLE_ERROR_CODE = "DRAFT_NOT_READABLE";

/** Props shared by the stale-write guard's read checks. */
interface StaleWriteReadCheckProps {
  config: VexConfig;
  /** The write's per-call access options; only `bypass` is honoured for the read check. */
  access?: AccessCallOptions<string>;
  auth?: VexApiAuth;
  /** The collection or global slug. */
  resource: string;
  /** `"read"` for a published or unversioned row, `"readDrafts"` for a draft row. */
  readAction: string;
  /** The stored row's user fields, the data row-level rules evaluate against. */
  stored: Record<string, unknown>;
}

function readAccess(props: StaleWriteReadCheckProps) {
  return resolveAccessCall({
    config: props.config,
    access: props.access?.bypass === true ? { bypass: true } : undefined,
    defaultAction: props.readAction,
    resource: props.resource,
  }).access;
}

function canReadRow(props: StaleWriteReadCheckProps): boolean {
  const access = readAccess(props);
  if (access === undefined) return true;
  return hasPermission({
    throwOnDenied: false,
    access,
    user: props.auth?.user ?? null,
    organization: props.auth?.organization,
    resource: props.resource,
    action: props.readAction,
    data: props.stored,
  });
}

/**
 * Narrows a caller's `base` to the fields they may read on the stored row, so a stale-write
 * answer can never reveal anything about a value the caller cannot see: an unreadable field
 * is left unchecked, and a row the caller cannot read at all is not checked.
 *
 * @param props - The write's config, access options and caller, plus the read action and the
 *   stored row.
 * @param props.base - The caller's base, or `undefined`.
 * @returns The readable part of `base`, or `undefined` when no base was sent.
 */
export function readableBase(
  props: StaleWriteReadCheckProps & { base: VexWriteBase | undefined },
): VexWriteBase | undefined {
  if (props.base === undefined) return undefined;
  const access = readAccess(props);
  if (access === undefined) return props.base;
  if (!canReadRow(props)) return {};
  const readable = resolveFieldPermissions({
    access,
    user: props.auth?.user ?? null,
    organization: props.auth?.organization,
    resource: props.resource,
    action: props.readAction,
    data: props.stored,
  });
  return Object.fromEntries(Object.entries(props.base).filter(([key]) => isFieldAllowed(readable, key)));
}

/**
 * Rejects a draft write or publish by a caller who may not read the document's existing draft
 * row — they would overwrite or promote changes they cannot see.
 *
 * @param props - The write's config, access options and caller, and the draft row's user fields.
 * @throws {VexError} `{ code: "DRAFT_NOT_READABLE", message }`.
 */
export function assertDraftReadable(props: Omit<StaleWriteReadCheckProps, "readAction">): void {
  if (canReadRow({ ...props, readAction: DRAFT_ACTIONS.readDrafts })) return;
  throw new VexError({
    code: DRAFT_NOT_READABLE_ERROR_CODE,
    message: "This document has unpublished changes you can't view.",
  });
}

/**
 * What a writer's edit started from: field key → {@link fingerprintValue} of that field's value
 * when the writer read it. Sent as the optional `base` argument of `saveDraft`, `publish`,
 * `update` and `globals.upsert`; a key left out is not checked.
 */
export type VexWriteBase = Record<string, string>;

/**
 * What `saveDraft`, `publish`, `update` and `globals.upsert` return: the written row's id, and
 * the fingerprint of what was stored for every field the caller sent — the base for that
 * caller's next write of those fields.
 *
 * @typeParam TId - The branded id type of the written row. Defaults to plain `string` —
 *   `update`/`replace`/`saveDraft`/`publish` return it unparameterized since callers already
 *   hold the id they passed in; `upsertGlobal` pins it to `GenericId<"vex_globals">` so callers
 *   get the branded id back without a cast (see its own return type).
 */
export interface VexWriteResult<TId extends string = string> {
  /** The written row's `_id` (a draft row's own id for `saveDraft`). */
  id: TId;
  /** Stored-value fingerprints for every key of the caller's `data`. */
  base: VexWriteBase;
}

/** Convex validator for the optional `base` argument of every guarded write mutation. */
export const VEX_WRITE_BASE_SCHEMA = v.optional(v.record(v.string(), v.string()));

/** Convex `returns` validator for a {@link VexWriteResult}. */
export const VEX_WRITE_RESULT_SCHEMA = v.object({ id: v.string(), base: v.record(v.string(), v.string()) });

/**
 * Rejects a write whose caller edited a stale copy of a field — the stale-write guard's one
 * rule, run inside the writing mutation so no other write can land between the check and the
 * write. Callers run it after `prepareEdit`, so the caller's permission is checked first and
 * a denied caller learns nothing about stored values.
 *
 * A key is checked only when it is named in `base` AND present in `next` (the write sets
 * it). It conflicts when the stored value's fingerprint differs from `base[key]` AND the
 * stored value differs from the one the write stores — two writers saving the same value
 * never conflict, including two writers clearing the same field.
 * `commitTs` fields are skipped: they are not editable, and readers see them converted to ms.
 *
 * @param props.fields - The collection's or global's field map.
 * @param props.stored - The stored user fields the write merges onto.
 * @param props.next - The values the write stores, keyed by field, as `prepareEdit` resolved
 *   them (so a `null` that unsets a non-nullable field is `undefined`, matching a stored
 *   absent key, while a `nullable` field keeps `null`). Build it with {@link fieldsSetByPatch}
 *   or {@link fieldsSetByReplace}.
 * @param props.base - The caller's base, or `undefined` to skip the check.
 * @param props.documentId - The id of the row `stored` was read from, returned in the error so
 *   a client looking at a different row of the same document (the published row, after
 *   someone else started a draft) can switch to the row that holds the newer values.
 * @throws {VexError} `{ code: "STALE_WRITE", message, fields, documentId? }`, listing every
 *   conflicting key.
 */
export function assertFreshBase(props: {
  fields: Record<string, AdminField>;
  stored: Record<string, unknown>;
  next: Record<string, unknown>;
  base: VexWriteBase | undefined;
  documentId?: string;
}): void {
  if (props.base === undefined) return;
  const dataFields = getDataFields({ fields: props.fields });
  const conflicts: string[] = [];
  const current: VexWriteBase = {};
  for (const [key, fingerprint] of Object.entries(props.base)) {
    if (!Object.prototype.hasOwnProperty.call(props.next, key)) continue;
    if (dataFields[key]?.type === ADMIN_FIELDS.commitTs.type) continue;
    const storedValue = props.stored[key];
    if (valuesEqual(storedValue, props.next[key])) continue;
    const storedFingerprint = fingerprintValue(storedValue);
    if (storedFingerprint === fingerprint) continue;
    conflicts.push(key);
    current[key] = storedFingerprint;
  }
  if (conflicts.length > 0) {
    throw new VexError({
      code: STALE_WRITE_ERROR_CODE,
      message: `Someone else changed ${conflicts.join(", ")} after this edit started.`,
      fields: conflicts,
      current,
      ...(props.documentId === undefined ? {} : { documentId: props.documentId }),
    });
  }
}

/**
 * The `next` of a partial write for {@link assertFreshBase}: the resolved value of each key
 * the caller sent.
 *
 * @param props.keys - The keys of the caller's `data`.
 * @param props.resolved - `prepareEdit`'s `transformedFields`.
 * @returns The resolved value per sent key.
 */
export function fieldsSetByPatch(props: {
  keys: Iterable<string>;
  resolved: Record<string, unknown>;
}): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const key of props.keys) next[key] = props.resolved[key];
  return next;
}

/**
 * The `next` of a whole-document replacement (restoring or publishing a history version) for
 * {@link assertFreshBase}: every replacement value, plus every stored key the replacement
 * drops, as `undefined`.
 *
 * @param props.stored - The stored user fields being replaced.
 * @param props.replacement - The user fields the replacement stores.
 * @returns The value per key the replacement sets or clears.
 */
export function fieldsSetByReplace(props: {
  stored: Record<string, unknown>;
  replacement: Record<string, unknown>;
}): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const key of Object.keys(props.stored)) next[key] = undefined;
  return { ...next, ...props.replacement };
}

/**
 * Fingerprints the stored value of each of `keys` — the `base` a write returns.
 *
 * @param props.fields - The collection's or global's field map (`commitTs` keys are skipped).
 * @param props.doc - The stored user fields after the write.
 * @param props.keys - The keys the caller sent.
 * @returns The {@link VexWriteBase} for `keys`.
 */
export function fingerprintWrittenFields(props: {
  fields: Record<string, AdminField>;
  doc: Record<string, unknown>;
  keys: Iterable<string>;
}): VexWriteBase {
  const dataFields = getDataFields({ fields: props.fields });
  const base: VexWriteBase = {};
  for (const key of props.keys) {
    if (dataFields[key]?.type === ADMIN_FIELDS.commitTs.type) continue;
    base[key] = fingerprintValue(props.doc[key]);
  }
  return base;
}

/** What {@link readStaleWrite} recovers from a stale-write error. */
export interface VexStaleWrite {
  /** The conflicting top-level field keys. */
  fields: string[];
  /** The id of the row holding the newer values, when the server reported it. */
  documentId?: string;
  /**
   * The fingerprint of each conflicting field's stored value — the `base` that overwrites
   * exactly the values that conflicted, even before the caller's live view has caught up.
   */
  current: VexWriteBase;
}

/**
 * Reads a caught stale-write error, on either side of the Convex wire.
 *
 * @param error - Anything caught from a write.
 * @returns The conflict when `error` is a `STALE_WRITE` error, otherwise `undefined`.
 */
export function readStaleWrite(error: unknown): VexStaleWrite | undefined {
  const data = extractVexErrorData(error);
  if (data?.code !== STALE_WRITE_ERROR_CODE) return undefined;
  const fields = "fields" in data ? data.fields : undefined;
  const documentId = "documentId" in data ? data.documentId : undefined;
  const current = "current" in data ? data.current : undefined;
  return {
    fields: Array.isArray(fields) ? fields.filter((field): field is string => typeof field === "string") : [],
    current:
      typeof current === "object" && current !== null
        ? Object.fromEntries(
            Object.entries(current).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
          )
        : {},
    ...(typeof documentId === "string" ? { documentId } : {}),
  };
}
