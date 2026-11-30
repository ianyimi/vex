import type * as VexcmsReactModule from "@vexcms/react"

import { api } from "@convex/_generated/api"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LiveDocumentBySlug } from "./LiveDocumentBySlug"

vi.mock("@convex/_generated/api", () => ({
  api: {
    policies: { getBySlug: "policies.getBySlug", getBySlugPreview: "policies.getBySlugPreview" },
    posts: { getBySlug: "posts.getBySlug", getBySlugPreview: "posts.getBySlugPreview" },
  },
}))
vi.mock("@convex-dev/react-query", () => ({ convexQuery: vi.fn((query: unknown) => ({ query })) }))

const useLivePreviewQueryMock = vi.fn()
vi.mock("@vexcms/react", async (importOriginal) => {
  const actual = await importOriginal<typeof VexcmsReactModule>()
  return { ...actual, useLivePreviewQuery: (...args: unknown[]) => useLivePreviewQueryMock(...args) }
})

beforeEach(() => {
  useLivePreviewQueryMock.mockReset()
})

describe("LiveDocumentBySlug", () => {
  it("renders NotFoundContent instead of a blank page when the document disappears", () => {
    useLivePreviewQueryMock.mockReturnValue({ data: undefined })

    render(
      <LiveDocumentBySlug
        collectionSlug="posts"
        initialData={[]}
        previewQuery={api.posts.getBySlugPreview}
        publishedQuery={api.posts.getBySlug}
        slug="vanished"
      >
        {() => <p>never rendered</p>}
      </LiveDocumentBySlug>,
    )

    expect(screen.getByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByText("never rendered")).not.toBeInTheDocument()
  })

  it("renders children with the resolved document when the query resolves", () => {
    useLivePreviewQueryMock.mockReturnValue({ data: { title: "Hello" } })

    render(
      <LiveDocumentBySlug
        collectionSlug="posts"
        initialData={[]}
        previewQuery={api.posts.getBySlugPreview}
        publishedQuery={api.posts.getBySlug}
        slug="hello-world"
      >
        {(doc) => <h1>{doc.title}</h1>}
      </LiveDocumentBySlug>,
    )

    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument()
    expect(screen.queryByText("Page not found")).not.toBeInTheDocument()
  })

  it("selects previewQuery (not publishedQuery) on its first render when the server already rendered it via draftMode", () => {
    useLivePreviewQueryMock.mockReturnValue({ data: { title: "Draft" } })

    render(
      <LiveDocumentBySlug
        collectionSlug="posts"
        draftMode
        initialData={[]}
        previewQuery={api.posts.getBySlugPreview}
        publishedQuery={api.posts.getBySlug}
        slug="never-published"
      >
        {() => null}
      </LiveDocumentBySlug>,
    )

    const queryOptions = useLivePreviewQueryMock.mock.calls.at(-1)?.[0] as { query: unknown }
    expect(queryOptions.query).toBe("posts.getBySlugPreview")
  })

  it("passes placeholderData: keepPreviousData and the collectionSlug through to useLivePreviewQuery", () => {
    useLivePreviewQueryMock.mockReturnValue({ data: { title: "Hello" } })

    render(
      <LiveDocumentBySlug
        collectionSlug="policies"
        initialData={[]}
        previewQuery={api.policies.getBySlugPreview}
        publishedQuery={api.policies.getBySlug}
        slug="terms"
      >
        {() => null}
      </LiveDocumentBySlug>,
    )

    const lastCall = useLivePreviewQueryMock.mock.calls.at(-1) as [{ placeholderData: unknown }, string]
    expect(typeof lastCall[0].placeholderData).toBe("function")
    expect(lastCall[1]).toBe("policies")
  })
})
