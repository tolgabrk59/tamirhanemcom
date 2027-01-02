'use client'
/* eslint-disable @next/next/no-img-element */
// Phone header of the wash home for a signed-in customer, as in the app (CarWashHome header): the round avatar, the
// name on a white tag, "Konum" with the neighbourhood of the shared point, and the favourites heart at the right.
// PanelHeader draws them in its own 56px bar; nothing here is drawn from lg (the header is phone only).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MciAccount, MciHeartOutline, MciMapMarker } from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { LOCATION_EVENT, getStoredPoint, locationEnabled } from '@/lib/devicePermissions'

type Stored = { jwt: string; name: string }
function storedUser(): Stored | null {
  try {
    const user = JSON.parse(localStorage.getItem('th_user') || 'null')
    if (!user?.id || typeof user.jwt !== 'string' || !user.jwt.trim()) return null
    return { jwt: user.jwt, name: String(user.name || [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || '') }
  } catch { return null }
}
function useStoredUser(accountId: number) {
  const [user, setUser] = useState<Stored | null>(null)
  useEffect(() => { setUser(storedUser()) }, [accountId])
  return user
}

/** The user's own photo, otherwise the app's orange figure on a pale disc. */
export function HomeAvatar({ accountId }: { accountId: number }) {
  const jwt = useStoredUser(accountId)?.jwt
  const [photo, setPhoto] = useState('')
  useEffect(() => {
    if (!jwt) return
    const controller = new AbortController()
    api('/api/auth/profile', 'GET', undefined, jwt, controller.signal)
      .then(data => { if (!controller.signal.aborted) setPhoto(typeof data.user?.avatar === 'string' ? data.user.avatar : '') })
      .catch(() => {})
    return () => controller.abort()
  }, [jwt])
  return photo
    ? <img src={photo} alt="" onError={() => setPhoto('')} className="size-full rounded-full object-cover" />
    : <MciAccount size={26} className="text-[#FF8A00]" aria-hidden />
}

// One lookup per point (about 100 m) and tab: the address service is a shared, rate-limited one.
function neighbourhood(address: string) {
  const parts = address.split(',').map(part => part.trim()).filter(Boolean)
  return parts.find(part => /mahalle|mah\.?$/i.test(part)) || (parts.length >= 2 ? parts[parts.length - 2] : parts[0]) || ''
}
function usePlace() {
  const [place, setPlace] = useState('')
  useEffect(() => {
    let controller: AbortController | undefined
    function read() {
      controller?.abort()
      const point = locationEnabled() ? getStoredPoint() : null
      setPlace('')
      if (!point) return
      const key = 'th-home-place:' + point.latitude.toFixed(3) + ',' + point.longitude.toFixed(3)
      try {
        const saved = sessionStorage.getItem(key)
        if (saved) return setPlace(saved)
      } catch { /* Ask again. */ }
      const mine = controller = new AbortController()
      api(`/api/geocode?lat=${point.latitude}&lon=${point.longitude}&format=short`, 'GET', undefined, '', mine.signal)
        .then(data => {
          if (mine.signal.aborted) return
          const name = neighbourhood(String(data?.address || ''))
          setPlace(name)
          try { if (name) sessionStorage.setItem(key, name) } catch { /* This visit only. */ }
        })
        .catch(() => {})
    }
    // Only a fresh fix published by the page may populate this line.
    window.addEventListener(LOCATION_EVENT, read)
    return () => {
      controller?.abort()
      window.removeEventListener(LOCATION_EVENT, read)
    }
  }, [])
  return place
}

/** Name tag and the location line; without a shared point only "Konum". The tag opens the profile (/profilim). */
export function HomeIdentity({ accountId }: { accountId: number }) {
  const user = useStoredUser(accountId)
  const name = accountId ? user?.name : undefined
  const place = usePlace()
  return (
    <div className="ml-2 flex min-w-0 max-w-[calc(100vw-13.5rem)] flex-col items-start gap-0.5 text-[#5A5A5A]">
      {name && (
        <Link href="/profilim" prefetch={false} aria-label={'Profilim: ' + name}
          className='group relative flex max-w-full shrink-0 before:absolute before:-inset-x-2 before:-inset-y-0.5 before:content-[""]'>
          <span className="block min-w-0 truncate rounded-md bg-white px-2 text-[13px] font-bold leading-5 transition-colors group-hover:bg-white/80">{name}</span>
        </Link>
      )}
      <button type="button" onClick={() => window.dispatchEvent(new Event('th-home-locate'))}
        className="flex max-w-full items-center gap-0.5 text-[11px] leading-4">
        <MciMapMarker size={12} className="shrink-0" aria-hidden />
        <span className="shrink-0 font-bold">Konum</span>
        {place && <span className="truncate font-semibold text-[#6B5200]">· {place}</span>}
      </button>
    </div>
  )
}

/** The heart of the app's header and the guide's phone target (data-tour favourite; from lg the row's FavoritesTrigger carries it).
 * It opens the favourites window of the page (FavoritesTrigger in page.tsx, hidden below lg). */
export function HomeFavoriteButton({ className }: { className: string }) {
  return (
    <button type="button" data-tour="favourite" className={className} aria-label="Favorilerim" aria-haspopup="dialog"
      onClick={() => document.querySelector<HTMLButtonElement>('[data-tour="favourite"][aria-expanded]')?.click()}>
      <MciHeartOutline size={22} aria-hidden />
    </button>
  )
}
