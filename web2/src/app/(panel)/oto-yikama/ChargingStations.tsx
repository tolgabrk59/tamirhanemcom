'use client'
// "Şarj İstasyonları" of the wash home (mobile EVChargingSection). Only the stations saved in Strapi, within 15 km.
import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  MciArrowTopRight, MciChevronRight, MciEvPlugType2, MciEvStation, MciFlash, MciHours24, MciLightningBolt, MciMapMarkerDistance, MciMapMarkerPath, MciMapSearchOutline,
  MciNavigationVariant, MciPowerPlug, MciTimerOutline,
} from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { distanceText, type LatLng } from '@/lib/homeRules'

type Connector = { type?: string; typeName?: string; powerKw?: number | null; quantity?: number; socketCount?: number; currentType?: string }
type Row = {
  id: number | string; name: string; source?: string; distance?: number | null
  latitude: number | string | null; longitude: number | string | null
  operatorName?: string | null; address?: string | null; is24Hours?: boolean | null
  maxPowerKw?: number | null; connectors?: Connector[] | string | null
}
export type Station = { id: number | string; name: string; distance: number; destination: string; sockets: number; power: number; fast: boolean; types: string[]; line: string; allDay: boolean }

const CORLU: LatLng = { latitude: 41.1591, longitude: 27.8003 }
const RADIUS = 15
const LIMIT = 30

function connectorList(value: Row['connectors']): Connector[] {
  try {
    const list = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(list) ? list.filter(Boolean) : []
  } catch {
    return []
  }
}
/** The rows the section shows: saved stations with a known distance of at most 15 km, nearest first. */
export function nearbyStations(rows: Row[]): Station[] {
  return rows
    .filter((row): row is Row & { distance: number } => row.source === 'strapi' && typeof row.distance === 'number' && row.distance <= RADIUS)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, LIMIT)
    .map((row) => {
      const list = connectorList(row.connectors)
      const power = Math.max(0, ...list.map((c) => Number(c.powerKw) || 0)) || Number(row.maxPowerKw) || 0
      const names = list.map((c) => c.typeName || c.type || '')
      const slow = list.length > 0 && list.every((c) => c.currentType === 'AC')
      return {
        id: row.id,
        name: row.name,
        distance: row.distance,
        destination: `${row.latitude},${row.longitude}`,
        sockets: list.reduce((sum, c) => sum + (c.socketCount || c.quantity || 1), 0) || 1,
        power,
        fast: !slow && (power >= 50 || list.some((c) => c.currentType === 'DC') || names.some((name) => /ccs|chademo|\bdc\b|combo/i.test(name))),
        types: [...new Set(names.map((name) => name.replace(/\s*\(.*\)\s*/, '')).filter(Boolean))].slice(0, 2),
        line: row.operatorName || row.address || '',
        allDay: row.is24Hours === true,
      }
    })
}

// Mobile hizSinifi. The light ends of its gradients are darkened until white text reads (4.5:1).
const speed = (s: Station) => s.power >= 100
  ? { name: 'Ultra hızlı', icon: MciLightningBolt, tone: 'from-[#065F46] to-[#047857]' }
  : s.fast ? { name: 'Hızlı şarj', icon: MciFlash, tone: 'from-[#115E59] to-[#0F766E]' }
    : { name: 'Standart', icon: MciPowerPlug, tone: 'from-[#1D4ED8] to-[#2563EB]' }
