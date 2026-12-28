'use client'

// Mobile reference: components/homePage/modal/NotificationModal.tsx (card, time label, toolbar, delete
// confirmation). The bell panel and the notifications page draw the same parts from here.
import { useEffect, useRef, useState } from 'react'
import {
  IonCalendar, IonChatbubble, IonCheckbox, IonCheckboxOutline, IonCheckmark, IonCheckmarkDone, IonChevronDown, IonChevronUp, IonClose,
  IonNotifications, IonNotificationsOff, IonPricetag, IonSettings, IonSquareOutline, IonTrash, IonTrashOutline, IonWallet,
} from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
import { useInbox, type InboxItem } from '@/lib/useInbox'
import { Loader } from '@/components/shared/Loader'

type List = ReturnType<typeof useInbox>
/** What a card and a toolbar need; both the panel and the page pass their useInbox() result. */
export type NoticeList = Pick<List, 'notifications' | 'selected' | 'selectedUnread' | 'unreadCount' | 'selecting' | 'busy' | 'loading' | 'error' | 'reload' | 'pick' | 'selectMode' | 'update' | 'open' | 'markAllRead'>

export const INBOX_LOADING = 'Bildirimler yükleniyor...'
export const INBOX_EMPTY_TITLE = 'Henüz bildiriminiz yok'
export const INBOX_EMPTY_TEXT = 'Yeni bildirimler burada görünecek'

const kinds = {
  appointment: [IonCalendar, 'Randevu', 'text-[#3B82F6]', 'max-lg:bg-[#3B82F6]/[0.08]', 'max-lg:bg-[#3B82F6]/[0.06] max-lg:text-blue-700 dark:max-lg:text-blue-300'],
  offer: [IonPricetag, 'Teklif', 'text-[#10B981]', 'max-lg:bg-[#10B981]/[0.08]', 'max-lg:bg-[#10B981]/[0.06] max-lg:text-emerald-700 dark:max-lg:text-emerald-300'],
  message: [IonChatbubble, 'Mesaj', 'text-[#FFC507]', 'max-lg:bg-[#FFC507]/[0.08]', 'max-lg:bg-[#FFC507]/[0.06] max-lg:text-amber-800 dark:max-lg:text-brand-500'],
  transaction: [IonWallet, 'İşlem', 'text-[#F59E0B]', 'max-lg:bg-[#F59E0B]/[0.08]', 'max-lg:bg-[#F59E0B]/[0.06] max-lg:text-amber-800 dark:max-lg:text-amber-300'],
  system: [IonSettings, 'Sistem', 'text-[#64748B]', 'max-lg:bg-[#64748B]/[0.08]', 'max-lg:bg-[#64748B]/[0.06] max-lg:text-slate-600 dark:max-lg:text-slate-300'],
  other: [IonNotifications, 'Bildirim', 'text-[#64748B]', 'max-lg:bg-[#64748B]/[0.08]', 'max-lg:bg-[#64748B]/[0.06] max-lg:text-slate-600 dark:max-lg:text-slate-300'],
} as const
const action = 'inline-flex items-center justify-center gap-1.5 rounded-xl min-h-11 px-2.5 text-xs font-semibold disabled:opacity-50 max-lg:gap-1 max-lg:rounded-lg'
const secondary = action + ' bg-slate-100 text-slate-800'
export const inboxMark = action + ' bg-emerald-700 text-white'
export const inboxRemove = action + ' bg-red-600 text-white'

/** Mobile: "{n} bildirim • {m} okunmamış", "{n} bildirim" or "Bildirim yok". */
export function inboxSubtitle(total: number, unread: number) {
  return total ? total + ' bildirim' + (unread ? ' • ' + unread + ' okunmamış' : '') : 'Bildirim yok'
}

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

