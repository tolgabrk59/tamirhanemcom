'use client'
/* eslint-disable @next/next/no-img-element */

import { BadgeCheck, Banknote, CalendarCheck, CalendarClock, Car, CheckCircle2, ChevronDown, ChevronUp, Pencil, Star, StickyNote, Trash2, Wrench } from '@/components/icons'
import RatingDialog from '../../randevular/RatingDialog'
import OfferInfo, { offerDay } from '../../teklifler/OfferInfo'
import type { OfferRow } from './page'
import { money } from '@/lib/paymentStatus'

type Props = {
  row: OfferRow
  userId: number
  given: Record<number, number> | null
  busy: boolean
  expanded: boolean
  onToggle: () => void
  onRated: (value: number) => void
  onNote: () => void
  onRebook: () => void
  onDelete: () => void
  onEditDate: () => void
  onEditPayment: () => void
}

function Info({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return <div className="flex min-w-[95px] flex-auto items-center gap-2 rounded-xl border border-th-border/10 bg-th-overlay/5 p-2.5">
    {icon}
    <div className="shrink-0">
      <p className="text-[11px] font-medium text-th-fg-muted">{label}</p>
      <div className="whitespace-nowrap text-sm font-bold tabular-nums text-th-fg">{children}</div>
    </div>
  </div>
}

const action = 'inline-flex min-h-9 flex-1 basis-[88px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-th-border/10 px-2 text-[11px] font-semibold transition active:scale-[0.98] disabled:opacity-50'
const edit = 'grid size-8 shrink-0 place-items-center rounded-full text-brand-500 transition hover:bg-brand-500/10 active:scale-95 disabled:opacity-50'

// Mobile PastOffers.tsx 989-1565, in its order: header, vehicle, price, info cards, note, actions, details.
export default function PastOfferCard({ row, userId, given, busy, expanded, onToggle, onRated, onNote, onRebook, onDelete, onEditDate, onEditPayment }: Props) {
  const info = row.details
  const car = info?.vehicle
  const rated = given?.[row.id]
  const rating = row.serviceRating != null && Number.isFinite(row.serviceRating) ? row.serviceRating.toFixed(1) : ''
  const day = offerDay(info?.completedAt || info?.matched || '') || '-'
  const name = row.serviceName || 'Bilinmeyen Servis'
  const year = car?.year || 'Model Yılı Belirtilmemiş'
  const canRate = !!given && !rated && !!row.serviceId && userId > 0
  // PastOffers.tsx 1445-1449: the saved day, else the completion time, else Belirtilmemiş.
  const completed = info?.completed ? offerDay(info.completed) : info?.completedAt ? completedTime(info.completedAt) : 'Belirtilmemiş'
  return <article data-offer-card={row.id}
    className="min-w-0 overflow-hidden rounded-2xl border border-th-border/15 bg-th-bg bg-gradient-to-br from-brand-500/[0.07] to-orange-300/[0.09] p-4 text-th-fg shadow-card">
    <div className="mb-3.5 flex items-center">
      <div className="relative shrink-0">
        {row.serviceImage
          ? <img src={row.serviceImage} alt="" className="size-[46px] rounded-full border-2 border-slate-400/15 object-cover" />
          : <div className="grid size-[46px] place-items-center rounded-full bg-gradient-to-br from-[#ffc507]/20 to-[#ffab00]/15 text-lg font-bold text-th-fg">
              {(name.trim()[0] || '?').toUpperCase()}
            </div>}
        <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-th-bg text-emerald-500">
          <BadgeCheck className="size-4" />
        </span>
      </div>
      <div className="ml-3 min-w-0 flex-1">
        <p className="truncate text-base font-semibold tracking-tight text-th-fg">{name}</p>
        <span className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-gradient-to-br from-[#ffebcc]/60 to-[#ffd78c]/30 px-2.5 py-0.5 text-[11px] font-semibold text-th-fg dark:from-[#ffebcc]/15 dark:to-[#ffd78c]/10">
          <Wrench className="size-3 shrink-0 text-th-fg-sub" />
          <span className="truncate">{row.categoryName || 'Hizmet'}</span>
        </span>
      </div>
      <button type="button" aria-label="Randevuyu Sil" disabled={busy} onClick={onDelete}
        className="ml-2 shrink-0 rounded-[10px] border border-red-400/20 bg-red-100/50 p-2 text-red-500 transition hover:bg-red-100 active:scale-95 disabled:opacity-50 dark:bg-red-500/10 dark:hover:bg-red-500/20">
        <Trash2 className="size-[18px]" />
      </button>
    </div>

    {car && <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-th-border/10 bg-gradient-to-br from-[#ffc864]/[0.18] to-[#ffb428]/[0.12] p-3">
      <div className="flex min-w-0 items-center gap-2">
        <Car className="size-[18px] shrink-0 text-th-fg-sub" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-th-fg">{car.brand || 'Bilinmeyen'} {car.model || 'Model'}</p>
          <p className="mt-0.5 text-xs text-th-fg-muted">{year}</p>
        </div>
      </div>
      {car.plate && <span className="shrink-0 rounded-[10px] border border-th-border/15 bg-th-bg px-3 py-1 font-mono text-xs font-bold tracking-wide text-th-fg">{car.plate}</span>}
    </div>}

    {row.offerPrice != null && <div className="mb-3">
      <div className="flex w-full items-center justify-center gap-3 rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/20 to-emerald-600/15 p-3.5">
        <Banknote className="size-5 shrink-0 text-emerald-500" />
        <div className="text-center">
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-500">Teklif Fiyatı</p>
          <p className="text-base font-extrabold tabular-nums text-emerald-500">{money(row.offerPrice)}</p>
        </div>
      </div>
    </div>}

    <div className="mb-3 flex flex-wrap gap-2">
      <Info icon={<CalendarCheck className="size-4 shrink-0 text-sky-500" />} label="Randevu">{day}</Info>
      {info?.total != null && Number(info.total) > 0 &&
        <Info icon={<Banknote className="size-4 shrink-0 text-emerald-500" />} label="Tutar">{money(info.total)}</Info>}
      {rating && <Info icon={<Star className="size-4 shrink-0 text-th-fg-sub" />} label="Puan">
        <span>{rating}</span>
        {rated && <span className="mt-0.5 flex w-fit items-center gap-0.5 rounded-md bg-emerald-500/15 px-1 text-[10px] font-semibold text-emerald-500 dark:text-emerald-400">
          <CheckCircle2 className="size-2.5" />Değerlendirildi
        </span>}
      </Info>}
    </div>

    {row.pastnote && <div className="mb-3 flex items-center gap-2 rounded-xl bg-sky-500/[0.12] p-2.5">
      <StickyNote className="size-4 shrink-0 text-sky-500" />
      <p className="line-clamp-2 break-words text-sm leading-snug text-th-fg-sub">{row.pastnote}</p>
    </div>}

    <div className="mb-2 flex flex-wrap gap-2">
      {canRate && <div className="flex-1 basis-[88px] [&>div]:w-full [&>div>button]:min-h-9 [&>div>button]:gap-1 [&>div>button]:whitespace-nowrap [&>div>button]:rounded-xl [&>div>button]:px-2 [&>div>button]:text-[11px]">
        <RatingDialog owner={false} id={row.id} service={row.serviceId!} user={userId} name="Deneyiminizi değerlendirin"
          given={0} allowed disabled={busy} saved={onRated} plain />
      </div>}
      <button type="button" className={action + ' bg-sky-500/[0.08] text-sky-700 dark:text-sky-400'} disabled={busy} onClick={onNote}>
        <StickyNote className="size-4 text-sky-500" />{row.pastnote ? 'Düzenle' : 'Not Ekle'}
      </button>
      <button type="button" className={action + ' bg-[#FFC507] text-[#353535]'} disabled={busy} onClick={onRebook}>
        <CalendarCheck className="size-4" />Yeniden Al
      </button>
    </div>

    {info && <>
      <button type="button" aria-expanded={expanded} onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-th-border/10 pt-3 text-sm font-semibold text-th-fg-sub">
        {expanded ? 'Detayları Gizle' : 'Detayları Göster'}
        {expanded ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
      </button>
      {expanded && <div className="mt-3 border-t border-th-border/10 pt-3">
        {/* PastOffers.tsx 1441-1511: Tamamlanma and Ödenecek Tutar with their edit buttons, above the full details. */}
        <dl className="mb-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-th-fg-sub">Tamamlanma</dt>
            <dd className="flex min-w-0 items-center gap-1 font-medium tabular-nums">
              <span>{completed}</span>
              <button type="button" aria-label="Tamamlanma Tarihi" disabled={busy} onClick={onEditDate} className={edit}>
                <CalendarClock className="size-4" />
              </button>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-th-fg-sub">Ödenecek Tutar</dt>
            <dd className="flex min-w-0 items-center gap-1 font-medium tabular-nums">
              <span>{info.payment ? money(info.payment) : 'Belirtilmemiş'}</span>
              <button type="button" aria-label="Ödenecek Tutar" disabled={busy} onClick={onEditPayment} className={edit}>
                <Pencil className="size-4" />
              </button>
            </dd>
          </div>
        </dl>
        <OfferInfo info={info} name={name} category={row.categoryName} note={row.notes} />
      </div>}
    </>}
  </article>
}

// PastOffers.tsx 370-407 formatDateTime: the day and the working-hour slot of the completion time.
function completedTime(value: string) {
  const time = new Date(value).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' })
  return offerDay(value) + ' ' + (time < '09:00' || time >= '18:00' ? time : time < '12:00' ? '09:00-12:00' : time < '15:00' ? '12:00-15:00' : '15:00-18:00')
}