/** Mobile tahminiSure: a rough 10→80 % time of a 60 kWh battery; the car takes about 11 kW from AC. */
function chargeTime({ power, fast }: Station): string | null {
  if (power <= 0) return null
  const minutes = Math.round((42 / (fast ? Math.min(power, 150) * 0.75 : Math.min(power, 11) * 0.9)) * 60)
  if (minutes < 90) return `≈ ${Math.max(5, Math.round(minutes / 5) * 5)} dk`
  return `≈ ${String(Math.round((minutes / 60) * 2) / 2).replace('.', ',')} sa`
}
/** Phone: the coloured top of a mobile station card (EVChargingSection cardHero). */
function StationTop({ station }: { station: Station }) {
  const { name, icon: Icon, tone } = speed(station)
  const time = chargeTime(station)
  const pill = 'inline-flex items-center gap-1 rounded-full border border-white/30 bg-black/15 px-1.5 py-0.5 text-[10px] font-bold leading-[13px]'
  return (
    <div className={'relative flex min-h-[76px] flex-col justify-between overflow-hidden rounded-t-2xl bg-gradient-to-br p-2.5 pb-2 text-white lg:hidden ' + tone}>
      <span aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute -right-10 -top-[60px] size-[140px] rounded-full bg-white/[0.06]" />
        <MciLightningBolt size={56} className="absolute -bottom-3 -right-2.5 text-white/10" />
      </span>
      <span className="relative flex items-center justify-between gap-1">
        <span className={pill}><Icon size={10} aria-hidden />{name}</span>
        {station.allDay
          ? <span className={pill}><MciHours24 size={10} aria-hidden /><span className="sr-only">24 saat </span>Açık</span>
          : <span className={pill}><span aria-hidden className="size-1.5 rounded-full bg-[#A7F3D0]" />{station.fast ? 'DC' : 'AC'}</span>}
      </span>
      <span className="relative mt-1 flex items-end justify-between">
        <span className="text-[21px] font-extrabold leading-[25px] tracking-[-0.5px]">{station.power > 0 ? station.power : '—'}<span className="ml-0.5 text-[11px] font-bold tracking-normal">kW</span></span>
        {time && <span className="flex flex-col items-end rounded-lg bg-black/15 px-1.5 py-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold leading-[13px]"><MciTimerOutline size={10} aria-hidden />{time}</span>
          <span className="text-[8px] font-semibold leading-[10px]">%10→80</span>
        </span>}
      </span>
    </div>
  )
}

const cards = 'flex gap-3 overflow-x-auto snap-x pb-3 -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-3'
const card = 'w-[min(47vw,210px)] shrink-0 snap-start max-md:scroll-ml-4 rounded-2xl bg-white shadow-[0_6px_14px_rgba(90,90,90,0.1)] dark:border dark:border-th-border/30 dark:bg-th-bg md:w-auto lg:border lg:border-th-border/30 lg:bg-th-bg lg:p-4 lg:shadow-none'
const chip = 'inline-flex max-w-full shrink-0 items-center gap-[3px] rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold leading-[15px] text-emerald-800 dark:text-emerald-300 lg:px-2 lg:text-[11px]'

