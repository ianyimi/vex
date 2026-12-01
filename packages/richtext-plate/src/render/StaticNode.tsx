import { createElement, type CSSProperties, type ReactNode } from "react";

import type { RichTextElement, RichTextText } from "@vexcms/core";

const UNORDERED_LIST_STYLE_TYPES: Record<string, true> = {
  disc: true,
  circle: true,
  square: true,
  "disclosure-open": true,
  "disclosure-closed": true,
};

const HEADING_STYLES: Record<string, CSSProperties> = {
  h1: { fontSize: "2em", fontWeight: 700, margin: "24px 0 12px", lineHeight: 1.2 },
  h2: { fontSize: "1.5em", fontWeight: 700, margin: "20px 0 10px", lineHeight: 1.25 },
  h3: { fontSize: "1.25em", fontWeight: 600, margin: "16px 0 8px", lineHeight: 1.3 },
  h4: { fontSize: "1.1em", fontWeight: 600, margin: "14px 0 6px", lineHeight: 1.35 },
  h5: { fontSize: "1em", fontWeight: 600, margin: "12px 0 4px", lineHeight: 1.4 },
  h6: { fontSize: "0.9em", fontWeight: 600, margin: "12px 0 4px", lineHeight: 1.4 },
};

const PARAGRAPH_STYLE: CSSProperties = { margin: "4px 0", lineHeight: 1.7 };

const CELL_STYLE: CSSProperties = {
  border: "1px solid #d1d5db",
  padding: "8px 12px",
  minWidth: 60,
  verticalAlign: "top",
};

function isText(node: RichTextElement | RichTextText): node is RichTextText {
  return typeof node.text === "string" && !("children" in node);
}

function stringProp(node: RichTextElement, key: string): string | undefined {
  const value = node[key];
  return typeof value === "string" ? value : undefined;
}

function numberProp(node: RichTextElement, key: string): number | undefined {
  const value = node[key];
  return typeof value === "number" ? value : undefined;
}

/**
 * Renders the children of one element, keyed by position.
 *
 * @param props.nodes - The element's child nodes and text leaves.
 * @returns The rendered children.
 */
export function StaticChildren(props: { nodes: (RichTextElement | RichTextText)[] }): ReactNode {
  return props.nodes.map((child, index) =>
    isText(child) ? <StaticLeaf key={index} leaf={child} /> : <StaticNode key={index} node={child} />,
  );
}

/**
 * Renders one text leaf with its marks (`bold`, `italic`, `underline`,
 * `strikethrough`, `code`) as nested semantic tags.
 *
 * @param props.leaf - The text leaf.
 * @returns The leaf's text wrapped in one tag per applied mark.
 */
export function StaticLeaf(props: { leaf: RichTextText }): ReactNode {
  const { leaf } = props;
  let content: ReactNode = leaf.text;
  if (leaf.code === true) {
    content = (
      <code
        style={{
          background: "#f3f4f6",
          borderRadius: 3,
          padding: "1px 4px",
          fontFamily: "monospace",
          fontSize: "0.9em",
        }}
      >
        {content}
      </code>
    );
  }
  if (leaf.strikethrough === true) {
    content = <s>{content}</s>;
  }
  if (leaf.underline === true) {
    content = <u>{content}</u>;
  }
  if (leaf.italic === true) {
    content = <em>{content}</em>;
  }
  if (leaf.bold === true) {
    content = <strong>{content}</strong>;
  }
  return content;
}

function IndentListItem(props: { node: RichTextElement; listStyleType: string }): ReactNode {
  const { node, listStyleType } = props;
  const Tag = UNORDERED_LIST_STYLE_TYPES[listStyleType] ? "ul" : "ol";
  const indent = numberProp(node, "indent") ?? 1;
  return (
    <div style={PARAGRAPH_STYLE}>
      <Tag
        start={numberProp(node, "listStart")}
        style={{ listStyleType, margin: 0, padding: 0, paddingLeft: `${indent * 1.5}em`, position: "relative" }}
      >
        <li>
          <StaticChildren nodes={node.children} />
        </li>
      </Tag>
    </div>
  );
}

