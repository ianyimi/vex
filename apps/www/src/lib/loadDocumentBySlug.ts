import type { FunctionReference } from "convex/server"

import { fetchQuery } from "convex/nextjs"
import { draftMode as readDraftMode } from "next/headers"
import { notFound } from "next/navigation"

import { getToken } from "~/auth/server"
import { vex } from "~/lib/vex"

export interface LoadDocumentBySlugProps<Doc> {
  /** Session-gated preview query (`readDrafts`), read inside Draft Mode. */
  previewQuery: FunctionReference<"query", "public", { slug: string }, Doc[]>
  /** Published-only query (`access.bypass`), read outside Draft Mode. */
  publishedQuery: FunctionReference<"query", "public", { slug: string }, Doc[]>
  /** URL slug to resolve. */
  slug: string
}

export interface LoadDocumentBySlugResult<Doc> {
  /** Whether Draft Mode was active for this request. */
  draftMode: boolean
  /** The resolved document, as an array — `publishedQuery`/`previewQuery`'s own return shape. */
  initialData: Doc[]
}

/**
 * Resolves one document by slug for a public detail page/route — the server
 * half shared by `posts/[slug]/page.tsx` and `PolicyPage`.
 *
 * Outside Draft Mode: reads `publishedQuery` through the shared `vex` client
 * (deduped per request, cacheable) and calls `notFound()` on an empty result.
 *
 * Inside Draft Mode (the live-preview iframe): reads `previewQuery` through
 * `convex/nextjs`'s `fetchQuery` with the editor's own token instead —
 * `publishedQuery` is published-only, so a never-published (draft-only)
 * document would always resolve to `[]` there. Never calls `notFound()` on
 * this branch: `previewQuery`'s own fallback (session-gated on `readDrafts`)
 * decides what a caller without a live-preview session sees.
 *
 * `draftMode().isEnabled` is read unconditionally because Draft Mode is
 * enabled exclusively by the session-verified `/api/vex/live-preview` route
 * handler, so this stays safe to call without widening either caller's own
 * static/dynamic contract: outside Draft Mode the published branch below
 * never reads cookies at all.
 *
 * @param props - The collection's published/preview query pair and the slug to resolve.
 * @returns The resolved document array as `initialData`, and whether Draft Mode was active.
 * @throws via Next's `notFound()` when `publishedQuery` resolves to `[]` outside Draft Mode.
 */
export async function loadDocumentBySlug<Doc>({
  publishedQuery,
  previewQuery,
  slug,
}: LoadDocumentBySlugProps<Doc>): Promise<LoadDocumentBySlugResult<Doc>> {
  const draft = await readDraftMode()
  if (draft.isEnabled) {
    const token = await getToken()
    const initialData = await fetchQuery(previewQuery, { slug }, token ? { token } : undefined)
    return { initialData, draftMode: true }
  }

  const initialData = await vex.query(publishedQuery, { slug })
  if (initialData.length === 0) {
    notFound()
  }

  return { initialData, draftMode: false }
}
