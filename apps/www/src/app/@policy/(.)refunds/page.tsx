import { POLICY_SLUGS } from "~/db/constants"
import { PolicyModalRoute } from "~/components/PolicyModalRoute"

export const dynamic = "force-dynamic"

export default function RefundsModalPage() {
  return <PolicyModalRoute slug={POLICY_SLUGS.refunds} />
}
