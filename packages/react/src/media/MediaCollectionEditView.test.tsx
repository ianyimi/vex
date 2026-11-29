import { createElement } from "react";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConvexError } from "convex/values";
import { fingerprintValue, STALE_WRITE_ERROR_CODE, type VexMediaDocument } from "@vexcms/core";
import type * as ConvexReactQuery from "@convex-dev/react-query";
import { MediaCollectionEditView } from "./MediaCollectionEditView";
import { renderView, testClientConfig } from "../testing/harness/viewHarness";
import schema, { testModules } from "../testing/convex/schema";
import { runViewSuite } from "../testing/viewSuite";

runViewSuite({ only: ["MediaCollectionEditView"] });

const { convexMutationMock } = vi.hoisted(() => ({ convexMutationMock: vi.fn() }));

vi.mock("@convex-dev/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof ConvexReactQuery>();
  return { ...actual, useConvexMutation: () => convexMutationMock };
});

describe("MediaCollectionEditView — diff submit", () => {
  const t = convexTest(schema, testModules);

  beforeEach(() => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "media1", base: {} });
  });

  it("submits only the changed field", async () => {
    const doc = await t.run((ctx) =>
      ctx.db.insert("media", {
        adapter: "convex",
        alt: "old alt",
        collectionSlug: "images",
        deleted: false,
        filename: "photo.png",
        mimeType: "image/png",
        size: 100,
        src: "https://example.com/photo.png",
        storageId: "s1",
      }),
    );
    const stored = await t.run((ctx) => ctx.db.get(doc));
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: testClientConfig.mediaCollections[0].slug,
        documentId: doc,
        initialData: stored as unknown as VexMediaDocument,
      }),
      { convex: t },
    );

    fireEvent.change(utils.container.querySelector("#alt")!, { target: { value: "new alt" } });
    fireEvent.submit(utils.container.querySelector("form")!);

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    // `filename` was never edited, so it is absent from the submitted diff.
    expect(convexMutationMock.mock.calls[0]?.[0]?.data).toEqual({ alt: "new alt" });
  });

  it("does not submit at all when nothing changed", async () => {
    const doc = await t.run((ctx) =>
      ctx.db.insert("media", {
        adapter: "convex",
        alt: "old alt",
        collectionSlug: "images",
        deleted: false,
        filename: "photo.png",
        mimeType: "image/png",
        size: 100,
        src: "https://example.com/photo.png",
        storageId: "s1",
      }),
    );
    const stored = await t.run((ctx) => ctx.db.get(doc));
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: testClientConfig.mediaCollections[0].slug,
        documentId: doc,
        initialData: stored as unknown as VexMediaDocument,
      }),
      { convex: t },
    );

    fireEvent.submit(utils.container.querySelector("form")!);

    // Let the microtask queue drain, so a submit that WAS going to fire has
    // had its chance before asserting it never did.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(convexMutationMock).not.toHaveBeenCalled();
  });
});

