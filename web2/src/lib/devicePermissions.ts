import { api, ensureGuest, token } from './mobil'
import type { LatLng } from './discovery'
import { validPoint } from './roadDistance'

export const ownerKey = 'th-browser-push-owner'
/** The first-visit permission window shows itself once; "Daha sonra" counts as seen. */
export const promptKey = 'th-permission-prompt-seen'
export const LOCATION_EVENT = 'th-location'
const notifPrefKey = 'th-pref-notifications'
const locationPrefKey = 'th-pref-location'
const pointKey = 'th-location-point'

function read(key: string): string {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Session only. */ }
}
function remove(key: string) {
  try { localStorage.removeItem(key) } catch { /* Session only. */ }
}

/** A refused browser never asks again; the visitor opens it from the site settings. */
export const BROWSER_SETTINGS = 'Tarayıcı ayarlarından açabilirsiniz.'
/** iOS Safari shows web push only from the home-screen app. */
export function iosNeedsHomeScreen() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && !window.matchMedia('(display-mode: standalone)').matches
}
export function pushSupported() {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}
export function currentSubscription(): Promise<PushSubscription | null> {
  return navigator.serviceWorker.getRegistration('/').then(registration => {
    if (!registration?.active?.scriptURL.endsWith('/th-push.js')) return null
    return registration.pushManager.getSubscription()
  })
}

export function promptSeen() { return read(promptKey) === '1' }
export function markPromptSeen() { write(promptKey, '1') }
export function notificationsEnabled() { return read(notifPrefKey) !== 'off' }
export function setNotificationsEnabled(on: boolean) { write(notifPrefKey, on ? 'on' : 'off') }
/** Off: no list reads the location on load; the visitor asks for it with a button. */
export function locationEnabled() { return read(locationPrefKey) !== 'off' }
export function setLocationEnabled(on: boolean) { write(locationPrefKey, on ? 'on' : 'off') }

// The point the visitor shared once, for every list that sorts by distance; kept across pages in localStorage.
let sharedPoint: LatLng | null | undefined
let geolocationGranted = false
export function getStoredPoint() {
  if (sharedPoint === undefined) {
    let saved: LatLng | null = null
    try {
      const point = JSON.parse(read(pointKey))
      if (point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)) saved = point
    } catch { /* Nothing shared yet. */ }
    sharedPoint = saved
  }
  return sharedPoint
}
export function setStoredPoint(point: LatLng | null) {
  sharedPoint = point
  if (point) write(pointKey, JSON.stringify(point))
  else remove(pointKey)
  window.dispatchEvent(new Event(LOCATION_EVENT))
}
export function setGeolocationGranted() { geolocationGranted = true }
/** True while the lists may sort by the visitor's point: the preference is on and the location is shared or granted. */
export function locationShared() { return locationEnabled() && (geolocationGranted || !!getStoredPoint()) }

export type PushResult = 'subscribed' | 'denied' | 'unsupported' | 'failed'
/** The browser asks only inside this call. A guest (id null) subscribes under the guest session; the account that signs in
  * on the same device claims that subscription (PushSession) and the record stays the same. */
export async function subscribeDevice(id: number | null, key: string, jwt = token()): Promise<PushResult> {
  if (!pushSupported()) return 'unsupported'
  if (await Notification.requestPermission() !== 'granted') return 'denied'
  if (id === null && !jwt) {
    try { await ensureGuest() } catch { return 'failed' }
  }
  try {
    await navigator.serviceWorker.register('/th-push.js', { scope: '/' })
    const reg = await navigator.serviceWorker.ready
    const old = await reg.pushManager.getSubscription()
    const owner = read(ownerKey)
    if (old && (id === null ? owner !== '' : owner !== String(id))) await old.unsubscribe()
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=')), c => c.charCodeAt(0)),
    })
    try {
      if (id !== null ? (!jwt || jwt !== token()) : token() !== '') throw Error('Oturum değişti.')
      const result = await api('browser-push/subscribe', 'POST', sub.toJSON(), jwt)
      if (!result.ok) throw Error('Abonelik doğrulanamadı.')
      if (id !== null ? jwt !== token() : token() !== '') throw Error('Oturum değişti.')
      if (id !== null) write(ownerKey, String(id))
      return 'subscribed'
    } catch (e) { await sub.unsubscribe(); throw e }
  } catch { return 'failed' }
}
export async function unsubscribeDevice(jwt = token()) {
  const sub = await currentSubscription()
  if (sub) {
    const data = sub.toJSON()
    if (!await sub.unsubscribe() && await currentSubscription()) throw Error('Abonelik kapatılamadı.')
    await api('browser-push/remove', 'POST', data, jwt).catch(() => {})
  }
  remove(ownerKey)
}

export type LocationResult = 'granted' | 'denied' | 'failed' | 'unsupported'
/** Asks the browser for the point and shares it with the lists; a refused browser is not asked again. */
export async function requestLocation(): Promise<LocationResult> {
  if (!navigator.geolocation) return 'unsupported'
  try {
    const access = await navigator.permissions?.query({ name: 'geolocation' })
    if (access?.state === 'denied') return 'denied'
  } catch { /* Safari has no permissions query; the position call decides. */ }
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!validPoint(coords)) return resolve('failed')
      setGeolocationGranted()
      setStoredPoint({ latitude: coords.latitude, longitude: coords.longitude })
      resolve('granted')
    }, error => resolve(error.code === 1 ? 'denied' : 'failed'), { timeout: 10000, maximumAge: 60000 })
  })
}
