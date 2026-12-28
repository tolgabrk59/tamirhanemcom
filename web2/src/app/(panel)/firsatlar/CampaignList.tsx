'use client'
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react'
import Link from 'next/link'
import { CalendarDays, ChevronRight, Clock, Flame, LayoutGrid, RotateCw, Tag, type LucideIcon } from '@/components/icons'
import { panel, mobileButton as btn } from '@/lib/mobil'
import type { ServiceMode } from '@/lib/serviceMode'
import { useCampaigns } from '@/lib/useCampaigns'
import { Loader } from '@/components/shared/Loader'
import {
  CAMPAIGN_CHIPS,
  CAMPAIGN_EMPTY,
  DISCOUNT_EMPTY,
  endLabel,
  isEndingSoon,
  mediaUrl,
  percentText,
  sortCampaigns,
  type CampaignChip,
} from '@/lib/campaignRules'

// Label and icon pairs of mobile Campaigns.tsx:364-369.
const CHIP_ICONS: Record<CampaignChip, LucideIcon> = { all: LayoutGrid, ending_soon: Flame, highest_discount: Tag, newest: Clock }
// Phone Campaigns.tsx filter chip: 38 high, 10 radius, 12 type, 14 icon; the ::before adds 3px above and below, so the touch stays 44.
const chipBase = 'relative inline-flex shrink-0 items-center gap-[5px] lg:gap-1.5 min-h-[38px] lg:min-h-12 px-3 rounded-[10px] lg:rounded-xl border-[1.5px] text-xs lg:text-sm whitespace-nowrap before:absolute before:inset-x-0 before:-top-[3px] before:-bottom-[3px] before:content-[""] '
const chipOn = chipBase + 'bg-mobile-brand/20 border-mobile-brand font-semibold text-amber-900 dark:text-amber-200'
const chipOff = chipBase + 'border-th-border/40 font-medium text-th-fg-sub'
// Phone EmptyState of Campaigns.tsx: no box, centred in the tab. From lg the panel box of the web as before.
const emptyBox = 'flex min-h-[calc(100dvh-19rem)] flex-col items-center justify-center px-10 py-8 text-center lg:min-h-0 lg:block lg:p-5 '
  + 'lg:rounded-2xl lg:border lg:border-mobile-line lg:bg-white lg:shadow-[0_8px_24px_rgba(90,90,90,0.06)] dark:lg:border-th-border/30 dark:lg:bg-th-bg'

/** Mobile Fırsatlar tab (Campaigns.tsx). */
// `type` is the stored business type (useStoredServiceType); no feed is requested until it is read.
export default function CampaignList({type}:{type:ServiceMode|undefined}) {
  if (!type) return <Loader label="Kampanyalar yükleniyor…" className="flex justify-center p-4" />
  return <CampaignFeed key={type} type={type}/>
}

function CampaignFeed({type}:{type:ServiceMode}) {
  const {campaigns, loading, error, refresh} = useCampaigns('/api/campaigns?tip='+type)
  const [chip, setChip] = useState<CampaignChip>('all')
  // Like mobile Campaigns.tsx: the feed follows the stored business type only, never the service flags.
  const shown = sortCampaigns(campaigns, chip)
  const empty = !campaigns.length ? CAMPAIGN_EMPTY.none : !shown.length ? CAMPAIGN_EMPTY.filtered : null
  return (
    <section className="space-y-3" aria-label="Tamirhanem Fırsatları">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
          {CAMPAIGN_CHIPS.map((c) => {
            const Icon = CHIP_ICONS[c.id]
            return (
              <button type="button" className={chip === c.id ? chipOn : chipOff} key={c.id} aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
                <Icon size={14} aria-hidden className="lg:w-4 lg:h-4"/>{c.label}
              </button>
            )
          })}
        </div>
        <button type="button" aria-label="Yenile" title="Yenile" disabled={loading} onClick={refresh}
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-th-border/40 disabled:opacity-50">
          <RotateCw size={18} aria-hidden/>
        </button>
      </div>
      {loading ? (
        <Loader label="Yükleniyor…" className="flex justify-center" />
      ) : error ? (
        <div className={panel + ' text-center lg:p-5'} role="alert">
          <strong className="block">{DISCOUNT_EMPTY.errorTitle}</strong>
          <p className="text-sm lg:text-base text-th-fg-sub">{error}</p>
          <button type="button" className={btn} onClick={refresh}>Tekrar dene</button>
        </div>
      ) : empty ? (
        <div className={emptyBox}>
          {/* A struck tag (the app's tag-offoutline): the Solar tag with a slash over it. */}
          <span aria-hidden className="mb-4 grid size-[72px] place-items-center rounded-full bg-[#FFF8E1] text-amber-900 dark:bg-amber-400/15 dark:text-amber-200 lg:hidden">
            <span className="relative block"><Tag size={32}/><span className="absolute left-1/2 top-1/2 h-[2px] w-[42px] -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-current"/></span>
          </span>
          <strong className="block text-[17px] font-bold lg:text-base">{empty.title}</strong>
          <p className="mt-1.5 text-[13px] leading-[19px] text-th-fg-sub lg:mt-3 lg:text-base lg:leading-normal">{empty.subtitle}</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const image = mediaUrl(c.campaign_image)
            const percent = percentText(c)
            const soon = isEndingSoon(c.end_date)
            return (
              <Link className={panel + ' flex gap-3 !space-y-0 lg:p-5'} href={'/firsatlar/kampanya/' + c.id} key={c.id}>
                <div className="relative grid place-items-center w-24 h-24 shrink-0 rounded-xl overflow-hidden bg-[#FFC507]/30">
                  {image ? <img className="w-full h-full object-cover" src={image} alt="" loading="lazy" /> :
                    <Tag aria-hidden size={36} className="text-amber-900/60 dark:text-amber-200"/>}
                  {percent && (
                    <span className="absolute top-1 left-1 rounded-md bg-red-500 text-white text-xs lg:text-sm font-extrabold px-1.5 py-0.5">{percent}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex gap-1 flex-wrap text-xs lg:text-sm font-semibold">
                    {c.campaign_category && <span className="rounded-md bg-[#FFC507]/20 px-1.5 py-0.5">{c.campaign_category}</span>}
                    {soon && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 px-1.5 py-0.5">
                        <Flame size={12} aria-hidden/>Son Günler
                      </span>
                    )}
                  </div>
                  <strong className="block line-clamp-2">{c.title}</strong>
                  <p className="text-sm lg:text-base text-th-fg-sub truncate">{c.description}</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className={'inline-flex items-center gap-1 text-xs lg:text-sm ' + (soon ? 'font-semibold text-red-600 dark:text-red-400' : 'text-th-fg-sub')}>
                      <CalendarDays size={14} aria-hidden/>{endLabel(c.end_date)}
                    </span>
                    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-mobile-brand/20 text-amber-900 dark:text-amber-200">
                      <ChevronRight size={16}/>
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
