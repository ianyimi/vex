---
"@vexcms/core": patch
"@vexcms/react": patch
---

New `admin.hidden` collection option: a collection with `admin: { hidden: true }` keeps its
schema, types, server API (`@vexcms/core/server`), and hooks fully usable, but disappears
from every admin UI surface — the sidebar nav, the dashboard and `/admin/collections` card
grids, and direct `/admin/collections/<slug>` navigation (which now renders not-found). This
is a UI-only switch, not an access control: a hidden collection's documents are exactly as
readable/writable through `find`/`get`/`create`/`update`/`delete` as before, and a
relationship field that explicitly targets a hidden collection still resolves and renders its
picker normally. Intended for app-owned Convex tables (queues, caches, internal state) that
go through vex for their data layer but are never CMS content.
