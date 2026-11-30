import type { Metadata } from "next"

import { api } from "@convex/_generated/api"

import { loadDocumentBySlug } from "~/lib/loadDocumentBySlug"
import { generatePostMetadata } from "~/lib/metadata"

import { PostContent } from "./PostContent"

export const revalidate = 3600

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  return generatePostMetadata({ slug })
}

/**
 * One public post, resolved by slug.
 *
 * Dogfoods the `richtext` field end to end: `posts.body` is saved by the
 * Plate editor in the admin panel (`editor: plateEditor()` in
 * `vex.config.ts`) and rendered through `RichText` by `PostContent`, which
 * also subscribes to live preview so admin edits show up without a save.
 *
 * `loadDocumentBySlug` resolves the Draft Mode branch shared with
 * `PolicyPage`: the live-preview iframe reads `posts.getBySlugPreview` with
 * the editor's own token (so a never-published post still resolves there),
 * while every other request reads the published-only `posts.getBySlug` and
 * 404s on a miss. The `<meta name="vex-session">` hint lets
 * `components/providers/convex.tsx`'s `hasSessionHint()` see, synchronously
 * at hydration, that the iframe's Convex socket should start paused for auth.
 */
export default async function PostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const { initialData, draftMode } = await loadDocumentBySlug({
    previewQuery: api.posts.getBySlugPreview,
    publishedQuery: api.posts.getBySlug,
    slug,
  })

  return (
    <>
      {draftMode && <meta content="1" name="vex-session" />}
      <PostContent draftMode={draftMode} initialData={initialData} slug={slug} />
    </>
  )
}
