import type { GenericDataModel, GenericMutationCtx } from "convex/server";
import { ConvexError } from "convex/values";

import type { VexConfig } from "../config";
import type { AccessCallOptions, VexApiAuth } from "../db/types";
import { CRUD_ACTIONS, DRAFT_ACTIONS } from "../access";
import { prepareEdit } from "../db/prepareEdit";
import { stampCommitTsFields } from "../db/documents";
import {
  assertDraftReadable,
  assertFreshBase,
  readableBase,
  fieldsSetByPatch,
  fieldsSetByReplace,
  fingerprintWrittenFields,
  type VexWriteBase,
  type VexWriteResult,
} from "../db/staleWrite";
import type { CollectionOrGlobal } from "../types/utils";
import { assertNoDraftRelationships } from "./assertNoDraftRelationships";
import { VERSION_STATUSES } from "./constants";
import { createVersion, getLatestVersion, getVersion, type VexVersion } from "./model";
import { removeVexFields } from "./removeVexFields";
import type { VersionedTargetRows } from "./resolveVersionedTarget";

/**
 * Kind-agnostic `publish` implementation shared by both versioned
 * collections and versioned globals — the `publish` counterpart to
 * `saveDraftShared` (`versions/saveDraft.ts`). Every per-kind difference
 * (table, user-field extraction, how a patch payload nests) is already
 * resolved into `rows` (see {@link resolveVersionedTarget}); this function
 * never branches on `target.kind`.
 *
 * Promotes whatever is CURRENTLY stored on `rows.draftRow` (or
 * `rows.publishedRow` when there is no draft), merged with optional
 * `props.data` — pending, not-yet-saved form edits — applied on top. A
 * draft row is always a complete copy of the document's fields
 * (bootstrapped as a full copy of the published state, or of `{}` for a
 * brand-new document, and every `saveDraft` patch lands flatly on that
 * same complete set), so `{ ...toUserFields(draftRow ?? publishedRow),
 * ...data }` — layered with one correction (next paragraph) — passed as
 * `prepareEdit`'s `changes`, merged over `storedDoc` via `prepareEdit`'s
 * own `{ ...storedDoc, ...changes }` step, reproduces the full intended
 * content, the same "every field, no partial merge" shape `create`'s own
 * strict pass already has. `storedDoc` is the current published row's
 * fields when one exists; on a FIRST-EVER publish it falls back to the
 * draft row, because `hasPermission` evaluates owner rules against
 * `storedDoc` — an empty `{}` there denied every owner-scoped publish
 * before the document existed publicly, while the draft row carries the
 * very ownership fields the rule reads (the same row `saveDraft` already
 * authorizes against).
 *
 * The one correction: a key present on the stored (published) row's
 * fields but ABSENT from the draft's own complete copy was explicitly
 * unset somewhere along the draft's own saves (`prepareEdit`'s own
 * null-unset translation — see `PrepareEditProps.changes`). Relying on
 * `{ ...toUserFields(baseRow), ...data }` alone loses that signal: a
 * missing key in the spread's SOURCE never overrides a key already
 * present from `storedDoc` in `prepareEdit`'s own merge, so the removal
 * would silently revert to the stored row's stale value. Every such key
 * is carried forward as an explicit `undefined` in `changes` instead, so
 * it propagates through the merge the same way `prepareEdit` already
 * propagates an explicit `undefined` anywhere else.
 *
 * Validates STRICTLY (`partial: false, validateKeys: "all"` — decision 4): a
 * draft may be incomplete, a published document may not.
 *
 * Two write shapes, exactly the two decision 1's two-row model already
 * established, re-targeted through `rows` instead of a raw `vex_publishedId`
 * check:
 * - `rows.publishedRow` exists: the superseded published state is archived
 *   to history (its OWN content and OWN `publishedAt`, before being
 *   overwritten — deliberately redundant with whatever `saveDraftShared`'s
 *   own bootstrap already archived when the draft first branched off, since
 *   decision 11 records one node per transition even when adjacent content
 *   happens to match), the published row is patched with the merged
 *   validated fields, and any now-redundant draft row is deleted.
 * - `rows.publishedRow` is `null` (the document/global has never been
 *   published — `create`'s `versions.defaultStatus: "draft"` path produces
 *   exactly this row shape): a draft row is promoted IN PLACE — patched to
 *   `vex_status: "published"` — keeping its own `_id`; if there is no draft
 *   row either (only possible for a global with no rows at all — a
 *   collection always has a row), one is inserted directly as published.
 *   This keeps the id-stability invariant intact from a document's
 *   FIRST publish onward: the only way a draft-only row's `_id` could
 *   become unstable here is if this function minted a different one for
 *   that first publish, and it does not. The promote-in-place branch
 *   still exists post-redesign, and must now ALSO emit exactly one
 *   history row (previously none), which only makes sense if there is
 *   still a promote-in-place branch.
 *
 * Both branches record exactly one history row: every publish is
 * attributed and emits one node, no exceptions.
 *
 * **Stale-write guard.** With `base`, runs `assertFreshBase` against the
 * draft row (or the published row when there is no draft) after `prepareEdit`
 * has authorized and resolved the write, before writing. Publishing a history
 * version replaces the whole document, so every key it would change is checked.
 *
 * @typeParam DataModel - The Convex data model (inferred from `ctx`).
 * @param props - Resolved target + rows, plus optional `data` to merge on
 *   top of the draft/published row before publishing.
 * @returns The published row's `_id` — stable across every future publish
 *   once this call returns — and the stored-value fingerprints for every key
 *   of `data` (see `VexWriteResult`).
 * @throws {ConvexError} `"Nothing to publish: no draft and no changes."`
 *   when `rows.draftRow` is `null` and `props.data` is empty or omitted;
 *   propagated from `prepareEdit` on strict-validation failure
 *   (`{ message, errors }` or `{ message, field }`); propagated from
 *   `assertNoDraftRelationships` (`{ message, field }`) when a relationship
 *   field still points at a draft.
 * @throws {VexError} `code: "STALE_WRITE"` when `base` is stale for a key this write changes.
 * @throws {VexAccessError} When the caller is not permitted to publish.
 * @example
 * ```ts
 * const rows = await resolveVersionedTarget({ ctx, collection: "posts", id });
 * const { id: publishedId } = await publishShared({
 *   ctx, config, target: { kind: "collection", config: postsConfig }, rows,
 * });
 * ```
 */
