/**
 * Paddle account tooling for the founding-member checkout: catalog, price
 * ramp, webhook destination, simulator, notification logs, refunds and the
 * go-live audit — over Paddle's REST API with `fetch`, no SDK.
 *
 * Usage:
 *   node --env-file=apps/www/.env.local scripts/paddle.mjs <command> --env sandbox|live [options]
 *
 * Commands:
 *   whoami                         API root: environment, account, permissions.
 *   catalog [--check]              Applies (or, with --check, only diffs) the git-ignored
 *                                  `.agent/docs/business/paddle-catalog.json`. Products and
 *                                  prices are matched on `custom_data.vexcmsKey`; missing ones
 *                                  are created; statuses, names, descriptions and tax settings
 *                                  are set to the file's (Paddle freezes archived entities, so
 *                                  those sync once `ramp` reactivates them and catalog reruns).
 *                                  An existing price whose amount differs from the file stops
 *                                  the run.
 *   ramp --to <priceKey>           Activates that founding price, archives the product's others.
 *   destination [--url <url>] [--prod]
 *                                  Creates or updates the webhook destination (default URL:
 *                                  `$NEXT_PUBLIC_CONVEX_SITE_URL/paddle/webhook`) and pipes its
 *                                  secret into `convex env set PADDLE_WEBHOOK_SECRET` (`--prod`
 *                                  targets the production deployment). The secret is never printed.
 *   simulate --type <event> [--payload <file>]
 *                                  Runs a single-event simulation against the destination.
 *   notifications [--search <id>]  Recent notifications for the destination, with delivery attempts.
 *   replay <ntf_id>                Replays a delivered or failed notification.
 *   refund <txn_id>                Full refund of a transaction.
 *   payment-link --url <url>       Sets the default payment link (`PATCH /settings/checkout-url`).
 *                                  Live accepts only an approved checkout domain.
 *   audit                          Read-only onboarding audit (paddle-onboarding skill).
 *
 * The API key comes from `PADDLE_API_KEY` and must match `--env` (`pdl_sdbx_` / `pdl_live_`).
 * `--env live` asks for a typed confirmation on a TTY and refuses otherwise.
 *
 * Exit codes: `0` success; `1` drift under `catalog --check` or a failed API call; `2` bad usage.
 * Amounts are never printed.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline/promises"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const catalogPath = path.join(root, ".agent/docs/business/paddle-catalog.json")
const DESTINATION_DESCRIPTION = "VexCMS founding checkout"
const DESTINATION_EVENTS = ["transaction.completed", "adjustment.created", "adjustment.updated"]
const API_BASES = { live: "https://api.paddle.com", sandbox: "https://sandbox-api.paddle.com" }
const KEY_PREFIXES = { live: "pdl_live_", sandbox: "pdl_sdbx_" }

/**
 * Prints a message and exits.
 *
 * @param {string} message - What went wrong.
 * @param {number} [code] - Exit code, `2` for usage errors by default.
 * @returns {never}
 */
function fail(message, code = 2) {
  console.error(`paddle: ${message}`)
  process.exit(code)
}

/**
 * Parses `argv` into a command, positional arguments and `--flag [value]` options.
 *
 * @param {string[]} argv - `process.argv.slice(2)`.
 * @returns {{ command: string | undefined, positional: string[], options: Record<string, string | true> }}
 */
function parseArgs(argv) {
  const [command, ...rest] = argv
  const positional = []
  const options = {}
  for (let index = 0; index < rest.length; index++) {
    const arg = rest[index]
    if (!arg.startsWith("--")) {
      positional.push(arg)
      continue
    }
    const name = arg.slice(2)
    const next = rest[index + 1]
    if (next !== undefined && !next.startsWith("--")) {
      options[name] = next
      index++
    } else {
      options[name] = true
    }
  }
  return { command, options, positional }
}

/**
 * Builds a REST client bound to one environment.
 *
 * @param {{ apiKey: string, environment: "sandbox" | "live" }} props - Key and environment.
 * @returns {{ request: (method: string, pathname: string, body?: unknown) => Promise<any>, listAll: (pathname: string) => Promise<any[]> }}
 */
