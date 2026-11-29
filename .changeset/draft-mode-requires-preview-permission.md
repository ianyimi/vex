---
"@vexcms/core": patch
"@vexcms/next": patch
"create-vexcms": patch
---

Bumped `patch` despite being breaking, per the `alpha` pre-release convention.

**Breaking: `createVexDraftModeRoute` now requires `getRequestAuth` and `config`.** A session alone no
longer turns on Draft Mode. The route resolves the caller and requires that they could preview at
least one collection or global with live preview configured: `readDrafts` on one with drafts,
`read` on one without. A signed-in caller who can't, such as an anonymous demo session, is sent
back to the page without `vexLivePreview=1` and Draft Mode stays off, so they can no longer make
public pages skip the static cache for an hour. The check is the new `canAccessLivePreview()` in
`@vexcms/core`.

Update `app/api/vex/live-preview/route.ts`:

```ts
import { createVexDraftModeRoute } from "@vexcms/next/livePreview"
import { getToken, getUserOrgForVexApi } from "~/auth/server"
import config from "~/vex.config.server"

export const { GET } = createVexDraftModeRoute({ getToken, getRequestAuth: getUserOrgForVexApi, config })
```
