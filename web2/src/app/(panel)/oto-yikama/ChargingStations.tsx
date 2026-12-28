'use client'
// "Şarj İstasyonları" of the wash home (mobile EVChargingSection). Only the stations saved in Strapi, within 15 km.
import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronRight, Map as MapIcon, MapPinned, Navigation, PlugZap, Zap } from '@/components/icons'
import { api } from '@/lib/mobil'
import { distanceText, type LatLng } from '@/lib/homeRules'

type Connector = { type?: string; typeName?: string; powerKw?: number | null; quantity?: number; socketCount?: number; currentType?: string }
type Row = {
  id: number | string; name: string; source?: string; distance?: number | null
  latitude: number | string | null; longitude: number | string | null
  maxPowerKw?: number | null; connectors?: Connector[] | string | null
}
export type Station = { id: number | string; name: string; distance: number; destination: string; sockets: number; power: number; fast: boolean; types: string[] }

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
      }
    })
}

const cards = 'flex gap-3 overflow-x-auto snap-x pb-3 -mx-4 px-4 [scrollbar-width:thin] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-3'
const card = 'w-64 shrink-0 snap-start rounded-2xl border border-th-border/30 bg-th-bg p-4 md:w-auto'
const chip = 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300'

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
    <section className="section-container mb-10">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="flex items-center gap-2 text-lg font-display font-bold text-th-fg">
          <Zap className="w-5 h-5 text-th-fg icon-accent" />
          Şarj İstasyonları
          {count > 0 && <span className="rounded-full bg-brand-500/15 text-brand-500 text-xs font-bold px-2 py-0.5">{count}</span>}
        </h2>
        {count > 0 && (
          <Link href="/sarj-istasyonlari" className="inline-flex shrink-0 items-center text-sm font-semibold text-brand-500 hover:underline">
            Tümünü Gör <ChevronRight className="w-4 h-4" />
          </Link>
        )}
      </div>
      {!stations ? (
        <div role="status" aria-label="Şarj istasyonları yükleniyor" className={cards}>
          {[0, 1].map((i) => <div key={i} aria-hidden className={card + ' h-40 animate-pulse !bg-th-fg/5'} />)}
        </div>
      ) : count === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-th-border/30 p-6 text-center">
          <PlugZap className="w-9 h-9 text-th-fg-muted" />
          <p className="text-sm text-th-fg-sub">Yakında şarj istasyonu bulunamadı</p>
        </div>
      ) : (
        <>
          {/* Mobile EVChargingSection haritaKarti, same sizes. 106deg is its corner-to-corner gradient on a phone-wide card. */}
          <Link href="/sarj-istasyonlari" className="relative mb-2.5 block overflow-hidden rounded-2xl bg-[linear-gradient(106deg,#064E3B,#047857,#10B981)] p-2.5 text-white shadow-[0_8px_16px_rgba(4,120,87,0.25)] hover:brightness-105">
            <span aria-hidden className="pointer-events-none absolute inset-0">
              <span className="absolute -right-10 -top-20 size-[180px] rounded-full bg-white/[0.06]" />
              <span className="absolute -bottom-[60px] left-10 size-[120px] rounded-full bg-white/5" />
              <MapIcon className="absolute -bottom-3.5 right-2 size-[74px] text-white opacity-[0.07]" />
            </span>
            <span className="relative flex items-center gap-2.5">
              <span className="grid size-[30px] shrink-0 place-items-center rounded-[10px] border border-white/[0.28] bg-white/[0.18]"><MapPinned className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold leading-[1.2] tracking-[0.2px]">Haritada Keşfet</span>
                <span className="mt-px block text-[11px] leading-[1.2] text-white/85">Tüm şarj noktaları tek ekranda</span>
              </span>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[#047857]"><ArrowUpRight className="size-3.5" /></span>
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
              <article key={s.id} className={card + ' space-y-3' + (i > 5 ? ' md:hidden' : '')}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-sm font-semibold text-th-fg">{s.name}</h3>
                  <span className="shrink-0 text-sm font-bold text-th-fg">{s.power > 0 ? s.power : '—'} kW</span>
                </div>
                <p className="flex flex-wrap gap-1.5">
                  <span className={chip}>{s.sockets} priz</span>
                  {s.types.map((type) => <span key={type} className={chip}>{type}</span>)}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-th-fg-sub"><strong className="text-th-fg">{distanceText(s.distance)}</strong> uzaklıkta</p>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.destination}`} target="_blank" rel="noopener" aria-label={`${s.name} için yol tarifi: Git`}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800">
                    <Navigation className="w-3.5 h-3.5" />Git
                  </a>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
