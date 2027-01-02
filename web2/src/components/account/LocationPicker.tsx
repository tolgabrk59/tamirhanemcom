'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MciCheck, MciClose, MciCrosshairsGps, MciInformation } from '@/components/icons/mobil'
import 'leaflet/dist/leaflet.css'
import styles from '@/components/service-search/ServiceMap.module.css'
import { Loader } from '@/components/shared/Loader'

const tiles = process.env.NEXT_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
// Mobile default: Ankara.
const START = { latitude: 39.9334, longitude: 32.8597 }

type Point = { latitude: number; longitude: number }

export type PickedLocation = Point & { address: string }

// The lookup waits this long after the last tap, so a row of taps costs one request.
const LOOKUP_DELAY = 500

const position = () => new Promise<Point>((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('geolocation'))
  navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }), reject, { timeout: 10000 })
})

/**
 * Mobile "Konum Seç": a tap or the GPS button looks the address up, "Konumu Onayla" hands over what is shown.
 * When the lookup fails and `fallbackAddress` is not empty, that text stays in the band and is what
 * `onConfirm` hands over (a typed address is never replaced by "Seçilen konum"); empty keeps the mobile names.
 * `onConfirm(place, fallback)`: fallback is true when the address was not looked up.
 * `start`: the map opens on this saved place instead of the user's own. `shortAddress`: the business form of the address.
 */
