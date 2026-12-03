import { api } from "@convex/_generated/api"
import { fetchQuery } from "convex/nextjs"
import { draftMode } from "next/headers"
import { notFound } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getToken } from "~/auth/server"
import { vex } from "~/lib/vex"

import { loadDocumentBySlug } from "./loadDocumentBySlug"

vi.mock("~/lib/vex", () => ({ vex: { query: vi.fn() } }))
vi.mock("~/auth/server", () => ({ getToken: vi.fn() }))
vi.mock("convex/nextjs", () => ({ fetchQuery: vi.fn() }))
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

/** A typed fake of `draftMode()`'s resolved value — `DraftMode`'s own class type isn't
 * exported from `next/headers`, so this mirrors its public shape directly; `enable`/
 * `disable` are unused by `loadDocumentBySlug`, no-ops here. */
interface FakeDraftMode {
  isEnabled: boolean;
  enable: () => void;
  disable: () => void;
}

function fakeDraftMode(isEnabled: boolean): FakeDraftMode {
  return { isEnabled, enable: vi.fn(), disable: vi.fn() }
}

beforeEach(() => {
  vexQuery.mockReset()
  draftModeMock.mockReset()
  notFoundMock.mockClear()
  getTokenMock.mockReset()
  fetchQueryMock.mockReset()
})

describe("loadDocumentBySlug", () => {
  it("404s a missing document outside Draft Mode, never calling fetchQuery", async () => {
    draftModeMock.mockResolvedValue(fakeDraftMode(false))
    vexQuery.mockResolvedValue([])

    await expect(
      loadDocumentBySlug({
        previewQuery: api.policies.getBySlugPreview,
        publishedQuery: api.policies.getBySlug,
        slug: "terms",
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND")
    expect(notFoundMock).toHaveBeenCalledOnce()
    expect(fetchQueryMock).not.toHaveBeenCalled()
  })

  it("resolves the published document outside Draft Mode without calling fetchQuery", async () => {
    draftModeMock.mockResolvedValue(fakeDraftMode(false))
    vexQuery.mockResolvedValue([{ _id: "p1", slug: "terms", title: "Terms of Service" }])

    const result = await loadDocumentBySlug({
      previewQuery: api.policies.getBySlugPreview,
      publishedQuery: api.policies.getBySlug,
      slug: "terms",
    })

    expect(notFoundMock).not.toHaveBeenCalled()
    expect(fetchQueryMock).not.toHaveBeenCalled()
    expect(vexQuery).toHaveBeenCalledWith(api.policies.getBySlug, { slug: "terms" })
    expect(result).toEqual({
      draftMode: false,
      initialData: [{ _id: "p1", slug: "terms", title: "Terms of Service" }],
    })
  })

  it("fetches the draft via previewQuery with the editor's token in Draft Mode, skipping the published query and the 404 entirely", async () => {
    draftModeMock.mockResolvedValue(fakeDraftMode(true))
    getTokenMock.mockResolvedValue("editor-token")
    fetchQueryMock.mockResolvedValue([{ _id: "p1", slug: "terms", title: "Draft" }])

    const result = await loadDocumentBySlug({
      previewQuery: api.policies.getBySlugPreview,
      publishedQuery: api.policies.getBySlug,
      slug: "terms",
    })

    expect(fetchQueryMock).toHaveBeenCalledWith(api.policies.getBySlugPreview, { slug: "terms" }, { token: "editor-token" })
    expect(vexQuery).not.toHaveBeenCalled()
    expect(notFoundMock).not.toHaveBeenCalled()
    expect(result).toEqual({
      draftMode: true,
      initialData: [{ _id: "p1", slug: "terms", title: "Draft" }],
    })
  })

  it("fetches the draft with no token option when getToken resolves undefined", async () => {
    draftModeMock.mockResolvedValue(fakeDraftMode(true))
    getTokenMock.mockResolvedValue(undefined)
    fetchQueryMock.mockResolvedValue([])

    await loadDocumentBySlug({
      previewQuery: api.posts.getBySlugPreview,
      publishedQuery: api.posts.getBySlug,
      slug: "launch",
    })

    expect(fetchQueryMock).toHaveBeenCalledWith(api.posts.getBySlugPreview, { slug: "launch" }, undefined)
  })
})
