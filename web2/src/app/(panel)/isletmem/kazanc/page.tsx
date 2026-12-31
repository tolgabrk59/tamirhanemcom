'use client'
// Mobile reference: app/(user)/OdemeTakibi.tsx (published 2026-12-16).
// User decision of 2026-12-27, "Hakediş/kazanç hesabı ve süzgeci mobildeki gibi olsun": the amounts are the sums over the
// rows of randevu-hesaplasmalari (OdemeTakibi.tsx:449-460) and the history lists every row with no filter (:704-739). The
// screen does not read randevu-hesaplasmalari/ozet; the panel home still does (PanelHome.tsx).
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { Hand } from '@/components/icons'
import {
  MciBankTransfer, MciCalendarCheck, MciCashMultiple, MciChartBoxOutline, MciChevronRight, MciClockOutline, MciHistory, MciPercentOutline, MciRefresh, MciShieldHalfFull, type LucideIcon,
} from '@/components/icons/mobil'
import { calcEarnings, PENDING_STATUSES, settlementTotals, visibleSettlements } from '@/lib/earningsRules'
import { api, mobileButton as btn, panel } from '@/lib/mobil'
import { money } from '@/lib/paymentStatus'
import { cn } from '@/lib/utils'
import { Loader } from '@/components/shared/Loader'
import BusinessRecords, { type Settlement, type Visit } from '../BusinessRecords'
import { BusinessPage, useBusiness } from '../BusinessProvider'
import EarningsPending, { type PendingRow } from '../EarningsPending'

const TABS = [{ key: 'ozet', label: 'Özet', Icon: MciChartBoxOutline }, { key: 'bekleyen', label: 'Bekleyen', Icon: MciClockOutline }, { key: 'gecmis', label: 'Geçmiş', Icon: MciHistory }] as const
type Tab = typeof TABS[number]['key']
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'

const readPending = async (id: number): Promise<PendingRow[]> =>
  ((await api('/api/user/appointments?serviceId=' + id)).data || []).filter((row: PendingRow) => PENDING_STATUSES.includes(row.status))
const readVisits = async (id: number): Promise<Visit[]> =>
  (await api('/api/user/appointments?history=1&serviceId=' + id)).data.filter((row: Visit) => row.serviceId === id)
async function readSettlements(id: number, live: () => boolean) {
  const all: Settlement[] = []
  const seen = new Set<number>()
  for (let page = 1; live(); page++) {
    if (page > 9999) throw Error('Kayıt sınırı aşıldı.')
    const reply = await api('business-settlements/' + id + '/' + page)
    if (!Array.isArray(reply.data)) throw Error('Geçersiz kayıt yanıtı.')
    const previous = all.length
    for (const entry of reply.data) {
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      all.push({ ...entry, ...entry.attributes })
    }
    if (page >= Number(reply.meta?.pagination?.pageCount || 1)) break
    if (all.length === previous) throw Error('Kayıt sayfası tekrarladı.')
  }
  // The app asks for the newest 100 rows (OdemeTakibi.tsx:368) and hides the free_rebook_* audit rows (:413); the web reads every page.
  return visibleSettlements(all)
}

/**
 * One read: done when `on` and again with every revision; the old answer stays meanwhile, also while the new one is on its
 * way and when it fails (error then says so).
 */
function useList<T>(read: (id: number, live: () => boolean) => Promise<T>, id: number, on: boolean, revision: number) {
  const [state, setState] = useState<{ id: number; rows: T } | null>(null)
  const [error, setError] = useState('')
  const request = useRef(0)
  useEffect(() => {
    if (!on) return
    const current = ++request.current
    let active = true
    const live = () => active && current === request.current
    setError('')
    read(id, live).then(rows => { if (live()) setState({ id, rows }) }, e => {
      if (!live()) return
      setError(e.message)
      // The rows read before stay; those of another business are never shown as this one's.
      setState(old => old?.id === id ? old : null)
    })
    return () => { active = false }
  }, [read, id, on, revision])
  /** An answer that was asked for before the change is dropped. */
  const change = useCallback((update: (rows: T) => T) => {
    request.current++
    setState(old => old?.id === id ? { id, rows: update(old.rows) } : old)
  }, [id])
  // Another business's answer is never shown as this one's.
  return { rows: state?.id === id ? state.rows : null, error, change }
}

