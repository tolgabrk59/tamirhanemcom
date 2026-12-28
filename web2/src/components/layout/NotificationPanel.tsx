'use client'

import { useState } from 'react'
import { useHomePanel } from './useHomePanel'
import { ArrowLeft, RefreshCw } from '@/components/icons'
import type { Account } from '@/lib/business-selection'
import { useInbox } from '@/lib/useInbox'
import { ConfirmDelete, InboxEmpty, InboxError, InboxToolbar, NoticeCard, inboxSubtitle } from './NotificationList'
import styles from './NotificationPanel.module.css'

export default function NotificationPanel({account, close}: {account:Account; close:()=>void}) {
  const { ref, leaving, dismiss } = useHomePanel(close)
  const [confirmation, setConfirmation] = useState<number[] | null>(null)
  const list = useInbox(!!account.service, account.id, dismiss, !!confirmation)
  const { notifications, unreadCount, selecting, busy, loading, error } = list
  const total = notifications.length
  const locked = loading || busy || leaving
  const subtitle = inboxSubtitle(total, unreadCount)
  const shown = {...list, busy: busy || leaving}

  return <dialog ref={ref} aria-labelledby="inbox-heading" data-notification-panel data-leaving={leaving}
    className={styles.panel + ' m-auto overflow-hidden bg-[#F8FAFC] text-slate-900 dark:bg-th-bg dark:text-th-fg backdrop:bg-slate-950/50'}
    onCancel={e => { e.preventDefault(); if (confirmation) setConfirmation(null); else dismiss() }}
    onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <div className="flex h-full min-h-0 flex-col" inert={leaving}>
      <div className="flex items-center gap-2 bg-[#FFC507] px-3 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-slate-900">
        <button autoFocus type="button" aria-label="Geri" className="grid size-11 place-items-center rounded-full hover:bg-black/5" onClick={() => dismiss()}><ArrowLeft /></button>
        <div className="flex-1">
          <h2 id="inbox-heading" className="text-xl font-extrabold">Bildirimler</h2>
          <p aria-live="polite" className="text-xs font-medium">{subtitle}</p>
        </div>
        <button aria-label="Bildirimleri yenile" disabled={locked || selecting} onClick={list.reload} className="grid size-11 place-items-center rounded-full hover:bg-black/5">
          <RefreshCw size={18} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
      <InboxToolbar list={shown} onClearAll={() => setConfirmation(notifications.map(n=>n.id))}
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:bg-th-bg dark:border-th-border/30"/>
      <InboxError list={shown}/>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-5" aria-busy={busy || loading}>
        {!total && <InboxEmpty loading={loading} failed={!!error}/>}
        {notifications.map(item => <NoticeCard key={item.id} item={item} list={list}/>)}
      </div>
      <div className="border-t border-slate-200 px-4 pb-[env(safe-area-inset-bottom)] text-center dark:border-th-border/30">
        <button className="min-h-11 text-sm font-semibold underline" onClick={() => dismiss('/profilim/bildirimler')}>Bildirim merkezini aç</button>
      </div>
      {confirmation && <ConfirmDelete total={confirmation.length} cancel={() => setConfirmation(null)}
        confirm={() => { setConfirmation(null); void list.update(confirmation, true) }}/>}
    </div>
  </dialog>
}
