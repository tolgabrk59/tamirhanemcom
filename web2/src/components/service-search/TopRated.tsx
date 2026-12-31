'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  MciCheckDecagram, MciCommentTextMultipleOutline, MciCrown, MciFormatQuoteOpen, MciMapMarker, MciMapMarkerRadius, MciMedal, MciNavigationVariant,
  MciPound, MciStar, MciStarFourPoints, MciStarHalfFull, MciStarOffOutline, MciStarOutline, MciStarPlusOutline, MciTrophyOutline, type LucideIcon,
} from '@/components/icons/mobil'
import { coverShade, glass, phoneCard, phoneChip, phoneChipOff, phoneChipOn, SampleBadge, WashBooking, WashPhoto, washLinks, washPrice, type WashService } from '@/components/service-search/WashCard'
import { ratingLabel, relativeDate, topFilter, topRated, type TopFilter, type TopRow, type WashReview } from '@/lib/discovery'
import { distanceText, formatMoney } from '@/lib/homeRules'
import { api } from '@/lib/mobil'
import { drivingLink } from '@/lib/roadDistance'
import { getServiceBookingInfo } from '@/lib/serviceAvailability'
import { cn } from '@/lib/utils'

type Row = TopRow<WashService>

const FILTERS: [TopFilter, string, LucideIcon][] = [
  ['all', 'Tümü', MciTrophyOutline], ['four', '4★ ve üzeri', MciStar], ['reviews', 'En çok yorum', MciCommentTextMultipleOutline], ['near', 'Yakınımda', MciMapMarkerRadius],
]
const MEDALS = [
  { name: 'Altın', tone: 'from-[#FFE07A] to-[#FBC300] text-[#5C4100]', step: 'h-24' },
  { name: 'Gümüş', tone: 'from-[#E9EDF2] to-[#AEB6C1] text-[#5A5A5A]', step: 'h-[70px]' },
  { name: 'Bronz', tone: 'from-[#F3C9A1] to-[#C98544] text-[#4A2A0C]', step: 'h-14' },
]

/** Full, half and empty stars like the mobile star row (TopRated.tsx Yildizlar). */
function Stars({ value, size }: { value: number; size: number }) {
  return <span className="inline-flex gap-px text-[#FBC300]" aria-hidden>{[1, 2, 3, 4, 5].map(i => {
    const Icon = value >= i ? MciStar : value >= i - 0.5 ? MciStarHalfFull : MciStarOutline
    return <Icon key={i} size={size} className="shrink-0"/>
  })}</span>
}

