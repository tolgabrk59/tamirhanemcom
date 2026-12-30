'use client'

import Image from 'next/image'
import Link from 'next/link'
import {
  IonAlertCircle, IonChevronForward, IonHeart, IonHeartOutline, IonLocation, IonPricetag, IonShieldCheckmark, IonStar,
  MciAirConditioner, MciArrowRight, MciCalendarCheck, MciCarClock, MciCarWash, MciCoffee, MciCreditCardOutline, MciInformationOutline,
  MciMapMarker, MciMapMarkerRadius, MciNavigationVariant, MciParking, MciSofaOutline, MciStar, MciStarFourPoints, MciTagHeart, MciTelevision,
  MciToilet, MciTrophy, MciWifi, type LucideIcon,
} from '@/components/icons/mobil'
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

// Below lg the text on yellow is #4A4A4A: the app's #5A5A5A is 4.35:1 on #FFC507.
const yellow = 'flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FFC507] px-2 text-center text-sm font-bold text-slate-900 hover:brightness-95 max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:text-[#4A4A4A]'

/** Below lg: the borderless white card of the mobile lists (nearbyservices.tsx vs.kart, TopRated.tsx st.kart). */
export const phoneCard = 'max-lg:border-0 max-lg:bg-white max-lg:shadow-[0_8px_18px_rgba(90,90,90,0.12)] dark:max-lg:border dark:max-lg:bg-th-bg'
/** Below lg: the two shades over the cover, 60px at the top and 110px at the bottom (vs.kapakUst, vs.kapakKarartma). */
export const coverShade = 'absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent max-lg:bg-[linear-gradient(rgba(25,25,25,0.35),rgba(25,25,25,0)_60px,rgba(25,25,25,0)_calc(100%_-_110px),rgba(25,25,25,0.78))]'
/** Glass box on the cover (vs.cam, vs.mesafeKutu); dark glass, so the white text stays readable on a bright photo. */
export const glass = 'border border-white/30 bg-black/45 text-white'

/** Below lg: sort and filter chips of the mobile lists (vs.cip): 34px high, the touch area reaches 44px. */
export const phoneChip = 'max-lg:relative max-lg:inline-flex max-lg:h-[34px] max-lg:min-h-0 max-lg:items-center max-lg:gap-[5px] max-lg:px-3 max-lg:text-xs max-lg:after:absolute max-lg:after:-inset-x-1 max-lg:after:-inset-y-[6px]'
export const phoneChipOn = 'max-lg:bg-[#FFF6D6] max-lg:font-bold max-lg:text-[#5A5A5A]'
export const phoneChipOff = 'max-lg:border-[#E8E8E8] max-lg:bg-white dark:max-lg:border-th-border/20 dark:max-lg:bg-th-bg'

/** Booking button; a shop that cannot be booked gets a disabled button that names the reason. */
export function WashBooking({ service, href, className = '', arrow }: { service: WashService; href: string; className?: string; arrow?: boolean }) {
  const booking = getServiceBookingInfo(service), sample = ornekIsletmeMi(service)
  return booking.bookable && !sample
    ? <BookingLink href={href} className={yellow + ' ' + className}><MciCalendarCheck size={16} className="shrink-0 lg:block" aria-hidden/>Randevu Al{arrow && <MciArrowRight size={16} className="shrink-0 lg:hidden" aria-hidden/>}</BookingLink>
    : <button type="button" disabled className={'min-h-11 rounded-xl bg-th-overlay/5 px-2 text-sm font-semibold text-th-fg-sub ' + className}>{sample ? 'Örnek İşletme' : booking.shortLabel || 'Uygun değil'}</button>
}

export function WashPhoto({ service, sizes, iconSize = 52 }: { service: WashService; sizes: string; iconSize?: number }) {
  return service.pic
    ? <Image src={service.pic} alt="" fill sizes={sizes} className="object-cover"/>
    : <span className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#FFE27A] to-[#FFC507]"><MciCarWash size={iconSize} className="text-[#5A5A5A]/30" aria-hidden/></span>
}

