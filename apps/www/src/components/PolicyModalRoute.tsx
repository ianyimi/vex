import { api } from "@convex/_generated/api"

import type { PolicySlug } from "~/db/constants"

import { PolicyModal } from "~/components/PolicyModal"
import { vex } from "~/lib/vex"

export interface PolicyModalRouteProps {
  slug: PolicySlug
}

/**
 * Fetches one policy server-side and portals it over the page a soft
 * navigation landed on (the underlying page has
 * already settled by the time this resolves, so nothing shifts). Renders
 * nothing, never `notFound()`, when the slug doesn't resolve: a 404 thrown
 * inside the `@policy` slot would blank the whole page the modal sits over;
 * a direct load of a dead policy URL still 404s correctly through
 * `PolicyPage`'s own `notFound()`.
 */
export async function PolicyModalRoute({ slug }: PolicyModalRouteProps) {
  const policy = await vex.query(api.policies.getBySlug, { slug })
  if (policy.length === 0) {
    return null
  }

  return <PolicyModal policy={policy[0]} />
}
