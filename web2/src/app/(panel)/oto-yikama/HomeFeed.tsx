'use client'
/* eslint-disable @next/next/no-img-element */
// Feed sections of the car-wash home in the mobile order: flash discount rounds, services (categories),
// discounted washes, top rated, nearest, favourites, recent reviews and quick tips.
import { useCallback, useEffect, useState } from 'react'
import DiscountPanel from '@/components/DiscountPanel'
import Link from 'next/link'
import {
  IonChevronForward, IonStar, MciAirFilter, MciCarWash, MciCoffee, MciCompassOutline, MciCreditCardOutline, MciHeart, MciHeartOutline, MciInformationOutline,
  MciLightbulbOnOutline, MciMapMarker, MciMessageStarOutline, MciNavigationVariant, MciParking, MciPlus, MciSale, MciShieldCar, MciSnowflake, MciStar, MciStarOutline,
  MciTag, MciWater, MciWeatherSunny, MciWifi, type LucideIcon,
} from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { ORNEK_ISLETME_ACIKLAMA } from '@/lib/serviceAvailability'
import {
  discountBadge, distanceText, formatMoney, ratingText, reviewAge,
  type CampaignContext, type Discounted, type HomeCategory, type HomeService,
} from '@/lib/homeRules'
import { ghostButton } from './HomeCards'

// Mobile lists their rows without a scrollbar (CarWashHome.tsx:5191 showsHorizontalScrollIndicator={false}); UI-NOTLARI
// B.20/B.23: the web scroller hides it too. From sm the rows open into grids: B.21, two cards share the whole width.
const row = 'flex gap-3 overflow-x-auto snap-x pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
// B.20: five tablet columns, then four to six desktop pills per row.
const tiles = ' sm:grid sm:grid-cols-5 sm:snap-none sm:overflow-visible sm:pb-0 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 lg:gap-y-4'
const spread = ' sm:grid sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:snap-none sm:overflow-visible sm:pb-0'
const serviceGrid = spread + ' lg:grid-cols-3 xl:grid-cols-4 lg:[&>*]:w-full lg:[overflow-wrap:anywhere] lg:[&_.truncate]:whitespace-normal'
// Phone: the white, shadowed card of the app without a drawn border; dark and desktop keep the outline.
const card = 'shrink-0 snap-start sm:w-auto rounded-2xl border border-th-border/30 bg-th-bg overflow-hidden max-sm:scroll-ml-4 max-lg:border-[#5A5A5A]/[0.08] max-lg:bg-white max-lg:shadow-[0_4px_10px_rgba(90,90,90,0.1)] dark:max-lg:border-th-border/30 dark:max-lg:bg-th-bg'
// Phone text links stay small as in the app; the touch area around them is 44px high.
const touch = ' relative before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[""]'

