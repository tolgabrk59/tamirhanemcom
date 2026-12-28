'use client'

// Mobile reference: components/homePage/modal/NotificationModal.tsx — one list of every type (no filter), the
// shared cards, toolbar texts and the single confirmation of "Tümünü Sil".
import { useState } from 'react'
import { useAccount } from '@/lib/mobil'
import { useInbox } from '@/lib/useInbox'
import { ArrowLeft, Bell, RefreshCw } from 'lucide-react'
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
  // While the confirmation is open the list stays as it is: pushes are deferred, not drawn behind the dialog.
  const list = useInbox(owner, undefined, undefined, !!confirmation)
  const { notifications, loading, busy, unreadCount, selecting, reload } = list
  const total = notifications.length
  const locked = loading || busy

  return (
    <div className="bg-th-bg animate-fade-in">
      <PanelPage variant="list">

        {/* Geri */}
        <button
          onClick={back}
          className="hidden lg:flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors duration-200 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
          Geri
        </button>

        {/* Baslik + Aksiyonlar */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-xl bg-brand-500/15 flex items-center justify-center relative">
                <Bell className="w-5 h-5 text-brand-500" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-black text-th-fg">Bildirimler</h1>
            </div>
            <p aria-live="polite" className="text-sm text-th-fg-muted pl-1">{inboxSubtitle(total, unreadCount)}</p>
          </div>
          <button type="button" disabled={locked || selecting} onClick={reload}
            className="flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-full border border-th-border/10 text-th-fg-muted hover:text-th-fg hover:border-th-border/20 text-xs font-semibold transition-all duration-200">
            <RefreshCw className="w-3.5 h-3.5" />
            Yenile
          </button>
        </div>

        {notifications.length>=100&&<p className="mb-3 text-sm">Son 100 bildirim gösteriliyor. Toplu işlemler bu listeye uygulanır.</p>}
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
