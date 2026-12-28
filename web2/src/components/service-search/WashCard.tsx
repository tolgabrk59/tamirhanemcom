'use client'

import Image from 'next/image'
import Link from 'next/link'
import { CalendarCheck, Car, Heart, MapPin, Navigation, Star } from '@/components/icons'
import { BookingLink } from '@/components/service-search/BookingAccess'
import { ratingLabel, startingPrice, type SortKey } from '@/lib/discovery'
import { distanceText, formatMoney } from '@/lib/homeRules'
import { drivingLink } from '@/lib/roadDistance'
import { getServiceBookingInfo, ornekIsletmeMi } from '@/lib/serviceAvailability'
import type { useServiceFavorites } from '@/lib/useServiceFavorites'

export type WashService = {
  id: number
  name: string
  location: string
  district?: string
  neighborhood?: string
  city?: string
  address: string
  pic: string | null
  rating: number | null
  rating_count: number | null
  latitude: number | null
  longitude: number | null
  distance?: number
  byRoad?: boolean
  driveDuration?: string
  discountPercent?: number
  car_wash_pricing?: unknown
  amenities?: string[]
  is_insured?: boolean
  ornek_isletme?: boolean
  available?: boolean
  working_hours?: unknown
  is_open_24_7?: boolean | null
}

/** Detail and booking links of a wash card: the tip first, then the wash key, like every other list card. */
export function washLinks(id: number, bookingTip: string, washKey: string) {
  const tip = bookingTip ? 'tip=' + encodeURIComponent(bookingTip) : '', key = washKey ? 'hizmet=' + encodeURIComponent(washKey) : ''
  const query = [tip, key].filter(Boolean).join('&')
  return { detail: '/servis-ara/' + id + (query ? '?' + query : ''), booking: '/randevu?serviceId=' + id + (query ? '&' + query : '') }
}

export function washPrice(service: WashService) {
  return startingPrice(service.car_wash_pricing as Parameters<typeof startingPrice>[0])
}

const yellow = 'flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FFC507] px-2 text-center text-sm font-bold text-slate-900 hover:brightness-95'

/** Booking button; a shop that cannot be booked gets a disabled button that names the reason. */
export function WashBooking({ service, href, className = '' }: { service: WashService; href: string; className?: string }) {
  const booking = getServiceBookingInfo(service), sample = ornekIsletmeMi(service)
  return booking.bookable && !sample
    ? <BookingLink href={href} className={yellow + ' ' + className}><CalendarCheck size={16} className="hidden sm:block" aria-hidden/>Randevu Al</BookingLink>
    : <button type="button" disabled className={'min-h-11 rounded-xl bg-th-overlay/5 px-2 text-sm font-semibold text-th-fg-sub ' + className}>{sample ? 'Örnek İşletme' : booking.shortLabel || 'Uygun değil'}</button>
}

export function WashPhoto({ service, sizes }: { service: WashService; sizes: string }) {
  return service.pic
    ? <Image src={service.pic} alt="" fill sizes={sizes} className="object-cover"/>
    : <span className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#FFE27A] to-[#FFC507]"><Car size={40} className="text-slate-900/30" aria-hidden/></span>
}

export const SampleBadge = () => <span className="inline-flex w-fit rounded-full border border-th-border/20 bg-th-bg px-2 py-0.5 text-[10px] font-semibold text-th-fg-sub">Örnek</span>

type Props = {
  service: WashService
  variant: 'wash' | 'near'
  bookingTip: string
  washKey: string
  favorite: ReturnType<typeof useServiceFavorites>
  /** near: position in the list and its sort; only the first card gets a rank badge. */
  index?: number
  sortBy?: SortKey
}

export default function WashCard(props: Props) {
  return props.variant === 'near' ? <NearCard {...props}/> : <ListCard {...props}/>
}

