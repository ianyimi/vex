"use client"

import { api } from "@convex/_generated/api"
import { RichText } from "@vexcms/richtext-plate/render"

import type { Post } from "~/vex.types"

import { Container } from "~/components/Container"
import { LiveDocumentBySlug } from "~/components/LiveDocumentBySlug"

export interface PostContentProps {
  /** True when `page.tsx` server-rendered this post through `posts.getBySlugPreview` — see `LiveDocumentBySlug`'s own `draftMode` prop. */
  draftMode?: boolean
  /** Server-fetched `posts.getBySlug`/`posts.getBySlugPreview` result, hydrated as the query's initial data. */
  initialData: Post[]
  /** URL slug to render. */
  slug: string
}

/**
 * Renders one post's title and richtext `body`, live-preview aware, via
 * `LiveDocumentBySlug`.
 */
export function PostContent({ initialData, slug, draftMode }: PostContentProps) {
  return (
    <LiveDocumentBySlug
      collectionSlug="posts"
      draftMode={draftMode}
      initialData={initialData}
      previewQuery={api.posts.getBySlugPreview}
      publishedQuery={api.posts.getBySlug}
      slug={slug}
    >
      {(post) => (
        <Container className="py-16">
          <h1 className="text-4xl font-semibold tracking-tight">{post.title}</h1>
          <RichText className="prose mt-8 max-w-[46rem]" content={post.body ?? []} />
        </Container>
      )}
    </LiveDocumentBySlug>
  )
}
