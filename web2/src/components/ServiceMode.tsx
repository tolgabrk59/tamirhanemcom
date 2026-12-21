'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, field, panel } from '@/lib/mobil'
import { enabledModes, selectedMode, serviceLabels, type ServiceMode } from '@/lib/serviceMode'

export function useServiceMode(accountId: number) {
  const key = 'th-service-type-' + accountId
  const [enabled, setEnabled] = useState<ServiceMode[]>()
  const [stored, setStored] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    function read() {
      try { setStored(localStorage.getItem(key)) } catch { setStored(null) }
    }
    function sync(event: StorageEvent) {
      if (!event.key || event.key === key) read()
    }
    read()
    window.addEventListener('storage', sync)
    api('service-flags').then(result => {
      if (active) setEnabled(enabledModes(result.disabled))
    }).catch(() => {
      if (active) setEnabled(enabledModes(null))
    })
    return () => {
      active = false
      window.removeEventListener('storage', sync)
    }
  }, [key])

  async function refresh(signal:AbortSignal) {
    const result=await api('service-flags','GET',undefined,'',signal)
    if(signal.aborted || !Array.isArray(result.disabled))throw Error()
    const modes=enabledModes(result.disabled)
    setEnabled(modes)
    return modes
  }
  function choose(value: string, modes=enabled) {
    const choice = modes?.find(mode => mode === value)
    if (!choice) return false
    try { localStorage.setItem(key, choice) } catch { return false }
    setStored(choice)
    return true
  }
  return { enabled, choose, refresh, ...selectedMode(enabled || [], stored) }
}

export default function ServiceModePicker({ accountId, onMode }: {
  accountId: number
  onMode?: (accountId: number, choice?: ServiceMode) => void
}) {
  const { enabled, choice, choose } = useServiceMode(accountId)
  useEffect(() => { onMode?.(accountId, choice) }, [accountId, choice, onMode])
  if (!enabled) return null
  const waiting = Object.keys(serviceLabels).length > enabled.length
  return (
    <section className={panel}>
      {enabled.length > 1 ? (
        <>
          <label className="block font-bold" htmlFor="account-service-type">Hizmet türü</label>
          <select id="account-service-type" className={field} value={choice} onChange={event => choose(event.target.value)}>
            {enabled.map(mode => <option key={mode} value={mode}>{serviceLabels[mode]}</option>)}
          </select>
          <p className="text-sm text-th-fg-sub">Araç doğrulama ve bildirim seçenekleri bu seçime göre değişir.</p>
        </>
      ) : <p className="font-bold">{choice ? serviceLabels[choice] : 'Şu anda açık hizmet yok.'}</p>}
      <Link href="/hizmet-sec" className="inline-block py-2 underline">{waiting?'Yakında açılacak hizmetler':'Hizmet seç'}</Link>
    </section>
  )
}
