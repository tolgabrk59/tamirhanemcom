'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLng } from './discovery'
import { validPoint } from './roadDistance'

// A browser may reuse a granted location. Prompt only on the customer's action.
export function useBookingLocation(enabled: boolean, userId: number | null) {
  const [point,setPoint] = useState<LatLng | null>(null)
  const [state,change] = useState<'idle' | 'loading' | 'failed'>('idle')
  const latest = useRef<symbol | null>(null)
  const locate = useCallback(() => {
    if (!enabled || !navigator.geolocation) return change('failed')
    const id = Symbol()
    latest.current = id
    change('loading')
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (latest.current !== id) return
      if (!validPoint(coords)) return change('failed')
      setPoint({latitude:coords.latitude,longitude:coords.longitude})
      change('idle')
    }, () => {
      if (latest.current === id) change('failed')
    }, { timeout:6000, maximumAge:60000 })
  }, [enabled])
  useEffect(() => {
    setPoint(null)
    change('idle')
    if (!enabled) return
    let live = true
    navigator.permissions?.query({name:'geolocation'}).then(access => {
      if (live && access.state === 'granted' && !latest.current) locate()
    }).catch(()=>{})
    return () => { live=false; latest.current=null }
  },[enabled,userId,locate])
  return { point, state, locate }
}
