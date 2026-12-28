'use client'

import { useState } from 'react'
import { IonAlertCircle, IonCheckmarkCircle, MciContentCopy } from '@/components/icons/mobil'
import { useGoBack } from '@/components/panel/useGoBack'
import { workingHoursPayload } from '@/lib/businessRules'
import { field, mobileButton as btn, panel } from '@/lib/mobil'
import { weekSummary } from '@/lib/panelRules'
import { cn } from '@/lib/utils'
import { BusinessPage, DAYS, ServiceGate, useBusiness, useRouteData, type BusinessService } from '../BusinessProvider'
import Switch from '../servis-bilgileri/Switch'

const warning = 'flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm lg:text-base text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 max-lg:text-xs max-lg:font-semibold max-lg:leading-[17px] lg:p-4'

export default function OpeningHours() {
  useRouteData()
  return (
    <BusinessPage variant="list" title="Çalışma Saatleri" subtitle="Randevu alınabilecek saatler">
      <ServiceGate errorText="Çalışma saatleri yüklenemedi.">{service => <WorkingHours data={service} />}</ServiceGate>
    </BusinessPage>
  )
}

function WorkingHours({ data }: { data: BusinessService }) {
  const { s, busy, save } = useBusiness()
  const goBack = useGoBack()
  const [always, setAlways] = useState(data.is_open_24_7 === true)
  const [week, setWeek] = useState(() => Object.entries(DAYS).map(([key, label]) => {
    const day = data.working_hours?.[key]
    return {
      key, label, closed: day?.closed === true,
      open: day?.open?.slice(0, 5) || '09:00',
      close: day?.close?.slice(0, 5) || '18:00',
    }
  }))
  // From the saved record: the form itself starts with default hours.
  const defined = Object.keys(DAYS).some(key => !!data.working_hours?.[key])
  function update(key: string, patch: Partial<Pick<typeof week[number], 'closed' | 'open' | 'close'>>) {
    setWeek(current => current.map(day => day.key === key ? { ...day, ...patch } : day))
  }
  function copyMonday() {
    const { open, close, closed } = week[0]
    setWeek(week.map(day => ({ ...day, open, close, closed })))
  }
  let payload: object | undefined
  let error = ''
  try {
    payload = always ? { is_open_24_7: true } : { is_open_24_7: false, working_hours: workingHoursPayload(week) }
  } catch (err) {
    error = (err as Error).message
  }
  const summary = weekSummary(week, always, new Date())
  const time = cn(field, 'min-h-11 lg:min-h-12 flex-1 px-1 py-2 text-center text-base max-lg:rounded-[9px] max-lg:border-slate-200 max-lg:bg-slate-50 max-lg:font-semibold max-lg:tracking-tight dark:border-th-border/40 dark:bg-th-bg max-md:[&::-webkit-calendar-picker-indicator]:hidden lg:text-base')
  return (
    <div className="gap-6 lg:grid lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] lg:items-start">
      <form className="max-w-2xl" onSubmit={e => {
        e.preventDefault()
        if (payload) void save('services/' + s.id, 'PUT', { data: payload }, {
          done: { title: 'Kaydedildi', message: 'Çalışma saatleriniz güncellendi.', tone: 'success', buttons: [{ text: 'Tamam', onPress: goBack }] },
          errorTitle: 'Kaydedilemedi',
        })
      }}>
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          {!defined && !always && (
            <div role="note" className={warning}>
              <IonAlertCircle aria-hidden className="mt-0.5 max-lg:mt-0 size-[18px] shrink-0" />
              <span>Çalışma saatleriniz tanımlı değil. Tanımlanana kadar bu servise <strong>randevu alınamaz</strong>.</span>
            </div>
          )}
          <label className={cn(panel, 'flex min-h-11 lg:min-h-12 items-center gap-3 space-y-0 max-lg:px-3.5 max-lg:py-3 lg:p-5')}>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold text-th-fg max-lg:text-[15px]">7/24 Açık</span>
              <span id="always-hint" className="block text-xs lg:text-sm max-lg:font-normal">Her gün, tüm saatlerde randevu alınabilir</span>
            </span>
            <Switch name="always" aria-label="7/24 Açık" aria-describedby="always-hint" checked={always} onChange={e => setAlways(e.target.checked)} />
          </label>
          {!always && <>
            <button type="button" onClick={copyMonday} className="flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-mobile-brand/40 bg-mobile-icon px-4 text-sm lg:text-base font-semibold text-mobile-ink max-lg:gap-[7px] max-lg:text-xs max-lg:font-bold lg:px-5">
              <MciContentCopy aria-hidden className="size-4 shrink-0 max-lg:size-[15px]" /> Pazartesi saatlerini tüm günlere uygula
            </button>
            <div className={cn(panel, 'divide-y divide-th-border/20 space-y-0 px-3 py-1 max-lg:divide-gray-100 dark:divide-th-border/20 max-lg:px-3.5 max-lg:[&_input:checked]:before:bg-emerald-600 max-lg:[&_input:checked]:after:bg-white')}>
              {week.map(({ key, label, closed, open, close }) => (
                <div key={key} data-day={key} className="flex min-h-14 items-center gap-1.5 py-1.5 md:gap-3">
                  <span className={cn('w-[4.75rem] shrink-0 text-sm lg:text-base font-semibold max-lg:text-[13px] max-lg:font-bold md:w-28', closed ? 'text-th-fg-sub' : 'text-th-fg')}>{label}</span>
                  {closed ? <span className="flex-1 text-center text-sm lg:text-base text-th-fg-sub max-lg:text-left max-lg:text-[13px] max-lg:font-semibold">Kapalı</span> : (
                    <span className="flex min-w-0 flex-1 items-center gap-1">
                      <input className={time} type="time" aria-label={label + ' açılış'} name={key + 'Start'}
                        value={open} onChange={e => update(key, { open: e.target.value })} />
                      <span aria-hidden>–</span>
                      <input className={time} type="time" aria-label={label + ' kapanış'} name={key + 'End'}
                        value={close} onChange={e => update(key, { close: e.target.value })} />
                    </span>
                  )}
                  <Switch name={key} aria-label={label + ' açık'} checked={!closed} onChange={e => update(key, { closed: !e.target.checked })} />
                </div>
              ))}
            </div>
            <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:px-1 max-lg:text-[11px]">Gece yarısını aşan saatler desteklenir (örn. 22:00 – 01:00).</span>
          </>}
          {error && (
            <div role="alert" className={warning}>
              <IonAlertCircle aria-hidden className="mt-0.5 max-lg:mt-0 size-[18px] shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </fieldset>
        {/* Phone: always in reach — above the tab bar where it is drawn (tab roots), otherwise on the safe area. */}
        <div className="sticky bottom-[env(safe-area-inset-bottom)] max-lg:[body:has([data-panel-bar])_&]:bottom-[calc(65px+env(safe-area-inset-bottom))] z-20 -mx-4 mt-3 bg-th-bg px-4 py-3 max-md:border-t max-md:border-mobile-line max-md:bg-white dark:max-md:border-th-border/20 dark:max-md:bg-th-bg md:static md:mx-0 md:px-0">
          <button disabled={busy || !payload} className={cn(btn, 'min-h-12 w-full gap-2 max-lg:min-h-[52px] max-lg:rounded-[14px] max-lg:text-base max-lg:font-extrabold')}>
            <IonCheckmarkCircle aria-hidden className="size-5 max-lg:size-[19px]" /> Kaydet
          </button>
        </div>
      </form>
      <section aria-labelledby="week-summary" className={cn(panel, 'hidden lg:sticky lg:top-6 lg:block lg:p-5')}>
        <h2 id="week-summary">Haftalık özet</h2>
        {/* Below xl the card is ~200px wide: label over value, or the day names spill out. */}
        <dl className="space-y-2 text-sm lg:text-base">
          {[
            ['Bugün', summary.today],
            ['Açık gün', summary.openDays + ' gün'],
            ['Haftalık toplam', summary.total],
            ['Kapalı günler', summary.closedDays],
          ].map(([label, value]) => (
            <div key={label} className="xl:flex xl:justify-between xl:gap-3">
              <dt className="xl:shrink-0">{label}</dt>
              <dd className="font-semibold xl:text-right">{value}</dd>
            </div>
          ))}
        </dl>
        {summary.missing && <p className="text-sm">Saati eksik veya hatalı, toplama katılmadı: {summary.missing}</p>}
      </section>
    </div>
  )
}
