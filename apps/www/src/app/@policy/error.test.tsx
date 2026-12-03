import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest"

import PolicyModalError from "./error"

describe("PolicyModalError", () => {
  let originalLocation: Location
  let assignSpy: Mock

  beforeEach(() => {
    originalLocation = window.location
    assignSpy = vi.fn()
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, href: "http://localhost:3030/privacy", assign: assignSpy },
    })
    vi.spyOn(console, "error").mockImplementation(() => undefined)
  })

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation })
    vi.restoreAllMocks()
  })

  it("renders nothing and fully loads the policy URL instead of the failed modal", () => {
    const { container } = render(<PolicyModalError error={new Error("Convex unreachable")} />)

    expect(container.innerHTML).toBe("")
    expect(assignSpy).toHaveBeenCalledWith("http://localhost:3030/privacy")
  })
})
