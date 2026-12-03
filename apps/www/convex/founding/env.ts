import type { PaddleEnvironment } from "@vexcms/paddle/server"

/** The founding checkout's Convex env, each value `null` when unset or invalid. */
export interface FoundingEnv {
  apiKey: null | string
  paddleEnvironment: null | PaddleEnvironment
  priceId: null | string
  productId: null | string
  seatCap: null | number
  webhookSecret: null | string
}

/**
 * Reads the founding checkout's Convex env vars: `PADDLE_ENV` (`sandbox` |
 * `production`), `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`,
 * `PADDLE_FOUNDING_PRODUCT_ID`, `PADDLE_FOUNDING_PRICE_ID` and
 * `FOUNDING_SEAT_CAP` (a positive integer).
 *
 * @returns Every value, `null` where it is missing or malformed.
 */
export function readFoundingEnv(): FoundingEnv {
  const paddleEnv = process.env.PADDLE_ENV
  const seatCap = Number(process.env.FOUNDING_SEAT_CAP)
  return {
    apiKey: envValue("PADDLE_API_KEY"),
    paddleEnvironment: paddleEnv === "sandbox" || paddleEnv === "production" ? paddleEnv : null,
    priceId: envValue("PADDLE_FOUNDING_PRICE_ID"),
    productId: envValue("PADDLE_FOUNDING_PRODUCT_ID"),
    seatCap: Number.isInteger(seatCap) && seatCap > 0 ? seatCap : null,
    webhookSecret: envValue("PADDLE_WEBHOOK_SECRET"),
  }
}

/** An env var's value, or `null` when it is unset or empty. */
function envValue(name: string): null | string {
  const value = process.env[name]
  return value === undefined || value === "" ? null : value
}
