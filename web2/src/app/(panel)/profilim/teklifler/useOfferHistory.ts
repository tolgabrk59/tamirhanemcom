'use client'

import { useEffect, useRef, useState } from 'react'
import { api, token } from '@/lib/mobil'

// Both lists contain appointments. The legacy web request IDs are never sent here.
export function useOfferHistory(scope: string, role: 'service' | 'user') {
  const pending = useRef<AbortController | null>(null)
  const session = useRef('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    session.current = token()
    setBusy(false)
    setMessage('')
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [scope])

  async function hide(ids: number[], remove: (ids: Set<number>) => void) {
    const jwt = token()
    if (!scope || !jwt || jwt !== session.current || pending.current || !ids.length) return
    const target = role === 'service' ? 'işletmenin geçmişinden' : 'geçmişinizden'
    const subject = ids.length === 1 ? '#' + ids[0] + ' numaralı teklif' : ids.length + ' teklif'
    if (!confirm(subject + ' ' + target + ' kaldırılsın mı? Randevu kaydı silinmez.')) return
    const controller = new AbortController()
    pending.current = controller
    const current = () => pending.current === controller && jwt === token()
    setBusy(true)
    setMessage('')
    const hidden = new Set<number>()
    try {
      for (const id of new Set(ids)) {
        if (!current()) return
        try {
          const result = await api('appointments/' + id + '/hide-history', 'POST', { scope: role }, jwt,
            AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
          if (result.success === true && result.hiddenField === 'hidden_by_' + role && Number(result.data?.id) === id) hidden.add(id)
        } catch { /* Keep unconfirmed rows visible and report the count below. */ }
      }
      if (!current()) return
      remove(hidden)
      const failed = ids.length - hidden.size
      setMessage(hidden.size + ' teklif geçmişten kaldırıldı.' + (failed ? ' ' + failed + ' işlem doğrulanamadı. Listeyi yenileyin.' : ''))
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }
  return { busy, message, hide }
}
