'use client'

import { useCallback, useState } from 'react'
import { MciAlertCircleOutline, MciPlus, MciRefresh } from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { panel } from '@/lib/mobil'
import { Loader as LoadingSpinner } from '@/components/shared/Loader'
import { BusinessPage, useBusiness, useRouteData, type Loader } from '../BusinessProvider'
import PanelStaff, { type JobCounts, type Person } from '../PanelStaff'

const flat = (person: Person & { attributes?: Person }): Person => ({ ...person, ...person.attributes })

export default function Staff() {
  const { s, service, serviceState, busy, refresh, save } = useBusiness()
  const [people, team] = useState<Person[] | null>(null)
  const [counts, jobs] = useState<JobCounts>({})
  const [error, fail] = useState('')
  const [form, openForm] = useState(false)
  const [reading, setReading] = useState(true)
  useRouteData(useCallback<Loader>((id, live) => {
    fail('')
    setReading(true)
    return [
      api('technicians?service=' + id + '&view=management').then(r => { if (live()) team(r.data.map(flat)) }).catch(error => {
        if (live()) fail(error instanceof Error ? error.message : 'Liste okunamadı.')
        throw error
      }).finally(() => { if (live()) setReading(false) }),
      api('technicians/atamalar?service=' + id).then(r => { if (live()) jobs(r.data?.sayilar || {}) }).catch(() => { if (live()) jobs({}) }),
    ]
  }, []))
  const type = service ? service.service_type : s.service_type || 'car_wash'
  const wash = type === 'car_wash'
  const role = wash ? 'Personel' : 'Teknisyen'
  const failed = serviceState === 'error' || !!error
  const loading = !failed && (!service || people === null)
  const done = (method: string) => ({
    title: 'Başarılı',
    message: role + (method === 'POST' ? ' eklendi.' : method === 'PUT' ? ' güncellendi.' : ' silindi.'),
    tone: 'success' as const,
  })
  const actions = <>
    <button type="button" aria-label="Yenile" disabled={busy || reading || serviceState === 'loading'} onClick={() => void refresh()}
      className="grid size-11 place-items-center rounded-xl text-th-fg disabled:opacity-50 max-lg:rounded-full max-lg:bg-white/25 max-lg:text-[#5A5A5A]">
      <MciRefresh aria-hidden className="size-5" />
    </button>
    <button type="button" aria-label={role + ' Ekle'} disabled={busy || loading || failed} onClick={() => openForm(true)}
      className="grid size-11 place-items-center rounded-xl bg-mobile-brand text-mobile-ink disabled:opacity-50 max-lg:rounded-full max-lg:bg-white/25">
      <MciPlus aria-hidden className="size-5 max-lg:size-6" />
    </button>
  </>
  return (
    <BusinessPage
      variant="list"
      title={wash ? 'Personel' : 'Teknisyen Yönetimi'}
      subtitle={wash ? 'Ekibinizi yönetin' : 'Teknisyen ekibinizi yönetin'}
      actions={actions}
    >
      {loading && (
        <div className={panel + ' mx-auto max-w-sm text-center lg:p-5'} role="status">
          <LoadingSpinner label={wash ? 'Personel yükleniyor...' : 'Teknisyenler yükleniyor...'} status={false} />
        </div>
      )}
      {failed && (
        <div role="alert" className={panel + ' mx-auto max-w-sm text-center lg:p-5'}>
          <MciAlertCircleOutline aria-hidden className="mx-auto size-12 text-red-600 dark:text-red-400" />
          <p className="mt-2">{error || 'İşletme bilgileri alınamadı.'}</p>
          <button type="button" className="mt-3 inline-flex min-h-11 lg:min-h-12 items-center justify-center rounded-xl bg-mobile-brand px-4 font-bold text-mobile-ink lg:px-5" onClick={() => void refresh()}>
            Tekrar Dene
          </button>
        </div>
      )}
      {service && people !== null && !error && <PanelStaff
        people={people} counts={counts} busy={busy || failed} serviceId={s.id} wash={wash}
        form={form} onForm={openForm}
        // Hata pencere içinde kalır; AppAlert açık <dialog>'un altında kalır.
        // Silmede açık form yoktur: hata mobildeki gibi "Hata" penceresidir (TechnicianManagement.tsx 394-403).
        onSave={(path, method, data) => save(path, method, data, { done: done(method), ...(method === 'DELETE' ? { errorTitle: 'Hata' } : {}) })}
      />}
    </BusinessPage>
  )
}
