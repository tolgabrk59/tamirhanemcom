'use client'

import { useState, useEffect } from 'react'
import { token, useAccount } from '@/lib/mobil'
import { useInbox, type NotifType } from '@/lib/useInbox'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Megaphone,
  Settings,
  Gift,
  MessageSquare,
  Wallet,
  Check,
  Trash2,
  CheckCheck,
} from 'lucide-react'

type FilterType = 'all' | 'unread' | NotifType

const typeConfig: Record<NotifType, { icon: React.ReactNode; iconBg: string }> = {
  appointment: {
    icon: <CalendarDays className="w-5 h-5" />,
    iconBg: 'bg-sky-400/10 text-sky-400',
  },
  campaign: {
    icon: <Megaphone className="w-5 h-5" />,
    iconBg: 'bg-amber-400/10 text-amber-400',
  },
  system: {
    icon: <Settings className="w-5 h-5" />,
    iconBg: 'bg-th-overlay/10 text-th-fg-muted',
  },
  promotion: {
    icon: <Gift className="w-5 h-5" />,
    iconBg: 'bg-pink-400/10 text-pink-400',
  },
  message: {
    icon: <MessageSquare className="w-5 h-5" />,
    iconBg: 'bg-indigo-400/10 text-indigo-400',
  },
  payment: {
    icon: <Wallet className="w-5 h-5" />,
    iconBg: 'bg-emerald-400/10 text-emerald-400',
  },
}

const filterOptions: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'unread', label: 'Okunmamış' },
  { key: 'appointment', label: 'Randevu' },
  { key: 'campaign', label: 'Kampanya' },
  { key: 'payment', label: 'Ödeme' },
  { key: 'message', label: 'Mesaj' },
  { key: 'system', label: 'Sistem' },
  { key: 'promotion', label: 'Fırsat' },
]

function formatRelativeTime(dateStr: string): string {
  try {
    const diff = Date.now() - new Date(dateStr).getTime()
    if (!Number.isFinite(diff)) return ''
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'Az önce'
    if (mins < 60) return `${mins} dk önce`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} saat önce`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days} gün önce`
    return new Date(dateStr).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  } catch {
    return ''
  }
}

export default function BildirimlerPage() {
  const router = useRouter()
  const { account, error, retryAccount } = useAccount()
  useEffect(() => {
    if (!token()) router.replace('/')
  }, [account, router])
  if (error) return <p role="alert" className="p-6">Hesap bilgileri alınamadı. <button className="underline" onClick={retryAccount}>Tekrar dene</button></p>
  if (!account) return <p role="status">Yükleniyor…</p>
  return <Inbox key={account.id} owner={!!account.service} />
}

