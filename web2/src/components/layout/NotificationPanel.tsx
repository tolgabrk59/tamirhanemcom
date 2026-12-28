'use client'

import { useState } from 'react'
import { useHomePanel } from './useHomePanel'
import { IonRefresh, MciArrowLeft } from '@/components/icons/mobil'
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
      <div className="flex items-center gap-2 bg-[#FFC507] px-3 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-slate-900 max-lg:min-h-[88px] max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:px-5 max-lg:text-[#4A4A4A] max-lg:shadow-lg">
        <button autoFocus type="button" aria-label="Geri" className="grid size-11 place-items-center rounded-full hover:bg-black/5 max-lg:border max-lg:border-white/30 max-lg:bg-white/25 max-lg:text-[#5A5A5A]" onClick={() => dismiss()}><MciArrowLeft /></button>
        <div className="flex-1 max-lg:text-center">
          <h2 id="inbox-heading" className="text-xl font-extrabold max-lg:font-bold max-lg:tracking-[-0.5px]">Bildirimler</h2>
          <p aria-live="polite" className="text-xs font-medium max-lg:mt-0.5 max-lg:text-[13px]">{subtitle}</p>
        </div>
        <button aria-label="Bildirimleri yenile" disabled={locked || selecting} onClick={list.reload} className="grid size-11 place-items-center rounded-full hover:bg-black/5 max-lg:border max-lg:border-white/30 max-lg:bg-white/25 max-lg:text-[#5A5A5A]">
          <IonRefresh size={20} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
      <InboxToolbar list={shown} onClearAll={() => setConfirmation(notifications.map(n=>n.id))}
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:bg-th-bg dark:border-th-border/30 max-lg:border-b-0 max-lg:bg-transparent"/>
      <InboxError list={shown}/>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-5 max-lg:space-y-2.5 max-lg:px-4 max-lg:pb-10 max-lg:pt-3" aria-busy={busy || loading}>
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
