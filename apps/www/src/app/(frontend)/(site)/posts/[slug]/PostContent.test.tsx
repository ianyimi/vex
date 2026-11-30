import { api } from "@convex/_generated/api"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Post } from "~/vex.types"

import { PostContent } from "./PostContent"

vi.mock("@convex/_generated/api", () => ({
  api: { posts: { getBySlug: "posts.getBySlug", getBySlugPreview: "posts.getBySlugPreview" } },
}))
vi.mock("@vexcms/richtext-plate/render", () => ({ RichText: () => null }))

const liveDocumentBySlugMock = vi.fn()
vi.mock("~/components/LiveDocumentBySlug", () => ({
  LiveDocumentBySlug: (props: unknown) => liveDocumentBySlugMock(props),
}))

beforeEach(() => {
  liveDocumentBySlugMock.mockReset()
})

describe("PostContent (apps/www)", () => {
  it("passes the posts queries, collection slug, and props through to LiveDocumentBySlug", () => {
    liveDocumentBySlugMock.mockReturnValue(null)
    const initialData: Post[] = []

    render(<PostContent draftMode initialData={initialData} slug="hello-world" />)

    const props = liveDocumentBySlugMock.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(props.collectionSlug).toBe("posts")
    expect(props.publishedQuery).toBe(api.posts.getBySlug)
    expect(props.previewQuery).toBe(api.posts.getBySlugPreview)
    expect(props.initialData).toBe(initialData)
    expect(props.slug).toBe("hello-world")
    expect(props.draftMode).toBe(true)
  })

  it("renders the post's title and body through its render prop", () => {
    liveDocumentBySlugMock.mockImplementation((props: { children: (doc: Pick<Post, "body" | "title">) => unknown }) =>
      props.children({ body: [], title: "Hello" }),
    )

    render(<PostContent initialData={[]} slug="hello-world" />)

    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument()
  })
})
