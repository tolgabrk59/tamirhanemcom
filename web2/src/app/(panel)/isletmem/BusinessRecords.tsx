'use client'
// Mobile reference: app/(user)/ServiceRating.tsx (reviews) and GecmisKart of components/payment/OdemeTakibiKartlari.tsx (settlements).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IonStar, IonStarOutline, MciAlertCircleOutline, MciBankCheck, MciCashRegister, MciCommentTextMultiple, MciInformationOutline, MciStarOutline } from '@/components/icons/mobil'
import ReportReview from '@/components/ReportReview'
import { Loader } from '@/components/shared/Loader'
import { mediaUrl, upperTr } from '@/lib/businessRules'
import { scenarioLabel, settlementView, type Settlement as SettlementFields } from '@/lib/earningsRules'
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
  | { kind: 'settlements'; rows: Settlement[]; visits: Map<number, Visit> }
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
  return <span aria-hidden className="flex text-amber-500">{[1, 2, 3, 4, 5].map(n => { const Icon = n <= value ? IonStar : IonStarOutline; return <Icon key={n} size={size} className="max-lg:mr-0.5 max-lg:size-4" /> })}</span>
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
      <MciAlertCircleOutline aria-hidden size={44} className="mx-auto text-red-600 dark:text-red-400" />
      <p>{error}</p>
      <button type="button" className={btn} onClick={() => setAttempt(n => n + 1)}>Tekrar Dene</button>
    </div>
  )
  if (!rows) return <Loader label="Değerlendirmeler yükleniyor..." className="flex justify-center py-10" />
  const stats = ratingStats(rows.map(row => row.value))
  return (
    <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-4 lg:sticky lg:top-6">
        {card}
        <section aria-label="Puan özeti" className={cn(panel, 'space-y-4 max-lg:p-6 lg:p-5')}>
          <div className="flex flex-col items-center gap-1 max-lg:gap-2 max-lg:border-b max-lg:border-mobile-line max-lg:pb-5 dark:border-th-border/20">
            <span className="font-display text-5xl font-extrabold text-amber-600 dark:text-[#FFC507]">{formatAverage(stats)}</span>
            <Stars value={Math.round(stats.average)} size={22} />
            <span className="text-sm lg:text-base text-th-fg-sub max-lg:text-base max-lg:font-semibold">{stats.total} Değerlendirme</span>
          </div>
          {/* No review yet: five empty bars say nothing on the wide screen; the phone keeps them as the app does. */}
          <ul className={cn('space-y-2', !stats.total && 'lg:hidden')}>
            {([5, 4, 3, 2, 1] as const).map(n => (
              <li key={n} className="flex items-center gap-2 text-sm lg:text-base">
                <span className="flex w-8 shrink-0 items-center gap-1">{n}<IonStar aria-hidden size={13} className="text-amber-500" /></span>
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
        <div className="flex items-center justify-between gap-2"><h2 id="reviews-title" ref={title} tabIndex={-1} className="max-lg:!text-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">Müşteri Yorumları</h2><MciCommentTextMultiple aria-hidden size={24} className="text-th-fg max-lg:text-amber-600 dark:max-lg:text-brand-500" /></div>
        {!rows.length ? <Empty Icon={MciStarOutline} title="Henüz Değerlendirme Yok" text="Müşterilerinizden ilk değerlendirmeyi almak için onaylanmış randevular tamamlanmalıdır." /> : (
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
    <article className={cn(panel, 'min-w-0 max-lg:space-y-4 max-lg:p-5 lg:p-5')}>
      <div className="flex flex-wrap items-center gap-3">
        {avatar
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={mediaUrl({ id: 0, url: avatar })} alt="" className="size-12 shrink-0 rounded-full object-cover" />
          : <span aria-hidden data-initial className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-r from-[#FFD32E] to-[#FFC507] text-lg font-bold text-mobile-ink">{upperTr(name.charAt(0))}</span>}
        <div className="min-w-0 flex-1">
          <strong className="block break-words">{name}</strong>
          <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:font-medium">{reviewTime(row.createdAt)}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5"><Stars value={Math.round(value)} size={16} /><span className="text-sm lg:text-base font-bold max-lg:text-xs max-lg:text-th-fg-sub">{value}/5</span></div>
      </div>
      {row.comment && <div data-comment className="break-words rounded-lg border-l-4 border-[#10B981] bg-[rgba(16,185,129,.15)] p-3 text-sm lg:text-base text-th-fg max-lg:rounded-2xl max-lg:p-4 max-lg:font-medium max-lg:leading-[22px]">{row.comment}</div>}
      {children}
    </article>
  )
}

/** Cards shown at first and added by each "Daha fazla göster". */
const PAGE = 10
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'

/** The first control of a card that is on the screen. */
const control = (root: HTMLElement | null, id: number) => root?.querySelector<HTMLElement>('[data-settlement="' + id + '"] :is(button:not(:disabled), a[href])')

/**
 * The history as the app lists it (OdemeTakibi.tsx:704-739): every row the server sent, in its order. There is no filter,
 * by the user's decision of 2026-12-27 ("süzgeç mobildeki gibi"): the app has none on this screen.
 * visits: the full appointment records, which carry more than the settlement's own copy.
 * The web's own, kept: ten cards at a time ("Daha fazla göster"), and a reread that takes nothing down that was opened.
 */
function Settlements({ rows, visits }: { rows: Settlement[]; visits: Map<number, Visit> }) {
  // All of it lives here, above the cards and by row: a reread in the background gives new rows, and a card that moves or
  // goes keeps its open detail and its payment window.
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
    // After the window's own cleanup. The button of the first card on the screen, else the list's own button: never the body.
    const timer = setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      const place = control(root.current, rows[0]?.id ?? -1) ?? root.current?.querySelector<HTMLElement>('[data-more]')
      place?.focus()
    }, 0)
    return () => clearTimeout(timer)
  }, [paying, rows])
  const paid = paying === null ? undefined : rows.find(row => row.id === paying)
  const paidVisit = paid?.visit ? visits.get(paid.visit.id) ?? paid.visit : null
  const gone = paying !== null && !paidVisit
  // The row of the open window is no longer in the list, or has no appointment any more: there is nothing to show a window for.
  useEffect(() => { if (gone) setPaying(null) }, [gone])
  if (!rows.length) return <Empty Icon={MciCashRegister} title="Henüz hesaplaşma kaydı yok" text="Tamamlanan randevularınız burada görünecek" />
  // As many as were asked for, and never fewer than reach the lowest card that was on the screen and is still in the list.
  const count = Math.max(shown, rows.reduce((at, row, i) => seen.current.has(row.id) ? i + 1 : at, 0))
  const visible = rows.slice(0, count)
  seen.current = new Set(visible.map(row => row.id))
  const rest = rows.length - visible.length
  function more() {
    added.current = rows[count]?.id ?? null
    setShown(count + PAGE)
  }
  const toggle = (id: number) => setExpanded(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next })

  return (
    // Its own box around the spaced one: the spacing of a list would move the window from its place (bottom sheet, centred from sm).
    <div ref={root}>
     <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {visible.map(row => (
          <SettlementCard key={row.id} row={row} view={settlementView(row)} visit={row.visit ? visits.get(row.visit.id) ?? row.visit : null}
            expanded={expanded.has(row.id)} onToggle={() => toggle(row.id)} onPayment={() => setPaying(row.id)} />
        ))}
      </div>
      {rest > 0 && (
        <button type="button" data-more onClick={more} className={cn(ring, 'inline-flex min-h-11 lg:min-h-12 w-full items-center justify-center rounded-xl border border-th-border/25 px-3 text-sm lg:text-base font-semibold hover:border-brand-500')}>
          Daha fazla göster ({rest})
        </button>
      )}
     </div>
      {/* One window for the list, keyed by its row: it does not close when its card moves or goes. */}
      {paid && paidVisit && <PaymentDialog key={paid.id} a={paidVisit} role="servis" onClose={() => setPaying(null)} />}
    </div>
  )
}

/**
 * The card is the row as it is (GecmisKart, OdemeTakibiKartlari.tsx:325-390): the badge from the row's own marks
 * (kayitDurumu, OdemeTakibi.tsx:463-487) and the row's own share (:334). view: that badge and that share.
 * expanded, onToggle, onPayment: the open detail and the payment window are the list's, so they outlive the card.
 */
function SettlementCard({ row, view, visit, expanded, onToggle, onPayment }: {
  row: Settlement; view: ReturnType<typeof settlementView>; visit: Visit | null; expanded: boolean; onToggle: () => void; onPayment: () => void
}) {
  const { status, share } = view
  const credit = row.platform_kredi_faturasi
  const rate = Number(row.komisyon_orani)
  const tone = status.tone
  const slot = slotText(visit && { date: visit.appointmentDate, timeSlot: visit.timeSlot })
  // OdemeTakibiKartlari.tsx:337, 384: the time of the payment when the row has one, else the day of the record.
  const paidAt = stepTime(row.odeme_tarihi || row.sgate_released_at)
  const created = new Date(row.createdAt || '')
  const lines: [string, string][] = share <= 0 ? [['Bu kayıttan ödeme', 'Yok']] : [
    ['Müşterinin ödediği', money(row.odenen_tutar)],
    ...(Number(row.kullanici_iade) > 0 ? [['Müşteriye iade', '− ' + money(row.kullanici_iade)] as [string, string]] : []),
    [credit ? 'Kredi farkı' : 'Platform payı' + (rate > 0 ? ' (%' + rate.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ')' : ''), '− ' + money(row.platform_komisyonu)],
    [credit ? 'Fatura tutarınız (KDV dahil)' : status.paid ? 'Hesabınıza geçen' : 'Net hakediş', money(share)],
  ]
  const Note = status.paid ? MciBankCheck : MciInformationOutline
  return (
    <div data-settlement={row.id} className="min-w-0">
      <CardFrame tone={tone} label={status.label.toLocaleUpperCase('tr-TR')} side={scenarioLabel(row.senaryo)}>
        <Identity tone={tone} name={visit?.customerName || 'Müşteri'} id={visit?.id} car={carText(visit) || slot} plate={visit?.vehiclePlate} service={visit?.serviceItems?.[0]?.name || visit?.services?.[0]} />
        <Breakdown rows={lines}>
          {status.meta && <div className="flex items-start gap-2 border-t border-th-border/10 pt-2 text-xs lg:text-sm text-th-fg-sub"><Note aria-hidden size={15} className="shrink-0 max-lg:size-3.5" /><span>{status.meta}</span></div>}
        </Breakdown>
        <div className="flex flex-wrap gap-2">
          <PaymentButton primary disabled={!visit} onClick={onPayment} />
          <VisitLink id={visit?.id} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DetailToggle open={expanded} onToggle={onToggle} />
          <span className="text-xs lg:text-sm text-th-fg-sub">{paidAt ? 'Ödeme ' + paidAt : Number.isNaN(created.getTime()) ? '' : created.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        {expanded && <Details visit={visit} slot={slot} method={visit?.paymentMethod ?? (credit ? 'wallet' : 'card')} />}
      </CardFrame>
    </div>
  )
}