export function NoticeCard({ item, list }: { item: InboxItem; list: NoticeList }) {
  const [expanded, expand] = useState(false)
  const [Icon, label, tone, box, chip] = kinds[Object.hasOwn(kinds, item.type) ? item.type as keyof typeof kinds : 'other']
  const selected = list.selected.includes(item.id)
  const locked = list.busy || list.loading
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const origin = useRef({x:0, y:0})
  const cancel = () => clearTimeout(press.current)
  useEffect(() => cancel, [])
  return <article className={'relative rounded-2xl border shadow-sm max-lg:overflow-hidden ' +
    (selected ? 'border-blue-500 bg-[#EBF5FF] ring-1 ring-blue-500' : 'border-slate-200 bg-white dark:border-th-border/30 dark:bg-th-bg')}>
    {!item.read && <span aria-hidden className="absolute left-0 inset-y-3 w-1 rounded-r bg-[#FFC507] max-lg:inset-y-0 max-lg:rounded-none" />}
    <button type="button" disabled={locked} aria-label={item.title} aria-pressed={list.selecting ? selected : undefined}
      className="flex w-full select-none items-start gap-2 rounded-2xl p-3 pl-4 text-left touch-pan-y sm:gap-3 sm:p-4 max-lg:gap-3 max-lg:p-3.5"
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
      {list.selecting && <span aria-hidden className={cn('mt-2 grid size-[22px] shrink-0 place-items-center rounded-full border-2 max-lg:mt-[11px]', selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-400')}>{selected && <IonCheckmark size={14} />}</span>}
      <span className={cn('relative grid size-10 shrink-0 place-items-center max-lg:size-11 max-lg:rounded-[14px]', tone, box)}>
        <Icon size={26} className="max-lg:size-5" />
        {!item.read && <span className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white max-lg:-right-0.5 max-lg:-top-0.5 max-lg:size-2" />}
      </span>
      <span className={'min-w-0 flex-1 ' + (selected ? 'text-slate-900' : 'text-slate-900 dark:text-th-fg')}>
        <span className={'flex items-start justify-between gap-2 ' + (!list.selecting ? 'pr-8' : '')}>
          <span className={'min-w-0 break-words text-sm ' + (item.read ? 'font-medium ' : 'font-bold ') +
            (expanded ? '' : 'line-clamp-2')}>{item.title}</span>
          <span className="shrink-0 pt-0.5 text-[11px] opacity-70 max-lg:font-medium">{timeLabel(item.createdAt)}</span>
        </span>
        {item.message && <span className={'mt-1.5 break-words text-[13px] leading-5 opacity-80 max-lg:mt-1 max-lg:leading-[18px] ' +
          (expanded ? 'block whitespace-pre-wrap' : 'line-clamp-2')}>{item.message}</span>}
        <span className={cn('mt-2 inline-block rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 max-lg:px-2.5', chip, selected && 'dark:max-lg:text-slate-700')}>{label}</span>
      </span>
    </button>
    {!list.selecting && <button type="button" aria-label={item.title + ' bildirimini sil'} disabled={locked}
      className="absolute right-0 top-0 grid size-11 place-items-center text-slate-500 hover:text-red-600"
      onClick={() => void list.update([item.id], true)}><IonClose size={16}/></button>}
    {item.message.length > 60 && <button type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}
      className="absolute bottom-1 right-3 flex min-h-10 items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-500">
      {expanded ? <>Daha az göster <IonChevronUp size={14}/></> : <>Devamını oku <IonChevronDown size={14}/></>}
    </button>}
  </article>
}

/** Mobile header actions: Seç / Tümü Okundu / Tümünü Sil, and in selection mode Tümü-Hiçbiri, count, Okundu, Sil. */
export function InboxToolbar({ list, onClearAll, className = '' }: { list: NoticeList; onClearAll: () => void; className?: string }) {
  const { notifications, selected, selecting, busy, loading, selectedUnread, unreadCount } = list
  if (!notifications.length) return null
  const locked = loading || busy
  const all = selected.length === notifications.length
  return <div className={className}>
    {selecting ? <>
      <button type="button" className={secondary} disabled={locked} onClick={() => list.pick(all ? [] : notifications.map(n=>n.id))}>
        {all ? <IonCheckbox size={16}/> : <IonSquareOutline size={16}/>}{all ? 'Hiçbiri' : 'Tümü'}
      </button>
      <span aria-label={selected.length + ' seçili'} className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800 max-lg:rounded-xl max-lg:bg-blue-600 max-lg:px-2.5 max-lg:text-white">{selected.length}</span>
      {selected.length > 0 && <>
        <button type="button" className={inboxMark} disabled={locked || !selectedUnread.length} onClick={() => void list.update(selectedUnread)}><IonCheckmarkDone size={16}/>Okundu</button>
        <button type="button" className={inboxRemove} disabled={locked} onClick={() => void list.update(selected,true)}><IonTrashOutline size={16}/>Sil</button>
      </>}
      <button type="button" className={secondary + ' ml-auto max-lg:min-w-11 max-lg:bg-transparent max-lg:p-0'} aria-label="Seçimden çık" disabled={locked}
        onClick={() => { list.pick([]); list.selectMode(false) }}><span className="grid place-items-center max-lg:size-7 max-lg:rounded-full max-lg:bg-slate-100 max-lg:text-slate-600"><IonClose size={18}/></span></button>
    </> : <>
      <button type="button" className={secondary} disabled={locked} onClick={() => list.selectMode(true)}><IonCheckboxOutline size={16}/>Seç</button>
      {unreadCount > 0 && <button type="button" className={inboxMark} disabled={locked} onClick={() => void list.markAllRead()}><IonCheckmarkDone size={16}/>Tümü Okundu</button>}
      <button type="button" className={inboxRemove + ' lg:ml-auto'} disabled={locked} onClick={onClearAll}><IonTrashOutline size={16}/>Tümünü Sil</button>
    </>}
  </div>
}

/** The load error with the retry of the panel. */
export function InboxError({ list, className = '' }: { list: NoticeList; className?: string }) {
  if (!list.error) return null
  return <p role="alert" className={'px-4 py-2 text-sm text-red-600 ' + className}>{list.error} <button type="button" className="underline" onClick={list.reload} disabled={list.busy || list.loading}>Tekrar dene</button></p>
}

/** Mobile: "Bildirimler yükleniyor...", then "Henüz bildiriminiz yok / Yeni bildirimler burada görünecek". An error is not an empty inbox. */
export function InboxEmpty({ loading, failed }: { loading: boolean; failed: boolean }) {
  if (failed) return null
  return <div className="grid h-full min-h-40 place-content-center justify-items-center gap-2 text-center">
    {loading ? <Loader label={INBOX_LOADING} /> : <>
      <span className="mb-2 grid place-items-center text-slate-400 max-lg:mb-3 max-lg:size-[100px] max-lg:rounded-full max-lg:bg-slate-100 dark:max-lg:bg-th-overlay/10"><IonNotificationsOff size={48} className="max-lg:size-14"/></span>
      <h3 className="font-bold max-lg:text-lg">{INBOX_EMPTY_TITLE}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400">{INBOX_EMPTY_TEXT}</p>
    </>}
  </div>
}

/** The only confirmation of the inbox: "Tümünü Sil". Single and selected deletions go at once, like mobile. */
export function ConfirmDelete({ total, cancel, confirm }: {total:number; cancel:()=>void; confirm:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="clear-inbox" className="m-auto w-[90vw] max-w-sm rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
    onCancel={cancel} onClick={e => { if (e.target === e.currentTarget) cancel() }}>
    <div className="space-y-4 p-6 text-center">
      <span className="mx-auto grid place-items-center text-red-600 max-lg:size-16 max-lg:rounded-full max-lg:bg-red-500/[0.08]"><IonTrash size={32} /></span>
      <h3 className="text-lg font-bold max-lg:text-xl" id="clear-inbox">Tüm Bildirimleri Sil</h3>
      <p className="max-lg:text-sm max-lg:text-slate-600 dark:max-lg:text-th-fg-sub">{total} bildirim kalıcı olarak silinecek. Bu işlem geri alınamaz.</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={secondary + ' max-lg:min-h-12 max-lg:!rounded-[14px] max-lg:text-[15px]'} onClick={cancel}>Vazgeç</button>
        <button type="button" className={inboxRemove + ' max-lg:min-h-12 max-lg:!rounded-[14px] max-lg:text-[15px]'} onClick={confirm}><IonTrashOutline size={18} className="lg:hidden"/>Tümünü Sil</button>
      </div>
    </div>
  </dialog>
}
