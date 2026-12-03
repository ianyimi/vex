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
        policy={{ body: [], lastUpdated: Date.UTC(2026, 10, 29), slug: "terms", title: "Terms of Service" }}
      />,
    )

    expect(await screen.findByRole("dialog", { name: "Terms of Service" })).toBeInTheDocument()
    expect(screen.getByTestId("policy-body")).toBeInTheDocument()
    expect(screen.getByText("Last updated November 29, 2026")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open as page" })).toHaveAttribute("href", "/terms")
  })

  it("calls router.back() when the dialog's close button is clicked", async () => {
    render(<PolicyModal policy={{ body: [], lastUpdated: Date.UTC(2026, 10, 29), slug: "terms", title: "Terms" }} />)
    await screen.findByRole("dialog")

    fireEvent.click(screen.getByRole("button", { name: "Close" }))

    expect(backMock).toHaveBeenCalledOnce()
  })
})
