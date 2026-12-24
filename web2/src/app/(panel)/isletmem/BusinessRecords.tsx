'use client'
// Mobile reference: app/(user)/ServiceRating.tsx (reviews) and GecmisKart of components/payment/OdemeTakibiKartlari.tsx (settlements).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Info, Landmark, MessagesSquare, ReceiptText, Star, TriangleAlert } from 'lucide-react'
import ReportReview from '@/components/ReportReview'
import { mediaUrl, upperTr } from '@/lib/businessRules'
import { rowEarnings, scenarioLabel, settlementGroup, settlementView, type EarningItem, type RowEarning, type Settlement as SettlementFields, type SettlementGroup } from '@/lib/earningsRules'
import { api, mobileButton as btn, panel } from '@/lib/mobil'
import { money, stepTime } from '@/lib/paymentStatus'
import { formatAverage, ratingStats } from '@/lib/ratingRules'
import { cn } from '@/lib/utils'
import { PaymentDialog, type PaymentCard } from '../profilim/randevular/PaymentStatus'
import { useBusiness } from './BusinessProvider'
import { Breakdown, CardFrame, carText, DetailToggle, Details, Empty, Identity, PaymentButton, slotText, VisitLink } from './EarningsPending'

export type Visit = PaymentCard & { serviceId?: number; serviceItems?: { name: string; price: number }[] }
export type Settlement = Omit<SettlementFields, 'visit'> & {
  createdAt?: string
  odenen_tutar?: number
  komisyon_orani?: number
  kullanici_iade?: number
  visit?: Visit | null
}
type Photo = { url?: string; data?: { attributes?: { url?: string } } | null }
type Person = { name?: string | null; surname?: string | null; username?: string | null; avatar?: Photo | null }
type Review = { id: number; value?: number; comment?: string | null; createdAt?: string; user?: { data?: { id: number; attributes?: Person } | null } | null }

type Props =
  | { kind: 'reviews'; id: number; accountId?: number; card?: ReactNode }
  | { kind: 'settlements'; rows: Settlement[]; visits: Map<number, Visit>; items: Map<number, EarningItem> | null; stale?: boolean }
export default function BusinessRecords(props: Props) {
  return props.kind === 'reviews' ? <Reviews {...props} /> : <Settlements {...props} />
}

async function readReviews(id: number, live: () => boolean) {
  const all: Review[] = []
  const seen = new Set<number>()
  for (let page = 1; live(); page++) {
    if (page > 9999) throw Error('Kayıt sınırı aşıldı.')
    const { data } = await api('business-reviews/' + id + '/' + page)
    if (!Array.isArray(data)) throw Error('Geçersiz kayıt yanıtı.')
    const previous = all.length
    for (const entry of data) {
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      all.push({ ...entry, ...entry.attributes })
    }
    if (data.length < 100) break
    if (all.length === previous) throw Error('Kayıt sayfası tekrarladı.')
  }
  return all
}

function Stars({ value, size }: { value: number; size: number }) {
  return <span aria-hidden className="flex text-amber-500">{[1, 2, 3, 4, 5].map(n => <Star key={n} size={size} className={n <= value ? 'fill-current' : ''} />)}</span>
}

