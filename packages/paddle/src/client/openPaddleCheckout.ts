import { CheckoutEventNames, initializePaddle } from "@paddle/paddle-js";

import type { Environments, Paddle, PaddleEventData, Theme } from "@paddle/paddle-js";

/** Callbacks for one opened checkout. */
export interface PaddleCheckoutHandlers {
  /** The buyer completed checkout; receives the Paddle transaction ID (`txn_…`). Provisioning still waits for the webhook. */
  onCompleted: (transactionId: string) => void;
  /** The overlay closed, completed or not. */
  onClosed: () => void;
  /** Paddle.js failed to load or the checkout couldn't open. */
  onError: (message: string) => void;
}

let paddlePromise: Promise<Paddle | undefined> | undefined;
let currentHandlers: PaddleCheckoutHandlers | undefined;

function routeEvent(event: PaddleEventData): void {
  switch (event.name) {
    case CheckoutEventNames.CHECKOUT_COMPLETED:
      if (event.data?.transaction_id) {
        currentHandlers?.onCompleted(event.data.transaction_id);
      }
      void paddlePromise?.then((paddle) => paddle?.Checkout.close());
      break;
    case CheckoutEventNames.CHECKOUT_CLOSED:
      currentHandlers?.onClosed();
      break;
    case CheckoutEventNames.CHECKOUT_ERROR:
      currentHandlers?.onError(event.detail ?? event.code ?? "Checkout error");
      break;
    default:
      break;
  }
}

/**
 * Opens a Paddle overlay checkout, loading Paddle.js on the first call only:
 * nothing from Paddle is requested before a buyer asks for a checkout. Later
 * calls reuse the initialized instance and only swap the handlers. On
 * completion the overlay closes itself, so the page shows its own success
 * state instead of Paddle's.
 *
 * Pass `priceId` for a new checkout, or `transactionId` to resume one from a
 * Paddle payment link (`?_ptxn=`).
 *
 * @param props.token - The client-side token (`test_…`/`live_…`).
 * @param props.environment - `sandbox` or `production`; must match the token.
 * @param props.priceId - The price to sell, one unit.
 * @param props.customData - Stored on the created transaction as `custom_data` (price checkouts only).
 * @param props.transactionId - An existing transaction to open instead of `priceId`.
 * @param props.theme - Overlay theme, matching the page.
 * @param props.handlers - Completion, close and error callbacks for this checkout.
 * @returns Resolves once `Checkout.open` was called, or after `onError` ran.
 */
export async function openPaddleCheckout(props: {
  token: string;
  environment: Environments;
  priceId?: string;
  customData?: Record<string, string>;
  transactionId?: string;
  theme: Theme;
  handlers: PaddleCheckoutHandlers;
}): Promise<void> {
  currentHandlers = props.handlers;
  paddlePromise ??= initializePaddle({ environment: props.environment, eventCallback: routeEvent, token: props.token }).catch(() => undefined);
  const paddle = await paddlePromise;
  if (!paddle) {
    paddlePromise = undefined;
    props.handlers.onError("Paddle.js failed to load");
    return;
  }

  const settings = { displayMode: "overlay", theme: props.theme, variant: "one-page" } as const;
  if (props.transactionId) {
    paddle.Checkout.open({ settings, transactionId: props.transactionId });
  } else if (props.priceId) {
    const customData = props.customData && Object.keys(props.customData).length > 0 ? { customData: props.customData } : {};
    paddle.Checkout.open({ items: [{ priceId: props.priceId, quantity: 1 }], settings, ...customData });
  } else {
    props.handlers.onError("No price or transaction to open");
  }
}
