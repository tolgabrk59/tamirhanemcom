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
export async function api(path: string, method = 'GET', data?: unknown, jwt = token(), signal?: AbortSignal) {
  const r = await fetch(
    path.startsWith('/api/') ? path : '/api/mobil?path=' + encodeURIComponent(path.split('?')[0]) + (path.includes('?') ? '&'+path.split('?')[1] : ''),
    {
      method,
      signal,
      keepalive: method === 'PUT' && path === 'notifications/preferences',
      cache: 'no-store',
      headers: {
        ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}),
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    },
  )
  if (r.status === 401 && jwt && !path.includes('account')) void confirmExpired(jwt)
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
