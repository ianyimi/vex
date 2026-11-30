"use client"

import { api } from "@convex/_generated/api"

import type { Policy } from "~/vex.types"

import { Container } from "~/components/Container"
import { LiveDocumentBySlug } from "~/components/LiveDocumentBySlug"
import { RichTextContent } from "~/components/RichTextContent"
import { formatPolicyDate } from "~/lib/formatPolicyDate"

export interface PolicyContentProps {
  /** True when `PolicyPage` server-rendered this document through `policies.getBySlugPreview` — see `LiveDocumentBySlug`'s own `draftMode` prop. */
  draftMode?: boolean
  /** Server-fetched `policies.getBySlug`/`policies.getBySlugPreview` result, hydrated as the query's initial data. */
  initialData: Policy[]
  /** URL slug to render (one of `POLICY_SLUGS`). */
  slug: string
}

/**
 * Renders one policy's title, "Last updated" date and richtext `body`,
 * live-preview aware, via `LiveDocumentBySlug`.
 */
export function PolicyContent({ initialData, slug, draftMode }: PolicyContentProps) {
  return (
    <LiveDocumentBySlug
      collectionSlug="policies"
      draftMode={draftMode}
      initialData={initialData}
      previewQuery={api.policies.getBySlugPreview}
      publishedQuery={api.policies.getBySlug}
      slug={slug}
    >
      {(policy) => (
        <Container className="py-16">
          <h1 className="text-4xl font-semibold tracking-tight">{policy.title}</h1>
          <p className="text-muted-foreground mt-2 text-sm">Last updated {formatPolicyDate(policy.lastUpdated)}</p>
          <RichTextContent className="prose mt-8 max-w-[46rem]" content={policy.body} />
        </Container>
      )}
    </LiveDocumentBySlug>
  )
}
