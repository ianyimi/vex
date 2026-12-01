"use client"

import { ScrollSection } from "@vexcms/react"
import { useRouter } from "next/navigation"

import type { Policy } from "~/vex.types"

import { RichTextContent } from "~/components/RichTextContent"
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog"
import { formatPolicyDate } from "~/lib/formatPolicyDate"

export interface PolicyModalProps {
  policy: Pick<Policy, "body" | "lastUpdated" | "slug" | "title">
}

/**
 * One policy, opened as a modal over whichever page triggered the soft
 * navigation (the footer links, or an internal richtext link to `/terms`
 * etc.). Same shape as `@auth/(.)auth/[pathname]/view.tsx`: `router.back()`
 * on close, no in-flow wrapper (the Dialog portals into `<body>`).
 *
 * The body scrolls inside a bounded `ScrollSection` rather than growing the dialog
 * with the document: `DialogContent` keeps a fixed max width and the policy
 * text — the longest richtext document on the site — scrolls inside its own
 * bounded-height container.
 *
 * "Open as page" is a plain `<a>`, not `next/link`: a full load of the same URL
 * skips the intercepting route and renders the standalone page, which a
 * client-side navigation would turn straight back into this modal.
 */
export function PolicyModal({ policy }: PolicyModalProps) {
  const router = useRouter()

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          router.back()
        }
      }}
      open
    >
      <DialogContent aria-describedby={undefined} className="sm:max-w-2xl">
        <DialogTitle>{policy.title}</DialogTitle>
        <ScrollSection maxHeight="min(32rem, 70vh)">
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <p className="text-muted-foreground">Last updated {formatPolicyDate(policy.lastUpdated)}</p>
            <a className="text-primary underline underline-offset-4" href={`/${policy.slug}`}>
              Open as page
            </a>
          </div>
          <RichTextContent className="prose mt-4 max-w-none" content={policy.body} />
        </ScrollSection>
      </DialogContent>
    </Dialog>
  )
}