export default function Earnings() {
  const { s: { id } } = useBusiness()
  const [tab, setTab] = useState<Tab>('ozet')
  const [revision, setRevision] = useState(0)
  const [mode, setMode] = useState<'loading' | 'enabled' | 'lead_gen' | 'error'>('loading')
  const [modeFailed, failMode] = useState(false)
  const reload = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
    api('app-config', 'GET', undefined, undefined, signal).then(result => {
      if (controller.signal.aborted) return
      const value = result?.features?.paymentMode
      setMode(value === 'enabled' || value === 'lead_gen' ? value : 'error')
      failMode(false)
    }).catch(() => {
      if (controller.signal.aborted) return
      // A failed reread keeps the screen that a verified "enabled" opened.
      setMode(old => old === 'enabled' ? old : 'error')
      failMode(true)
    })
    return () => controller.abort()
  }, [revision])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const onFocus = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(reload, 150)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [reload])

  const on = mode === 'enabled'
  const pending = useList(readPending, id, on, revision)
  const records = useList(readSettlements, id, on, revision)
  // Only completes the settlement cards; without it they show their own copy of the visit.
  const history = useList(readVisits, id, on, revision)
  const visits = useMemo(() => new Map((history.rows ?? []).map(visit => [visit.id, visit])), [history.rows])

  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})
  function open(next: Tab) {
    setTab(next)
    buttons.current[next]?.focus()
  }
  function onKeyDown(event: KeyboardEvent) {
    const at = TABS.findIndex(item => item.key === tab)
    const next = { ArrowRight: (at + 1) % 3, ArrowLeft: (at + 2) % 3, Home: 0, End: 2 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    open(TABS[next].key)
  }
  // OdemeTakibi.tsx:566-567: the pending cards and the rows of the history.
  const counts: Record<Tab, number> = { ozet: 0, bekleyen: pending.rows?.length ?? 0, gecmis: records.rows?.length ?? 0 }
  const failure = (error: string) => error && (
    <div role="alert" className={panel + ' lg:p-5'}>
      <p>{error}</p>
      <button type="button" className={btn} onClick={reload}>Tekrar dene</button>
    </div>
  )
  const waiting = (error: string) => !error && <Loader label="Kazançlar yükleniyor…" className="flex justify-center py-8" />

  return (
    <BusinessPage variant="list" title="Kazanç" subtitle={mode === 'lead_gen' ? 'Online ödeme kapalı' : 'Kazanç ve alacak takibi'} back={false}
      actions={<button type="button" aria-label="Kazançları yenile" onClick={reload} className={cn(focus, 'grid size-11 place-items-center rounded-xl hover:bg-th-overlay/5 max-lg:rounded-full max-lg:bg-white/25 max-lg:text-[#5A5A5A]')}><MciRefresh aria-hidden size={20} /></button>}>
      {mode === 'loading' && <Loader label="Ödeme ayarları kontrol ediliyor…" className="flex justify-center" />}
      {(mode === 'error' || (on && modeFailed)) && failure('Ödeme ayarları doğrulanamadı. Kazançları yenileyin.')}
      {mode === 'lead_gen' && (
        <section className={cn(panel, 'mx-auto max-w-xl space-y-4 py-10 text-center')}>
          <span aria-hidden className="mx-auto grid size-24 place-items-center text-th-fg"><Hand size={64} /></span>
          <h2>Ödeme Takibi</h2>
          <p>Online ödeme şu an kapalı. Randevu başına komisyon alınmıyor; ay sonunda fatura kesilir.</p>
          <Link href="/isletmem" className={btn}>Ana Sayfaya Dön</Link>
        </section>
      )}
      {on && <>
        {/* One error box right under the title, above the tabs: a failed list is seen on every tab. */}
        {failure([...new Set([pending.error, records.error])].filter(Boolean).join(' '))}
        <div role="tablist" aria-label="Kazanç bölümleri" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1 rounded-2xl border border-mobile-line bg-white p-1 dark:border-th-border/30 dark:bg-th-bg max-lg:rounded-[14px] md:max-w-lg">
          {TABS.map(({ key, label, Icon }) => (
            <button key={key} ref={node => { buttons.current[key] = node }} type="button" role="tab" id={'kazanc-sekme-' + key} aria-controls={'kazanc-' + key}
              aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
              className={cn(focus, 'inline-flex min-h-11 lg:min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-sm lg:text-base font-bold max-lg:gap-1 max-lg:rounded-[10px] max-lg:px-0.5 max-lg:text-[13px] max-lg:font-semibold', tab === key ? 'bg-mobile-brand text-mobile-ink max-lg:bg-[#FFF8E1] max-lg:text-amber-700' : 'text-th-fg-sub')}>
              <Icon aria-hidden size={18} className="shrink-0 lg:hidden" />{label}{counts[key] > 0 && <> <span className={cn('rounded-full px-1.5 text-xs lg:text-sm max-lg:text-[10px] max-lg:font-bold max-lg:leading-[18px]', tab === key ? 'bg-white/60 max-lg:bg-mobile-brand max-lg:text-mobile-ink' : 'bg-th-overlay/10 text-th-fg')}>{counts[key]}</span></>}
            </button>
          ))}
        </div>
        {/* The panels stay mounted: an open detail or a sent reminder is not lost with the tab. */}
        <div role="tabpanel" id="kazanc-ozet" aria-labelledby="kazanc-sekme-ozet" hidden={tab !== 'ozet'} className="space-y-4">
          {pending.rows && records.rows && !pending.error && !records.error
            ? <Summary pending={pending.rows} records={records.rows} onPending={() => open('bekleyen')} />
            : waiting([...new Set([pending.error, records.error])].filter(Boolean).join(' '))}
        </div>
        <div role="tabpanel" id="kazanc-bekleyen" aria-labelledby="kazanc-sekme-bekleyen" hidden={tab !== 'bekleyen'} className="space-y-4">
          {pending.rows ? <EarningsPending rows={pending.rows} failed={!!pending.error} change={pending.change} onCompleted={reload} /> : waiting(pending.error)}
        </div>
        <div role="tabpanel" id="kazanc-gecmis" aria-labelledby="kazanc-sekme-gecmis" hidden={tab !== 'gecmis'} className="space-y-4">
          {records.rows ? (!records.error || records.rows.length > 0) && <BusinessRecords kind="settlements" rows={records.rows} visits={visits} /> : waiting(records.error)}
        </div>
      </>}
    </BusinessPage>
  )
}

