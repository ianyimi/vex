import type { Metadata } from "next"

import { POLICY_SLUGS } from "~/db/constants"
import { PolicyPage } from "~/components/PolicyPage"
import { generatePolicyMetadata } from "~/lib/metadata"

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  return generatePolicyMetadata({ slug: POLICY_SLUGS.refunds })
}

export default function RefundsPage() {
  return <PolicyPage slug={POLICY_SLUGS.refunds} />
}