describe("MediaCollectionEditView — stale-write conflict", () => {
  const t = convexTest(schema, testModules);

  async function renderStaleSave() {
    const doc = await t.run((ctx) =>
      ctx.db.insert("media", {
        adapter: "convex",
        alt: "loaded alt",
        collectionSlug: "images",
        deleted: false,
        filename: "photo.png",
        mimeType: "image/png",
        size: 100,
        src: "https://example.com/photo.png",
        storageId: "s1",
      }),
    );
    const stored = await t.run((ctx) => ctx.db.get(doc));
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: testClientConfig.mediaCollections[0].slug,
        documentId: doc,
        initialData: stored as unknown as VexMediaDocument,
      }),
      { convex: t },
    );
    const altInput = utils.container.querySelector("#alt") as HTMLInputElement;
    fireEvent.change(altInput, { target: { value: "my alt" } });
    fireEvent.submit(utils.container.querySelector("form")!);
    return { utils, altInput, banner: await utils.findByRole("alert") };
  }

  beforeEach(() => {
    convexMutationMock
      .mockReset()
      .mockRejectedValueOnce(new ConvexError({ code: STALE_WRITE_ERROR_CODE, message: "stale", fields: ["alt"] }))
      .mockResolvedValue({ id: "media1", base: { alt: "stored" } });
  });

  it("sends the loaded alt's fingerprint and shows the banner on a conflict", async () => {
    const { banner } = await renderStaleSave();
    expect(convexMutationMock.mock.calls[0]?.[0]).toMatchObject({
      data: { alt: "my alt" },
      base: { alt: fingerprintValue("loaded alt") },
    });
    expect(banner).toHaveTextContent("Someone else changed");
  });

  it("Reload restores the live alt; Overwrite re-sends after confirmation", async () => {
    const first = await renderStaleSave();
    fireEvent.click(within(first.banner).getByRole("button", { name: "Reload their version" }));
    await waitFor(() => expect(first.utils.queryByRole("alert")).toBeNull());
    expect(first.altInput.value).toBe("loaded alt");
    first.utils.unmount();

    convexMutationMock
      .mockReset()
      .mockRejectedValueOnce(new ConvexError({ code: STALE_WRITE_ERROR_CODE, message: "stale", fields: ["alt"] }))
      .mockResolvedValue({ id: "media1", base: { alt: "stored" } });
    const second = await renderStaleSave();
    fireEvent.click(within(second.banner).getByRole("button", { name: "Overwrite" }));
    fireEvent.click(within(await second.utils.findByRole("alertdialog")).getByRole("button", { name: "Overwrite" }));
    await waitFor(() => expect(convexMutationMock).toHaveBeenCalledTimes(2));
    expect(convexMutationMock.mock.calls[1]?.[0]).toMatchObject({ data: { alt: "my alt" } });
  });
});

describe("MediaCollectionEditView — document appearing after a missing prefetch", () => {
  const t = convexTest(schema, testModules);

  // Regression: same hook-order hazard as `CollectionEditView` — the view used to return
  // "Document not found" before its form hooks — structurally impossible now (shell-
  // streaming follow-up, Part 3): the Suspense-gated data component is a SEPARATE instance
  // per mount. This test still proves no hook-order error occurs.
  it("renders the form without a hook-order error when the client query finds the document", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const doc = await t.run((ctx) =>
      ctx.db.insert("media", {
        adapter: "convex",
        alt: "found alt",
        collectionSlug: "images",
        deleted: false,
        filename: "photo.png",
        mimeType: "image/png",
        size: 100,
        src: "https://example.com/photo.png",
        storageId: "s1",
      }),
    );
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: testClientConfig.mediaCollections[0].slug,
        documentId: doc,
      }),
      { convex: t },
    );

    // No prefetched document: the first render suspends (the skeleton fallback), the query
    // then finds it.
    await waitFor(() => expect(utils.container.querySelector("#alt")).not.toBeNull());
    expect((utils.container.querySelector("#alt") as HTMLInputElement).value).toBe("found alt");

    const hookErrors = consoleError.mock.calls.filter((call) =>
      call.some((arg) => String(arg).includes("order of Hooks")),
    );
    expect(hookErrors).toEqual([]);
    consoleError.mockRestore();
  });
});

describe("MediaCollectionEditView — not found", () => {
  const t = convexTest(schema, testModules);

  it("shows the collection not-found state when the collection slug does not resolve", () => {
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: "does-not-exist" as (typeof testClientConfig.mediaCollections)[number]["slug"],
        documentId: "missing-doc" as never,
        initialData: null,
      }),
      { convex: t },
    );
    expect(utils.getByText("Collection not found")).toBeInTheDocument();
    expect(utils.getByText(`Collection "does-not-exist" doesn't exist.`)).toBeInTheDocument();
    expect(utils.getByRole("button", { name: "Back to dashboard" })).toBeInTheDocument();
  });

  it("shows the document not-found state when the document does not resolve", async () => {
    const utils = renderView(
      createElement(MediaCollectionEditView, {
        collection: testClientConfig.mediaCollections[0].slug,
        documentId: "missing-doc" as never,
        initialData: null,
      }),
      { convex: t },
    );
    expect(await utils.findByText("Document not found")).toBeInTheDocument();
    expect(utils.getByText(`Document "missing-doc" doesn't exist.`)).toBeInTheDocument();
  });
});
