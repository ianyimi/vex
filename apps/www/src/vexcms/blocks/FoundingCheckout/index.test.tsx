import type { FunctionReference } from "convex/server"

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { getFunctionName } from "convex/server"

import type { FoundingCheckoutBlock } from "~/vex.types"

import FoundingCheckoutBlockRenderer from "."

const mocks = vi.hoisted(() => ({
  availability: undefined as undefined | { priceId: null | string; status: "open" | "soldOut" | "unavailable" },
  env: { NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: "test_token" as string | undefined, NEXT_PUBLIC_PADDLE_ENV: "sandbox" as string | undefined },
  listingStatus: { githubUsername: null, state: "pending" } as undefined | { githubUsername: null | string; state: string },
  openPaddleCheckout: vi.fn(),
}))

vi.mock("convex/react", () => ({
  useMutation: () => vi.fn(),
  useQuery: (reference: FunctionReference<"query">) =>
    getFunctionName(reference) === "founding/checkout:availability" ? mocks.availability : mocks.listingStatus,
}))
vi.mock("@vexcms/paddle/client", () => ({ openPaddleCheckout: mocks.openPaddleCheckout }))
vi.mock("~/env.mjs", () => ({ env: mocks.env }))

const block: FoundingCheckoutBlock = {
  blockType: "founding_checkout",
  buttonLabel: "Back the project",
  consentLabel: "List me in the README.",
  displayNameLabel: "Display name",
  errorLabel: "The checkout couldn't open.",
  githubUsernameError: "Not a GitHub username.",
  githubUsernameHint: "For bug-report priority.",
  githubSavedLabel: "Bug reports from @{username} get priority.",
  githubUsernameLabel: "GitHub username",
  heading: "Founding member",
  id: "founding-checkout",
  items: [],
  listedBody: "You're on the list.",
  note: "One-time payment.",
  optInBody: "Optional.",
  optInButtonLabel: "Save",
  optInHeading: "Your details",
  overCapBody: "We've refunded it in full.",
  pendingLabel: "Confirming purchase…",
  savedBody: "Saved.",
  soldOutLabel: "Every founding seat is taken.",
  successBody: "Paddle has emailed your receipt.",
  successHeading: "Thank you for backing VexCMS",
  unavailableLabel: "Checkout isn't open yet.",
}

async function completeCheckout(transactionId: string) {
  const { handlers } = mocks.openPaddleCheckout.mock.calls[0]?.[0] as { handlers: { onCompleted: (id: string) => void } }
  await act(async () => {
    handlers.onCompleted(transactionId)
  })
}

