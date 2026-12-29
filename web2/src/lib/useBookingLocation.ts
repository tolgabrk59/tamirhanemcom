'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLng } from './discovery'
import { validPoint } from './roadDistance'
import { LOCATION_EVENT, getStoredPoint, locationEnabled, setStoredPoint } from './devicePermissions'

// A browser may reuse a granted location. Prompt only on the customer's action; with the location preference off
// (Profilim → Tercihler) nothing is read on load. The point shared by the first-visit window is used at once.
export function useBookingLocation(enabled: boolean, userId: number | null) {
  const [point,setPoint] = useState<LatLng | null>(null)
  const [state,change] = useState<'idle' | 'loading' | 'failed'>('idle')
  const latest = useRef<symbol | null>(null)
  const locate = useCallback(() => {
    if (!locationEnabled() || !enabled || !navigator.geolocation) return change('failed')
    const id = Symbol()
    latest.current = id
    change('loading')
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (latest.current !== id) return
      if (!validPoint(coords)) return change('failed')
      const next = {latitude:coords.latitude,longitude:coords.longitude}
      setPoint(next)
      setStoredPoint(next)
      change('idle')
    }, () => {
      if (latest.current === id) change('failed')
    }, { timeout:6000, maximumAge:60000 })
  }, [enabled])
  useEffect(() => {
    setPoint(null)
    change('idle')
    if (!enabled || !locationEnabled()) return
    let live = true
    const sync = () => { if (live) setPoint(getStoredPoint()) }
    sync()
    navigator.permissions?.query({name:'geolocation'}).then(access => {
      if (live && access.state === 'granted' && !latest.current) locate()
    }).catch(()=>{})
    window.addEventListener(LOCATION_EVENT, sync)
    return () => { live=false; latest.current=null; window.removeEventListener(LOCATION_EVENT, sync) }
  },[enabled,userId,locate])
  return { point, state, locate }
}
