---
status: draft
spec_id: 2026-11-29-legal-pages-founding-services
touches:
  - apps/www/src/**
  - apps/www/convex/seed.ts
  - apps/www/convex/seed.test.ts
  - apps/www/convex/policies.ts
  - apps/www/convex/getBySlugPreview.test.ts
  - apps/www/convex/vex.schema.ts
  - apps/www/e2e/routes.data.js
  - packages/create-vexcms/templates/marketing-site/**
  - README.md
  - .agent/docs/product/launch-coordination.md
  - .agent/docs/product/launch-cross-spec-decisions.md
  - .agent/docs/product/v0.1.0-final-sprint.md
  - .agent/docs/specs/2026-11-06-public-presence/public-copy.md
  - .agent/docs/specs/2026-08-31-wp2-cli-templates/spec.md
  - .agent/docs/harness-changelog.md
prompt_version: 1
---

# 2026-11-29-legal-pages-founding-services — Spec

## Overview

LEGAL (`v0.1.0-final-sprint.md` § 4). Paddle approves an account and domain only once the seller's
terms, refund policy and privacy notice are live. Each must carry Paddle's minimums: the
merchant-of-record disclosure, the legal entity name, a refund window of 14–90 days with no
"all sales final", and Paddle named as a recipient. This spec adds those three documents to
`apps/www` as a `policies` collection that opens in a modal. It makes FAQ answers richtext so they
can link, and seeds the `/founding` and `/services` pages. It also ports the richtext FAQ to the
`marketing-site` template and records the decisions that PAY, NOTIFY and the phase-E deploy
inherit.

Sources (fetched 2026-11-29): Paddle's draft-seller-policies skill
(developer.paddle.com/embedded-billing-partner-skills/.well-known/skills/draft-seller-policies/SKILL.md),
Paddle Domain Review (paddle.com/help/start/account-verification/what-is-domain-verification),
Paddle buyer terms (paddle.com/legal/checkout-buyer-terms). The minimum-seller-terms page
(developer.paddle.com/partners/embed-billing/seller-go-live/minimum-seller-terms) is
partner-gated and wasn't readable.

## Design Decisions

1. **Policies are a `policies` collection that mirrors `posts`.** Fields: `title`, `slug`,
   `lastUpdated` (date) and a richtext `body`, with drafts, autosave and live preview. It's seeded
   with three documents (`terms`, `refunds`, `privacy`). Why: these are long documents an editor
   maintains, and `posts` is the existing slug-plus-richtext precedent. `siteSettings` fields
   (the alternative) give no per-document drafts or preview.
2. **The three policies are served at `/terms`, `/refunds` and `/privacy`, and open as a modal on
   soft navigation.** A `@policy` parallel slot with `(.)terms`, `(.)refunds` and `(.)privacy`
   intercepting routes mirrors `@auth`. The Dialog closes with `router.back()`. A direct load or
   refresh renders the full page through `(frontend)/(site)/<slug>/page.tsx`. Why: Paddle requires
   public URLs that return 200 without a login, and the developer wants the documents readable in
   a scrollable modal.
3. **Internal links inside richtext soft-navigate.** `RichTextContent` (www) wraps `RichText` and
   delegates clicks on same-origin `<a>` elements to `router.push`. Modified clicks, `target`
   links, external origins and hash-only links pass through. Why: `RichText` renders plain
   `<a href>`, so a `/terms` link inside an FAQ answer or a policy would hard-navigate and skip
   the modal.
4. **FAQ `answer` becomes `richtext({ required: true })`** in www and in the `marketing-site`
   template. Why: the developer chose richtext over autolinking or a `links` field, so editors
   write links inline. It fixes LI-13's literal URLs too.
5. **Migration: empty the `pages` table, push, then `seed:reinit`.** Convex refuses a push while
   rows fail the schema, and every `pages` row is seed-owned (P-021). On dev this runs inside
   Step 3, before the FAQ config edit, so the running `vex dev` pushes cleanly. On prod it becomes
   a phase-E human step before the deploy (final sprint § 7). `vex_versions.snapshot` is
   `v.any()`, so history rows don't block the push. Why: one deploy instead of
   widen-migrate-narrow; prod is pre-launch.
6. **The old `privacy` page row is gone.** The seed stops writing it, and the Step 3 wipe removes
   it from dev. Prod loses it in the phase-E wipe. The static `/privacy` route would shadow
   `[slug]` either way.
7. **Legal entity: `VexCMS LLC`** (developer, 2026-11-29; replaces "UIFoundry LLC until the
   rename"), held in one seed constant (`LEGAL_ENTITY_NAME`) with the registered agent address
   (`LEGAL_ENTITY_ADDRESS`). The pages name the post-rename entity now, so nothing changes when the
   rename lands. Consequence: the LLC-2 rename must be confirmed by the state, and Paddle's name of
   record updated, before the domain goes to Paddle's review, which checks this name.
8. **Governing law: California, venue Sacramento County.** The buyer's mandatory consumer
   protections stay in force. Marked for the lawyer.
9. **Effective date: "Last updated" only.** `lastUpdated` on each policy (the `POLICIES_LAST_UPDATED`
   seed constant) is the date the text last changed. Changes apply when posted; there's no email
   announcement.
10. **Listing consent.** Founding members are listed publicly only after opting in after checkout.
    They choose a display name, never the billing or legal name. They opt out by emailing
    business@, which removes them at the next README update, and a refund removes them too. LEGAL
    states this on `/founding`, in the terms and in the privacy notice; PAY builds the opt-in.
11. **The privacy notice adds:**
    - Paddle as merchant of record and an independent controller for checkout data. We receive
      only email, name, country, and Paddle's customer and transaction ids.
    - Paddle.js, which loads only when a checkout opens and may set cookies for checkout and
      fraud prevention. No cookie names are given, because Paddle doesn't publish them; the notice
      links Paddle's privacy policy instead.
    - The opt-in Founding members listing.
    - TEL's indefinite retention until a deletion request, and that the receiver's edge rate
      limit sees IP addresses but doesn't store them.
    - The full GDPR rights, a response within one month, the right to complain, and the transfer
      basis (US processing).
    - The controller's name and registered address.
    - The processors: Vercel, Convex, Buttondown, Google Workspace for email, Paddle, and Stripe
      for services invoices.

    Discord isn't named, because NOTIFY must send it no personal data (only the event type,
    amount and a dashboard link). That constraint is recorded for NOTIFY.
12. **Contacts.** Terms and refunds: support@. `/founding` and listing opt-outs: business@.
    Privacy and accessibility: hello@ (unchanged). `/services`: agency@. security@ stays in
    `SECURITY.md`. Refund requests go to paddle.net, with support@ as the fallback. support@,
    agency@ and business@ must deliver before prod (final sprint § 5; business@ is added there).
13. **`/services` publishes** the fixed build package with its price and hour cap, the hourly rate
    range for work beyond the cap, 50% at signing and 50% on delivery, and the 10-business-day
    sign-off. It also says that services are invoiced directly by the LLC through Stripe, are not
    sold through Paddle, aren't covered by Paddle's terms, and are governed by the signed
    agreement. Inquiries go through a `mailto:agency@vexcms.dev` CTA, so there's no form, storage
    or spam handling. Why: Paddle's AUP excludes human services, and Paddle's domain review flags
    unrelated products sold elsewhere on the domain.
14. **`/founding` ships without a buy button.** PAY adds the checkout CTA. The page carries the
    price, coverage, the ramp, the seat cap, "today vs. later", the terms and listing consent.
    Why: Paddle's review wants pricing and deliverables visible.
15. **Placement.** `/founding` and `/services` are linked from README `## Sponsors`, the home "What
    does it cost?" answer and the footer. They never appear in the header nav or the docs.
    Deviation from the prompt's "only" (developer, 2026-11-29): the footer links them too. D5-13
    bars only the nav and the docs.
16. **Footer order:** … Licence, Terms, Refunds, Privacy, Accessibility, Founding, Services,
    Convex, Convex docs.
17. **Lawyer-review clauses** each carry a `// LAWYER REVIEW: <clause>` comment directly above
    them in `seed.ts`:
    - the pre-order, "Pro is coming in 2027" and the 2027-12-31 refund;
    - "lifetime" and the licence scope;
    - "back the project" and not an investment;
    - listing consent;
    - governing law and venue;
    - the warranty disclaimer and liability cap;
    - the services payment and auto-acceptance wording.

    Their wording ships now and the review edits it later; the tag doesn't wait for the review
    (D11-7).
18. **No prices or terms wording outside `apps/www/convex/seed.ts`.** This spec gives the
    structure and cites business-plan sections; Step 5's content blocks are outlines, not code.
    Deviation from code-rules.md ("full code for new content"): the spec is a tracked public file.
19. **Mirrored systems.**
    - `policies` collection, queries and `PolicyContent` → `posts` collection, `convex/posts.ts`
      and `PostContent`.
    - `@policy` slot → `@auth`.
    - `PolicyModal` → `@auth/(.)auth/[pathname]/view.tsx` (Dialog, `router.back()`), plus P-029's
      max-height with internal scroll.
    - Policy metadata → `generatePostMetadata`.
    - Seeding → the existing per-document locate/patch blocks in `runSeed`.
    - Template port → the template-sync skill.
20. **Zero layout shift.** Full policy pages SSR their document (`vex.query` → `initialData`), as
    `PostPage` does. The modal's intercepted route fetches on the server and portals over a page
    that has already settled, so it reserves no space and moves nothing.

## Out of Scope

- The PAY checkout, its success page and the opt-in UI (PAY builds them to match Decision 10).
- NOTIFY, and posting anything to Discord.
- CSP changes for Paddle.js (PAY's).
- Real README Founding-member entries.
- Porting the policies or business pages to `apps/test` or a template. Only the richtext FAQ
  block is ported.
- Creating the support@, agency@ and business@ groups (developer, final sprint § 5).
- The lawyer review itself, and editing clauses after it.
- The LLC rename and the Paddle account work.

## Implementation
### Step 1 — Board rows and locks [agent]

- [ ] Add a LEGAL row to the session table in `.agent/docs/product/launch-coordination.md`
- [ ] Add a `### LEGAL — legal pages, /founding, /services` status table (LEGAL-0 … LEGAL-8) after `### PM`
- [ ] Rename the `apps/www/e2e/routes.ts` lock row to `apps/www/e2e/routes.data.js` (the route list moved; `routes.ts` re-exports it)

#### .agent/docs/product/launch-coordination.md

Two edits; everything not shown is unchanged.

**1 — session table.** Append after the `SK` row:

```markdown
| LEGAL   | `.agent/docs/specs/2026-11-29-legal-pages-founding-services/` | LEGAL-*       |
```

**2 — status table.** Insert after the `### PM — package-manager support` table, before `## Human queue`:

```markdown
### LEGAL — legal pages, /founding, /services

Agent-implemented (developer, 2026-11-29). Spec `2026-11-29-legal-pages-founding-services/`.
Prices and terms wording live only in `apps/www/convex/seed.ts` (read from the git-ignored business
plan); never in this board.

| Row     | Step                                                     | Waits for                                  | Status | Notes |
| ------- | -------------------------------------------------------- | ------------------------------------------ | ------ | ----- |
| LEGAL-0 | Interview + spec                                         | —                                          | done   | |
| LEGAL-1 | Board rows + locks                                       | LEGAL-0                                    | todo   | |
| LEGAL-2 | `richTextNodes` + `RichTextContent`                      | LEGAL-1                                    | todo   | |
| LEGAL-3 | FAQ `answer` → richtext (www) + dev `pages` wipe/reinit  | LEGAL-2; `seed.ts` lock                    | todo   | |
| LEGAL-4 | `policies` collection, queries, routes, `@policy` modal | LEGAL-2; `layout.tsx` + `routes.data.js` locks | todo | |
| LEGAL-5 | Seed: policies, /founding, /services, cost FAQ, footer   | LEGAL-3, LEGAL-4; `seed.ts` lock           | todo   | |
| LEGAL-6 | Template port: richtext FAQ (`marketing-site`)           | LEGAL-3                                    | todo   | |
| LEGAL-7 | README, final sprint, cross-spec decisions, public-copy  | LEGAL-5                                    | todo   | |
| LEGAL-8 | Live verification on :3030                               | LEGAL-5                                    | todo   | |
```

Verify: `rg -n "LEGAL-8" .agent/docs/product/launch-coordination.md` prints the row.

### Step 2 — Richtext node builders and `RichTextContent` [agent]
Why: seed content and FAQ defaults need a readable way to write Plate nodes (paragraphs, headings,
bullet items, links). Internal links inside richtext must soft-navigate so `/terms`, `/refunds`
and `/privacy` open in the modal.
Verify: `pnpm --filter www test -- richTextNodes RichTextContent` green; `pnpm --filter www typecheck`.
- [ ] `apps/www/src/lib/richTextNodes.ts` + `richTextNodes.test.tsx`
- [ ] `apps/www/src/components/RichTextContent.tsx` + `RichTextContent.test.tsx`

#### apps/www/src/lib/richTextNodes.ts

```ts
import type { RichTextElement } from "@vexcms/core"

/**
 * One inline child accepted by {@link paragraph} and {@link bulletItem} — a
 * plain string becomes a `{ text }` leaf, and a {@link link} node is passed
 * through as-is so a paragraph can mix prose with links.
 */