export default function ChargingStations({ location }: { location: LatLng | null }) {
  const [stations, setStations] = useState<Station[] | null>(null)
  const { latitude, longitude } = location ?? CORLU
  useEffect(() => {
    const controller = new AbortController()
    api(`/api/ev-chargers?lat=${latitude}&lng=${longitude}`, 'GET', undefined, '', controller.signal)
      .then((r) => { if (!controller.signal.aborted) setStations(nearbyStations(r.data?.stations ?? [])) })
      .catch(() => { if (!controller.signal.aborted) setStations([]) })
    return () => controller.abort()
  }, [latitude, longitude])
  const count = stations?.length ?? 0
  return (
    <section className="section-container mb-7 lg:mb-10">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="flex items-center gap-2 text-[17px] lg:text-lg font-display font-bold text-th-fg">
          <MciEvStation size={20} className="shrink-0 text-[#059669]" aria-hidden />
          Şarj İstasyonları
          {count > 0 && <span className="rounded-full bg-mobile-brand px-2 py-[3px] text-[10px] font-bold text-white lg:bg-brand-500/15 lg:py-0.5 lg:text-xs lg:text-brand-500">{count}</span>}
        </h2>
        {count > 0 && (
          <Link href="/sarj-istasyonlari" className="relative inline-flex shrink-0 items-center gap-0.5 lg:gap-0 text-[13px] lg:text-sm font-semibold text-[#8A6A00] dark:text-brand-500 lg:text-brand-500 before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] hover:underline">
            Tümünü Gör <MciChevronRight size={18} aria-hidden />
          </Link>
        )}
      </div>
      {!stations ? (
        <div role="status" aria-label="Şarj istasyonları yükleniyor" className={cards}>
          {[0, 1].map((i) => <div key={i} aria-hidden className={card + ' h-[172px] lg:h-40 animate-pulse !bg-th-fg/5'} />)}
        </div>
      ) : count === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-6 py-5 text-center dark:bg-th-fg/5 lg:border lg:border-th-border/30 lg:bg-transparent lg:p-6 dark:lg:bg-transparent">
          <MciEvPlugType2 size={36} className="text-[#C7C7CC] lg:text-th-fg-muted" aria-hidden />
          <p className="text-[13px] lg:text-sm text-th-fg-sub">Yakında şarj istasyonu bulunamadı</p>
        </div>
      ) : (
        <>
          {/* Mobile EVChargingSection haritaKarti, same sizes. 106deg is its corner-to-corner gradient on a phone-wide card. */}
          <Link href="/sarj-istasyonlari" className="relative mb-2.5 block overflow-hidden rounded-2xl bg-[linear-gradient(106deg,#064E3B,#047857,#10B981)] p-2.5 text-white shadow-[0_8px_16px_rgba(4,120,87,0.25)] hover:brightness-105">
            <span aria-hidden className="pointer-events-none absolute inset-0">
              <span className="absolute -right-10 -top-20 size-[180px] rounded-full bg-white/[0.06]" />
              <span className="absolute -bottom-[60px] left-10 size-[120px] rounded-full bg-white/5" />
              <MciMapMarkerPath className="absolute -bottom-3.5 right-2 size-[74px] text-white opacity-[0.07]" />
            </span>
            <span className="relative flex items-center gap-2.5">
              <span className="grid size-[30px] shrink-0 place-items-center rounded-[10px] border border-white/[0.28] bg-white/[0.18]"><MciMapSearchOutline className="size-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold leading-[1.2] tracking-[0.2px]">Haritada Keşfet</span>
                <span className="mt-px block text-[11px] leading-[1.2] text-white/85">Tüm şarj noktaları tek ekranda</span>
              </span>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[#047857]"><MciArrowTopRight className="size-3.5" aria-hidden /></span>
            </span>
            <span className="relative mt-2 flex items-center rounded-xl border border-white/20 bg-white/[0.14] py-1 text-center">
              {[
                [String(count), 'istasyon'],
                [String(stations.filter((s) => s.fast).length), 'hızlı DC'],
                [distanceText(stations[0].distance) || '—', 'en yakın'],
              ].map(([value, label], i) => (
                <Fragment key={label}>
                  {i > 0 && <span aria-hidden className="h-5 w-px shrink-0 bg-white/25" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-extrabold leading-[1.2]">{value}</span>
                    <span className="mt-px block text-[10px] leading-[1.2] text-white/80">{label}</span>
                  </span>
                </Fragment>
              ))}
            </span>
          </Link>
          <div className={cards}>
            {stations.map((s, i) => (
              // The wide grid shows the first six; the phone row scrolls through all of them.
              <article key={s.id} className={card + (i > 5 ? ' md:hidden' : '')}>
                <StationTop station={s} />
                <div className="p-2.5 pt-2 lg:space-y-3 lg:p-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-[13px] leading-[18px] font-bold lg:text-sm lg:font-semibold text-th-fg">{s.name}</h3>
                  <span className="hidden shrink-0 text-sm font-bold text-th-fg lg:block">{s.power > 0 ? s.power : '—'} kW</span>
                </div>
                {/* The line keeps its height without an operator, so the cards of a row stay level. */}
                <p className="mt-px h-4 truncate text-[11px] leading-4 text-th-fg-sub lg:hidden">{s.line}</p>
                <p className="mt-1.5 flex h-[19px] flex-wrap gap-1 overflow-hidden lg:mt-0 lg:h-auto lg:gap-1.5 lg:overflow-visible">
                  <span className={chip}><MciEvPlugType2 size={10} className="lg:hidden" aria-hidden />{s.sockets} priz</span>
                  {s.types.map((type) => <span key={type} className={chip}>{type}</span>)}
                </p>
                <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#F1F5F4] pt-2 dark:border-th-border/20 lg:mt-0 lg:gap-2 lg:border-0 lg:pt-0">
                  <span aria-hidden className="grid size-[22px] shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-[#059669] lg:hidden"><MciMapMarkerDistance size={12} /></span>
                  <p className="min-w-0 flex-1 text-[9px] leading-[11px] lg:flex-none lg:text-xs text-th-fg-sub"><strong className="block whitespace-nowrap text-xs leading-[15px] font-extrabold lg:inline lg:font-bold text-th-fg">{distanceText(s.distance)}</strong> uzaklıkta</p>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.destination}`} target="_blank" rel="noopener" aria-label={`${s.name} için yol tarifi: Git`}
                    className="relative inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-emerald-700 px-2.5 text-xs font-extrabold text-white before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:bg-emerald-800 max-lg:shadow-[0_4px_8px_rgba(5,150,105,0.3)] lg:h-11 lg:px-4 lg:text-sm lg:font-bold">
                    <MciNavigationVariant className="size-[13px] lg:size-3.5" aria-hidden />Git
                  </a>
                </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
