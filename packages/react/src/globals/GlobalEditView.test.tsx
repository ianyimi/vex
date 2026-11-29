import { createElement } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineAccess, defineGlobal, fingerprintValue, text, type GlobalConfig } from "@vexcms/core";
import { ConvexError } from "convex/values";
import type * as ConvexReactQuery from "@convex-dev/react-query";
import type * as Documents from "../documents";
import { GlobalEditView } from "./GlobalEditView";
import { renderView, testClientConfig } from "../testing/harness/viewHarness";
import schema, { testModules } from "../testing/convex/schema";
import { runViewSuite } from "../testing/viewSuite";

runViewSuite({ only: ["GlobalEditView"] });

const { convexMutationMock, headerCollapseMock } = vi.hoisted(() => ({
  convexMutationMock: vi.fn(),
  headerCollapseMock: vi.fn(() => ({ collapseDelete: false, collapsePreview: false, collapseCancel: false })),
}));

vi.mock("@convex-dev/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof ConvexReactQuery>();
  return { ...actual, useConvexMutation: () => convexMutationMock };
});

vi.mock("../documents", async (importOriginal) => {
  const actual = await importOriginal<typeof Documents>();
  return { ...actual, useHeaderActionsCollapse: headerCollapseMock };
});

beforeEach(() => {
  headerCollapseMock.mockReturnValue({ collapseDelete: false, collapsePreview: false, collapseCancel: false });
});

describe("GlobalEditView — diff submit", () => {
  const t = convexTest(schema, testModules);

  beforeEach(() => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "settings", base: {} });
  });

  it("submits only the changed field once the global has been saved before", async () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );

    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "new name" },
    });
    fireEvent.submit(utils.container.querySelector("form")!);

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    // `tagline` was never edited, so it is absent from the submitted diff.
    expect(convexMutationMock.mock.calls[0]?.[0]?.data).toEqual({ siteName: "new name" });
  });

  it("does not submit at all when nothing changed on an already-saved global", async () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );

    fireEvent.submit(utils.container.querySelector("form")!);

    // Let the microtask queue drain, so a submit that WAS going to fire has
    // had its chance before asserting it never did.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(convexMutationMock).not.toHaveBeenCalled();
  });

  it("submits the full payload before the global has ever been saved, so field defaults persist", async () => {
    // No `initialData` — `globalDoc` stays undefined (the real "never saved
    // yet" state), so `defaultValues` are the field defaults and nothing is
    // dirty. A diff here would send `{}` and `tagline`'s declared default
    // would never be written.
    const utils = renderView(
      createElement(GlobalEditView, { global: testClientConfig.globals[0].slug }),
      {
        convex: t,
      },
    );

    await waitFor(() => expect(utils.container.querySelector("#siteName")).not.toBeNull());
    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "new name" },
    });
    fireEvent.submit(utils.container.querySelector("form")!);

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    expect(convexMutationMock.mock.calls[0]?.[0]?.data).toMatchObject({
      siteName: "new name",
      tagline: "Untitled",
    });
  });

  it("still submits when a read-denied field is required", async () => {
    // No shared-suite equivalent: the shared kit never mocks `useConvexMutation`
    // (a real submit would hit the fake bridge, which has no globals mutation
    // handler), so a payload assertion only works here, against this file's
    // own hoisted mock. A read-denied field is kept out of `defaultValues` AND
    // out of the validation schema, so a required one cannot block submission
    // with an error that has nowhere to render. The server validates the
    // merged stored document, so the omitted field is still required in the DB.
    const requiredSiteName = {
      ...testClientConfig.globals[0],
      fields: {
        siteName: text({ required: true }),
        tagline: text({ required: false, defaultValue: "Untitled" }),
      },
    } as unknown as GlobalConfig;
    const readGatedAccess = defineAccess({
      roles: ["gated"] as const,
      resources: [requiredSiteName as never],
      userCollectionSlug: "users",
      userRolesField: "roles",
      permissions: {
        gated: {
          settings: {
            read: () => ({ "*": false, tagline: true }),
            update: () => ({ "*": false, tagline: true }),
          },
        },
      } as never,
    });
    const stored = { _creationTime: 1, _id: "g1", siteName: "secret", tagline: "visible" };

    const utils = renderView(
      createElement(GlobalEditView, {
        global: requiredSiteName.slug,
        initialData: stored as never,
      }),
      {
        convex: t,
        config: { ...testClientConfig, globals: [requiredSiteName] } as never,
        access: readGatedAccess,
        auth: { user: { _id: "u1", roles: "gated" } as never },
      },
    );

    fireEvent.change(utils.container.querySelector("#tagline")!, { target: { value: "new" } });
    fireEvent.submit(utils.container.querySelector("form")!);

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    expect(convexMutationMock.mock.calls[0]?.[0]?.data).toEqual({ tagline: "new" });
  });

  it("focuses the field the server marked invalid after a rejected Save button click, not just native submit", async () => {
    // `DocumentSaveAction`'s "Save" is `type="button"` — it calls `form.handleSubmit()`
    // directly rather than relying on native form submission. Before the fix, this
    // button performed its own mutation call with no rethrow, so a rejection never
    // bumped `submissionAttempts`/`isSubmitSuccessful` and `AppForm`'s
    // `failedSubmitAttempt` effect never ran `focusFirstFieldError` — this would pass
    // even on a totally broken Save button if it still happened to hit the DOM via
    // some other path, so the button click (not `fireEvent.submit`) is the point.
    convexMutationMock.mockRejectedValueOnce(
      new ConvexError({ message: "Site name already taken", field: "siteName" }),
    );
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );

    const siteNameInput = utils.container.querySelector("#siteName") as HTMLInputElement;
    fireEvent.change(siteNameInput, { target: { value: "new name" } });
    fireEvent.click(utils.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    await waitFor(() => expect(siteNameInput).toHaveFocus());
  });
});