// Mobile CarWashServiceList card.
function ListCard({ service, bookingTip, washKey, favorite }: Props) {
  const links = washLinks(service.id, bookingTip, washKey)
  const price = washPrice(service), rating = ratingLabel(service.rating, service.rating_count)
  const distance = distanceText(service.distance, service.byRoad), place = service.district || service.address || service.location
  const saved = favorite.favorites.has(service.id)
  return <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-th-border/20 bg-th-bg shadow-sm">
    <div className="relative h-28 sm:h-40">
      <Link href={links.detail} tabIndex={-1} aria-hidden className="absolute inset-0"><WashPhoto service={service} sizes="(max-width: 1023px) 50vw, 33vw"/></Link>
      {!!service.discountPercent && <span className="absolute left-2 top-2 rounded-lg bg-red-600 px-2 py-1 text-xs font-bold text-white">%{service.discountPercent} İndirim</span>}
      {favorite.loaded && <button type="button" aria-label={service.name + ' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
        className="absolute right-1.5 top-1.5 grid size-10 place-items-center rounded-full bg-white/90 text-rose-600 shadow disabled:opacity-50" onClick={() => void favorite.toggle(service.id)}>
        <Heart size={18} fill={saved ? 'currentColor' : 'none'}/></button>}
    </div>
    <div className="flex flex-1 flex-col gap-1.5 p-3 text-xs text-th-fg-sub">
      {service.ornek_isletme && <SampleBadge/>}
      <h2 className="line-clamp-2 text-sm font-bold text-th-fg"><Link href={links.detail}>{service.name}</Link></h2>
      <p className="flex items-center gap-1"><Star size={14} className="shrink-0 fill-amber-500 text-amber-500" aria-hidden/>
        <strong className="text-th-fg">{rating}</strong>{rating !== 'Yeni' && <span>({service.rating_count})</span>}</p>
      {place && <p className="flex min-w-0 items-center gap-1"><MapPin size={14} className="shrink-0" aria-hidden/><span className="truncate">{place}</span></p>}
      {distance && <p className="flex items-center gap-1"><Navigation size={14} className="shrink-0" aria-hidden/>{distance}</p>}
      {!service.ornek_isletme && <span className={'w-fit rounded-md px-1.5 py-0.5 text-[11px] font-semibold ' + (service.is_insured ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400' : 'bg-th-overlay/5')}>{service.is_insured ? 'Sigortalı' : 'Sigortasız'}</span>}
      <p className="mt-auto pt-1 font-bold text-emerald-700 dark:text-emerald-400">{price != null ? <><span className="block text-[10px] font-semibold text-th-fg-sub">Başlangıç</span><span className="text-sm">{formatMoney(price)}</span></> : 'Fiyat serviste belirlenir'}</p>
      <div className="grid gap-2 pt-1 xl:grid-cols-2">
        <Link href={links.detail} className="flex min-h-11 items-center justify-center rounded-xl border border-th-border/20 px-2 text-center text-sm font-semibold text-th-fg">Detayları Gör</Link>
        <WashBooking service={service} href={links.booking}/>
      </div>
    </div>
  </article>
}

function rankBadge(service: WashService, sortBy: SortKey | undefined, price: number | null) {
  if (sortBy === 'distance') return service.distance != null ? 'En yakın' : ''
  if (sortBy === 'rating') return ratingLabel(service.rating, service.rating_count) !== 'Yeni' ? 'En yüksek puan' : ''
  return sortBy === 'price' && price != null ? 'En uygun' : ''
}

// Mobile nearbyservices card.
function NearCard({ service, bookingTip, washKey, favorite, index, sortBy }: Props) {
  const links = washLinks(service.id, bookingTip, washKey)
  const price = washPrice(service), rating = ratingLabel(service.rating, service.rating_count), rated = rating !== 'Yeni'
  const distance = distanceText(service.distance, service.byRoad), route = drivingLink(service)
  const rank = index === 0 ? rankBadge(service, sortBy, price) : ''
  const closed = getServiceBookingInfo(service).badge
  const saved = favorite.favorites.has(service.id)
  const place = service.neighborhood || service.location || service.district || service.city || service.address
  const boxes = [
    [distance || '—', 'Mesafe'],
    [service.driveDuration || '—', 'Sürüş'],
    // Mobile nearbyservices.tsx: an unrated service reads "Yeni" over "Puan".
    [rating, rated ? service.rating_count + ' yorum' : 'Puan'],
  ]
  return <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-th-border/20 bg-th-bg shadow-sm">
    <div className="relative h-40">
      <Link href={links.detail} tabIndex={-1} aria-hidden className="absolute inset-0"><WashPhoto service={service} sizes="(max-width: 767px) 100vw, 50vw"/>
        <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent"/></Link>
      {rank && <span className="absolute left-3 top-3 rounded-full bg-[#FFC507] px-3 py-1 text-xs font-extrabold text-slate-900">{rank}</span>}
      <span className={'absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ' + (closed ? 'bg-red-600 text-white' : 'bg-white text-slate-800')}>
        {closed || (rated ? <><Star size={13} className="fill-amber-500 text-amber-500" aria-hidden/>{rating} ({service.rating_count})</> : 'Yeni')}</span>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 space-y-1 text-white">
        {service.ornek_isletme && <SampleBadge/>}
        <h2 className="truncate text-base font-extrabold"><Link href={links.detail} className="pointer-events-auto">{service.name}</Link></h2>
        {place && <p className="flex items-center gap-1 text-xs"><MapPin size={13} className="shrink-0" aria-hidden/><span className="truncate">{place}</span></p>}
      </div>
    </div>
    <div className="flex flex-1 flex-col gap-3 p-4">
      {distance && <p className="flex items-center gap-1.5 text-sm font-semibold text-th-fg"><Navigation size={15} className="text-emerald-600" aria-hidden/>{distance} · {service.driveDuration ? service.driveDuration + ' sürüş' : 'uzaklıkta'}</p>}
      <dl className="grid grid-cols-3 gap-2 text-center">
        {boxes.map(([value, label]) => <div key={label} className="flex flex-col-reverse rounded-xl bg-th-overlay/5 px-1 py-2"><dt className="text-[11px] text-th-fg-sub">{label}</dt><dd className="text-sm font-bold text-th-fg">{value}</dd></div>)}
      </dl>
      {!!service.amenities?.length && <ul className="flex flex-wrap gap-1.5 text-[11px] text-th-fg-sub">{service.amenities.slice(0, 4).map(label => <li key={label} className="rounded-md bg-th-overlay/5 px-2 py-1">{label}</li>)}</ul>}
      <div className="mt-auto flex items-end justify-between gap-2">
        <p><span className="block text-[10px] font-semibold tracking-wide text-th-fg-sub">BAŞLANGIÇ FİYATI</span>
          <strong className={price != null ? 'text-lg text-emerald-700 dark:text-emerald-400' : 'text-sm text-th-fg-sub'}>{price != null ? formatMoney(price) : 'Serviste belirlenir'}</strong></p>
        {favorite.loaded && <button type="button" aria-label={service.name + ' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
          className="grid size-10 place-items-center rounded-full bg-rose-50 text-rose-600 disabled:opacity-50" onClick={() => void favorite.toggle(service.id)}>
          <Heart size={18} fill={saved ? 'currentColor' : 'none'}/></button>}
      </div>
      <div className="flex gap-2">
        <WashBooking service={service} href={links.booking} className="flex-1"/>
        {route && <a href={route} target="_blank" rel="noreferrer" aria-label={service.name + ' için yol tarifi'} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-th-border/20 px-4 text-sm font-semibold text-th-fg"><Navigation size={16} aria-hidden/>Yol</a>}
      </div>
    </div>
  </article>
}
