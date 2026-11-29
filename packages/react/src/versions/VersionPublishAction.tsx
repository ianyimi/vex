"use client";

import { useMemo } from "react";
import { useStore } from "@tanstack/react-form";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import {
  DRAFT_ACTIONS,
  getDataFields,
  getFieldsDefaultValues,
  resolveNullableSaveValues,
  valuesEqual,
  VERSION_SYSTEM_FIELDS,
  vexConvexApi,
  type EditSlotProps,
  type VexVersionDocument,
} from "@vexcms/core";
import { useVexDocument } from "../documents/VexDocumentContext";
import { useVexForm } from "../forms/useVexForm";
import { useVexConfig } from "../config/VexConfigContext";
import { usePermission } from "../access";
import { useVexMutation } from "../hooks";
import { useVisibleFields } from "../fields/useVisibleFields";
import { pickReadableValues } from "../fields/readableFields";
import { useDocumentEditRuntime } from "../documents/DocumentEditRuntimeContext";
import { changedValues } from "../forms/changedValues";
import { applyVexFieldErrors } from "../utils/errors";
import { showsUnpublish } from "./showsUnpublish";
import { Button } from "../ui";

/**
 * Built-in `vex.publish` contribution for `edit.header.actions`. Renders nothing for a
 * non-versioned resource.
 *
 * @param props - `{ kind, slug }`.
 * @returns The Publish button, or `null` when the resource is not versioned.
 * @throws Never — a rejected mutation applies field errors via {@link applyVexFieldErrors}, never re-thrown.
 */
export function VersionPublishAction(props: EditSlotProps) {
  const config = useVexConfig();
  const document = useVexDocument();
  const form = useVexForm()!;
  const runtime = useDocumentEditRuntime();

  const resolved =
    props.kind === "collection"
      ? config.collections.find((c) => c.slug === props.slug)
      : config.globals.find((g) => g.slug === props.slug);
  const isVersioned = Boolean(resolved?.versions.drafts);
  const isDraftDoc = document.status === "draft";

  const canPublish = usePermission({
    resource: props.slug,
    action: DRAFT_ACTIONS.publish,
    data: document.saved,
  });

  // While the live document is a draft, the published counterpart is a DIFFERENT Convex row,
  // reachable only through the draft row's own `vex_publishedId` pointer (`document.id` is the
  // draft row's own id — looking a draft up by its own id under a published-only read always
  // comes back `null`, never the real published row). No pointer means never published: the
  // query is skipped and the published document is confirmed absent immediately, instead of
  // staying `undefined` (loading) forever.
  const publishedId = (document.saved as VexVersionDocument | undefined)?.[
    VERSION_SYSTEM_FIELDS.publishedId.slug
  ];
  const shouldQueryCollectionRow =
    props.kind === "collection" && isVersioned && isDraftDoc && publishedId !== undefined;
  const shouldQueryGlobalRow = props.kind === "global" && isVersioned && isDraftDoc;
  const { data: publishedCollectionRowData } = useQuery({
    ...convexQuery(
      vexConvexApi.get,
      shouldQueryCollectionRow ? { id: publishedId, collection: props.slug } : "skip",
    ),
    enabled: shouldQueryCollectionRow,
  });
  const publishedCollectionRow =
    props.kind === "collection" && isDraftDoc && publishedId === undefined
      ? null
      : publishedCollectionRowData;
  const { data: publishedGlobalRow } = useQuery({
    ...convexQuery(vexConvexApi.globals.get, shouldQueryGlobalRow ? { slug: props.slug } : "skip"),
    enabled: shouldQueryGlobalRow,
  });
  const publishedDocument = isDraftDoc
    ? props.kind === "collection"
      ? publishedCollectionRow
      : publishedGlobalRow
    : document.saved;

  const fields = resolved?.fields ?? {};
  const dataFields = useMemo(() => getDataFields({ fields }), [fields]);
  const visibleFields = useVisibleFields({ resource: props.slug, fields: dataFields, data: document.saved });
  const readableFieldKeys = visibleFields.map(([fieldKey]) => fieldKey);
  const formValues = useStore(form.store, (state) => state.values);
  const isDefaultValue = useStore(form.store, (state) => state.isDefaultValue);
  const matchesPublished =
    !!publishedDocument &&
    valuesEqual(
      formValues,
      pickReadableValues(getFieldsDefaultValues({ fields, document: publishedDocument }), readableFieldKeys),
    );
  // A global's `document.saved` is `undefined` until its first save/publish. A
  // collection has no such "never saved" row state of its own — this reads
  // the SAME signal as `matchesPublished`: a draft whose published
  // counterpart query resolved to `null` (loaded, confirmed absent) has
  // never been published.
  const publishedRowAbsent =
    props.kind === "global"
      ? document.saved === undefined
      : isDraftDoc && publishedDocument === null;

  const { mutateAsync: publishMutation, isPending: isPublishing } = useVexMutation({
    collection: props.slug,
    errorToast: { message: "Publish failed" },
    getChanges: () => [{ after: { ...(document.saved ?? {}), ...form.state.values } }],
    mutationFn: vexConvexApi.versions.publish,
    operation: "publish",
  });

  /**
   * Publishes the currently-open draft (or, for a never-published document, the published
   * row), merging any not-yet-saved form edits on top in the same mutation call.
   *
   * @returns Promise resolving once publish completes (or rejects).
   * @throws Never — every rejection is caught, handled, and never re-thrown.
   */
  async function handlePublish(): Promise<void> {
    try {
      const changes = resolveNullableSaveValues({ values: changedValues(form), fields });
      const version = runtime.viewedVersion?.version;
      const published = await runtime.staleWriteGuard.runWrite({
        changes,
        write: (base) =>
          publishMutation(
            props.kind === "collection"
              ? { collection: props.slug, id: document.id!, data: changes, version, base }
              : { global: props.slug, data: changes, version, base },
          ),
        retry: handlePublish,
      });
      if (props.kind === "collection") runtime.onDocumentIdChange?.(published.id);
      runtime.onViewVersion(null);
      runtime.onSaved(changes);
    } catch (error) {
      applyVexFieldErrors(form as unknown as Parameters<typeof applyVexFieldErrors>[0], error);
    }
  }

  if (!isVersioned) return null;

  // Publish/Unpublish share one spot (decision: developer feedback) — exactly one of the two
  // ever renders, never both side by side. `showsUnpublish` computes the SAME condition
  // `VersionUnpublishAction` renders on; kept as a shared predicate since the two built-ins are
  // independent contributions resolved separately by `DocumentEditSlotOutlet`, not siblings that
  // could share local state.
  if (showsUnpublish({ document, runtime })) return null;

  const disabled =
    !canPublish ||
    matchesPublished ||
    (runtime.viewedVersion === null && publishedRowAbsent && isDefaultValue);

  return (
    // `min-w-[100px]` matches `VersionUnpublishAction`'s button — the wider "Unpublish" label's
    // width, so swapping between the two on publish/unpublish never shifts neighbouring buttons.
    <Button
      type="button"
      className="min-w-[100px] transition-all duration-300"
      isPending={isPublishing}
      disabled={disabled}
      onClick={() => void handlePublish()}
    >
      Publish
    </Button>
  );
}