export type RichTextInline = string | RichTextElement

function toInlineChild(child: RichTextInline): RichTextElement["children"][number] {
  return typeof child === "string" ? { text: child } : child
}

/**
 * Builds a Plate paragraph node (`{ type: "p", children }`) from a mix of
 * plain strings and {@link link} nodes.
 *
 * @param children - Inline content; each string becomes a `{ text }` leaf.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 * @example
 * ```ts
 * paragraph("See the ", link({ url: "/terms", text: "terms" }), ".")
 * ```
 */
export function paragraph(...children: RichTextInline[]): RichTextElement {
  return { type: "p", children: children.map(toInlineChild) }
}

/**
 * Builds a Plate heading node (`h2` or `h3`).
 *
 * @param props.level - `2` or `3`, selecting the rendered heading tag.
 * @param props.text - The heading's plain-text content.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 */
export function heading(props: { level: 2 | 3; text: string }): RichTextElement {
  return { type: `h${props.level}`, children: [{ text: props.text }] }
}

/**
 * Builds one item of a bulleted (disc) list, in Plate's indent-list shape —
 * a paragraph node carrying `indent`/`listStyleType` rather than a nested
 * `ul`/`li` tree. `RichText` (`@vexcms/richtext-plate/render`) renders each
 * one as its own `<ul><li>`.
 *
 * @param children - Inline content; each string becomes a `{ text }` leaf.
 * @returns A `RichTextElement` suitable as a top-level item of a
 *   {@link RichTextDocument}.
 */
export function bulletItem(...children: RichTextInline[]): RichTextElement {
  return { type: "p", indent: 1, listStyleType: "disc", children: children.map(toInlineChild) }
}

/**
 * Builds a Plate link node (`{ type: "a", url, children: [{ text }] }`), for
 * use as a {@link paragraph} child.
 *
 * @param props.url - The link's `href`.
 * @param props.text - The link's visible text.
 * @returns A `RichTextElement` of type `"a"`.
 */
export function link(props: { url: string; text: string }): RichTextElement {
  return { type: "a", url: props.url, children: [{ text: props.text }] }
}
```

#### apps/www/src/lib/richTextNodes.test.tsx

```tsx
import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { RichText } from "@vexcms/richtext-plate/render"

import { bulletItem, heading, link, paragraph } from "./richTextNodes"

afterEach(cleanup)

describe("richTextNodes", () => {
  it("paragraph wraps strings and link nodes as a 'p' node's children", () => {
    expect(paragraph("See the ", link({ url: "/terms", text: "terms" }), ".")).toEqual({
      type: "p",
      children: [
        { text: "See the " },
        { type: "a", url: "/terms", children: [{ text: "terms" }] },
        { text: "." },
      ],
    })
  })

  it("heading picks the h2/h3 type from level", () => {
    expect(heading({ level: 2, text: "Refunds" })).toEqual({
      type: "h2",
      children: [{ text: "Refunds" }],
    })
    expect(heading({ level: 3, text: "Scope" })).toEqual({
      type: "h3",
      children: [{ text: "Scope" }],
    })
  })

  it("bulletItem produces a Plate indent-list paragraph", () => {
    expect(bulletItem("First bullet")).toEqual({
      type: "p",
      indent: 1,
      listStyleType: "disc",
      children: [{ text: "First bullet" }],
    })
  })

  it("link produces an 'a' node with a single text leaf", () => {
    expect(link({ url: "/refunds", text: "refund policy" })).toEqual({
      type: "a",
      url: "/refunds",
      children: [{ text: "refund policy" }],
    })
  })

  it("renders a document built from the builders as semantic HTML", () => {
    const document = [
      heading({ level: 2, text: "Refunds" }),
      paragraph("See the ", link({ url: "/terms", text: "terms" }), " page."),
      bulletItem("First bullet"),
      bulletItem("Second bullet"),
    ]

    const { container } = render(<RichText content={document} />)

    expect(container.querySelector("h2")?.textContent).toBe("Refunds")

    const anchor = container.querySelector("a")
    expect(anchor?.getAttribute("href")).toBe("/terms")
    expect(anchor?.textContent).toBe("terms")

    const items = [...container.querySelectorAll("ul li")].map((li) => li.textContent)
    expect(items).toEqual(["First bullet", "Second bullet"])
  })
})
```

#### apps/www/src/components/RichTextContent.tsx

`resolveSameOriginAnchor` walks up from the click target rather than reading
`event.target` directly, because a click inside a link's text still targets
the inline text node's parent element, not the `<a>` itself.

```tsx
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
  if (!(target instanceof Element)) return null
  const anchor = target.closest("a")
  if (!anchor) return null
  if (anchor.target && anchor.target !== "_self") return null
  const href = anchor.getAttribute("href")
  if (!href || href.startsWith("#")) return null
  const url = new URL(anchor.href, window.location.href)
  if (url.origin !== window.location.origin) return null
  return anchor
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
    if (event.defaultPrevented) return
    if (event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = resolveSameOriginAnchor(event.target)
    if (!anchor) return
    event.preventDefault()
    const url = new URL(anchor.href, window.location.href)
    router.push(`${url.pathname}${url.search}${url.hash}`)
  }

  return (
    <div className={cn(props.className)} onClick={handleClick}>
      <RichText content={props.content ?? []} />
    </div>
  )
}
```

#### apps/www/src/components/RichTextContent.test.tsx

```tsx
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { RichTextContent } from "./RichTextContent"

const push = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}))

afterEach(() => {
  cleanup()
  push.mockClear()
})

const DOCUMENT = [
  {
    type: "p",
    children: [
      { text: "See the " },
      { type: "a", url: "/terms", children: [{ text: "terms" }] },
      { text: " and " },
      {
        type: "a",
        url: "https://example.com/docs",
        children: [{ text: "external docs" }],
      },
      { text: " or " },
      { type: "a", url: "#section", children: [{ text: "this section" }] },
      { text: " or " },
      {
        type: "a",
        url: "/founding",
        target: "_blank",
        children: [{ text: "founding" }],
      },
      { text: "." },
    ],
  },
]

