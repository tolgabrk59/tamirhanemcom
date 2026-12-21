'use client'
import { useEffect, useState } from 'react'
import { api, token } from '@/lib/mobil'
import { isActiveCampaign, type PlatformCampaign } from '@/lib/campaignRules'

// Recheck an open view at the first end time, including after a background tab resumes.
export function useCampaignClock(rows: PlatformCampaign[]) {
  const [now, setNow] = useState(Date.now)
  const end = rows.reduce((next,c) => c.end_date && Date.parse(c.end_date) > now
    ? Math.min(next,Date.parse(c.end_date)) : next, Infinity)
  useEffect(() => {
    if (!Number.isFinite(end)) return
    const check = () => setNow(Date.now())
    const timer = setTimeout(check, Math.max(0,Math.min(end-Date.now(),86400000)))
    document.addEventListener('visibilitychange',check)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange',check) }
  }, [end,now])
  return now
}

export function useCampaigns(path: string | null, jwt?: string) {
  const [rows, setRows] = useState<PlatformCampaign[]>([])
  const [revision, reload] = useState(0)
  const [loading, setLoading] = useState(!!path)
  const [error, setError] = useState('')
  const now = useCampaignClock(rows)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const session = jwt ?? token()
    const current = () => !controller.signal.aborted && token() === session
    setRows([])
    setLoading(true)
    setError('')
    api(path,'GET',undefined,session,controller.signal).then(result => {
      if (!Array.isArray(result?.data)) throw Error()
      if (current()) setRows(result.data)
    }).catch(() => {
      if (current()) setError('Kampanyalar alınamadı.')
    }).finally(() => { if (current()) setLoading(false) })
    return () => controller.abort()
  },[path,revision,jwt])
  return {campaigns:rows.filter(c=>isActiveCampaign(c,now)),loading,error,refresh:()=>reload(n=>n+1)}
}
