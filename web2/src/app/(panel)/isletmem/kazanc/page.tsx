'use client'
// Mobile reference: app/(user)/OdemeTakibi.tsx.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarClock, CircleCheck, Clock, Hand, Percent, RefreshCw, ShieldHalf, Wallet, type LucideIcon } from 'lucide-react'
import { calcEarnings, earnedCommission, earningItems, fallbackTotals, parseEarningsSummary, PENDING_STATUSES, visibleSettlements, type EarningItem, type EarningsSummary } from '@/lib/earningsRules'
import { api, mobileButton as btn, panel } from '@/lib/mobil'
import { money } from '@/lib/paymentStatus'
import { cn } from '@/lib/utils'
import BusinessRecords, { type Settlement, type Visit } from '../BusinessRecords'
import { BusinessPage, useBusiness } from '../BusinessProvider'
import EarningsPending, { type PendingRow } from '../EarningsPending'

const TABS = [{ key: 'ozet', label: 'Özet' }, { key: 'bekleyen', label: 'Bekleyen' }, { key: 'gecmis', label: 'Geçmiş' }] as const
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
  return visibleSettlements(all)
}

/**
 * HAKEDIS.md §2: every amount of the screen. Any failure (network, timeout, 4xx incl. 401/403, 5xx, another shape) ends
 * in one state, "no summary", as in mobile OdemeTakibi.tsx fetchOzet (423-432): the screen then shows the old sums over
 * the rows, without a notice.
 * The time limit is above the proxy's own (15 s): the rows of a round wait for this answer, so it must always come.
 */
async function readSummary(id: number): Promise<EarningsSummary> {
  const summary = parseEarningsSummary((await api('business-earnings/' + id, 'GET', undefined, undefined, AbortSignal.timeout(20_000))).data, id)
  if (!summary) throw Error('Hakediş özeti doğrulanamadı.')
  return summary
}

/**
 * One read: done when `on` and again with every revision; the old answer stays meanwhile. rows is null until this business has an answer.
 * done and failed tell how the last finished round ended; unlike error they are not cleared when the next round starts.
 */