export async function publishShared<DataModel extends GenericDataModel>(props: {
  ctx: GenericMutationCtx<DataModel>;
  config: VexConfig;
  target: CollectionOrGlobal;
  access?: AccessCallOptions<string>;
  auth?: VexApiAuth;
  rows: VersionedTargetRows<DataModel>;
  data?: Record<string, unknown>;
  /**
   * Publish this history version's snapshot (plus `data` on top) instead of
   * the draft. Records a history row only when `data` adds edits.
   */
  version?: number;
  base?: VexWriteBase;
}): Promise<VexWriteResult> {
  if (props.version !== undefined) {
    return publishFromVersion({ ...props, version: props.version });
  }
  const draftRow = props.rows.draftRow;
  const publishedRow = props.rows.publishedRow;
  const data = props.data ?? {};
  if (draftRow === null && Object.keys(data).length === 0) {
    throw new ConvexError("Nothing to publish: no draft and no changes.");
  }
  const baseRow = draftRow ?? publishedRow;
  const baseUserFields = baseRow ? props.rows.toUserFields(baseRow) : {};
  const storedRow = publishedRow ?? draftRow;
  const storedUserFields = storedRow ? props.rows.toUserFields(storedRow) : {};
  const clearedFields = Object.fromEntries(
    Object.keys(storedUserFields)
      .filter((key) => !(key in baseUserFields))
      .map((key) => [key, undefined]),
  );
  const changes = { ...baseUserFields, ...clearedFields, ...data };

  const { transformedFields } = await prepareEdit<DataModel>({
    ctx: props.ctx,
    config: props.config,
    target: props.target,
    action: DRAFT_ACTIONS.publish,
    access: props.access,
    auth: props.auth,
    storedDoc: ((publishedRow ?? draftRow) ? props.rows.toUserFields((publishedRow ?? draftRow)!) : {}) as never,
    // Draft-pair pagination fix follow-up: the document's own id, so a
    // field validator's uniqueness check (e.g. `assertUniqueAmongPublished`,
    // reading `doc._id`) can exclude THIS document's own row instead of
    // colliding with itself on every strict (`validateKeys: "all"`)
    // publish, including an unchanged value. Whichever of the two rows
    // already exists before publish (a brand-new document's draft-only
    // row has no `publishedRow` yet) — never the not-yet-inserted id a
    // global with no rows at all would get, since there is nothing
    // existing there to collide with regardless.
    docId: (publishedRow?._id ?? draftRow?._id) as string | undefined,
    changes,
    partial: false,
    validateKeys: "all",
  });

  const readCheck = {
    config: props.config,
    access: props.access,
    auth: props.auth,
    resource: props.target.config.slug,
    stored: baseUserFields,
  };
  if (draftRow !== null) assertDraftReadable(readCheck);
  assertFreshBase({
    fields: props.target.config.fields,
    stored: baseUserFields,
    next: fieldsSetByPatch({ keys: Object.keys(data), resolved: transformedFields }),
    base: readableBase({
      ...readCheck,
      readAction: draftRow !== null ? DRAFT_ACTIONS.readDrafts : CRUD_ACTIONS.read,
      base: props.base,
    }),
    documentId: baseRow ? String(baseRow._id) : undefined,
  });

  await assertNoDraftRelationships({
    ctx: props.ctx,
    target: props.target,
    document: transformedFields,
  });

  const now = Date.now();
  const createdBy =
    typeof props.auth?.user?.["_id"] === "string" ? (props.auth.user["_id"] as string) : undefined;
  let previous = await getLatestVersion({
    ctx: props.ctx,
    collection: props.rows.historyCollection,
    documentId: props.rows.documentId,
  });

  const rowId =
    publishedRow?._id ??
    draftRow?._id ??
    (await props.ctx.db.insert(
      props.rows.table as never,
      {
        ...props.rows.buildDraftInsert(transformedFields, undefined),
        vex_status: VERSION_STATUSES.published.key,
      } as never,
    ));
  const rowBeforePublish = publishedRow ?? draftRow;
  const stampedFields = stampCommitTsFields({
    ctx: props.ctx,
    fields: props.target.config.fields,
    data: transformedFields,
    events: ["publish"],
  });

  if (previous === null && publishedRow !== null) {
    await createVersion({
      ctx: props.ctx,
      collection: props.rows.historyCollection,
      documentId: props.rows.documentId,
      status: VERSION_STATUSES.published.key,
      snapshot: removeVexFields({ doc: props.rows.toUserFields(publishedRow), fields: props.target.config.fields }),
      publishedAt: publishedRow.vex_publishedAt as number | undefined,
    });
    previous = await getLatestVersion({
      ctx: props.ctx,
      collection: props.rows.historyCollection,
      documentId: props.rows.documentId,
    });
  }

  await props.ctx.db.patch(
    rowId as never,
    {
      ...(rowBeforePublish ? props.rows.buildDraftPatch(rowBeforePublish, stampedFields) : {}),
      vex_status: VERSION_STATUSES.published.key,
      vex_publishedAt: now,
    } as never,
  );
  if (publishedRow !== null && draftRow !== null) {
    await props.ctx.db.delete(draftRow._id as never);
  }

  // Publishing a saved draft re-promotes its existing history row; anything
  // else records one new row. Either way the row's number becomes the live
  // row's active-version pointer.
  const publishesSavedDraft = draftRow !== null && Object.keys(data).length === 0;
  let activeVersion: number;
  if (publishesSavedDraft && previous !== null) {
    await markVersionPublished({ ctx: props.ctx, version: previous, publishedAt: now });
    activeVersion = previous.version;
  } else {
    activeVersion = await createVersion({
      ctx: props.ctx,
      collection: props.rows.historyCollection,
      documentId: props.rows.documentId,
      status: VERSION_STATUSES.published.key,
      snapshot: removeVexFields({ doc: stampedFields, fields: props.target.config.fields }),
      publishedAt: now,
      createdBy,
      parentVersion: previous?.version,
    });
  }
  await props.ctx.db.patch(rowId as never, { vex_activeVersion: activeVersion } as never);
  return {
    id: String(rowId),
    base: fingerprintWrittenFields({
      fields: props.target.config.fields,
      doc: stampedFields,
      keys: Object.keys(data),
    }),
  };
}

