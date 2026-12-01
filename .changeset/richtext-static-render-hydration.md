---
"@vexcms/richtext-plate": patch
---

`RichText` (`@vexcms/richtext-plate/render`) now renders stored content as plain React elements
instead of running Plate's static editor. A page that only displays rich text no longer ships the
editor: the renderer goes from about 421 KB to about 4 KB minified. Output is deterministic, so
content stored without node ids (seeded or written by hand) no longer fails hydration in a
server-rendered client component. Every node the editor saves still renders: headings,
paragraphs, indent and legacy lists, blockquotes, code blocks, links, images, horizontal rules,
tables and the bold/italic/underline/strikethrough/code marks. Bulleted and numbered lists are
indented by their stored `indent` level, so their markers are no longer clipped inside a
container with `overflow: hidden`.

**Breaking:** `getStaticComponents` is removed. To render a single node yourself, use the new
`StaticNode`, `StaticLeaf` and `StaticChildren` exports. The `<div>` wrapper `RichText` renders no
longer carries Plate's `slate-editor` class or `data-slate-*` attributes; style it through
`className`.
