import { render } from "@testing-library/react";
import { VexStorageConfigError, summarizeVexConfigError } from "@vexcms/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VexConfigErrorBanner } from "./VexConfigErrorBanner";

const error = new VexStorageConfigError('Media collection(s) reference unregistered storage adapters: "images" → "s3".');

describe("VexConfigErrorBanner", () => {
  it("shows the category and docs link but never the message without detail", () => {
    const { getByRole, container } = render(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: false })} />,
    );
    expect(getByRole("alert")).toHaveTextContent("The VexCMS config failed to load");
    expect(getByRole("alert")).toHaveTextContent("The full error is in the server logs.");
    expect(getByRole("link", { name: "Fixing storage errors" })).toHaveAttribute(
      "href",
      "https://docs.vexcms.dev/guides/config-errors/#storage",
    );
    expect(container.textContent).not.toContain("images");
    expect(container.textContent).not.toContain("VexStorageConfigError");
  });

  it("shows the error's name and message with detail", () => {
    const { getByRole } = render(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: true })} />,
    );
    expect(getByRole("alert")).toHaveTextContent(
      'VexStorageConfigError: Media collection(s) reference unregistered storage adapters: "images" → "s3".',
    );
  });

  it("shows the framework digest when present", () => {
    const { getByText } = render(
      <VexConfigErrorBanner
        error={{ category: "unexpected", docsUrl: "https://docs.vexcms.dev/guides/config-errors/#unexpected", digest: "4242" }}
      />,
    );
    expect(getByText("Digest: 4242")).toBeInTheDocument();
  });

  it("server-renders without any provider", () => {
    const html = renderToString(
      <VexConfigErrorBanner error={summarizeVexConfigError({ error, includeDetail: false })} />,
    );
    expect(html).toContain("The VexCMS config failed to load");
  });
});
