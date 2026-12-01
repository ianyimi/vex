import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { PLATE_52_DOCUMENT } from "../test/fixtures";
import { RichText } from "./RichText";

afterEach(cleanup);

describe("RichText — content stored under Plate 52", () => {
  it("renders every node of the 52 document with its semantic element", () => {
    const { container } = render(<RichText content={PLATE_52_DOCUMENT} />);

    expect(container.querySelector("h2")?.textContent).toBe("Upgrade heading");
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("italic");

    const items = [...container.querySelectorAll("ul li")].map((li) => li.textContent);
    expect(items).toEqual(["First bullet", "Second bullet"]);

    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("https://docs.vexcms.dev");
    expect(link?.textContent).toBe("docs site");

    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      "https://example.convex.cloud/api/storage/71ade08e-225b-46c2-bd81-dee8dc29e021",
    );
    expect(image?.getAttribute("alt")).toBe("ChatGPT Image Aug 31, 2025, 11_13_14 PM.png");
  });

  it("renders a flat (pre-53) blockquote's text inside the quote", () => {
    const { container } = render(<RichText content={PLATE_52_DOCUMENT} />);

    const quotes = container.querySelectorAll("blockquote");
    expect(quotes).toHaveLength(1);
    expect(quotes[0]?.textContent).toBe("A quoted line");
  });

  it("never nests a list or block inside a <p> (hydration-safe markup)", () => {
    const { container } = render(
      <RichText
        content={[
          ...PLATE_52_DOCUMENT,
          { type: "p", indent: 1, listStyleType: "decimal", children: [{ text: "Step one" }] },
        ]}
      />,
    );

    expect(container.querySelector("p ul, p ol, p div")).toBeNull();
    expect(container.querySelector("ol li")?.textContent).toBe("Step one");
    // The link stays inline in its paragraph rather than becoming its own block.
    expect(container.querySelector("p > a")?.textContent).toBe("docs site");
  });

  it("renders a 53 container blockquote's paragraphs inside the quote", () => {
    const { container } = render(
      <RichText
        content={[
          {
            type: "blockquote",
            children: [
              { type: "p", children: [{ text: "First quoted" }] },
              { type: "p", children: [{ text: "Second quoted" }] },
            ],
          },
        ]}
      />,
    );

    const quotes = container.querySelectorAll("blockquote");
    expect(quotes).toHaveLength(1);
    const paragraphs = [...quotes[0]!.querySelectorAll("p")].map((p) => p.textContent);
    expect(paragraphs).toEqual(["First quoted", "Second quoted"]);
  });

  it("renders content without node ids identically on every render (hydration-safe)", () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const content = [
        { type: "h2", children: [{ text: "Terms" }] },
        { type: "p", children: [{ text: "No stored ids." }] },
      ];
      const first = render(<RichText content={content} />).container.innerHTML;
      cleanup();
      const second = render(<RichText content={content} />).container.innerHTML;

      expect(second).toBe(first);
      expect(first).not.toContain("data-block-id");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("RichText — every node the editor saves", () => {
  it("nests marks on a single leaf", () => {
    const { container } = render(
      <RichText
        content={[
          {
            type: "p",
            children: [{ text: "all", bold: true, italic: true, underline: true, strikethrough: true, code: true }],
          },
        ]}
      />,
    );

    expect(container.querySelector("p > strong > em > u > s > code")?.textContent).toBe("all");
  });

  it("renders an ordered indent list with its start number", () => {
    const { container } = render(
      <RichText
        content={[{ type: "p", indent: 1, listStyleType: "decimal", listStart: 3, children: [{ text: "Third" }] }]}
      />,
    );

    expect(container.querySelector("ol")?.getAttribute("start")).toBe("3");
    expect(container.querySelector("ol > li")?.textContent).toBe("Third");
  });

  it("renders the legacy ul/ol/li list shape", () => {
    const { container } = render(
      <RichText
        content={[
          { type: "ol", children: [{ type: "li", children: [{ text: "One" }] }, { type: "li", children: [{ text: "Two" }] }] },
        ]}
      />,
    );

    expect([...container.querySelectorAll("ol > li")].map((li) => li.textContent)).toEqual(["One", "Two"]);
  });

  it("renders a code block as pre > code with one line per code_line", () => {
    const { container } = render(
      <RichText
        content={[
          {
            type: "code_block",
            children: [
              { type: "code_line", children: [{ text: "const a = 1" }] },
              { type: "code_line", children: [{ text: "const b = 2" }] },
            ],
          },
        ]}
      />,
    );

    expect([...container.querySelectorAll("pre > code > div")].map((line) => line.textContent)).toEqual([
      "const a = 1",
      "const b = 2",
    ]);
  });

  it("gives a target=_blank link rel=noopener noreferrer", () => {
    const { container } = render(
      <RichText
        content={[
          { type: "p", children: [{ type: "a", url: "https://x.dev", target: "_blank", children: [{ text: "x" }] }] },
        ]}
      />,
    );

    const anchor = container.querySelector("a");
    expect(anchor?.getAttribute("target")).toBe("_blank");
    expect(anchor?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("renders a table with header cells and spans", () => {
    const { container } = render(
      <RichText
        content={[
          {
            type: "table",
            children: [
              { type: "tr", children: [{ type: "th", colSpan: 2, children: [{ type: "p", children: [{ text: "Head" }] }] }] },
              {
                type: "tr",
                children: [
                  { type: "td", children: [{ type: "p", children: [{ text: "A" }] }] },
                  { type: "td", children: [{ type: "p", children: [{ text: "B" }] }] },
                ],
              },
            ],
          },
        ]}
      />,
    );

    expect(container.querySelector("table > tbody > tr > th")?.getAttribute("colspan")).toBe("2");
    expect([...container.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["A", "B"]);
  });

  it("renders a horizontal rule and an aligned, sized image", () => {
    const { container } = render(
      <RichText
        content={[
          { type: "hr", children: [{ text: "" }] },
          { type: "img", url: "https://cdn.test/a.png", alt: "A", width: 240, align: "right", children: [{ text: "" }] },
        ]}
      />,
    );

    expect(container.querySelector("hr")).not.toBeNull();
    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("https://cdn.test/a.png");
    expect(image?.getAttribute("alt")).toBe("A");
    expect(image?.parentElement?.style.width).toBe("240px");
    expect(image?.parentElement?.parentElement?.style.float).toBe("right");
  });

  it("renders an unknown node type's children inside a div", () => {
    const { container } = render(<RichText content={[{ type: "callout", children: [{ text: "Note" }] }]} />);

    expect(container.firstElementChild?.firstElementChild?.tagName).toBe("DIV");
    expect(container.textContent).toBe("Note");
  });

  it("returns nothing for an empty document", () => {
    const { container } = render(<RichText content={[]} />);

    expect(container.innerHTML).toBe("");
  });
});
