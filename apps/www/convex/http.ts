import { httpRouter } from "convex/server"
import { handlePaddleWebhook } from "@vexcms/paddle/server"

import { TELEMETRY_MAX_BODY_BYTES, TELEMETRY_RUNTIME_EVENTS, TELEMETRY_SCHEMA_VERSION } from "~/db/constants"

import { internal } from "./_generated/api"
import { httpAction } from "./_generated/server"
import { createAuth } from "./auth"
import { limitAuthRequest } from "./auth/rateLimits"
import { limitTelemetryRequest } from "./telemetry/rateLimits"
import { readFoundingEnv } from "./founding/env"

const http = httpRouter()

// Auth request handler - basePath hardcoded to /api/auth for now
const authRequestHandler = httpAction(async (ctx, request) => {
  const limited = await limitAuthRequest({ ctx, request })
  if (limited) {
    return limited
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const auth = createAuth(ctx)
  return await auth.handler(request)
})

// Register auth routes for GET and POST
http.route({
  handler: authRequestHandler,
  method: "GET",
  pathPrefix: "/api/auth/",
})

http.route({
  handler: authRequestHandler,
  method: "POST",
  pathPrefix: "/api/auth/",
})

const telemetryEventsHandler = httpAction(async (ctx, request) => {
  const contentLength = request.headers.get("content-length")
  if (contentLength !== null && Number(contentLength) > TELEMETRY_MAX_BODY_BYTES) {
    return new Response(null, { status: 413 })
  }

  const bodyText = await request.text()
  if (new TextEncoder().encode(bodyText).length > TELEMETRY_MAX_BODY_BYTES) {
    return new Response(null, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(bodyText)
  } catch {
    return new Response(null, { status: 400 })
  }

  if (typeof body !== "object" || body === null || !("schemaVersion" in body) || !("event" in body)) {
    return new Response(null, { status: 400 })
  }
  if (body.schemaVersion !== TELEMETRY_SCHEMA_VERSION) {
    return new Response(null, { status: 204 })
  }

  const resourceId =
    "projectId" in body && typeof body.projectId === "string"
      ? body.projectId
      : "deploymentId" in body && typeof body.deploymentId === "string"
        ? body.deploymentId
        : undefined

  const limited = await limitTelemetryRequest({ ctx, request, resourceId })
  if (limited) return limited

  const isRuntimeEvent = (TELEMETRY_RUNTIME_EVENTS as readonly string[]).includes(body.event as string)

  try {
    if (isRuntimeEvent) {
      await ctx.runMutation(internal.telemetry.ingest.ingestRuntimeEvent, body)
    } else {
      await ctx.runMutation(internal.telemetry.ingest.ingestCliEvent, body)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return new Response(null, { status: 400 })
  }

  return new Response(null, { status: 204 })
})

http.route({
  handler: telemetryEventsHandler,
  method: "POST",
  path: "/telemetry/events",
})

const paddleWebhookHandler = httpAction(async (ctx, request) =>
  handlePaddleWebhook({
    onEvent: async (event) => {
      await ctx.runMutation(internal.founding.ingest.applyPaddleEvent, { event })
    },
    request,
    secret: readFoundingEnv().webhookSecret ?? undefined,
  }),
)

http.route({
  handler: paddleWebhookHandler,
  method: "POST",
  path: "/paddle/webhook",
})

export default http
