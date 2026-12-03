import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as PaddleJs from "@paddle/paddle-js";
import type { PaddleEventData } from "@paddle/paddle-js";

const paddleMock = vi.hoisted(() => {
  const state: { eventCallback?: (event: PaddleEventData) => void } = {};
  const open = vi.fn();
  const close = vi.fn();
  const initializePaddle = vi.fn(async (options: { eventCallback: (event: PaddleEventData) => void }) => {
    state.eventCallback = options.eventCallback;
    return { Checkout: { close, open } };
  });
  return { close, initializePaddle, open, state };
});
const { close, initializePaddle, open } = paddleMock;

vi.mock("@paddle/paddle-js", async (importOriginal) => ({
  ...(await importOriginal<typeof PaddleJs>()),
  initializePaddle: paddleMock.initializePaddle,
}));

function handlers() {
  return { onClosed: vi.fn(), onCompleted: vi.fn(), onError: vi.fn() };
}

/**
 * Imports a fresh copy per test: the helper keeps its Paddle instance in module
 * state, and these cases exercise that module-level singleton from a clean start.
 */
async function loadHelper() {
  return import("./openPaddleCheckout");
}

describe("openPaddleCheckout", () => {
  beforeEach(() => {
    vi.resetModules();
    open.mockClear();
    close.mockClear();
    initializePaddle.mockClear();
  });

  it("initializes Paddle.js once across checkouts and opens a one-page overlay for the price", async () => {
    const { openPaddleCheckout } = await loadHelper();
    const props = { environment: "sandbox" as const, priceId: "pri_01", theme: "dark" as const, token: "test_token" };

    await openPaddleCheckout({ ...props, handlers: handlers() });
    await openPaddleCheckout({ ...props, handlers: handlers() });

    expect(initializePaddle).toHaveBeenCalledTimes(1);
    expect(initializePaddle).toHaveBeenCalledWith(expect.objectContaining({ environment: "sandbox", token: "test_token" }));
    expect(open).toHaveBeenLastCalledWith({
      items: [{ priceId: "pri_01", quantity: 1 }],
      settings: { displayMode: "overlay", theme: "dark", variant: "one-page" },
    });
  });

  it("attaches the buyer's details to the transaction as customData", async () => {
    const { openPaddleCheckout } = await loadHelper();
    await openPaddleCheckout({
      customData: { githubUsername: "octocat" },
      environment: "sandbox",
      handlers: handlers(),
      priceId: "pri_01",
      theme: "light",
      token: "test_token",
    });
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ customData: { githubUsername: "octocat" } }));
  });

  it("routes completion and close to the latest checkout's handlers and closes the overlay on completion", async () => {
    const { openPaddleCheckout } = await loadHelper();
    const current = handlers();
    await openPaddleCheckout({ environment: "sandbox", handlers: current, priceId: "pri_01", theme: "light", token: "test_token" });

    paddleMock.state.eventCallback?.({ data: { transaction_id: "txn_01" } as PaddleEventData["data"], name: "checkout.completed" as PaddleEventData["name"] });
    await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    paddleMock.state.eventCallback?.({ name: "checkout.closed" as PaddleEventData["name"] });

    expect(current.onCompleted).toHaveBeenCalledWith("txn_01");
    expect(current.onClosed).toHaveBeenCalledTimes(1);
  });

  it("opens an existing transaction from a payment link", async () => {
    const { openPaddleCheckout } = await loadHelper();
    await openPaddleCheckout({ environment: "sandbox", handlers: handlers(), theme: "light", token: "test_token", transactionId: "txn_02" });
    expect(open).toHaveBeenCalledWith({ settings: { displayMode: "overlay", theme: "light", variant: "one-page" }, transactionId: "txn_02" });
  });

  it("reports an error and retries initialization next time when Paddle.js fails to load", async () => {
    initializePaddle.mockRejectedValueOnce(new Error("blocked by CSP"));
    const { openPaddleCheckout } = await loadHelper();
    const failing = handlers();

    await openPaddleCheckout({ environment: "sandbox", handlers: failing, priceId: "pri_01", theme: "light", token: "test_token" });
    expect(failing.onError).toHaveBeenCalledWith("Paddle.js failed to load");
    expect(open).not.toHaveBeenCalled();

    await openPaddleCheckout({ environment: "sandbox", handlers: handlers(), priceId: "pri_01", theme: "light", token: "test_token" });
    expect(initializePaddle).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
