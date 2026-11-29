---
"@vexcms/next": patch
---

`@vexcms/next` no longer lists `@vexcms/telemetry` as a dependency. That package is not
published, so installing `@vexcms/next` failed with a 404 from npm. The runtime telemetry
code is now bundled into `@vexcms/next` itself.
