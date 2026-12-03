// @vitest-environment edge-runtime
import { describe, expect, it } from "vitest"

import "../vex"

import { USER_ROLES } from "~/db/constants"
import { createConvexTest, insertTestUser } from "~/testing/createConvexTest"
import { create } from "~/vexcms/api"

import { api } from "../_generated/api"

const FOUNDING_COLLECTIONS = ["foundingMembers", "foundingListings", "paddleEvents"] as const

const FOUNDING_FIXTURES = {
  foundingListings: { displayName: "Ada", transactionId: "txn_01" },
  foundingMembers: {
    customerId: "ctm_01",
    email: "buyer@example.com",
    lastEventAt: 1,
    purchasedAt: 1,
    status: "active",
    transactionId: "txn_01",
  },
  paddleEvents: { eventId: "evt_01", eventType: "transaction.completed", occurredAt: 1 },
} as const

async function insertFoundingDoc(t: ReturnType<typeof createConvexTest>, collection: (typeof FOUNDING_COLLECTIONS)[number]) {
  return t.run((ctx) => create({ access: { bypass: true }, collection, ctx, data: FOUNDING_FIXTURES[collection] }))
}

describe("founding resources access", () => {
  it.each(FOUNDING_COLLECTIONS)("an anonymous caller reads none of %s", async (collection) => {
    const t = createConvexTest()
    await insertFoundingDoc(t, collection)

    await expect(t.query(api.vex.find, { collection })).resolves.toHaveLength(0)
  })

  it.each(FOUNDING_COLLECTIONS)("a user-role caller reads none of %s", async (collection) => {
    const t = createConvexTest()
    await insertFoundingDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.user], email: "user@test.local" })

    await expect(t.withIdentity(identity).query(api.vex.find, { collection })).resolves.toHaveLength(0)
  })

  it.each(FOUNDING_COLLECTIONS)("an admin-role caller reads %s but cannot create into it", async (collection) => {
    const t = createConvexTest()
    await insertFoundingDoc(t, collection)
    const { identity } = await insertTestUser({ t, roles: [USER_ROLES.admin], email: "admin@test.local" })

    await expect(t.withIdentity(identity).query(api.vex.find, { collection })).resolves.toHaveLength(1)
    await expect(t.withIdentity(identity).mutation(api.vex.create, { collection, data: {} })).rejects.toThrow()
  })
})
