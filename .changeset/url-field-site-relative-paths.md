---
"@vexcms/core": patch
---

`url()` field values now accept a site-relative path (a string starting with exactly one `/`, e.g. `/brand/logo.svg`) alongside absolute URLs. Protocol-relative paths (`//host/...`) are still rejected.
