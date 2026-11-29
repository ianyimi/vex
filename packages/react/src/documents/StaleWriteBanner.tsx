"use client";

import { useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { getDataFields, toTitleCase, type AdminField } from "@vexcms/core";
import { Button } from "../ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { useRevealField } from "../forms/AppForm";
import { cn } from "../utils/cn";
import type { StaleWriteGuard } from "./useStaleWriteGuard";

const fieldList = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/**
 * The edit view's stale-write banner: a one-line bar (two at most on narrow screens) that names
 * the fields another editor changed first, each a link that jumps to the field, and offers
 * Reload (take theirs for those fields) or Overwrite (confirmed, then re-send mine on top of
 * theirs, with a spinner while it saves). The edit views render it in the page flow between
 * the header and the form, so it pushes the form down and never covers anything. Renders
 * nothing while there is no conflict.
 *
 * @param props.guard - The edit view's {@link StaleWriteGuard}.
 * @param props.fields - The resource's field map, for field labels.
 * @param props.className - Placement classes from the edit view.
 * @returns The banner, or `null`.
 */
export function StaleWriteBanner(props: {
  guard: StaleWriteGuard;
  fields: Record<string, AdminField>;
  className?: string;
}): ReactNode {
  const [isConfirming, setIsConfirming] = useState(false);
  const revealField = useRevealField();
  const conflict = props.guard.conflict;
  if (conflict === null) return null;

  const barClassName = cn(
    "flex shrink-0 items-center gap-2 border-destructive/40 bg-destructive/5 px-6 py-1.5 text-sm",
    props.className,
  );
  const messageClassName = "min-w-0 flex-1 line-clamp-2 sm:line-clamp-1";

  if (conflict.isHiddenDraft === true) {
    return (
      <div role="alert" className={barClassName}>
        <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
        <p className={messageClassName}>
          <span className="font-medium">This document has unpublished changes you can&apos;t view.</span>
          <span className="text-muted-foreground"> Your changes can&apos;t be saved over them.</span>
        </p>
        <Button type="button" variant="outline" size="xs" aria-label="Discard my changes" onClick={props.guard.reload}>
          <span className="sm:hidden">Discard</span>
          <span className="hidden sm:inline">Discard my changes</span>
        </Button>
      </div>
    );
  }

  const dataFields = getDataFields({ fields: props.fields });
  const keys = conflict.fields;
  const labels = keys.map((key) => dataFields[key]?.label || toTitleCase(key));
  const isPlural = keys.length > 1;
  let labelIndex = 0;
  const linkedLabels = fieldList.formatToParts(labels).map((part, index) => {
    if (part.type !== "element") return part.value;
    const key = keys[labelIndex++]!;
    return (
      <button
        key={index}
        type="button"
        className="font-medium underline underline-offset-2 hover:text-destructive"
        onClick={() => revealField(key)}
      >
        {part.value}
      </button>
    );
  });

  return (
    <div role="alert" className={barClassName}>
      <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
      <p className={messageClassName}>
        Someone else changed {linkedLabels}
        <span className="text-muted-foreground"> — your {isPlural ? "changes weren't" : "change wasn't"} saved.</span>
      </p>
      <div className="flex shrink-0 gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          aria-label="Reload their version"
          disabled={props.guard.isOverwriting}
          onClick={props.guard.reload}
        >
          <span className="sm:hidden">Reload</span>
          <span className="hidden sm:inline">Reload their version</span>
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="xs"
          isPending={props.guard.isOverwriting}
          disabled={props.guard.isOverwriting}
          onClick={() => setIsConfirming(true)}
        >
          Overwrite
        </Button>
      </div>
      <AlertDialog open={isConfirming} onOpenChange={(open) => !open && setIsConfirming(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Overwrite {fieldList.format(labels)}?</AlertDialogTitle>
            <AlertDialogDescription>
              The other editor&apos;s {isPlural ? "changes to these fields" : "change to this field"} will
              be replaced by yours.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsConfirming(false);
                void props.guard.overwrite().catch(() => {});
              }}
            >
              Overwrite
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
