'use client'
import { useEffect, useRef, useState } from 'react'
import { serverEligibility } from '@/lib/campaignEligibility'
import { token } from '@/lib/mobil'

/** The server refused this campaign for this customer: its reason is shown and the customer does not go on. */
export type CampaignRefusal = { id: number; reason: string }

/**
 * The server's decision (src/lib/campaignEligibility.ts) between a campaign and "Randevu Al", shared by the three
 * places a signed-in customer moves from a campaign to booking: the service detail sheet, the home discount sheet
 * and a flash story. `ask(id, session, go)` asks once per click and never when a list opens.
 * - A guest (no session) goes on at once: the per-user checks need an account, nothing is asked.
 * - While the one query is out `busy` is the campaign id, so the button can show it; a second click in that time
 *   changes nothing.
 * - denied: the sheet stays, `refusal` keeps the server's reason for the screen to show. allowed or unknown
 *   (network, 5xx, another shape): `go()`, as before the server was asked.
 * - When the session has changed by the time the answer comes it is dropped: it was for another account.
 * Resolves to whether the customer went on.
 */
export function useCampaignGate() {
  const [busy, setBusy] = useState<number | null>(null)
  const [refusal, setRefusal] = useState<CampaignRefusal | null>(null)
  const asking = useRef(false)
  // Another account (login, logout, another tab): a refusal belongs to the account it was given for. Only a session
  // change resets it: th-auth here, or a storage event that wrote th_user or cleared the storage; another key
  // written in this or another tab (a preference, a seen flag) leaves the refusal on the screen.
  useEffect(() => {
    const reset = () => { setBusy(null); setRefusal(null) }
    const stored = (event: StorageEvent) => { if (event.key === 'th_user' || event.key === null) reset() }
    window.addEventListener('th-auth', reset)
    window.addEventListener('storage', stored)
    return () => { window.removeEventListener('th-auth', reset); window.removeEventListener('storage', stored) }
  }, [])
  // One query at a time per screen; the answer is applied only to the session it was asked for.
  async function ask(id: number, session: string, go: () => unknown): Promise<boolean> {
    if (asking.current) return false
    setRefusal(null)
    if (!session) { go(); return true }
    asking.current = true
    setBusy(id)
    try {
      const verdict = await serverEligibility(id, session)
      if (token() !== session) return false
      if (verdict.state === 'denied') { setRefusal({ id, reason: verdict.reason }); return false }
      await go()
      return true
    } finally {
      asking.current = false
      setBusy(null)
    }
  }
  return { busy, refusal, ask }
}