function Header({ icon, title, href, badge, solidBadge, gap = 'mb-6 lg:mb-3', children }: { icon: React.ReactNode; title: string; href?: string; badge?: number; solidBadge?: boolean; gap?: string; children?: React.ReactNode }) {
  return (
    <div className={'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ' + gap}>
      <h2 className="flex items-center gap-2 text-[17px] lg:text-lg font-display font-bold text-th-fg">
        {icon}
        {title}
        {/* Phone "Hizmetler": the filled yellow count of mobile serviceBadge; from sm the pale pill again. */}
        {badge !== undefined && <span className={'rounded-full px-2 py-0.5 text-[10px] lg:text-xs font-bold ' + (solidBadge ? 'bg-mobile-brand py-1 text-white sm:bg-brand-500/15 sm:py-0.5 sm:text-brand-500' : 'bg-brand-500/15 text-brand-500')}>{badge}</span>}
      </h2>
      <div className="contents lg:flex items-center gap-3 shrink-0">
        {children}
        {href && (
          <Link href={href} className={'inline-flex items-center gap-1 lg:gap-0 text-[13px] lg:text-sm font-semibold text-[#8A6A00] dark:text-brand-500 lg:text-brand-500 hover:underline' + touch}>
            Tümünü Gör <IonChevronForward size={16} aria-hidden />
          </Link>
        )}
      </div>
    </div>
  )
}
function Photo({ src, className, warm, iconSize = 28 }: { src: string | null; className: string; warm?: boolean; iconSize?: number }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={className + ' object-cover'} />
  ) : (
    <span className={className + ' flex items-center justify-center lg:bg-brand-500/10 dark:bg-brand-500/10 ' + (warm ? 'max-lg:bg-[#FFF4D1] text-[#B38600]' : 'max-lg:bg-[#EEEEEE] text-[#CCCCCC]')}><MciCarWash size={iconSize} aria-hidden /></span>
  )
}
function SampleBadge({ show }: { show?: boolean }) {
  // Phone: the app keeps this 22px line on every card, so the cards of a row stay level (CarWashHome ornekRozetYer).
  return <span className="flex h-[22px] !mt-0 items-center lg:contents">{show && <span title={ORNEK_ISLETME_ACIKLAMA}
    className="inline-flex items-center gap-[3px] rounded-full border border-[#8A6A00]/35 bg-[#FFF8E1] px-[5px] py-0.5 text-[8.5px] font-semibold leading-tight text-[#8A6A00] lg:inline-block lg:rounded lg:border-0 lg:bg-th-fg/10 lg:px-1.5 lg:text-[10px] lg:leading-[inherit] lg:text-th-fg-sub"><MciInformationOutline size={9} className="lg:hidden" aria-hidden />Örnek İşletme</span>}</span>
}
function Rating({ service, count, className, small }: { service: Pick<HomeService, 'rating' | 'reviewCount'>; count?: boolean; className?: string; small?: boolean }) {
  return (
    <span className={'inline-flex items-center gap-1 font-semibold lg:text-xs ' + (small ? 'max-lg:gap-0.5 text-[9px] ' : 'text-[11px] ') + 'text-th-fg ' + (className ?? '')}>
      <MciStar className={(small ? 'size-2.5' : 'size-3') + ' text-[#FBC300] lg:size-3.5'} aria-hidden />
      {ratingText(service.rating, service.reviewCount)}
      {/* Phone cards give the room to the distance; the count in brackets is read from sm on. */}
      {count && service.reviewCount > 0 && <span className="hidden font-normal text-th-fg-muted sm:inline">({service.reviewCount})</span>}
    </span>
  )
}

// Mobile CarWashHome.tsx:1678: the outline of the pills, in this order.
const CATEGORY_COLOURS = ['#00D4AA', '#FBC300', '#667eea', '#FF6B6B', '#11998e', '#F093FB', '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6', '#F59E0B', '#06B6D4', '#84CC16', '#0EA5E9', '#A855F7']
const tint = (colour: string) => ({ '--c': colour, '--c-soft': colour + '30', '--c-pale': colour + '15', '--c-line': colour + '59' }) as React.CSSProperties
/** "Hizmetler": wash categories with the lowest active price among the listed businesses. */
export function Categories({ categories }: { categories: HomeCategory[] }) {
  return (
    <section className="section-container mb-2 sm:mb-6 lg:mb-10">
      <Header icon={<MciCarWash size={20} className="text-[#FBC300]" aria-hidden />} title="Hizmetler" badge={categories.length} solidBadge gap="mb-1.5 sm:mb-3" />
      <div className={row + tiles}>
        {categories.map((c, index) => (
          <Link key={c.id} style={tint(CATEGORY_COLOURS[index % CATEGORY_COLOURS.length])} href={`/servis-ara?tip=car_wash&hizmet=${c.key}`} className="shrink-0 snap-start sm:w-auto text-center group rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--c)] max-sm:scroll-ml-4">
            {/* Only tablets stack the icon above the name. */}
            <span className="mx-auto flex items-center rounded-full border border-[color:var(--c-line)] bg-[color:var(--c-pale)] py-2 pl-2 pr-3 shadow-[0_2px_8px_rgba(90,90,90,0.06)] transition-colors group-hover:border-[color:var(--c)] group-hover:bg-[color:var(--c-soft)] dark:border-th-border/40 dark:bg-th-bg dark:group-hover:bg-th-bg-alt sm:max-lg:block sm:max-lg:rounded-2xl sm:max-lg:p-2.5 sm:max-lg:shadow-none">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-[color:var(--c)] bg-[color:var(--c-soft)] transition-colors group-hover:bg-[color:var(--c-line)] dark:bg-[color:var(--c-pale)] dark:lg:bg-th-bg sm:max-lg:mx-auto sm:max-lg:size-14">
              {c.icon ? <img src={c.icon} alt="" loading="lazy" className="size-[22px] object-contain max-sm:opacity-65 max-sm:brightness-0 dark:max-sm:invert sm:max-lg:size-10 lg:opacity-65 lg:brightness-0 group-hover:opacity-100" /> : <MciCarWash className="size-[18px] text-th-fg sm:max-lg:size-9 lg:text-[#5A5A5A]" aria-hidden />}
            </span>
            <span className="ml-2 block max-w-[90px] text-left text-xs font-semibold leading-4 text-th-fg truncate group-hover:underline sm:max-lg:ml-0 sm:max-lg:mt-1.5 sm:max-w-none sm:max-lg:text-center lg:whitespace-normal">{c.name}</span>
            </span>
            {c.startingPrice !== null && <span className="mt-1 block text-[9px] leading-tight text-th-fg-muted max-sm:font-medium max-sm:text-th-fg-sub sm:max-lg:mt-0 sm:text-[11px] sm:text-th-fg-sub">{formatMoney(c.startingPrice)}&apos;den başlayan fiyatlar</span>}
          </Link>
        ))}
      </div>
    </section>
  )
}