export const SampleBadge = ({ className = '', full }: { className?: string; full?: boolean }) => <span className={'inline-flex w-fit items-center gap-1 rounded-full border border-th-border/20 bg-th-bg px-2 py-0.5 text-[10px] font-semibold text-th-fg-sub max-lg:border-[#8A6A00]/35 max-lg:bg-[#FFF8E1] max-lg:px-[7px] max-lg:py-[3px] max-lg:text-[#8A6A00] ' + className}><MciInformationOutline size={11} className="lg:hidden" aria-hidden/>Örnek{full && <span className="lg:hidden">&nbsp;İşletme</span>}</span>

/** Icons of nearbyservices.tsx OLANAKLAR, by the label the search API sends. */
const AMENITY_ICONS: Record<string, LucideIcon> = {
  Otopark: MciParking, 'Wi-Fi': MciWifi, 'Çay-kahve': MciCoffee, 'Kredi kartı': MciCreditCardOutline, 'Bekleme salonu': MciSofaOutline,
  Klima: MciAirConditioner, WC: MciToilet, TV: MciTelevision,
}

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

// Mobile CarWashServiceList card: below lg a round photo and centred text, from lg the photo card.
function ListCard({ service, bookingTip, washKey, favorite }: Props) {
  const links = washLinks(service.id, bookingTip, washKey)
  const price = washPrice(service), rating = ratingLabel(service.rating, service.rating_count)
  const distance = distanceText(service.distance, service.byRoad), place = service.district || service.address || service.location
  const saved = favorite.favorites.has(service.id)
  const Heart = saved ? IonHeart : IonHeartOutline
  const Insurance = service.is_insured ? IonShieldCheckmark : IonAlertCircle
  // A service-filtered list is the app's CarWashServiceList below lg: no price, no booking button, the sample reads "Örnek İşletme" and 0,0 (0).
  const lean = !!washKey, zero = lean && !!service.ornek_isletme && rating === 'Yeni'
  return <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-th-border/20 bg-th-bg shadow-sm max-lg:border-slate-400/15 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.08)] dark:max-lg:border-th-border/20 dark:max-lg:bg-th-bg">
    <div className="max-lg:mb-3 max-lg:mt-5 lg:relative lg:h-40">
      <Link href={links.detail} tabIndex={-1} aria-hidden className="relative mx-auto block size-[72px] overflow-hidden rounded-full border-[3px] border-[#00BCD4] lg:absolute lg:inset-0 lg:mx-0 lg:size-auto lg:rounded-none lg:border-0"><WashPhoto service={service} sizes="(max-width: 1023px) 72px, 33vw" iconSize={32}/></Link>
      {!!service.discountPercent && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-xs font-bold text-white max-lg:rounded-xl max-lg:px-2.5 max-lg:text-[10px]"><IonPricetag size={10} className="lg:hidden" aria-hidden/>%{service.discountPercent} İndirim</span>}
      {favorite.loaded && <button type="button" aria-label={service.name + ' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
        className={'absolute right-1.5 top-1.5 grid size-10 place-items-center rounded-full bg-white/90 text-rose-600 shadow disabled:opacity-50 max-lg:right-2 max-lg:top-2 max-lg:size-8 max-lg:bg-white max-lg:after:absolute max-lg:after:-inset-1.5 ' + (saved ? 'max-lg:text-red-500' : 'max-lg:text-gray-400')} onClick={() => void favorite.toggle(service.id)}>
        <Heart size={20} className="lg:size-[18px]" aria-hidden/></button>}
    </div>
    <div className="flex flex-1 flex-col gap-1.5 p-3 text-xs text-th-fg-sub max-lg:items-center max-lg:p-0 max-lg:text-center">
      {service.ornek_isletme && <SampleBadge full={lean} className="max-lg:-order-1"/>}
      <h2 className="line-clamp-2 text-sm font-bold text-th-fg max-lg:-order-2 max-lg:line-clamp-1 max-lg:tracking-tight"><Link href={links.detail}>{service.name}</Link></h2>
      <p className="flex items-center gap-1 max-lg:flex-wrap max-lg:justify-center max-lg:text-[10px] max-lg:font-medium"><IonStar size={14} className="shrink-0 text-amber-500 max-lg:text-[#FFB800]" aria-hidden/>
        <strong className="text-th-fg max-lg:text-xs max-lg:font-semibold">{zero ? <><span className="max-lg:hidden">{rating}</span><span className="lg:hidden">0,0</span></> : rating}</strong>{rating !== 'Yeni' ? <span>({service.rating_count})</span> : zero && <span className="lg:hidden">(0)</span>}
        {distance && <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap min-[380px]:ml-2.5 text-xs font-semibold text-th-fg lg:hidden"><IonLocation size={14} className="shrink-0 text-[#00BCD4]" aria-hidden/>{distance}</span>}</p>
      {place && <p className="flex min-w-0 items-center gap-1 max-lg:-order-1 max-lg:mb-1 max-lg:text-[11px] max-lg:font-medium max-lg:leading-[15px]"><IonLocation size={14} className="shrink-0 max-lg:hidden" aria-hidden/><span className="max-lg:line-clamp-2 lg:truncate">{place}</span></p>}
      {distance && <p className="hidden items-center gap-1 lg:flex"><MciNavigationVariant size={14} className="shrink-0" aria-hidden/>{distance}</p>}
      {!service.ornek_isletme && <span className={'inline-flex w-fit items-center gap-[3px] rounded-md px-1.5 py-0.5 text-[11px] font-semibold max-lg:rounded-full max-lg:border max-lg:px-[7px] max-lg:py-[3px] max-lg:text-[10px] max-lg:font-bold max-lg:leading-3 ' + (service.is_insured ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 max-lg:border-emerald-500/30' : 'bg-th-overlay/5 max-lg:border-amber-500/35 max-lg:bg-amber-400/10 max-lg:text-amber-700 dark:max-lg:text-amber-400')}><Insurance size={10} className="lg:hidden" aria-hidden/>{service.is_insured ? 'Sigortalı' : 'Sigortasız'}</span>}
      <p className={'mt-auto pt-1 font-bold text-emerald-700 dark:text-emerald-400' + (lean ? ' max-lg:hidden' : '')}>{price != null ? <><span className="block text-[10px] font-semibold text-th-fg-sub">Başlangıç</span><span className="text-sm">{formatMoney(price)}</span></> : 'Fiyat serviste belirlenir'}</p>
      <div className={'grid gap-2 pt-1 max-lg:w-full xl:grid-cols-2' + (lean ? ' max-lg:mt-auto' : '')}>
        <Link href={links.detail} className="flex min-h-11 items-center justify-center rounded-xl border border-th-border/20 px-2 text-center text-sm font-semibold text-th-fg max-lg:gap-1 max-lg:border-0 max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:text-[13px] max-lg:font-bold max-lg:text-[#4A4A4A]">Detayları Gör<IonChevronForward size={16} className="shrink-0 lg:hidden" aria-hidden/></Link>
        <WashBooking service={service} href={links.booking} className={(lean ? 'max-lg:hidden ' : '') + 'max-lg:border-[1.5px] max-lg:border-mobile-brand max-lg:!bg-none max-lg:!bg-transparent max-lg:text-[13px] max-lg:!text-th-fg max-lg:disabled:border-0 max-lg:disabled:!bg-th-overlay/5 max-lg:disabled:!text-th-fg-sub'}/>
      </div>
    </div>
  </article>
}

function rankBadge(service: WashService, sortBy: SortKey | undefined, price: number | null): [string, LucideIcon] | null {
  if (sortBy === 'distance') return service.distance != null ? ['En yakın', MciMapMarkerRadius] : null
  if (sortBy === 'rating') return ratingLabel(service.rating, service.rating_count) !== 'Yeni' ? ['En yüksek puan', MciTrophy] : null
  return sortBy === 'price' && price != null ? ['En uygun', MciTagHeart] : null
}

// Mobile nearbyservices card.
function NearCard({ service, bookingTip, washKey, favorite, index, sortBy }: Props) {
  const links = washLinks(service.id, bookingTip, washKey)
  const price = washPrice(service), rating = ratingLabel(service.rating, service.rating_count), rated = rating !== 'Yeni'
  const distance = distanceText(service.distance, service.byRoad), route = drivingLink(service)
  const [rank, RankIcon] = (index === 0 && rankBadge(service, sortBy, price)) || []
  const closed = getServiceBookingInfo(service).badge
  const saved = favorite.favorites.has(service.id)
  const Heart = saved ? IonHeart : IonHeartOutline
  const place = service.neighborhood || service.location || service.district || service.city || service.address
  const drive = service.driveDuration ? service.driveDuration + ' sürüş' : 'uzaklıkta'
  const amenities = service.amenities?.slice(0, 4) ?? []
  const boxes: [string, string, LucideIcon, string][] = [
    [distance || '—', 'Mesafe', MciNavigationVariant, 'bg-[#FFF6D6] text-[#B78900]'],
    [service.driveDuration || '—', 'Sürüş', MciCarClock, 'bg-[#ECFDF5] text-[#047857]'],
    // Mobile nearbyservices.tsx: an unrated service reads "Yeni" over "Puan".
    [rating, rated ? service.rating_count + ' yorum' : 'Puan', MciStar, 'bg-[#FEF3C7] text-[#D97706]'],
  ]
  return <article className={'flex h-full flex-col overflow-hidden rounded-3xl border border-th-border/20 bg-th-bg shadow-sm ' + phoneCard}>
    <div className="relative h-44 lg:h-40">
      <Link href={links.detail} tabIndex={-1} aria-hidden className="absolute inset-0"><WashPhoto service={service} sizes="(max-width: 767px) 100vw, 50vw"/>
        <span className={coverShade}/></Link>
      {rank && RankIcon && <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#FFC507] px-3 py-1 text-xs font-extrabold text-slate-900 max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:px-2.5 max-lg:text-[11px] max-lg:tracking-wide max-lg:text-[#4A4A4A]"><RankIcon size={12} className="lg:hidden" aria-hidden/>{rank}</span>}
      <span className={'absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold max-lg:border max-lg:border-white/30 max-lg:font-extrabold ' + (closed ? 'bg-red-600 text-white' : 'bg-white text-slate-800 max-lg:bg-black/45 max-lg:text-white')}>
        {closed || (rated ? <><MciStar size={13} className="text-amber-500 max-lg:text-[#FFC507]" aria-hidden/>{rating} ({service.rating_count})</> : <><MciStarFourPoints size={12} className="text-[#FFC507] lg:hidden" aria-hidden/>Yeni</>)}</span>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 text-white max-lg:inset-x-3.5 max-lg:flex max-lg:items-end max-lg:gap-2.5">
        <div className="min-w-0 flex-1 space-y-1 max-lg:space-y-0.5">
          {service.ornek_isletme && <SampleBadge/>}
          <h2 className="truncate text-base font-extrabold max-lg:text-[19px] max-lg:leading-6 max-lg:tracking-tight"><Link href={links.detail} className="pointer-events-auto">{service.name}</Link></h2>
          {place && <p className="flex items-center gap-1 text-xs max-lg:gap-[3px] max-lg:font-medium"><MciMapMarker size={12} className="shrink-0" aria-hidden/><span className="truncate">{place}</span></p>}
        </div>
        {distance && <p className={'shrink-0 rounded-xl px-2.5 py-1 text-right text-base font-extrabold leading-5 lg:hidden ' + glass}>{distance}<span className="block text-[10px] font-semibold leading-3">{drive}</span></p>}
      </div>
    </div>
    <div className="flex flex-1 flex-col gap-3 p-4 max-lg:p-3.5">
      {distance && <p className="hidden items-center gap-1.5 text-sm font-semibold text-th-fg lg:flex"><MciNavigationVariant size={15} aria-hidden/>{distance} · {drive}</p>}
      <dl className="grid grid-cols-3 gap-2 text-center max-lg:gap-0 max-lg:divide-x max-lg:divide-[#EBEBEF] max-lg:rounded-2xl max-lg:border max-lg:border-[#F0F0F3] max-lg:bg-[#FAFAFB] max-lg:px-0.5 max-lg:py-2.5 max-lg:text-left dark:max-lg:divide-th-border/20 dark:max-lg:border-th-border/20 dark:max-lg:bg-th-overlay/5">
        {boxes.map(([value, label, Icon, tint]) => <div key={label} className="flex flex-col-reverse rounded-xl bg-th-overlay/5 px-1 py-2 max-lg:relative max-lg:min-w-0 max-lg:justify-center max-lg:rounded-none max-lg:bg-transparent max-lg:py-0 max-lg:pl-[36px] max-lg:pr-0">
          <span className={'absolute left-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[9px] lg:hidden ' + tint} aria-hidden><Icon size={14}/></span>
          <dt className="text-[11px] text-th-fg-sub max-lg:truncate max-lg:text-[10px] max-lg:font-medium">{label}</dt><dd className="text-sm font-bold text-th-fg max-lg:truncate max-lg:text-xs max-lg:font-extrabold max-lg:leading-4 max-lg:tracking-tight min-[380px]:max-lg:text-[13px]">{value}</dd></div>)}
      </dl>
      {!!amenities.length && <ul className="hidden flex-wrap gap-1.5 text-[11px] text-th-fg-sub lg:flex">{amenities.map(label => <li key={label} className="rounded-md bg-th-overlay/5 px-2 py-1">{label}</li>)}</ul>}
      <div className="mt-auto flex items-end justify-between gap-2 max-lg:items-center">
        <p><span className="block text-[10px] font-semibold tracking-wide text-th-fg-sub">BAŞLANGIÇ FİYATI</span>
          <strong className={price != null ? 'text-lg text-emerald-700 dark:text-emerald-400 max-lg:text-xl max-lg:font-extrabold max-lg:leading-6 max-lg:tracking-tight max-lg:text-[#059669] dark:max-lg:text-emerald-400' : 'text-sm text-th-fg-sub max-lg:text-[13px] max-lg:font-semibold'}>{price != null ? formatMoney(price) : 'Serviste belirlenir'}</strong></p>
        <div className="flex items-center gap-1.5">
          {!!amenities.length && <ul className="flex gap-1.5 lg:hidden">{amenities.map(label => { const Icon = AMENITY_ICONS[label] ?? MciInformationOutline; return <li key={label} className="grid size-[30px] place-items-center rounded-[10px] border border-[#ECECEF] bg-[#F5F5F7] text-th-fg dark:border-th-border/20 dark:bg-th-overlay/5"><Icon size={14} role="img" aria-label={label}/></li> })}</ul>}
          {favorite.loaded && <button type="button" aria-label={service.name + ' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
            className="grid size-10 place-items-center rounded-full text-rose-600 disabled:opacity-50 max-lg:size-11" onClick={() => void favorite.toggle(service.id)}>
            <Heart size={20} className="lg:size-[18px]" aria-hidden/></button>}
        </div>
      </div>
      <div className="flex gap-2 max-lg:gap-2.5">
        <WashBooking service={service} href={links.booking} arrow className="flex-1 max-lg:h-12 max-lg:rounded-2xl max-lg:text-[15px] max-lg:font-extrabold"/>
        {route && <a href={route} target="_blank" rel="noreferrer" aria-label={service.name + ' için yol tarifi'} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-th-border/20 px-4 text-sm font-semibold text-th-fg max-lg:h-12 max-lg:w-14 max-lg:shrink-0 max-lg:flex-col max-lg:justify-center max-lg:gap-0 max-lg:rounded-2xl max-lg:border-[1.5px] max-lg:border-mobile-brand max-lg:px-0 max-lg:text-[10px] max-lg:font-extrabold max-lg:leading-3"><MciNavigationVariant size={18} aria-hidden/>Yol</a>}
      </div>
    </div>
  </article>
}
