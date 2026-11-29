"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@tanstack/react-form";
import {
  DRAFT_NOT_READABLE_ERROR_CODE,
  extractVexErrorData,
  fingerprintValue,
  readStaleWrite,
  type VexWriteBase,
  type VexWriteResult,
} from "@vexcms/core";
import type { AnyFormApi } from "../forms";
import { isFieldKeyDirty, resetFieldKey } from "../forms/changedValues";

/** An edit rejected because another write changed the same fields first. */
export interface StaleWriteConflict {
  /** The conflicting top-level field keys (empty for a hidden draft). */
  fields: string[];
  /**
   * The document has a draft this caller may not read, so none of their edits can be saved
   * over it; the only way out is discarding them.
   */
  isHiddenDraft?: boolean;
  /** The server's fingerprint of each conflicting field's stored value — Overwrite's base. */
  current?: VexWriteBase;
}

/** One guarded write, queued through {@link StaleWriteGuard.runWrite}. */
export interface StaleWriteRequest {
  /** The changed values the write sends — the keys its `base` covers. */
  changes: Record<string, unknown>;
  /** Performs the mutation with the `base` computed when the write actually runs. */
  write: (base: VexWriteBase) => Promise<VexWriteResult>;
  /**
   * Re-runs the user action that made this write, after an Overwrite. Defaults to re-sending
   * this same request (autosave's case).
   */
  retry?: () => Promise<void>;
}

/** Result of {@link useStaleWriteGuard}. */
export interface StaleWriteGuard {
  /** The open conflict, or `null`. Autosave pauses while it is set. */
  conflict: StaleWriteConflict | null;
  /**
   * Queues a write behind this view's earlier writes, sends it with the base of every changed
   * key, and adopts the base the server returns for those keys.
   *
   * @throws The write's own error; a `STALE_WRITE` error also opens {@link conflict}.
   */
  runWrite: (request: StaleWriteRequest) => Promise<VexWriteResult>;
  /**
   * Takes the live values for the conflicting fields, keeping every other unsaved edit. For a
   * hidden draft, discards every unsaved edit.
   */
  reload: () => void;
  /**
   * Re-sends the failed write on top of the live values of the conflicting fields. The
   * conflict stays open (and autosave paused) until the re-sent write settles.
   */
  overwrite: () => Promise<void>;
  /** Whether an Overwrite's re-sent write is in flight. */
  isOverwriting: boolean;
}

/**
 * The stale-write guard's client half for one edit view: tracks what each field's edit started
 * from, serializes the view's writes, and holds the conflict state the banner renders.
 *
 * Every clean field's base follows the raw live document (the same per-key rule
 * `useLiveFieldMerge` uses to show it), so a field's base freezes at the value on screen when
 * the user starts editing it. After a write, the base of each key it sent becomes the
 * fingerprint the server returns — never the live document, whose subscription can skip
 * straight to another editor's later write. While a history version is shown, bases are frozen,
 * and a restore sends the base of every readable field.
 *
 * @param props.form - The edit view's form instance.
 * @param props.document - The live stored row, raw (never a viewed history snapshot).
 * @param props.fieldKeys - The readable top-level field keys.
 * @param props.isViewingVersion - Whether the form shows a history version.
 * @param props.onLeaveVersion - Returns the form to the live document; Reload calls it while a
 *   version is shown.
 * @returns The {@link StaleWriteGuard}.
 */
export function useStaleWriteGuard(props: {
  form: AnyFormApi;
  document: Record<string, unknown> | null | undefined;
  fieldKeys: readonly string[];
  isViewingVersion: boolean;
  onLeaveVersion?: () => void;
}): StaleWriteGuard {
  const propsRef = useRef(props);
  propsRef.current = props;
  const baseRef = useRef(new Map<string, string>());
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const retryRef = useRef<StaleWriteRequest["retry"]>(undefined);
  const [conflict, setConflict] = useState<StaleWriteConflict | null>(null);
  const [isOverwriting, setIsOverwriting] = useState(false);
  const isDefaultValue = useStore(props.form.store, (state) => state.isDefaultValue);

  useEffect(() => {
    if (props.isViewingVersion) return;
    for (const key of props.fieldKeys) {
      if (isFieldKeyDirty(props.form, key)) continue;
      baseRef.current.set(key, fingerprintValue(props.document?.[key]));
    }
  }, [props.document, props.isViewingVersion, isDefaultValue]);

  function baseFor(changes: Record<string, unknown>): VexWriteBase {
    const keys = propsRef.current.isViewingVersion ? propsRef.current.fieldKeys : Object.keys(changes);
    const base: VexWriteBase = {};
    for (const key of keys) {
      const fingerprint = baseRef.current.get(key);
      if (fingerprint !== undefined) base[key] = fingerprint;
    }
    return base;
  }

  async function runQueued(request: StaleWriteRequest): Promise<VexWriteResult> {
    const result = await request.write(baseFor(request.changes));
    for (const key of Object.keys(request.changes)) {
      const fingerprint = result.base[key];
      if (fingerprint !== undefined) baseRef.current.set(key, fingerprint);
    }
    return result;
  }

  function runWrite(request: StaleWriteRequest): Promise<VexWriteResult> {
    const result = queueRef.current.then(() => runQueued(request));
    queueRef.current = result.catch(() => undefined);
    return result.catch((error: unknown) => {
      const stale = readStaleWrite(error);
      if (stale !== undefined) {
        retryRef.current = request.retry ?? (() => runWrite(request).then(() => {}));
        setConflict({ fields: stale.fields, current: stale.current });
      } else if (extractVexErrorData(error)?.code === DRAFT_NOT_READABLE_ERROR_CODE) {
        retryRef.current = undefined;
        setConflict({ fields: [], isHiddenDraft: true });
      }
      throw error;
    });
  }

  function adoptLiveBase(keys: readonly string[]): void {
    for (const key of keys) {
      baseRef.current.set(key, fingerprintValue(propsRef.current.document?.[key]));
    }
  }

  function reload(): void {
    if (conflict === null) return;
    retryRef.current = undefined;
    setConflict(null);
    if (propsRef.current.isViewingVersion) {
      propsRef.current.onLeaveVersion?.();
      return;
    }
    if (conflict.isHiddenDraft === true) {
      propsRef.current.form.reset();
      return;
    }
    for (const key of conflict.fields) resetFieldKey(propsRef.current.form, key);
    adoptLiveBase(conflict.fields);
  }

  async function overwrite(): Promise<void> {
    if (conflict === null) return;
    adoptLiveBase(conflict.fields);
    for (const [key, fingerprint] of Object.entries(conflict.current ?? {})) {
      baseRef.current.set(key, fingerprint);
    }
    const retry = retryRef.current;
    retryRef.current = undefined;
    if (retry === undefined) {
      setConflict(null);
      return;
    }
    setIsOverwriting(true);
    try {
      await retry();
      setConflict(null);
    } finally {
      setIsOverwriting(false);
    }
  }

  return { conflict, runWrite, reload, overwrite, isOverwriting };
}