function createClient(props) {
  const base = API_BASES[props.environment]

  async function request(method, pathname, body) {
    const url = pathname.startsWith("http") ? pathname : `${base}${pathname}`
    const response = await fetch(url, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        Authorization: `Bearer ${props.apiKey}`,
        "Content-Type": "application/json",
      },
      method,
    })
    const text = await response.text()
    const json = text ? JSON.parse(text) : {}
    if (!response.ok) {
      const error = json.error ?? {}
      throw new Error(`${method} ${pathname} → ${response.status} ${error.code ?? ""}: ${error.detail ?? text}`)
    }
    return json
  }

  async function listAll(pathname) {
    const items = []
    let next = pathname
    while (next) {
      const page = await request("GET", next)
      items.push(...page.data)
      next = page.meta?.pagination?.has_more ? page.meta.pagination.next : undefined
    }
    return items
  }

  return { listAll, request }
}

/**
 * Asks for a typed confirmation before any `--env live` run.
 *
 * @returns {Promise<void>}
 */
async function confirmLive() {
  if (!process.stdin.isTTY) {
    fail("--env live needs an interactive terminal to confirm")
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question('This changes the LIVE Paddle account. Type "live" to continue: ')
  rl.close()
  if (answer.trim() !== "live") {
    fail("aborted")
  }
}

/**
 * Reads the git-ignored catalog definition.
 *
 * @returns {{ products: Array<{ key: string, name: string, description: string, taxCategory: string, status: string, prices: Array<{ key: string, name?: string, description: string, amount: string, currency: string, taxMode: string, status: string, billingCycle?: { interval: string, frequency: number }, quantity?: { minimum: number, maximum: number } }> }> }}
 */
function readCatalog() {
  if (!fs.existsSync(catalogPath)) {
    fail(`missing ${path.relative(root, catalogPath)} (git-ignored; see the PAY spec)`)
  }
  return JSON.parse(fs.readFileSync(catalogPath, "utf8"))
}

/**
 * Indexes remote entities by `custom_data.vexcmsKey`.
 *
 * @param {any[]} entities - Products or prices.
 * @returns {Map<string, any>}
 */
function byVexcmsKey(entities) {
  const map = new Map()
  for (const entity of entities) {
    const key = entity.custom_data?.vexcmsKey
    if (typeof key === "string") {
      map.set(key, entity)
    }
  }
  return map
}

/**
 * Lists every product and price, active and archived.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @returns {Promise<{ products: Map<string, any>, prices: Map<string, any> }>}
 */
async function readRemoteCatalog(client) {
  const [products, prices] = await Promise.all([
    client.listAll("/products?status=active,archived&per_page=200"),
    client.listAll("/prices?status=active,archived&per_page=200"),
  ])
  return { prices: byVexcmsKey(prices), products: byVexcmsKey(products) }
}

/**
 * `catalog`: creates missing products/prices and aligns statuses, or only reports drift.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @param {{ check: boolean }} props - `check` reports drift without writing.
 * @returns {Promise<void>}
 */
async function runCatalog(client, props) {
  const catalog = readCatalog()
  const remote = await readRemoteCatalog(client)
  const drift = []
  const ids = {}

  for (const product of catalog.products) {
    let remoteProduct = remote.products.get(product.key)
    if (!remoteProduct) {
      drift.push(`product ${product.key}: missing`)
      if (!props.check) {
        remoteProduct = (
          await client.request("POST", "/products", {
            custom_data: { vexcmsKey: product.key },
            description: product.description,
            image_url: product.imageUrl ?? null,
            name: product.name,
            tax_category: product.taxCategory,
          })
        ).data
      }
    } else if (
      remoteProduct.status !== "archived" &&
      (remoteProduct.tax_category !== product.taxCategory ||
        remoteProduct.name !== product.name ||
        (remoteProduct.description ?? null) !== (product.description ?? null) ||
        (remoteProduct.image_url || null) !== (product.imageUrl ?? null))
    ) {
      drift.push(`product ${product.key}: name, description, image or tax category differs`)
      if (!props.check) {
        await client.request("PATCH", `/products/${remoteProduct.id}`, {
          description: product.description ?? null,
          image_url: product.imageUrl ?? null,
          name: product.name,
          tax_category: product.taxCategory,
        })
      }
    }
    if (remoteProduct) {
      ids[product.key] = remoteProduct.id
    }

    for (const price of product.prices) {
      let remotePrice = remote.prices.get(price.key)
      if (remotePrice && (remotePrice.unit_price.amount !== price.amount || remotePrice.unit_price.currency_code !== price.currency)) {
        fail(`price ${price.key}: amount or currency differs from the catalog file; fix it by hand, the script never reprices`, 1)
      }
      if (!remotePrice) {
        drift.push(`price ${price.key}: missing`)
        if (!props.check && remoteProduct) {
          remotePrice = (
            await client.request("POST", "/prices", {
              billing_cycle: price.billingCycle ?? null,
              custom_data: { vexcmsKey: price.key },
              description: price.description,
              name: price.name ?? null,
              product_id: remoteProduct.id,
              quantity: price.quantity ?? { maximum: 1, minimum: 1 },
              tax_mode: price.taxMode,
              unit_price: { amount: price.amount, currency_code: price.currency },
            })
          ).data
        }
      } else if (
        remotePrice.status !== "archived" &&
        (remotePrice.tax_mode !== price.taxMode ||
          (remotePrice.name ?? null) !== (price.name ?? null) ||
          remotePrice.description !== price.description)
      ) {
        drift.push(`price ${price.key}: name, description or tax mode differs`)
        if (!props.check) {
          await client.request("PATCH", `/prices/${remotePrice.id}`, {
            description: price.description,
            name: price.name ?? null,
            tax_mode: price.taxMode,
          })
        }
      }
      if (remotePrice) {
        ids[price.key] = remotePrice.id
        if (remotePrice.status !== price.status) {
          drift.push(`price ${price.key}: ${remotePrice.status} → ${price.status}`)
          if (!props.check) {
            await client.request("PATCH", `/prices/${remotePrice.id}`, { status: price.status })
          }
        }
      }
    }

    if (remoteProduct && remoteProduct.status !== product.status) {
      drift.push(`product ${product.key}: ${remoteProduct.status} → ${product.status}`)
      if (!props.check) {
        await client.request("PATCH", `/products/${remoteProduct.id}`, { status: product.status })
      }
    }
  }

  console.log(drift.length === 0 ? "catalog: no drift" : `catalog: ${props.check ? "drift" : "applied"}\n  ${drift.join("\n  ")}`)
  console.log(JSON.stringify(ids, null, 2))
  if (props.check && drift.length > 0) {
    process.exit(1)
  }
}

/**
 * `ramp`: activates one price of a product and archives the product's other prices.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @param {{ to: string }} props - The catalog price key to activate.
 * @returns {Promise<void>}
 */
async function runRamp(client, props) {
  const catalog = readCatalog()
  const product = catalog.products.find((entry) => entry.prices.some((price) => price.key === props.to))
  if (!product) {
    fail(`no catalog price with key ${props.to}`)
  }
  const remote = await readRemoteCatalog(client)
  const target = remote.prices.get(props.to)
  if (!target) {
    fail(`price ${props.to} doesn't exist in this environment; run catalog first`, 1)
  }
  if (target.status !== "active") {
    await client.request("PATCH", `/prices/${target.id}`, { status: "active" })
  }
  for (const price of product.prices) {
    const remotePrice = remote.prices.get(price.key)
    if (price.key !== props.to && remotePrice && remotePrice.status === "active") {
      await client.request("PATCH", `/prices/${remotePrice.id}`, { status: "archived" })
    }
  }
  console.log(`ramp: ${props.to} active (${target.id}); now set PADDLE_FOUNDING_PRICE_ID to it and update catalog.json's statuses`)
}

/**
 * Finds the founding destination by its description.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @returns {Promise<any | undefined>}
 */
async function findDestination(client) {
  const settings = (await client.request("GET", "/notification-settings")).data
  return settings.find((setting) => setting.description === DESTINATION_DESCRIPTION)
}

/**
 * `destination`: creates or updates the webhook destination and stores its secret in Convex env.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @param {{ url: string, prod: boolean, trafficSource: string }} props - Destination URL and Convex target.
 * @returns {Promise<void>}
 */
async function runDestination(client, props) {
  const body = {
    active: true,
    description: DESTINATION_DESCRIPTION,
    destination: props.url,
    subscribed_events: DESTINATION_EVENTS,
    traffic_source: props.trafficSource,
  }
  const existing = await findDestination(client)
  const setting = existing
    ? (await client.request("PATCH", `/notification-settings/${existing.id}`, body)).data
    : (await client.request("POST", "/notification-settings", { ...body, type: "url" })).data
  execFileSync("pnpm", ["--filter", "www", "exec", "convex", "env", "set", ...(props.prod ? ["--prod"] : []), "PADDLE_WEBHOOK_SECRET"], {
    cwd: root,
    input: setting.endpoint_secret_key,
    stdio: ["pipe", "ignore", "inherit"],
  })
  console.log(`destination: ${setting.id} → ${setting.destination} (${setting.traffic_source}); secret stored in Convex env`)
}

/**
 * `simulate`: one single-event simulation against the founding destination.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @param {{ type: string, payload?: string }} props - Event type and optional payload file.
 * @returns {Promise<void>}
 */
async function runSimulate(client, props) {
  const destination = await findDestination(client)
  if (!destination) {
    fail("no destination; run destination first", 1)
  }
  const payload = props.payload ? JSON.parse(fs.readFileSync(props.payload, "utf8")) : undefined
  const simulation = (
    await client.request("POST", "/simulations", {
      name: `${props.type} ${new Date().toISOString()}`,
      notification_setting_id: destination.id,
      ...(payload ? { payload } : {}),
      type: props.type,
    })
  ).data
  const run = (await client.request("POST", `/simulations/${simulation.id}/runs`)).data
  let events = []
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    events = (await client.request("GET", `/simulations/${simulation.id}/runs/${run.id}/events`)).data
    if (events.length > 0 && events.every((event) => event.status !== "pending")) {
      break
    }
  }
  for (const event of events) {
    console.log(`${event.event_type}: ${event.status} (HTTP ${event.response?.status_code ?? "-"})`)
  }
}