// Spread the resolved `versions` and override only `drafts`: a resolved
// `GlobalConfig` always carries `versions.autosave` (`defineGlobal`'s default),
// which `GlobalEditView` reads to wire `useAutosave`.
const versionedGlobal = {
  ...testClientConfig.globals[0],
  versions: { ...testClientConfig.globals[0].versions, drafts: true },
} as unknown as GlobalConfig;
const versionedConfig = {
  ...testClientConfig,
  globals: [versionedGlobal],
} as never;

describe("GlobalEditView — draft toolbar", () => {
  const t = convexTest(schema, testModules);

  beforeEach(() => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "g1", base: {} });
  });

  it("shows Save Draft and a StatusBadge for a versioned global with a saved row", async () => {
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: stored as never }),
      { convex: t, config: versionedConfig },
    );

    expect(utils.getByRole("button", { name: "Save Draft" })).toBeInTheDocument();
    expect(utils.queryByRole("button", { name: "Save" })).toBeNull();
    expect(utils.getByText("Published")).toBeInTheDocument();
  });

  it("shows Save Draft without a badge for a brand-new versioned global with no saved row yet", async () => {
    const utils = renderView(createElement(GlobalEditView, { global: versionedGlobal.slug }), {
      convex: t,
      config: versionedConfig,
    });

    await waitFor(() => expect(utils.getByRole("button", { name: "Save Draft" })).toBeInTheDocument());
    expect(utils.queryByText("Published")).toBeNull();
    expect(utils.queryByText("Draft")).toBeNull();
  });

  it("submits the changed fields through versions.saveDraft when Save Draft is clicked", async () => {
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: stored as never }),
      { convex: t, config: versionedConfig },
    );

    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "draft name" },
    });
    fireEvent.click(utils.getByRole("button", { name: "Save Draft" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    expect(convexMutationMock.mock.calls[0]?.[0]).toEqual({
      global: versionedGlobal.slug,
      data: { siteName: "draft name" },
      base: { siteName: fingerprintValue("x") },
    });
  });

  it("submits the full form value through versions.saveDraft before the global has ever been saved", async () => {
    const utils = renderView(createElement(GlobalEditView, { global: versionedGlobal.slug }), {
      convex: t,
      config: versionedConfig,
    });

    await waitFor(() => expect(utils.container.querySelector("#siteName")).not.toBeNull());
    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "first name" },
    });
    fireEvent.click(utils.getByRole("button", { name: "Save Draft" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    expect(convexMutationMock.mock.calls[0]?.[0]?.global).toBe(versionedGlobal.slug);
    expect(convexMutationMock.mock.calls[0]?.[0]?.data).toMatchObject({ siteName: "first name" });
  });

  it("keeps the plain Save/Cancel toolbar for a non-versioned global", async () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );

    expect(utils.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(utils.queryByRole("button", { name: "Save Draft" })).toBeNull();
  });

  it("disables Publish for a brand-new versioned global with no saved row yet and no edits", async () => {
    const utils = renderView(createElement(GlobalEditView, { global: versionedGlobal.slug }), {
      convex: t,
      config: versionedConfig,
    });

    await waitFor(() => expect(utils.getByRole("button", { name: "Publish" })).toBeDisabled());
  });

  it("shows an enabled Publish (min-w-[100px]) for a draft document, with no Unpublish rendered", async () => {
    const draft = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y", vex_status: "draft" };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: draft as never }),
      { convex: t, config: versionedConfig },
    );
    const publish = utils.getByRole("button", { name: "Publish" });
    expect(publish).not.toBeDisabled();
    expect(publish.className).toContain("min-w-[100px]");
    expect(utils.queryByRole("button", { name: "Unpublish" })).toBeNull();
  });

  it("swaps to an enabled Unpublish (min-w-[100px]) for a clean published document, with no Publish rendered", async () => {
    const published = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: versionedGlobal.slug,
        initialData: published as never,
      }),
      { convex: t, config: versionedConfig },
    );
    const unpublish = utils.getByRole("button", { name: "Unpublish" });
    expect(unpublish).not.toBeDisabled();
    expect(unpublish.className).toContain("min-w-[100px]");
    expect(utils.queryByRole("button", { name: "Publish" })).toBeNull();
  });

  it("swaps Unpublish out for an enabled Publish once a published global is edited, sending the edit as data in one mutation call", async () => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "g1", base: {} });
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: stored as never }),
      { convex: t, config: versionedConfig },
    );
    expect(utils.getByRole("button", { name: "Unpublish" })).toBeInTheDocument();
    expect(utils.queryByRole("button", { name: "Publish" })).toBeNull();

    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "new name" },
    });
    await waitFor(() => expect(utils.queryByRole("button", { name: "Unpublish" })).toBeNull());
    expect(utils.getByRole("button", { name: "Publish" })).toBeEnabled();

    fireEvent.click(utils.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalledTimes(1));
    expect(convexMutationMock.mock.calls[0]?.[0]).toEqual({
      global: versionedGlobal.slug,
      data: { siteName: "new name" },
      base: { siteName: fingerprintValue("x") },
    });
  });

  it("calls versions.publish with an empty data object when Publish is clicked with no unsaved changes", async () => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "g1", base: {} });
    const draft = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y", vex_status: "draft" };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: draft as never }),
      { convex: t, config: versionedConfig },
    );

    fireEvent.click(utils.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalledTimes(1));
    expect(convexMutationMock.mock.calls[0]?.[0]).toEqual({ global: versionedGlobal.slug, data: {}, base: {} });
  });

  it("sends a pending edit as publish data in a single mutation call when the form has unsaved changes", async () => {
    convexMutationMock.mockReset().mockResolvedValue({ id: "g1", base: {} });
    const draft = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y", vex_status: "draft" };
    const utils = renderView(
      createElement(GlobalEditView, { global: versionedGlobal.slug, initialData: draft as never }),
      { convex: t, config: versionedConfig },
    );

    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "new name" },
    });
    fireEvent.click(utils.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalledTimes(1));
    expect(convexMutationMock.mock.calls[0]?.[0]).toEqual({
      global: versionedGlobal.slug,
      data: { siteName: "new name" },
      base: { siteName: fingerprintValue("x") },
    });
  });

  it("never renders Unpublish while the loaded document is a draft — Publish renders instead", async () => {
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "draft",
    };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: versionedGlobal.slug,
        initialData: stored as never,
      }),
      { convex: t, config: versionedConfig },
    );

    expect(utils.queryByRole("button", { name: "Unpublish" })).toBeNull();
    expect(utils.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  });

  it("asks for confirmation, then calls versions.unpublish with the global's slug", async () => {
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: versionedGlobal.slug,
        initialData: stored as never,
      }),
      { convex: t, config: versionedConfig },
    );

    fireEvent.click(utils.getByRole("button", { name: "Unpublish" }));

    // The confirmation dialog explains the outcome; nothing fires until confirmed.
    const dialog = await screen.findByRole("alertdialog");
    expect(convexMutationMock).not.toHaveBeenCalled();
    const confirm = within(dialog).getByRole("button", { name: "Unpublish" });
    await waitFor(() => expect(confirm).not.toBeDisabled());
    fireEvent.click(confirm);

    await waitFor(() => expect(convexMutationMock).toHaveBeenCalled());
    expect(convexMutationMock.mock.calls[0]?.[0]).toEqual({ global: versionedGlobal.slug });
  });

  it("swaps Unpublish out for Publish while the form has unsaved changes, and swaps back on Cancel", async () => {
    const stored = {
      _creationTime: 1,
      _id: "g1",
      siteName: "x",
      tagline: "y",
      vex_status: "published",
    };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: versionedGlobal.slug,
        initialData: stored as never,
      }),
      { convex: t, config: versionedConfig },
    );
    expect(utils.getByRole("button", { name: "Unpublish" })).toBeEnabled();
    expect(utils.queryByRole("button", { name: "Publish" })).toBeNull();

    fireEvent.change(utils.container.querySelector("#siteName")!, {
      target: { value: "unsaved" },
    });
    await waitFor(() => expect(utils.queryByRole("button", { name: "Unpublish" })).toBeNull());
    expect(utils.getByRole("button", { name: "Publish" })).toBeEnabled();

    fireEvent.click(utils.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(utils.getByRole("button", { name: "Unpublish" })).toBeEnabled());
    expect(utils.queryByRole("button", { name: "Publish" })).toBeNull();
  });
});

