'use client'

import { IonAdd, IonCheckmark, IonPricetag } from '@/components/icons/mobil'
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
    {/* Below lg one framed list with row lines (service-detail.tsx priceListContainer). */}
    <ul className="grid gap-2 lg:grid-cols-1 max-lg:gap-0 max-lg:divide-y max-lg:divide-slate-400/20 max-lg:overflow-hidden max-lg:rounded-xl max-lg:border max-lg:border-slate-400/20 max-lg:bg-white dark:max-lg:bg-th-bg">
      {rows.map(row=>{
        const name=SERVICE_LABELS[row.key] || row.key
        const active=bookable && selected.includes(row.key)
        const conflict=bookable && !active && conflictsWithSelection(row.key,selected)
        return <li key={row.key} className={'flex items-center gap-3 rounded-2xl border bg-th-bg p-3 max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:px-4 max-lg:py-3.5 '+(active?'border-mobile-brand max-lg:!border-l-[3px] max-lg:!border-l-mobile-brand max-lg:!bg-[#FBC300]/10':'border-th-border/20')}>
          <div className="min-w-0 flex-1">
            <p className={'font-semibold text-th-fg break-words max-lg:text-[15px] '+(active?'':'max-lg:font-medium')}>{name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-th-fg-sub max-lg:text-xs">
              {row.duration>0 && <span>{row.duration} dk</span>}
              {row.offers.length>0 && <button type="button" aria-haspopup="dialog" aria-label={name+': '+discountText(row)} onClick={()=>onDiscounts(row.key)}
                className="relative inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-xs font-bold text-white after:absolute after:-inset-2 max-lg:gap-[3px] max-lg:px-[7px] max-lg:py-0.5 max-lg:text-[10px] max-lg:after:-inset-3">
                <IonPricetag size={10} aria-hidden/>{discountText(row)}
              </button>}
            </div>
            {conflict && <p className="mt-1 text-xs text-th-fg-sub">Seçili hizmetle birleştirilemez</p>}
          </div>
          <div className="shrink-0 text-right">
            {row.best<row.price && <s className="block text-xs text-th-fg-sub max-lg:text-[13px] max-lg:font-medium">{formatMoney(row.price)}</s>}
            <strong className={'block text-sm max-lg:text-base '+(row.best<row.price?'text-emerald-700 dark:text-emerald-400':'text-th-fg max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand')}>{formatMoney(row.best)}</strong>
            <span className="text-[10px] text-th-fg-sub">KDV Dahil</span>
          </div>
          {bookable && <button type="button" aria-label={name} aria-pressed={active} disabled={conflict}
            onClick={()=>onChange(active ? selected.filter(key=>key!==row.key) : [...selected,row.key])}
            className={'grid size-11 shrink-0 place-items-center rounded-full border-2 disabled:opacity-40 max-lg:relative max-lg:size-9 max-lg:border-[1.5px] max-lg:after:absolute max-lg:after:-inset-[5px] max-lg:after:rounded-full '+(active?'border-emerald-600 bg-emerald-600 text-white':'border-mobile-brand bg-mobile-brand/15 text-th-fg max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand')}>
            {active?<IonCheckmark size={20} aria-hidden/>:<IonAdd size={22} aria-hidden/>}
          </button>}
        </li>
      })}
    </ul>
    <p className="mt-3 text-xs text-th-fg-sub max-lg:mt-2 max-lg:px-1 max-lg:text-[11px] max-lg:italic">* Fiyatlar otomobil tipi için geçerlidir. SUV, Pickup ve Minibüs için fiyatlar farklılık gösterebilir.</p>
    {rows.some(row=>row.best<row.price) && <p className="mt-1 text-xs text-th-fg-sub max-lg:px-1 max-lg:text-[11px] max-lg:italic">Kampanya uygunluğu ve kesin tutar randevu sırasında belirlenir.</p>}
  </section>
}
