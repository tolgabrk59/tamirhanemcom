'use client'
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react'
import Link from 'next/link'
import { Tag } from 'lucide-react'
import { panel, mobileButton as btn } from '@/lib/mobil'
import { useServiceMode } from '@/components/ServiceMode'
import { serviceLabels, type ServiceMode } from '@/lib/serviceMode'
import { useCampaigns } from '@/lib/useCampaigns'
import {
  CAMPAIGN_CHIPS,
  CAMPAIGN_EMPTY,
  endLabel,
  isEndingSoon,
  mediaUrl,
  percentText,
  sortCampaigns,
  type CampaignChip,
} from '@/lib/campaignRules'

const chipOff = 'min-h-11 px-4 py-2 rounded-xl border border-th-border/40'

/** Mobile Fırsatlar tab (Campaigns.tsx). */
export default function CampaignList({accountId}:{accountId:number}) {
  const {enabled,type} = useServiceMode(accountId)
  if (!enabled) return <p role="status">Kampanyalar yükleniyor…</p>
  if (!type) return <p role="status">Şu anda açık hizmet yok.</p>
  return <CampaignFeed key={type} type={type}/>
}

function CampaignFeed({type}:{type:ServiceMode}) {
  const {campaigns, loading, error, refresh} = useCampaigns('/api/campaigns?tip='+type)
  const [chip, setChip] = useState<CampaignChip>('all')
  const shown = sortCampaigns(campaigns, chip)
  const empty = !campaigns.length ? CAMPAIGN_EMPTY.none : !shown.length ? CAMPAIGN_EMPTY.filtered : null
  return (
    <section className="space-y-3" aria-label="Tamirhanem Fırsatları">
      <div className="flex justify-between gap-2 items-center">
        <div>
          <h2 className="text-xl font-bold">Tamirhanem Fırsatları</h2>
          <p className="text-sm text-th-fg-sub">{serviceLabels[type]} · Kaçırılmayacak Kampanyalar</p>
        </div>
        <button type="button" className={chipOff} disabled={loading} onClick={refresh}>{error ? 'Tekrar dene' : 'Yenile'}</button>
      </div>
      <div className="flex gap-2 flex-wrap">
        {CAMPAIGN_CHIPS.map((c) => (
          <button className={chip === c.id ? btn : chipOff} key={c.id} aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {loading ? (
        <p role="status">Yükleniyor…</p>
      ) : error ? <p role="alert">{error}</p> : empty ? (
        <div className={panel + ' text-center'}>
          <strong className="block">{empty.title}</strong>
          <p className="text-sm text-th-fg-sub">{empty.subtitle}</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((c) => {
            const image = mediaUrl(c.campaign_image)
            const percent = percentText(c)
            return (
              <Link className={panel + ' flex gap-3 !space-y-0'} href={'/firsatlar/kampanya/' + c.id} key={c.id}>
                <div className="relative grid place-items-center w-24 h-24 shrink-0 rounded-xl overflow-hidden bg-[#FFC507]/30">
                  {image ? <img className="w-full h-full object-cover" src={image} alt="" loading="lazy" /> :
                    <Tag aria-hidden size={36} className="text-amber-900/60 dark:text-amber-200"/>}
                  {percent && (
                    <span className="absolute top-1 left-1 rounded-md bg-red-500 text-white text-xs font-extrabold px-1.5 py-0.5">{percent}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex gap-1 flex-wrap text-xs font-semibold">
                    {c.campaign_category && <span className="rounded-md bg-[#FFC507]/20 px-1.5 py-0.5">{c.campaign_category}</span>}
                    {isEndingSoon(c.end_date) && <span className="rounded-md bg-red-500/10 text-red-600 px-1.5 py-0.5">Son Günler</span>}
                  </div>
                  <strong className="block line-clamp-2">{c.title}</strong>
                  <p className="text-sm text-th-fg-sub truncate">{c.description}</p>
                  <p className="text-xs text-th-fg-sub">{endLabel(c.end_date)}</p>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
