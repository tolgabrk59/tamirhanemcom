'use client'

import { useEffect, useRef, useState } from 'react'
import { useHomePanel } from './useHomePanel'
import {
  ArrowLeft, Bell, BellOff, CalendarDays, CheckCheck, ChevronDown, ChevronUp, MessageCircle,
  RefreshCw, Settings, Square, SquareCheck, Tag, Trash2, Wallet, X,
} from 'lucide-react'
import type { Account } from '@/lib/business-selection'
import { useInbox, type InboxItem } from '@/lib/useInbox'
import styles from './NotificationPanel.module.css'

const kinds = {
  appointment: [CalendarDays, 'Randevu', 'bg-blue-50 text-blue-700'],
  offer: [Tag, 'Teklif', 'bg-emerald-50 text-emerald-700'],
  message: [MessageCircle, 'Mesaj', 'bg-yellow-50 text-amber-800'],
  transaction: [Wallet, 'İşlem', 'bg-orange-50 text-orange-700'],
  system: [Settings, 'Sistem', 'bg-slate-100 text-slate-600'],
  other: [Bell, 'Bildirim', 'bg-slate-100 text-slate-600'],
} as const
const action = 'inline-flex items-center justify-center gap-1.5 rounded-xl min-h-11 px-2.5 text-xs font-semibold disabled:opacity-50'
const secondary = action + ' bg-slate-100 text-slate-800'
const mark = action + ' bg-emerald-700 text-white'
const remove = action + ' bg-red-600 text-white'

function timeLabel(date: string) {
  const elapsed = Date.now() - Date.parse(date)
  if (!Number.isFinite(elapsed)) return ''
  const hours = Math.floor(elapsed / 3600000)
  if (hours < 1) return 'Az önce'
  if (hours < 24) return hours + 's önce'
  if (hours < 48) return 'Dün'
  if (hours < 168) return Math.floor(hours / 24) + 'g önce'
  return new Date(date).toLocaleDateString('tr-TR', {day:'numeric', month:'short'})
}

type List = ReturnType<typeof useInbox>
function NoticeCard({ item, list }: { item: InboxItem; list: List }) {
  const [expanded, expand] = useState(false)
  const [Icon, label, tint] = kinds[Object.hasOwn(kinds, item.type) ? item.type as keyof typeof kinds : 'other']
  const selected = list.selected.includes(item.id)
  const locked = list.busy || list.loading
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const origin = useRef({x:0, y:0})
  const cancel = () => clearTimeout(press.current)
  useEffect(() => cancel, [])
  return <article className={'relative rounded-2xl border shadow-sm ' +
    (selected ? 'border-blue-500 bg-[#EBF5FF] ring-1 ring-blue-500' : 'border-slate-200 bg-white dark:border-th-border/30 dark:bg-th-bg')}>
    {!item.read && <span aria-hidden className="absolute left-0 inset-y-3 w-1 rounded-r bg-[#FFC507]" />}
    <button type="button" disabled={locked} aria-label={item.title} aria-pressed={list.selecting ? selected : undefined}
      className="flex w-full select-none items-start gap-2 rounded-2xl p-3 pl-4 text-left touch-pan-y sm:gap-3 sm:p-4"
      onPointerDown={event => {
        held.current = false
        cancel()
        if (list.selecting || !event.isPrimary || event.button !== 0 || locked) return
        origin.current = { x:event.clientX, y:event.clientY }
        press.current = setTimeout(() => {
          held.current = true
          list.selectMode(true)
          list.pick([item.id])
        }, 500)
      }}
      onPointerMove={e => {
        if (Math.hypot(e.clientX-origin.current.x, e.clientY-origin.current.y) > 10) cancel()
      }}
      onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
      onContextMenu={e => { if (held.current) e.preventDefault() }}
      onClick={e => {
        if (held.current && e.detail !== 0) { held.current = false; return }
        void list.open(item)
      }}>
      {list.selecting && (selected ? <SquareCheck className="mt-2 shrink-0 text-blue-700" /> : <Square className="mt-2 shrink-0 text-slate-400" />)}
      <span className={'relative grid size-10 shrink-0 place-items-center rounded-xl ' + tint}>
        <Icon size={20} />
        {!item.read && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
      </span>
      <span className={'min-w-0 flex-1 ' + (selected ? 'text-slate-900' : 'text-slate-900 dark:text-th-fg')}>
        <span className={'flex items-start justify-between gap-2 ' + (!list.selecting ? 'pr-8' : '')}>
          <span className={'min-w-0 break-words text-sm ' + (item.read ? 'font-medium ' : 'font-bold ') +
            (expanded ? '' : 'line-clamp-2')}>{item.title}</span>
          <span className="shrink-0 pt-0.5 text-[11px] opacity-70">{timeLabel(item.createdAt)}</span>
        </span>
        {item.message && <span className={'mt-1.5 break-words text-[13px] leading-5 opacity-80 ' +
          (expanded ? 'block whitespace-pre-wrap' : 'line-clamp-2')}>{item.message}</span>}
        <span className={'mt-2 inline-block rounded-lg px-2 py-1 text-[11px] font-semibold ' + tint}>{label}</span>
      </span>
    </button>
    {!list.selecting && <button type="button" aria-label={item.title + ' bildirimini sil'} disabled={locked}
      className="absolute right-0 top-0 grid size-11 place-items-center text-slate-500 hover:text-red-600"
      onClick={() => void list.update([item.id], true)}><X size={17}/></button>}
    {item.message.length > 60 && <button type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}
      className="absolute bottom-1 right-3 flex min-h-10 items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-500">
      {expanded ? <>Daha az göster <ChevronUp size={14}/></> : <>Devamını oku <ChevronDown size={14}/></>}
    </button>}
  </article>
}