describe("RichTextContent", () => {
  it("soft-navigates an unmodified left click on a same-origin link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "terms" })
    const event = fireEvent.click(anchor, { button: 0 })

    expect(event).toBe(false)
    expect(push).toHaveBeenCalledOnce()
    expect(push).toHaveBeenCalledWith("/terms")
  })

  it("does not navigate a Ctrl-clicked same-origin link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "terms" })
    const event = fireEvent.click(anchor, { button: 0, ctrlKey: true })

    expect(event).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it("does not navigate a Meta-clicked same-origin link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "terms" })
    fireEvent.click(anchor, { button: 0, metaKey: true })

    expect(push).not.toHaveBeenCalled()
  })

  it("does not navigate a target=_blank link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "founding" })
    const event = fireEvent.click(anchor, { button: 0 })

    expect(event).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it("does not navigate an external-origin link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "external docs" })
    const event = fireEvent.click(anchor, { button: 0 })

    expect(event).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it("does not navigate a hash-only link", () => {
    render(<RichTextContent content={DOCUMENT} />)

    const anchor = screen.getByRole("link", { name: "this section" })
    const event = fireEvent.click(anchor, { button: 0 })

    expect(event).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it("renders nothing for undefined content", () => {
    const { container } = render(<RichTextContent content={undefined} />)
    expect(container.querySelector("a, p")).toBeNull()
  })
})
```

`fireEvent.click` returns `false` when the event's default was prevented
(`dispatchEvent`'s return value) and `true` otherwise — the assertions above
confirm `preventDefault` ran only on the soft-navigated case, not just that
`push` wasn't called.

Verify: `pnpm --filter www test -- richTextNodes RichTextContent`;
`pnpm --filter www typecheck`.

### Step 3 — FAQ answers become richtext (www) [agent]

- [ ] Confirm `pnpm --filter www exec convex import --help` supports `--table <t> --replace` and an empty JSONL file
- [ ] `printf '' > /tmp/empty.jsonl && pnpm --filter www exec convex import --table pages --replace -y /tmp/empty.jsonl`
- [ ] `apps/www/src/vexcms/blocks/FAQ/config.ts` — `answer: richtext({ required: true })`, defaults through `paragraph(...)`
- [ ] `apps/www/src/vexcms/blocks/FAQ/index.tsx` — renders `<RichTextContent content={faq.answer} />`
- [ ] Let the running `vex dev` watcher regenerate `apps/www/convex/vex.schema.ts` and `apps/www/src/vex.types.ts`, and push (do not start it — P-024)
- [ ] `apps/www/convex/seed.ts` — every existing FAQ answer (home, privacy page, accessibility page) through `paragraph`/`link`, same words except the accessibility contact line
- [ ] Confirm no test builds FAQ data with string answers (none found as of this step)
- [ ] `pnpm --filter www seed:reinit`

Why this order: Convex refuses to push while existing `pages` rows fail the new
schema (`answer: v.string()` → `answer: v.array(v.any())`), and every `pages`
row is seed-owned (P-021, Decision 5). Emptying the table first lets the
watcher's next push succeed with zero rows to validate; `seed:reinit` then
repopulates every page, including the two FAQ-bearing ones, through the new
richtext answers. `/`, `/accessibility` and `/privacy` 404 between the empty
import and `seed:reinit` — a few seconds on dev, nobody but the developer
is served.

**`vex generate` vs the watcher.** `generateCommand` (`packages/cli/src/commands/generate.ts`)
calls only `writeVexTypes`, so `pnpm --filter www exec vex generate` refreshes
`src/vex.types.ts` alone. `convex/vex.schema.ts` is written by
`writeSchemaAndTypes` (`packages/cli/src/lib/generateSchema.ts`), which only
`vex dev`'s watch loop calls, and which also deploys the schema. There is no
file-only path that regenerates `vex.schema.ts`: the developer's running
`vex dev` watcher is the only thing that can push the FAQ validator change, so
this step never runs `vex generate` for the schema and never starts a second
`vex dev` (P-024).

**Other tables referencing `pages` rows.** `apps/www/src/vexcms/collections/testimonials.ts`
is the only collection with `relationship()` fields, both targeting `users`
and `images`, never `pages` — the wipe orphans nothing there. `vex_versions`
(`apps/www/convex/vex.schema.ts:765`) holds `documentId: v.string()` (a plain
string, not a Convex id reference) for every collection's draft/autosave
history, including past `pages` versions; `--table pages --replace` only
touches the `pages` table, so old `pages` version rows survive the wipe
pointing at document ids that no longer exist. `vex_versions.snapshot` is
`v.any()` (Decision 5), so these orphaned rows never fail validation — they
just sit unreachable until Convex's own history pruning or a future cleanup;
nothing in this step or the app code queries a version row by id without also
re-checking the live document.

**Existing test search.** `grep -rn "answer\s*:" apps/www/src apps/www/convex apps/www/e2e`
and `grep -rln "faq|Faq|FAQ" apps/www/src apps/www/convex apps/www/e2e --include="*.test.ts" --include="*.test.tsx"`
both come back empty outside `FAQ/config.ts`, `vex.types.ts` and `vex.schema.ts`
themselves — no test in the repo builds FAQ item data today, so there is
nothing to update in this step beyond the generated files above.

#### apps/www/src/vexcms/blocks/FAQ/config.ts

2 edits; everything else in the file (the `heading`/`subheading`/`supportLink`
fields, the `admin` block) is unchanged.

**1 — import.** Add `richtext` beside the other field builders.

```ts
import { array, defineBlock, group, richtext, text } from "@vexcms/core"

import { paragraph } from "~/lib/richTextNodes"

import { BLOCK_SLUG_FAQ } from "../constants"
```

**2 — the `answer` field and `items`'s `defaultValue`.** `answer` moves from
`text()` to `richtext()`, required, and every default's `answer` string
becomes a one-paragraph `RichTextDocument` through `paragraph(...)` (`~/lib/richTextNodes`,
Step 2) — same words, `~/lib/*` imports already resolve inside block configs
(`apps/www/src/vexcms/collections/pages.ts` imports `~/lib/resolvePagePath` the
same way).

```ts
    items: array({
      label: "FAQ Items",
      required: true,
      items: group({
        label: "Question",
        fields: {
          question: text({ label: "Question", required: true }),
          answer: richtext({ label: "Answer", required: true }),
        },
      }),
      defaultValue: [
        {
          question: "What is Vex CMS?",
          answer: [
            paragraph(
              "Vex CMS is a headless content management system built on Convex. It provides real-time data, type-safe schemas, database-driven theming, role-based access control, and a full admin panel — all configured in TypeScript. Live preview ships today; versioning and drafts are in progress — see the roadmap."
            ),
          ],
        },
        {
          question: "How is Vex different from other headless CMS platforms?",
          answer: [
            paragraph(
              "Unlike traditional headless CMS platforms that use REST or GraphQL APIs, Vex is powered by Convex's real-time database. This means content updates are instant across all clients, with no polling or webhooks needed. Your schema is defined in code, giving you full type safety from database to frontend."
            ),
          ],
        },
        {
          question: "Do I need to know Convex to use Vex CMS?",
          answer: [
            paragraph(
              "Basic familiarity with Convex helps, but Vex handles most of the complexity for you. The CLI generates your Convex schema, queries, and types automatically from your collection definitions. You just define your fields and Vex does the rest."
            ),
          ],
        },
        {
          question: "Can I use Vex with any frontend framework?",
          answer: [
            paragraph(
              "Vex CMS is framework-agnostic at the data layer — any app that can use Convex can use Vex. The admin panel and UI components are built for Next.js, but the core package and generated queries work with any Convex-compatible frontend."
            ),
          ],
        },
        {
          question: "Is Vex CMS free?",
          answer: [
            paragraph(
              "Yes. You only pay for your Convex usage, which has a free tier. Paid add-ons may come later, as separate packages. The core stays Apache-2.0, and nothing free becomes paid."
            ),
          ],
        },
        {
          question: "How do I get started?",
          answer: [
            paragraph(
              "Run `npx create-vexcms@alpha` to scaffold a new project with Vex CMS pre-configured. The CLI sets up your Next.js app, Convex backend, authentication, and admin panel in under a minute."
            ),
          ],
        },
      ],
    }),
```

#### apps/www/src/vexcms/blocks/FAQ/index.tsx

2 edits. The `AccordionItem` `key`/`value` already derive from `faq.question`
and `index` (`key={`${faq.question}-${index}`}`), never `faq.answer`, so no
change is needed there.

**1 — import.** Add `RichTextContent`.

```tsx
import { Container } from "~/components/Container"
import { RichTextContent } from "~/components/RichTextContent"
```

**2 — `AccordionContent` body.** Replace the literal `{faq.answer}` text node;
move the prose typography classes onto `RichTextContent`, keep the padding on
`AccordionContent`.

```tsx
                <AccordionContent className="max-w-[68ch] pt-3 pb-[18px]">
                  <RichTextContent
                    className="text-[15px] leading-[1.65] text-muted-foreground"
                    content={faq.answer}
                  />
                </AccordionContent>
```

#### apps/www/convex/vex.schema.ts

Regenerated by the running `vex dev` watcher (not shown as a manual edit —
regenerated files are never hand-edited, P-021's precedent). Expected diff,
confirmed against the existing `body: v.optional(v.array(v.any()))` pattern
for the (non-required) richtext field on `posts` (`apps/www/convex/vex.schema.ts:214`)
and `richTextFieldToValidator`'s required-field output (`packages/core/src/fields/richtext`):
the `faq` block's `items` object's `answer` validator changes from
`v.string()` to `v.array(v.any())` (no `v.optional` — `required: true`).

```ts
        v.object({
          blockType: v.literal("faq"),
          blockName: v.optional(v.string()),
          id: v.string(),
          heading: v.string(),
          subheading: v.optional(v.string()),
          supportLink: v.optional(v.string()),
          items: v.array(
            v.object({ id: v.optional(v.string()), question: v.string(), answer: v.array(v.any()) })
          ),
        }),
```

#### apps/www/src/vex.types.ts

Regenerated by the same watcher run. `RichTextDocument` is already imported
in this file's header (`apps/www/src/vex.types.ts:11`, pulled in by `posts`'s
`body?: RichTextDocument`), so the import line is unchanged. Expected diff:
`FaqBlock["items"][number]["answer"]` changes from `string` to
`RichTextDocument` (non-optional, matching `required: true`).

```ts
export type FaqBlock = {
  blockType: "faq"
  blockName?: string
  id: string
  heading: string
  subheading?: string
  supportLink?: string
  items: { id?: string; question: string; answer: RichTextDocument }[]
}
```

#### apps/www/convex/seed.ts

4 edits. Everything else in the file — every other block, the three pages'
non-FAQ sections, the `patch`/`init` branches around each page doc — is
unchanged.

**1 — import.** Add `link` and `paragraph` (`~/lib/richTextNodes`, Step 2),
alongside the other `~/`-aliased imports, before `~/vex.config.server`.

```ts
} from "~/db/constants";
import { link, paragraph } from "~/lib/richTextNodes";
import config from "~/vex.config.server";
```

**2 — `home-faq` block's `items` array** (`apps/www/convex/seed.ts:990-1036`).
All 9 answers are plain text with no embedded URL — each converts
mechanically, same words, no other change: `answer: "…"` becomes
`answer: [paragraph("…")]`, for every question: "What is VexCMS?", "How is
this different from other headless CMS platforms?", "Does it generate my
queries?", "I already use Payload. Why would I switch?", "Do I need to know
Convex?", "Is it production ready?", "Which frameworks does it support?",
"What does it cost?" (its `/founding`/`/services` links land in Step 5, not
here), and "Who builds VexCMS?".

**3 — `privacy-faq` block's `items` array** (`apps/www/convex/seed.ts:1687-1732`).
Still converted here even though Step 5 removes this page doc from the seed
entirely, so the seed type-checks between steps (every `answer` must be a
`RichTextDocument` the moment the FAQ config edit lands). 3 of 9 answers are
plain text, mechanically wrapped with no other change: "What does this site
collect?", "What happens in the live demo?", "Who do I contact about this?"
(stays "Questions about privacy or this page: hello@vexcms.dev."). The other
6 contain a bare URL (LI-13) that becomes a `link(...)` node, wording
otherwise unchanged:

```ts
            {
              question: "Does this site use cookies?",
              answer: [
                paragraph(
                  "Not for analytics: Vercel Web Analytics and Speed Insights are cookieless. The admin panel keeps two preference cookies scoped to /admin (layout and list-view settings; see ",
                  link({ url: "https://docs.vexcms.dev/guides/admin-cookies/", text: "the admin cookies guide" }),
                  "), and signing in sets a session cookie. Your light or dark theme choice is kept in your browser's local storage."
                ),
              ],
            },
            {
              question: "What does Vercel Web Analytics collect?",
              answer: [
                paragraph(
                  "Vercel Web Analytics identifies visitors by a hash of the incoming request that resets every 24 hours, not a cookie or your IP address. Per page view it records the event timestamp, URL, dynamic path, referrer, filtered query parameters, country/region/city, device and browser, device type, and script version. Full policy: ",
                  link({ url: "https://vercel.com/docs/analytics/privacy-policy", text: "Vercel Web Analytics' privacy policy" }),
                  "."
                ),
              ],
            },
            {
              question: "What does Speed Insights collect?",
              answer: [
                paragraph(
                  "Vercel Speed Insights samples 5% of page views on this site and records anonymous Web Vitals — route, network speed, browser, device, country, and the vital's value — none of it tied to an individual visitor or IP address. Full policy: ",
                  link({ url: "https://vercel.com/docs/speed-insights/privacy-policy", text: "Vercel Speed Insights' privacy policy" }),
                  "."
                ),
              ],
            },
            {
              question: "Does the CLI send telemetry?",
              answer: [
                paragraph(
                  "create-vexcms and vex collect pseudonymous usage telemetry by default: events carry a random project id committed to package.json, so we can follow one project over time without knowing whose it is. No name, email, IP address, file path or project content is sent. Opt out at any time with vex telemetry disable, DO_NOT_TRACK=1, or VEX_TELEMETRY_DISABLED=1. Full field list: ",
                  link({ url: "https://docs.vexcms.dev/guides/telemetry/", text: "the telemetry field list" }),
                  "."
                ),
              ],
            },
            {
              question: "Does a deployed VexCMS site send telemetry?",
              answer: [
                paragraph(
                  "Yes. Every deployed VexCMS admin panel sends two pseudonymous runtime events: one per server process, and at most one per editor per day, tied to a hash of your Convex deployment name, never the deployment itself. Each editor appears only as a one-way hash, so we can count distinct and returning editors but never tell who they are; no domain, IP address, or raw user id is ever sent. We collect this on the basis of legitimate interest (deciding what to build next), keep it to the maintainers, and delete it on request: email hello@vexcms.dev with the project id vex telemetry status prints. Turn it off with telemetry: false in your server config, or DO_NOT_TRACK=1 or VEX_TELEMETRY_DISABLED=1 in the site's environment. Full field list: ",
                  link({ url: "https://docs.vexcms.dev/guides/telemetry/", text: "the telemetry field list" }),
                  "."
                ),
              ],
            },
            {
              question: "Do you send email?",
              answer: [
                paragraph(
                  "Release emails: if you subscribe, your email address is stored by Buttondown, which runs the list and sends one email per release. Buttondown's privacy policy: ",
                  link({ url: "https://buttondown.com/legal/privacy", text: "Buttondown's privacy policy" })
                ),
              ],
            },
```

**4 — `accessibility-faq` block's `items` array** (`apps/www/convex/seed.ts:1832-1856`).
4 of 5 answers are plain text with no URL, mechanically wrapped with no other
change: "What's the conformance target?", "How is this tested?", "When was
this last tested?" (stays "2026-11-08."), "What doesn't conform yet?". The
contact answer currently duplicates the privacy page's wording (verified
current behaviour, spec-tasks.md) and is corrected here to name accessibility:

```ts
              {
                question: "Who do I contact about this?",
                answer: [paragraph("Questions about accessibility or this page: hello@vexcms.dev.")],
              },
```

Verify: `pnpm --filter www exec convex import --help` output confirms `--table`/`--replace`;
on dev, `pnpm --filter www typecheck && pnpm --filter www test`; after the
migration sequence above, `/`, `/accessibility` and `/privacy` on :3030 render
every FAQ answer with the converted links clickable and soft-navigating
nowhere new yet (richtext internal links are Step 2's concern — these answers
carry only external links).

### Step 4 — `policies` collection, queries, routes and modal [agent]

- [ ] `apps/www/src/db/constants/index.ts` — `TABLE_SLUG_POLICIES`, `POLICY_SLUGS`, `PolicySlug`
- [ ] `apps/www/src/vexcms/collections/policies.ts` + barrel export
- [ ] `apps/www/src/vex.config.ts` — register `policies`
- [ ] `apps/www/src/auth/access.ts` — demo `user` role gets `policies: readOnly`
- [ ] `apps/www/convex/policies.ts` — `getBySlug`, `getBySlugPreview`, `publishedSlugs`
- [ ] `apps/www/src/lib/formatPolicyDate.ts` — shared deterministic date formatter
- [ ] `apps/www/src/components/RichTextContent` consumers: `PolicyContent.tsx`, `PolicyModal.tsx`
- [ ] `apps/www/src/components/PolicyPage.tsx`, `PolicyModalRoute.tsx` — shared server helpers for the three full pages and three intercepted pages
- [ ] Routes: `(frontend)/(site)/{terms,refunds,privacy}/page.tsx`
- [ ] Slot: `app/@policy/{default,page}.tsx`, `[...catchAll]/page.tsx`, `(.)terms`, `(.)refunds`, `(.)privacy`; root `layout.tsx` renders `policy`
- [ ] `apps/www/src/lib/metadata.ts` — `generatePolicyMetadata`
- [ ] `apps/www/src/app/sitemap.ts` — policy entries
- [ ] `apps/www/e2e/routes.data.js` — `/terms`, `/refunds`, `/founding`, `/services`
- [ ] `apps/www/convex/getBySlugPreview.test.ts` — `policies.getBySlugPreview` coverage
- [ ] `PolicyContent.test.tsx`, `PolicyModal.test.tsx`, `PolicyPage.test.tsx`

Shared server helpers: `PolicyPage` (full page — Draft Mode branch, `notFound()`, metadata-free) and
`PolicyModalRoute` (intercepted route — one `vex.query`, renders nothing on a miss) live in
`src/components/` because they return JSX; `src/lib/` stays `.ts`-only utilities (contract). Both
are plain async Server Components, same shape as `PageContent`/`PostContent`'s page files, just
factored out since three fixed slugs (`terms`/`refunds`/`privacy`) would otherwise triplicate the
Draft Mode branch verbatim.

`policies.body` renders through `RichTextContent` (Step 2), not `RichText` directly — an internal
`/terms` link inside another policy's body must soft-navigate into the modal, the same reason the
FAQ block (Step 3) switches.

`ScrollSection` (`@vexcms/react`, P-029's shared bounded-height wrapper) wraps the modal's body
instead of a bespoke `overflow-y-auto` div — P-029 names it explicitly as the reach-for primitive
for "a new bounded-height list", and `apps/www` already pulls `@vexcms/react`'s client bundle for
`LivePreviewProvider`/`Toaster`/`cn`, so this adds no new public-bundle dependency.

The intercepted route renders nothing (`return null`), never `notFound()`, when the slug doesn't
resolve: `notFound()` inside a parallel-slot segment throws past the slot boundary into the whole
page's error tree, which would blank the page the modal is layered over. A direct load of the
dead URL still 404s correctly through the three-full-page route's own `notFound()` call — the slot
and the page are independent trees, so leaving the slot's render empty costs nothing there.

#### apps/www/src/db/constants/index.ts

**1 — add `TABLE_SLUG_POLICIES`, `POLICY_SLUGS`, `PolicySlug`, anchored after `TABLE_SLUG_POSTS`**

```ts
export const TABLE_SLUG_POSTS = "posts" as const
export const TABLE_SLUG_POLICIES = "policies" as const

/** Slugs of the three legal documents a Paddle seller must publish. Keys and values match: `POLICY_SLUGS.terms` is the stored `slug`. */
export const POLICY_SLUGS = {
  terms: "terms",
  refunds: "refunds",
  privacy: "privacy",
} as const
export type PolicySlug = (typeof POLICY_SLUGS)[keyof typeof POLICY_SLUGS]
```

#### apps/www/src/vexcms/collections/policies.ts

New file.

```ts
import { date, defineCollection, richtext, text } from "@vexcms/core"
import { assertUniqueAmongPublished } from "@vexcms/core/server"

import { TABLE_SLUG_IMAGES, TABLE_SLUG_POLICIES } from "~/db/constants"

/**
 * The legal-document collection: terms, refund policy, privacy notice.
 * Mirrors `posts` — long richtext documents an editor
 * maintains, with drafts, autosave and live preview, rather than
 * `siteSettings` fields, which carry no per-document drafts or preview.
 */
export const policies = defineCollection({
  slug: TABLE_SLUG_POLICIES,
  interfaceName: "Policy",
  labels: {
    singular: "Policy",
    plural: "Policies",
  },
  admin: {
    useAsTitle: "title",
    icon: "Scale",
    view: {
      searchFields: ["title", "slug"],
    },
    livePreview: {
      url: (policy) => `/${policy.slug}`,
    },
  },
  versions: {
    drafts: true,
    autosave: {
      enabled: true,
    },
  },
  fields: {
    title: text({
      label: "Title",
      required: true,
    }),
    slug: text<typeof TABLE_SLUG_POLICIES>({
      label: "Slug",
      required: true,
      index: "by_slug",
      description: "URL-friendly policy path, e.g. terms.",
      validate: async ({ value, doc, ctx }) => {
        await assertUniqueAmongPublished({
          ctx,
          collection: TABLE_SLUG_POLICIES,
          indexName: "by_slug",
          field: "slug",
          value,
          excludeId: doc._id,
        })
      },
    }),
    lastUpdated: date({
      label: "Last updated",
      required: true,
      time: { hidden: true },
    }),
    body: richtext({
      label: "Body",
      required: true,
      mediaCollectionSlug: TABLE_SLUG_IMAGES,
    }),
  },
})
```

#### apps/www/src/vexcms/collections/index.ts

**1 — insert the barrel export between `./pages` and `./posts`**

```ts
export * from "./pages"
export * from "./policies"
export * from "./posts"
```

#### apps/www/src/vex.config.ts

**1 — add `policies` to the `~/vexcms/collections` import, anchored by the existing import line**

```ts
import { footers, headers, images, leads, pages, policies, posts, products, telemetryCliEvents, telemetryDeploymentDays, telemetryDeployments, telemetryProjects, testimonials, themes, users } from "~/vexcms/collections";
```

**2 — register it in `collections`, anchored by `posts,` inside the array**

```ts
  collections: [
    users,
    pages,
    posts,
    policies,
    headers,
```

#### apps/www/src/auth/access.ts

**1 — add `policies` to the `~/vexcms/collections` import, same line as `vex.config.ts`'s**

```ts
import { footers, headers, images, leads, pages, policies, posts, products, telemetryCliEvents, telemetryDeploymentDays, telemetryDeployments, telemetryProjects, testimonials, themes, users } from "~/vexcms/collections";
```

**2 — add `policies` to `resources`, anchored by `pages,`/`posts,`**

```ts
  resources: [
    images,
    users,
    pages,
    policies,
    posts,
```

**3 — add `policies: readOnly` to the `[USER_ROLES.user]` permissions block, anchored by `posts: readOnly,`**

```ts
      pages: readOnly,
      posts: readOnly,
      policies: readOnly,
      adminPanel: {
```

#### apps/www/convex/policies.ts

New file. Byte-for-byte the same shape as `convex/posts.ts`, collection swapped.

```ts
import { v } from "convex/values"

import { TABLE_SLUG_POLICIES } from "~/db/constants"
import { find, publishedSlugs as readPublishedSlugs } from "~/vexcms/api"

import { query } from "./_generated/server"

/**
 * Returns the policy document matching the given slug.
 *
 * Uses the `by_slug` index for efficient lookup. Returns an empty array if
 * no policy with that slug exists (callers 404 or render nothing, depending
 * on whether they're the full page or the intercepted modal).
 *
 * Access is bypassed: read at build/request time by anonymous visitors on
 * the public `/terms`, `/refunds` and `/privacy` routes, who carry no
 * session and would otherwise be filtered out by the default-deny RBAC
 * posture.
 *
 * @param args.slug - URL slug to look up (e.g. `"terms"`)
 * @returns Array containing the matching `Policy` document, or empty if not found.
 */
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    return await find({
      ctx,
      collection: TABLE_SLUG_POLICIES,
      withIndex: {
        name: "by_slug",
        range: (q) => q.eq("slug", slug),
      },
      limit: 1,
      access: {
        bypass: true,
      },
    })
  },
})

/**
 * Returns the policy matching `slug`, preferring its draft row when one
 * exists — the live-preview base layer's authenticated counterpart to
 * `getBySlug`, same contract as `posts.getBySlugPreview`. Called only when
 * `PolicyContent.tsx`'s `useIsLivePreviewActive` detects an active preview
 * session.
 *
 * Passes `drafts: true` with NO `access` override, so `find`'s own fallback
 * decides: a session granted `readDrafts` on `policies` (`~/auth/access.ts`)
 * gets the draft-merged row; everyone else — including a caller whose
 * live-preview session just expired — silently falls back to the published
 * row instead of being denied the row entirely. A draft never reaches a
 * caller without `readDrafts`.
 *
 * @param args.slug - The policy slug to preview.
 * @returns The draft row if the caller may read drafts, else the published row,
 *   else `[]`.
 */
export const getBySlugPreview = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const matches = await find({
      ctx,
      collection: TABLE_SLUG_POLICIES,
      withIndex: {
        name: "by_slug",
        range: (q) => q.eq("slug", slug),
      },
      drafts: true,
    })
    const draft = matches.find((doc) => doc.vex_status === "draft")
    return draft ? [draft] : matches.filter((doc) => doc.vex_status === "published")
  },
})