function ImageNode(props: { node: RichTextElement }): ReactNode {
  const { node } = props;
  const align = stringProp(node, "align");
  const width = numberProp(node, "width");
  const aspectRatio = numberProp(node, "aspectRatio");

  const wrapperStyle: CSSProperties =
    align === "left"
      ? { float: "left", width: "auto", marginRight: 16, marginBottom: 8, clear: "left" }
      : align === "right"
        ? { float: "right", width: "auto", marginLeft: 16, marginBottom: 8, clear: "right" }
        : align === "center"
          ? { clear: "both", textAlign: "center" }
          : { clear: "both" };

  const innerStyle: CSSProperties = {
    maxWidth: "100%",
    margin: "12px 0",
    width: width === undefined ? undefined : `${width}px`,
    display: "inline-block",
    ...(align === "center" && { marginLeft: "auto", marginRight: "auto", display: "block" }),
  };

  return (
    <div style={wrapperStyle}>
      <div style={innerStyle}>
        <img
          alt={stringProp(node, "alt") ?? ""}
          loading="lazy"
          src={stringProp(node, "url")}
          style={{
            width: "100%",
            borderRadius: 6,
            display: "block",
            ...(aspectRatio !== undefined && { aspectRatio, objectFit: "cover" }),
          }}
        />
      </div>
    </div>
  );
}

/**
 * Renders one stored richtext element as plain React elements: no editor, no
 * Slate. Covers every node the VexCMS Plate editor saves (headings,
 * paragraphs, indent lists and legacy `ul`/`ol`/`li` lists, blockquotes in
 * both the flat and container shapes, code blocks, links, images, horizontal
 * rules and tables). An unknown node type renders its children in a `<div>`.
 *
 * @param props.node - The element to render.
 * @returns The element's markup.
 */
export function StaticNode(props: { node: RichTextElement }): ReactNode {
  const { node } = props;
  const children = <StaticChildren nodes={node.children} />;

  switch (node.type) {
    case "p": {
      const listStyleType = stringProp(node, "listStyleType");
      if (listStyleType) {
        return <IndentListItem listStyleType={listStyleType} node={node} />;
      }
      return <p style={PARAGRAPH_STYLE}>{children}</p>;
    }
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return createElement(node.type, { style: HEADING_STYLES[node.type] }, children);
    case "blockquote":
      return (
        <blockquote
          style={{
            borderLeft: "3px solid var(--border)",
            paddingLeft: 16,
            margin: "12px 0",
            color: "var(--muted-foreground)",
            fontStyle: "italic",
          }}
        >
          {children}
        </blockquote>
      );
    case "code_block":
      return (
        <pre
          style={{
            background: "var(--muted)",
            borderRadius: 6,
            padding: "12px 16px",
            margin: "12px 0",
            overflowX: "auto",
            fontFamily: "monospace",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <code>{children}</code>
        </pre>
      );
    case "code_line":
      return <div>{children}</div>;
    case "ul":
    case "ol":
      return createElement(
        node.type,
        { style: { margin: "8px 0", paddingLeft: 24, listStyleType: node.type === "ol" ? "decimal" : "disc" } },
        children,
      );
    case "li":
      return <li style={{ margin: "2px 0" }}>{children}</li>;
    case "a": {
      const target = stringProp(node, "target");
      return (
        <a
          href={stringProp(node, "url")}
          rel={target === "_blank" ? "noopener noreferrer" : undefined}
          style={{ color: "var(--primary)", textDecoration: "underline" }}
          target={target}
        >
          {children}
        </a>
      );
    }
    case "img":
      return <ImageNode node={node} />;
    case "hr":
      return <hr style={{ border: "none", borderTop: "2px solid #d1d5db", margin: "24px 0" }} />;
    case "table":
      return (
        <table style={{ borderCollapse: "collapse", width: "100%", margin: "12px 0" }}>
          <tbody>{children}</tbody>
        </table>
      );
    case "tr":
      return <tr>{children}</tr>;
    case "td":
    case "th": {
      const isHeader = node.type === "th";
      return createElement(
        node.type,
        {
          colSpan: numberProp(node, "colSpan"),
          rowSpan: numberProp(node, "rowSpan"),
          style: { ...CELL_STYLE, ...(isHeader && { background: "#f3f4f6", fontWeight: 600 }) },
        },
        children,
      );
    }
    default:
      return <div>{children}</div>;
  }
}