function ConfirmDelete({ total, cancel, confirm }: {total:number; cancel:()=>void; confirm:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="clear-inbox" className="m-auto w-[90vw] max-w-sm rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
    onCancel={cancel} onClick={e => { if (e.target === e.currentTarget) cancel() }}>
    <div className="space-y-4 p-6 text-center">
      <Trash2 size={32} className="mx-auto text-red-600" />
      <h3 className="text-lg font-bold" id="clear-inbox">Tüm Bildirimleri Sil</h3>
      <p>{total} bildirim kalıcı olarak silinecek. Bu işlem geri alınamaz.</p>
      <div className="grid grid-cols-2 gap-3">
        <button className={secondary} onClick={cancel}>Vazgeç</button>
        <button className={remove} onClick={confirm}>Tümünü Sil</button>
      </div>
    </div>
  </dialog>
}

export default function NotificationPanel({account, close}: {account:Account; close:()=>void}) {
  const { ref, leaving, dismiss } = useHomePanel(close)
  const [confirmation, setConfirmation] = useState<number[] | null>(null)
  const list = useInbox(!!account.service, account.id, dismiss, !!confirmation)
  const { notifications, selected, unreadCount, selecting, busy, loading, error } = list
  const total = notifications.length
  const locked = loading || busy || leaving
  const all = selected.length === total
  const subtitle = total ? total + ' bildirim' + (unreadCount ? ' • ' + unreadCount + ' okunmamış' : '') : 'Bildirim yok'

  return <dialog ref={ref} aria-labelledby="inbox-heading" data-notification-panel data-leaving={leaving}
    className={styles.panel + ' m-auto overflow-hidden bg-[#F8FAFC] text-slate-900 dark:bg-th-bg dark:text-th-fg backdrop:bg-slate-950/50'}
    onCancel={e => { e.preventDefault(); if (confirmation) setConfirmation(null); else dismiss() }}
    onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <div className="flex h-full min-h-0 flex-col" inert={leaving}>
      <div className="flex items-center gap-2 bg-[#FFC507] px-3 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-slate-900">
        <button autoFocus type="button" aria-label="Geri" className="grid size-11 place-items-center rounded-full hover:bg-black/5" onClick={() => dismiss()}><ArrowLeft /></button>
        <div className="flex-1">
          <h2 id="inbox-heading" className="text-xl font-extrabold">Bildirimler</h2>
          <p aria-live="polite" className="text-xs font-medium">{loading && !total ? 'Yükleniyor…' : subtitle}</p>
        </div>
        <button aria-label="Bildirimleri yenile" disabled={locked || selecting} onClick={list.reload} className="grid size-11 place-items-center rounded-full hover:bg-black/5">
          <RefreshCw size={18} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
      {total > 0 && <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:bg-th-bg dark:border-th-border/30">
        {selecting ? <>
          <button className={secondary} disabled={locked} onClick={() => list.pick(all ? [] : notifications.map(n=>n.id))}>
            {all ? <SquareCheck size={16}/> : <Square size={16}/>}{all ? 'Hiçbiri' : 'Tümü'}
          </button>
          <span aria-label={selected.length + ' seçili'} className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">{selected.length}</span>
          {selected.length > 0 && <>
            <button className={mark} disabled={locked || !list.selectedUnread.length} onClick={() => void list.update(list.selectedUnread)}><CheckCheck size={16}/>Okundu</button>
            <button className={remove} disabled={locked} onClick={() => void list.update(selected,true)}><Trash2 size={15}/>Sil</button>
          </>}
          <button className={secondary + ' ml-auto'} aria-label="Seçimden çık" disabled={locked}
            onClick={() => { list.pick([]); list.selectMode(false) }}><X size={18}/></button>
        </> : <>
          <button className={secondary} disabled={locked} onClick={() => list.selectMode(true)}><SquareCheck size={16}/>Seç</button>
          {unreadCount > 0 && <button className={mark} disabled={locked} onClick={list.markAllRead}><CheckCheck size={16}/>Tümü Okundu</button>}
          <button className={remove + ' ml-auto'} disabled={locked} onClick={() => setConfirmation(notifications.map(n=>n.id))}><Trash2 size={15}/>Tümünü Sil</button>
        </>}
      </div>}
      {error && <p role="alert" className="px-4 py-2 text-sm text-red-600">{error} <button className="underline" onClick={list.reload} disabled={locked}>Tekrar dene</button></p>}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-5" aria-busy={busy || loading}>
        {!total && !error && <div className="grid h-full place-content-center justify-items-center gap-2 text-center">
          {loading ? <p>Bildirimler yükleniyor...</p> : <>
            <BellOff size={48} className="mb-2 text-slate-400"/>
            <h3 className="font-bold">Henüz bildiriminiz yok</h3>
            <p className="text-sm text-slate-500">Yeni bildirimler burada görünecek</p>
          </>}
        </div>}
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
