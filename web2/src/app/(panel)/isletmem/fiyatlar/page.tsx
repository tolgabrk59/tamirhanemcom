'use client'

import { useState } from 'react'
import {
  Armchair, BriefcaseMedical, Car, Check, ChevronDown, CircleDot, CirclePlus, Clock, Cog, Copy, Droplet, Droplets, Flashlight, Info, Layers, Leaf, Palette, PanelTop,
  ShieldCheck, Sparkles, Wand2, type LucideIcon,
} from 'lucide-react'
import BottomSheet from '@/components/panel/BottomSheet'
import { amountInput, amountText, editedPricing, parseAmount, pricingForAll, pricingWithout, type Pricing } from '@/lib/businessRules'
import { formatMoney } from '@/lib/homeRules'
import { field, panel } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { BusinessPage, ServiceGate, useBusiness, useRouteData } from '../BusinessProvider'

const VEHICLES = [['otomobil', 'Otomobil', '🚗'], ['suv', 'SUV', '🚘'], ['minibus', 'Minibüs', '🚐'], ['pickup', 'Pickup', '🛻']] as const
const TYPES = VEHICLES.map(([type]) => type)
const ICONS: Record<string, LucideIcon> = {
  dis_yikama: Droplet, ic_temizlik: Car, ic_dis_yikama: Droplets, detayli_temizlik: Sparkles, motor_yikama: Cog, koltuk_yikama: Armchair, tavan_doseme: Layers,
  jant_temizligi: CircleDot, far_parlatma: Flashlight, pasta_cila: Wand2, seramik_kaplama: ShieldCheck, boya_koruma: Palette, cam_filmi: PanelTop,
  koku_giderme: Leaf, antibakteriyel: BriefcaseMedical,
}
const changed = (set: Set<string>, key: string, add: boolean) => {
  const next = new Set(set)
  if (add) next.add(key)
  else next.delete(key)
  return next
}
type Edit = { key: string; type: string; vehicle: string; emoji: string; price: string; duration: string }