/** card: the business above the summary. */
function Reviews({ id, accountId, card }: { id: number; accountId?: number; card?: ReactNode }) {
  const { say } = useBusiness()
  const title = useRef<HTMLHeadingElement>(null)
  const [rows, setRows] = useState<Review[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setRows(null)
    setError('')
    readReviews(id, () => active).then(list => { if (active) setRows(list) }, e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [id, attempt])

  /** The card is gone with its review: the page reports the result. */
  function blocked(target: number, message: string) {
    setRows(current => current && current.filter(row => Number(row.user?.data?.id) !== target))
    // The card that had the focus is gone: the list heading takes it once the result window closes.
    setTimeout(() => title.current?.focus({ preventScroll: true }), 0)
    say({ title: 'Kullanıcı Engellendi', message, tone: 'success' })
  }

  if (error) return (
    <div role="alert" className={cn(panel, 'py-10 text-center')}>
      <TriangleAlert aria-hidden size={44} className="mx-auto text-red-600 dark:text-red-400" />
      <p>{error}</p>
      <button type="button" className={btn} onClick={() => setAttempt(n => n + 1)}>Tekrar Dene</button>
    </div>
  )
  if (!rows) return <p role="status" className="py-10 text-center">Değerlendirmeler yükleniyor...</p>
  const stats = ratingStats(rows.map(row => row.value))
  return (
    <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-4 lg:sticky lg:top-6">
        {card}
        <section aria-label="Puan özeti" className={cn(panel, 'space-y-4')}>
          <div className="flex flex-col items-center gap-1">
            <span className="font-display text-5xl font-extrabold text-amber-600 dark:text-[#FFC507]">{formatAverage(stats)}</span>
            <Stars value={Math.round(stats.average)} size={22} />
            <span className="text-sm text-th-fg-sub">{stats.total} Değerlendirme</span>
          </div>
          <ul className="space-y-2">
            {([5, 4, 3, 2, 1] as const).map(n => (
              <li key={n} className="flex items-center gap-2 text-sm">
                <span className="flex w-8 shrink-0 items-center gap-1">{n}<Star aria-hidden size={13} className="fill-current text-amber-500" /></span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-th-border/20">
                  <span className="block h-full rounded-full bg-gradient-to-r from-[#FFD32E] to-[#FFC507]" style={{ width: (stats.total ? stats.distribution[n] / stats.total * 100 : 0) + '%' }} />
                </span>
                <span className="w-9 shrink-0 text-right text-th-fg-sub">({stats.distribution[n]})</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section aria-labelledby="reviews-title" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2"><h2 id="reviews-title" ref={title} tabIndex={-1} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">Müşteri Yorumları</h2><MessagesSquare aria-hidden size={24} className="text-amber-500" /></div>
        {!rows.length ? <Empty Icon={Star} title="Henüz Değerlendirme Yok" text="Müşterilerinizden ilk değerlendirmeyi almak için onaylanmış randevular tamamlanmalıdır." /> : (
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            {rows.map(row => {
              const author = Number(row.user?.data?.id) || null
              const foreign = !!accountId && author !== accountId
              return (
                <ReviewCard key={row.id} row={row}>
                  {foreign && (
                    <div className="[&_select]:rounded-lg [&_select]:border [&_select]:border-gray-400 [&_select]:bg-white [&_select]:px-2 [&_select]:text-mobile-ink">
                      <ReportReview id={row.id} userId={author} userName={reviewer(row)} onBlocked={blocked} />
                    </div>
                  )}
                </ReviewCard>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

/** 19.12.2026 14:05 */
function reviewTime(value?: string) {
  const date = new Date(value || '')
  if (Number.isNaN(date.getTime())) return 'Bilinmeyen tarih'
  return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function reviewer(row: Review) {
  const person = row.user?.data?.attributes
  return [person?.name, person?.surname].filter(Boolean).join(' ').trim() || person?.username || 'Kullanıcı'
}

function ReviewCard({ row, children }: { row: Review; children: ReactNode }) {
  const person = row.user?.data?.attributes
  const name = reviewer(row)
  const avatar = person?.avatar?.url || person?.avatar?.data?.attributes?.url
  const value = Number(row.value) || 0
  return (
    <article className={cn(panel, 'min-w-0')}>
      <div className="flex flex-wrap items-center gap-3">
        {avatar
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={mediaUrl({ id: 0, url: avatar })} alt="" className="size-12 shrink-0 rounded-full object-cover" />
          : <span aria-hidden data-initial className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-r from-[#FFD32E] to-[#FFC507] text-lg font-bold text-mobile-ink">{upperTr(name.charAt(0))}</span>}
        <div className="min-w-0 flex-1">
          <strong className="block break-words">{name}</strong>
          <span className="block text-xs text-th-fg-sub">{reviewTime(row.createdAt)}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5"><Stars value={Math.round(value)} size={16} /><span className="text-sm font-bold">{value}/5</span></div>
      </div>
      {row.comment && <div data-comment className="break-words rounded-lg border-l-4 border-[#10B981] bg-[rgba(16,185,129,.15)] p-3 text-sm text-th-fg">{row.comment}</div>}
      {children}
    </article>
  )
}

/** Cards shown at first and added by each "Daha fazla göster". */
const PAGE = 10
type Filter = 'tumu' | SettlementGroup
const FILTERS: [Filter, string][] = [['tumu', 'Tümü'], ['bekleyen', 'Bekleyen'], ['odenen', 'Ödenen'], ['yok', 'Ödeme yok']]
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'

/** The first control of a card that is on the screen. */
const control = (root: HTMLElement | null, id: number) => root?.querySelector<HTMLElement>('[data-settlement="' + id + '"] :is(button:not(:disabled), a[href])')

/**
 * visits: the full appointment records, which carry more than the settlement's own copy. items: the server's result per appointment.
 * items null: the summary could not be read; every card then shows the old view of its own row, as on mobile.
 * stale: the items are from a summary read before these rows; a row without an item is then not judged.
 */
function Settlements({ rows, visits, items, stale = false }: { rows: Settlement[]; visits: Map<number, Visit>; items: Map<number, EarningItem> | null; stale?: boolean }) {
  // All of it lives here, above the cards and by row: a reread in the background gives new rows, and a card that moves or
  // leaves the list for a while keeps its open detail and its payment window.
  const [filter, setFilter] = useState<Filter>('tumu')
  const [shown, setShown] = useState(PAGE)
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set())
  const [paying, setPaying] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  /** The cards on the screen, by row: they stay on it when new rows come before them or one of them goes. */
  const seen = useRef<ReadonlySet<number>>(new Set())
  /** The first card "Daha fazla göster" added: it takes the focus, which the button may lose by leaving the page. */
  const added = useRef<number | null>(null)
  useEffect(() => {
    if (added.current === null) return
    control(root.current, added.current)?.focus()
    added.current = null
  }, [shown])
  /** The row whose window was open: when the window closes and could not give the focus back to its button, the list places it. */
  const closed = useRef<number | null>(null)
  useEffect(() => {
    const id = closed.current
    closed.current = paying
    if (paying !== null || id === null) return
    // After the window's own cleanup. The button of the card if it is on the screen again, else the filter in use: never the body.
    const timer = setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      (control(root.current, id) ?? root.current?.querySelector<HTMLElement>('button[aria-pressed="true"]'))?.focus()
    }, 0)
    return () => clearTimeout(timer)
  }, [paying])
  const paid = paying === null ? undefined : rows.find(row => row.id === paying)
  const paidVisit = paid?.visit ? visits.get(paid.visit.id) ?? paid.visit : null
  const gone = paying !== null && !paidVisit
  // The row of the open window is no longer in the list, or has no appointment any more: there is nothing to show a window for.
  useEffect(() => { if (gone) setPaying(null) }, [gone])
  if (!rows.length) return <Empty Icon={ReceiptText} title="Henüz hesaplaşma kaydı yok" text="Tamamlanan randevularınız burada görünecek" />
  // Over every row, never over the filtered or cut list: the carrier of an appointment is chosen among all its rows.
  const earnings = items && rowEarnings(rows, items, stale)
  const cards = rows.map(row => {
    const earning = earnings ? earnings.get(row.id) ?? {} : null
    const view = settlementView(row, earning)
    return { row, earning, view, group: settlementGroup(row, view, earning) }
  })
  const matching = filter === 'tumu' ? cards : cards.filter(card => card.group === filter)
  // As many as were asked for, and never fewer than reach the lowest card that was on the screen and is still in the list.
  const count = Math.max(shown, matching.reduce((at, card, i) => seen.current.has(card.row.id) ? i + 1 : at, 0))
  const visible = matching.slice(0, count)
  // A card that is only out of this filter for a while (not judged after a failed summary) is still remembered.
  const listed = new Set(matching.map(card => card.row.id))
  seen.current = new Set([...visible.map(card => card.row.id), ...rows.filter(row => seen.current.has(row.id) && !listed.has(row.id)).map(row => row.id)])
  const rest = matching.length - visible.length
  function pick(next: Filter) {
    if (next === filter) return
    seen.current = new Set()
    setFilter(next)
    setShown(PAGE)
  }
  function more() {
    added.current = matching[count]?.row.id ?? null
    setShown(count + PAGE)
  }
  const toggle = (id: number) => setExpanded(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next })

  return (
    // Its own box around the spaced one: the spacing of a list would move the window from its place (bottom sheet, centred from sm).
    <div ref={root}>
     <div className="space-y-4">
      <div role="group" aria-label="Geçmiş süzgeci" className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => pick(key)}
            className={cn(ring, 'min-h-11 rounded-full border px-4 text-sm font-semibold', filter === key ? 'border-[#FFC507] bg-[#FFC507] text-slate-900' : 'border-th-border/20 bg-th-bg text-th-fg-sub')}>
            {label} ({key === 'tumu' ? cards.length : cards.filter(card => card.group === key).length})
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          {visible.map(({ row, earning, view }) => (
            <SettlementCard key={row.id} row={row} earning={earning} view={view} visit={row.visit ? visits.get(row.visit.id) ?? row.visit : null}
              expanded={expanded.has(row.id)} onToggle={() => toggle(row.id)} onPayment={() => setPaying(row.id)} />
          ))}
        </div>
      ) : <p role="status" className={cn(panel, 'text-center text-sm text-th-fg-sub')}>Bu süzgeçte kayıt yok.</p>}
      {rest > 0 && (
        <button type="button" onClick={more} className={cn(ring, 'inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-th-border/25 px-3 text-sm font-semibold hover:border-brand-500')}>
          Daha fazla göster ({rest})
        </button>
      )}
     </div>
      {/* One window for the list, keyed by its row: it does not close when its card moves or leaves the filter. */}
      {paid && paidVisit && <PaymentDialog key={paid.id} a={paidVisit} role="servis" onClose={() => setPaying(null)} />}
    </div>
  )
}

/**
 * earning.item: none when this row earned nothing; its share and commission are then shown as nothing, whatever the row holds.
 * earning null: no summary. The card is the row as it is (OdemeTakibi.tsx:768 with kalemSinifi null, badge of 492-520).
 * view: the badge and the amount, read once in the list so that its filters and the card cannot disagree.
 * expanded, onToggle, onPayment: the open detail and the payment window are the list's, so they outlive the card.
 */
function SettlementCard({ row, earning, view, visit, expanded, onToggle, onPayment }: {
  row: Settlement; earning: RowEarning | null; view: ReturnType<typeof settlementView>; visit: Visit | null; expanded: boolean; onToggle: () => void; onPayment: () => void
}) {
  const { item, why } = earning ?? {}
  // The amount of the card and the amount in its note are one number: the item's. Without a summary it is the row's own share.
  const { status, share } = view
  const credit = row.platform_kredi_faturasi
  const rate = Number(row.komisyon_orani)
  const tone = status.tone
  const slot = slotText(visit && { date: visit.appointmentDate, timeSlot: visit.timeSlot })
  const paidAt = status.paid ? stepTime(earning ? item?.odemeTarihi : row.odeme_tarihi || row.sgate_released_at) : ''
  const created = new Date(row.createdAt || '')
  const lines: [string, string][] = share <= 0 ? [['Bu kayıttan ödeme', why === 'unknown' ? '–' : 'Yok']] : [
    ['Müşterinin ödediği', money(row.odenen_tutar)],
    ...(Number(row.kullanici_iade) > 0 ? [['Müşteriye iade', '− ' + money(row.kullanici_iade)] as [string, string]] : []),
    [credit ? 'Kredi farkı' : 'Platform payı' + (rate > 0 ? ' (%' + rate.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ')' : ''), '− ' + money(row.platform_komisyonu)],
    [credit ? 'Fatura tutarınız (KDV dahil)' : status.paid ? 'Hesabınıza geçen' : 'Net hakediş', money(share)],
  ]
  const Note = status.paid ? Landmark : Info
  return (
    <div data-settlement={row.id} className="min-w-0">
      <CardFrame tone={tone} label={status.label.toLocaleUpperCase('tr-TR')} side={scenarioLabel(row.senaryo)}>
        <Identity tone={tone} name={visit?.customerName || 'Müşteri'} id={visit?.id} car={carText(visit) || slot} plate={visit?.vehiclePlate} service={visit?.serviceItems?.[0]?.name || visit?.services?.[0]} />
        <Breakdown rows={lines}>
          {status.meta && <div className="flex items-start gap-2 border-t border-th-border/10 pt-2 text-xs text-th-fg-sub"><Note aria-hidden size={15} className="shrink-0" /><span>{status.meta}</span></div>}
        </Breakdown>
        <div className="flex flex-wrap gap-2">
          <PaymentButton primary disabled={!visit} onClick={onPayment} />
          <VisitLink id={visit?.id} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DetailToggle open={expanded} onToggle={onToggle} />
          <span className="text-xs text-th-fg-sub">{paidAt ? 'Ödeme ' + paidAt : Number.isNaN(created.getTime()) ? '' : created.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        {expanded && <Details visit={visit} slot={slot} method={visit?.paymentMethod ?? (credit ? 'wallet' : 'card')} />}
      </CardFrame>
    </div>
  )
}