/** "İndirimli Yıkamalar": hidden when no business has a campaign. "Detaylar" lists that business's campaigns. */
export function DiscountedWashes({ items, ctx, signedIn }: { items: Discounted[]; ctx: CampaignContext | null; signedIn: boolean }) {
  const [detail, setDetail] = useState<Discounted | null>(null)
  const close = useCallback(() => setDetail(null), [])
  function show(item: Discounted) {
    setDetail(item)
  }
  if (items.length === 0) return null
  return (
    <section className="section-container mb-6 lg:mb-10">
      <Header icon={<MciSale size={20} className="text-[#D93A3A]" aria-hidden />} title="İndirimli Yıkamalar" href="/firsatlar/indirimler" />
      <div className={row + serviceGrid}>
        {items.map((item) => (
          <div key={item.id} className={card + ' w-[180px] flex flex-col'}>
            <Link href={`/servis-ara/${item.id}`} className="block flex-1">
              <Photo warm src={item.image} className="w-full h-24 sm:h-auto sm:aspect-video" />
              <div className="p-3 lg:p-2.5 space-y-1">
                <p className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#FDECEC] px-2 py-[3px] max-lg:mb-1 text-[11px] font-bold leading-4 text-[#C93030] dark:bg-red-500/15 dark:text-red-400">
                  <MciTag size={11} className="shrink-0" aria-hidden />
                  <span className="truncate">{discountBadge(item)}</span>
                </p>
                <p className="text-[13.5px] font-bold leading-5 lg:text-sm lg:font-semibold text-th-fg truncate">{item.name}</p>
                <SampleBadge show={item.ornekIsletme} />
                <p className="flex items-center text-[11px] lg:text-xs text-th-fg-sub min-w-0">
                  <span className="inline-flex shrink-0 items-center gap-[3px] lg:gap-1 font-bold lg:font-semibold text-th-fg"><IonStar className="size-2.5 lg:size-3.5 text-[#FBC300]" aria-hidden />{ratingText(item.rating, item.reviewCount)}</span>
                  {!!item.district && <span className="truncate">&nbsp;· {item.district}</span>}
                </p>
                {item.startingFrom && item.startingFrom.final < item.startingFrom.original ? (
                  // Phone discountedStartingFromRow: the old price small and struck through, the new one red and extra bold.
                  <p className="flex flex-wrap items-baseline gap-x-1 text-xs sm:block">
                    <span className="text-[10px] line-through text-[#64748B] dark:text-th-fg-sub sm:text-xs sm:text-th-fg-muted">{formatMoney(item.startingFrom.original)}</span>{' '}
                    <span className="text-[12.5px] font-extrabold text-[#D93A3A] dark:text-red-400 sm:text-xs sm:font-bold sm:text-th-fg">{formatMoney(item.startingFrom.final)}</span>
                    <span className="max-lg:text-[10px] max-lg:font-medium max-lg:text-th-fg text-th-fg-sub">&apos;den başlayan</span>
                  </p>
                ) : item.startingFrom ? (
                  <p className="text-[11px] font-semibold text-th-fg lg:text-xs lg:font-normal lg:text-th-fg-sub">{formatMoney(item.startingFrom.final)}&apos;den başlayan</p>
                ) : null}
              </div>
            </Link>
            <button type="button" aria-haspopup="dialog" onClick={() => show(item)} className="mx-2 mb-2 mt-1 min-h-11 rounded-xl bg-[#FBC300] py-1.5 text-xs font-extrabold text-[#5A5A5A] hover:brightness-95 sm:mx-2.5 sm:mb-0 sm:mt-0 sm:rounded-lg sm:border sm:border-th-border/40 sm:bg-transparent sm:text-th-fg sm:hover:bg-th-fg/5 sm:hover:brightness-100 lg:mx-0 lg:w-full lg:border-0 lg:bg-mobile-brand lg:text-mobile-ink lg:hover:bg-mobile-brand-light">Detaylar</button>
          </div>
        ))}
      </div>
      {detail && <DiscountPanel key={detail.id} id={detail.id} name={detail.name} sample={detail.ornekIsletme}
        subtitle={[detail.district,'★ '+ratingText(detail.rating,detail.reviewCount)].filter(Boolean).join(' · ')}
        campaigns={detail.campaigns} signedIn={signedIn} ctx={ctx} close={close}/>}
    </section>
  )
}

