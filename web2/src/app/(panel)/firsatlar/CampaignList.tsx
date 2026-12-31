'use client'
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react'
import Link from 'next/link'
import {
  IonCalendarOutline, IonChevronForward, IonFlame, IonFlameOutline, IonGridOutline, IonPricetagOutline, IonRefresh, IonSparklesOutline, MciSale, MciTagOffOutline, type LucideIcon,
} from '@/components/icons/mobil'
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
const CHIP_ICONS: Record<CampaignChip, LucideIcon> = { all: IonGridOutline, ending_soon: IonFlameOutline, highest_discount: IonPricetagOutline, newest: IonSparklesOutline }
// Phone Campaigns.tsx filter chip: 38 high, 10 radius, 12 type, 14 icon; the ::before adds 3px above and below, so the touch stays 44.
const chipBase = 'relative inline-flex shrink-0 items-center gap-[5px] lg:gap-1.5 min-h-[38px] lg:min-h-12 px-3 rounded-[10px] lg:rounded-xl border-[1.5px] text-xs lg:text-sm whitespace-nowrap before:absolute before:inset-x-0 before:-top-[3px] before:-bottom-[3px] before:content-[""] '
const chipOn = chipBase + 'bg-mobile-brand/20 border-mobile-brand font-semibold text-[#7A5D00] lg:text-amber-900 dark:text-amber-200'
const chipOff = chipBase + 'border-[#E8ECF0] bg-[#F8F9FB] font-medium text-th-fg-sub dark:border-th-border/40 dark:bg-transparent lg:border-th-border/40 lg:bg-transparent'
// Phone EmptyState of Campaigns.tsx: no box, centred in the tab. From lg the panel box of the web as before.
// 12rem: the titled bar, the chips and the page's bottom padding. The box fills the screen, so the state stands in the
// middle of the tab as in the app and the site's legal footer starts under the fold, not behind the bottom bar.
const emptyBox = 'flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center px-10 py-8 text-center lg:min-h-0 lg:block lg:p-5 '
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
      {/* Below lg the whole row scrolls sideways and Yenile is its last item, so it no longer cuts the third chip (the
          app's row has the chips alone). From lg the chips scroll and Yenile stays at the right, as before. */}
      <div className="flex items-center gap-2 max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-md:-mx-4 max-md:border-b max-md:border-[#F1F5F9] max-md:bg-white max-md:px-4 max-md:py-1.5 dark:max-md:border-th-border/20 dark:max-md:bg-th-bg">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none] max-lg:min-w-max max-lg:flex-none max-lg:overflow-visible">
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
          <IonRefresh size={20} aria-hidden/>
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
          <span aria-hidden className="mb-4 grid size-[72px] place-items-center rounded-full bg-[#FFF8E1] text-[#E6B006] dark:bg-amber-400/15 dark:text-amber-200 lg:hidden">
            <MciTagOffOutline size={32}/>
          </span>
          <strong className="block text-[17px] font-bold lg:text-base">{empty.title}</strong>
          <p className="mt-1.5 text-[13px] leading-[19px] text-th-fg-sub lg:mt-3 lg:text-base lg:leading-normal">{empty.subtitle}</p>
        </div>
      ) : (
        <div className="grid gap-2.5 lg:gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const image = mediaUrl(c.campaign_image)
            const percent = percentText(c)
            const soon = isEndingSoon(c.end_date)
            return (
              <Link className={panel + ' flex gap-3 !space-y-0 max-lg:!p-3 max-lg:!border-[#F1F5F9] max-lg:!shadow-[0_3px_10px_rgba(0,0,0,0.06)] dark:max-lg:!border-th-border/30 lg:p-5'} href={'/firsatlar/kampanya/' + c.id} key={c.id}>
                <div className="relative grid place-items-center size-[88px] lg:size-24 shrink-0 rounded-xl overflow-hidden bg-[#F1F5F9] dark:bg-th-fg/10 lg:bg-[#FBC300]/30 dark:lg:bg-[#FBC300]/30">
                  {image ? <img className="w-full h-full object-cover" src={image} alt="" loading="lazy" /> :
                    <MciSale aria-hidden className="size-7 text-[#CBD5E1] lg:size-9 lg:text-amber-900/60 dark:text-amber-200"/>}
                  {percent && (
                    <span className="absolute top-1.5 left-1.5 lg:top-1 lg:left-1 rounded-md bg-red-600 lg:bg-red-500 text-white text-[10px] leading-[14px] lg:text-sm font-extrabold px-1.5 py-0.5">{percent}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex gap-1.5 lg:gap-1 flex-wrap text-[10px] leading-[14px] lg:text-sm font-semibold">
                    {c.campaign_category && <span className="rounded-md bg-[#FBC300]/[0.13] px-2 py-0.5 text-[#7A5D00] dark:text-amber-200 lg:bg-[#FBC300]/20 lg:px-1.5 lg:text-inherit dark:lg:text-inherit">{c.campaign_category}</span>}
                    {soon && (
                      <span className="inline-flex items-center gap-[3px] lg:gap-1 rounded-md bg-red-500/[0.07] lg:bg-red-500/10 text-[#C81E1E] lg:text-red-600 dark:text-red-400 px-2 lg:px-1.5 py-0.5">
                        <IonFlame className="size-2.5 lg:size-3" aria-hidden/>Son Günler
                      </span>
                    )}
                  </div>
                  <strong className="block line-clamp-2 text-sm leading-[19px] lg:text-base lg:leading-normal">{c.title}</strong>
                  <p className="text-xs leading-4 !mt-0.5 lg:!mt-1 lg:text-base lg:leading-normal text-th-fg-sub truncate">{c.description}</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className={'inline-flex items-center gap-1 text-[11px] lg:text-sm ' + (soon ? 'font-semibold text-red-600 dark:text-red-400' : 'max-lg:font-medium text-th-fg-sub')}>
                      <IonCalendarOutline className="size-3 lg:size-3.5" aria-hidden/>{endLabel(c.end_date)}
                    </span>
                    <span aria-hidden className="grid size-[26px] lg:size-7 shrink-0 place-items-center rounded-full bg-mobile-brand/[0.1] lg:bg-mobile-brand/20 text-[#E6B006] lg:text-amber-900 dark:text-amber-200">
                      <IonChevronForward className="size-3.5 lg:size-4"/>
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
