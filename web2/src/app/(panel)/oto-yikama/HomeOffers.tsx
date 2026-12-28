'use client'
/* eslint-disable @next/next/no-img-element */
// Running car-wash campaigns of the wash home; shortcuts take the free places, all three when there is no campaign or the
// read fails. Always three cards of one height, so the sections below stay where the skeleton put them.
import { useState } from 'react'
import Link from 'next/link'
import { Car, ChevronRight, MapPin, MessageCircle, Tag } from '@/components/icons'
import { panel } from '@/lib/mobil'
import { useCampaigns } from '@/lib/useCampaigns'
import { endLabel, mediaUrl, percentText, sortCampaigns, type PlatformCampaign } from '@/lib/campaignRules'

const PLACES = 3
const SHORTCUTS = [
  { href: '/profilim/araclar', icon: Car, title: 'Aracını ekle', text: 'Plaka ve model bilgilerini kaydet' },
  { href: '/asistan', icon: MessageCircle, title: 'Asistana sor', text: 'Sorunu yaz ya da fotoğraf gönder' },
  { href: '/servis-ara?tip=car_wash', icon: MapPin, title: 'Servis bul', text: 'Oto yıkama işletmelerini listele' },
]
const card = panel + ' flex min-h-24 items-center !space-y-0 overflow-hidden !p-0 hover:brightness-105'
const iconBox = 'ml-4 size-6 shrink-0 text-th-fg icon-accent'

function CampaignCard({ campaign }: { campaign: PlatformCampaign }) {
  const [broken, setBroken] = useState(false)
  const image = mediaUrl(campaign.campaign_image)
  const percent = percentText(campaign)
  return (
    <Link href={'/firsatlar/kampanya/' + campaign.id} className={card}>
      {image && !broken ? (
        <span className="relative w-24 shrink-0 self-stretch md:w-20 lg:w-24">
          <img src={image} alt="" loading="lazy" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
        </span>
      ) : <Tag aria-hidden className={iconBox} />}
      <span className="min-w-0 flex-1 p-3">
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
        {!loading && <h2 className="font-display text-lg font-bold text-th-fg">{title}</h2>}
        {!loading && campaigns.length > PLACES && (
          <Link href="/firsatlar" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-500 hover:underline">
            Tümünü gör <ChevronRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      <div className="grid auto-rows-fr gap-3 md:grid-cols-3">
        {loading ? SHORTCUTS.map((item) => <div key={item.href} aria-hidden className="min-h-24 animate-pulse rounded-2xl bg-th-fg/5" />) : (
          <>
            {shown.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} />)}
            {SHORTCUTS.slice(0, PLACES - shown.length).map(({ href, icon: Icon, title, text }) => (
              <Link key={href} href={href} className={card}>
                <Icon aria-hidden className={iconBox} />
                <span className="min-w-0 flex-1 p-3">
                  <strong className="block text-sm text-th-fg">{title}</strong>
                  <span className="mt-0.5 line-clamp-2 text-xs text-th-fg-sub">{text}</span>
                </span>
              </Link>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