/**
 * `notifications`: recent notifications for the destination and their delivery attempts.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @param {{ search?: string }} props - Optional search term (a transaction or adjustment id).
 * @returns {Promise<void>}
 */
async function runNotifications(client, props) {
  const destination = await findDestination(client)
  if (!destination) {
    fail("no destination; run destination first", 1)
  }
  const query = new URLSearchParams({ notification_setting_id: destination.id, per_page: "20" })
  if (props.search) {
    query.set("search", props.search)
  }
  const notifications = (await client.request("GET", `/notifications?${query.toString()}`)).data
  for (const notification of notifications) {
    const logs = (await client.request("GET", `/notifications/${notification.id}/logs`)).data
    const attempts = logs.map((log) => log.response_code).join(",")
    console.log(`${notification.id} ${notification.type} ${notification.status} origin=${notification.origin} event=${notification.payload?.event_id} attempts=[${attempts}]`)
  }
}

/**
 * `audit`: the read-only onboarding audit, secrets stripped.
 *
 * @param {ReturnType<typeof createClient>} client - REST client.
 * @returns {Promise<void>}
 */
async function runAudit(client) {
  async function check(fn) {
    try {
      return { ok: true, value: await fn() }
    } catch (error) {
      return { error: String(error), ok: false }
    }
  }
  const report = {
    account: await check(async () => (await client.request("GET", "/account")).data),
    api_access: await check(async () => {
      const { data } = await client.request("GET", "/")
      return data
    }),
    balance_currency: await check(async () => (await client.request("GET", "/settings/balance-currency")).data),
    catalog: await check(async () =>
      (await client.listAll("/products?status=active&include=prices&per_page=200")).map((product) => ({
        active_prices: (product.prices ?? []).filter((price) => price.status === "active").length,
        id: product.id,
        name: product.name,
      })),
    ),
    checkout_domains: await check(async () => (await client.request("GET", "/checkout-domains")).data.map(({ domain, status }) => ({ domain, status }))),
    checkout_url: await check(async () => (await client.request("GET", "/settings/checkout-url")).data),
    client_tokens: await check(async () => (await client.request("GET", "/client-tokens?status=active")).data.map(({ id, name }) => ({ id, name }))),
    destinations: await check(async () =>
      (await client.request("GET", "/notification-settings")).data.map((setting) => ({
        active: setting.active,
        destination: setting.destination,
        events: setting.subscribed_events.map((event) => event.name),
        id: setting.id,
        traffic_source: setting.traffic_source,
      })),
    ),
    onboarding_verification: await check(async () => (await client.request("GET", "/verifications?verification_type=onboarding")).data),
    payment_methods: await check(async () => (await client.request("GET", "/settings/checkout-payment-methods")).data),
    tax: await check(async () => (await client.request("GET", "/settings/tax")).data),
  }
  console.log(JSON.stringify(report, null, 2))
}

