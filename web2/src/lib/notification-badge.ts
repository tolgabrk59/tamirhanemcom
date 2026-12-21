'use client'
import { useEffect, useState } from 'react'
import { api, token } from './mobil'
import { cachedPrefs } from './prefsRules'
import { visibleNotification } from './notification-actions'

type InboxRow = {id:number;type:string;title:string;read:boolean;description:string;date:string;relatedId?:string | number}
type InboxResult = {data:InboxRow[]; userId:number; preferencesUnavailable?:boolean}

export function inboxRows(body: InboxResult) {
  if (!body.preferencesUnavailable) return body.data
  const prefs = cachedPrefs(body.userId)
  return body.data.filter(row => visibleNotification(row, prefs))
}

type Counts = { filtered: number; panel: number }
const empty = { filtered: 0, panel: 0 }
const listeners = new Set<(counts: Counts) => void>()
let request: {jwt: string; result: Promise<InboxRow[]>; until: number} | undefined
let current = '', lastCount = empty
let nextRead = 0, committedPanelRead = 0
function publish(value: Counts) {
  lastCount = value
  for (const listener of listeners) listener(value)
}

export function refreshBadge() {
  request = undefined
  window.dispatchEvent(new Event('th-notifications'))
}

export async function readPanel(jwt: string, userId: number, signal: AbortSignal): Promise<InboxRow[]> {
  const version = ++nextRead
  const body = await api('/api/user/notifications-full?view=panel', 'GET', undefined, jwt,
    AbortSignal.any([signal, AbortSignal.timeout(8000)]))
  if (signal.aborted || jwt !== token() || body.userId !== userId || !body.success || !Array.isArray(body.data))
    throw Error('Bildirimler alınamadı.')
  const rows: InboxRow[] = body.data
  if (current === jwt && version > committedPanelRead) {
    committedPanelRead = version
    publish({ ...lastCount, panel: rows.filter(row => !row.read).length })
  }
  return rows
}

export function readNotifications(jwt: string): Promise<InboxRow[]> {
  if (!jwt || jwt !== token()) return Promise.reject(Error('Oturum değişti.'))
  if (request?.jwt === jwt && request.until > Date.now()) return request.result
  const version = ++nextRead
  const result: Promise<InboxRow[]> = api('/api/user/notifications-full', 'GET', undefined, jwt, AbortSignal.timeout(12000))
    .then(body => {
      if (!body.success || !Array.isArray(body.data) || !Number.isSafeInteger(body.userId)) throw Error('Bildirimler alınamadı.')
      const rows = inboxRows(body)
      if (jwt === token() && request?.result === result) {
        request.until = Date.now() + 1000
        const filtered = rows.filter(row => !row.read).length
        if (version > committedPanelRead) {
          committedPanelRead = version
          publish({ filtered, panel: body.panelCount ?? filtered })
        } else publish({ ...lastCount, filtered })
      }
      return rows
    }).catch(error => {
      if (request?.result === result) request = undefined
      throw error
    })
  request = {jwt, result, until: Infinity}
  return result
}

function refresh() {
  const jwt = token()
  if (jwt !== current) {
    current = jwt
    if (request?.jwt !== jwt) request = undefined
    publish(empty)
  }
  if (jwt) void readNotifications(jwt).catch(() => { /* Keep the last confirmed count for this session. */ })
}

// Either the page or the dynamically loaded navigation can mount first.
const handled = new WeakSet<Event>()
export function refreshFromPush(event: Event) {
  if (handled.has(event)) return
  handled.add(event)
  request = undefined
  refresh()
}

function storage(event: StorageEvent) {
  if (!event.key || event.key === 'th_user') refresh()
}

let timer: ReturnType<typeof setInterval> | undefined
export function useUnreadCount(panel = false) {
  const [counts, setCount] = useState(empty)
  useEffect(() => {
    listeners.add(setCount)
    if (listeners.size === 1) {
      refresh()
      timer = setInterval(refresh, 60000)
      window.addEventListener('th-inbox-push', refreshFromPush)
      window.addEventListener('th-inbox-updated', refreshFromPush)
      window.addEventListener('th-notifications', refresh)
      window.addEventListener('th-auth', refresh)
      window.addEventListener('storage', storage)
    }
    setCount(lastCount)
    return () => {
      listeners.delete(setCount)
      if (listeners.size) return
      clearInterval(timer)
      window.removeEventListener('th-inbox-push', refreshFromPush)
      window.removeEventListener('th-inbox-updated', refreshFromPush)
      window.removeEventListener('th-notifications', refresh)
      window.removeEventListener('th-auth', refresh)
      window.removeEventListener('storage', storage)
      request = undefined
      current = ''
      lastCount = empty
    }
  }, [])
  return panel ? counts.panel : counts.filtered
}
