import type { RichTextElement } from "@vexcms/core"

/**
 * One inline child accepted by {@link paragraph} and {@link bulletItem} — a
 * plain string becomes a `{ text }` leaf, and a {@link link} node is passed
 * through as-is so a paragraph can mix prose with links.
 */
export type RichTextInline = string | RichTextElement

function toInlineChild(child: RichTextInline): RichTextElement["children"][number] {
  return typeof child === "string" ? { text: child } : child
}

/**
 * Builds a Plate paragraph node (`{ type: "p", children }`) from a mix of
 * plain strings and {@link link} nodes.
 *
 * @param children - Inline content; each string becomes a `{ text }` leaf.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 * @example
 * ```ts
 * paragraph("See the ", link({ url: "/terms", text: "terms" }), ".")
 * ```
 */
export function paragraph(...children: RichTextInline[]): RichTextElement {
  return { type: "p", children: children.map(toInlineChild) }
}

/**
 * Builds a Plate heading node (`h2` or `h3`).
 *
 * @param props.level - `2` or `3`, selecting the rendered heading tag.
 * @param props.text - The heading's plain-text content.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 */
export function heading(props: { level: 2 | 3; text: string }): RichTextElement {
  return { type: `h${props.level}`, children: [{ text: props.text }] }
}

/**
 * Builds one item of a bulleted (disc) list, in Plate's indent-list shape —
 * a paragraph node carrying `indent`/`listStyleType` rather than a nested
 * `ul`/`li` tree. `RichText` (`@vexcms/richtext-plate/render`) renders each
 * one as its own `<ul><li>`.
 *
 * @param children - Inline content; each string becomes a `{ text }` leaf.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 */
export function bulletItem(...children: RichTextInline[]): RichTextElement {
  return { type: "p", indent: 1, listStyleType: "disc", children: children.map(toInlineChild) }
}

/**
 * Builds a Plate link node (`{ type: "a", url, children: [{ text }] }`), for
 * use as a {@link paragraph} child.
 *
 * @param props.url - The link's `href`.
 * @param props.text - The link's visible text.
 * @returns A `RichTextElement` of type `"a"`.
 */
export function link(props: { url: string; text: string }): RichTextElement {
  return { type: "a", url: props.url, children: [{ text: props.text }] }
}
