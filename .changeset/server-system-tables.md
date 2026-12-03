---
"@vexcms/core": patch
---

New read-only `system.get`/`system.find` ops in `@vexcms/core/server` — a thin wrapper
around Convex's own `ctx.db.system`, typed from Convex's `SystemDataModel`
(`"_storage"` | `"_scheduled_functions"`). `system.get({ ctx, table, id })` reads one row;
`system.find({ ctx, table, withIndex?, order?, limit?, first?, unique? })` queries by one
of the system indexes Convex declares on the table, with the same cheap terminators
(`order`, `limit` via `.take()`, `first`, `unique`) every other query op exposes. Also bound
on `vexServerApi()` as `system: { get, find }`. No access layer — there is no `VexConfig`
resource for a system table — so a caller is responsible for gating who may call these.