/**
 * Returns `{ slug, createdAt, updatedAt? }` for every published policy document.
 *
 * Consumed by `app/sitemap.ts`. Access is bypassed for the same reason
 * `getBySlug` bypasses it: read at build time by anonymous crawlers, who
 * carry no session.
 */
export const publishedSlugs = query({
  args: {},
  handler: async (ctx) => {
    return await readPublishedSlugs({
      access: { bypass: true },
      collection: TABLE_SLUG_POLICIES,
      ctx,
    })
  },
})
```

#### apps/www/src/lib/formatPolicyDate.ts

New file.

```ts
/**
 * Formats a policy's `lastUpdated` timestamp (Unix ms) as e.g. `"November 29, 2026"`.
 *
 * Fixed `"en-US"` locale and `timeZone: "UTC"` on purpose: `PolicyPage`
 * renders this on the server and `PolicyContent`/`PolicyModal` re-render it
 * on the client, and the two must produce byte-identical output regardless
 * of the visitor's locale or timezone, or React throws a hydration
 * mismatch.
 *
 * @param timestamp - The policy's `lastUpdated` field, in Unix milliseconds.
 * @returns A deterministic, human-readable date string.
 */
export function formatPolicyDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  }).format(timestamp)
}
```

#### apps/www/src/lib/formatPolicyDate.test.ts

New file.

```ts
import { describe, expect, it } from "vitest"

import { formatPolicyDate } from "./formatPolicyDate"

describe("formatPolicyDate", () => {
  it("formats a UTC timestamp regardless of the host timezone", () => {
    expect(formatPolicyDate(Date.UTC(2026, 10, 29))).toBe("November 29, 2026")
  })

  it("does not shift a near-midnight UTC timestamp into the adjacent day", () => {
    expect(formatPolicyDate(Date.UTC(2026, 0, 1, 0, 30))).toBe("January 1, 2026")
  })
})
```

#### apps/www/src/components/PolicyContent.tsx

New file. Mirrors `posts/[slug]/PostContent.tsx`, plus the "Last updated" line.

```tsx
"use client"

import { convexQuery } from "@convex-dev/react-query"
import { api } from "@convex/_generated/api"
import { keepPreviousData } from "@tanstack/react-query"
import { useIsLivePreviewActive, useLivePreviewQuery } from "@vexcms/react"

import type { Policy } from "~/vex.types"

import { NotFoundContent } from "~/app/(frontend)/(site)/NotFoundContent"
import { Container } from "~/components/Container"
import { RichTextContent } from "~/components/RichTextContent"
import { formatPolicyDate } from "~/lib/formatPolicyDate"

export interface PolicyContentProps {
  /** Server-fetched `policies.getBySlug`/`policies.getBySlugPreview` result, hydrated as the query's initial data. */
  initialData: Policy[]
  /** URL slug to render (one of `POLICY_SLUGS`). */
  slug: string
  /**
   * True when `PolicyPage` server-rendered this document from
   * `policies.getBySlugPreview` (Draft Mode is active for this request).
   * Forces the preview query on this component's FIRST client render too —
   * same hydration-mismatch fix as `PostContent`'s own `draftMode` prop.
   */
  draftMode?: boolean
}

/**
 * Renders one policy's title, "Last updated" date and richtext `body`,
 * live-preview aware. Same base-layer swap as `PostContent`:
 * `policies.getBySlug` (published, `access.bypass`) normally,
 * `policies.getBySlugPreview` (session-gated on `readDrafts`) once
 * `useIsLivePreviewActive` confirms a preview session OR the server already
 * rendered the preview layer (`draftMode` prop).
 *
 * Renders the shared `NotFoundContent` state — never a blank 200 — when no
 * policy resolves: the published row can vanish mid-visit, and a preview
 * session can expire mid-preview.
 */
export function PolicyContent({ initialData, slug, draftMode }: PolicyContentProps) {
  const previewModeActive = useIsLivePreviewActive() || Boolean(draftMode)

  const { data: policy } = useLivePreviewQuery(
    {
      ...convexQuery(previewModeActive ? api.policies.getBySlugPreview : api.policies.getBySlug, {
        slug,
      }),
      initialData,
      placeholderData: keepPreviousData,
    },
    "policies",
  )

  if (!policy) return <NotFoundContent />

  return (
    <Container className="py-16">
      <h1 className="text-4xl font-semibold tracking-tight">{policy.title}</h1>
      <p className="text-muted-foreground mt-2 text-sm">Last updated {formatPolicyDate(policy.lastUpdated)}</p>
      <RichTextContent className="prose mt-8 max-w-[46rem]" content={policy.body} />
    </Container>
  )
}
```

#### apps/www/src/components/PolicyContent.test.tsx

New file. Mirrors `posts/[slug]/PostContent.test.tsx`.

```tsx
import { render, screen } from "@testing-library/react"
import type * as VexcmsReactModule from "@vexcms/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PolicyContent } from "./PolicyContent"

vi.mock("@convex/_generated/api", () => ({
  api: { policies: { getBySlug: "policies.getBySlug", getBySlugPreview: "policies.getBySlugPreview" } },
}))
vi.mock("@convex-dev/react-query", () => ({ convexQuery: vi.fn((query: unknown) => ({ query })) }))
vi.mock("~/components/RichTextContent", () => ({
  RichTextContent: () => null,
}))

const useLivePreviewQueryMock = vi.fn()
vi.mock("@vexcms/react", async (importOriginal) => {
  const actual = await importOriginal<typeof VexcmsReactModule>()
  return { ...actual, useLivePreviewQuery: (...args: unknown[]) => useLivePreviewQueryMock(...args) }
})

beforeEach(() => {
  useLivePreviewQueryMock.mockReset()
})

