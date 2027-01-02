'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import {
  IonAddCircle, IonAlbumsOutline, IonBedOutline, IonCarOutline, IonCheckmark, IonChevronDown, IonCogOutline, IonColorPaletteOutline, IonColorWandOutline, IonCopyOutline, IonEllipseOutline,
  IonFlashlightOutline, IonInformationCircleOutline, IonLayersOutline, IonLeafOutline, IonMedkitOutline, IonShieldCheckmarkOutline, IonSparkles, IonSparklesOutline, IonTimeOutline, IonWaterOutline,
  type LucideIcon,
} from '@/components/icons/mobil'
import BottomSheet from '@/components/panel/BottomSheet'
import { amountInput, amountText, editedPricing, parseAmount, pricingForAll, pricingWithout, type Pricing } from '@/lib/businessRules'
import { formatMoney } from '@/lib/homeRules'
import { field, panel } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { BusinessPage, ServiceGate, useBusiness, useRouteData } from '../BusinessProvider'

const VEHICLES = [['otomobil', 'Otomobil', '🚗'], ['suv', 'SUV', '🚘'], ['minibus', 'Minibüs', '🚐'], ['pickup', 'Pickup', '🛻']] as const
const TYPES = VEHICLES.map(([type]) => type)
// Mobile reference: types/carwash.ts:68 CAR_WASH_SERVICE_ICONS.
const ICONS: Record<string, LucideIcon> = {
  dis_yikama: IonWaterOutline, ic_temizlik: IonCarOutline, ic_dis_yikama: IonSparklesOutline, detayli_temizlik: IonSparkles, motor_yikama: IonCogOutline, koltuk_yikama: IonBedOutline,
  tavan_doseme: IonLayersOutline, jant_temizligi: IonEllipseOutline, far_parlatma: IonFlashlightOutline, pasta_cila: IonColorWandOutline, seramik_kaplama: IonShieldCheckmarkOutline,
  boya_koruma: IonColorPaletteOutline, cam_filmi: IonAlbumsOutline, koku_giderme: IonLeafOutline, antibakteriyel: IonMedkitOutline,
}
const changed = (set: Set<string>, key: string, add: boolean) => {
  const next = new Set(set)
  if (add) next.add(key)
  else next.delete(key)
  return next
}
type Edit = { key: string; type: string; vehicle: string; emoji: string; price: string; duration: string }
const KEYS = Object.keys(SERVICE_LABELS)

