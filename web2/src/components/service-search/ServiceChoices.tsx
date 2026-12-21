'use client'

import { BookingLink } from '@/components/service-search/BookingAccess'
import { Check, Plus } from 'lucide-react'
import { SERVICE_LABELS, conflictsWithSelection } from '@/lib/washCatalog'
import { formatMoney } from '@/lib/homeRules'
import {
  detailPrices, detailTotal, isUserEligibleForCampaign,
  type CampaignPayload, type DetailPricing, type UserCampaignContext,
} from '@/lib/serviceAvailability'

export default function ServiceChoices({ id, pricing, campaigns, context, choices, onChange, onCampaign }: {
  id:number; pricing:DetailPricing; campaigns:CampaignPayload[]; context:UserCampaignContext|null
  choices:string[]; onChange:(keys:string[])=>void; onCampaign:(campaign:CampaignPayload)=>void
}) {
  const rows=detailPrices(pricing,campaigns)
  const selected=choices.filter(key=>rows.some(row=>row.key===key))
  const total=detailTotal(rows,selected)
  if (!rows.length) return null
  return <section className="rounded-2xl border border-th-border/20 bg-th-bg p-4 sm:p-6" aria-label="Hizmet seçimi">
    <h2 className="text-lg font-bold">Hizmet seçimi</h2>
    <p className="text-sm text-th-fg-sub">Otomobil fiyatları · KDV dahil</p>
    <div className="mt-3 divide-y divide-th-border/15">
      {rows.map(row=>{
        const name=SERVICE_LABELS[row.key] || row.key
        const active=selected.includes(row.key)
        return <div className="py-2" key={row.key}>
          <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
            aria-label={name} aria-pressed={active}
            disabled={!active && conflictsWithSelection(row.key,selected)}
            onClick={()=>onChange(active ? selected.filter(k=>k!==row.key) : [...selected,row.key])}>
            <span className="min-w-0 flex-1"><strong className="block">{name}</strong>
              <span className="text-sm text-th-fg-sub">{row.duration} dk
                {!active && conflictsWithSelection(row.key,selected) && ' · Seçili hizmetle birleştirilemez'}
              </span></span>
            <span className="text-right text-sm font-semibold">
              {row.best < row.price && <s className="block text-xs font-normal text-th-fg-sub">{formatMoney(row.price)}</s>}
              {formatMoney(row.best)}
            </span>
            <span className={'grid size-9 shrink-0 place-items-center rounded-xl '+(active?'bg-[#FFC507] text-slate-900':'bg-th-overlay/5')}>
              {active?<Check size={17}/>:<Plus size={17}/>}
            </span>
          </button>
          {row.offers.length>0 && <details>
            <summary className="cursor-pointer py-2 text-sm font-semibold text-amber-800 dark:text-amber-400">{row.offers.length} kampanya · Fiyat ve koşullar</summary>
            {row.offers.map(({campaign,amount})=>{
              const eligibility=isUserEligibleForCampaign(campaign,id,context)
              return <div className="mb-2 space-y-2 rounded-xl bg-th-overlay/5 p-3 text-sm" key={campaign.id}>
                <strong>{campaign.title}</strong>
                <p>{formatMoney(amount)} · {formatMoney(row.price-amount)} tasarruf</p>
                {campaign.description && <p>{campaign.description}</p>}
                {campaign.terms && <p className="whitespace-pre-wrap break-words">{campaign.terms}</p>}
                {eligibility.reason && <p>{eligibility.reason}</p>}
                <button type="button" className="min-h-11 font-bold underline disabled:opacity-50" disabled={!eligibility.eligible}
                  onClick={()=>onCampaign(campaign)}>Kampanyayla randevu al</button>
              </div>
            })}
          </details>}
        </div>
      })}
    </div>
    {total.count>0 && <div className="space-y-3 border-t border-th-border/20 pt-4">
      <p role="status" className="font-bold">{total.count} hizmet · {total.duration} dk · {formatMoney(total.price)}</p>
      {total.best<total.price && <p className="text-sm text-th-fg-sub">
        Hizmet başına en düşük fiyatların toplamı {formatMoney(total.best)}. Kampanya uygunluğu ve kesin tutar randevu sırasında belirlenir.
      </p>}
      <BookingLink className="btn-gold flex justify-center rounded-xl py-3" href={'/randevu?serviceId='+id+'&hizmet='+encodeURIComponent(selected.join(','))}>Seçilenlerle devam et</BookingLink>
    </div>}
  </section>
}
