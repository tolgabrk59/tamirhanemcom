'use client'

import { useEffect, useRef, useState } from 'react'
import { api, token } from './mobil'

// One service → favorite index for every visible card, including after a re-sort.
export function useServiceFavorites() {
  const [favorites, set] = useState(new Map<number,number>())
  const [busy, pending] = useState(new Set<number>())
  const [loaded, ready] = useState(false)
  const [message, notice] = useState('')
  const session = useRef<{jwt:string; writes:Set<number>} | undefined>(undefined)
  useEffect(()=>{
    let controller: AbortController | undefined
    function sync(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      const jwt = token()
      if (session.current?.jwt === jwt) return
      controller?.abort()
      const current = {jwt,writes:new Set<number>()}
      session.current = current
      set(new Map())
      pending(new Set())
      ready(false)
      notice('')
      if (!jwt) return
      controller = new AbortController()
      api('/api/user/favorites','GET',undefined,jwt,controller.signal).then(result=>{
        if (current !== session.current || jwt !== token()) return
        set(new Map(result.data.map((r:{id:number;serviceId:number})=>[r.serviceId,r.id])))
      }).catch(()=>{
        if (current === session.current && jwt === token()) notice('Favoriler yüklenemedi.')
      }).finally(()=>{
        if (current === session.current && jwt === token()) ready(true)
      })
    }
    sync()
    window.addEventListener('storage',sync)
    window.addEventListener('th-auth',sync)
    return ()=>{
      session.current=undefined
      controller?.abort()
      window.removeEventListener('storage',sync)
      window.removeEventListener('th-auth',sync)
    }
  },[])
  async function toggle(serviceId:number) {
    const action = session.current
    if (!action?.jwt || !loaded || action.jwt !== token() || action.writes.has(serviceId)) return
    const current = () => session.current === action && action.jwt === token()
    const id = favorites.get(serviceId)
    action.writes.add(serviceId)
    pending(new Set(action.writes))
    notice('')
    try {
      const result = id
        ? await api('/api/favorites?id='+id+'&serviceId='+serviceId,'DELETE',undefined,action.jwt)
        : await api('/api/favorites','POST',{serviceId},action.jwt)
      if (!current()) return
      if (id ? result.id !== id : !result.favoriteId) throw Error()
      set(prev=>{
        const next=new Map(prev)
        if (id) next.delete(serviceId)
        else next.set(serviceId,result.favoriteId)
        return next
      })
      notice(id ? 'Favorilerden çıkarıldı.' : 'Favorilere eklendi!')
      window.dispatchEvent(new Event('th-favorites'))
    } catch {
      if (current()) notice('Favori güncellenemedi.')
    } finally {
      action.writes.delete(serviceId)
      if (current()) pending(new Set(action.writes))
    }
  }
  return {favorites, busy, loaded, toggle, message}
}