describe("GlobalEditView — responsive header collapse", () => {
  const t = convexTest(schema, testModules);

  const previewGlobal = defineGlobal({
    slug: "settings",
    label: "Settings",
    fields: { siteName: text({ required: true }), tagline: text({ required: false }) },
    admin: { livePreview: { url: () => "/" } },
  });
  const previewConfig = { ...testClientConfig, globals: [previewGlobal] } as never;

  it("collapses vex.livePreview into the ⋯ menu when the header is measured narrow", async () => {
    headerCollapseMock.mockReturnValue({ collapseDelete: false, collapsePreview: true, collapseCancel: false });
    const stored = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y" };
    const utils = renderView(
      createElement(GlobalEditView, { global: previewGlobal.slug, initialData: stored as never }),
      { convex: t, config: previewConfig },
    );

    expect(utils.queryByRole("button", { name: "Preview" })).toBeNull();
    fireEvent.click(utils.getByRole("button", { name: "More actions" }));
    expect(await utils.findByRole("menuitem", { name: "Preview" })).toBeInTheDocument();
    expect(utils.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("renders Preview inline (not through a ⋯ menu) when the header is not collapsed", async () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y" };
    const utils = renderView(
      createElement(GlobalEditView, { global: previewGlobal.slug, initialData: stored as never }),
      { convex: t, config: previewConfig },
    );

    expect(utils.getByRole("button", { name: "Preview" })).toBeInTheDocument();
    expect(utils.queryByRole("button", { name: "More actions" })).not.toBeInTheDocument();
  });

  it("moves Cancel into the ⋯ menu when the header is measured narrower still; Save stays inline", async () => {
    headerCollapseMock.mockReturnValue({ collapseDelete: false, collapsePreview: true, collapseCancel: true });
    const stored = { _creationTime: 1, _id: "g1", siteName: "x", tagline: "y" };
    const utils = renderView(
      createElement(GlobalEditView, { global: previewGlobal.slug, initialData: stored as never }),
      { convex: t, config: previewConfig },
    );

    expect(utils.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(utils.getByRole("button", { name: "Save" })).toBeInTheDocument();
    fireEvent.click(utils.getByRole("button", { name: "More actions" }));
    expect(await utils.findByRole("menuitem", { name: "Cancel" })).toBeInTheDocument();
  });
});

describe("GlobalEditView — not found", () => {
  const t = convexTest(schema, testModules);

  it("shows the global not-found state when the global slug does not resolve", () => {
    const utils = renderView(
      createElement(GlobalEditView, {
        global: "does-not-exist" as (typeof testClientConfig.globals)[number]["slug"],
      }),
      { convex: t },
    );
    expect(utils.getByText("Global not found")).toBeInTheDocument();
    expect(utils.getByText(`Global "does-not-exist" doesn't exist.`)).toBeInTheDocument();
    expect(utils.getByRole("button", { name: "Back to dashboard" })).toBeInTheDocument();
  });
});

describe("GlobalEditView — scroll persistence", () => {
  const t = convexTest(schema, testModules);

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("restores the form scroll position across a full unmount/remount, keyed by the global slug", () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const first = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );
    const scroller = first.container.querySelector(".vex-scroll-area.flex-1") as HTMLElement;
    expect(scroller).not.toBeNull();
    scroller.scrollTop = 321;
    fireEvent.scroll(scroller);
    first.unmount();

    const second = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );
    const restoredScroller = second.container.querySelector(".vex-scroll-area.flex-1") as HTMLElement;
    expect(restoredScroller.scrollTop).toBe(321);
  });

  it("carries data-vex-scroll-key on the scroll container, matching the global slug, identically on server and client", () => {
    const stored = { _creationTime: 1, _id: "g1", siteName: "old name", tagline: "old tagline" };
    const utils = renderView(
      createElement(GlobalEditView, {
        global: testClientConfig.globals[0].slug,
        initialData: stored as never,
      }),
      { convex: t },
    );
    const scroller = utils.container.querySelector("[data-vex-scroll-key]");
    expect(scroller).not.toBeNull();
    expect(scroller).toHaveAttribute("data-vex-scroll-key", `global:${testClientConfig.globals[0].slug}`);
    expect(utils.container.querySelector("script")).toBeNull();
  });
});
