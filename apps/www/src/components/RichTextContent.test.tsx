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
