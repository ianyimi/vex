import type { VexRenderComponentProps } from "@vexcms/core";
import { createStaticEditor, PlateStatic } from "platejs/static";
import { BaseParagraphPlugin } from "platejs";
import {
  BaseBoldPlugin,
  BaseItalicPlugin,
  BaseUnderlinePlugin,
  BaseStrikethroughPlugin,
  BaseCodePlugin,
  BaseHeadingPlugin,
  BaseBlockquotePlugin,
  BaseHorizontalRulePlugin,
} from "@platejs/basic-nodes";
import { BaseCodeBlockPlugin, BaseCodeLinePlugin } from "@platejs/code-block";
import { BaseLinkPlugin } from "@platejs/link";
import { BaseListPlugin } from "@platejs/list";
import { BaseImagePlugin } from "@platejs/media";
import {
  BaseTablePlugin,
  BaseTableRowPlugin,
  BaseTableCellPlugin,
  BaseTableCellHeaderPlugin,
} from "@platejs/table";
import { getStaticComponents } from "./staticComponents";
import { renderIndentListStatic } from "./components/Elements";

// Plate 53 dropped the `<ul>/<ol><li>` wrapper from `BaseListPlugin`; see
// `renderIndentListStatic`.
const StaticListPlugin = BaseListPlugin.configure({
  render: { belowNodes: renderIndentListStatic },
});

/**
 * Server-safe static renderer for rich text content.
 *
 * Uses PlateStatic (no browser APIs) so it works in RSC, SSR, and client.
 * Accepts the same `VexRenderComponentProps` as any VEX render adapter.
 *
 * @example
 * ```tsx
 * import { RichText } from "@vexcms/richtext/render";
 * <RichText content={doc.body} className="prose" />
 * ```
 *
 * @param props - Render props: the `RichTextDocument` to render, an
 *   optional wrapper `className`, and an optional `resolveMedia` callback
 *   (currently unsupported here — logs a warning if provided).
 * @returns `null` when `content` is empty, otherwise a `PlateStatic` tree
 *   built from `content` using the static components from
 *   `getStaticComponents()`.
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

  const components = getStaticComponents();

  const editor = createStaticEditor({
    nodeId: false,
    plugins: [
      BaseParagraphPlugin,
      BaseBoldPlugin,
      BaseItalicPlugin,
      BaseUnderlinePlugin,
      BaseStrikethroughPlugin,
      BaseCodePlugin,
      BaseHeadingPlugin,
      BaseBlockquotePlugin,
      BaseHorizontalRulePlugin,
      BaseCodeBlockPlugin,
      BaseCodeLinePlugin,
      BaseLinkPlugin,
      StaticListPlugin,
      BaseImagePlugin,
      BaseTablePlugin,
      BaseTableRowPlugin,
      BaseTableCellPlugin,
      BaseTableCellHeaderPlugin,
    ],
    components,
    value: content as any,
  });

  return <PlateStatic editor={editor} className={className} />;
}
