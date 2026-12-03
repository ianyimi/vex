"use client"

import type { DocumentByResourceSlug, VexResourceSlug } from "@vexcms/core"
import type { FunctionReference } from "convex/server"
import type { ReactNode } from "react"

import { convexQuery } from "@convex-dev/react-query"
import { keepPreviousData } from "@tanstack/react-query"
import { useIsLivePreviewActive, useLivePreviewQuery } from "@vexcms/react"

import { NotFoundContent } from "./NotFoundContent"

export interface LiveDocumentBySlugProps<TCollectionSlug extends VexResourceSlug> {
  /** Renders the resolved document once a query has settled with a match. */
  children: (document: DocumentByResourceSlug<TCollectionSlug>) => ReactNode
  /** Collection slug `useLivePreviewQuery` keys its live-preview overlay by. */
  collectionSlug: TCollectionSlug
  /**
   * True when the server already rendered this request through `previewQuery`
   * (Draft Mode is active). Forces `previewQuery` on this component's FIRST
   * client render too: `useIsLivePreviewActive()`'s own server snapshot is
   * always `false` (it can't read the live-preview cookie/query param until
   * mount), so without this prop the first client render would pick
   * `publishedQuery` — a hydration mismatch against the server's preview
   * render, which briefly flashes `NotFoundContent` for a draft-only document.
   */
  draftMode?: boolean
  /** Server-fetched `publishedQuery`/`previewQuery` result, hydrated as the query's initial data. */
  initialData: DocumentByResourceSlug<TCollectionSlug>[]
  /** Session-gated preview query (`readDrafts`), read once a live-preview session is active. */
  previewQuery: FunctionReference<
    "query",
    "public",
    { slug: string },
    DocumentByResourceSlug<TCollectionSlug>[]
  >
  /** Published-only query (`access.bypass`), read outside an active live-preview session. */
  publishedQuery: FunctionReference<
    "query",
    "public",
    { slug: string },
    DocumentByResourceSlug<TCollectionSlug>[]
  >
  /** URL slug to render. */
  slug: string
}

/**
 * Resolves one document by slug, live-preview aware, and renders it through
 * `children` — the client half shared by every public detail page/intercepted
 * modal (`PostContent`, `PolicyContent`).
 *
 * Swaps between `publishedQuery` (normally) and `previewQuery` (once
 * `useIsLivePreviewActive` confirms a preview session OR the server already
 * rendered the preview layer via `draftMode`), then overlays the editor's
 * unsaved values through `useLivePreviewQuery` so typing in the admin's
 * editor re-renders `children` here without a save.
 *
 * `placeholderData: keepPreviousData` keeps the last-shown document on screen
 * while a newly-keyed query (a slug change, or the published→preview swap once
 * `useIsLivePreviewActive` resolves client-side) is still loading, instead of
 * flipping to `undefined` mid-flight — `NotFoundContent` below renders only
 * once a query has SETTLED with no match, never while one is merely loading.
 *
 * Renders `NotFoundContent` — never a blank 200 — when no document resolves:
 * the published row can vanish mid-visit (unpublish flips the live
 * subscription's result to `[]`), and a preview session can expire
 * mid-preview (the preview query then returns `[]`, discarding `initialData`).
 */
export function LiveDocumentBySlug<TCollectionSlug extends VexResourceSlug>({
  collectionSlug,
  publishedQuery,
  previewQuery,
  initialData,
  slug,
  draftMode,
  children,
}: LiveDocumentBySlugProps<TCollectionSlug>) {
  const previewModeActive = useIsLivePreviewActive() || Boolean(draftMode)

  const { data: document } = useLivePreviewQuery(
    {
      ...convexQuery(previewModeActive ? previewQuery : publishedQuery, { slug }),
      initialData,
      placeholderData: keepPreviousData,
    },
    collectionSlug,
  )

  if (!document) {
    return <NotFoundContent />
  }

  return <>{children(document)}</>
}
