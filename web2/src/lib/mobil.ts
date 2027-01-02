'use client'
import { useState, useEffect } from 'react'
export function token(): string {
  try {
    return JSON.parse(localStorage.getItem('th_user') || '{}')?.jwt || ''
  } catch {
    return ''
  }
}
export function login() {
  window.dispatchEvent(new CustomEvent('open-login-modal'))
}
// ---- Guest session (user decision 2026-12-25) ----
// Like the app (contexts/AuthContext.tsx:159-200, 1090-1113): a visitor without an account gets a guest JWT and sends it
// on every gateway call (utils/apiClient.ts:94-100). Unlike the app it is not made at every start: the backend keeps a
// quota (guest-auth.js:9-10: 10 per IP per 10 minutes, 120 an hour) that the app's own guests need, and the web's requests
// arrive from a few addresses. So: on a panel page only, on the visitor's first real interaction (a page that merely
// loads makes none, so browser bots make none), one flight at a time, the stored 7-day JWT (guest-auth.js:82) reused
// across tabs and not sent once its 7 days are over, a 429 waits out Retry-After, another failure waits longer each
// time (AuthContext.tsx:1181), the record is dropped only when the server refuses that record itself (a 401 of a
// request that carried it, which account confirms: mobile K7 AuthContext.tsx:1055-1078 drops on users/me, and
// apiClient.ts:46-64 confirms an endpoint's 401 the same way), and no page waits for it. A 403 never drops it: the
// signed-in and owner routes answer 403 to every valid guest, and dropping on it made each interaction on such a
// page produce a new guest and spend the quota.
// The record lives in th_guest, apart from th_user: token() keeps meaning a signed-in account; a guest is never one.
const GUEST_KEY = 'th_guest'
const GUEST_LOCK = 'th-guest-session'
const GUEST_RETRY_MS = [3000, 5000, 10000, 20000, 30000]
// guest-auth.js:82 expiresIn '7d', counted from the record's own time (the JWT is not decoded); a minute less because
// the token was signed a moment before the record was made.
const GUEST_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000 - 60_000
const PANEL_SEGMENTS = new Set(['asistan', 'firsatlar', 'hizmet-sec', 'isletmem', 'oto-yikama', 'profilim', 'randevu', 'servis-ara', 'yol-yardim'])
/** The first path segment is one of the folders of src/app/(panel) (scripts/guest-quota.test.cjs holds the list to them). */
export function isPanelPath(pathname: string) {
  return PANEL_SEGMENTS.has(pathname.split(/[?#]/)[0].split('/')[1] || '')
}
/** The stored guest JWT while its 7 days last; '' once the record is older than that (it is not sent: the server would
 *  refuse it everywhere; the next interaction makes a new one, ensureGuest), when its time is unknown, or when there is none. */
export function guestToken(): string {
  try {
    const record = JSON.parse(localStorage.getItem(GUEST_KEY) || '{}')
    if (typeof record?.jwt !== 'string' || !record.jwt || !Number.isFinite(record.at)) return ''
    return Date.now() - record.at < GUEST_LIFETIME_MS ? record.jwt : ''
  } catch {
    return ''
  }
}
function storeGuest(jwt: string, id: number) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ jwt, id, at: Date.now() }))
  } catch {}
}
function dropGuest() {
  try {
    localStorage.removeItem(GUEST_KEY)
  } catch {}
}
let guestFlight: Promise<string> | undefined
let guestNotBefore = 0
let guestAttempts = 0
function guestBackoff() {
  const wait = GUEST_RETRY_MS[Math.min(guestAttempts, GUEST_RETRY_MS.length - 1)]
  guestAttempts = Math.min(guestAttempts + 1, GUEST_RETRY_MS.length - 1)
  return wait
}
async function createGuest(): Promise<string> {
  const stored = guestToken() // another tab may have made it while this one waited for the lock
  if (stored) return stored
  let wait = 0
  try {
    const r = await fetch('/api/mobil?path=guest-auth%2Flogin', {
      method: 'POST', body: '{}', cache: 'no-store', keepalive: true, signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' }, // no Authorization: mobile AuthContext.tsx:164-168
    })
    if (r.status === 429) {
      const seconds = Number(r.headers.get('Retry-After'))
      wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : guestBackoff()
    } else {
      const json = await r.json().catch(() => null)
      const id = Number(json?.user?.id)
      if (r.ok && typeof json?.jwt === 'string' && json.jwt && Number.isSafeInteger(id) && id > 0) {
        guestAttempts = 0
        storeGuest(json.jwt, id)
        return json.jwt
      }
      if (r.status === 401 || r.status === 403) dropGuest()
      wait = guestBackoff()
    }
  } catch {
    wait = guestBackoff()
  }
  guestNotBefore = Date.now() + wait
  return ''
}
/** The guest JWT: the stored one, or one made now. '' with a session, while a failed try is being waited out, or when
 *  the server gave none. Never throws and never holds a page: api() reads the record, it does not wait for this. */