function Inbox({owner}: {owner:boolean}) {
  const router = useRouter()
  const [activeFilter, setActiveFilter] = useState<FilterType>('all')
  const {
    notifications, loading, loadFailed, selected, pick, selecting, selectMode, busy, error,
    toggle, update, open, markAllRead, clearAll, unreadCount, selectedUnread, reload,
  } = useInbox(owner)

  const filtered = (() => {
    if (activeFilter === 'all') return notifications
    if (activeFilter === 'payment') return notifications.filter(n=>['transaction','payment'].includes(n.type))
    if (activeFilter === 'message') return notifications.filter(n=>['chat','message'].includes(n.type))
    if (activeFilter === 'unread') return notifications.filter(n => !n.read)
    return notifications.filter(n => n.type === activeFilter)
  })()

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16 animate-fade-in">
      <div className="max-w-3xl mx-auto px-4 py-6">

        {/* Geri */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors duration-200 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
          Geri
        </button>

        {/* Baslik + Aksiyonlar */}
        <div className="flex items-start justify-between gap-4 mb-6">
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
              <h1 className="text-xl font-black text-th-fg">Bildirimler</h1><button className="text-sm underline" onClick={()=>router.push("/profilim/tercihler")}>Bildirim tercihleri</button>
            </div>
            <p className="text-sm text-th-fg-muted pl-1">
              {loading||loadFailed ? '' : unreadCount > 0 ? `${unreadCount} okunmamış bildirim` : 'Tüm bildirimler okundu'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              disabled={busy||loading||!unreadCount||selecting} onClick={markAllRead}
              aria-label="Listedekileri okundu işaretle"
              className="flex items-center gap-1.5 px-3 py-2 rounded-full border border-th-border/10 text-th-fg-muted hover:text-th-fg hover:border-th-border/20 text-xs font-semibold transition-all duration-200"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tümünü Oku</span>
            </button>
            <button
              disabled={busy||loading||!notifications.length||selecting} onClick={clearAll}
              aria-label="Listedeki bildirimleri temizle"
              className="flex items-center gap-1.5 px-3 py-2 rounded-full border border-th-border/10 text-th-fg-muted hover:text-red-400 hover:border-red-400/20 text-xs font-semibold transition-all duration-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Temizle</span>
            </button>
          </div>
        </div>

        {notifications.length>=100&&<p className="mb-3 text-sm">Son 100 bildirim gösteriliyor. Toplu işlemler bu listeye uygulanır.</p>}
        {error&&<p role="alert"  className="mb-3">{error}</p>}
        <div className="mb-4 flex flex-wrap items-center gap-4 text-sm font-semibold">
          <button disabled={busy||loading} onClick={reload}>Yenile</button>
          <button disabled={busy||!filtered.length&&!selecting} onClick={()=>{pick([]);selectMode(!selecting)}}>{selecting?'Vazgeç':'Seç'}</button>
          {selecting&&<>
            <button disabled={busy} onClick={()=>pick(selected.length===filtered.length?[]:filtered.map(n=>n.id))}>{selected.length===filtered.length?'Seçimi kaldır':'Tümünü seç'}</button>
            <span>{selected.length} seçili</span>
            <button disabled={busy||!selectedUnread.length} onClick={()=>update(selectedUnread)}>Okundu işaretle</button>
            <button className="text-red-600" disabled={busy||!selected.length} onClick={()=>update(selected,true)}>Seçilenleri sil</button>
          </>}
          {busy&&<span role="status">Güncelleniyor…</span>}
        </div>
        {/* Filtreler */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6" style={{ scrollbarWidth: 'none' }}>
          {filterOptions.map(f => (
            <button
              key={f.key}
              disabled={busy} onClick={() => {pick([]);setActiveFilter(f.key)}}
              aria-pressed={activeFilter === f.key}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full font-semibold text-sm whitespace-nowrap transition-all duration-200 border flex-shrink-0 ${
                activeFilter === f.key
                  ? 'bg-th-fg text-th-bg border-th-fg'
                  : 'bg-th-overlay/5 border-th-border/[0.08] text-th-fg-muted hover:bg-th-overlay/10 hover:text-th-fg'
              }`}
            >
              {f.key === 'all' && (
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                  activeFilter === f.key ? 'bg-brand-500 text-surface-900' : 'bg-th-overlay/10'
                }`}>
                  {notifications.length}
                </span>
              )}
              {f.key === 'unread' && (
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                  activeFilter === f.key ? 'bg-brand-500 text-surface-900' : 'bg-th-overlay/10'
                }`}>
                  {unreadCount}
                </span>
              )}
              {f.label}
            </button>
          ))}
        </div>

        {/* Bildirim Listesi */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-20 rounded-2xl bg-th-overlay/5 animate-pulse" />
            ))}
          </div>
        ) : loadFailed && !notifications.length ? null : filtered.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20">
            <div className="w-16 h-16 rounded-full bg-th-overlay/5 flex items-center justify-center mx-auto mb-4">
              <Bell className="w-8 h-8 text-th-fg-muted/40" />
            </div>
            <h3 className="text-base font-bold text-th-fg mb-2">Bildirim bulunamadı</h3>
            <p className="text-sm text-th-fg-muted">
              {activeFilter === 'all' ? 'Henüz bildiriminiz yok.' :
               activeFilter === 'unread' ? 'Tüm bildirimler okundu.' :
               'Bu kategoride bildirim bulunamadı.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(notif => {
              const tc = typeConfig[notif.type] || (String(notif.type)==='transaction'?typeConfig.payment:String(notif.type)==='chat'?typeConfig.message:typeConfig.system)
              return (
                <div
                  key={notif.id}
                  className={`glass-card rounded-2xl p-4 flex gap-4 border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card relative overflow-hidden ${
                    !notif.read
                      ? 'border-l-4 border-l-brand-500 border-th-border/[0.06] bg-brand-500/[0.02]'
                      : 'border-th-border/[0.06]'
                  }`}
                >
                   {selecting&&<input type="checkbox" disabled={busy} aria-label={notif.title} checked={selected.includes(notif.id)} onChange={()=>toggle(notif.id)}/>}
                  {/* Tip ikonu */}
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${tc.iconBg}`}>
                    {tc.icon}
                  </div>

                  {/* Icerik */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <h3 className={`text-sm font-bold ${!notif.read ? 'text-th-fg' : 'text-th-fg-sub'} flex items-center gap-2`}>
                        <button type="button" disabled={busy} className="text-left hover:underline" onClick={()=>open(notif)}>{notif.title}</button>
                        {!notif.read && <span className="w-2 h-2 rounded-full bg-brand-500 flex-shrink-0 inline-block" />}
                      </h3>
                      <span className="text-xs text-th-fg-muted whitespace-nowrap flex-shrink-0 ml-2">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <button type="button" disabled={busy} onClick={()=>open(notif)} className="block text-left text-xs text-th-fg-muted leading-relaxed">{notif.message}</button>
                  </div>

                  {/* Aksiyonlar */}
                  <div className="flex flex-col gap-1.5 justify-center pl-3 border-l border-th-border/[0.06] flex-shrink-0">
                    {!notif.read && (
                      <button
                        disabled={busy||selecting} onClick={() => update([notif.id])}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-emerald-400 hover:bg-emerald-400/10 transition-all duration-200"
                        title="Okundu işaretle"
                        aria-label="Okundu olarak işaretle"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      disabled={busy||selecting} onClick={() => update([notif.id],true)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-th-fg-muted hover:text-red-400 hover:bg-red-400/10 transition-all duration-200"
                      title="Sil"
                      aria-label="Bildirimi sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