// Mobile TopRated: podium, fair ranking, star distribution and the latest review.
export default function TopRated({ services, hasLocation, geoState, onRequestLocation, tipOf, washKey }: {
  services: WashService[]
  hasLocation: boolean
  geoState: 'idle' | 'asking' | 'denied'
  onRequestLocation: () => void
  tipOf: (id: number) => string
  washKey: string
}) {
  const [reviews, setReviews] = useState<WashReview[]>([])
  const [chosen, choose] = useState<TopFilter>('all')
  useEffect(() => {
    let active = true
    // The list stands on its own; without reviews only the bars and quotes are missing.
    api('ratings/car-wash').then(result => { if (active && Array.isArray(result.data)) setReviews(result.data) }).catch(() => {})
    return () => { active = false }
  }, [])
  const ranking = useMemo(() => topRated(services, reviews), [services, reviews])
  const asking = geoState === 'asking'
  // Without a location the list stays whole; "Yakınımda" applies as soon as the location arrives.
  const filter = chosen === 'near' && !hasLocation ? 'all' : chosen
  const pressed = asking ? chosen : filter
  function pick(key: TopFilter) {
    choose(key)
    if (key === 'near' && !hasLocation) onRequestLocation()
  }
  const list = useMemo(() => topFilter(ranking, filter), [ranking, filter])
  const podium = [ranking.rated[1], ranking.rated[0], ranking.rated[2]] // 2 - 1 - 3

  return <div className="space-y-4">
    {!!ranking.rated.length && <section aria-label="Bu dönemin en beğenilenleri" className="overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-b from-[#FFF8DE] to-white px-3 pt-4 text-slate-800 max-lg:text-[#5A5A5A] dark:from-amber-500/15 dark:to-transparent dark:text-th-fg">
      <h2 className="text-center text-base font-extrabold">Bu dönemin en beğenilenleri</h2>
      <p className="text-center text-xs opacity-80 max-lg:mt-0.5 max-lg:text-[11px] max-lg:text-[#6B7280] max-lg:opacity-100 dark:max-lg:text-th-fg-sub">Puan ve yorum sayısı birlikte değerlendirilir</p>
      <div className="mx-auto mt-4 max-lg:mt-3.5 grid max-w-2xl grid-cols-3 items-end gap-2">
        {podium.map((service, i) => service
          ? <PodiumStep key={service.id} service={service} href={washLinks(service.id, tipOf(service.id), washKey).detail}/>
          : <span key={'bos' + i}/>)}
      </div>
    </section>}
    <div className="flex gap-2 overflow-x-auto pb-1 max-lg:-mx-4 max-lg:!-mb-4 max-lg:!mt-0 max-lg:px-4 max-lg:py-3.5 max-lg:[scrollbar-width:none]" role="group" aria-label="Filtre">
      {FILTERS.map(([key, label, Icon]) => <button key={key} type="button" aria-pressed={pressed === key} disabled={key === 'near' && asking} onClick={() => pick(key)}
        className={cn(phoneChip, 'min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold disabled:opacity-50', pressed === key ? 'border-[#FBC300] bg-[#FBC300] text-mobile-text ' + phoneChipOn : 'border-th-border/20 bg-th-bg text-th-fg-sub ' + phoneChipOff)}><Icon size={14} className="shrink-0 lg:hidden" aria-hidden/>{label}</button>)}
    </div>
    {chosen === 'near' && !hasLocation && geoState === 'denied' && <p role="status" className="text-sm text-th-fg-sub">Konum alınamadı. Tarayıcınızın konum iznini kontrol edip tekrar dokunun.</p>}
    {list.length
      ? <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">{list.map(service => <TopCard key={service.id} service={service} links={washLinks(service.id, tipOf(service.id), washKey)}/>)}</div>
      : <p className="py-12 text-center text-th-fg-sub max-lg:py-10 max-lg:text-sm"><MciStarOffOutline size={40} className="mx-auto mb-2 text-th-fg-muted lg:hidden" aria-hidden/>Bu filtreye uyan servis yok</p>}
  </div>
}

function PodiumStep({ service, href }: { service: Row; href: string }) {
  const rank = service.rank as number, medal = MEDALS[rank - 1], first = rank === 1
  return <Link href={href} aria-label={rank + '. ' + service.name + ', ' + ratingLabel(service.rating, service.rating_count) + ' puan, ' + service.rating_count + ' değerlendirme' + (service.ornek_isletme ? ', örnek işletme' : '')} className="flex min-w-0 flex-col items-center text-center">
    {first && <MciCrown size={22} className="text-[#FBC300] max-lg:-mb-0.5" aria-hidden/>}
    <span className={cn('grid place-items-center rounded-full bg-gradient-to-br', medal.tone, first ? 'size-20' : 'size-16')}>
      <span className={cn('relative overflow-hidden rounded-full bg-white', first ? 'size-[72px]' : 'size-14')}><WashPhoto service={service} sizes="80px" iconSize={22}/></span>
    </span>
    <span className={cn('relative -mt-3 grid size-6 place-items-center rounded-full border-2 border-white bg-gradient-to-br text-xs font-extrabold', medal.tone)}>{rank}</span>
    <strong className="mt-1 line-clamp-2 max-w-full break-words text-xs max-lg:min-h-8 max-lg:font-extrabold lg:text-sm">{service.name}</strong>
    {service.ornek_isletme && <SampleBadge/>}
    <span className="my-1 flex items-center gap-1 text-xs max-lg:mb-1.5 max-lg:mt-0.5 max-lg:gap-0.5 max-lg:text-[11px]"><MciStar size={13} className="text-[#FBC300]" aria-hidden/><strong className="max-lg:text-xs max-lg:font-extrabold">{ratingLabel(service.rating, service.rating_count)}</strong>({service.rating_count})</span>
    <span className={cn('grid w-full place-items-center rounded-t-xl bg-gradient-to-b text-2xl font-black max-lg:text-[26px]', medal.tone, medal.step)} aria-hidden>{rank}</span>
  </Link>
}