/** From lg the services stand under two headings. Read after mount: the server knows no viewport, so the first paint is the phone order. */
function useWide() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const query = matchMedia('(min-width: 1024px)')
    const update = () => setWide(query.matches)
    update()
    // Safari before 14 has no addEventListener on a MediaQueryList: the first reading stays.
    if (typeof query.addEventListener !== 'function') return
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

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
  /** In the saved prices; a service only ticked on this visit is not. */
  const saved = (key: string) => priced(key) > 0 || TYPES.some(type => current?.[key]?.[type]?.active)
  const isSelected = (key: string) => added.has(key) || saved(key)
  const count = KEYS.filter(isSelected).length
  // From lg: the saved services first, then the rest, each part in the catalogue order and under its heading. The part
  // follows the saved data alone, so a card that is only ticked keeps its place and moves up once its price is saved.
  // The cards are one keyed list in one grid, drawn in the order they are read: a card that changes part is moved, not
  // drawn again (its open state, the focus and the window stay), and the keyboard order is the order on the screen.
  const wide = useWide()
  const parts = wide ? [KEYS.filter(saved), KEYS.filter(key => !saved(key))] : [KEYS]
  /** The heading drawn before the first card of its part; an empty part has none. */
  const headings: Record<string, string> = {}
  if (wide) ['Kayıtlı hizmetler', 'Eklenebilecek hizmetler'].forEach((title, i) => { if (parts[i].length) headings[parts[i][0]] = title })
  // The whole price object is sent: save() keeps the lock until it has been read again.
  const send = (car_wash_pricing: Pricing) => save('services/' + s.id, 'PUT', { data: { car_wash_pricing } })
  /** The card whose save has just been read again, with the part it stood in before. */
  const sent = useRef<{ key: string; was: boolean } | null>(null)
  /** Sends the prices after a change of one card (its price saved, the service removed) and remembers that card for the effect below. */
  async function sendCard(key: string, pricing: Pricing) {
    const was = saved(key)
    if (!await send(pricing)) return false
    sent.current = { key, was }
    return true
  }
  // From lg a card that changed part may have left the screen: it is brought back, as little as needed. Only the card of
  // the last save, in the first paint after it: the first load and a change of the width move nothing. 'instant', because
  // the page scrolls smoothly (globals.css) and 'auto' would follow that, also for a user who asked for less motion.
  // The focus is not touched.
  useEffect(() => {
    const card = sent.current
    sent.current = null
    if (card && wide && saved(card.key) !== card.was) document.getElementById('service-' + card.key)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  })
  const choose = (key: string) => setAdded(old => changed(old, key, true))

  function askRemove(key: string) {
    say({
      title: 'Hizmeti Kaldır',
      message: `"${SERVICE_LABELS[key]}" hizmetini kaldırmak istediğinize emin misiniz? Bu hizmet için girilen tüm fiyatlar silinecek.`,
      buttons: [{ text: 'İptal', style: 'cancel' }, {
        text: 'Kaldır', style: 'destructive', onPress: async () => {
          if (current?.[key] && !await sendCard(key, pricingWithout(current, key))) return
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
    if (!await sendCard(key, editedPricing(current, { [type + '.' + key]: draft }, SERVICE_LABELS))) return setFailed(true)
    // A price of 0 does not close the card during this visit.
    choose(key)
    setEdit(null)
  }

  return (
    <BusinessPage variant="list" title="Hizmetler ve Fiyatlar" subtitle={service ? count + ' hizmet seçili' : undefined} actions={
      <button type="button" aria-label="Kaydet" disabled={busy || serviceState !== 'ready'} onClick={() => void send(current ?? {})}
        className="grid size-11 place-items-center rounded-full bg-mobile-brand text-mobile-ink disabled:opacity-50 max-lg:bg-white/25">
        <IonCheckmark aria-hidden className="size-5" />
      </button>
    }>
      <ServiceGate>{() => <>
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm lg:text-base text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200 max-lg:gap-2.5 max-lg:rounded-[14px] max-lg:p-3.5 max-lg:text-[13px] max-lg:leading-[19px] max-lg:text-blue-700 lg:p-4">
          <IonInformationCircleOutline aria-hidden className="size-5 shrink-0" />
          <span>Sunmak istediğiniz hizmetleri seçin ve her araç tipi için fiyat belirleyin. Hizmeti eklemek için tıklayın. Fiyat girilen hizmetler müşterilere gösterilir.</span>
        </div>
        <div className="grid items-start gap-3 md:grid-cols-2">
          {parts.flat().map(key => {
            const label = SERVICE_LABELS[key]
            const selected = isSelected(key), open = selected && expanded.has(key), prices = priced(key)
            const Icon = ICONS[key] ?? IonCarOutline
            return (
              <Fragment key={key}>
              {headings[key] && <h2 className="md:col-span-2 [&:not(:first-child)]:pt-2">{headings[key]}</h2>}
              <section id={'service-' + key} aria-label={label} className={cn(panel, 'space-y-0 p-2', selected && 'border-mobile-brand dark:border-mobile-brand')}>
                <div className="flex items-center">
                  <label className="relative grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input type="checkbox" aria-label={label} checked={selected} disabled={busy} className="!m-0 size-5 accent-mobile-brand max-lg:size-6 max-lg:appearance-none max-lg:rounded-[7px] max-lg:border-2 max-lg:border-slate-400 max-lg:checked:border-mobile-brand max-lg:checked:bg-mobile-brand"
                      onChange={() => selected ? askRemove(key) : choose(key)} />
                    {selected && <IonCheckmark aria-hidden size={16} className="pointer-events-none absolute text-mobile-ink lg:hidden" />}
                  </label>
                  <button type="button" aria-expanded={selected ? open : undefined} disabled={busy}
                    onClick={() => selected ? setExpanded(old => changed(old, key, !open)) : choose(key)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left max-lg:min-h-[60px] max-lg:pr-2">
                    <span className={cn('grid size-10 shrink-0 place-items-center max-lg:size-7', selected ? 'text-th-fg max-lg:text-amber-600 dark:max-lg:text-brand-500' : 'text-th-fg-sub')}>
                      <Icon aria-hidden className="size-7 max-lg:size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm lg:text-base font-semibold max-lg:text-[15px]', selected ? 'text-th-fg' : 'text-th-fg-sub')}>{label}</span>
                      {selected && <span className="block text-xs lg:text-sm text-th-fg-sub">{prices ? prices + ' araç tipinde fiyat girildi' : 'Fiyat girilmemiş'}</span>}
                    </span>
                    {selected && <IonChevronDown aria-hidden className={cn('size-5 shrink-0 text-th-fg-sub transition-transform', open && 'rotate-180')} />}
                  </button>
                </div>
                {open && (
                  <div className="space-y-2 px-1 pb-1 pt-3 max-lg:border-t max-lg:border-mobile-line max-lg:px-2 max-lg:pb-2.5 max-lg:pt-1 dark:border-th-border/20">
                    <button type="button" disabled={busy} onClick={() => askApply(key)}
                      className="flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-mobile-icon px-3 text-sm lg:text-base font-semibold text-mobile-ink disabled:opacity-50 max-lg:gap-1.5 max-lg:bg-transparent max-lg:text-[13px] max-lg:font-medium max-lg:text-amber-700 dark:max-lg:text-brand-500">
                      <IonCopyOutline aria-hidden className="size-4 shrink-0" /> Otomobil fiyatını tümüne uygula
                    </button>
                    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                      {VEHICLES.map(([type, vehicle, emoji]) => {
                        const cell = current?.[key]?.[type]
                        const price = Number(cell?.price) || 0
                        const duration = cell?.duration || 30
                        return (
                          <button key={type} type="button" disabled={busy}
                            aria-label={`${label}, ${vehicle}: ${price > 0 ? `${formatMoney(price)}, ${duration} dk` : 'Fiyat Ekle'}`}
                            onClick={() => setEdit({ key, type, vehicle, emoji, price: price > 0 ? amountInput(price) : '', duration: String(duration) })}
                            className={cn('flex min-h-24 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-th-fg disabled:opacity-50 max-lg:rounded-[14px] max-lg:p-3.5', price > 0 ? 'border-mobile-brand max-lg:border-[#10B981]' : 'border-dashed border-th-border/40')}>
                            <span className="text-xs lg:text-sm font-semibold max-lg:text-[13px]"><span aria-hidden className="max-lg:mr-1 max-lg:text-lg">{emoji}</span> {vehicle}</span>
                            {price > 0 ? <>
                              <span className="max-w-full break-words text-sm lg:text-base font-bold max-lg:text-lg max-lg:leading-6 max-lg:text-emerald-700 dark:max-lg:text-emerald-400">{formatMoney(price)}</span>
                              <span className="flex items-center gap-1 text-xs lg:text-sm text-th-fg-sub max-lg:text-[11px]"><IonTimeOutline aria-hidden className="size-3 max-lg:text-blue-500" />{duration} dk</span>
                            </> : <span className="flex items-center gap-1 text-xs lg:text-sm font-semibold max-lg:flex-col max-lg:text-amber-700 dark:max-lg:text-brand-500"><IonAddCircle aria-hidden className="size-4 max-lg:size-5" />Fiyat Ekle</span>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </section>
              </Fragment>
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
