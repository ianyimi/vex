import type { AnyFormApi } from "@tanstack/react-form";

/**
 * Whether the user has edited anything under a top-level field key.
 *
 * Reads TanStack's sticky `isDirty` base-meta flag, never the derived
 * `isDefaultValue` — the latter tracks the live `defaultValues`, so it
 * reports `true` for a field the SERVER changed and the user never touched,
 * which would re-introduce the exact clobber a diff submit exists to
 * prevent.
 *
 * Also checks any registered nested path beneath `key`, because a `group`
 * field's leaves register as `light.background`, and an `array`/`blocks`
 * item's as `sections[0].summary`, while the parent key carries no meta of
 * its own for an in-place edit.
 *
 * @param form - The form instance.
 * @param key - Top-level field key.
 * @returns Whether `key`, or a nested path under it, has been edited.
 */
export function isFieldKeyDirty(form: AnyFormApi, key: string): boolean {
  const fieldMeta = form.state.fieldMeta;
  if (fieldMeta[key]?.isDirty === true) return true;

  const groupPrefix = `${key}.`;
  const itemPrefix = `${key}[`;
  return Object.keys(fieldMeta).some(
    (metaKey) =>
      (metaKey.startsWith(groupPrefix) || metaKey.startsWith(itemPrefix)) &&
      fieldMeta[metaKey]?.isDirty === true,
  );
}

/**
 * Puts one top-level field key back on the form's default value — the live
 * document, which the edit views re-supply as `defaultValues` every render —
 * and clears the edit meta of the key and of every nested path beneath it
 * (see {@link isFieldKeyDirty}), so the key reads clean again and resumes
 * following the live document.
 *
 * @param form - The form instance.
 * @param key - Top-level field key.
 */
export function resetFieldKey(form: AnyFormApi, key: string): void {
  const groupPrefix = `${key}.`;
  const itemPrefix = `${key}[`;
  for (const metaKey of Object.keys(form.state.fieldMeta)) {
    if (metaKey.startsWith(groupPrefix) || metaKey.startsWith(itemPrefix)) form.resetField(metaKey);
  }
  form.resetField(key);
}

/**
 * The subset of `form.state.values` the user actually edited.
 *
 * Never a security boundary: the server re-derives the effective change set
 * against the stored document, so a client that sends everything, or lies,
 * is handled identically.
 *
 * @param form - The form instance.
 * @returns Only edited top-level keys. Empty when nothing was edited.
 */
export function changedValues(form: AnyFormApi): Record<string, unknown> {
  const values = form.state.values as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(values)) {
    if (isFieldKeyDirty(form, key)) {
      result[key] = values[key];
    }
  }
  return result;
}