export default function LocationPicker({ onConfirm, onClose, fallbackAddress = '', start: saved, shortAddress = false }: {
  onConfirm: (place: PickedLocation, fallback: boolean) => void
  onClose: () => void
  fallbackAddress?: string
  start?: Point
  shortAddress?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const move = useRef<((point: Point) => void) | null>(null)
  const lookup = useRef<AbortController | null>(null)
  const delay = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touched = useRef(false)
  const live = useRef(false)
  const [map, setMap] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [picked, setPicked] = useState<(PickedLocation & { fallback: boolean }) | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<{ title: string; text: string } | null>(null)
  const typed = useRef(fallbackAddress)
  useEffect(() => { typed.current = fallbackAddress })
  const opened = useRef(saved)

  useLayoutEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])

  async function choose(point: Point, fallback: string) {
    touched.current = true
    lookup.current?.abort()
    if (delay.current) clearTimeout(delay.current)
    const { signal } = (lookup.current = new AbortController())
    move.current?.(point)
    setError(null)
    setSearching(true)
    // The marker is already there; the lookup starts once the taps stop.
    delay.current = setTimeout(() => void search(point, typed.current || fallback, signal), LOOKUP_DELAY)
  }

  async function search(point: Point, fallback: string, signal: AbortSignal) {
    let address = ''
    try {
      const response = await fetch(`/api/geocode?lat=${point.latitude.toFixed(6)}&lon=${point.longitude.toFixed(6)}${shortAddress ? '&format=short' : ''}`, { cache: 'no-store', signal })
      if (response.ok) address = (await response.json()).address
    } catch { /* Like mobile: the point stays chosen under its fallback name. */ }
    if (signal.aborted) return
    setPicked({ ...point, address: address || fallback, fallback: !address })
    setSearching(false)
  }
  const tap = useRef(choose)
  useEffect(() => { tap.current = choose })

  useEffect(() => {
    live.current = true
    let active = true
    let canvas: import('leaflet').Map | undefined
    let observer: ResizeObserver | undefined
    let start = opened.current ?? START
    import('leaflet').then(L => {
      if (!active) return
      const drawn = canvas = L.map(container.current!, { zoomAnimation: false }).setView([start.latitude, start.longitude], 12)
      L.tileLayer(tiles, {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(drawn)
      const marker = L.marker([start.latitude, start.longitude], {
        interactive: false, keyboard: false, icon: L.divIcon({ className: styles.pin, iconSize: [29, 29], iconAnchor: [14, 14] }),
      }).addTo(drawn)
      move.current = point => {
        marker.setLatLng([point.latitude, point.longitude])
        drawn.panTo([point.latitude, point.longitude])
      }
      drawn.on('click', event => { const { lat, lng } = event.latlng.wrap(); void tap.current({ latitude: lat, longitude: lng }, 'Seçilen konum') })
      // Keyboard: the arrows move the map, Enter takes its centre.
      drawn.on('keydown', event => {
        if (event.originalEvent.key !== 'Enter') return
        const { lat, lng } = drawn.getCenter().wrap()
        void tap.current({ latitude: lat, longitude: lng }, 'Seçilen konum')
      })
      observer = new ResizeObserver(() => drawn.invalidateSize({ pan: false }))
      observer.observe(container.current!)
      setMap('ready')
    }).catch(() => { if (active) setMap('failed') })
    // The map starts at the user's own place when the browser allows it; that alone chooses no address.
    if (!opened.current) position().then(point => {
      if (!active || touched.current) return
      start = point
      move.current?.(point)
    }).catch(() => {})
    return () => {
      active = false
      live.current = false
      if (delay.current) clearTimeout(delay.current)
      lookup.current?.abort()
      observer?.disconnect()
      move.current = null
      canvas?.remove()
    }
  }, [])

  async function locate() {
    setError(null)
    try {
      const point = await position()
      if (live.current) choose(point, 'Mevcut konum')
    } catch (reason) {
      if (!live.current) return
      setError((reason as GeolocationPositionError).code === 1
        ? { title: 'İzin Gerekli', text: 'Konumunuzu almak için izin vermeniz gerekiyor.' }
        : { title: 'Hata', text: 'Konum alınırken bir hata oluştu.' })
    }
  }

  function confirm() {
    if (picked) onConfirm({ latitude: picked.latitude, longitude: picked.longitude, address: picked.address }, picked.fallback)
    onClose()
  }

  const round = 'grid size-11 shrink-0 place-items-center rounded-full'
  return (
    <dialog
      ref={dialog}
      aria-labelledby="location-picker-title"
      className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-hidden bg-white p-0 text-th-fg backdrop:bg-black/50 dark:bg-th-bg md:h-[80dvh] md:max-w-3xl md:rounded-2xl"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-th-border/10 px-4 py-3">
          <button type="button" aria-label="Kapat" onClick={onClose} className={round + ' bg-black/5 dark:bg-white/10'}><MciClose aria-hidden className="size-5" /></button>
          <h2 id="location-picker-title" className="text-lg font-bold">Konum Seç</h2>
          <button type="button" aria-label="Konumumu kullan" onClick={locate} className={round + ' bg-brand-500/15 text-mobile-text dark:text-brand-500'}><MciCrosshairsGps aria-hidden className="size-5" /></button>
        </div>
        <div className="relative isolate min-h-0 flex-1">
          <div ref={container} className="h-full w-full" aria-label="Harita: konum seçmek için dokunun ya da ok tuşlarıyla kaydırıp Enter'a basın" />
          {map !== 'ready' && (
            <p role="status" className="absolute inset-0 grid place-items-center bg-th-bg text-sm font-medium text-th-fg-sub">
              {map === 'loading' ? <Loader label="Harita yükleniyor..." status={false} /> : 'Harita yüklenemedi.'}
            </p>
          )}
          <div className="pointer-events-none absolute inset-x-4 top-4 z-[1100] space-y-2 pl-10">
            <p role="status" data-location-band className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FFD32E] to-[#FBC300] px-4 py-3 text-sm font-semibold text-mobile-ink shadow">
              <MciInformation aria-hidden className="size-[18px] shrink-0" />
              <span className="min-w-0">{searching ? 'Adres aranıyor...' : picked?.address ?? 'Haritaya dokunarak konum seçin'}</span>
            </p>
            {error && (
              <p role="alert" className="rounded-xl bg-red-600 px-4 py-3 text-sm text-white shadow">
                <strong className="block">{error.title}</strong>
                {error.text}
              </p>
            )}
          </div>
        </div>
        <div className="border-t border-th-border/10 p-4">
          <button type="button" disabled={searching} onClick={confirm} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-emerald-700 px-4 font-bold text-white disabled:opacity-50">
            <MciCheck aria-hidden className="size-5" />
            Konumu Onayla
          </button>
        </div>
      </div>
    </dialog>
  )
}
