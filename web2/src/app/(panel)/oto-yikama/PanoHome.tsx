'use client'
/* eslint-disable @next/next/no-img-element */
// Board sections of the wash home in the Pano layout (/oto-yikama): the service cards with their order switch, the
// "what shall we wash" tiles, the rights list and the further steps. The numbers and the links are the page's own
// (src/lib/homeRules.ts); this file only lays them out. The appointment band and the search stay in HomeCards.tsx.
import { useState } from 'react'
import Link from 'next/link'
import {
  IonChevronForward, MciAirConditioner, MciAutoFix, MciBacteriaOutline, MciCarLightHigh, MciCarOutline, MciCarSeat, MciCarSide, MciCarWash, MciChevronRight,
  MciCrosshairsGps, MciEngine, MciEvStation, MciGift, MciLayersOutline, MciMapMarker, MciNavigationVariant, MciRobotHappyOutline, MciShieldCar, MciShimmer, MciStar,
  MciTire, MciVacuumOutline, MciWindowShutter, type LucideIcon,
} from '@/components/icons/mobil'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import {
  ROUND_INFO, categoryStartingPrice, discountBadge, discountText, distanceText, happyWindow, ratingText,
  type Discounted, type HomeCategory, type HomeService, type Loyalty,
} from '@/lib/homeRules'
import type { RoundData } from './HomeCards'

// Phone sizes: every section adds the page's 16px itself, which the page box takes back (section-container). w-full: inside the
// board's columns a section is a flex item, and section-container's mx-auto would size it to its content (the sideways row).
const block = 'section-container w-full'
const card = 'rounded-2xl border border-th-border/30 bg-white shadow-[0_1px_2px_rgba(90,90,90,0.04),0_10px_28px_rgba(90,90,90,0.07)] dark:bg-th-bg dark:shadow-none'
const textLink = 'inline-flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-th-fg-sub hover:text-th-fg lg:gap-0 lg:text-sm'
const bookButton = 'inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#FBC300] px-4 text-[14px] font-bold text-[#5A5A5A] transition hover:brightness-95 active:scale-[0.98]'
const rowScroller = '-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-sm:scroll-ml-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3'
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  dis_yikama: MciCarWash, ic_temizlik: MciVacuumOutline, ic_dis_yikama: MciCarSide, detayli_temizlik: MciShimmer, motor_yikama: MciEngine,
  koltuk_yikama: MciCarSeat, tavan_doseme: MciWindowShutter, jant_temizligi: MciTire, far_parlatma: MciCarLightHigh, pasta_cila: MciAutoFix,
  seramik_kaplama: MciLayersOutline, boya_koruma: MciShieldCar, cam_filmi: MciCarOutline, koku_giderme: MciAirConditioner, antibakteriyel: MciBacteriaOutline,
}
// The six tiles of the board, in the order the catalog lists them; the rest stay behind "Tümü".
const TILES = 6

/** "300 ₺": a price on a card is read as a whole lira, as the businesses write them. */
const whole = (amount: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(amount) + ' ₺'

type Offer = { price?: number; active?: boolean }
/** The lowest active price of a business: the exterior wash of a car first, as the discounted cards do. */
function startingPrice(service: HomeService): { key: string; price: number } | null {
  for (const key of ['dis_yikama', 'ic_dis_yikama', 'ic_temizlik']) {
    const price = categoryStartingPrice([service], key)
    if (price !== null) return { key, price }
  }
  let best: { key: string; price: number } | null = null
  const rows = (service.pricing ?? {}) as Record<string, Record<string, Offer | undefined> | undefined>
  for (const [key, row] of Object.entries(rows)) {
    if (!row || typeof row !== 'object') continue
    for (const offer of Object.values(row)) {
      if (!offer || typeof offer.price !== 'number' || !(offer.price > 0) || offer.active === false) continue
      if (!best || offer.price < best.price) best = { key, price: offer.price }
    }
  }
  return best
}

function SectionHead({ title, href, children }: { title: string; href?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:mb-4">
      <h2 className="font-display text-[18px] font-bold tracking-tight text-th-fg lg:text-xl">{title}</h2>
      {children}
      {href && <Link href={href} className={textLink}>Tümünü gör <IonChevronForward size={16} aria-hidden /></Link>}
    </div>
  )
}

function SortButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={'min-h-9 rounded-full px-3 text-[12.5px] font-semibold transition-colors lg:min-h-10 lg:px-3.5 lg:text-[13px] ' + (on ? 'bg-[#FBC300] text-[#5A5A5A]' : 'text-th-fg-sub hover:text-th-fg')}>
      {children}
    </button>
  )
}

