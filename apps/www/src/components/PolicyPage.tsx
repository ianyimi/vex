import { api } from "@convex/_generated/api"

import type { PolicySlug } from "~/db/constants"

import { PolicyContent } from "~/components/PolicyContent"
import { loadDocumentBySlug } from "~/lib/loadDocumentBySlug"

export interface PolicyPageProps {
  slug: PolicySlug
}

/**
 * One public policy, resolved by its fixed slug, through the same
 * `loadDocumentBySlug` Draft Mode contract as `posts/[slug]/page.tsx`.
 */
export async function PolicyPage({ slug }: PolicyPageProps) {
  const { initialData, draftMode } = await loadDocumentBySlug({
    previewQuery: api.policies.getBySlugPreview,
    publishedQuery: api.policies.getBySlug,
    slug,
  })

  return (
    <>
      {draftMode && <meta content="1" name="vex-session" />}
      <PolicyContent draftMode={draftMode} initialData={initialData} slug={slug} />
    </>
  )
}
