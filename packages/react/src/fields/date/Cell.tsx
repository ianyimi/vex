"use client";

import {
  TDocument,
  type CellComponentProps,
  type DateField,
} from "@vexcms/core";
import { VexLink } from "../../ui";
import { adminHref } from "../../admin/adminHref";
import { useVexConfig } from "../../config/VexConfigContext";
import { formatDateFieldValue } from "./utils";
import { LocalDateTime } from "../../ui/LocalDateTime";

/**
 * Date field cell component for the data-table list view.
 *
 * Renders a Unix ms timestamp via {@link formatDateFieldValue} — date-only
 * when `fieldDef.time.hidden`, date+time otherwise.
 *
 * @param props - Component props
 * @param props.value - Raw Unix timestamp in milliseconds from the document
 * @param props.fieldDef - Resolved `DateField` definition
 * @returns The Cell Component for this field type
 *
 * @example
 * ```tsx
 * <DateFieldCell value={doc.publishedAt} fieldDef={publishedAtField} row={row} />
 * ```
 */
export function DateFieldCell<TData extends TDocument = TDocument>(
  props: CellComponentProps<DateField, TData>,
) {
  const config = useVexConfig();
  if (props.value === undefined || props.value === null) return <span>—</span>;
  const time = props.fieldDef.time;
  const content = <LocalDateTime value={props.value} format={(value) => formatDateFieldValue({ value, time })} />;
  if (!props.isTitleField) return content;
  return (
    <VexLink
      href={adminHref(
        { type: "document", slug: props.collection.slug, id: props.row.original._id },
        config.basePath,
      )}
    >
      {content}
    </VexLink>
  );
}
