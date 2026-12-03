import { api } from "@convex/_generated/api"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadDocumentBySlug } from "~/lib/loadDocumentBySlug"

import { PolicyPage } from "./PolicyPage"

vi.mock("@convex/_generated/api", () => ({
  api: { policies: { getBySlug: "policies.getBySlug", getBySlugPreview: "policies.getBySlugPreview" } },
}))
vi.mock("~/lib/loadDocumentBySlug", () => ({ loadDocumentBySlug: vi.fn() }))
vi.mock("~/components/PolicyContent", () => ({ PolicyContent: () => null }))

const loadDocumentBySlugMock = vi.mocked(loadDocumentBySlug)

function policyContentProps(element: unknown): Record<string, unknown> {
  const node = element as { props: { children: unknown[] } }
  const contentNode = node.props.children[1] as { props: Record<string, unknown> }
  return contentNode.props
}

beforeEach(() => {
  loadDocumentBySlugMock.mockReset()
})

describe("PolicyPage (apps/www)", () => {
  it("resolves the policy via loadDocumentBySlug with the policies queries and slug", async () => {
    loadDocumentBySlugMock.mockResolvedValue({
      draftMode: false,
      initialData: [{ _id: "p1", slug: "terms", title: "Terms of Service" }],
    })

    const element = await PolicyPage({ slug: "terms" })

    expect(loadDocumentBySlugMock).toHaveBeenCalledWith({
      previewQuery: api.policies.getBySlugPreview,
      publishedQuery: api.policies.getBySlug,
      slug: "terms",
    })
    const props = policyContentProps(element)
    expect(props.draftMode).toBe(false)
    expect(props.initialData).toEqual([{ _id: "p1", slug: "terms", title: "Terms of Service" }])
  })

  it("renders the vex-session meta tag and forwards draftMode when loadDocumentBySlug reports Draft Mode active", async () => {
    loadDocumentBySlugMock.mockResolvedValue({
      draftMode: true,
      initialData: [{ _id: "p1", slug: "terms", title: "Draft" }],
    })

    const element = await PolicyPage({ slug: "terms" })

    const node = element as { props: { children: unknown[] } }
    const metaNode = node.props.children[0] as false | { props: { content: string; name: string } }
    expect(metaNode).not.toBe(false)
    expect((metaNode as { props: { content: string; name: string } }).props).toEqual({
      content: "1",
      name: "vex-session",
    })
    expect(policyContentProps(element).draftMode).toBe(true)
  })
})