export default function Prices() {
  useRouteData()
  const { s, service, serviceState, busy, notice, say, save } = useBusiness()
  /** Chosen on this visit; the rest of the selection comes from the saved prices. */
  const [added, setAdded] = useState(new Set<string>())
  const [expanded, setExpanded] = useState(new Set<string>())
  const [edit, setEdit] = useState<Edit | null>(null)
  const [failed, setFailed] = useState(false)
  /** The typed price is not an amount: said in the window, nothing is sent. */
  const [problem, setProblem] = useState('')
  const current = service?.car_wash_pricing
  const priced = (key: string) => TYPES.filter(type => Number(current?.[key]?.[type]?.price) > 0).length
  const isSelected = (key: string) => added.has(key) || priced(key) > 0 || TYPES.some(type => current?.[key]?.[type]?.active)
  const count = Object.keys(SERVICE_LABELS).filter(isSelected).length
  // The whole price object is sent: save() keeps the lock until it has been read again.
  const send = (car_wash_pricing: Pricing) => save('services/' + s.id, 'PUT', { data: { car_wash_pricing } })
  const choose = (key: string) => setAdded(old => changed(old, key, true))

  function askRemove(key: string) {
    say({
      title: 'Hizmeti Kaldır',
      message: `"${SERVICE_LABELS[key]}" hizmetini kaldırmak istediğinize emin misiniz? Bu hizmet için girilen tüm fiyatlar silinecek.`,
      buttons: [{ text: 'İptal', style: 'cancel' }, {
        text: 'Kaldır', style: 'destructive', onPress: async () => {
          if (current?.[key] && !await send(pricingWithout(current, key))) return
          setAdded(old => changed(old, key, false))
          setExpanded(old => changed(old, key, false))
        },
      }],
    })
  }
  function askApply(key: string) {
    try {
      const pricing = pricingForAll(current, key, TYPES)
      say({
        title: 'Tümüne Uygula',
        message: `Otomobil fiyatı (${formatMoney(Number(pricing[key].otomobil.price))}) tüm araç tiplerine uygulanacak.`,
        buttons: [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Uygula', onPress: () => void send(pricing) }],
      })
    } catch (err) {
      say((err as Error).message)
    }
  }
  function closeEdit() {
    if (failed) say('')
    setFailed(false)
    setProblem('')
    setEdit(null)
  }
  async function saveEdit({ key, type, price, duration }: Edit) {
    setFailed(false)
    // Like mobile: an empty price is 0, an empty or zero duration is 30 minutes. Any other text is read by the one rule or refused.
    const amount = price.trim() ? parseAmount(price) : 0
    if (amount === null) return setProblem('Geçerli bir fiyat girin (örn. 500 veya 1.500,50). Ondalık için virgül kullanın; eksi işareti kullanılamaz.')
    setProblem('')
    const draft = { price: String(amount), duration: String(parseInt(duration, 10) || 30) }
    if (!await send(editedPricing(current, { [type + '.' + key]: draft }, SERVICE_LABELS))) return setFailed(true)
    // A price of 0 does not close the card during this visit.
    choose(key)
    setEdit(null)
  }

  return (
    <BusinessPage variant="list" title="Hizmetler ve Fiyatlar" subtitle={service ? count + ' hizmet seçili' : undefined} actions={
      <button type="button" aria-label="Kaydet" disabled={busy || serviceState !== 'ready'} onClick={() => void send(current ?? {})}
        className="grid size-11 place-items-center rounded-full bg-mobile-brand text-mobile-ink disabled:opacity-50">
        <Check aria-hidden className="size-5" />
      </button>
    }>
      <ServiceGate>{() => <>
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm lg:text-base text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200 lg:p-4">
          <Info aria-hidden className="size-5 shrink-0" />
          <span>Sunmak istediğiniz hizmetleri seçin ve her araç tipi için fiyat belirleyin. Fiyat girilen hizmetler müşterilere gösterilir.</span>
        </div>
        <div className="grid items-start gap-3 md:grid-cols-2">
          {Object.entries(SERVICE_LABELS).map(([key, label]) => {
            const selected = isSelected(key), open = selected && expanded.has(key), prices = priced(key)
            const Icon = ICONS[key] ?? Car
            return (
              <section key={key} aria-label={label} className={cn(panel, 'space-y-0 p-2', selected && 'border-mobile-brand dark:border-mobile-brand')}>
                <div className="flex items-center">
                  <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input type="checkbox" aria-label={label} checked={selected} disabled={busy} className="!m-0 size-5 accent-mobile-brand"
                      onChange={() => selected ? askRemove(key) : choose(key)} />
                  </label>
                  <button type="button" aria-expanded={selected ? open : undefined} disabled={busy}
                    onClick={() => selected ? setExpanded(old => changed(old, key, !open)) : choose(key)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left">
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', selected ? 'bg-mobile-icon text-mobile-ink' : 'bg-black/5 text-th-fg-sub dark:bg-white/10')}>
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm lg:text-base font-semibold', selected ? 'text-th-fg' : 'text-th-fg-sub')}>{label}</span>
                      <span className="block text-xs lg:text-sm text-th-fg-sub">
                        {!selected ? 'Hizmeti eklemek için tıklayın' : prices ? prices + ' araç tipinde fiyat girildi' : 'Fiyat girilmemiş'}
                      </span>
                    </span>
                    {selected && <ChevronDown aria-hidden className={cn('size-5 shrink-0 text-th-fg-sub transition-transform', open && 'rotate-180')} />}
                  </button>
                </div>
                {open && (
                  <div className="space-y-2 px-1 pb-1 pt-3">
                    <button type="button" disabled={busy} onClick={() => askApply(key)}
                      className="flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-mobile-icon px-3 text-sm lg:text-base font-semibold text-mobile-ink disabled:opacity-50">
                      <Copy aria-hidden className="size-4 shrink-0" /> Otomobil fiyatını tümüne uygula
                    </button>
                    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                      {VEHICLES.map(([type, vehicle, emoji]) => {
                        const saved = current?.[key]?.[type]
                        const price = Number(saved?.price) || 0
                        const duration = saved?.duration || 30
                        return (
                          <button key={type} type="button" disabled={busy}
                            aria-label={`${label}, ${vehicle}: ${price > 0 ? `${formatMoney(price)}, ${duration} dk` : 'Fiyat Ekle'}`}
                            onClick={() => setEdit({ key, type, vehicle, emoji, price: price > 0 ? amountInput(price) : '', duration: String(duration) })}
                            className={cn('flex min-h-24 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-th-fg disabled:opacity-50', price > 0 ? 'border-mobile-brand' : 'border-dashed border-th-border/40')}>
                            <span className="text-xs lg:text-sm font-semibold"><span aria-hidden>{emoji}</span> {vehicle}</span>
                            {price > 0 ? <>
                              <span className="max-w-full break-words text-sm lg:text-base font-bold">{formatMoney(price)}</span>
                              <span className="flex items-center gap-1 text-xs lg:text-sm text-th-fg-sub"><Clock aria-hidden className="size-3" />{duration} dk</span>
                            </> : <span className="flex items-center gap-1 text-xs lg:text-sm font-semibold"><CirclePlus aria-hidden className="size-4" />Fiyat Ekle</span>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </section>
            )
          })}
        </div>
      </>}</ServiceGate>
      {edit && (
        <BottomSheet title={SERVICE_LABELS[edit.key]} busy={busy} error={problem || (failed && !busy ? notice : '')} onClose={closeEdit} onSubmit={() => void saveEdit(edit)}>
          <div className="text-center text-sm lg:text-base">
            <span aria-hidden className="block text-3xl">{edit.emoji}</span>
            {edit.vehicle} için fiyat belirle
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label>
              Fiyat (₺)
              <input name="price" type="text" inputMode="decimal" autoComplete="off" placeholder="0" className={field + ' lg:min-h-12 lg:text-base'} disabled={busy}
                value={edit.price} onChange={e => { setProblem(''); setEdit({ ...edit, price: amountText(e.target.value) }) }} />
            </label>
            <label>
              Süre (dk)
              <input name="duration" type="text" inputMode="numeric" autoComplete="off" placeholder="30" className={field + ' lg:min-h-12 lg:text-base'} disabled={busy}
                value={edit.duration} onChange={e => setEdit({ ...edit, duration: e.target.value.replace(/[^0-9]/g, '') })} />
            </label>
          </div>
        </BottomSheet>
      )}
    </BusinessPage>
  )
}
