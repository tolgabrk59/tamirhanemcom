'use client'
/* eslint-disable @next/next/no-img-element */
// Running car-wash campaigns of the wash home; shortcuts take the free places, all three when there is no campaign or the
// read fails. Always three cards of one height, so the sections below stay where the skeleton put them.
import { useState } from 'react'
import Link from 'next/link'
import { IonChevronForward, MciCarSide, MciMapMarkerRadius, MciRobotHappyOutline, MciSale } from '@/components/icons/mobil'
import { panel } from '@/lib/mobil'
import { useCampaigns } from '@/lib/useCampaigns'
import { endLabel, mediaUrl, percentText, sortCampaigns, type PlatformCampaign } from '@/lib/campaignRules'

const PLACES = 3
const SHORTCUTS = [
  { href: '/profilim/araclar', icon: MciCarSide, title: 'Aracını ekle', text: 'Plaka ve model bilgilerini kaydet' },
  { href: '/asistan', icon: MciRobotHappyOutline, title: 'Asistana sor', text: 'Sorunu yaz ya da fotoğraf gönder' },
  { href: '/servis-ara?tip=car_wash', icon: MciMapMarkerRadius, title: 'Servis bul', text: 'Oto yıkama işletmelerini listele' },
]
// Phone quickAccessCard: a small equal card, the icon above the short title, the text for the screen reader only, 88 high.
// The phone scroller is as high as one card (88px), so its room equals the skeleton's; the cards keep their height (h-).
// relative: the screen reader text stays inside its card, and so in the scroller, instead of widening the page.
const card = panel + ' relative max-md:scroll-ml-4 flex min-h-[88px] flex-col items-center justify-center gap-1.5 text-center !space-y-0 overflow-hidden !p-0 !px-1 !py-2 hover:brightness-105 md:min-h-24 md:flex-row md:justify-start md:gap-0 md:!p-0 md:text-left'
const iconBox = 'size-6 shrink-0 text-th-fg md:ml-4'
const textBox = 'min-w-0 flex-1 px-1 md:p-3'
const scroll = 'flex h-[88px] gap-3 overflow-x-auto snap-x -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:h-auto md:grid-cols-3 md:auto-rows-fr md:mx-0 md:px-0 md:snap-none md:overflow-visible'

function CampaignCard({ campaign }: { campaign: PlatformCampaign }) {
  const [broken, setBroken] = useState(false)
  const image = mediaUrl(campaign.campaign_image)
  const percent = percentText(campaign)
  return (
    <Link href={'/firsatlar/kampanya/' + campaign.id} className={card + ' h-[88px] w-64 shrink-0 snap-start max-md:!flex-row max-md:!justify-start max-md:!p-0 max-md:!text-left md:h-auto md:w-auto'}>
      {image && !broken ? (
        <span className="relative w-24 shrink-0 self-stretch md:w-20 lg:w-24">
          <img src={image} alt="" loading="lazy" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
        </span>
      ) : <MciSale aria-hidden className={iconBox + ' max-md:ml-3'} />}
      <span className={textBox}>
        <strong className="line-clamp-2 text-sm text-th-fg">{campaign.title}</strong>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-th-fg-sub">
          {percent && <span className="shrink-0 font-bold text-red-600 dark:text-red-400">{percent}<span className="sr-only"> indirim</span></span>}
          <span className="truncate">{endLabel(campaign.end_date)}</span>
        </span>
      </span>
    </Link>
  )
}

export default function HomeOffers() {
  const { campaigns, loading } = useCampaigns('/api/campaigns?tip=car_wash')
  const shown = sortCampaigns(campaigns, 'ending_soon').slice(0, PLACES)
  const title = shown.length ? 'Kampanyalar' : 'Kısayollar'
  return (
    <section aria-label={loading ? 'Kampanyalar yükleniyor' : title} aria-busy={loading} className="section-container mb-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        {!loading && <h2 className="font-display text-[17px] lg:text-lg font-bold text-th-fg">{title}</h2>}
        {!loading && campaigns.length > PLACES && (
          <Link href="/firsatlar" className="inline-flex min-h-11 items-center gap-1 lg:gap-0 text-[13px] lg:text-sm font-semibold text-[#8A6A00] dark:text-brand-500 lg:text-brand-500 hover:underline">
            Tümünü gör <IonChevronForward aria-hidden size={16} />
          </Link>
        )}
      </div>
      {/* Phone: with campaigns the row slides sideways (md:grid md:grid-cols-3 keeps the desktop grid); without them, or while reading, three equal cards. */}
      <div className={loading || !shown.length ? 'grid auto-rows-fr grid-cols-3 gap-2 md:grid-cols-3 md:gap-3' : scroll}>
        {loading ? SHORTCUTS.map((item) => <div key={item.href} aria-hidden className="h-[88px] w-full animate-pulse rounded-2xl bg-th-fg/5 md:h-auto md:min-h-24" />) : (
          <>
            {shown.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} />)}
            {SHORTCUTS.slice(0, PLACES - shown.length).map(({ href, icon: Icon, title, text }) => (
              <Link key={href} href={href} className={card + (shown.length ? ' h-[88px] w-40 shrink-0 snap-start md:h-auto md:w-auto' : '')}>
                <Icon aria-hidden className={iconBox} />
                <span className={textBox + ' max-md:flex-none'}>
                  <strong className="block text-xs leading-tight text-th-fg md:text-sm md:leading-5">{title}</strong>
                  <span className="sr-only md:not-sr-only md:mt-0.5 md:line-clamp-2 md:text-xs md:text-th-fg-sub">{text}</span>
                </span>
              </Link>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
