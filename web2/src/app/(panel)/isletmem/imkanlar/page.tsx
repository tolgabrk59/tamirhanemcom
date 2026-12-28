'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Bath, Car, CircleCheck, CircleX, Clock, Coffee, CreditCard, Footprints, Home, Info, Navigation, Smartphone, Snowflake, Sparkles, Tv, Wallet, Wifi, Wrench,
} from '@/components/icons'
import { panel } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { BusinessPage, ServiceGate, useBusiness, useRouteData } from '../BusinessProvider'
import Switch from '../servis-bilgileri/Switch'

const GROUPS = [
  { title: 'Konfor & Olanaklar', Icon: Sparkles, items: [
    { key: 'has_waiting_room', label: 'Bekleme Salonu', text: 'Müşterileriniz için rahat bir bekleme alanı', Icon: Home },
    { key: 'has_tea_coffee', label: 'Çay / Kahve İkramı', text: 'Bekleyen müşterilere ikram', Icon: Coffee },
    { key: 'has_wifi', label: 'Ücretsiz WiFi', text: 'Müşteriler için internet erişimi', Icon: Wifi },
    { key: 'has_tv', label: 'TV', text: 'Bekleme salonunda televizyon', Icon: Tv },
    { key: 'has_ac', label: 'Klima', text: 'Klimalı bekleme alanı', Icon: Snowflake },
    { key: 'has_toilet', label: 'Tuvalet', text: 'Müşteri tuvaleti mevcut', Icon: Bath },
    { key: 'has_parking', label: 'Otopark', text: 'Müşteriler için park alanı', Icon: Car },
  ] },
  { title: 'Ödeme Seçenekleri', Icon: Wallet, items: [
    { key: 'accepts_online_payment', label: 'Online Ödeme', text: 'Uygulama üzerinden ödeme kabul', Icon: Smartphone },
    { key: 'accepts_credit_card', label: 'Kredi Kartı', text: 'Kredi kartı ile ödeme kabul', Icon: CreditCard },
  ] },
  { title: 'Hizmet Özellikleri', Icon: Wrench, items: [
    { key: 'has_valet_service', label: 'Vale / Gel-Al Hizmeti', text: 'Aracı yerinden alma ve teslim', Icon: Navigation },
    { key: 'accepts_walk_in', label: 'Randevusuz Müşteri', text: 'Randevu olmadan da hizmet', Icon: Footprints },
    // Also under Çalışma Saatleri, like mobile.
    { key: 'is_open_24_7', label: '7/24 Açık', text: 'Her gün, her saat hizmet', Icon: Clock },
  ] },
] as const
type Amenity = typeof GROUPS[number]['items'][number]['key']
type Values = Partial<Record<Amenity, boolean>>
const KEYS: Amenity[] = GROUPS.flatMap(group => group.items.map(item => item.key))
const all = (value: boolean): Values => Object.fromEntries(KEYS.map(key => [key, value]))
/** Quick changes go in one request. */
const DELAY = 800

