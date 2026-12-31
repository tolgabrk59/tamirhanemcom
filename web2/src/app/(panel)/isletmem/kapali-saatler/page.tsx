'use client'

import { useCallback, useState } from 'react'
import { MciRefresh } from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { dayLabel, type Block } from '@/lib/panelRules'
import { Loader as LoadingSpinner } from '@/components/shared/Loader'
import { BusinessPage, useBusiness, useRouteData, type Loader } from '../BusinessProvider'
import PanelClosedHours from '../PanelClosedHours'

export default function ClosedHours() {
  const { s, service, serviceState, busy, say, refresh, save } = useBusiness()
  // null: the first read has not answered yet. The form stays mounted over a reload, like the mobile screen.
  const [slots, setSlots] = useState<Block[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState(true)
  useRouteData(useCallback<Loader>((id, live) => {
    setReading(true)
    setFailed(false)
    return [api('saat-kapatmalari/benim?service=' + id).then(r => {
      if (!Array.isArray(r.data)) throw new Error('Kapalı saatler alınamadı.')
      if (!live()) return
      setSlots(r.data)
    }).catch(() => { if (live()) setFailed(true) }).finally(() => { if (live()) setReading(false) })]
  }, []))
  const query = '?service=' + s.id
  const loading = serviceState === 'loading' || reading
  const refreshButton = (
    <button type="button" aria-label="Yenile" disabled={busy || loading} onClick={() => { say(''); void refresh() }}
      className="grid size-11 place-items-center rounded-xl text-th-fg disabled:opacity-50 max-lg:rounded-full max-lg:bg-white/25 max-lg:text-[#5A5A5A]">
      <MciRefresh aria-hidden className="size-5" />
    </button>
  )
  return (
    <BusinessPage variant="list" title="Kapalı Saatler" subtitle="Randevu alınmayacak saatler" actions={refreshButton}>
      {loading && <LoadingSpinner label="Çalışma saatleri yükleniyor…" className="flex justify-center" />}
      {!loading && (serviceState === 'error' || failed) && <p role="alert">Çalışma saatleri veya kapalı saatler alınamadı. Lütfen yeniden deneyin.</p>}
      {service && slots !== null && <PanelClosedHours
        service={service}
        blocks={slots}
        busy={busy || loading || failed || serviceState === 'error'}
        onClose={data => save('saat-kapatmalari' + query, 'POST', data, {
          done: reply => reply?.zatenKapali
            ? { title: 'Zaten kapalı', message: 'Bu aralık daha önce kapatılmış.', tone: 'warning' }
            : { title: 'Saat kapatıldı', message: dayLabel(data.tarih) + ` ${data.baslangic}–${data.bitis} arasına randevu alınamaz.`, tone: 'success' },
          errorTitle: 'Kapatılamadı',
        })}
        onOpen={id => save('saat-kapatmalari/' + id + query, 'DELETE', undefined, {
          done: 'Saat yeniden açıldı.',
          errorTitle: 'Açılamadı',
        })}
      />}
    </BusinessPage>
  )
}