describe("PolicyContent (apps/www)", () => {
  it("renders the not-found state instead of a blank page when the policy disappears", () => {
    useLivePreviewQueryMock.mockReturnValue({ data: undefined })

    render(<PolicyContent initialData={[]} slug="vanished" />)

    expect(screen.getByText("Page not found")).toBeInTheDocument()
  })

  it("renders the policy's title and last-updated date when the query resolves", () => {
    useLivePreviewQueryMock.mockReturnValue({
      data: { body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Terms of Service" },
    })

    render(<PolicyContent initialData={[]} slug="terms" />)

    expect(screen.getByRole("heading", { name: "Terms of Service" })).toBeInTheDocument()
    expect(screen.getByText("Last updated November 29, 2026")).toBeInTheDocument()
    expect(screen.queryByText("Page not found")).not.toBeInTheDocument()
  })

  it("selects the preview query (not the published one) on its first render when the server already rendered it via `draftMode`", () => {
    useLivePreviewQueryMock.mockReturnValue({
      data: { body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Draft" },
    })

    render(<PolicyContent initialData={[]} slug="never-published" draftMode />)

    const queryOptions = useLivePreviewQueryMock.mock.calls.at(-1)?.[0] as { query: unknown }
    expect(queryOptions.query).toBe("policies.getBySlugPreview")
  })

  it("passes `placeholderData: keepPreviousData` through to `useLivePreviewQuery`", () => {
    useLivePreviewQueryMock.mockReturnValue({
      data: { body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Terms of Service" },
    })

    render(<PolicyContent initialData={[]} slug="terms" />)

    const queryOptions = useLivePreviewQueryMock.mock.calls.at(-1)?.[0] as { placeholderData: unknown }
    expect(typeof queryOptions.placeholderData).toBe("function")
  })
})
```

#### apps/www/src/components/PolicyModal.tsx

New file. Mirrors `@auth/(.)auth/[pathname]/view.tsx`'s Dialog/`router.back()` shape, plus
P-029's bounded-height `ScrollSection`.

```tsx
"use client"

import { ScrollSection } from "@vexcms/react"
import { useRouter } from "next/navigation"

import type { Policy } from "~/vex.types"

import { RichTextContent } from "~/components/RichTextContent"
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog"
import { formatPolicyDate } from "~/lib/formatPolicyDate"

export interface PolicyModalProps {
  policy: Pick<Policy, "body" | "lastUpdated" | "title">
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
          <p className="text-muted-foreground text-sm">Last updated {formatPolicyDate(policy.lastUpdated)}</p>
          <RichTextContent className="prose mt-4 max-w-none" content={policy.body} />
        </ScrollSection>
      </DialogContent>
    </Dialog>
  )
}
```

#### apps/www/src/components/PolicyModal.test.tsx

New file.

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { PolicyModal } from "./PolicyModal"

const backMock = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ back: backMock }) }))
vi.mock("~/components/RichTextContent", () => ({
  RichTextContent: () => <div data-testid="policy-body" />,
}))

describe("PolicyModal", () => {
  it("renders the policy's title and body inside a dialog", async () => {
    render(
      <PolicyModal
        policy={{ body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Terms of Service" }}
      />,
    )

    expect(await screen.findByRole("dialog", { name: "Terms of Service" })).toBeInTheDocument()
    expect(screen.getByTestId("policy-body")).toBeInTheDocument()
    expect(screen.getByText("Last updated November 29, 2026")).toBeInTheDocument()
  })

  it("calls router.back() when the dialog's close button is clicked", async () => {
    render(<PolicyModal policy={{ body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Terms" }} />)
    await screen.findByRole("dialog")

    fireEvent.click(screen.getByRole("button", { name: "Close" }))

    expect(backMock).toHaveBeenCalledOnce()
  })
})
```

#### apps/www/src/components/PolicyPage.tsx

New file. Shared server component behind the three full-page routes — the Draft Mode branch,
metadata-free (each route's own `generateMetadata` calls `generatePolicyMetadata`).

```tsx
import { api } from "@convex/_generated/api"
import { fetchQuery } from "convex/nextjs"
import { draftMode } from "next/headers"
import { notFound } from "next/navigation"

import type { PolicySlug } from "~/db/constants"

import { getToken } from "~/auth/server"
import { PolicyContent } from "~/components/PolicyContent"
import { vex } from "~/lib/vex"

export interface PolicyPageProps {
  slug: PolicySlug
}

/**
 * One public policy, resolved by its fixed slug. Same Draft Mode contract as
 * `posts/[slug]/page.tsx`: outside Draft Mode, published-only through
 * `vex.query` with a `notFound()` on a miss; inside it, `policies.getBySlugPreview` with the editor's
 * token, so a draft-only policy that has never published still resolves in
 * the live-preview iframe.
 */
export async function PolicyPage({ slug }: PolicyPageProps) {
  const draft = await draftMode()
  if (draft.isEnabled) {
    const token = await getToken()
    const initialData = await fetchQuery(
      api.policies.getBySlugPreview,
      { slug },
      token ? { token } : undefined,
    )
    return (
      <>
        <meta name="vex-session" content="1" />
        <PolicyContent initialData={initialData} slug={slug} draftMode />
      </>
    )
  }

  const initialData = await vex.query(api.policies.getBySlug, { slug })
  if (initialData.length === 0) {
    notFound()
  }

  return <PolicyContent initialData={initialData} slug={slug} />
}
```

#### apps/www/src/components/PolicyPage.test.tsx

New file. Mirrors `posts/[slug]/page.test.tsx`.

```tsx
import { fetchQuery } from "convex/nextjs"
import { draftMode } from "next/headers"
import { notFound } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getToken } from "~/auth/server"
import { vex } from "~/lib/vex"

import { PolicyPage } from "./PolicyPage"

vi.mock("@convex/_generated/api", () => ({
  api: { policies: { getBySlug: "policies.getBySlug", getBySlugPreview: "policies.getBySlugPreview" } },
}))
vi.mock("~/lib/vex", () => ({ vex: { query: vi.fn() } }))
vi.mock("~/auth/server", () => ({ getToken: vi.fn() }))
vi.mock("convex/nextjs", () => ({ fetchQuery: vi.fn() }))
vi.mock("~/components/PolicyContent", () => ({ PolicyContent: () => null }))
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))
vi.mock("next/headers", () => ({ draftMode: vi.fn() }))

const vexQuery = vi.mocked(vex.query)
const draftModeMock = vi.mocked(draftMode)
const notFoundMock = vi.mocked(notFound)
const getTokenMock = vi.mocked(getToken)
const fetchQueryMock = vi.mocked(fetchQuery)

function policyContentProps(element: unknown): Record<string, unknown> {
  const node = element as { props: Record<string, unknown> & { children?: unknown[] } }
  const children = node.props.children
  if (children === undefined) {
    return node.props
  }
  const contentNode = children[1] as { props: Record<string, unknown> }
  return contentNode.props
}

beforeEach(() => {
  vexQuery.mockReset()
  draftModeMock.mockReset()
  notFoundMock.mockClear()
  getTokenMock.mockReset()
  fetchQueryMock.mockReset()
})

describe("PolicyPage (apps/www)", () => {
  it("404s a missing policy outside Draft Mode, never calling fetchQuery", async () => {
    draftModeMock.mockResolvedValue({ isEnabled: false } as never)
    vexQuery.mockResolvedValue([])

    await expect(PolicyPage({ slug: "terms" })).rejects.toThrow("NEXT_NOT_FOUND")
    expect(notFound).toHaveBeenCalledOnce()
    expect(fetchQueryMock).not.toHaveBeenCalled()
  })

  it("renders the published policy outside Draft Mode without calling fetchQuery", async () => {
    draftModeMock.mockResolvedValue({ isEnabled: false } as never)
    vexQuery.mockResolvedValue([{ _id: "p1", slug: "terms", title: "Terms of Service" }])

    const element = await PolicyPage({ slug: "terms" })
    expect(notFound).not.toHaveBeenCalled()
    expect(fetchQueryMock).not.toHaveBeenCalled()
    expect(policyContentProps(element).draftMode).toBeUndefined()
  })

  it("fetches the draft via getBySlugPreview with the editor's token in Draft Mode, skipping the published query and the 404 entirely", async () => {
    draftModeMock.mockResolvedValue({ isEnabled: true } as never)
    getTokenMock.mockResolvedValue("editor-token")
    fetchQueryMock.mockResolvedValue([{ _id: "p1", slug: "terms", title: "Draft" }])

    const element = await PolicyPage({ slug: "terms" })

    expect(fetchQueryMock).toHaveBeenCalledWith(
      "policies.getBySlugPreview",
      { slug: "terms" },
      { token: "editor-token" },
    )
    expect(vexQuery).not.toHaveBeenCalled()
    expect(notFound).not.toHaveBeenCalled()
    expect(policyContentProps(element).draftMode).toBe(true)
  })
})
```

#### apps/www/src/components/PolicyModalRoute.tsx

New file. Shared server component behind the three intercepted routes.

```tsx
import { api } from "@convex/_generated/api"

import type { PolicySlug } from "~/db/constants"

import { PolicyModal } from "~/components/PolicyModal"
import { vex } from "~/lib/vex"

export interface PolicyModalRouteProps {
  slug: PolicySlug
}

/**
 * Fetches one policy server-side and portals it over the page a soft
 * navigation landed on (the underlying page has
 * already settled by the time this resolves, so nothing shifts). Renders
 * nothing, never `notFound()`, when the slug doesn't resolve: a 404 thrown
 * inside the `@policy` slot would blank the whole page the modal sits over;
 * a direct load of a dead policy URL still 404s correctly through
 * `PolicyPage`'s own `notFound()`.
 */
export async function PolicyModalRoute({ slug }: PolicyModalRouteProps) {
  const policy = await vex.query(api.policies.getBySlug, { slug })
  if (policy.length === 0) {
    return null
  }

  return <PolicyModal policy={policy[0]} />
}
```

#### apps/www/src/app/(frontend)/(site)/terms/page.tsx

New file.

```tsx
import type { Metadata } from "next"

import { POLICY_SLUGS } from "~/db/constants"
import { PolicyPage } from "~/components/PolicyPage"
import { generatePolicyMetadata } from "~/lib/metadata"

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  return generatePolicyMetadata({ slug: POLICY_SLUGS.terms })
}

export default function TermsPage() {
  return <PolicyPage slug={POLICY_SLUGS.terms} />
}
```

#### apps/www/src/app/(frontend)/(site)/refunds/page.tsx

New file. Identical to `terms/page.tsx`, `POLICY_SLUGS.refunds` / `RefundsPage`.

```tsx
import type { Metadata } from "next"

import { POLICY_SLUGS } from "~/db/constants"
import { PolicyPage } from "~/components/PolicyPage"
import { generatePolicyMetadata } from "~/lib/metadata"

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  return generatePolicyMetadata({ slug: POLICY_SLUGS.refunds })
}

export default function RefundsPage() {
  return <PolicyPage slug={POLICY_SLUGS.refunds} />
}
```

#### apps/www/src/app/(frontend)/(site)/privacy/page.tsx

New file — replaces the old `pages`-table-backed `/privacy` route (Design Decision 6; the old
`pages` row is removed from the seed in Step 5).

```tsx
import type { Metadata } from "next"

import { POLICY_SLUGS } from "~/db/constants"
import { PolicyPage } from "~/components/PolicyPage"
import { generatePolicyMetadata } from "~/lib/metadata"

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  return generatePolicyMetadata({ slug: POLICY_SLUGS.privacy })
}

export default function PrivacyPage() {
  return <PolicyPage slug={POLICY_SLUGS.privacy} />
}
```

#### apps/www/src/app/@policy/default.tsx

New file. Same contract as `@auth/default.tsx`.

```tsx
export default function Page() {
  return null
}
```

#### apps/www/src/app/@policy/page.tsx

New file.

```tsx
export default function Page() {
  return null
}
```

#### apps/www/src/app/@policy/[...catchAll]/page.tsx

New file. Same contract as `@auth/[...catchAll]/page.tsx` — closes the modal the instant a soft
navigation lands anywhere this slot has no explicit match for.

```tsx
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
```

#### apps/www/src/app/@policy/(.)terms/page.tsx

New file. `(.)` — not `(...)` — for the same reason `@auth/(.)auth/[pathname]/page.tsx` uses it:
`@policy` sits directly under `app/`, the same level as `terms/page.tsx` under `(frontend)/(site)`
(route groups and slots add no segment).

```tsx
import { POLICY_SLUGS } from "~/db/constants"
import { PolicyModalRoute } from "~/components/PolicyModalRoute"

export const revalidate = 3600

export default function TermsModalPage() {
  return <PolicyModalRoute slug={POLICY_SLUGS.terms} />
}
```

#### apps/www/src/app/@policy/(.)refunds/page.tsx

New file. Identical to `(.)terms/page.tsx`, `POLICY_SLUGS.refunds` / `RefundsModalPage`.

```tsx
import { POLICY_SLUGS } from "~/db/constants"
import { PolicyModalRoute } from "~/components/PolicyModalRoute"

export const revalidate = 3600

export default function RefundsModalPage() {
  return <PolicyModalRoute slug={POLICY_SLUGS.refunds} />
}
```

#### apps/www/src/app/@policy/(.)privacy/page.tsx

New file. Identical to `(.)terms/page.tsx`, `POLICY_SLUGS.privacy` / `PrivacyModalPage`.

```tsx
import { POLICY_SLUGS } from "~/db/constants"
import { PolicyModalRoute } from "~/components/PolicyModalRoute"

export const revalidate = 3600

export default function PrivacyModalPage() {
  return <PolicyModalRoute slug={POLICY_SLUGS.privacy} />
}
```

#### apps/www/src/app/layout.tsx

**1 — accept and type the `policy` slot, anchored by the `RootLayout` signature**

```tsx
export default async function RootLayout({
  auth,
  policy,
  children,
}: Readonly<{
  auth: React.ReactNode;
  policy: React.ReactNode;
  children: React.ReactNode;
}>) {
```

**2 — render it after `{auth}`, anchored by the existing `{auth}` line and its preceding comment
block**

```tsx
                {auth}
                {/* `@policy` parallel slot (`app/@policy/`) — same root-sibling shape as
                    `@auth` directly above, covering `/terms`, `/refunds` and `/privacy`'s
                    intercepting routes. Rendered after `{auth}` so a policy link clicked from
                    inside the auth dialog (unlikely, but both slots are independent trees)
                    still paints on top. */}
                {policy}
                <Toaster />
```

#### apps/www/src/lib/metadata.ts

**1 — add `Policy` to the `~/vex.types` import**

```ts
import type { PagesDocument, Policy, Post, SiteSettingsGlobal } from "~/vex.types"
```

**2 — add `generatePolicyMetadata`, anchored between `generatePostMetadata`'s closing brace and
`resolveMediaUrl`**

```ts
/**
 * Generate Next.js Metadata for one policy, by slug.
 *
 * Policies carry no `excerpt`/`ogImage` fields of their own (unlike posts),
 * so `description`/`ogImageId` fall straight through to `siteSettings`.
 *
 * @param props - Input props.
 * @param props.slug - The policy slug to fetch (one of `POLICY_SLUGS`).
 * @returns Metadata for the policy, or the site default when the slug doesn't
 *   resolve or Convex is unreachable.
 * @throws Never — degrades to the site default on any failure.
 */
export async function generatePolicyMetadata(props: { slug: string }): Promise<Metadata> {
  try {
    const settings = await vex.query(api.siteSettings.get)
    if (!settings) {
      return { title: "Untitled" }
    }

    const policies = await vex.query(api.policies.getBySlug, { slug: props.slug })
    const policyData: Policy | undefined = policies?.[0]

    if (!policyData) {
      const siteName = firstNonBlank(settings.name)
      return { title: (firstNonBlank(settings.metaTitle, siteName) ?? "Untitled") + TITLE_SUFFIX }
    }

    return await buildDocumentMetadata({
      canonicalPath: `/${props.slug}`,
      settings,
      title: policyData.title,
    })
  } catch {
    return { title: "Vex CMS" }
  }
}
```

#### apps/www/src/app/sitemap.ts

**1 — fetch `policies.publishedSlugs`, anchored after the `postEntries` block**

```ts
  let postEntries: { createdAt: number; slug: string; updatedAt?: number }[] = []
  try {
    postEntries = await vex.query(api.posts.publishedSlugs, {})
  } catch {
    postEntries = []
  }
  let policyEntries: { createdAt: number; slug: string; updatedAt?: number }[] = []
  try {
    policyEntries = await vex.query(api.policies.publishedSlugs, {})
  } catch {
    policyEntries = []
  }
```

**2 — build and return policy entries, anchored by `postSitemapEntries` and the final `return`**

```ts
  const postSitemapEntries: MetadataRoute.Sitemap = postEntries.map((entry) => ({
    url: `${baseUrl}/posts/${entry.slug}`,
    ...(entry.updatedAt === undefined ? {} : { lastModified: new Date(entry.updatedAt) }),
  }))

  const policySitemapEntries: MetadataRoute.Sitemap = policyEntries.map((entry) => ({
    url: `${baseUrl}/${entry.slug}`,
    ...(entry.updatedAt === undefined ? {} : { lastModified: new Date(entry.updatedAt) }),
  }))

  return [
    { lastModified: new Date(), url: baseUrl },
    ...pageEntries,
    ...postSitemapEntries,
    ...policySitemapEntries,
  ]
```

#### apps/www/e2e/routes.data.js

**1 — insert `/terms` and `/refunds` after the existing `/privacy` entry**

```js
    { path: "/privacy" },
    { path: "/terms" },
    { path: "/refunds" },
    { path: "/brand" },
```

**2 — insert `/founding` and `/services` after the existing `/accessibility` entry**

```js
    { path: "/accessibility" },
    { path: "/founding" },
    { path: "/services" },
    { draft: true, path: "/launch-week" },
```

Every route added here resolves once Step 5 seeds `policy:terms`/`policy:refunds`/
`policy:privacy`/`page:founding`/`page:services`; until then it 404s, matching
`routes.data.d.ts`'s documented contract ("a route not yet seeded still 404s until its owning
page lands").

#### apps/www/convex/getBySlugPreview.test.ts

**1 — add `TABLE_SLUG_POLICIES` to the `~/db/constants` import**

```ts
import { TABLE_SLUG_PAGES, TABLE_SLUG_POLICIES, TABLE_SLUG_POSTS, USER_ROLES } from "~/db/constants";
```

**2 — append a `policies.getBySlugPreview` describe block, anchored at the end of the file after
the `posts.getBySlugPreview` block's closing `});`**

```ts
describe("policies.getBySlugPreview", () => {
  it("returns the published row, never the draft, for an anonymous caller", async () => {
    const t = createConvexTest();
    await t.run((ctx) =>
      ctx.db.insert(TABLE_SLUG_POLICIES, {
        title: "Terms (published)",
        slug: "terms",
        lastUpdated: Date.UTC(2026, 10, 1),
        vex_status: "published",
      }),
    );
    await t.run((ctx) =>
      ctx.db.insert(TABLE_SLUG_POLICIES, {
        title: "Terms (draft)",
        slug: "terms",
        lastUpdated: Date.UTC(2026, 10, 29),
        vex_status: "draft",
      }),
    );

    const result = await t.query(api.policies.getBySlugPreview, { slug: "terms" });

    expect(result).toHaveLength(1);
    expect(result[0]?.vex_status).toBe("published");
    expect(result[0]?.title).toBe("Terms (published)");
  });

  it("returns the draft row for a caller with `readDrafts` (admin)", async () => {
    const t = createConvexTest();
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.admin] });
    await t.run((ctx) =>
      ctx.db.insert(TABLE_SLUG_POLICIES, {
        title: "Terms (published)",
        slug: "terms",
        lastUpdated: Date.UTC(2026, 10, 1),
        vex_status: "published",
      }),
    );
    await t.run((ctx) =>
      ctx.db.insert(TABLE_SLUG_POLICIES, {
        title: "Terms (draft)",
        slug: "terms",
        lastUpdated: Date.UTC(2026, 10, 29),
        vex_status: "draft",
      }),
    );

    const result = await t.withIdentity(identity).query(api.policies.getBySlugPreview, { slug: "terms" });

    expect(result).toHaveLength(1);
    expect(result[0]?.vex_status).toBe("draft");
    expect(result[0]?.title).toBe("Terms (draft)");
  });
});
```

`readOnlyAccess.test.ts` needs no change: it probes the generic `vex:create`/`vex:update`/… public
mutations against `TABLE_SLUG_PAGES` as its one representative collection, not a per-collection
enumeration — `policies` inherits the same default-deny posture automatically through
`access.ts`'s `resources` list, nothing in that file names collections individually.

Verify: `pnpm --filter www exec vex generate` clean (regenerates `convex/vex.schema.ts`,
`convex/_generated/api.d.ts`, `src/vex.types.ts` with `Policy`/`PolicySlug` resolved — prefer
letting the developer's running `pnpm www:dev:vex` watcher pick up the config change instead,
per P-024); `pnpm --filter www typecheck && pnpm --filter www test -- policies Policy formatPolicyDate`;
the admin panel lists "Policies" in its sidebar; `/terms`, `/refunds` and `/privacy` 404 until
Step 5 seeds them.

### Step 5 — Seed content [agent]

Content is written directly into `apps/www/convex/seed.ts` from the business-plan sections cited
below. Each block's wording, prices and terms are read from those files at implementation time and
never copied into this spec (Decision 18). Structure, names and sources are binding; the prose is
the implementer's, subject to the developer's review.

- [ ] Take the `apps/www/convex/seed.ts` lock (board § Locks)
- [ ] Entity and date constants
- [ ] `policies` seeding loop (`policy:<slug>` report labels)
- [ ] Terms, refund policy, privacy notice bodies (outlines below)
- [ ] `founding` and `services` page docs
- [ ] Remove `privacyPageDoc` and its locate/insert/patch block
- [ ] Home "What does it cost?" answer links `/founding` and `/services`
- [ ] Footer `links` per Decision 16
- [ ] `apps/www/convex/seed.test.ts` — new seeding test
- [ ] `pnpm --filter www seed:reinit` on dev; release the lock

#### apps/www/convex/seed.ts

Eight edits; everything not shown is unchanged.

**1 — imports.** Add `policies` to the `~/vexcms/collections` import, add `TABLE_SLUG_POLICIES` and
`POLICY_SLUGS` to the `~/db/constants` import, and add `bulletItem`, `heading`, `link` and
`paragraph` from `~/lib/richTextNodes` (some may already be imported by Step 3).

**2 — constants.** Beside `THEME_PRESETS`, add the three module constants, each with a JSDoc line:

```ts
/** The legal entity that operates VexCMS. Paddle verifies this name, so the Paddle domain review waits until the state confirms the LLC-2 rename. */
const LEGAL_ENTITY_NAME = "VexCMS LLC"

/** The entity's registered agent address, published in the privacy notice. */
const LEGAL_ENTITY_ADDRESS = "<the registered agent address confirmed in the interview>"

/** "Last updated" for every policy: the date their text last changed. Bump it with any wording change. */
const POLICIES_LAST_UPDATED = Date.UTC(2026, 10, 29)
```

**3 — policies seeding.** Insert after the accessibility page block, before `// ── Posts`. Mirror
the pages' locate/patch pattern: find by `by_slug`, exclude `vex_status: "draft"` rows, then insert
or patch according to `mode`.

```ts
  const policyDocs: WithoutSystemFields<Doc<typeof TABLE_SLUG_POLICIES>>[] = [
    {
      title: "Terms of service",
      slug: POLICY_SLUGS.terms,
      vex_status: "published",
      lastUpdated: POLICIES_LAST_UPDATED,
      body: termsBody,
    },
    {
      title: "Refund policy",
      slug: POLICY_SLUGS.refunds,
      vex_status: "published",
      lastUpdated: POLICIES_LAST_UPDATED,
      body: refundsBody,
    },
    {
      title: "Privacy notice",
      slug: POLICY_SLUGS.privacy,
      vex_status: "published",
      lastUpdated: POLICIES_LAST_UPDATED,
      body: privacyBody,
    },
  ]
  for (const policyDoc of policyDocs) {
    const existing = await ctx.db
      .query(TABLE_SLUG_POLICIES)
      .withIndex("by_slug", (q) => q.eq("slug", policyDoc.slug))
      .filter((q) => q.neq(q.field("vex_status"), "draft"))
      .first()
    if (existing) {
      if (mode === "patch") {
        await ctx.db.patch(TABLE_SLUG_POLICIES, existing._id, policyDoc)
        patched.push(`policy:${policyDoc.slug}`)
      } else {
        skipped.push(`policy:${policyDoc.slug}`)
      }
    } else {
      await ctx.db.insert(TABLE_SLUG_POLICIES, policyDoc)
      created.push(`policy:${policyDoc.slug}`)
    }
  }
```

`termsBody`, `refundsBody` and `privacyBody` are module-level `RichTextDocument` constants built
with the Step 2 builders. Each section is an `heading({ level: 2, text })` followed by `paragraph`
and `bulletItem` nodes. A clause marked for the lawyer carries `// LAWYER REVIEW: <clause>` on the
line above its first node (Decision 17).

The terms (`termsBody`) contain these sections in order. Source: Paddle's draft-seller-policies
must-haves plus `04-pricing.md` § (a) and `07-legal-and-ops.md` § Refund policy.

1. Who we are: VexCMS is operated by `LEGAL_ENTITY_NAME`, and you contract with it.
2. Accepting these terms: using the site or buying anything means you accept them.
3. Open-source software: the core is Apache-2.0, and that licence (linked) governs the code rather
   than these terms.
4. Purchases and Paddle: Paddle's merchant-of-record disclosure, verbatim from the founding-page
   draft in `04-pricing.md` § (a). Payment, tax, cancellation and refund mechanics follow Paddle's
   buyer terms (link `https://www.paddle.com/legal/checkout-buyer-terms`). The refund policy is
   linked as `/refunds`.
5. Founding member licence:
   - coverage, "lifetime" and own-projects scope (`LAWYER REVIEW: lifetime and licence scope`);
   - the pre-order, "Pro is coming in 2027" and the 2027-12-31 refund
     (`LAWYER REVIEW: pre-order, Pro in 2027, 2027-12-31 refund`);
   - a one-time payment, not an investment (`LAWYER REVIEW: back the project, not an investment`);
   - the opt-in public listing (`LAWYER REVIEW: listing consent`).
6. Acceptable use: no unlawful use, fraud or spam, IP infringement, or security interference
   (malware, probing, scraping). The live demo is read-only.
7. Intellectual property: the entity owns the site, the paid add-ons, the VexCMS name and the
   logo (link `/brand`).
8. Service level: no promise of uninterrupted or error-free service.
9. Suspension and termination: for material breach, non-payment, security or fraud risk, or
   repeated violations.
10. Warranty disclaimer and limitation of liability
    (`LAWYER REVIEW: warranty disclaimer and liability cap`). Statutory consumer rights aren't
    limited.
11. Governing law: California, courts in Sacramento County. The buyer's mandatory local consumer
    protections still apply (`LAWYER REVIEW: governing law and venue`).
12. Changes: the "Last updated" date shows the latest change, and changes apply when posted.
13. Contact: support@vexcms.dev.

The refund policy (`refundsBody`) contains these sections in order. Source: `07-legal-and-ops.md`
§ Refund policy (D11-6) and `04-pricing.md` § (a) Safeguards.

1. Any purchase is refundable within 14 days, no questions asked.
2. If Pro hasn't shipped by 2027-12-31, a founding member can ask for a refund after that date
   (`LAWYER REVIEW: pre-order, Pro in 2027, 2027-12-31 refund`).
3. How to request: through paddle.net (link), or by emailing support@vexcms.dev. Paddle refunds
   to the original payment method, and Paddle's own buyer-terms refund right also applies.
4. What a refund ends: the licence, and the Founding members listing entry.
5. Services: agency work isn't sold through Paddle, and its signed agreement governs cancellations
   and refunds.
6. Contact: support@vexcms.dev.

The privacy notice (`privacyBody`) contains these sections in order. It carries forward every fact
from the current privacy FAQ answers (Step 3's converted strings, which the seed stops writing)
and adds Decision 11's items.

1. Who we are: `LEGAL_ENTITY_NAME`, `LEGAL_ENTITY_ADDRESS`, the controller for vexcms.dev. Contact
   hello@vexcms.dev.
2. What we collect, why, and the legal basis, as one `heading({ level: 3 })` per source:
   - Vercel Web Analytics and Speed Insights (legitimate interest; current wording and links);
   - the live demo and sign-up rate limiting (legitimate interest: security; current wording);
   - CLI telemetry (legitimate interest; current wording);
   - runtime telemetry: the current wording, plus retention until a deletion request and the
     receiver's edge rate limit that sees IP addresses but never stores them;
   - release emails through Buttondown (consent; current wording and link);
   - founding member purchases: Paddle is the merchant of record and an independent controller.
     We receive email, name, country, and Paddle's customer and transaction ids, to deliver and
     later honour the licence and to handle support and refunds (contract);
   - the Founding members listing: opt-in, a display name of your choice, withdrawal through
     business@vexcms.dev (consent; `LAWYER REVIEW: listing consent`);
   - email you send us (hello@, support@, agency@, business@, security@), handled in Google
     Workspace (legitimate interest, or steps toward a contract);
   - agency clients: invoices through Stripe (contract).
3. Cookies and local storage: the current cookie answer, plus Paddle.js. Paddle.js loads only when
   a checkout opens and may set cookies Paddle needs for checkout and fraud prevention (link
   Paddle's privacy policy).
4. Who receives data:
   - Vercel, Convex, Buttondown, Google Workspace and Stripe as processors;
   - Paddle as merchant of record;
   - professional advisers, and authorities where the law requires.
   - We don't sell personal data.
5. International transfers: processing happens in the US, under each provider's standard
   contractual clauses or an equivalent mechanism.
6. Retention, per source:
   - analytics, per Vercel's policy;
   - anonymous demo accounts, 24 hours;
   - telemetry, until a deletion request;
   - purchase records, while the licence exists plus the tax-record period;
   - the listing, until you opt out or get a refund;
   - email, as long as the conversation needs it.
7. Your rights: access, rectification, erasure, restriction, portability, objection, withdrawing
   consent, and a complaint to a supervisory authority. We respond within one month.
8. Security: HTTPS everywhere, access limited to maintainers, and providers' safeguards.
9. Children: not directed at anyone under 16.
10. Changes: the "Last updated" date, and changes apply when posted.
11. Contact: hello@vexcms.dev.

**4 — `/founding` page.** Add a `foundingPageDoc` block after the accessibility page block: the
same locate/patch shape as every page, slug `founding`, title `Founding members`,
`vex_status: "published"`. Source: `04-pricing.md` § (a), "Draft: `/founding` page copy" (D5-11
wording rules: no tier names, no feature list, no other prices). Blocks:

- `BLOCK_SLUG_HERO`, `variant: ["compact"]`. The badge is "Founding members". The heading and
  subheading come from the draft's "Back the project" opening.
- `BLOCK_SLUG_FAQ`, heading "Founding member", `supportLink: ""`. Items, each answer built with
  the builders:
  - "What do I get?": coverage, the entry price, the price ramp sentence and the seat cap
    (`LAWYER REVIEW: lifetime and licence scope`).
  - "What do I get today, and what comes later?": the draft section of that name
    (`LAWYER REVIEW: pre-order, Pro in 2027, 2027-12-31 refund`).
  - "What are the terms?": the draft's "The terms, plainly" bullets as `bulletItem`s, plus
    `link`s to `/terms` and `/refunds` (`LAWYER REVIEW: back the project, not an investment`).
  - "Will my name be listed?": Decision 10's wording (`LAWYER REVIEW: listing consent`).
  - "Who do I contact?": business@vexcms.dev.

No CTA block (Decision 14). Report label `page:founding`.

**5 — `/services` page.** Add a `servicesPageDoc` block after it: slug `services`, title
`Services`. Source: `04-pricing.md` §§ (b), (c), and D4-13 in `decisions.md`. Blocks:

- `BLOCK_SLUG_HERO`, `variant: ["compact"]`, badge "Services". The heading and subheading say
  that the author of VexCMS builds marketing sites on it.
- `BLOCK_SLUG_FAQ`, heading "Services", `supportLink: ""`. Items:
  - "What's in the package?": § (b) Scope, built from the `marketing-site` template.
  - "What does it cost?": the § (b) published quote and hour cap, and the § (c) hourly range for
    work beyond the cap.
  - "How do payment and sign-off work?": D14-18/D14-19, plus the Decision 13 line (invoiced by
    `LEGAL_ENTITY_NAME` through Stripe, not sold through Paddle, not covered by Paddle's terms,
    the signed agreement governs) (`LAWYER REVIEW: services payment and auto-acceptance`).
  - "What else do you take on?": § (b) "Everything else" and paid feature development, quoted
    case by case.
  - "Who owns the code?": D4-13. Client-specific code is the client's; general features land in
    the open core or a free plugin.
- `BLOCK_SLUG_CTA`. Heading "Start a project", a one-line subheading, and
  `actions: [{ label: "Email agency@vexcms.dev", href: "mailto:agency@vexcms.dev" }]`.

Report label `page:services`.

**6 — remove the old privacy page.** Delete `existingPrivacyPage`, `privacyPageDoc` and their
insert/patch block. The `/privacy` route now serves the `privacy` policy.

**7 — home "What does it cost?".** Append a second `paragraph` to that FAQ item's answer:
"Want to back the project directly? Become a " + `link({ url: "/founding", text: "founding member" })`
+ ". Need a site built? See our " + `link({ url: "/services", text: "services" })` + "."
The first paragraph is unchanged.

**8 — footer `links`.** Insert `{ label: "Terms", href: "/terms" }` and
`{ label: "Refunds", href: "/refunds" }` after Licence. After Accessibility, insert
`{ label: "Founding", href: "/founding" }` and `{ label: "Services", href: "/services" }`.

#### apps/www/convex/seed.test.ts

One new `it` inside the existing `describe`. It uses the file's existing `convexTest` setup and
its call into the seed (read the top of the file and reuse its helper verbatim). Assertions:
- a first run creates `policy:terms`, `policy:refunds`, `policy:privacy`, `page:founding` and
  `page:services`;
- no report array contains `page:privacy`;
- a second run in patch mode lists the same five labels in `patched`, and the `policies` table
  holds exactly 3 rows;
- every policy row has `vex_status: "published"` and a non-empty `body`.

Verify:
- `pnpm --filter www test -- seed`
- `pnpm --filter www typecheck`
- `pnpm --filter www seed:reinit` prints the five labels;
- `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3030/{terms,refunds,privacy,founding,services}`
  prints `200` five times;
- `rg -n "LAWYER REVIEW" apps/www/convex/seed.ts` lists all seven clause names.

### Step 6 — Template port: richtext FAQ in `marketing-site` [agent]

Note: `launch-cross-spec-decisions.md` decision 6 (2026-11-07) still says `@vexcms/richtext-plate`
stays out of `marketing-site`. That row is stale. Today the base template depends on
`@vexcms/richtext-plate`, and `marketing-site/src/vex.config.ts` sets `editor: plateEditor()`;
both came from the 2026-11-27 `posts` example sync (`harness-changelog.md`). This step adds a
second richtext consumer, the FAQ block, and Step 7 amends decision 6 to match.

Why: `apps/www` is the marketing overlay's source of truth; the FAQ block must not drift
(developer chose to port in this spec).
Verify: `node scripts/template-diff.mjs --app apps/www` shows no FAQ/richtext drift;
`node scripts/scaffold-smoke.mjs --bare` and `node scripts/scaffold-smoke.mjs` exit 0.

- [ ] New `packages/create-vexcms/templates/marketing-site/src/lib/richTextNodes.ts`
- [ ] New `packages/create-vexcms/templates/marketing-site/src/components/RichTextContent.tsx`
- [ ] `packages/create-vexcms/templates/marketing-site/src/vexcms/blocks/FAQ/config.ts` —
      `answer: richtext(...)`, defaults through the builders
- [ ] `packages/create-vexcms/templates/marketing-site/src/vexcms/blocks/FAQ/index.tsx` —
      renders `RichTextContent` instead of `{faq.answer}`
- [ ] `packages/create-vexcms/templates/marketing-site/convex/seed.ts` — every FAQ answer
      through the builders (same words); the "Is it production ready?" answer's "richtext …
      [is] planned, not built" clause corrected, since richtext now ships
- [ ] Regenerate `packages/create-vexcms/templates/marketing-site/convex/_generated/*`,
      `convex/vex.schema.ts`, `src/vex.types.ts`
- [ ] `.agent/docs/specs/2026-08-31-wp2-cli-templates/spec.md` — translation-table row (none
      exists yet for `richTextNodes.ts`/`RichTextContent.tsx`; add one)
- [ ] `.agent/docs/harness-changelog.md` — one line recording the sync

#### Ownership and scope

Per the template-sync skill's base/overlay boundary, the FAQ block, `convex/seed.ts` and the
richtext helper files all belong to `marketing-site` (pages/blocks/site content), not
`base-nextjs` — `richTextNodes.ts`/`RichTextContent.tsx` exist in `apps/www` only to serve FAQ
answers and policy documents; `apps/test` (base's paradigm source) has no FAQ block and no
policies, so there is nothing in `base-nextjs` to touch. Per spec.md Out of Scope, only the
richtext FAQ block is ported — `policies`, `/terms`, `/refunds`, `/privacy`, `/founding`,
`/services` and their routes/components stay `apps/www`-only.

#### packages/create-vexcms/templates/marketing-site/src/lib/richTextNodes.ts

New file: verbatim copy of `apps/www/src/lib/richTextNodes.ts` once Step 2 lands. No
translation needed — the template's `tsconfig.json` resolves the same `"~/*"` alias as
`apps/www/tsconfig.json` (both `["./src/*"]`), and the builders import only from
`@vexcms/core`, which is already a `base-nextjs` dependency carried into every marketing
scaffold. Confirm the exact export names (`paragraph`, `heading`, `bulletItem`, `link`) and the
`RichTextDocument`/`RichTextInline` type imports against whatever Step 2 actually ships in www
before copying — this port must be byte-identical, not re-derived.

#### packages/create-vexcms/templates/marketing-site/src/components/RichTextContent.tsx

New file: verbatim copy of `apps/www/src/components/RichTextContent.tsx` once Step 2 lands.
Same alias, same `@vexcms/richtext-plate/render` import (already a `base-nextjs` dependency, see
the CONFLICT note above), same `"use client"` + `useRouter` same-origin link delegation. No
translation needed.

#### packages/create-vexcms/templates/marketing-site/src/vexcms/blocks/FAQ/config.ts

`answer: text({ label: "Answer", required: true })` becomes
`answer: richtext({ label: "Answer", required: true })` (import `richtext` from `@vexcms/core`
alongside the existing `array`, `defineBlock`, `group`, `text` imports). Each of the six
`defaultValue` items' `answer: "..."` string becomes `answer: paragraph("...")` built through
`richTextNodes.ts` (import `paragraph` from `~/lib/richTextNodes`), preserving the exact
existing wording for five of the six answers. The sixth — "Is it production ready?" — currently
reads (verbatim, from the file read above): "No. Everything ships as 0.1.0-alpha. Versioning,
drafts, and live preview are in progress. There are 12 field types today; richtext, json, tabs,
and ui are planned, not built. See the roadmap." That sentence is now false: richtext ships
(Steps 2–3 of this spec, and the 2026-11-27 posts-example sync). Reword to
`paragraph("No. Everything ships as 0.1.0-alpha. Versioning, drafts, and live preview are in progress. There are 13 field types today; json, tabs, and ui are planned, not built. See the roadmap.")`
— field-type count and the removed `richtext,` are the only wording changes; confirm the
current shipped field count against `packages/core/src/fields/index.ts`'s exports before fixing
the number literally.

#### packages/create-vexcms/templates/marketing-site/src/vexcms/blocks/FAQ/index.tsx

One edit: the `AccordionContent` child `{faq.answer}` becomes
`<RichTextContent className="max-w-[68ch] pt-3 pb-[18px] text-[15px] leading-[1.65] text-muted-foreground" content={faq.answer} />`,
moving the existing `className` off `AccordionContent` onto `RichTextContent` (mirror whatever
www's own FAQ/index.tsx does in Step 3 — read it once Step 3 lands and match exactly, including
whether the className stays split across both elements or moves wholesale). Add
`import { RichTextContent } from "~/components/RichTextContent"` to the import block.

#### packages/create-vexcms/templates/marketing-site/convex/seed.ts

Add `import { paragraph } from "~/lib/richTextNodes"` (or the correct relative path this file
uses for `~/` imports inside `convex/`; confirm — Convex functions directories typically can't
use the `~/` tsconfig alias the same way app code does, so check an existing `convex/seed.ts`
import of a `src/` module, e.g. its `BLOCK_SLUG_FAQ` import from `../src/vexcms/blocks/constants`
pattern, and use a matching relative path like `../src/lib/richTextNodes`). Each of the six
`answer: "..."` string literals in the `home-faq` block (lines ~986–1015 above) becomes
`answer: paragraph("...")` with the same wording, except the "Is it production ready?" answer
gets the same `richtext,`-removed / field-count correction applied in `FAQ/config.ts` above (the
seed and the block default must say the same thing once richtext ships).

#### Regenerating `convex/_generated/*`, `convex/vex.schema.ts`, `src/vex.types.ts`

The skill's generic instruction ("scaffold to a tmp dir, run `vex generate`, and copy back") is
imprecise for this change: `packages/cli/src/commands/generate.ts` (`vex generate`) calls only
`writeVexTypes`, which refreshes `src/vex.types.ts` — it deliberately does not touch
`convex/vex.schema.ts` or `convex/_generated/*` (`packages/cli/src/lib/generateSchema.ts`'s
`writeSchemaAndSync`, invoked by `vex dev`/`vex deploy`, owns those). Do NOT copy these three
files from `apps/www` — www carries `posts` and `policies` collections the template doesn't
have, so its generated schema/types would be wrong for a scaffold. Instead:
1. `node packages/create-vexcms/dist/index.js create /tmp/vex-faq-regen --template marketing-site --yes` (or the dev-mode equivalent the CLI test harness uses — check `scripts/scaffold-smoke.mjs` for the exact invocation and mirror it) to materialize a throwaway scaffold with the edited `FAQ/config.ts` already applied (edit the template source first, then scaffold from it).
2. Install deps, provision a throwaway Convex dev deployment in that tmp dir (`npx convex dev --once` or equivalent, per the scaffold's own `.env.local` bootstrap), then run `pnpm vex:dev` (= `vex dev --once`, which both generates and pushes) to produce `convex/vex.schema.ts`, `convex/_generated/*` and `src/vex.types.ts` against that throwaway deployment.
3. Copy those three outputs back into `packages/create-vexcms/templates/marketing-site/`, verbatim — this is the "all three move together" rule the skill states, and matters here because `answer` flips from a `text()`-literal union-free string field to `richtext()`, changing `FaqBlock`'s type in `vex.types.ts` and the `answer` field's shape in `vex.schema.ts`.
4. Discard the tmp scaffold.

#### .agent/docs/specs/2026-08-31-wp2-cli-templates/spec.md

No existing translation-table row names `richTextNodes.ts` or `RichTextContent.tsx` (grepped;
no hits). Add one row to the table (same format as its neighboring rows) stating:
`apps/www/src/lib/richTextNodes.ts` → `templates/marketing-site/src/lib/richTextNodes.ts`
(verbatim copy, overlay-owned) and `apps/www/src/components/RichTextContent.tsx` →
`templates/marketing-site/src/components/RichTextContent.tsx` (verbatim copy, overlay-owned) —
both ride the marketing overlay only, same boundary as the FAQ block itself.

#### .agent/docs/harness-changelog.md

Append one line, same format as the existing entries (see the file's tail), e.g.:
`- 2026-11-29 — templates/marketing-site/{src/lib/richTextNodes.ts (new),
src/components/RichTextContent.tsx (new), src/vexcms/blocks/FAQ/{config.ts,index.tsx},
convex/seed.ts, convex/vex.schema.ts, convex/_generated/*, src/vex.types.ts}, wp2 translation
table (2 new rows) — ported the FAQ richtext answer field from apps/www (LEGAL spec) so the
template doesn't drift; also fixed the template's own "Is it production ready?" FAQ copy, which
still claimed richtext was unbuilt. Trigger: "port the richtext FAQ to the marketing-site
template".`

#### adoptionSteps.ts impact

`packages/cli/src/lib/doctor/adoptionSteps.ts` renders `base-nextjs` files for the
add-to-existing-app guide and `vex doctor`. This step touches only `marketing-site` files
(`FAQ/config.ts`, `FAQ/index.tsx`, `seed.ts`, the two new `src/lib`/`src/components` files, and
the three regenerated artifacts) — none of them are base files, so `adoptionSteps.ts` and
`REQUIRED_DEPENDENCIES` need no edit. Confirm by grepping `adoptionSteps.ts` for `FAQ`,
`richTextNodes`, or `RichTextContent` before closing this step; expect zero hits.

Verify: `node scripts/template-diff.mjs --app apps/www` shows no FAQ/richtext drift (run after
Steps 2–3 land in www, since the diff compares against the app); `node scripts/scaffold-smoke.mjs --bare`
and `node scripts/scaffold-smoke.mjs` both exit 0; `pnpm --filter @vexcms/cli test` and
`pnpm --filter docs build` (only required if `adoptionSteps.ts` or `REQUIRED_DEPENDENCIES`
changed — expected not to, per the note above, but run them to confirm the zero-hit grep was
right).

### Step 7 — Docs and cross-spec records [agent]

- [ ] `README.md` `## Sponsors`: one line linking `/founding` and `/services`
- [ ] `.agent/docs/specs/2026-11-06-public-presence/public-copy.md`: § Footer rows; § Contact addresses
- [ ] `.agent/docs/product/v0.1.0-final-sprint.md`: § 5 Groups, § 7 the prod `pages` wipe, the PAY and NOTIFY prompts
- [ ] `launch-cross-spec-decisions.md` decision 6: amend the stale "`@vexcms/richtext-plate` stays out of the marketing template" (the 2026-11-27 `posts` template sync already put it there; Step 6 adds the FAQ as a second consumer)
- [ ] `.agent/docs/product/launch-cross-spec-decisions.md`: LEGAL decisions table
- [ ] `rg` sweep: no price or terms wording in tracked files outside `apps/www/convex/seed.ts`

#### README.md

One edit. In `## Sponsors`, after the paragraph ending "please sponsor.", add:

```markdown
To back the project directly, become a [founding member](https://vexcms.dev/founding). To have a
site built on VexCMS, see [services](https://vexcms.dev/services).
```

#### .agent/docs/specs/2026-11-06-public-presence/public-copy.md

Two edits.

**1 — § Footer `links`.** Renumber the rows to the Decision 16 order. New rows:

```markdown
| 13 | Terms | `/terms` | legal-pages step 5 |
| 14 | Refunds | `/refunds` | legal-pages step 5 |
| 15 | Privacy | `/privacy` | launch-infrastructure step 13 |
| 16 | Accessibility | `/accessibility` | quality-pass step 11 |
| 17 | Founding | `/founding` | legal-pages step 5 |
| 18 | Services | `/services` | legal-pages step 5 |
| 19 | Convex | `https://convex.dev` | existing |
| 20 | Convex docs | `https://docs.convex.dev` | existing |
```

**2 — § Contact.** Append:

```markdown
- support@vexcms.dev — terms, refunds and purchase support.
- business@vexcms.dev — founding members, including the public listing and opting out of it.
- agency@vexcms.dev — services inquiries.
```

#### .agent/docs/product/v0.1.0-final-sprint.md

Four edits.

**1 — § 5 Google Workspace, the Groups item.** Add `business@` (founding members and the listing
opt-out, named on `/founding`) to the list of groups.

**2 — § 7 Phase E.** Insert before the `LI-8` item:

```markdown
- [ ] Before the merge that deploys LEGAL: empty prod `pages` (FAQ `answer` became richtext and
      Convex rejects the push while string answers exist):
      `printf '' > /tmp/empty.jsonl && pnpm --filter www exec convex import --prod --table pages --replace -y /tmp/empty.jsonl`.
      Then deploy, then `seed:reinit --prod` (LI-8). Public pages 404 between the wipe and the reinit
```

**3 — PAY prompt.** After "Handle refunds: a refunded buyer leaves the Founding members list.",
add: "Listing consent follows LEGAL: opt-in after checkout, a buyer-chosen display name (never the
billing name), opt-out by email to business@, removal on refund; the privacy notice already states
this."

**4 — NOTIFY prompt.** After "No personal data beyond what I need to act (no card data, no full
addresses).", add: "LEGAL's privacy notice does not name Discord: Discord posts carry no buyer
name or email, only the event type, amount and a dashboard link."

#### .agent/docs/product/launch-cross-spec-decisions.md

Append a section at the end:

```markdown
## LEGAL (2026-11-29)

| # | Topic | Decision | Specs that change |
|---|---|---|---|
| L1 | Legal entity on the site | `LEGAL_ENTITY_NAME` in `apps/www/convex/seed.ts` is `VexCMS LLC` from the start. Submit the domain to Paddle's review only after the state confirms the LLC-2 rename and Paddle's name of record is updated. | PAY, phase C/E |
| L2 | Founding members listing | Opt-in after checkout; a display name the buyer chooses, never the billing name; opt-out by email to business@; removed on refund. | PAY |
| L3 | Discord | Receives no personal data, only the event type, amount and a dashboard link. The privacy notice doesn't name Discord. | NOTIFY |
| L4 | Prod `pages` wipe | FAQ `answer` is richtext, so prod `pages` is emptied before the deploy that ships it, then reseeded (final sprint § 7). | phase E |
| L5 | Policies | Terms, refunds and privacy are `policies` documents at `/terms`, `/refunds` and `/privacy`, and open in a modal on soft navigation. The old `privacy` page row is gone. | REVIEW |
```

Verify:
- `rg -n "founding|services" README.md` shows the new line;
- the price sweep finds no hits outside `apps/www/convex/seed.ts` and the git-ignored business folder:
  `rg -n '\$[0-9]' --glob '!apps/www/convex/seed.ts' --glob '!.agent/docs/business/**' .agent/docs/specs/2026-11-29-legal-pages-founding-services README.md .agent/docs/product/v0.1.0-final-sprint.md .agent/docs/product/launch-cross-spec-decisions.md .agent/docs/specs/2026-11-06-public-presence/public-copy.md`.

### Step 8 — Live verification [agent]

- [ ] SSR: `curl -s http://localhost:3030/terms | rg -c "merchant of record"` returns 1 or more; `/refunds` and `/privacy` carry their last section heading in the HTML.
- [ ] Footer → modal (browser tool, :3030): click Terms; the URL becomes `/terms`, a dialog titled "Terms of service" scrolls inside itself, Esc returns to the previous URL, reload on `/terms` renders the full page.
- [ ] In-text link: on `/founding`, the "What are the terms?" answer's `/terms` link opens the modal.
- [ ] Home: the "What does it cost?" answer links to `/founding` and `/services`, both 200; footer order as specified; header nav unchanged.
- [ ] axe: `pnpm --filter www exec playwright test e2e/axe.e2e.ts -g "/(terms|refunds|privacy|founding|services) "` against the running :3030, 0 violations.
- [ ] No console error or Next.js issue badge on the changed pages.

Verify: every item above observed and recorded in the board's LEGAL-8 Notes.

### Step 9 — Manual checklist [agent]

- [ ] After Step 8 passes, write `manual-checklist.md` in this spec directory (format: `.agent/skills/dev-spec/references/manual-checklist.md`) from the code as built
- [ ] Mark each row ✅/❌/☐ from what the agent actually ran; hand the ☐/❌ rows to the developer

Verify: `manual-checklist.md` exists with every row marked.

## Verification

- `pnpm --filter www typecheck && pnpm --filter www lint && pnpm --filter www test`
- `node scripts/scaffold-smoke.mjs --bare && node scripts/scaffold-smoke.mjs`
- `manual-checklist.md`: the developer's acceptance pass
