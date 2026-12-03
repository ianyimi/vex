# @vexcms/richtext-plate

Rich text editor and renderer for [VEX CMS](https://github.com/ianyimi/vex), built on [Plate.js](https://platejs.org/) (Slate-based). Provides a full WYSIWYG editor for the admin panel and a server-safe static renderer for frontend display.

Install `@vexcms/richtext-plate` alongside a `richtext()` field: register
`plateEditor()` once as `defineConfig()`'s root `editor:` option, and every
`richtext` field in the collection set uses it.

## Installation

<details open>
<summary>npm</summary>

```bash
npm install @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>pnpm</summary>

```bash
pnpm add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>yarn</summary>

```bash
yarn add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>bun</summary>

```bash
bun add @vexcms/richtext-plate@alpha
```

</details>

<details>
<summary>deno</summary>

```bash
deno add npm:@vexcms/richtext-plate@alpha
```

</details>

## Exports

The package has three entry points:

| Entry | Import | Use Case |
|-------|--------|----------|
| Main | `@vexcms/richtext-plate` | Type definitions |
| Editor | `@vexcms/richtext-plate/editor` | Admin panel editor (client-only) |
| Render | `@vexcms/richtext-plate/render` | Frontend rendering (server-safe) |

## Editor Setup

`plateEditor()` builds the `VexEditorAdapter` (`{ type: "plate", editorComponent, renderComponent }`) this package produces for a rich-text field editor. Register it once, root-level, on the client config:

```typescript
import { defineConfig, defineCollection, richtext } from "@vexcms/core"
import { plateEditor } from "@vexcms/richtext-plate/editor"

const posts = defineCollection({
  slug: "posts",
  fields: {
    body: richtext({ label: "Body", required: true, mediaCollectionSlug: "images" }),
  },
})

export default defineConfig({
  collections: [posts],
  editor: plateEditor(),
})
```

### Customizing Features

Disable features you don't need:

```typescript
plateEditor({
  features: (defaults) => defaults.filter((f) => f.key !== "table"),
})
```

### Editor Features (13)

| Feature | Description |
|---------|-------------|
| `bold` | Bold text (Ctrl+B) |
| `italic` | Italic text (Ctrl+I) |
| `underline` | Underlined text (Ctrl+U) |
| `strikethrough` | Strikethrough text |
| `code` | Inline code (Ctrl+E) |
| `heading` | H1-H6 headings (dropdown) |
| `blockquote` | Block quotes |
| `codeBlock` | Multi-line code blocks |
| `list` | Bullet and ordered lists |
| `link` | Hyperlinks with URL input |
| `image` | Images with upload, resize, and alignment |
| `horizontalRule` | Horizontal dividers |
| `table` | Tables with row/column insertion and deletion |

### Image Handling

The editor supports multiple image insertion methods:

- **URL input** — Paste external image URLs
- **Media picker** — Browse and select from VEX media collections
- **Drag & drop** — Drop image files directly into the editor
- **Clipboard paste** — Auto-uploads pasted images

Images support selection, drag-to-resize, and alignment controls (wrap left/right, center, block).

### Toolbar

Contextual toolbar with mark buttons, heading dropdown, block/list toggles, link/table/image insertion, and keyboard shortcut hints. A separate table toolbar appears when the cursor is inside a table.

## Frontend Rendering

Server-safe static renderer — works in React Server Components, SSR, and client-side:

```tsx
import { RichText } from "@vexcms/richtext-plate/render"

export function PostBody({ content }) {
  return <RichText content={content} className="prose" />
}
```

### Rendered Elements

**Blocks:** Paragraphs, headings (H1-H6), blockquotes, code blocks, lists (ul/ol), links, images, horizontal rules, tables

**Marks:** Bold, italic, underline, strikethrough, inline code

### Server Safety

The renderer maps the stored nodes straight to React elements. It never loads the editor, Slate or any Plate plugin, uses no browser APIs, and produces the same markup on every render, so it is safe for Server Components, SSR and client components alike.

## Architecture

- **Editor** is lazy-loaded (`React.lazy`) to minimize admin bundle size
- **Renderer** uses a cached static component map for performance
- **Adapter pattern** — `plateEditor()` returns a `VexEditorAdapter` (`{ type, editorComponent, renderComponent }`), the same contract `@vexcms/core` exports and the admin panel's `richtext` Input consumes via `defineConfig()`'s `editor` option — pluggable against other implementations (Tiptap, Lexical, etc.) that implement the same contract

## Peer Dependencies

- `react` / `react-dom` — React 18+
