import { HOUR, RateLimiter } from "@convex-dev/rate-limiter"

import { AUTH_RATE_LIMIT_HEADERS, TELEMETRY_RATE_LIMIT_NAMES } from "~/db/constants"

import type { ActionCtx, MutationCtx } from "../_generated/server"

import { components } from "../_generated/api"
import { hashClientIp } from "../auth/rateLimits"

/**
 * Rate limits for `POST /telemetry/events`, keyed per attested client IP
 * (`hashClientIp`) or per `projectId`/`deploymentId`, on top of a global
 * ceiling.
 *
 * - `perIp`: a token bucket, so a burst up to `capacity` succeeds immediately
 *   and the rest refill at `rate`/`period`.
 * - `unattested`: one fixed-window bucket shared by every request
 *   `limitTelemetryRequest` cannot verify came through the Next proxy.
 * - `perResource`: a token bucket keyed by `projectId` (falling back to
 *   `deploymentId`), so one noisy project cannot starve the rest.
 * - `global`: one fixed-window bucket shared by all attested and unattested
 *   traffic together.
 */
export const telemetryRateLimiter = new RateLimiter(components.rateLimiter, {
  // Per IP is generous: serverless runtimes (Vercel, Netlify) send from shared egress IPs, so
  // one IP can carry many unrelated customer deployments' `server-init`/`admin-init` events.
  [TELEMETRY_RATE_LIMIT_NAMES.perIp]: { capacity: 120, kind: "token bucket", period: HOUR, rate: 600 },
  [TELEMETRY_RATE_LIMIT_NAMES.unattested]: { kind: "fixed window", period: HOUR, rate: 60 },
  [TELEMETRY_RATE_LIMIT_NAMES.perResource]: { capacity: 30, kind: "token bucket", period: HOUR, rate: 120 },
  [TELEMETRY_RATE_LIMIT_NAMES.global]: { kind: "fixed window", period: HOUR, rate: 3000 },
})

/**
 * Enforces `telemetryRateLimiter` on a `POST /telemetry/events` request —
 * called from `convex/http.ts` before the body is handed to `ingestCliEvent`/
 * `ingestRuntimeEvent`.
 *
 * A request is attested only when `AUTH_RATE_LIMIT_HEADERS.proxySecret`
 * matches `AUTH_PROXY_SECRET` — anything else, including a forged
 * `AUTH_RATE_LIMIT_HEADERS.clientIp` on a direct `.convex.site` call, draws
 * from the shared `unattested` bucket instead of a per-IP one. No IP is ever
 * stored — only `hashClientIp`'s digest is used as a limiter key.
 *
 * @param props.ctx the `httpAction` ctx in production; a mutation ctx in tests.
 * @param props.request the incoming `Request`.
 * @param props.resourceId the event's `projectId` or `deploymentId`, when
 *   the caller has parsed one out of the body; `undefined` skips the
 *   `perResource` check.
 * @returns `null` when every applicable limit passes; a `429 Response` with
 *   a `Retry-After` header (seconds, rounded up) otherwise.
 * @throws never — rate-limit failures are returned as a `Response`, not thrown.
 */
export async function limitTelemetryRequest(props: {
  ctx: ActionCtx | MutationCtx
  request: Request
  resourceId: string | undefined
}): Promise<null | Response> {
  const secret = process.env.AUTH_PROXY_SECRET
  const attested = secret !== undefined && props.request.headers.get(AUTH_RATE_LIMIT_HEADERS.proxySecret) === secret

  const ipResult = attested
    ? await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.perIp, {
        key: await hashClientIp({ ip: props.request.headers.get(AUTH_RATE_LIMIT_HEADERS.clientIp) ?? "", secret }),
      })
    : await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.unattested, {})

  if (!ipResult.ok) {
    return new Response(null, { headers: { "Retry-After": String(Math.ceil(ipResult.retryAfter / 1000)) }, status: 429 })
  }

  if (props.resourceId !== undefined) {
    const resourceResult = await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.perResource, {
      key: props.resourceId,
    })
    if (!resourceResult.ok) {
      return new Response(null, {
        headers: { "Retry-After": String(Math.ceil(resourceResult.retryAfter / 1000)) },
        status: 429,
      })
    }
  }

  const globalResult = await telemetryRateLimiter.limit(props.ctx, TELEMETRY_RATE_LIMIT_NAMES.global, {})
  if (!globalResult.ok) {
    return new Response(null, {
      headers: { "Retry-After": String(Math.ceil(globalResult.retryAfter / 1000)) },
      status: 429,
    })
  }

  return null
}
