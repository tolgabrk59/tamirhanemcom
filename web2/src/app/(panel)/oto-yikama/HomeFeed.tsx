'use client'
/* eslint-disable @next/next/no-img-element */
// Feed sections of the car-wash home in the mobile order: flash discount rounds, services (categories),
// discounted washes, top rated, nearest, favourites, recent reviews and quick tips.
import { useCallback, useEffect, useState } from 'react'
import DiscountPanel from '@/components/DiscountPanel'
import Link from 'next/link'
import { ChevronRight, CircleParking, Coffee, Compass, CreditCard, Droplets, Heart, Lightbulb, MapPin, MessageSquareText, Plus, Star, Tag, Wifi } from '@/components/icons'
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
// B.20: the 15 services fit a five-column grid on the tablet and the desktop; names are no longer cut by a scroller.
const tiles = ' sm:grid sm:grid-cols-5 sm:snap-none sm:overflow-visible sm:pb-0'
const spread = ' sm:grid sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:snap-none sm:overflow-visible sm:pb-0'
const card = 'shrink-0 snap-start sm:w-auto rounded-2xl border border-th-border/30 bg-th-bg overflow-hidden'

function Header({ icon, title, href, badge, solidBadge, children }: { icon: React.ReactNode; title: string; href?: string; badge?: number; solidBadge?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
      <h2 className="flex items-center gap-2 text-lg font-display font-bold text-th-fg">
        {icon}
        {title}
        {/* Phone "Hizmetler": the filled yellow count of mobile serviceBadge; from sm the pale pill again. */}
        {badge !== undefined && <span className={'rounded-full px-2 py-0.5 text-xs font-bold ' + (solidBadge ? 'bg-mobile-brand py-1 text-white sm:bg-brand-500/15 sm:py-0.5 sm:text-brand-500' : 'bg-brand-500/15 text-brand-500')}>{badge}</span>}
      </h2>
      <div className="flex items-center gap-3 shrink-0">
        {children}
        {href && (
          <Link href={href} className="inline-flex items-center text-sm font-semibold text-brand-500 hover:underline">
            Tümünü Gör <ChevronRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  )
}
function Photo({ src, className }: { src: string | null; className: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={className + ' object-cover'} />
  ) : (
    <span className={className + ' flex items-center justify-center bg-brand-500/10'}><Droplets className="w-7 h-7 text-th-fg icon-accent" /></span>
  )
}
function SampleBadge({ show }: { show?: boolean }) {
  return show ? <span title={ORNEK_ISLETME_ACIKLAMA} className="inline-block rounded bg-th-fg/10 px-1.5 py-0.5 text-[10px] font-semibold text-th-fg-sub">Örnek İşletme</span> : null
}
function Rating({ service, count, className }: { service: Pick<HomeService, 'rating' | 'reviewCount'>; count?: boolean; className?: string }) {
  return (
    <span className={'inline-flex items-center gap-1 text-xs font-semibold text-th-fg ' + (className ?? '')}>
      <Star className="w-3.5 h-3.5 fill-[#F5B400] text-[#F5B400]" />
      {ratingText(service.rating, service.reviewCount)}
      {/* Phone cards give the room to the distance; the count in brackets is read from sm on. */}
      {count && service.reviewCount > 0 && <span className="hidden font-normal text-th-fg-muted sm:inline">({service.reviewCount})</span>}
    </span>
  )
}

/** "Hizmetler": wash categories with the lowest active price among the listed businesses. */
export function Categories({ categories }: { categories: HomeCategory[] }) {
  return (
    <section className="section-container mb-10">
      <Header icon={<Droplets className="w-5 h-5 text-th-fg icon-accent" />} title="Hizmetler" badge={categories.length} solidBadge />
      <div className={row + tiles}>
        {categories.map((c) => (
          <Link key={c.id} href={`/servis-ara?tip=car_wash&hizmet=${c.key}`} className="shrink-0 snap-start sm:w-auto text-center group">
            {/* Phone categoryChip: a round-edged pill (round icon outline + name), the price in a line under it. */}
            <span className="mx-auto flex items-center rounded-full border border-mobile-line bg-th-bg py-2 pl-2 pr-3 shadow-[0_2px_8px_rgba(90,90,90,0.06)] dark:border-th-border/40 sm:block sm:w-auto sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-mobile-brand bg-mobile-brand/10 sm:mx-auto sm:size-14 sm:border-0 sm:bg-transparent">
              {c.icon ? <img src={c.icon} alt="" loading="lazy" className="size-[22px] object-contain sm:size-10" /> : <Droplets className="size-5 text-th-fg icon-accent sm:size-9" />}
            </span>
            <span className="ml-2 block max-w-[90px] text-left text-xs font-semibold leading-4 text-th-fg truncate group-hover:underline sm:ml-0 sm:mt-1.5 sm:max-w-none sm:text-center">{c.name}</span>
            </span>
            {c.startingPrice !== null && <span className="mt-1 block text-[9px] leading-tight text-th-fg-muted sm:mt-0 sm:text-[11px] sm:text-th-fg-sub">{formatMoney(c.startingPrice)}&apos;den başlayan fiyatlar</span>}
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
    <section className="section-container mb-10">
      <Header icon={<Tag className="w-5 h-5 text-th-fg icon-accent" />} title="İndirimli Yıkamalar" href="/firsatlar/indirimler" />
      <div className={row + spread}>
        {items.map((item) => (
          <div key={item.id} className={card + ' w-44 flex flex-col'}>
            <Link href={`/servis-ara/${item.id}`} className="block flex-1">
              <Photo src={item.image} className="w-full h-24 sm:h-auto sm:aspect-video" />
              <div className="p-2.5 space-y-1">
                <p className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#D93A3A]/10 px-2 py-0.5 text-[11px] font-bold text-[#D93A3A]">
                  <Tag className="w-3 h-3 shrink-0" />
                  <span className="truncate">{discountBadge(item)}</span>
                </p>
                <p className="font-semibold text-sm text-th-fg truncate">{item.name}</p>
                <SampleBadge show={item.ornekIsletme} />
                <p className="flex items-center text-xs text-th-fg-sub min-w-0">
                  <Rating service={item} />
                  {!!item.district && <span className="truncate">&nbsp;· {item.district}</span>}
                </p>
                {item.startingFrom && item.startingFrom.final < item.startingFrom.original ? (
                  // Phone discountedStartingFromRow: the old price small and struck through, the new one red and extra bold.
                  <p className="flex flex-wrap items-baseline gap-x-1 text-xs sm:block">
                    <span className="text-[10px] line-through text-[#94A3B8] dark:text-th-fg-muted sm:text-xs sm:text-th-fg-muted">{formatMoney(item.startingFrom.original)}</span>{' '}
                    <span className="text-[12.5px] font-extrabold text-[#D93A3A] dark:text-red-400 sm:text-xs sm:font-bold sm:text-th-fg">{formatMoney(item.startingFrom.final)}</span>
                    <span className="text-th-fg-sub">&apos;den başlayan</span>
                  </p>
                ) : item.startingFrom ? (
                  <p className="text-xs text-th-fg-sub">{formatMoney(item.startingFrom.final)}&apos;den başlayan</p>
                ) : null}
              </div>
            </Link>
            <button type="button" aria-haspopup="dialog" onClick={() => show(item)} className="mx-2 mb-2 mt-1 min-h-11 rounded-xl bg-[#FFC107] py-1.5 text-xs font-extrabold text-[#5A5A5A] hover:brightness-95 sm:mx-2.5 sm:mb-0 sm:mt-0 sm:rounded-lg sm:border sm:border-th-border/40 sm:bg-transparent sm:text-th-fg sm:hover:bg-th-fg/5 sm:hover:brightness-100">Detaylar</button>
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
  const amenities: [typeof Wifi, boolean | null | undefined, string, string][] = [
    [CircleParking, service.has_parking, 'Otopark', 'text-[#4CAF50]'],
    [Wifi, service.has_wifi, 'Wi-Fi', 'text-[#2196F3]'],
    [Coffee, service.has_tea_coffee, 'Çay/kahve', 'text-[#795548]'],
    [CreditCard, service.accepts_credit_card, 'Kredi kartı', 'text-[#FF9800]'],
  ]
  const known = amenities.some(([, on]) => on != null)
  // Mobile shows the rating on the left and the distance on the right; the old web rule (the nearest list: the
  // distance instead of the rating) stays from sm.
  const instead = !!nearby && service.distance != null
  return (
    <Link href={`/servis-ara/${service.id}`} className={card + ' w-[170px] sm:w-44 block hover:border-brand-500/40'}>
      <span className="relative block">
      <Photo src={service.image} className="w-full h-[100px] sm:h-auto sm:aspect-video" />
        <span aria-hidden className={'absolute left-2 top-2 size-2.5 rounded-full border-2 border-white sm:hidden ' + (service.available === false ? 'bg-[#FF5252]' : 'bg-[#00D4AA]')} />
        {service.available === false && <span className="absolute left-6 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white sm:left-2">Randevuya kapalı</span>}
      </span>
      <span className="block p-2 sm:p-2.5 space-y-1">
        <span className="block font-semibold text-sm text-th-fg truncate">{service.name}</span>
        <SampleBadge show={service.ornekIsletme} />
        <span className="flex items-center gap-1 text-xs text-th-fg-sub min-w-0"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{service.district || '—'}</span></span>
        <span className="flex items-center justify-between gap-2">
          <Rating service={service} count={nearby} className={instead ? 'sm:hidden' : undefined} />
          {service.distance != null && <span className="shrink-0 truncate text-[10px] font-medium text-th-fg-sub sm:rounded-full sm:bg-[#FFC507]/15 sm:px-2 sm:py-0.5 sm:text-[11px] sm:font-semibold sm:text-th-fg">{distanceText(service.distance, service.byRoad)}</span>}
        </span>
        {/* Phone compactAmenityRow: round icon seats divided by hairlines, drawn only when the business told its amenities. */}
        <span className={(known ? 'flex' : 'hidden sm:flex') + ' items-center justify-center border-t border-th-border/30 pt-2 sm:justify-start sm:gap-2 sm:border-0 sm:pt-0.5'}>
          {amenities.map(([Icon, on, label, colour], index) => <span key={label} className="contents sm:flex sm:items-center sm:gap-2">
            {index > 0 && <span aria-hidden className="mx-2 h-3 w-px bg-[#E0E0E0] dark:bg-th-border/30 sm:hidden" />}
            <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-[#F5F5F5] dark:bg-th-fg/10 sm:size-auto sm:bg-transparent">
              <Icon aria-label={on ? label : undefined} aria-hidden={!on} className={'size-3 sm:w-3.5 sm:h-3.5 ' + (on ? colour + ' sm:text-th-fg sm:icon-accent' : 'text-[#CCC] dark:text-th-fg-muted/40 sm:text-th-fg-muted/40')} />
            </span>
          </span>)}
        </span>
      </span>
    </Link>
  )
}
export function ServiceRow({ title, icon, href, services, nearby, children }: { title: string; icon: React.ReactNode; href: string; services: HomeService[]; nearby?: boolean; children?: React.ReactNode }) {
  return (
    <section className="section-container mb-10">
      <Header icon={icon} title={title} href={href}>{children}</Header>
      <div className={row + spread}>
        {services.map((s) => <ServiceCard key={s.id} service={s} nearby={nearby} />)}
      </div>
    </section>
  )
}

/** "Favori Servislerim": the customer's car-wash favourites, or the empty state with "Keşfet". */
export function Favorites({ services }: { services: HomeService[] }) {
  return (
    <section className="section-container mb-10">
      <Header icon={<Heart className="w-5 h-5 fill-mobile-brand text-th-fg icon-accent" />} title="Favori Servislerim" />
      {services.length > 0 ? (
        <div className={row + spread}>
          {services.map((s) => (
            <Link key={s.id} href={`/servis-ara/${s.id}`} className={card + ' w-32 block hover:border-brand-500/40'}>
              <Photo src={s.image} className="w-full h-20 sm:h-auto sm:aspect-video" />
              <span className="block p-2 space-y-0.5">
                <span className="block text-xs font-semibold text-th-fg truncate">{s.name}</span>
                <SampleBadge show={s.ornekIsletme} />
                <span className="flex items-center justify-between gap-1 text-[11px] text-th-fg-sub">
                  <Rating service={s} />
                  <span className="truncate">{s.distance != null ? distanceText(s.distance, s.byRoad) : s.district.split('/')[0] || '—'}</span>
                </span>
              </span>
            </Link>
          ))}
          <Link href="/servis-ara?tip=car_wash" className={card + ' w-32 flex flex-col items-center justify-center gap-2 p-3 text-center hover:border-brand-500/40'}>
            <span className="w-9 h-9 flex items-center justify-center"><Plus className="w-7 h-7 text-th-fg icon-accent" /></span>
            <span className="text-xs font-semibold text-th-fg">Daha fazla<br />servis keşfet</span>
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-th-border/30 p-4">
          <Heart className="w-6 h-6 text-th-fg-muted shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-th-fg">Henüz favori servisiniz yok</p>
            <p className="text-xs text-th-fg-sub">Beğendiğiniz servisleri favorilere ekleyin</p>
          </div>
          <Link href="/servis-ara?tip=car_wash" className={ghostButton + ' gap-1.5 shrink-0 !min-h-9 !px-3 text-sm'}><Compass className="w-4 h-4" />Keşfet</Link>
        </div>
      )}
    </section>
  )
}

type Review = { id: number; userName: string; rating: number; comment: string; serviceName: string; serviceId: number | null; avatarUrl: string | null; createdAt: string }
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
    <section className="section-container mb-10">
      <Header icon={<MessageSquareText className="w-5 h-5 text-th-fg icon-accent" />} title="Son Yorumlar" />
      <div className={row + spread}>
        {reviews.map((review) => (
          <article key={review.id} className={card + ' w-64 p-3 flex flex-col gap-2'}>
            <div className="flex items-center gap-2">
              {review.avatarUrl ? (
                <img src={review.avatarUrl} alt="" loading="lazy" className="w-9 h-9 rounded-full object-cover shrink-0" />
              ) : (
                <span className="w-9 h-9 rounded-full bg-brand-500/15 text-brand-500 font-bold flex items-center justify-center shrink-0">{(review.userName.charAt(0) || 'A').toUpperCase()}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-th-fg truncate">{review.userName}</p>
                <p className="flex" aria-label={`${review.rating} / 5`}>
                  {[0, 1, 2, 3, 4].map((i) => <Star key={i} className={'w-3 h-3 ' + (i < review.rating ? 'fill-[#F5B400] text-[#F5B400]' : 'text-th-fg-muted/50')} />)}
                </p>
              </div>
              <span className="text-[11px] text-th-fg-muted shrink-0">{reviewAge(review.createdAt)}</span>
            </div>
            <p className="text-sm text-th-fg-sub line-clamp-2 flex-1">{review.comment}</p>
            {review.serviceId ? (
              <Link href={`/servis-ara/${review.serviceId}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:underline truncate"><Droplets className="w-3 h-3 shrink-0" />{review.serviceName}</Link>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-th-fg-sub truncate"><Droplets className="w-3 h-3 shrink-0" />{review.serviceName}</span>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

const TIPS_FALLBACK = [
  { id: 1, tip: 'Kışın yol tuzu alt aksamda birikir, düzenli yıkama şart!' },
  { id: 2, tip: 'Seramik kaplama 2 yıla kadar boya koruma sağlar.' },
  { id: 3, tip: 'Güneşli havalarda gölgede yıkama yapın, leke kalmasın.' },
  { id: 4, tip: 'Yağmur sonrası hemen yıkama yapın, asit izleri kalmasın.' },
  { id: 5, tip: 'Klima filtresi yılda bir değiştirilmeli, temiz hava için.' },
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
    <section className="section-container mb-12">
      <Header icon={<Lightbulb className="w-5 h-5 text-th-fg icon-accent" />} title="Hızlı İpuçları" />
      <div className={row + spread}>
        {tips.map((tip) => (
          <div key={tip.id} className={card + ' w-64 p-3 flex items-center gap-3'}>
            <span className="w-10 h-10 flex items-center justify-center shrink-0"><Lightbulb className="w-7 h-7 text-th-fg icon-accent" /></span>
            <p className="text-sm text-th-fg-sub line-clamp-2">{tip.tip}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
