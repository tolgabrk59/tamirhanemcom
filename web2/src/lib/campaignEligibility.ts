import { INELIGIBLE_FALLBACK } from './campaignRules'
import { api } from './mobil'

// Campaign eligibility asked of the server — user decision 2026-12-25. Mobile hooks/useWashHomeCampaigns.ts:79-104 asks
// GET wash-home-campaigns/:id/eligibility (types/washHomeCampaign.ts:83-92); the backend route is public and reads the
// signed-in user from the token (custom-routes.js:74-83), the controller only counts and writes nothing
// (wash-home-campaign.js:459-565). On the web it is asked once, when a signed-in customer moves from a campaign to
// booking — never per campaign when a list opens. The local rule (discountRights.ts) stays the first filter.
export type EligibilityDiscount = { type: 'percentage' | 'fixed_amount'; value: number; maxAmount: number | null }
export type EligibilityVerdict =
  | { state: 'allowed'; reason: null; discount: EligibilityDiscount | null }
  | { state: 'denied'; reason: string; discount: null }
  | { state: 'unknown'; reason: null; discount: null }
export const UNKNOWN: EligibilityVerdict = { state: 'unknown', reason: null, discount: null }

export const eligibilityPath = (campaignId: number) => `wash-home-campaigns/${campaignId}/eligibility`

/** The gateway's answer (src/app/api/mobil/route.ts): {eligible, reason, discount}. Anything else is unknown. */
export function parseEligibility(reply: unknown): EligibilityVerdict {
  const answer = reply as { eligible?: unknown; reason?: unknown; discount?: { type?: unknown; value?: unknown; maxAmount?: unknown } | null } | null
  if (!answer || typeof answer !== 'object' || typeof answer.eligible !== 'boolean') return UNKNOWN
  if (!answer.eligible) return { state: 'denied', reason: typeof answer.reason === 'string' && answer.reason ? answer.reason : INELIGIBLE_FALLBACK, discount: null }
  const offered = answer.discount
  const discount: EligibilityDiscount | null =
    offered && (offered.type === 'percentage' || offered.type === 'fixed_amount') && Number.isFinite(Number(offered.value))
      ? { type: offered.type, value: Number(offered.value), maxAmount: offered.maxAmount != null && Number.isFinite(Number(offered.maxAmount)) ? Number(offered.maxAmount) : null }
      : null
  return { state: 'allowed', reason: null, discount }
}

export type EligibilityAsker = (path: string, jwt: string) => Promise<unknown>
const askGateway: EligibilityAsker = (path, jwt) => api(path, 'GET', undefined, jwt, AbortSignal.timeout(10000))

/**
 * The server's decision for one campaign and one signed-in customer. `denied`: final — show `reason`, do not go on.
 * `allowed`: go on. `unknown`: a guest (never asked — the per-user checks need an account), a bad id, or a failed query
 * (network, 5xx, a reply in another shape) — the screen keeps today's behavior, the customer is never locked out.
 */
export async function serverEligibility(campaignId: number, jwt: string, ask: EligibilityAsker = askGateway): Promise<EligibilityVerdict> {
  if (!jwt || !Number.isSafeInteger(campaignId) || campaignId <= 0) return UNKNOWN
  try {
    return parseEligibility(await ask(eligibilityPath(campaignId), jwt))
  } catch {
    return UNKNOWN
  }
}
