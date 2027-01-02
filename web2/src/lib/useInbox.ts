'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, token } from './mobil'
import { readNotifications, readPanel, refreshBadge, refreshFromPush } from './notification-badge'
import { changeNotifications, destination } from './notification-actions'

export type NotifType = 'appointment' | 'campaign' | 'system' | 'promotion' | 'message' | 'payment'
export interface InboxItem {
  id: number
  title: string
  message: string
  relatedId: string
  type: NotifType
  read: boolean
  createdAt: string
}

export function useInbox(owner: boolean, panelUser?: number, navigate?: (url: string) => void, confirming = false) {
  const router = useRouter()
  const [jwt] = useState(token)
  const active = useRef(false)
  const writing = useRef(false)
  const read = useRef<AbortController | null>(null)
  const deferred = useRef(false)
  const [notifications, setNotifications] = useState<InboxItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, failLoad] = useState(false)
  const [selected, pick] = useState<number[]>([])
  const [selecting, selectMode] = useState(false)
  const [busy, lock] = useState(false)
  const [error, notice] = useState('')

  const load = useCallback(async () => {
    if (!active.current || !jwt || token() !== jwt) return
    read.current?.abort()
    const controller = new AbortController()
    read.current = controller
    const current = () => !controller.signal.aborted && active.current && token() === jwt
    setLoading(true)
    failLoad(false)
    notice('')
    try {
      const rows = panelUser === undefined ? await readNotifications(jwt) : await readPanel(jwt, panelUser, controller.signal)
      if (!current()) return
      setNotifications(rows.map(row => ({
        id: row.id, title: row.title, message: row.description, relatedId: String(row.relatedId || ''),
        type: row.type as NotifType, read: row.read, createdAt: String(row.date || ''),
      })))
    } catch {
      if (!current()) return
      failLoad(true)
      notice('Bildirimler yüklenemedi. Yeniden deneyin.')
    } finally {
      if (current()) setLoading(false)
    }
  }, [jwt, panelUser])

  useEffect(() => {
    active.current = true
    void load()
    return () => {
      active.current = false
      read.current?.abort()
    }
  }, [load])

  useEffect(() => {
    function onPush(event?: Event) {
      if (event) refreshFromPush(event)
      if (writing.current || busy || selecting || confirming) {
        deferred.current = true
        return
      }
      deferred.current = false
      void load()
    }
    if (deferred.current) onPush()
    window.addEventListener('th-inbox-push', onPush)
    window.addEventListener('th-inbox-updated', onPush)
    return () => {
      window.removeEventListener('th-inbox-push', onPush)
      window.removeEventListener('th-inbox-updated', onPush)
    }
  }, [busy, selecting, confirming, load])

  const toggle = (id: number) => pick(old => old.includes(id) ? old.filter(v => v !== id) : [...old, id])
  async function update(ids: number[], remove = false) {
    if (writing.current || loading || !ids.length || !active.current || jwt !== token()) return false
    writing.current = true
    lock(true)
    notice('')
    try {
      const done = await changeNotifications(ids, async id => {
        if (!active.current || token() !== jwt) return false
        const result = await api('/api/user/notifications-full', remove ? 'DELETE' : 'PUT', {id}, jwt, AbortSignal.timeout(7000))
        if (result.success !== true || result.id !== id || token() !== jwt) return false
        // Show each confirmed change while the remaining requests are still in flight.
        if (active.current) setNotifications(old => remove
          ? old.filter(n => n.id !== id)
          : old.map(n => n.id === id ? { ...n, read: true } : n))
        return true
      })
      if (token() !== jwt) return false
      if (done.size) {
        if (active.current) refreshBadge()
        else window.dispatchEvent(new Event('th-inbox-updated'))
      }
      if (!active.current) return false
      const failed = ids.filter(id => !done.has(id))
      if (selecting) { pick(failed); selectMode(failed.length > 0) }
      if (failed.length) notice(failed.length + ' bildirim güncellenemedi. Tekrar deneyin.')
      return failed.length === 0
    } finally {
      writing.current = false
      if (active.current) lock(false)
    }
  }
  async function open(n: InboxItem) {
    if (writing.current || loading || !active.current || jwt !== token()) return
    if (selecting) return toggle(n.id)
    if (!n.read) await update([n.id])
    if (active.current && jwt === token()) {
      const url = destination(n, owner)
      if (navigate) navigate(url)
      else router.push(url)
    }
  }
  function reload() {
    pick([])
    selectMode(false)
    deferred.current = false
    refreshBadge()
    void load()
  }
  const unread = notifications.filter(n => !n.read).map(n => n.id)
  const selectedUnread = unread.filter(id => selected.includes(id))
  const markAllRead = () => update(unread)
  const clearAll = () => update(notifications.map(n => n.id), true)
  return {
    notifications, loading, loadFailed, selected, pick, selecting, selectMode, busy, error,
    toggle, update, open, markAllRead, clearAll, unreadCount: unread.length, selectedUnread, reload,
  }
}
