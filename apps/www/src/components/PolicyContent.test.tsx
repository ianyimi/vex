import { api } from "@convex/_generated/api"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Policy } from "~/vex.types"

import { PolicyContent } from "./PolicyContent"

vi.mock("@convex/_generated/api", () => ({
  api: { policies: { getBySlug: "policies.getBySlug", getBySlugPreview: "policies.getBySlugPreview" } },
}))
vi.mock("~/components/RichTextContent", () => ({ RichTextContent: () => null }))

const liveDocumentBySlugMock = vi.fn()
vi.mock("~/components/LiveDocumentBySlug", () => ({
  LiveDocumentBySlug: (props: unknown) => liveDocumentBySlugMock(props),
}))

beforeEach(() => {
  liveDocumentBySlugMock.mockReset()
})

describe("PolicyContent (apps/www)", () => {
  it("passes the policies queries, collection slug, and props through to LiveDocumentBySlug", () => {
    liveDocumentBySlugMock.mockReturnValue(null)
    const initialData: Policy[] = []

    render(<PolicyContent draftMode initialData={initialData} slug="terms" />)

    const props = liveDocumentBySlugMock.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(props.collectionSlug).toBe("policies")
    expect(props.publishedQuery).toBe(api.policies.getBySlug)
    expect(props.previewQuery).toBe(api.policies.getBySlugPreview)
    expect(props.initialData).toBe(initialData)
    expect(props.slug).toBe("terms")
    expect(props.draftMode).toBe(true)
  })

  it("renders the policy's title and last-updated date through its render prop", () => {
    liveDocumentBySlugMock.mockImplementation(
      (props: { children: (doc: Pick<Policy, "body" | "lastUpdated" | "title">) => unknown }) =>
        props.children({ body: [], lastUpdated: Date.UTC(2026, 10, 29), title: "Terms of Service" }),
    )

    render(<PolicyContent initialData={[]} slug="terms" />)

    expect(screen.getByRole("heading", { name: "Terms of Service" })).toBeInTheDocument()
    expect(screen.getByText("Last updated November 29, 2026")).toBeInTheDocument()
  })
})