/**
 * OdemeTakibi.tsx renderOzetTab (597-661) with OzetHero (OdemeTakibiKartlari.tsx:404-435): the hero and the four boxes.
 * The three totals and "Platform Payı" are the sums over the rows (449-460); the expected earning and the minimum are
 * those of the pending cards (calcEarnings, 442-450).
 */
function Summary({ pending, records, onPending }: { pending: PendingRow[]; records: Settlement[]; onPending: () => void }) {
  const estimates = pending.map(row => calcEarnings(row))
  const expected = estimates.reduce((sum, item) => sum + item.expected, 0)
  const minimum = estimates.reduce((sum, item) => sum + item.minimum, 0)
  const { total, pending: waiting, paid, commission } = settlementTotals(records)
  const share = total > 0 ? Math.min(100, Math.round(paid / total * 100)) : 0
  const boxes: [string, number, LucideIcon, string][] = [
    ['Toplam Hakediş', total, MciCashMultiple, 'text-emerald-600 dark:text-emerald-400'],
    ['Aktarım Bekleyen', waiting, MciClockOutline, 'text-amber-600 dark:text-amber-400'],
    ['Aktarılan', paid, MciBankTransfer, 'text-blue-500'],
    ['Platform Payı', commission, MciPercentOutline, 'text-th-fg-sub'],
  ]
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <section aria-label="Beklenen kazanç" className="relative space-y-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFDD55] via-[#FBC300] to-[#FBC300] p-5 text-mobile-ink max-lg:space-y-4 max-lg:rounded-[26px]">
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-sm lg:text-base font-semibold max-lg:text-xs max-lg:font-bold">Beklenen kazanç</span>
            <strong className="block break-words font-display text-3xl font-extrabold tabular-nums max-lg:text-[34px] max-lg:leading-10 max-lg:tracking-tight">{money(expected)}</strong>
            <span className="block text-sm lg:text-base max-lg:text-xs max-lg:font-semibold">{pending.length ? pending.length + ' onaylı randevudan' : 'Onaylı randevu yok'}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-white/45 px-3 py-2 text-xs lg:text-sm max-lg:rounded-[14px] max-lg:border max-lg:border-white/80 max-lg:bg-white/55 max-lg:px-2.5 max-lg:text-[10px] max-lg:font-bold"><MciShieldHalfFull aria-hidden size={16} className="max-lg:size-3.5" /><span>İptalde en az<b className="block text-sm lg:text-base tabular-nums max-lg:text-[13px] max-lg:font-extrabold">{money(minimum)}</b></span></div>
        </div>
        <div className="relative space-y-2">
          <div role="progressbar" aria-label="Aktarılan hakediş" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="h-2.5 overflow-hidden rounded-full bg-white/50 max-lg:h-[7px]">
            <div className="h-full rounded-full bg-emerald-600 max-lg:bg-mobile-text" style={{ width: share + '%' }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm lg:text-base max-lg:text-xs max-lg:font-semibold"><span>Aktarılan <b>{money(paid)}</b></span><span>Bekleyen <b>{money(waiting)}</b></span></div>
        </div>
        <span aria-hidden className="pointer-events-none absolute -right-[50px] -top-20 !mt-0 size-[190px] rounded-full bg-white/20 lg:hidden" />
      </section>
      <section aria-labelledby="earnings-summary" className="space-y-3 max-lg:rounded-2xl max-lg:bg-white max-lg:p-4 max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.06)] dark:max-lg:bg-th-overlay/[0.04]">
        <h2 id="earnings-summary" className="max-lg:!text-[15px]">Kazanç Özeti</h2>
        <dl className="grid grid-cols-2 gap-3 max-lg:gap-2.5 md:grid-cols-4 lg:grid-cols-2">
          {boxes.map(([label, value, Icon, tone]) => (
            <div key={label} className={cn(panel, 'min-w-0 space-y-1 max-lg:rounded-xl max-lg:border-0 max-lg:bg-[#FAFBFC] max-lg:p-3 max-lg:text-center max-lg:shadow-none lg:p-5')}>
              <span aria-hidden className={cn('flex h-9 items-center max-lg:h-7 max-lg:justify-center', tone)}><Icon size={28} className="max-lg:size-5" /></span>
              <dt className="text-xs lg:text-sm text-th-fg-sub max-lg:text-[11px] max-lg:font-medium">{label}</dt>
              <dd className="break-words font-bold tabular-nums max-lg:text-[15px] max-lg:font-extrabold">{money(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {pending.length > 0 && (
        <button type="button" onClick={onPending} className={cn(focus, panel, 'flex w-full items-center gap-3 space-y-0 text-left hover:border-brand-500 lg:col-span-2 lg:p-5')}>
          <MciCalendarCheck aria-hidden size={28} className="shrink-0 text-th-fg max-lg:size-[22px]" />
          <span className="min-w-0 flex-1"><strong className="block max-lg:text-sm">{pending.length} Bekleyen Randevu</strong><span className="block text-sm lg:text-base text-th-fg-sub max-lg:text-[11px]">Detaylar için tıklayın</span></span>
          <MciChevronRight aria-hidden size={18} className="shrink-0 max-lg:size-[22px]" />
        </button>
      )}
    </div>
  )
}
