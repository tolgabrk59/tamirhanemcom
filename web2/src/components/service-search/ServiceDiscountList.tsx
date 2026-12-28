'use client'
import { useEffect, useState } from 'react'
import { IonPricetag } from '@/components/icons/mobil'
import { api, panel } from '@/lib/mobil'
import { formatMoney } from '@/lib/homeRules'
import { cn } from '@/lib/utils'
import { longDate } from '@/lib/campaignRules'

export type ServiceDiscount = {
  id: number
  title: string
  description: string
  category: string | null
  discountType: 'percentage' | 'fixed_amount'
  discountValue: number
  originalPrice: number | null
  startDate: string
  endDate: string
}

function netPrice(row: ServiceDiscount) {
  if (!(row.originalPrice && row.originalPrice > 0)) return null
  const value = row.discountType === 'percentage' ? row.originalPrice * (1 - row.discountValue / 100) : row.originalPrice - row.discountValue
  return Math.max(0, Math.round(value * 100) / 100)
}

/** "İndirimler": the non-wash discounts of one business (service-discounts/service/:id, a public read).
 *  Until the list is known and non-empty nothing is drawn: an unknown endpoint never leaves an empty section. */
export default function ServiceDiscountList({ id, className = '' }: { id: number; className?: string }) {
  const [rows, setRows] = useState<ServiceDiscount[]>([])
  useEffect(() => {
    let active = true
    setRows([])
    api('service-discounts/service/' + id, 'GET', undefined, '')
      .then(res => { if (active && Array.isArray(res?.data)) setRows(res.data) })
      .catch(() => {})
    return () => { active = false }
  }, [id])
  if (!rows.length) return null
  return <section aria-label="İndirimler" className={cn(panel, className)}>
    <h2 className="mb-3 text-base font-bold text-th-fg">İndirimler</h2>
    <ul className="grid gap-2 md:grid-cols-2">
      {rows.map(row => {
        const price = netPrice(row)
        return <li key={row.id} className="space-y-2 rounded-2xl border border-th-border/20 bg-th-bg p-3 max-lg:border-0 max-lg:bg-white max-lg:p-4 max-lg:shadow-[0_6px_16px_rgba(90,90,90,0.08)] dark:max-lg:border dark:max-lg:bg-th-bg">
          <p className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-xs font-bold text-white">
            <IonPricetag size={10} aria-hidden />{row.discountType === 'percentage' ? '%' + row.discountValue + ' indirim' : formatMoney(row.discountValue) + ' indirim'}
          </p>
          <h3 className="font-semibold break-words text-th-fg">{row.title}</h3>
          {(row.category || price !== null || row.endDate) && <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-th-fg-sub">
            {row.category && <span>{row.category}</span>}
            {price !== null && <span><s>{formatMoney(row.originalPrice)}</s> → <strong className="text-emerald-700 dark:text-emerald-400">{formatMoney(price)}</strong></span>}
            {row.endDate && <span>{row.startDate && longDate(row.startDate) + ' – '}<span className="sr-only">son gün </span>{longDate(row.endDate)}</span>}
          </p>}
          {row.description && <p className="line-clamp-2 break-words text-sm text-th-fg-sub">{row.description}</p>}
        </li>
      })}
    </ul>
  </section>
}
