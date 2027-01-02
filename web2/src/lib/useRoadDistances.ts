'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { LatLng } from './discovery'
import { roadTargets, type Road, type ServicePoint } from './roadDistance'

const empty = new Map<number,Road>()

// Never carry a route over to another origin or a business that has moved.
export function useRoadDistances(origin: LatLng | null, services: ServicePoint[], timeout?: number, resolveMissing = false) {
  const cache = useRef(new Map<string, {at:number; road:Road}>())
  const targets = useMemo(() => roadTargets(origin,services,resolveMissing), [origin,services,resolveMissing])
  const [snapshot, set] = useState<{targets:typeof targets; roads:Map<number,Road>}>()
  useEffect(() => {
    if (!origin || !targets.length) return
    const controller = new AbortController()
    const timer = timeout ? setTimeout(()=>controller.abort(), timeout) : undefined
    const roads = new Map<number,Road>()
    const pending = targets.filter(({id,key}) => {
      const cached = cache.current.get(key)
      if (!cached || Date.now()-cached.at >= 600000) return true
      roads.set(id,cached.road)
      return false
    })
    const publish = () => set({targets,roads:new Map(roads)})
    publish()
    async function load() {
      for (let i=0; i<pending.length && !controller.signal.aborted; i+=25) {
        const batch = pending.slice(i,i+25)
        try {
          const response = await fetch('/api/services/distance',{
            method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'},
            signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),
            body:JSON.stringify({...origin,ids:batch.map(s=>s.id)}),
          })
          if (response.status === 429) break
          if (!response.ok) continue
          const result = await response.json()
          if (controller.signal.aborted) return
          if (!result.success || !Array.isArray(result.data)) continue
          for (const row of result.data) {
            const target = batch.find(t => t.id===row?.id && (!t.key || t.key.endsWith('>'+row.destination)))
            if (!target) continue
            const road = {km:row.km,minutes:row.minutes}
            if (target.key) cache.current.set(target.key,{at:Date.now(),road})
            roads.set(target.id,road)
          }
          publish()
        } catch { /* Keep the straight-line estimate when this batch fails. */ }
      }
    }
    void load()
    return () => { clearTimeout(timer); controller.abort() }
  },[origin,targets,timeout])
  return snapshot?.targets === targets ? snapshot.roads : empty
}
