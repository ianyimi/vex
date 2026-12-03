// @vitest-environment edge-runtime
import type schema from "@convex/schema"
import type { TestConvex } from "convex-test"

import { afterEach, describe, expect, it, vi } from "vitest"

import { AUTH_RATE_LIMIT_HEADERS, TELEMETRY_RATE_LIMIT_NAMES } from "~/db/constants"
import { createConvexTest } from "~/testing/createConvexTest"

import { hashClientIp } from "../auth/rateLimits"
import { limitTelemetryRequest, telemetryRateLimiter } from "./rateLimits"

const SECRET = "test-proxy-secret"

function attestedRequest(props: { ip: string }) {
  return new Request("https://example.convex.site/telemetry/events", {
    headers: {
      [AUTH_RATE_LIMIT_HEADERS.clientIp]: props.ip,
      [AUTH_RATE_LIMIT_HEADERS.proxySecret]: SECRET,
    },
    method: "POST",
  })
}

function forgedRequest(props: { ip: string }) {
  return new Request("https://example.convex.site/telemetry/events", {
    headers: {
      [AUTH_RATE_LIMIT_HEADERS.clientIp]: props.ip,
      [AUTH_RATE_LIMIT_HEADERS.proxySecret]: "wrong-secret",
    },
    method: "POST",
  })
}

/**
 * Runs `limitTelemetryRequest` inside `t.run` and reduces its
 * `Response | null` result to a plain, Convex-serializable shape — `t.run`'s
 * callback round-trips its return value through `convexToJson`, which throws
 * on a real Fetch API `Response` (mirrors `auth/rateLimits.test.ts`'s
 * `runLimitAuthRequest`).
 */
async function runLimitTelemetryRequest(
  t: TestConvex<typeof schema>,
  request: Request,
  resourceId: string | undefined,
): Promise<null | { retryAfter: null | string; status: number }> {
  return t.run(async (ctx) => {
    const response = await limitTelemetryRequest({ ctx, request, resourceId })
    return response === null ? null : { retryAfter: response.headers.get("Retry-After"), status: response.status }
  })
}

describe("limitTelemetryRequest", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("allows 120 attested requests from one IP, then 429s the 121st with a positive Retry-After", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    for (let i = 0; i < 120; i++) {
      const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.7" }), undefined)
      expect(result).toBeNull()
    }

    const twentyFirst = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.7" }), undefined)

    expect(twentyFirst).not.toBeNull()
    expect(twentyFirst?.status).toBe(429)
    expect(Number(twentyFirst?.retryAfter)).toBeGreaterThan(0)
  })

  it("draws a forged client-IP header with the wrong secret from the shared unattested bucket, regardless of the claimed IP", async () => {
    const t = createConvexTest()

    for (let i = 0; i < 60; i++) {
      const result = await runLimitTelemetryRequest(t, forgedRequest({ ip: `203.0.113.${i}` }), undefined)
      expect(result).toBeNull()
    }

    const sixtyFirst = await runLimitTelemetryRequest(t, forgedRequest({ ip: "203.0.113.99" }), undefined)

    expect(sixtyFirst?.status).toBe(429)
  })

  it("allows 30 attested requests for one resourceId, then 429s the 31st even from a fresh IP", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    for (let i = 0; i < 30; i++) {
      const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: `203.0.113.${i}` }), "project-shared")
      expect(result).toBeNull()
    }

    const thirtyFirst = await runLimitTelemetryRequest(t, attestedRequest({ ip: "198.51.100.1" }), "project-shared")

    expect(thirtyFirst?.status).toBe(429)
  })

  it("429s on the global ceiling once exhausted, even for fresh per-IP and per-resource buckets", async () => {
    vi.stubEnv("AUTH_PROXY_SECRET", SECRET)
    const t = createConvexTest()

    await t.run(async (ctx) => {
      for (let i = 0; i < 3000; i++) {
        const result = await telemetryRateLimiter.limit(ctx, TELEMETRY_RATE_LIMIT_NAMES.global, {})
        expect(result.ok).toBe(true)
      }
    })

    const result = await runLimitTelemetryRequest(t, attestedRequest({ ip: "203.0.113.200" }), "project-fresh")

    expect(result).not.toBeNull()
    expect(result?.status).toBe(429)
  })
})

describe("limitTelemetryRequest IP handling", () => {
  it("never stores the raw client IP: the per-IP bucket key is a hash", async () => {
    const key = await hashClientIp({ ip: "203.0.113.7", secret: SECRET })

    expect(key).not.toContain("203.0.113.7")
  })
})
