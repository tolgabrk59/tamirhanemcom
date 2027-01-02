'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, token } from './mobil'
import { pointValid, type Favorite } from './favoriteRules'
import type { LatLng } from './discovery'

// Rounded exactly like Expo utils/yolMesafesi. The cache lives only in this account's panel.
export function useFavoriteDistance(rows: Favorite[], jwt: string) {
  const [origin, setOrigin] = useState<LatLng | null>(null)
  const [permission, setPermission] = useState<'checking' | 'ask' | 'waiting' | 'ready' | 'failed'>('checking')
  const [roads, setRoads] = useState(new Map<number, number>())
  const cache = useRef(new Map<string, { at: number; km: number | null }>())
  const lookup = useRef<symbol | null>(null)
  const locate = useCallback(async (ask: boolean) => {
    const version = Symbol()
    lookup.current = version
    const current = () => lookup.current === version && token() === jwt
    try {
      if (!navigator.geolocation) return setPermission('failed')
      if (!ask) {
        const access = await navigator.permissions?.query({name:'geolocation'}).catch(() => undefined)
        if (!current()) return
        if (access?.state !== 'granted') return setPermission('ask')
      }
      setPermission('waiting')
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout:6000, maximumAge:0 }))
      if (!current()) return
      const { latitude, longitude } = position.coords
      if (!pointValid(latitude,longitude)) return setPermission('failed')
      setOrigin({latitude, longitude})
      setPermission('ready')
    } catch { if (current()) setPermission('failed') }
  }, [jwt])
  useEffect(() => {
    void locate(false)
    return () => { lookup.current = null }
  }, [locate])

  useEffect(() => {
    if (!origin || jwt !== token()) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && jwt === token()
    const device = origin.latitude.toFixed(4) + ',' + origin.longitude.toFixed(4)
    const key = (row: Favorite) => device + '>' + row.point!.latitude.toFixed(5) + ',' + row.point!.longitude.toFixed(5)
    const result = new Map<number,number>()
    const pending = rows.filter(row => {
      if (!row.point) return false
      const saved = cache.current.get(key(row))
      if (!saved || Date.now() - saved.at >= 600000) return true
      if (saved.km !== null) result.set(row.id, saved.km)
      return false
    })
    setRoads(new Map(result))
    async function load() {
      for (let i=0; i<pending.length && current(); i+=25) {
        const batch = pending.slice(i, i+25)
        try {
          const response = await api('/api/user/favorites/distance','POST',{...origin, ids:batch.map(f=>f.id)},jwt,
            AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
          if (!current()) return
          for (const [j, row] of batch.entries()) {
            const value = response.data?.[j]
            if (value?.id !== row.id) continue
            const km = Number.isFinite(value.km) && value.km >= 0 ? value.km : null
            cache.current.set(key(row), {at:Date.now(), km})
            if (km !== null) result.set(row.id, km)
          }
          setRoads(new Map(result))
        } catch { /* Failed batches keep the approximate distance and can be retried. */ }
      }
    }
    void load()
    return () => controller.abort()
  }, [origin, rows, jwt])
  return {origin, roads, permission, locate}
}
