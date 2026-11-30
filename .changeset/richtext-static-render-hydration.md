---
"@vexcms/richtext-plate": patch
---

`RichText` no longer generates random node ids while rendering. Content stored without ids
(seeded or written by hand rather than saved from the editor) used to get a fresh
`data-block-id` on every render, so a server-rendered client component that rendered it failed
hydration.