export default function Amenities() {
  useRouteData()
  const { s, service, serviceState, busy, alert, say, save } = useBusiness()
  const [edits, setEdits] = useState<Values>({})
  /** The delay is over: send as soon as no other save runs. */
  const [due, setDue] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unsent = useRef(false)
  const running = useRef<Promise<void> | null>(null)
  const on = (key: Amenity) => edits[key] ?? service?.[key] === true
  const values: Values = Object.fromEntries(KEYS.map(key => [key, on(key)]))
  const latest = useRef({ id: s.id, name: s.name, values, save, say })
  useEffect(() => { latest.current = { id: s.id, name: s.name, values, save, say } })

  function change(patch: Values, delay = DELAY) {
    clearTimeout(timer.current)
    unsent.current = true
    setFailed(false)
    setEdits(old => ({ ...old, ...patch }))
    setDue(!delay)
    if (delay) timer.current = setTimeout(() => setDue(true), delay)
  }
  function send() {
    unsent.current = false
    setDue(false)
    setFailed(false)
    running.current = save('services/' + s.id, 'PUT', { data: values }).then(ok => {
      running.current = null
      if (!ok) return setFailed(true)
      // A switch that was changed again during the save keeps its new value.
      setEdits(old => Object.fromEntries(Object.entries(old).filter(([key, value]) => value !== values[key as Amenity])))
    })
  }
  // An open question waits for its answer: the message of a save would replace it.
  useEffect(() => { if (due && !busy && !alert && serviceState === 'ready') send() })
  // Leaving the page or the business: what still waits goes to the business it was made for.
  useEffect(() => () => {
    clearTimeout(timer.current)
    if (!unsent.current) return
    unsent.current = false
    const { id, name, values, save, say } = latest.current
    // The user is on another page: no success message there, only a failure of this business is worth telling.
    const last = async () => {
      if (!await save('services/' + id, 'PUT', { data: values }, { done: '' })) say({ title: 'Kaydetme hatası', message: `${name} işletmesinin imkânları kaydedilemedi.`, tone: 'error' })
    }
    if (running.current) void running.current.then(last)
    else last()
  }, [])

  const count = (keys: readonly Amenity[]) => keys.filter(on).length
  const quick = 'flex min-h-11 lg:min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm lg:text-base font-semibold disabled:opacity-50 '
  return (
    <BusinessPage variant="list" title="Servis İmkanları" subtitle={service ? count(KEYS) + ' / ' + KEYS.length + ' aktif' : undefined}>
      <ServiceGate>{() => <>
        <div className={cn(panel, 'flex gap-2 space-y-0 p-1.5')}>
          <button type="button" disabled={busy} className={quick + 'text-emerald-700 dark:text-emerald-400'} onClick={() => say({
            title: 'Tümünü Etkinleştir', message: 'Tüm servis imkanlarını etkinleştirmek istiyor musunuz?',
            buttons: [{ text: 'İptal', style: 'cancel' }, { text: 'Etkinleştir', onPress: () => change(all(true), 0) }],
          })}>
            <CircleCheck aria-hidden className="size-[18px]" /> Tümünü Aç
          </button>
          <button type="button" disabled={busy} className={quick + 'text-red-700 dark:text-red-400'} onClick={() => say({
            title: 'Tümünü Kapat', message: 'Tüm servis imkanlarını kapatmak istiyor musunuz?',
            buttons: [{ text: 'İptal', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: () => change(all(false), 0) }],
          })}>
            <CircleX aria-hidden className="size-[18px]" /> Tümünü Kapat
          </button>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm lg:text-base text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200 lg:p-4">
          <Info aria-hidden className="size-5 shrink-0" />
          <span>Müşterilerinize sunduğunuz imkanları işaretleyin. Aktif imkanlar servis detay sayfanızda görünecektir.</span>
        </div>
        {failed && !busy && (
          <div role="alert" className="text-sm lg:text-base font-medium text-red-700 dark:text-red-400">
            Son değişiklik kaydedilemedi.{' '}
            <button type="button" className="min-h-11 lg:min-h-12 font-semibold underline" onClick={() => change({}, 0)}>Tekrar dene</button>
          </div>
        )}
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {GROUPS.map(({ title, Icon, items }, index) => {
            const active = count(items.map(item => item.key))
            return (
              <section key={title} aria-label={title} className={cn(panel, index === 0 && 'md:row-span-2 xl:row-span-1')}>
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mobile-icon text-mobile-ink"><Icon aria-hidden className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <h2>{title}</h2>
                    <span className="block text-xs lg:text-sm text-th-fg-sub">{active} / {items.length} aktif</span>
                  </div>
                  {active > 0 && <span aria-hidden className="grid h-7 min-w-7 place-items-center rounded-full bg-mobile-brand px-2 text-xs lg:text-sm font-bold text-mobile-ink">{active}</span>}
                </div>
                <div className="divide-y divide-th-border/20">
                  {items.map(({ key, label, text, Icon }) => (
                    <label key={key} className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', on(key) ? 'bg-mobile-icon text-mobile-ink' : 'bg-black/5 text-th-fg-sub dark:bg-white/10')}>
                        <Icon aria-hidden className="size-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm lg:text-base font-semibold text-th-fg">{label}</span>
                        <span id={key + '-text'} className="block text-xs lg:text-sm">{text}</span>
                      </span>
                      <Switch name={key} aria-label={label} aria-describedby={key + '-text'} checked={on(key)} onChange={e => change({ [key]: e.target.checked })} />
                    </label>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </>}</ServiceGate>
    </BusinessPage>
  )
}