const { command, options, positional } = parseArgs(process.argv.slice(2))
const environment = options.env
if (!command) {
  fail("usage: scripts/paddle.mjs <command> --env sandbox|live (see the file header)")
}
if (environment !== "sandbox" && environment !== "live") {
  fail("--env sandbox|live is required")
}
const apiKey = process.env.PADDLE_API_KEY
if (!apiKey) {
  fail("PADDLE_API_KEY is not set (run with --env-file=apps/www/.env.local)")
}
if (!apiKey.startsWith(KEY_PREFIXES[environment])) {
  fail(`PADDLE_API_KEY is not a ${environment} key`)
}
if (environment === "live" && command !== "whoami" && command !== "audit") {
  await confirmLive()
}
const client = createClient({ apiKey, environment })

switch (command) {
  case "whoami": {
    const { data } = await client.request("GET", "/")
    console.log(JSON.stringify({ account: data.caller?.account, environment: data.api?.environment, permissions: data.caller?.permissions }, null, 2))
    break
  }
  case "catalog":
    await runCatalog(client, { check: options.check === true })
    break
  case "ramp":
    if (typeof options.to !== "string") {
      fail("ramp needs --to <priceKey>")
    }
    await runRamp(client, { to: options.to })
    break
  case "destination": {
    const siteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL
    const url = typeof options.url === "string" ? options.url : siteUrl ? `${siteUrl}/paddle/webhook` : undefined
    if (!url) {
      fail("destination needs --url or NEXT_PUBLIC_CONVEX_SITE_URL")
    }
    await runDestination(client, { prod: options.prod === true, trafficSource: environment === "sandbox" ? "all" : "platform", url })
    break
  }
  case "simulate":
    if (typeof options.type !== "string") {
      fail("simulate needs --type <event>")
    }
    await runSimulate(client, { payload: typeof options.payload === "string" ? options.payload : undefined, type: options.type })
    break
  case "notifications":
    await runNotifications(client, { search: typeof options.search === "string" ? options.search : undefined })
    break
  case "replay": {
    if (!positional[0]) {
      fail("replay needs a notification id")
    }
    const { data } = await client.request("POST", `/notifications/${positional[0]}/replay`)
    console.log(`replay: ${data.notification_id}`)
    break
  }
  case "refund": {
    if (!positional[0]) {
      fail("refund needs a transaction id")
    }
    const { data } = await client.request("POST", "/adjustments", {
      action: "refund",
      reason: "Sandbox test refund",
      transaction_id: positional[0],
      type: "full",
    })
    console.log(`refund: ${data.id} ${data.status}`)
    break
  }
  case "payment-link": {
    if (typeof options.url !== "string") {
      fail("payment-link needs --url <url>")
    }
    const { data } = await client.request("PATCH", "/settings/checkout-url", { default_url: options.url })
    console.log(`payment-link: ${data.default_url}`)
    break
  }
  case "audit":
    await runAudit(client)
    break
  default:
    fail(`unknown command ${command}`)
}