export function ensureGuest(): Promise<string> {
  if (token()) return Promise.resolve('')
  const stored = guestToken()
  if (stored) return Promise.resolve(stored)
  if (Date.now() < guestNotBefore) return Promise.resolve('')
  if (guestFlight) return guestFlight
  // Web Locks: two tabs interacting at the same moment make one guest between them; without it, the stored check above.
  let made: Promise<string>
  const run: () => Promise<string> =
    typeof navigator !== 'undefined' && navigator.locks ? () => navigator.locks.request(GUEST_LOCK, () => { made = createGuest() }).then(() => made) : createGuest
  guestFlight = run().catch(() => '').finally(() => { guestFlight = undefined })
  return guestFlight
}
let expiryCheckedAt = 0
/** A 401 may be endpoint specific; the session is dropped only after `account` also refuses the token. */
async function confirmExpired(jwt: string) {
  if (!jwt || jwt !== token() || Date.now() - expiryCheckedAt < 30000) return
  expiryCheckedAt = Date.now()
  try {
    const r = await fetch('/api/mobil?path=account', { cache: 'no-store', headers: { Authorization: 'Bearer ' + jwt } })
    if ((r.status !== 401 && r.status !== 403) || jwt !== token()) return
    localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
    window.dispatchEvent(new Event('th-session-expired'))
  } catch {}
}
let guestCheckedAt = 0
/** A 401 may be about the endpoint, not the record (backend controllers answer 401 to a valid guest:
 *  legal-document.js:217). The record is dropped when account refuses that same JWT; `fromAccount`: the 401 came
 *  from account itself. A failed check, a 403 there (the guest role) or a record made meanwhile keeps it. */
