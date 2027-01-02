'use client'
/* eslint-disable @next/next/no-img-element */

import {
  MciCalendarCheck, MciCalendarEdit, MciCalendarRefresh, MciCarSide, MciCashMultiple, MciCheckCircle, MciCheckDecagram, MciChevronDown, MciChevronUp,
  MciNoteEditOutline, MciNotePlusOutline, MciNoteTextOutline, MciPencil, MciStar, MciTrashCanOutline, MciWrench,
} from '@/components/icons/mobil'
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

function Info({ icon, label, tint, children }: { icon: React.ReactNode; label: string; tint: string; children: React.ReactNode }) {
  return <div className={'flex min-w-[95px] flex-auto items-center gap-2 rounded-xl border border-th-border/10 bg-th-overlay/5 p-2.5 max-lg:min-h-14 max-lg:rounded-[14px] ' + tint}>
    {icon}
    <div className="shrink-0">
      <p className="text-[11px] font-medium text-th-fg-sub lg:text-th-fg-muted">{label}</p>
      <div className="whitespace-nowrap text-[13px] lg:text-sm font-bold tabular-nums text-th-fg">{children}</div>
    </div>
  </div>
}

const action = 'inline-flex min-h-9 max-lg:min-h-11 flex-1 basis-[88px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-th-border/10 px-2 text-xs lg:text-[11px] font-semibold transition active:scale-[0.98] disabled:opacity-50'
const edit = 'relative grid size-8 shrink-0 place-items-center rounded-lg max-lg:bg-[#FBC300]/[0.08] before:absolute before:-inset-1.5 before:content-[""] lg:rounded-full text-th-fg-sub transition hover:bg-brand-500/10 active:scale-95 disabled:opacity-50'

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
    className="min-w-0 overflow-hidden rounded-2xl border border-th-border/15 bg-th-bg p-4 text-th-fg shadow-card max-lg:border-transparent max-lg:bg-gradient-to-br max-lg:from-white max-lg:to-[#FFF5DC] dark:max-lg:border-th-border/15 dark:max-lg:from-transparent dark:max-lg:to-transparent">
    <div className="mb-3.5 flex items-center">
      <div className="relative shrink-0">
        {row.serviceImage
          ? <img src={row.serviceImage} alt="" className="size-[46px] rounded-full border-2 border-slate-400/15 object-cover" />
          : <div className="grid size-[46px] place-items-center rounded-full bg-gradient-to-br from-[#FBC300]/20 to-[#FBC300]/15 text-lg font-bold text-th-fg">
              {(name.trim()[0] || '?').toUpperCase()}
            </div>}
        <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-th-bg text-emerald-500">
          <MciCheckDecagram className="size-4" />
        </span>
      </div>
      <div className="ml-3 min-w-0 flex-1">
        <p className="truncate text-base font-semibold tracking-tight text-th-fg">{name}</p>
        <span className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-th-overlay/5 px-2.5 py-0.5 text-[11px] font-semibold text-th-fg max-lg:rounded-[14px] max-lg:bg-[#FFEBCC]/60 max-lg:py-1 dark:max-lg:bg-brand-500/10">
          <MciWrench className="size-[11px] shrink-0 text-[#FF8F00] lg:size-3 lg:text-th-fg-sub" />
          <span className="truncate">{row.categoryName || 'Hizmet'}</span>
        </span>
      </div>
      <button type="button" aria-label="Randevuyu Sil" disabled={busy} onClick={onDelete}
        className="ml-2 shrink-0 rounded-[10px] border border-red-400/20 bg-red-100/50 p-2 text-red-500 transition hover:bg-red-100 active:scale-95 disabled:opacity-50 dark:bg-red-500/10 dark:hover:bg-red-500/20">
        <MciTrashCanOutline className="size-[18px]" />
      </button>
    </div>

    {car && <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-th-border/10 bg-th-overlay/[0.03] p-3 max-lg:rounded-[14px] max-lg:border-slate-400/10 max-lg:bg-[#FFC864]/[0.18] dark:max-lg:bg-brand-500/10">
      <div className="flex min-w-0 items-center gap-2">
        <MciCarSide className="size-[18px] shrink-0 text-[#FF8F00] lg:text-th-fg-sub" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-th-fg">{car.brand || 'Bilinmeyen'} {car.model || 'Model'}</p>
          <p className="mt-0.5 text-xs text-th-fg-sub lg:text-th-fg-muted">{year}</p>
        </div>
      </div>
      {car.plate && <span className="shrink-0 rounded-[10px] border border-th-border/15 bg-th-bg px-3 py-1 font-mono text-xs font-bold tracking-wide text-th-fg">{car.plate}</span>}
    </div>}

    {row.offerPrice != null && <div className="mb-3">
      <div className="flex w-full items-center justify-center gap-3 rounded-[14px] border border-emerald-500/20 bg-emerald-500/[0.17] p-3.5 lg:rounded-xl lg:bg-emerald-500/10">
        <MciCashMultiple className="size-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div className="text-center">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Teklif Fiyatı</p>
          <p className="text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">{money(row.offerPrice)}</p>
        </div>
      </div>
    </div>}

    <div className="mb-3 flex flex-wrap gap-2">
      <Info tint="max-lg:border-slate-400/10 max-lg:bg-blue-500/[0.15]" icon={<MciCalendarCheck className="size-4 shrink-0 text-blue-500 lg:text-th-fg" />} label="Randevu">{day}</Info>
      {info?.total != null && Number(info.total) > 0 &&
        <Info tint="max-lg:border-slate-400/10 max-lg:bg-emerald-500/[0.15]" icon={<MciCashMultiple className="size-4 shrink-0 text-emerald-500 lg:text-th-fg" />} label="Tutar">{money(info.total)}</Info>}
      {rating && <Info tint="max-lg:border-slate-400/10 max-lg:bg-[#FBC300]/[0.18]" icon={<MciStar className="size-4 shrink-0 text-[#FF8F00] lg:text-th-fg" />} label="Puan">
        <span>{rating}</span>
        {rated && <span className="mt-0.5 flex w-fit items-center gap-0.5 rounded-md bg-emerald-500/15 px-1 text-[10px] font-semibold text-emerald-700 lg:text-emerald-500 dark:text-emerald-400">
          <MciCheckCircle className="size-2.5" />Değerlendirildi
        </span>}
      </Info>}
    </div>

    {row.pastnote && <div className="mb-3 flex items-center gap-2 rounded-xl bg-th-overlay/5 p-2.5 max-lg:rounded-[14px] max-lg:border max-lg:border-blue-500/20 max-lg:bg-blue-500/[0.12] max-lg:p-3">
      <MciNoteTextOutline className="size-4 shrink-0 text-blue-500 lg:text-th-fg" />
      <p className="line-clamp-2 break-words text-[13px] lg:text-sm leading-snug text-th-fg-sub">{row.pastnote}</p>
    </div>}

    <div className="mb-2 flex flex-wrap gap-2">
      {canRate && <div className="flex-1 basis-[88px] [&>div]:w-full [&>div>button]:min-h-9 [&>div>button]:gap-1 [&>div>button]:whitespace-nowrap [&>div>button]:rounded-xl [&>div>button]:px-2 [&>div>button]:text-[11px]">
        <RatingDialog owner={false} id={row.id} service={row.serviceId!} user={userId} name="Deneyiminizi değerlendirin"
          given={0} allowed disabled={busy} saved={onRated} plain />
      </div>}
      <button type="button" className={action + ' bg-th-overlay/5 text-th-fg max-lg:border-transparent max-lg:bg-[#DBEAFE]/60 max-lg:text-blue-700 dark:max-lg:bg-blue-500/15 dark:max-lg:text-blue-300'} disabled={busy} onClick={onNote}>
        {row.pastnote ? <MciNoteEditOutline className="size-[18px] lg:size-4" /> : <MciNotePlusOutline className="size-[18px] lg:size-4" />}{row.pastnote ? 'Düzenle' : 'Not Ekle'}
      </button>
      <button type="button" className={action + ' bg-[#FBC300] text-[#5A5A5A]'} disabled={busy} onClick={onRebook}>
        <MciCalendarRefresh className="size-[18px] lg:size-4" />Yeniden Al
      </button>
    </div>

    {info && <>
      <button type="button" aria-expanded={expanded} onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-th-border/10 pt-3 text-[13px] lg:text-sm font-semibold text-th-fg-sub">
        {expanded ? 'Detayları Gizle' : 'Detayları Göster'}
        {expanded ? <MciChevronUp className="size-5" /> : <MciChevronDown className="size-5" />}
      </button>
      {expanded && <div className="mt-3 border-t border-th-border/10 pt-3">
        {/* PastOffers.tsx 1441-1511: Tamamlanma and Ödenecek Tutar with their edit buttons, above the full details. */}
        <dl className="mb-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-th-fg-sub">Tamamlanma</dt>
            <dd className="flex min-w-0 items-center gap-1 font-medium tabular-nums">
              <span>{completed}</span>
              <button type="button" aria-label="Tamamlanma Tarihi" disabled={busy} onClick={onEditDate} className={edit}>
                <MciCalendarEdit className="size-4" />
              </button>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-th-fg-sub">Ödenecek Tutar</dt>
            <dd className="flex min-w-0 items-center gap-1 font-medium tabular-nums">
              <span>{info.payment ? money(info.payment) : 'Belirtilmemiş'}</span>
              <button type="button" aria-label="Ödenecek Tutar" disabled={busy} onClick={onEditPayment} className={edit}>
                <MciPencil className="size-4" />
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
