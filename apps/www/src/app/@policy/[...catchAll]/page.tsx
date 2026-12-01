/**
 * Catches every route under this slot that isn't one of the three
 * intercepted policy routes or the exact root (`page.tsx`). Without this,
 * Next's parallel-route limitation applies: on a soft navigation to a URL
 * this slot has no match for, it keeps rendering whatever was last active
 * instead of falling back to `default.tsx`, so the policy modal would stay
 * open over the next page.
 */
export default function Page() {
  return null
}
