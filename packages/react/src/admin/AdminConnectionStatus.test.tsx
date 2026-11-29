import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AdminConnectionStatus } from "./AdminConnectionStatus";

function pillOf(container: HTMLElement) {
  return container.querySelector('[data-slot="connection-status"]');
}

describe("AdminConnectionStatus", () => {
  it.each([
    ["connecting", "Connecting…"],
    ["connected", "Connected"],
    ["reconnecting", "Reconnecting…"],
    ["offline", "Offline"],
  ] as const)("announces the %s state", (state, label) => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state, pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    expect(getByRole("status")).toHaveTextContent(label);
    expect(pillOf(container)).toHaveAttribute("data-state", state);
  });

  it("renders every label into the pill and shows only the active one, so its width never changes", () => {
    const { container } = render(
      <AdminConnectionStatus status={{ state: "reconnecting", pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    const labels = Array.from(pillOf(container)?.querySelectorAll("[class*='grid-area']") ?? []);
    expect(labels.map((label) => [label.textContent, label.classList.contains("visible")])).toEqual([
      ["Connecting…", false],
      ["Connected", false],
      ["Reconnecting…", true],
      ["Offline", false],
    ]);
  });

  it("pulses the dot only while connected", () => {
    const connected = render(
      <AdminConnectionStatus status={{ state: "connected", pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    expect(connected.container.querySelector('[data-slot="connection-status-pulse"]')).not.toBeNull();
    connected.unmount();
    const reconnecting = render(
      <AdminConnectionStatus status={{ state: "reconnecting", pendingWriteCount: 0, hasUnsavedWrites: false }} />,
    );
    expect(reconnecting.container.querySelector('[data-slot="connection-status-pulse"]')).toBeNull();
  });

  it("warns with the pending write count while disconnected", () => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state: "offline", pendingWriteCount: 2, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent("Offline, 2 changes not saved yet");
    expect(pillOf(container)).toHaveAttribute("tabindex", "0");
  });

  it("uses the singular for one pending write", () => {
    const { getByRole } = render(
      <AdminConnectionStatus status={{ state: "reconnecting", pendingWriteCount: 1, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent("Reconnecting…, 1 change not saved yet");
  });

  it("shows no warning during the grace period, while the pill still reads Connected", () => {
    const { getByRole, container } = render(
      <AdminConnectionStatus status={{ state: "connected", pendingWriteCount: 1, hasUnsavedWrites: true }} />,
    );
    expect(getByRole("status")).toHaveTextContent(/^Connected$/);
    expect(pillOf(container)).not.toHaveAttribute("tabindex");
  });
});
