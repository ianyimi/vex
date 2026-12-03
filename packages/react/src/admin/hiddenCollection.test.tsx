import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { SidebarProvider } from "../ui";
import { ThemeProvider } from "../ui/ThemeProvider";
import { renderWithVexProviders, testAccess } from "../testing/harness/accessFixtures";
import { testClientConfigWithHidden } from "../testing/harness/viewHarness";
import { AppSidebar } from "./AdminSidebar";
import { DashboardView } from "./DashboardView";
import { CollectionsIndexView } from "./CollectionsIndexView";

/**
 * `admin.hidden: true` (`jobQueue` in {@link testClientConfigWithHidden}) must never surface
 * in any admin nav/index UI, regardless of RBAC — hiding is a UI concern, resolved
 * independently of (and in addition to) the `hasPermission`/`usePermission` read check every
 * one of these components already runs. `testAccess.none` (RBAC off) is used throughout so
 * every readable, non-hidden resource is visible, isolating the hidden-collection exclusion
 * as the only thing under test.
 */
describe("admin.hidden collection exclusion", () => {
  it("AppSidebar never renders a nav link or group entry for the hidden collection", () => {
    const utils = renderWithVexProviders(
      createElement(ThemeProvider, null, createElement(SidebarProvider, null, createElement(AppSidebar, {}))),
      { config: testClientConfigWithHidden, access: testAccess.none, auth: { user: null } },
    );
    expect(utils.queryByText("Posts")).toBeInTheDocument();
    expect(utils.container.querySelector('a[href="/admin/collections/jobQueue"]')).toBeNull();
    utils.unmount();
  });

  it("DashboardView never renders a card for the hidden collection", () => {
    const utils = renderWithVexProviders(createElement(DashboardView, {}), {
      config: testClientConfigWithHidden,
      access: testAccess.none,
      auth: { user: null },
    });
    expect(utils.queryByText("Posts")).toBeInTheDocument();
    expect(utils.container.querySelector('a[href="/admin/collections/jobQueue"]')).toBeNull();
    utils.unmount();
  });

  it("CollectionsIndexView never renders a card for the hidden collection", () => {
    const utils = renderWithVexProviders(createElement(CollectionsIndexView, {}), {
      config: testClientConfigWithHidden,
      access: testAccess.none,
      auth: { user: null },
    });
    expect(utils.queryByText("Posts")).toBeInTheDocument();
    expect(utils.container.querySelector('a[href="/admin/collections/jobQueue"]')).toBeNull();
    utils.unmount();
  });
});
