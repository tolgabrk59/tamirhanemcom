'use client'

import { useEffect, useRef, useState } from 'react'
import { api, token } from '@/lib/mobil'
import { enabledModes, selectedMode, serviceModes, type ServiceMode } from '@/lib/serviceMode'

// During a config outage the grid keeps the modes on screen; only the wash entry stays usable, every other mode is blocked.
export function outageModes(mode: ServiceMode, shown: ServiceMode[] | undefined) {
  return mode === 'car_wash' && shown?.includes('car_wash') ? shown : undefined
}

export function useServiceMode(accountId: number) {
  const key = 'th-service-type-' + accountId
  const [enabled, setEnabled] = useState<ServiceMode[]>()
  const [stored, setStored] = useState<string | null>(null)
  const [session, setSession] = useState(() => token())
  // The session the flags and the stored choice were read under; a write under another session is refused.
  const sessionRef = useRef(session)
  sessionRef.current = session
  useEffect(() => {
    let active = true
    setEnabled(undefined)
    function read() {
      try { setStored(localStorage.getItem(key)) } catch { setStored(null) }
    }
    function sync(event: StorageEvent) {
      if (event.key === 'th_user') setSession(token())
      else if (!event.key || event.key === key) read()
    }
    function auth() { setSession(token()) }
    read()
    window.addEventListener('storage', sync)
    window.addEventListener('th-auth', auth)
    api('service-flags').then(result => {
      if (active) setEnabled(enabledModes(result.disabled))
    }).catch(() => {
      if (active) setEnabled(enabledModes(null))
    })
    return () => {
      active = false
      window.removeEventListener('storage', sync)
      window.removeEventListener('th-auth', auth)
    }
  }, [key, session])

  async function refresh(signal:AbortSignal) {
    try {
      const result=await api('service-flags','GET',undefined,'',signal)
      if(signal.aborted || !Array.isArray(result.disabled))throw Error()
      const modes=enabledModes(result.disabled)
      setEnabled(modes)
      return modes
    } catch (error) {
      // An unverified refresh leaves no stale active mode on screen: wash only, unless wash was
      // verified closed by the last good read (then nothing is shown active).
      if (!signal.aborted) setEnabled(previous => previous && !previous.includes('car_wash') ? [] : enabledModes(null))
      throw error
    }
  }
  // Returns '' when the choice is stored, otherwise the reason (shown by the caller as a notice).
  function choose(value: string, modes=enabled): string {
    const choice = modes?.find(mode => mode === value)
    // accountId 0 is the guest key; an authenticated session that is still being verified (or failed)
    // must not write there, and a signed-out page must not write an account key. A session change
    // since the effect last read the flags invalidates the write too.
    const signedIn = !!token()
    if ((accountId === 0 && signedIn) || (accountId > 0 && !signedIn) || token() !== sessionRef.current) {
      return 'Oturum bilgisi değişti. Hizmet tercihi kaydedilmedi, tekrar deneyin.'
    }
    if (!choice) return 'Bu hizmet şu anda açık değil.'
    try { localStorage.setItem(key, choice) } catch { return 'Hizmet tercihi kaydedilemedi. Tarayıcı depolama iznini kontrol edin.' }
    setStored(choice)
    return ''
  }
  return { enabled, choose, refresh, ...selectedMode(enabled || [], stored) }
}

/** The stored business type without the service flags, like mobile serviceTypeStore.selectedType: "all" when nothing
 *  is chosen, insurance reads as "all". Undefined only until localStorage is read. */
export function useStoredServiceType(accountId: number): ServiceMode | undefined {
  const key = 'th-service-type-' + accountId
  const [type, setType] = useState<ServiceMode>()
  useEffect(() => {
    function read() {
      let stored: string | null = null
      try { stored = localStorage.getItem(key) } catch { /* storage is blocked: no choice */ }
      setType(selectedMode(serviceModes, stored).type)
    }
    function sync(event: StorageEvent) { if (!event.key || event.key === key) read() }
    read()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  return type
}
