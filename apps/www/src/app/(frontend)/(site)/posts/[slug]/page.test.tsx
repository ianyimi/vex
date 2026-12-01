import { api } from "@convex/_generated/api"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadDocumentBySlug } from "~/lib/loadDocumentBySlug"

import PostPage from "./page"

vi.mock("@convex/_generated/api", () => ({
  api: { posts: { getBySlug: "posts.getBySlug", getBySlugPreview: "posts.getBySlugPreview" } },
}))
vi.mock("~/lib/loadDocumentBySlug", () => ({ loadDocumentBySlug: vi.fn() }))
vi.mock("~/lib/metadata", () => ({ generatePostMetadata: vi.fn() }))
vi.mock("./PostContent", () => ({ PostContent: () => null }))

const loadDocumentBySlugMock = vi.mocked(loadDocumentBySlug)

function postContentProps(element: unknown): Record<string, unknown> {
  const node = element as { props: { children: unknown[] } }
  const contentNode = node.props.children[1] as { props: Record<string, unknown> }
  return contentNode.props
}

beforeEach(() => {
  loadDocumentBySlugMock.mockReset()
})

describe("PostPage (apps/www)", () => {
  it("resolves the post via loadDocumentBySlug with the posts queries and slug", async () => {
    loadDocumentBySlugMock.mockResolvedValue({
      draftMode: false,
      initialData: [{ _id: "p1", slug: "launch", title: "Launch" }],
    })

    const element = await PostPage({ params: Promise.resolve({ slug: "launch" }) })

    expect(loadDocumentBySlugMock).toHaveBeenCalledWith({
      previewQuery: api.posts.getBySlugPreview,
      publishedQuery: api.posts.getBySlug,
      slug: "launch",
    })
    const props = postContentProps(element)
    expect(props.draftMode).toBe(false)
    expect(props.initialData).toEqual([{ _id: "p1", slug: "launch", title: "Launch" }])
  })

  it("renders the vex-session meta tag and forwards draftMode when loadDocumentBySlug reports Draft Mode active", async () => {
    loadDocumentBySlugMock.mockResolvedValue({
      draftMode: true,
      initialData: [{ _id: "p1", slug: "launch", title: "Draft" }],
    })

    const element = await PostPage({ params: Promise.resolve({ slug: "launch" }) })

    const node = element as { props: { children: unknown[] } }
    const metaNode = node.props.children[0] as false | { props: { content: string; name: string } }
    expect(metaNode).not.toBe(false)
    expect((metaNode as { props: { content: string; name: string } }).props).toEqual({
      content: "1",
      name: "vex-session",
    })
    expect(postContentProps(element).draftMode).toBe(true)
  })
})