async function publishFromVersion<DataModel extends GenericDataModel>(props: {
  ctx: GenericMutationCtx<DataModel>;
  config: VexConfig;
  target: CollectionOrGlobal;
  access?: AccessCallOptions<string>;
  auth?: VexApiAuth;
  rows: VersionedTargetRows<DataModel>;
  data?: Record<string, unknown>;
  version: number;
  base?: VexWriteBase;
}): Promise<VexWriteResult> {
  const base = await getVersion({
    ctx: props.ctx,
    collection: props.rows.historyCollection,
    documentId: props.rows.documentId,
    version: props.version,
  });
  if (base === null) {
    throw new ConvexError(`Version ${props.version} does not exist`);
  }
  const data = props.data ?? {};
  const currentRow = props.rows.draftRow ?? props.rows.publishedRow;
  const currentFields = currentRow ? props.rows.toUserFields(currentRow) : {};

  const { transformedFields } = await prepareEdit<DataModel>({
    ctx: props.ctx,
    config: props.config,
    target: props.target,
    action: DRAFT_ACTIONS.publish,
    access: props.access,
    auth: props.auth,
    storedDoc: base.snapshot as never,
    docId: (props.rows.publishedRow?._id ?? props.rows.draftRow?._id) as string | undefined,
    changes: data,
    partial: false,
    validateKeys: "all",
  });

  const readCheck = {
    config: props.config,
    access: props.access,
    auth: props.auth,
    resource: props.target.config.slug,
    stored: currentFields,
  };
  if (props.rows.draftRow !== null) assertDraftReadable(readCheck);
  assertFreshBase({
    fields: props.target.config.fields,
    stored: currentFields,
    next: fieldsSetByReplace({
      stored: currentFields,
      replacement: removeVexFields({ doc: transformedFields, fields: props.target.config.fields }),
    }),
    base: readableBase({
      ...readCheck,
      readAction: props.rows.draftRow !== null ? DRAFT_ACTIONS.readDrafts : CRUD_ACTIONS.read,
      base: props.base,
    }),
    documentId: currentRow ? String(currentRow._id) : undefined,
  });

  await assertNoDraftRelationships({
    ctx: props.ctx,
    target: props.target,
    document: transformedFields,
  });

  const now = Date.now();
  const stampedFields = stampCommitTsFields({
    ctx: props.ctx,
    fields: props.target.config.fields,
    data: transformedFields,
    events: ["publish"],
  });
  const userFields = removeVexFields({ doc: stampedFields, fields: props.target.config.fields });
  const targetRow = props.rows.publishedRow ?? props.rows.draftRow;
  if (targetRow === null) {
    throw new ConvexError("Nothing to publish: the document has no rows.");
  }

  await props.ctx.db.patch(
    targetRow._id as never,
    {
      ...props.rows.buildDraftReplace(targetRow, userFields),
      vex_status: VERSION_STATUSES.published.key,
      vex_publishedAt: now,
    } as never,
  );
  if (props.rows.publishedRow !== null && props.rows.draftRow !== null) {
    await props.ctx.db.delete(props.rows.draftRow._id as never);
  }

  // Verbatim republish re-promotes the OLD version row in place (restoring
  // its published status and stamping a fresh publishedAt — it becomes the
  // current version with no new history row); edits on top record one row.
  let activeVersion: number;
  if (Object.keys(data).length > 0) {
    activeVersion = await createVersion({
      ctx: props.ctx,
      collection: props.rows.historyCollection,
      documentId: props.rows.documentId,
      status: VERSION_STATUSES.published.key,
      snapshot: userFields,
      publishedAt: now,
      createdBy:
        typeof props.auth?.user?.["_id"] === "string"
          ? (props.auth.user["_id"] as string)
          : undefined,
      parentVersion: props.version,
      restoredFrom: props.version,
    });
  } else {
    await markVersionPublished({ ctx: props.ctx, version: base, publishedAt: now });
    activeVersion = base.version;
  }
  await props.ctx.db.patch(targetRow._id as never, { vex_activeVersion: activeVersion } as never);
  return {
    id: String(targetRow._id),
    base: fingerprintWrittenFields({
      fields: props.target.config.fields,
      doc: userFields,
      keys: Object.keys(data),
    }),
  };
}

async function markVersionPublished<DataModel extends GenericDataModel>(props: {
  ctx: GenericMutationCtx<DataModel>;
  version: VexVersion;
  publishedAt: number;
}): Promise<void> {
  await props.ctx.db.patch(
    props.version._id as never,
    { status: VERSION_STATUSES.published.key, publishedAt: props.publishedAt } as never,
  );
}