function ServiceCard({ service, deal }: { service: HomeService; deal?: Discounted }) {
  const start = startingPrice(service)
  const amenities = [
    [service.has_parking, 'Otopark'], [service.has_wifi, 'Wi-Fi'], [service.has_tea_coffee, 'Çay/kahve'], [service.accepts_credit_card, 'Kredi kartı'],
  ].filter(([on]) => on).map(([, label]) => label as string)
  const closed = service.available === false
  const page = '/servis-ara/' + service.id
  const badge = deal ? discountBadge(deal) : ''
  return (
    <article className={'flex flex-[0_0_82%] snap-start flex-col overflow-hidden sm:w-auto ' + card}>
      <Link href={page} className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBC300]">
        <span className="relative block">
          {service.image ? (
            <img src={service.image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <span className="flex aspect-[16/9] items-center justify-center bg-[#FBC300]/15 text-[#5A5A5A]/60 dark:bg-th-fg/5 dark:text-th-fg-muted"><MciCarWash size={40} aria-hidden /></span>
          )}
          {closed && <span className="absolute left-2 top-2 rounded-full bg-[#5A5A5A]/85 px-2 py-1 text-[10px] font-semibold text-white">Randevuya kapalı</span>}
        </span>
        <span className="block px-4 pb-1 pt-3">
          <span className="block truncate font-display text-[16px] font-semibold leading-tight text-th-fg">{service.name}</span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-th-fg-sub">
            <MciStar size={13} className="shrink-0 text-[#FBC300]" aria-hidden />
            <span className="font-semibold text-th-fg">{ratingText(service.rating, service.reviewCount)}</span>
            {service.reviewCount > 0 && <span className="truncate">· {service.reviewCount} yorum</span>}
            {service.distance != null && (
              <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FBC300]/20 px-2 py-0.5 text-[11.5px] font-bold text-th-fg">
                <MciNavigationVariant size={11} aria-hidden />{distanceText(service.distance, service.byRoad)}
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-th-fg-sub"><MciMapMarker size={13} className="shrink-0" aria-hidden />{service.district || '—'}</span>
          {start && (
            <span className="mt-2 block text-[13px] text-th-fg">
              {SERVICE_LABELS[start.key] || start.key} <strong className="font-display text-[15px] font-bold">{whole(start.price)}</strong>
            </span>
          )}
          {amenities.length > 0 && <span className="mt-1 block truncate text-[12px] text-th-fg-sub">{amenities.join(' · ')}</span>}
          {badge && <span className="mt-2 inline-flex max-w-full rounded-full bg-[#FBC300]/20 px-2.5 py-1 text-[11.5px] font-bold text-th-fg"><span className="truncate">{badge}</span></span>}
        </span>
      </Link>
      <span className="mt-auto block px-4 pb-4 pt-1">
        {closed ? (
          <Link href={page} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-[1.5px] border-th-border/40 px-4 text-[14px] font-bold text-th-fg hover:bg-th-fg/5">Servisi gör</Link>
        ) : (
          <Link href={'/randevu?serviceId=' + service.id + (start ? '&hizmet=' + start.key : '')} className={bookButton}>Randevu al</Link>
        )}
      </span>
    </article>
  )
}
/** "Servisler": the nearest businesses, or the best rated ones at the switch; each card books that business. */
export function PanoServices({ nearest, topRated, deals, located, onLocate }: {
  nearest: HomeService[]; topRated: HomeService[]; deals: Discounted[]; located: boolean; onLocate: () => void
}) {
  const [order, setOrder] = useState<'nearest' | 'top'>('nearest')
  if (!nearest.length) return null
  const top = order === 'top' && topRated.length > 0
  const list = top ? topRated : nearest
  return (
    <section className={block} aria-label="Servisler">
      <SectionHead title="Servisler">
        <div role="group" aria-label="Sıralama" className="inline-flex rounded-full border border-th-border/30 bg-th-bg p-0.5">
          <SortButton on={!top} onClick={() => setOrder('nearest')}>En yakın</SortButton>
          {topRated.length > 0 && <SortButton on={top} onClick={() => setOrder('top')}>En beğenilen</SortButton>}
        </div>
      </SectionHead>
      <div className={rowScroller}>
        {list.map((service) => <ServiceCard key={service.id} service={service} deal={deals.find((item) => item.id === service.id)} />)}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {!located && !top && (
          <button type="button" onClick={onLocate}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-th-border/40 px-3.5 text-[13px] font-semibold text-th-fg hover:bg-th-fg/5">
            <MciCrosshairsGps size={16} aria-hidden />Konumumu kullan
          </button>
        )}
        <Link href={top ? '/servis-ara?tip=car_wash&sirala=puan' : '/servis-ara?tip=car_wash&sirala=yakinlik'} className={textLink + ' ml-auto'}>
          Tüm servisleri gör <IonChevronForward size={16} aria-hidden />
        </Link>
      </div>
    </section>
  )
}

/** "Ne yıkatmak istersin?": the wash types with the lowest listed price. */
export function PanoTypes({ categories }: { categories: HomeCategory[] }) {
  if (!categories.length) return null
  return (
    <section className={block} aria-label="Yıkama türleri">
      <SectionHead title="Ne yıkatmak istersin?" href="/servis-ara?tip=car_wash" />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3">
        {categories.slice(0, TILES).map((category) => {
          const Icon = CATEGORY_ICONS[category.key] || MciCarWash
          return (
            <Link key={category.id} href={'/servis-ara?tip=car_wash&hizmet=' + category.key}
              className={'grid min-h-[72px] grid-cols-[40px_minmax(0,1fr)] items-center gap-2 px-3 py-3 transition-shadow hover:shadow-[0_0_0_2px_#FBC300,inset_0_0_0_1px_#FBC300] lg:grid-cols-[44px_minmax(0,1fr)] lg:gap-2.5 lg:px-3.5 ' + card}>
              <span className="grid size-10 place-items-center rounded-xl bg-[#FBC300]/20 text-[#5A5A5A] dark:bg-white lg:size-11">
                {category.icon ? <img src={category.icon} alt="" loading="lazy" className="size-[30px] object-contain" /> : <Icon size={24} aria-hidden />}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 block text-[13.5px] font-semibold leading-tight text-th-fg lg:text-sm">{category.name}</span>
                <span className="block text-[12.5px] font-semibold text-th-fg-sub">{category.startingPrice !== null ? whole(category.startingPrice) + "'den" : 'Fiyat sorulur'}</span>
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

const rowBox = 'flex min-h-[62px] items-center gap-3 px-4 py-3'
const rowText = 'min-w-0 flex-1'
const rowLead = 'block text-[14px] font-semibold leading-tight text-th-fg'
const big = 'not-italic font-display text-[20px] font-extrabold tracking-tight text-th-fg'
const rowSub = 'mt-0.5 block text-[12.5px] text-th-fg-sub'
const divider = '[&>*+*]:border-t [&>*+*]:border-th-border/15'

/** "Hakların": the gift washes earned or on their way, then one campaign of every kind; all lead to where they are used. */
export function PanoRights({ loyalty, rounds }: { loyalty: Loyalty | null; rounds: RoundData[] }) {
  const campaigns = Object.keys(ROUND_INFO).flatMap((type) => {
    const campaign = rounds.find((round) => round.type === type)?.campaigns[0]
    return campaign ? [campaign] : []
  })
  if (!loyalty && !campaigns.length) return null
  return (
    <section className={block} aria-label="Hakların">
      <SectionHead title="Hakların" href="/firsatlar" />
      <ul className={'overflow-hidden ' + card + ' ' + divider}>
        {loyalty && (loyalty.hasReward ? (
          <li className={rowBox}>
            <span className={rowText}>
              <span className={rowLead}><em className={big}>{loyalty.availableRewards}</em> hediye yıkaman var</span>
              <span className={rowSub}>Randevu kurarken kullan</span>
            </span>
            <Link href="/randevu?hediye=1" className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-[#FBC300] px-4 text-[13px] font-bold text-[#5A5A5A] hover:brightness-95">Kullan</Link>
          </li>
        ) : (
          <li className={rowBox}>
            <Link href="/firsatlar" className={rowText}>
              <span className={rowLead}>Hediyeye <em className={big}>{loyalty.washesUntilReward}</em> yıkama</span>
              <span className={rowSub}>{loyalty.currentWashes}/{loyalty.targetWashes} tamamlandı</span>
              <span aria-hidden className="mt-1.5 block h-1.5 w-28 overflow-hidden rounded-full bg-th-fg/10">
                <span className="block h-full rounded-full bg-[#FBC300]" style={{ width: Math.min(100, Math.max(0, loyalty.progress)) + '%' }} />
              </span>
            </Link>
            <MciGift size={20} className="shrink-0 text-[#FBC300]" aria-hidden />
          </li>
        ))}
        {campaigns.map((campaign) => {
          const kind = ROUND_INFO[campaign.campaignType]?.subtitle || 'Kampanya'
          const window = happyWindow(campaign)
          const detail = campaign.loyaltyWashCount ? campaign.loyaltyWashCount + '. yıkamada' : window || ''
          return (
            <li key={campaign.id} className={rowBox}>
              <Link href={'/firsatlar/kampanya/' + campaign.id} className={rowText}>
                <span className={rowLead}><em className={big}>{discountText(campaign)}</em> {kind.toLocaleLowerCase('tr')}</span>
                <span className={rowSub}>{[campaign.serviceName, detail].filter(Boolean).join(' · ')}</span>
              </Link>
              <MciChevronRight size={18} className="shrink-0 text-th-fg-muted" aria-hidden />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const FURTHER: { href: string; icon: LucideIcon; title: string; text: string }[] = [
  { href: '/asistan', icon: MciRobotHappyOutline, title: 'Asistana sor', text: 'Sorunu yaz ya da fotoğraf gönder' },
  { href: '/profilim/araclar', icon: MciCarSide, title: 'Aracını ekle', text: 'Plaka ve model bilgilerini kaydet' },
  { href: '/sarj-istasyonlari', icon: MciEvStation, title: 'Şarj istasyonları', text: 'Yakındaki istasyonları gör' },
]

/** "Daha fazla": three ways on from the board, each one line. */
export function PanoMore() {
  return (
    <section className={block} aria-label="Daha fazla">
      <SectionHead title="Daha fazla" />
      <ul className={'overflow-hidden ' + card + ' ' + divider}>
        {FURTHER.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="grid min-h-14 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-1 hover:bg-th-fg/5">
              <Icon size={20} className="text-th-fg-sub" aria-hidden />
              <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[14px] font-semibold text-th-fg">{title}</span>
                <span className="truncate text-[12px] text-th-fg-sub">{text}</span>
              </span>
              <MciChevronRight size={18} className="text-th-fg-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
