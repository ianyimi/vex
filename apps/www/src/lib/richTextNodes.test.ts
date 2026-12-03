import { cleanup, render } from "@testing-library/react"
import { createElement } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { RichText } from "@vexcms/richtext-plate/render"

import { bulletItem, heading, link, paragraph } from "./richTextNodes"

afterEach(cleanup)

describe("richTextNodes", () => {
  it("paragraph wraps strings and link nodes as a 'p' node's children", () => {
    expect(paragraph("See the ", link({ url: "/terms", text: "terms" }), ".")).toEqual({
      type: "p",
      children: [
        { text: "See the " },
        { type: "a", url: "/terms", children: [{ text: "terms" }] },
        { text: "." },
      ],
    })
  })

  it("heading picks the h2/h3 type from level", () => {
    expect(heading({ level: 2, text: "Refunds" })).toEqual({
      type: "h2",
      children: [{ text: "Refunds" }],
    })
    expect(heading({ level: 3, text: "Scope" })).toEqual({
      type: "h3",
      children: [{ text: "Scope" }],
    })
  })

  it("bulletItem produces a Plate indent-list paragraph", () => {
    expect(bulletItem("First bullet")).toEqual({
      type: "p",
      indent: 1,
      listStyleType: "disc",
      children: [{ text: "First bullet" }],
    })
  })

  it("link produces an 'a' node with a single text leaf", () => {
    expect(link({ url: "/refunds", text: "refund policy" })).toEqual({
      type: "a",
      url: "/refunds",
      children: [{ text: "refund policy" }],
    })
  })

  it("renders a document built from the builders as semantic HTML", () => {
    const document = [
      heading({ level: 2, text: "Refunds" }),
      paragraph("See the ", link({ url: "/terms", text: "terms" }), " page."),
      bulletItem("First bullet"),
      bulletItem("Second bullet"),
    ]

    const { container } = render(createElement(RichText, { content: document }))

    expect(container.querySelector("h2")?.textContent).toBe("Refunds")

    const anchor = container.querySelector("a")
    expect(anchor?.getAttribute("href")).toBe("/terms")
    expect(anchor?.textContent).toBe("terms")

    const items = [...container.querySelectorAll("ul li")].map((li) => li.textContent)
    expect(items).toEqual(["First bullet", "Second bullet"])
  })
})
