'use client'
import { useEffect, useState } from 'react'
import { appointmentRefresh } from '@/lib/appointmentEvents'
import { api, token } from '@/lib/mobil'
import type { CampaignContext } from '@/lib/discovery'
import { pendingSummary, type WashStatus } from '@/lib/wash'

const platformStatus = 'platform-loyalty/my-status'

type WashRewards = {
  giftCount: number
  progress?: Record<string, unknown> & {
    currentWashes: number
    targetWashes: number
    availableRewards: number
    totalSavings: number
  }
  services?: Record<string, unknown>[]
}

// MobileTabs publishes appointmentRefresh for completion, reconnect and focus.
export function useWashRewards(customerId: number | undefined, progressPath: string) {
  const [data, setData] = useState<WashRewards>()
  useEffect(() => {
    const session = token()
    if (!customerId || !session) return
    let generation = 0
    const read = (path: string) => api(path, 'GET', undefined, session).then(r => r.data).catch(() => undefined)
    async function refresh() {
      if (token() !== session) return
      const request = ++generation
      const platform = read(platformStatus)
      const [progress, stats, gift] = await Promise.all([
        progressPath === platformStatus ? platform : read(progressPath),
        read('service-user-wash-counts/my-all-service-stats'),
        platform,
      ])
      if (request !== generation || token() !== session) return
      const count = Number(gift?.availableRewards)
      const giftCount = Number.isSafeInteger(count) && count > 0 ? count : 0
      setData({ progress, giftCount, services: Array.isArray(stats?.services) ? stats.services : undefined })
    }
    const events = [appointmentRefresh, 'th-booking', 'th-inbox-push']
    // The socket bridge dispatches refresh and inbox events together.
    let timer: ReturnType<typeof setTimeout>
    function schedule() {
      generation++
      clearTimeout(timer)
      timer = setTimeout(refresh, 100)
    }
    void refresh()
    events.forEach(event => window.addEventListener(event, schedule))
    return () => {
      generation++
      clearTimeout(timer)
      events.forEach(event => window.removeEventListener(event, schedule))
    }
  }, [customerId, progressPath])
  return data
}

// Personal campaign IDs and earned/used balances must match the booking endpoint.
export function useDiscountRights(id: number, signedIn: boolean, ctx: CampaignContext | null, first: boolean, loyalty: boolean) {
  const [revision, reload] = useState(0)
  const [result, setResult] = useState<{id:number; ctx:CampaignContext|null; revision:number; status?:WashStatus; pending?:boolean}>()
  const required = signedIn && (first || loyalty)
  useEffect(() => {
    const session = token()
    if (!required || !session) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])
    const read = (path:string) => api(path,'GET',undefined,session,signal).then(r=>r.data).catch(()=>undefined)
    Promise.all([read('service-user-wash-counts/my-status/'+id), first ? read('/api/user/appointments') : undefined])
      .then(([data,appointments])=>{
        if (controller.signal.aborted || token()!==session) return
        const status = data && Number.isSafeInteger(data.total_washes) && data.total_washes >= 0 ? data : undefined
        const pending = Array.isArray(appointments) && appointments.every(a=>a && typeof a.status==='string')
          ? pendingSummary(appointments).firstWashServices.has(id) : undefined
        setResult({id,ctx,revision,status,pending})
      })
    return () => controller.abort()
  }, [id, required, first, ctx, revision])
  const current = required && result?.id===id && result.ctx===ctx && result.revision===revision ? result : undefined
  const status = current?.status
  const failed = !!current && (!status || (first && (!Array.isArray(status.firstWashCampaigns) || current.pending == null)) ||
    (loyalty && (status.loyalty_rewards_earned == null || status.loyalty_rewards_used == null)))
  return { status, pending:current?.pending, loading:required && !current, failed, retry:()=>reload(n=>n+1) }
}