async function confirmGuest(jwt: string, fromAccount: boolean) {
  if (!fromAccount) {
    if (Date.now() - guestCheckedAt < 30000) return
    guestCheckedAt = Date.now()
    try {
      const r = await fetch('/api/mobil?path=account', { cache: 'no-store', headers: { Authorization: 'Bearer ' + jwt } })
      if (r.status !== 401) return
    } catch {
      return
    }
  }
  if (jwt === guestToken()) dropGuest()
}
export async function api(path: string, method = 'GET', data?: unknown, jwt = token(), signal?: AbortSignal) {
  // The token sent is the signed-in one (given, or the session by default); without a session a gateway call carries the
  // guest JWT like the app's apiClient (utils/apiClient.ts:94-100). The /api/... routes of this app never see it.
  const guest = !path.startsWith('/api/') && !token() ? guestToken() : ''
  const bearer = jwt || guest
  const r = await fetch(
    path.startsWith('/api/') ? path : '/api/mobil?path=' + encodeURIComponent(path.split('?')[0]) + (path.includes('?') ? '&'+path.split('?')[1] : ''),
    {
      method,
      signal,
      keepalive: method === 'PUT' && path === 'notifications/preferences',
      cache: 'no-store',
      headers: {
        ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    },
  )
  if (r.status === 401 && jwt && !path.includes('account')) void confirmExpired(jwt)
  // The record itself refused: a 401 of a request that carried that guest JWT while the record is still the same one
  // (confirmGuest). A 403 is the endpoint refusing the guest role, not the record; a network error or a 5xx is not
  // about it either.
  if (r.status === 401 && guest && bearer === guest && guest === guestToken()) void confirmGuest(guest, path.split('?')[0] === 'account')
  const json = await r.json()
  if (!r.ok || json.success === false)
    throw Object.assign(
      new Error(json.error?.message || json.message || json.error || 'İşlem başarısız'),
      { code: json.code as string | undefined, status: r.status },
    )
  return json
}
import { selectBusiness, type Account } from './business-selection'
const BUSINESS_CHANGE = 'th-business-change'
const ACCOUNT_RETRY = 'th-account-retry'
function retryAccount() {
  window.dispatchEvent(new Event(ACCOUNT_RETRY))
}
let last = '',
  pending: Promise<Account> | undefined
export function useAccount() {
  const [account, set] = useState<Account | null>(null)
  const [error, fail] = useState('')
  const [checking, setChecking] = useState(true)
  useEffect(() => {
    let active = true
    let session = ""
    function check(event?: Event) {
      const t = token()
      if (session !== t || event?.type === ACCOUNT_RETRY) {
        session = t
        set(null)
        fail('')
        setChecking(!!t)
      }
      if (!t) {
        last = ''
        pending = undefined
        set(null)
        fail('')
        setChecking(false)
        return
      }
      if (t !== last || !pending) {
        last = t
        pending = api('account', 'GET', undefined, t, AbortSignal.timeout(10000))
      }
      const requested = pending
      requested
        .then((a) => {
          if (active && requested === pending && t === token()) {
            set(selectBusiness(a))
            fail('')
            setChecking(false)
          }
        })
        .catch(() => {
          if (active && t === token()) {
            if (pending && requested !== pending) return
            pending = undefined
            set(null)
            setChecking(false)
            fail('Oturum doğrulanamadı. Yeniden giriş yapın.')
          }
        })
    }
    function switchBusiness(event: Event) {
      const { userId, serviceId } = (event as CustomEvent).detail
      set(current => {
        if (!current || current.id !== userId) return current
        const service = current.services?.find(item => item.id === serviceId)
        return service ? { ...current, service } : current
      })
    }
    function sessionChanged(event: StorageEvent) {
      if (!event.key || event.key === 'th_user') check()
    }
    check()
    window.addEventListener(BUSINESS_CHANGE, switchBusiness)
    window.addEventListener('th-auth', check)
    window.addEventListener(ACCOUNT_RETRY, check)
    window.addEventListener('storage', sessionChanged)
    return () => {
      active = false
      window.removeEventListener(BUSINESS_CHANGE, switchBusiness)
      window.removeEventListener('th-auth', check)
      window.removeEventListener(ACCOUNT_RETRY, check)
      window.removeEventListener('storage', sessionChanged)
    }
  }, [])
  function setSelected(id: number) {
    if (!account?.services?.some(service => service.id === id)) return
    selectBusiness(account, id)
    window.dispatchEvent(new CustomEvent(BUSINESS_CHANGE, {detail: {userId: account.id, serviceId: id}}))
  }
  return { account, error, setSelected, checking, retryAccount }
}
/** Role derived from the account already loaded by useAccount: no extra request. */
export type Role = 'guest' | 'customer' | 'owner'
export function useRole(): { role: Role; serviceId: number | undefined; checking: boolean } {
  const { account, checking } = useAccount()
  return { role: account?.service ? 'owner' : account ? 'customer' : 'guest', serviceId: account?.service?.id, checking }
}
export const mobileButton =
  'inline-flex justify-center items-center min-h-11 px-4 py-2 rounded-xl font-semibold bg-mobile-brand text-mobile-ink shadow-sm disabled:opacity-50 hover:brightness-95 active:scale-[0.98] transition'
export const panel = 'rounded-2xl border border-mobile-line p-4 space-y-3 bg-white shadow-[0_8px_24px_rgba(90,90,90,0.06)] dark:border-th-border/30 dark:bg-th-bg'
export const field = 'block border border-mobile-field rounded-xl bg-white p-3 w-full min-w-0 outline-none focus:border-mobile-brand focus:ring-2 focus:ring-mobile-brand/20 dark:border-th-border/40 dark:bg-th-bg'
