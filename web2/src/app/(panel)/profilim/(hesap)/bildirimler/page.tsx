'use client'

// Mobile reference: components/homePage/modal/NotificationModal.tsx — one list of every type (no filter), the
// shared cards, toolbar texts and the single confirmation of "Tümünü Sil".
import { useEffect, useState } from 'react'
import { clearPushMarks } from '@/lib/notification-badge'
import { useAccount } from '@/lib/mobil'
import { useInbox } from '@/lib/useInbox'
import { IonRefresh } from '@/components/icons/mobil'
import PanelPage from '@/components/panel/PanelPage'
import { useGoBack } from '@/components/panel/useGoBack'
import { Loader } from '@/components/shared/Loader'
import { ConfirmDelete, InboxEmpty, InboxError, InboxToolbar, NoticeCard, inboxSubtitle } from '@/components/layout/NotificationList'

export default function BildirimlerPage() {
  const { account } = useAccount()
  if (!account) return null
  return <Inbox key={account.id} owner={!!account.service} />
}

function Inbox({owner}: {owner:boolean}) {
  const back = useGoBack()
  const [confirmation, setConfirmation] = useState<number[] | null>(null)
  // On the notifications page the tab badge goes; the push message draws it again when something new arrives.
  useEffect(() => { clearPushMarks() }, [])
  // While the confirmation is open the list stays as it is: pushes are deferred, not drawn behind the dialog.
  const list = useInbox(owner, undefined, undefined, !!confirmation)
  const { notifications, loading, busy, unreadCount, selecting, reload } = list
  const total = notifications.length
  const locked = loading || busy

  return (
    <div className="bg-th-bg lg:animate-fade-in">
      {/* The count of the unread ones stands in the subtitle; the bell of the app's header is the panel bar's own. */}
      <PanelPage variant="list" className="max-lg:[&_[data-panel-actions]]:contents max-lg:[&_h1]:text-base" title="Bildirimler" subtitle={inboxSubtitle(total, unreadCount)} back onBack={back}
        actions={
          <button type="button" aria-label="Yenile" title="Yenile" disabled={locked || selecting} onClick={reload}
            className="flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-full border border-th-border/10 text-th-fg-sub hover:text-th-fg hover:border-th-border/20 text-xs font-semibold transition-all duration-200 max-lg:absolute max-lg:right-[52px] max-lg:top-[22px] max-lg:w-11 max-lg:justify-center max-lg:px-0 max-lg:border-transparent max-lg:bg-white/25 max-lg:text-[#4A4A4A]">
            <IonRefresh aria-hidden className="w-3.5 h-3.5" />
            <span className="max-lg:sr-only">Yenile</span>
          </button>
        }>
        <p aria-live="polite" className="sr-only">{inboxSubtitle(total, unreadCount)}</p>

        <InboxError list={list} className="mb-3"/>
        <InboxToolbar list={list} onClearAll={() => setConfirmation(notifications.map(n=>n.id))}
          className="mb-4 flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 dark:border-th-border/30 dark:bg-th-bg"/>
        {busy&&<Loader size="small" label="Güncelleniyor…" className="mb-3" />}

        {/* Bildirim Listesi: every type in one list, like mobile */}
        <div className="space-y-3" aria-busy={busy || loading}>
          {!total && <InboxEmpty loading={loading} failed={!!list.error}/>}
          {notifications.map(notif => <NoticeCard key={notif.id} item={notif} list={list}/>)}
        </div>
        {confirmation && <ConfirmDelete total={confirmation.length} cancel={() => setConfirmation(null)}
          confirm={() => { setConfirmation(null); void list.update(confirmation, true) }}/>}
      </PanelPage>
    </div>
  )
}