function useList<T>(read: (id: number, live: () => boolean) => Promise<T>, id: number, on: boolean, revision: number) {
  const [state, setState] = useState<{ id: number; answer: { rows: T; at: number } | null; done: number; failed: boolean } | null>(null)
  const [error, setError] = useState('')
  const request = useRef(0)
  useEffect(() => {
    if (!on) return
    const current = ++request.current
    let active = true
    const live = () => active && current === request.current
    setError('')
    read(id, live).then(rows => { if (live()) setState({ id, answer: { rows, at: revision }, done: revision, failed: false }) }, e => {
      if (!live()) return
      setError(e.message)
      setState(old => ({ id, answer: old?.id === id ? old.answer : null, done: revision, failed: true }))
    })
    return () => { active = false }
  }, [read, id, on, revision])
  /** An answer that was asked for before the change is dropped. */
  const change = useCallback((update: (rows: T) => T) => {
    request.current++
    setState(old => old?.answer ? { ...old, answer: { ...old.answer, rows: update(old.answer.rows) } } : old)
  }, [])
  // Another business's answer is never shown as this one's.
  // at: the revision the answer was read in, so two lists can tell which of them is older.
  const mine = state?.id === id ? state : null
  return { rows: mine?.answer ? mine.answer.rows : null, at: mine?.answer ? mine.answer.at : -1, done: mine ? mine.done : -1, failed: !!mine?.failed, error, change }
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
  const read = useList(readSettlements, id, on, revision)
  const summary = useList(readSummary, id, on, revision)
  const items = useMemo(() => summary.rows && earningItems(summary.rows), [summary.rows])
  // A failed reread keeps the summary that was read before, and says so.
  const stale = summary.rows && summary.error ? 'Hakediş özeti yenilenemedi; son okunan tutarlar gösteriliyor.' : ''
  // No summary was ever read and the last try failed: the rows are the source, as on mobile (sunucuOzet null). No notice.
  // It stays so while the next try is on its way: the lists are not taken down for a reread.
  const fallback = !summary.rows && summary.failed
  const settled = !!summary.rows || fallback
  // The rows on the screen. Rows that answered before their round's summary wait for it behind the rows of the round before:
  // nothing is judged by a summary that may be older than the row, and no card leaves the screen for the wait.
  const kept = useRef<{ id: number; rows: Settlement[]; at: number } | null>(null)
  // The first rows of a business wait too once there is a summary to judge them with; without one nothing is shown yet anyway.
  if (read.rows && (read.at <= summary.done || (kept.current?.id !== id && !summary.rows))) kept.current = { id, rows: read.rows, at: read.at }
  const records = { rows: kept.current?.id === id ? kept.current.rows : null, error: read.error }
  // The summary of the rows' round failed: a row the summary read before has no item for may be new, so it is not judged.
  const behind = !!summary.rows && !!records.rows && kept.current!.at > summary.at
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
  const counts: Record<Tab, number> = { ozet: 0, bekleyen: pending.rows?.length ?? 0, gecmis: records.rows?.length ?? 0 }
  const failure = (error: string) => error && (
    <div role="alert" className={panel}>
      <p>{error}</p>
      <button type="button" className={btn} onClick={reload}>Tekrar dene</button>
    </div>
  )
  const waiting = (error: string) => !error && <p role="status" className="py-8 text-center">Kazançlar yükleniyor…</p>

  return (
    <BusinessPage variant="list" title="Kazanç" subtitle={mode === 'lead_gen' ? 'Online ödeme kapalı' : 'Kazanç ve alacak takibi'} back={false}
      actions={<button type="button" aria-label="Kazançları yenile" onClick={reload} className={cn(focus, 'grid size-11 place-items-center rounded-xl hover:bg-th-overlay/5')}><RefreshCw aria-hidden size={20} /></button>}>
      {mode === 'loading' && <p role="status">Ödeme ayarları kontrol ediliyor…</p>}
      {(mode === 'error' || (on && modeFailed)) && failure('Ödeme ayarları doğrulanamadı. Kazançları yenileyin.')}
      {mode === 'lead_gen' && (
        <section className={cn(panel, 'mx-auto max-w-xl space-y-4 py-10 text-center')}>
          <span aria-hidden className="mx-auto grid size-24 place-items-center rounded-full bg-gradient-to-br from-[#FFD32E] to-[#FFC507] text-mobile-ink"><Hand size={48} /></span>
          <h2>Ödeme Takibi</h2>
          <p>Komisyon ve hesaplaşma takibi şu anda kapalı. Lead-gen modda randevu başına komisyon alınmıyor — aysonu B2B mutabakat ile fatura kesilecektir.</p>
          <Link href="/isletmem" className={btn}>Ana Sayfaya Dön</Link>
        </section>
      )}
      {on && <>
        {/* One error box right under the title, above the tabs: a failed list or summary is seen on every tab. */}
        {failure([...new Set([stale, pending.error, records.error])].filter(Boolean).join(' '))}
        <div role="tablist" aria-label="Kazanç bölümleri" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1 rounded-2xl border border-mobile-line bg-white p-1 dark:border-th-border/30 dark:bg-th-bg md:max-w-lg">
          {TABS.map(({ key, label }) => (
            <button key={key} ref={node => { buttons.current[key] = node }} type="button" role="tab" id={'kazanc-sekme-' + key} aria-controls={'kazanc-' + key}
              aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
              className={cn(focus, 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold', tab === key ? 'bg-mobile-brand text-mobile-ink' : 'text-th-fg-sub')}>
              {label}{counts[key] > 0 && <> <span className={cn('rounded-full px-1.5 text-xs', tab === key ? 'bg-white/60' : 'bg-th-overlay/10 text-th-fg')}>{counts[key]}</span></>}
            </button>
          ))}
        </div>
        {/* The panels stay mounted: an open detail or a sent reminder is not lost with the tab. */}
        <div role="tabpanel" id="kazanc-ozet" aria-labelledby="kazanc-sekme-ozet" hidden={tab !== 'ozet'} className="space-y-4">
          {pending.rows && records.rows && settled && !pending.error && !records.error
            ? <Summary pending={pending.rows} records={records.rows} summary={summary.rows} items={items} onPending={() => open('bekleyen')} />
            : waiting([...new Set([pending.error, records.error])].filter(Boolean).join(' '))}
        </div>
        <div role="tabpanel" id="kazanc-bekleyen" aria-labelledby="kazanc-sekme-bekleyen" hidden={tab !== 'bekleyen'} className="space-y-4">
          {pending.rows ? <EarningsPending rows={pending.rows} failed={!!pending.error} change={pending.change} onCompleted={reload} /> : waiting(pending.error)}
        </div>
        <div role="tabpanel" id="kazanc-gecmis" aria-labelledby="kazanc-sekme-gecmis" hidden={tab !== 'gecmis'} className="space-y-4">
          {/* Without the summary the cards show the old view of the rows (mobile kalemSinifi null). */}
          {records.rows && settled ? (!records.error || records.rows.length > 0) && <BusinessRecords kind="settlements" rows={records.rows} visits={visits} items={items} stale={behind} /> : waiting(records.error)}
        </div>
      </>}
    </BusinessPage>
  )
}

/**
 * OdemeTakibi.tsx renderOzetTab: the three totals and the channel rows are the server's; only "Platform Payı" comes from the rows.
 * summary null: the summary could not be read, so all four boxes are the old sums over the rows and there are no channel rows (481-489, 667).
 */
function Summary({ pending, records, summary, items, onPending }: { pending: PendingRow[]; records: Settlement[]; summary: EarningsSummary | null; items: Map<number, EarningItem> | null; onPending: () => void }) {
  const estimates = pending.map(row => calcEarnings(row))
  const expected = estimates.reduce((sum, item) => sum + item.expected, 0)
  const minimum = estimates.reduce((sum, item) => sum + item.minimum, 0)
  const old = summary && items ? null : fallbackTotals(records)
  const total = old ? old.total : summary!.kazanilan.toplam, waiting = old ? old.pending : summary!.bekleyen.toplam, paid = old ? old.paid : summary!.odenen.toplam
  const share = total > 0 ? Math.min(100, Math.round(paid / total * 100)) : 0
  const boxes: [string, number, LucideIcon, string][] = [
    ['Toplam Hakediş', total, Wallet, 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
    ['Aktarım Bekleyen', waiting, Clock, 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
    ['Aktarılan', paid, CircleCheck, 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
    ['Platform Payı', old ? old.commission : earnedCommission(records, items!), Percent, 'bg-slate-500/15 text-slate-700 dark:text-slate-300'],
  ]
  const channels: [string, number][] = summary ? [['NomuPay hesabınıza aktarılacak', summary.bekleyen.nomupay], ["Platformdan IBAN'ınıza ödenecek", summary.bekleyen.iban]] : []
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <section aria-label="Beklenen kazanç" className="space-y-5 rounded-3xl bg-gradient-to-br from-[#FFDD55] via-[#FFC507] to-[#F5A300] p-5 text-mobile-ink">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-sm font-semibold">Beklenen kazanç</span>
            <strong className="block break-words font-display text-3xl font-extrabold tabular-nums">{money(expected)}</strong>
            <span className="block text-sm">{pending.length ? pending.length + ' onaylı randevudan' : 'Onaylı randevu yok'}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-white/45 px-3 py-2 text-xs"><ShieldHalf aria-hidden size={16} /><span>İptalde en az<b className="block text-sm tabular-nums">{money(minimum)}</b></span></div>
        </div>
        <div className="space-y-2">
          <div role="progressbar" aria-label="Aktarılan hakediş" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="h-2.5 overflow-hidden rounded-full bg-white/50">
            <div className="h-full rounded-full bg-emerald-600" style={{ width: share + '%' }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm"><span>Aktarılan <b>{money(paid)}</b></span><span>Bekleyen <b>{money(waiting)}</b></span></div>
        </div>
      </section>
      <section aria-labelledby="earnings-summary" className="space-y-3">
        <h2 id="earnings-summary">Kazanç Özeti</h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
          {boxes.map(([label, value, Icon, tone]) => (
            <div key={label} className={cn(panel, 'min-w-0 space-y-1')}>
              <span aria-hidden className={cn('grid size-9 place-items-center rounded-xl', tone)}><Icon size={18} /></span>
              <dt className="text-xs text-th-fg-sub">{label}</dt>
              <dd className="break-words font-bold tabular-nums">{money(value)}</dd>
            </div>
          ))}
        </dl>
        {!old && waiting > 0 && (
          <dl aria-label="Aktarım bekleyen tutarın dağılımı" className={cn(panel, 'space-y-2 text-sm')}>
            {channels.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3">
                <dt className="min-w-0 text-th-fg-sub">{label}</dt>
                <dd className="shrink-0 font-bold tabular-nums">{money(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      {pending.length > 0 && (
        <button type="button" onClick={onPending} className={cn(focus, panel, 'flex w-full items-center gap-3 space-y-0 text-left hover:border-brand-500 lg:col-span-2')}>
          <CalendarClock aria-hidden size={24} className="shrink-0" />
          <span className="min-w-0 flex-1"><strong className="block">{pending.length} Bekleyen Randevu</strong><span className="block text-sm text-th-fg-sub">Detaylar için tıklayın</span></span>
          <ArrowRight aria-hidden size={18} className="shrink-0" />
        </button>
      )}
    </div>
  )
}
