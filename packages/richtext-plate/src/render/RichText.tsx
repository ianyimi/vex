import type { VexRenderComponentProps } from "@vexcms/core";

import { StaticChildren } from "./StaticNode";

/**
 * Server-safe static renderer for rich text content.
 *
 * Maps the stored nodes straight to React elements: it never loads the
 * editor, Slate or any Plate plugin, so a page that only displays rich text
 * ships no editor code. Output is deterministic (no generated node ids), so a
 * server render and the client hydration always match. Works in RSC, SSR and
 * client components alike.
 *
 * @example
 * ```tsx
 * import { RichText } from "@vexcms/richtext-plate/render";
 * <RichText content={doc.body} className="prose" />
 * ```
 *
 * @param props - Render props: the `RichTextDocument` to render, an
 *   optional wrapper `className`, and an optional `resolveMedia` callback
 *   (currently unsupported here — logs a warning if provided).
 * @returns `null` when `content` is empty, otherwise a `<div>` holding the
 *   rendered nodes.
 */
export function RichText(props: VexRenderComponentProps) {
  const { content, className, resolveMedia } = props;

  if (!content || (Array.isArray(content) && content.length === 0)) {
    return null;
  }

  if (resolveMedia) {
    console.warn(
      "[@vexcms/richtext] resolveMedia requires async pre-processing " +
        "of the content tree before passing it to <RichText>. " +
        "Async resolution inside the static renderer is not yet supported."
    );
  }

  return (
    <div className={className}>
      <StaticChildren nodes={content} />
    </div>
  );
}
