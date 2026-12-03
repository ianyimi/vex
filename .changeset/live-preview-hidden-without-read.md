---
"@vexcms/core": patch
"@vexcms/react": patch
---

**Live preview is hidden from callers who cannot read the document.** Opening an edit view for a
collection or global with a `{ server }` preview URL no longer fails with a 500 when the caller
lacks `read` on it. The server resolver returns no URL without running, instead of throwing
`VexAccessError`. The collection and global edit views check the same `read` permission before
offering preview: the button, the panel, and a panel left open in a cookie all stay hidden, and
the cookie is reset to closed.