describe("FoundingCheckout block", () => {
  beforeEach(() => {
    mocks.availability = undefined
    mocks.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN = "test_token"
    mocks.env.NEXT_PUBLIC_PADDLE_ENV = "sandbox"
    mocks.listingStatus = { githubUsername: null, state: "pending" }
    mocks.openPaddleCheckout.mockReset()
    window.history.replaceState(null, "", "/founding")
  })
  afterEach(cleanup)

  it("renders a disabled button while availability loads and never touches Paddle before a click", () => {
    render(<FoundingCheckoutBlockRenderer block={block} />)

    expect(screen.getByRole("button", { name: "Back the project" })).toBeDisabled()
    expect(mocks.openPaddleCheckout).not.toHaveBeenCalled()
  })

  it("sends the GitHub username and, with consent, the display name along with the checkout", () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    render(<FoundingCheckoutBlockRenderer block={block} />)

    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "@octocat" } })
    fireEvent.click(screen.getByRole("checkbox", { name: "List me in the README." }))
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: " Octo " } })
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))

    expect(mocks.openPaddleCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        customData: { githubUsername: "octocat", listingName: "Octo" },
        environment: "sandbox",
        priceId: "pri_founding",
        token: "test_token",
      }),
    )
  })

  it("keeps the checkout closed and flags the field when the GitHub username is invalid", () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    render(<FoundingCheckoutBlockRenderer block={block} />)

    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "not a username" } })
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))

    expect(mocks.openPaddleCheckout).not.toHaveBeenCalled()
    expect(screen.getByLabelText("GitHub username")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByLabelText("GitHub username")).toHaveAccessibleDescription(/Not a GitHub username\./)
  })

  it("swaps the form for the sold-out label in place, keeping the form inert underneath", () => {
    mocks.availability = { priceId: "pri_founding", status: "soldOut" }
    render(<FoundingCheckoutBlockRenderer block={block} />)

    expect(screen.getByText("Every founding seat is taken.")).toBeInTheDocument()
    expect(screen.getByRole("button", { hidden: true, name: "Back the project" }).closest("form")).toHaveAttribute("inert")
  })

  it("keeps the display-name field in place but disabled until the README box is ticked", () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    render(<FoundingCheckoutBlockRenderer block={block} />)

    expect(screen.getByLabelText("Display name")).toBeDisabled()
    fireEvent.click(screen.getByRole("checkbox", { name: "List me in the README." }))
    expect(screen.getByLabelText("Display name")).toBeEnabled()
    expect(screen.getByRole("button", { name: "Back the project" })).toBeDisabled()
  })

  it("shows the unavailable label when this deployment has no client token", () => {
    mocks.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN = undefined
    mocks.availability = { priceId: "pri_founding", status: "open" }
    render(<FoundingCheckoutBlockRenderer block={block} />)

    expect(screen.getByText("Checkout isn't open yet.")).toBeInTheDocument()
  })

  it("asks nothing more after a checkout that carried the details, and shows the saved username", async () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    render(<FoundingCheckoutBlockRenderer block={block} />)
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "octocat" } })
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))
    await completeCheckout("txn_01")

    expect(screen.getByRole("heading", { name: "Thank you for backing VexCMS" })).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent("Confirming purchase…")
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()

    mocks.listingStatus = { githubUsername: "octocat", state: "eligible" }
    cleanup()
    mocks.openPaddleCheckout.mockClear()
    render(<FoundingCheckoutBlockRenderer block={block} />)
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "octocat" } })
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))
    await completeCheckout("txn_01")
    expect(screen.getByRole("status")).toHaveTextContent("Bug reports from @octocat get priority.")
  })

  it("offers the details form after a checkout with no optional fields filled in", async () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    mocks.listingStatus = { githubUsername: null, state: "eligible" }
    render(<FoundingCheckoutBlockRenderer block={block} />)
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))
    await completeCheckout("txn_empty")

    expect(screen.getByLabelText("GitHub username")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("offers the details form after a payment-link checkout, which couldn't carry them", async () => {
    window.history.replaceState(null, "", "/founding?_ptxn=txn_link")
    mocks.availability = { priceId: "pri_founding", status: "open" }
    mocks.listingStatus = { githubUsername: null, state: "eligible" }
    render(<FoundingCheckoutBlockRenderer block={block} />)
    await completeCheckout("txn_link")

    expect(mocks.openPaddleCheckout).toHaveBeenCalledWith(expect.objectContaining({ transactionId: "txn_link" }))
    expect(screen.getByLabelText("GitHub username")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "octocat" } })
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  })

  it("removes _ptxn from the URL on completion so a reload doesn't reopen a paid transaction", async () => {
    window.history.replaceState(null, "", "/founding?_ptxn=txn_link&utm_source=newsletter")
    mocks.availability = { priceId: "pri_founding", status: "open" }
    mocks.listingStatus = { githubUsername: null, state: "eligible" }
    render(<FoundingCheckoutBlockRenderer block={block} />)
    await completeCheckout("txn_link")

    expect(window.location.search).toBe("?utm_source=newsletter")
  })

  it("tells a buyer over the seat cap about the refund", async () => {
    mocks.availability = { priceId: "pri_founding", status: "open" }
    mocks.listingStatus = { githubUsername: null, state: "overCap" }
    render(<FoundingCheckoutBlockRenderer block={block} />)
    fireEvent.click(screen.getByRole("button", { name: "Back the project" }))
    await completeCheckout("txn_02")

    expect(screen.getByRole("status")).toHaveTextContent("We've refunded it in full.")
  })
})
