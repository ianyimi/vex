"use client"

import type { MouseEvent } from "react"
import { useRouter } from "next/navigation"

import type { RichTextDocument } from "@vexcms/core"
import { RichText } from "@vexcms/richtext-plate/render"

import { cn } from "~/lib/utils"

export interface RichTextContentProps {
  /** The richtext document to render; `undefined` renders nothing. */
  content: RichTextDocument | undefined
  /** Extra classes for the wrapper div. */
  className?: string
}

function resolveSameOriginAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) {
    return null
  }
  const anchor = target.closest("a")
  if (!anchor || (anchor.target && anchor.target !== "_self")) {
    return null
  }
  const href = anchor.getAttribute("href")
  if (!href || href.startsWith("#")) {
    return null
  }
  const url = new URL(anchor.href, window.location.href)
  return url.origin === window.location.origin ? anchor : null
}

/**
 * Renders a {@link RichTextDocument} through `RichText`
 * (`@vexcms/richtext-plate/render`) and soft-navigates same-origin link
 * clicks instead of letting the browser hard-navigate `RichText`'s plain
 * `<a href>` output.
 *
 * A click is delegated to `router.push` only when it's an unmodified
 * left click (no Ctrl/Meta/Shift/Alt, `button === 0`) on an `<a>` with no
 * `target` (or `target="_self"`), a non-hash `href`, and the same origin as
 * the current page. Every other click — a modified click, a `target="_blank"`
 * link, an external link, or a hash-only link — passes through to the
 * browser unchanged.
 *
 * @param props.content - The document to render.
 * @param props.className - Extra classes for the wrapper div.
 */
export function RichTextContent(props: RichTextContentProps) {
  const router = useRouter()

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const isPlainLeftClick =
      event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    if (event.defaultPrevented || !isPlainLeftClick) {
      return
    }
    const anchor = resolveSameOriginAnchor(event.target)
    if (!anchor) {
      return
    }
    event.preventDefault()
    const url = new URL(anchor.href, window.location.href)
    router.push(`${url.pathname}${url.search}${url.hash}`)
  }

  return (
    // Delegates clicks from the rendered links, which already handle Enter natively.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className={cn(props.className)} onClick={handleClick}>
      <RichText content={props.content ?? []} />
    </div>
  )
}
