'use client'

import { Check, Plus, Tag } from '@/components/icons'
import { SERVICE_LABELS, conflictsWithSelection } from '@/lib/washCatalog'
import { formatMoney } from '@/lib/homeRules'
import type { detailPrices } from '@/lib/serviceAvailability'

export type PriceRow = ReturnType<typeof detailPrices>[number]

/** "%20 indirim", "50,00 ₺ indirim" for a fixed amount, "3 indirim" for several offers. */
function discountText({ offers }: PriceRow) {
  if (offers.length > 1) return offers.length + ' indirim'
  const { discountType, discountValue } = offers[0].campaign
  return (discountType === 'percentage' ? '%' + discountValue : formatMoney(discountValue)) + ' indirim'
}

// The wash price list of mobile service-detail. The list is always readable; choosing needs a bookable business.
export default function ServiceChoices({ rows, choices, bookable, onChange, onDiscounts }: {
  rows:PriceRow[]; choices:string[]; bookable:boolean
  onChange:(keys:string[])=>void; onDiscounts:(key:string)=>void
}) {
  const selected=choices.filter(key=>rows.some(row=>row.key===key))
  if (!rows.length) return null
  return <section aria-label="Hizmet seçimi">
    <h2 className="mb-3 text-base font-bold text-th-fg">Oto Yıkama Fiyat Listesi</h2>
    <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-1">
      {rows.map(row=>{
        const name=SERVICE_LABELS[row.key] || row.key
        const active=bookable && selected.includes(row.key)
        const conflict=bookable && !active && conflictsWithSelection(row.key,selected)
        return <li key={row.key} className={'flex items-center gap-3 rounded-2xl border bg-th-bg p-3 '+(active?'border-mobile-brand':'border-th-border/20')}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-th-fg break-words">{name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-th-fg-sub">
              {row.duration>0 && <span>{row.duration} dk</span>}
              {row.offers.length>0 && <button type="button" aria-haspopup="dialog" aria-label={name+': '+discountText(row)} onClick={()=>onDiscounts(row.key)}
                className="relative inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-xs font-bold text-white after:absolute after:-inset-2">
                <Tag size={11} aria-hidden/>{discountText(row)}
              </button>}
            </div>
            {conflict && <p className="mt-1 text-xs text-th-fg-sub">Seçili hizmetle birleştirilemez</p>}
          </div>
          <div className="shrink-0 text-right">
            {row.best<row.price && <s className="block text-xs text-th-fg-sub">{formatMoney(row.price)}</s>}
            <strong className={'block text-sm '+(row.best<row.price?'text-emerald-700 dark:text-emerald-400':'text-th-fg')}>{formatMoney(row.best)}</strong>
            <span className="text-[10px] text-th-fg-sub">KDV Dahil</span>
          </div>
          {bookable && <button type="button" aria-label={name} aria-pressed={active} disabled={conflict}
            onClick={()=>onChange(active ? selected.filter(key=>key!==row.key) : [...selected,row.key])}
            className={'grid size-11 shrink-0 place-items-center rounded-full border-2 disabled:opacity-40 '+(active?'border-emerald-600 bg-emerald-600 text-white':'border-mobile-brand bg-mobile-brand/15 text-th-fg')}>
            {active?<Check size={20} aria-hidden/>:<Plus size={20} aria-hidden/>}
          </button>}
        </li>
      })}
    </ul>
    <p className="mt-3 text-xs text-th-fg-sub">* Fiyatlar otomobil tipi için geçerlidir. SUV, Pickup ve Minibüs için fiyatlar farklılık gösterebilir.</p>
    {rows.some(row=>row.best<row.price) && <p className="mt-1 text-xs text-th-fg-sub">Kampanya uygunluğu ve kesin tutar randevu sırasında belirlenir.</p>}
  </section>
}
