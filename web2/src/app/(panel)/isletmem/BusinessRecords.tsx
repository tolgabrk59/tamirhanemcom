'use client'
// Mobile reference: app/(user)/ServiceRating.tsx (reviews) and GecmisKart of components/payment/OdemeTakibiKartlari.tsx (settlements).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Info, Landmark, MessagesSquare, ReceiptText, Star, TriangleAlert } from 'lucide-react'
import ReportReview from '@/components/ReportReview'
import { mediaUrl, upperTr } from '@/lib/businessRules'
import { SCENARIO_LABELS, fallbackStatus, rowEarnings, settlementStatus, type EarningItem, type RowEarning, type Settlement as SettlementFields } from '@/lib/earningsRules'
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

/**
 * visits: the full appointment records, which carry more than the settlement's own copy. items: the server's result per appointment.
 * items null: the summary could not be read; every card then shows the old view of its own row, as on mobile.
 * stale: the items are from a summary read before these rows; a row without an item is then not judged.
 */
function Settlements({ rows, visits, items, stale = false }: { rows: Settlement[]; visits: Map<number, Visit>; items: Map<number, EarningItem> | null; stale?: boolean }) {
  if (!rows.length) return <Empty Icon={ReceiptText} title="Henüz hesaplaşma kaydı yok" text="Tamamlanan randevularınız burada görünecek" />
  const earnings = items && rowEarnings(rows, items, stale)
  return (
    <div className="grid gap-4 md:grid-cols-2 md:items-start">
      {rows.map(row => <SettlementCard key={row.id} row={row} earning={earnings ? earnings.get(row.id) ?? {} : null} visit={row.visit ? visits.get(row.visit.id) ?? row.visit : null} />)}
    </div>
  )
}

/**
 * earning.item: none when this row earned nothing; its share and commission are then shown as nothing, whatever the row holds.
 * earning null: no summary. The card is the row as it is (OdemeTakibi.tsx:768 with kalemSinifi null, badge of 492-520).
 */
function SettlementCard({ row, earning, visit }: { row: Settlement; earning: RowEarning | null; visit: Visit | null }) {
  const [payment, showPayment] = useState(false)
  const [expanded, expand] = useState(false)
  const { item, why } = earning ?? {}
  const status = earning ? settlementStatus(row, item, why) : fallbackStatus(row)
  // The amount of the card and the amount in its note are one number: the item's. Without a summary it is the row's own share.
  const share = earning ? item ? item.tutar : 0 : Math.max(0, parseFloat(String(row.servis_payi ?? '')) || 0)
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
      <CardFrame tone={tone} label={status.label.toLocaleUpperCase('tr-TR')} side={SCENARIO_LABELS[row.senaryo || ''] || row.senaryo || 'Tamamlandı'}>
        <Identity tone={tone} name={visit?.customerName || 'Müşteri'} id={visit?.id} car={carText(visit) || slot} plate={visit?.vehiclePlate} service={visit?.serviceItems?.[0]?.name || visit?.services?.[0]} />
        <Breakdown rows={lines}>
          {status.meta && <div className="flex items-start gap-2 border-t border-th-border/10 pt-2 text-xs text-th-fg-sub"><Note aria-hidden size={15} className="shrink-0" /><span>{status.meta}</span></div>}
        </Breakdown>
        <div className="flex flex-wrap gap-2">
          <PaymentButton primary disabled={!visit} onClick={() => showPayment(true)} />
          <VisitLink id={visit?.id} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DetailToggle open={expanded} onToggle={() => expand(value => !value)} />
          <span className="text-xs text-th-fg-sub">{paidAt ? 'Ödeme ' + paidAt : Number.isNaN(created.getTime()) ? '' : created.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        {expanded && <Details visit={visit} slot={slot} method={visit?.paymentMethod ?? (credit ? 'wallet' : 'card')} />}
      </CardFrame>
      {payment && visit && <PaymentDialog a={visit} role="servis" onClose={() => showPayment(false)} />}
    </div>
  )
}
