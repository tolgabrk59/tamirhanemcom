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

function Header({ icon, title, href, badge, children }: { icon: React.ReactNode; title: string; href?: string; badge?: number; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
      <h2 className="flex items-center gap-2 text-lg font-display font-bold text-th-fg">
        {icon}
        {title}
        {badge !== undefined && <span className="rounded-full bg-brand-500/15 text-brand-500 text-xs font-bold px-2 py-0.5">{badge}</span>}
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
    <span className={className + ' flex items-center justify-center bg-brand-500/10'}><Droplets className="w-7 h-7 text-brand-500" /></span>
  )
}
function SampleBadge({ show }: { show?: boolean }) {
  return show ? <span title={ORNEK_ISLETME_ACIKLAMA} className="inline-block rounded bg-th-fg/10 px-1.5 py-0.5 text-[10px] font-semibold text-th-fg-sub">Örnek İşletme</span> : null
}
function Rating({ service, count }: { service: Pick<HomeService, 'rating' | 'reviewCount'>; count?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-th-fg">
      <Star className="w-3.5 h-3.5 fill-[#F5B400] text-[#F5B400]" />
      {ratingText(service.rating, service.reviewCount)}
      {count && service.reviewCount > 0 && <span className="font-normal text-th-fg-muted">({service.reviewCount})</span>}
    </span>
  )
}

/** "Hizmetler": wash categories with the lowest active price among the listed businesses. */
export function Categories({ categories }: { categories: HomeCategory[] }) {
  return (
    <section className="section-container mb-10">
      <Header icon={<Droplets className="w-5 h-5 text-brand-500" />} title="Hizmetler" badge={categories.length} />
      <div className={row + tiles}>
        {categories.map((c) => (
          <Link key={c.id} href={`/servis-ara?tip=car_wash&hizmet=${c.key}`} className="shrink-0 snap-start w-28 sm:w-auto text-center group">
            <span className="mx-auto w-14 h-14 rounded-2xl border border-brand-500/30 bg-brand-500/10 flex items-center justify-center">
              {c.icon ? <img src={c.icon} alt="" loading="lazy" className="w-7 h-7 object-contain" /> : <Droplets className="w-6 h-6 text-brand-500" />}
            </span>
            <span className="mt-1.5 block text-xs font-semibold text-th-fg truncate group-hover:underline">{c.name}</span>
            {c.startingPrice !== null && <span className="block text-[11px] text-th-fg-sub leading-tight">{formatMoney(c.startingPrice)}&apos;den başlayan fiyatlar</span>}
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
      <Header icon={<Tag className="w-5 h-5 text-[#D93A3A]" />} title="İndirimli Yıkamalar" href="/firsatlar/indirimler" />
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
                  <p className="text-xs">
                    <span className="line-through text-th-fg-muted">{formatMoney(item.startingFrom.original)}</span>{' '}
                    <span className="font-bold text-th-fg">{formatMoney(item.startingFrom.final)}</span>
                    <span className="text-th-fg-sub">&apos;den başlayan</span>
                  </p>
                ) : item.startingFrom ? (
                  <p className="text-xs text-th-fg-sub">{formatMoney(item.startingFrom.final)}&apos;den başlayan</p>
                ) : null}
              </div>
            </Link>
            <button type="button" aria-haspopup="dialog" onClick={() => show(item)} className="m-2.5 mt-0 min-h-11 rounded-lg border border-th-border/40 py-1.5 text-xs font-semibold text-th-fg hover:bg-th-fg/5">Detaylar</button>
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
  const amenities: [typeof Wifi, boolean | null | undefined, string][] = [
    [CircleParking, service.has_parking, 'Otopark'],
    [Wifi, service.has_wifi, 'Wi-Fi'],
    [Coffee, service.has_tea_coffee, 'Çay/kahve'],
    [CreditCard, service.accepts_credit_card, 'Kredi kartı'],
  ]
  return (
    <Link href={`/servis-ara/${service.id}`} className={card + ' w-44 block hover:border-brand-500/40'}>
      <span className="relative block">
      <Photo src={service.image} className="w-full h-24 sm:h-auto sm:aspect-video" />
        {service.available === false && <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">Randevuya kapalı</span>}
      </span>
      <span className="block p-2.5 space-y-1">
        <span className="block font-semibold text-sm text-th-fg truncate">{service.name}</span>
        <SampleBadge show={service.ornekIsletme} />
        <span className="flex items-center gap-1 text-xs text-th-fg-sub min-w-0"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{service.district || '—'}</span></span>
        <span className="flex items-center justify-between gap-2">
          {/* Nearest list: the distance replaces the rating once it is known (as on mobile). */}
          {!(nearby && service.distance != null) && <Rating service={service} count={nearby} />}
          {service.distance != null && <span className="rounded-full bg-[#FFC507]/15 px-2 py-0.5 text-[11px] font-semibold text-th-fg">{distanceText(service.distance, service.byRoad)}</span>}
        </span>
        <span className="flex items-center gap-2 pt-0.5">
          {amenities.map(([Icon, on, label]) => <Icon key={label} aria-label={on ? label : undefined} aria-hidden={!on} className={'w-3.5 h-3.5 ' + (on ? 'text-brand-500' : 'text-th-fg-muted/40')} />)}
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
      <Header icon={<Heart className="w-5 h-5 fill-[#FF6B6B] text-[#FF6B6B]" />} title="Favori Servislerim" />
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
            <span className="w-9 h-9 rounded-full bg-brand-500 flex items-center justify-center"><Plus className="w-5 h-5 text-white" /></span>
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
      <Header icon={<MessageSquareText className="w-5 h-5 text-brand-500" />} title="Son Yorumlar" />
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
  { id: 1, color: '#4FC3F7', tip: 'Kışın yol tuzu alt aksamda birikir, düzenli yıkama şart!' },
  { id: 2, color: '#81C784', tip: 'Seramik kaplama 2 yıla kadar boya koruma sağlar.' },
  { id: 3, color: '#FFB74D', tip: 'Güneşli havalarda gölgede yıkama yapın, leke kalmasın.' },
  { id: 4, color: '#64B5F6', tip: 'Yağmur sonrası hemen yıkama yapın, asit izleri kalmasın.' },
  { id: 5, color: '#BA68C8', tip: 'Klima filtresi yılda bir değiştirilmeli, temiz hava için.' },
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
      <Header icon={<Lightbulb className="w-5 h-5 text-[#FFB800]" />} title="Hızlı İpuçları" />
      <div className={row + spread}>
        {tips.map((tip) => (
          <div key={tip.id} className={card + ' w-64 p-3 flex items-center gap-3'}>
            <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: tip.color + '26' }}><Lightbulb className="w-5 h-5" style={{ color: tip.color }} /></span>
            <p className="text-sm text-th-fg-sub line-clamp-2">{tip.tip}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