function TopCard({ service, links }: { service: Row; links: ReturnType<typeof washLinks> }) {
  const { rank, bars, latest } = service
  const medal = rank ? MEDALS[rank - 1] : undefined
  const total = bars.reduce((sum, count) => sum + count, 0)
  const price = washPrice(service), route = drivingLink(service), distance = distanceText(service.distance, service.byRoad)
  const place = service.neighborhood || service.location || service.district || service.city
  const closed = getServiceBookingInfo(service).badge, when = latest ? relativeDate(latest.createdAt) : ''
  return <article className={'flex h-full flex-col overflow-hidden rounded-3xl border border-th-border/20 bg-th-bg shadow-sm ' + phoneCard}>
    <div className="relative h-40">
      <Link href={links.detail} tabIndex={-1} aria-hidden className="absolute inset-0"><WashPhoto service={service} sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 33vw"/>
        <span className={coverShade}/></Link>
      <span className={cn('absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold max-lg:px-2.5 max-lg:text-[11px]',
        medal ? 'bg-gradient-to-br ' + medal.tone : rank ? 'bg-[#FBC300] text-mobile-text max-lg:text-[#5A5A5A]' : 'bg-emerald-50 text-emerald-700')}>
        {medal ? <MciMedal size={13} aria-hidden/> : rank ? <MciPound size={13} className="lg:hidden" aria-hidden/> : <MciStarFourPoints size={12} className="lg:hidden" aria-hidden/>}{medal ? rank + '. ' + medal.name : rank ? rank + '. sırada' : 'Yeni servis'}</span>
      {closed && <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white">{closed}</span>}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end gap-2 text-white max-lg:inset-x-3.5 max-lg:gap-2.5">
        <div className="min-w-0 flex-1 space-y-1 max-lg:space-y-0.5">
          {service.ornek_isletme && <SampleBadge/>}
          <h2 className="truncate text-base font-extrabold max-lg:text-[19px] max-lg:leading-6 max-lg:tracking-tight"><Link href={links.detail} className="pointer-events-auto">{service.name}</Link></h2>
          {place && <p className="flex items-center gap-1 text-xs max-lg:gap-[3px] max-lg:font-medium"><MciMapMarker size={12} className="shrink-0" aria-hidden/><span className="truncate">{place}</span></p>}
        </div>
        {distance && <span className={'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold max-lg:px-2.5 max-lg:text-[13px] max-lg:font-extrabold ' + glass}><MciNavigationVariant size={12} aria-hidden/>{distance}</span>}
      </div>
    </div>
    <div className="flex flex-1 flex-col gap-3 p-4 max-lg:p-3.5">
      {rank
        ? <div className="flex items-center gap-4 max-lg:gap-3.5 max-lg:rounded-2xl max-lg:border max-lg:border-[#FBC300]/20 max-lg:bg-[#FFFBEF] max-lg:p-3 dark:max-lg:bg-brand-500/10">
          <div className="shrink-0 text-center"><strong className="block text-3xl font-black text-th-fg max-lg:text-[32px] max-lg:leading-9 max-lg:tracking-tight">{ratingLabel(service.rating, service.rating_count)}</strong>
            <Stars value={Number(service.rating)} size={13}/><span className="block text-[11px] text-th-fg-sub max-lg:mt-[3px] max-lg:text-[10px] max-lg:font-semibold">{service.rating_count} değerlendirme</span></div>
          <div className="flex-1 space-y-1 max-lg:space-y-0">{[5, 4, 3, 2, 1].map(star => {
            const count = bars[star - 1]
            return <div key={star} className="flex items-center gap-2 text-[11px] text-th-fg-sub max-lg:gap-1.5 max-lg:text-[10px] max-lg:leading-[15px]"><span className="max-lg:w-2 max-lg:text-right max-lg:font-bold">{star}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-th-overlay/10 max-lg:bg-[#F1EBDA] dark:max-lg:bg-th-overlay/10"><span className="block h-full rounded-full bg-amber-500 max-lg:bg-gradient-to-r max-lg:from-[#FFD54F] max-lg:to-[#FBC300]" style={{ width: (total && count ? Math.max(count / total * 100, 6) : 0) + '%' }}/></span>
              <span className="w-5 text-right">{count}</span></div>
          })}</div>
        </div>
        : <p className="flex items-center gap-2 rounded-xl bg-emerald-600/10 p-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400 max-lg:rounded-[14px] max-lg:bg-[#ECFDF5] max-lg:text-xs dark:max-lg:bg-emerald-600/10"><MciStarPlusOutline size={18} className="shrink-0" aria-hidden/>Henüz değerlendirme yok — ilk yorumu siz yapın</p>}
      {latest && <figure className="flex gap-2 rounded-xl bg-th-overlay/5 p-3 max-lg:gap-1.5 max-lg:bg-transparent max-lg:px-0.5 max-lg:py-0">
        <MciFormatQuoteOpen size={18} className="shrink-0 text-[#FBC300]" aria-hidden/>
        <div className="min-w-0"><blockquote className="line-clamp-2 break-words text-sm text-th-fg max-lg:text-[13px] max-lg:italic max-lg:leading-[18px]">{latest.comment}</blockquote>
          <figcaption className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-th-fg-sub"><Stars value={latest.value} size={10}/><span className="sr-only">5 üzerinden {latest.value}</span>{latest.person}{when && ' · ' + when}
            {latest.verified && <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 max-lg:gap-0.5 max-lg:rounded-full max-lg:bg-[#ECFDF5] max-lg:px-1.5 max-lg:text-[10px] max-lg:font-bold dark:max-lg:bg-emerald-600/10"><MciCheckDecagram size={11} aria-hidden/>Randevu sonrası</span>}</figcaption></div>
      </figure>}
      <div className="mt-auto flex flex-wrap items-end justify-between gap-2 max-lg:items-center max-lg:border-t max-lg:border-[#EFEFF2] max-lg:pt-3 dark:max-lg:border-th-border/20">
        <p><span className="block text-[10px] font-semibold tracking-wide text-th-fg-sub">BAŞLANGIÇ FİYATI</span>
          <strong className={price != null ? 'text-lg text-emerald-700 dark:text-emerald-400 max-lg:text-[19px] max-lg:font-extrabold max-lg:leading-6 max-lg:tracking-tight max-lg:text-[#059669] dark:max-lg:text-emerald-400' : 'text-sm text-th-fg-sub max-lg:text-xs max-lg:font-semibold'}>{price != null ? formatMoney(price) : 'Serviste belirlenir'}</strong></p>
        <div className="flex gap-2">
          {route && <a href={route} target="_blank" rel="noreferrer" aria-label={service.name + ' için yol tarifi'} className="grid size-11 place-items-center rounded-xl border border-th-border/20 text-th-fg max-lg:rounded-[14px] max-lg:border-[1.5px] max-lg:border-mobile-brand"><MciNavigationVariant size={18} aria-hidden/></a>}
          <WashBooking service={service} href={links.booking} className="px-4 max-lg:rounded-[14px] max-lg:font-extrabold"/>
        </div>
      </div>
    </div>
  </article>
}