function ServiceCard({ service, nearby }: { service: HomeService; nearby?: boolean }) {
  // Phone compactAmenityIcon colours of mobile ServiceCardCompact; the web keeps one accent colour from sm.
  const amenities: [LucideIcon, boolean | null | undefined, string, string][] = [
    [MciParking, service.has_parking, 'Otopark', 'text-[#4CAF50]'],
    [MciWifi, service.has_wifi, 'Wi-Fi', 'text-[#2196F3]'],
    [MciCoffee, service.has_tea_coffee, 'Çay/kahve', 'text-[#795548]'],
    [MciCreditCardOutline, service.accepts_credit_card, 'Kredi kartı', 'text-[#FF9800]'],
  ]
  const known = amenities.some(([, on]) => on != null)
  // Phone: ServiceCardMedium (nearest: 12px padding, the distance in a pale yellow pill) or ServiceCardCompact (8px, plain distance).
  // The rating stays beside the pill: the app drops it there, the web keeps the information. The old web rule (the nearest list: the
  // distance instead of the rating) stays from sm.
  const instead = !!nearby && service.distance != null
  return (
    <Link href={`/servis-ara/${service.id}`} className={card + ' w-[156px] sm:w-44 block hover:border-brand-500/40'}>
      <span className="relative block">
      <Photo src={service.image} className="w-full h-[100px] sm:h-auto sm:aspect-video" />
        {!nearby && <span aria-hidden className={'absolute left-1 top-1 size-2.5 rounded-full border-2 border-white sm:hidden ' + (service.available === false ? 'bg-[#FF5252]' : 'bg-[#00D4AA]')} />}
        {service.available === false && <span className={'absolute top-2 px-2 text-white sm:left-2 sm:rounded-full sm:bg-black/70 sm:py-0.5 sm:text-[10px] sm:font-semibold ' + (nearby ? 'left-2 rounded-lg bg-[#D32F2F] py-1 text-[9px] font-bold' : 'left-6 rounded-full bg-black/70 py-0.5 text-[10px] font-semibold')}>Randevuya kapalı</span>}
      </span>
      <span className={'block space-y-1 sm:p-2.5 ' + (nearby ? 'p-3' : 'p-2 pb-3')}>
        <span className={'block font-semibold sm:text-sm text-th-fg truncate ' + (nearby ? 'text-[13px]' : 'text-xs')}>{service.name}</span>
        <SampleBadge show={service.ornekIsletme} />
        <span className={'flex items-center gap-1 sm:text-xs text-th-fg-sub min-w-0 ' + (nearby ? 'text-[11px]' : 'text-[10px]')}><MciMapMarker className={(nearby ? 'size-3' : 'size-2.5') + ' shrink-0 text-[#8A8A8A] sm:size-3'} aria-hidden /><span className="truncate">{service.district || '—'}</span></span>
        <span className={'flex items-center justify-between gap-2' + (nearby ? '' : ' lg:flex-wrap')}>
          <Rating service={service} count={nearby} className={instead ? 'sm:hidden' : undefined} />
          {service.distance != null && <span className={'inline-flex shrink-0 items-center gap-0.5 sm:rounded-full sm:bg-[#FBC300]/15 sm:px-2 sm:py-0.5 sm:text-[11px] sm:font-semibold sm:text-th-fg ' + (nearby ? 'rounded-full bg-[#FBC300]/[0.16] px-2 py-0.5 text-[11px] font-bold text-[#8A6A00] dark:text-brand-500' : 'text-[10px] font-medium text-th-fg-sub')}>{nearby && <MciNavigationVariant size={11} className="sm:hidden" aria-hidden />}{distanceText(service.distance, service.byRoad)}</span>}
        </span>
        {/* Phone compactAmenityRow: round icon seats divided by hairlines, drawn only when the business told its amenities. */}
        <span className={(known ? 'flex' : 'hidden sm:flex') + ' items-center justify-center border-t border-th-border/30 pt-2 max-sm:border-[#5A5A5A]/[0.08] dark:max-sm:border-th-border/30 sm:justify-start sm:gap-2 sm:border-0 sm:pt-0.5'}>
          {amenities.map(([Icon, on, label, colour], index) => <span key={label} className="contents sm:flex sm:items-center sm:gap-2">
            {index > 0 && <span aria-hidden className={(nearby ? 'mx-1.5' : 'mx-2') + ' h-3 w-px shrink-0 bg-[#E0E0E0] dark:bg-th-border/30 sm:hidden'} />}
            <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-[#F5F5F5] dark:bg-th-fg/10 sm:size-auto sm:bg-transparent">
              <Icon aria-label={on ? label : undefined} aria-hidden={!on} className={'size-3 sm:w-3.5 sm:h-3.5 ' + (on ? colour + ' sm:text-th-fg' : 'text-[#CCC] dark:text-th-fg-muted/40 sm:text-th-fg-muted/40')} />
            </span>
          </span>)}
        </span>
      </span>
    </Link>
  )
}
export function ServiceRow({ title, icon, href, services, nearby, children }: { title: string; icon: React.ReactNode; href: string; services: HomeService[]; nearby?: boolean; children?: React.ReactNode }) {
  return (
    <section className={'section-container lg:mb-10 ' + (nearby ? 'mb-4' : 'mb-6')}>
      <Header icon={icon} title={title} href={href}>{children}</Header>
      <div className={row + (nearby ? spread : serviceGrid)}>
        {services.map((s) => <ServiceCard key={s.id} service={s} nearby={nearby} />)}
      </div>
    </section>
  )
}

/** "Favori Servislerim": the customer's car-wash favourites, or the empty state with "Keşfet". */
export function Favorites({ services }: { services: HomeService[] }) {
  return (
    <section className="section-container mb-6 lg:mb-10">
      <Header icon={<MciHeart size={20} className="text-[#FF6B6B]" aria-hidden />} title="Favori Servislerim" gap={services.length > 0 ? 'mb-5 lg:mb-3' : 'mb-3'} />
      {services.length > 0 ? (
        <div className={row + spread}>
          {services.map((s) => (
            <Link key={s.id} href={`/servis-ara/${s.id}`} className={card + ' max-sm:-mr-1 max-sm:!rounded-xl w-[calc((100vw-56px)/3)] block hover:border-brand-500/40'}>
              <span className="relative block">
              <Photo src={s.image} iconSize={20} className="w-full h-[70px] sm:h-auto sm:aspect-video" />
                <span aria-hidden className={'absolute left-1 top-1 size-2 rounded-full border-[1.5px] border-white lg:hidden ' + (s.available === false ? 'bg-[#FF5252]' : 'bg-[#00D4AA]')} />
                <span aria-hidden className="absolute right-1 top-1 grid size-[18px] place-items-center rounded-full bg-white/95 lg:hidden"><MciHeart size={10} className="text-[#FF6B6B]" /></span>
              </span>
              <span className="block p-2 space-y-0.5">
                <span className="block text-[10px] leading-4 lg:text-xs font-semibold text-th-fg truncate">{s.name}</span>
                <SampleBadge show={s.ornekIsletme} />
                <span className="flex items-center justify-between gap-1 text-[9px] lg:text-[11px] text-th-fg-sub">
                  <Rating small service={s} />
                  <span className="flex min-w-0 items-center gap-0.5 max-lg:font-medium max-lg:text-th-fg"><MciMapMarker size={10} className="shrink-0 text-[#3B82F6] lg:hidden" aria-hidden /><span className="truncate">{s.distance != null ? distanceText(s.distance, s.byRoad) : s.district.split('/')[0] || '—'}</span></span>
                </span>
              </span>
            </Link>
          ))}
          <Link href="/servis-ara?tip=car_wash" className={card + ' w-[calc((100vw-56px)/3)] flex flex-col items-center justify-center gap-1.5 lg:gap-2 p-3 text-center max-sm:min-h-[116px] max-sm:!rounded-xl max-lg:!border-[1.5px] max-lg:!border-dashed max-lg:!border-[#D0D0D0] max-lg:!bg-[#FCFCFC] max-lg:!shadow-none dark:max-lg:!border-th-border/40 dark:max-lg:!bg-th-bg hover:border-brand-500/40'}>
            <span className="w-9 h-9 flex items-center justify-center"><MciPlus size={28} className="text-[#FBC300]" aria-hidden /></span>
            <span className="text-[10px] leading-[13px] lg:text-xs font-semibold text-th-fg-sub lg:text-th-fg">Daha fazla<br />servis keşfet</span>
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl bg-[#F8F8F8] p-3.5 dark:bg-th-fg/5 lg:gap-3 lg:rounded-2xl lg:border lg:border-th-border/30 lg:bg-transparent lg:p-4 dark:lg:bg-transparent">
          <MciHeartOutline size={24} className="text-[#CCCCCC] lg:text-th-fg-muted shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-[18px] lg:text-sm font-semibold text-th-fg">Henüz favori servisiniz yok</p>
            <p className="mt-0.5 text-[11px] leading-[15px] text-[#6B6B6B] dark:text-th-fg-sub lg:mt-0 lg:text-xs lg:text-th-fg-sub">Beğendiğiniz servisleri favorilere ekleyin</p>
          </div>
          <Link href="/servis-ara?tip=car_wash" className={ghostButton + ' gap-1 lg:gap-1.5 shrink-0 !min-h-9 !px-3 text-xs lg:text-sm max-lg:!rounded-lg max-lg:!border-0 max-lg:!bg-[#FBC300] max-lg:!text-[#5A5A5A] relative before:absolute before:inset-x-0 before:-inset-y-1 before:content-[""]'}><MciCompassOutline className="size-3.5 lg:size-4" aria-hidden />Keşfet</Link>
        </div>
      )}
    </section>
  )
}

type Review = { id: number; userName: string; rating: number; comment: string; serviceName: string; serviceId: number | null; avatarUrl: string | null; createdAt: string }
// Phone reviewServiceBadge: the business in a pale blue tag; from lg the plain line.
const badge = 'inline-flex max-w-full items-center gap-1 self-start rounded-lg bg-[#F0F0FF] px-2 py-1 text-[9px] font-medium text-[#4F63D2] dark:bg-th-fg/10 dark:text-indigo-300 lg:rounded-none lg:bg-transparent lg:p-0 lg:text-xs lg:font-semibold dark:lg:bg-transparent'
/** "Son Yorumlar": the last ten car-wash reviews that have a comment; hidden when there are none. */
export function Reviews() {
  const [reviews, setReviews] = useState<Review[]>([])
  useEffect(() => {
    let active = true
    api('/api/home?kind=reviews')
      .then((r) => {
        if (active) setReviews(r.data || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  if (reviews.length === 0) return null
  return (
    <section className="section-container mb-6 lg:mb-10">
      <Header icon={<MciMessageStarOutline size={20} className="text-[#667eea]" aria-hidden />} title="Son Yorumlar" />
      <div className={row + spread}>
        {reviews.map((review) => (
          <article key={review.id} className={card + ' max-sm:-mr-1 max-sm:!rounded-xl w-[220px] min-h-[140px] lg:min-h-0 p-3 flex flex-col gap-2'}>
            <div className="flex items-center gap-2">
              {review.avatarUrl ? (
                <img src={review.avatarUrl} alt="" loading="lazy" className="size-8 lg:size-9 rounded-full object-cover shrink-0" />
              ) : (
                <span className="size-8 lg:size-9 rounded-full bg-[#4F5FD0] text-sm text-white lg:bg-brand-500/15 lg:text-base lg:text-brand-500 font-bold flex items-center justify-center shrink-0">{(review.userName.charAt(0) || 'A').toUpperCase()}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs lg:text-sm font-semibold text-th-fg truncate">{review.userName}</p>
                <p className="flex" aria-label={`${review.rating} / 5`}>
                  {[0, 1, 2, 3, 4].map((i) => {
                    const Icon = i < review.rating ? MciStar : MciStarOutline
                    return <Icon key={i} className="size-2.5 lg:size-3 text-[#FBC300]" aria-hidden />
                  })}
                </p>
              </div>
              <span className="self-start text-[9px] leading-[18px] text-th-fg-sub lg:self-auto lg:text-[11px] lg:text-th-fg-muted shrink-0">{reviewAge(review.createdAt)}</span>
            </div>
            <p className="text-[11px] leading-4 lg:text-sm lg:leading-5 text-[#5A5A5A] dark:text-th-fg-sub lg:text-th-fg-sub line-clamp-2 min-h-8 flex-1">{review.comment}</p>
            {review.serviceId ? (
              <Link href={`/servis-ara/${review.serviceId}`} className={badge + touch + ' lg:text-brand-500 hover:underline'}><MciCarWash className="size-2.5 lg:size-3 shrink-0" aria-hidden /><span className="truncate">{review.serviceName}</span></Link>
            ) : (
              <span className={badge + ' lg:text-th-fg-sub'}><MciCarWash className="size-2.5 lg:size-3 shrink-0" aria-hidden /><span className="truncate">{review.serviceName}</span></span>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

type Tip = { id: number; tip: string; color?: string; icon?: string }
const TIP_ICONS: Record<string, LucideIcon> = { snowflake: MciSnowflake, 'shield-car': MciShieldCar, 'weather-sunny': MciWeatherSunny, water: MciWater, 'air-filter': MciAirFilter }
const TIPS_FALLBACK: Tip[] = [
  { id: 1, icon: 'snowflake', color: '#4FC3F7', tip: 'Kışın yol tuzu alt aksamda birikir, düzenli yıkama şart!' },
  { id: 2, icon: 'shield-car', color: '#81C784', tip: 'Seramik kaplama 2 yıla kadar boya koruma sağlar.' },
  { id: 3, icon: 'weather-sunny', color: '#FFB74D', tip: 'Güneşli havalarda gölgede yıkama yapın, leke kalmasın.' },
  { id: 4, icon: 'water', color: '#64B5F6', tip: 'Yağmur sonrası hemen yıkama yapın, asit izleri kalmasın.' },
  { id: 5, icon: 'air-filter', color: '#BA68C8', tip: 'Klima filtresi yılda bir değiştirilmeli, temiz hava için.' },
]
/** "Hızlı İpuçları": published tips from the server, otherwise the built-in list. */
export function Tips() {
  const [tips, setTips] = useState(TIPS_FALLBACK)
  useEffect(() => {
    let active = true
    api('/api/home?kind=tips')
      .then((r) => {
        if (active && Array.isArray(r.data) && r.data.length > 0) setTips(r.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  return (
    <section className="section-container mb-6 lg:mb-12">
      <Header icon={<MciLightbulbOnOutline size={20} className="text-[#FBC300]" aria-hidden />} title="Hızlı İpuçları" />
      <div className={row + spread}>
        {tips.map((tip) => {
          const Icon = (tip.icon && TIP_ICONS[tip.icon]) || MciLightbulbOnOutline
          return <div key={tip.id} style={tint(tip.color || '#FBC300')} className={card + ' max-sm:-mr-1 max-sm:!rounded-xl max-lg:!border-0 max-lg:!border-l-[3px] max-lg:!border-l-[color:var(--c)] w-60 p-3 flex items-center gap-3'}>
            <span className="size-10 flex items-center justify-center shrink-0 rounded-full max-lg:bg-[color:var(--c-soft)]"><Icon className="size-5 lg:size-7 text-[color:var(--c)]" aria-hidden /></span>
            <p className="text-[11px] leading-4 lg:text-sm lg:leading-5 text-th-fg lg:text-th-fg-sub line-clamp-2">{tip.tip}</p>
          </div>
        })}
      </div>
    </section>
  )
}
