---
"@vexcms/react": patch
---

Fix admin buttons flashing the wrong theme on load. Timestamps (the edit view's "Created at",
`commitTs` fields and cells, date cells, date filter chips, a relationship row's "Updated" line,
the list-view peek's relative time and the date picker's trigger) formatted in the runtime's
timezone during SSR, so a server in UTC and a browser elsewhere disagreed and hydration failed
at the document root — React stripped `<html>`'s `.dark` class and rebuilt the page, and every
`transition-all` button animated through the light theme. They now render through
`LocalDateTime`, which keeps the server text through hydration and swaps in the browser's
afterwards (no blank frame, no layout shift). Data-table footer counts format in a fixed
locale. `ThemeProvider` restores the persisted theme before paint again, so a stored theme that
differs from the OS preference no longer paints one frame of the other theme, and
`ThemeToggle` gates its icon on its own hydration, fixing a mismatch when it renders inside the
streamed admin sidebar. Date filter chips' remove buttons are now named through
`aria-labelledby`, and locked chips announce "set by this view" through visually hidden text.
