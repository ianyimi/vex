import { AUTH_RATE_LIMIT_HEADERS, TELEMETRY_MAX_BODY_BYTES } from "~/db/constants"
import { env } from "~/env.mjs"

/** How long the proxy waits on Convex before answering 502; senders give up after 1.5–10s anyway. */
const TELEMETRY_PROXY_TIMEOUT_MS = 5000
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * `POST /api/telemetry` — forwards a CLI or runtime telemetry event to
 * Convex's `/telemetry/events` HTTP action, attesting the caller's client IP
 * the same way `withClientIpAttestation` does for `/api/auth/*` so
 * `convex/telemetry/rateLimits.ts` can rate-limit per real IP instead of a
 * forgeable header on a direct `.convex.site` call.
 *
 * `DEFAULT_TELEMETRY_ENDPOINT` (`https://telemetry.vexcms.dev`) is routed to
 * this host's `/api/telemetry` by a Vercel rewrite (a [dev] step), so this
 * handler is the one place a CLI run or a deployed admin's runtime event
 * actually lands.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await request.text()
  // Checked here as well as in the Convex action: an oversize body forwarded to `.convex.site`
  // comes back as a Cloudflare 520 rather than the action's 413, and costs a function call.
  if (Buffer.byteLength(body, "utf8") > TELEMETRY_MAX_BODY_BYTES) {
    return new Response(null, { status: 413 })
  }
  const clientIp = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? ""

  try {
    const response = await fetch(`${env.NEXT_PUBLIC_CONVEX_SITE_URL}/telemetry/events`, {
      body,
      headers: {
        "content-type": "application/json",
        [AUTH_RATE_LIMIT_HEADERS.clientIp]: clientIp,
        [AUTH_RATE_LIMIT_HEADERS.proxySecret]: env.AUTH_PROXY_SECRET,
      },
      method: "POST",
      signal: AbortSignal.timeout(TELEMETRY_PROXY_TIMEOUT_MS),
    })
    return new Response(null, { status: response.status })
  } catch {
    // Convex unreachable or slow: senders swallow every failure, so a bare 502 is enough.
    return new Response(null, { status: 502 })
  }
}
