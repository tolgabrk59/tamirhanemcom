'use client'
// Mobile reference: components/servisPaneli/ServisPaneli.tsx (header, bell, summary strip, open switch) and DonemMenusu.tsx.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { IonCheckmark, IonChevronDown, IonNotifications, IonStar, MciCarWash, MciCheckBold, MciLock } from '@/components/icons/mobil'
import NotificationPanel from '@/components/layout/NotificationPanel'
import { mediaUrl } from '@/lib/businessRules'
import { panel } from '@/lib/mobil'
import { refreshBadge, useUnreadCount } from '@/lib/notification-badge'
import type { Account } from '@/lib/business-selection'
import { PERIODS, photoUrl, todayHours, type Period, type Service } from '@/lib/panelRules'
import { portalRoot } from '@/lib/portalRoot'
import { cn } from '@/lib/utils'
import { useBusiness, type BusinessService } from './BusinessProvider'
import { titleBellDrawn } from './titleBell'

// Before the browser paints, and silent on the server (the first draw of a page is the server's).
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function logoUrl(service?: Service | null) {
  const url = photoUrl(service)
  return url && mediaUrl({ id: 0, url })
}
/** 4,8 */
export const ratingText = (service?: Service | null) => Number(service?.rating || 0).toFixed(1).replace('.', ',')
/** Whole lira, like the mobile strip. */
export const lira = (value: number) => Math.round(value).toLocaleString('tr-TR') + ' ₺'

const chip = 'inline-flex items-center gap-1.5 rounded-full bg-white/45 px-2.5 py-1 text-xs lg:text-sm font-bold max-lg:gap-[5px] max-lg:rounded-[10px] max-lg:border max-lg:border-white/70 max-lg:bg-white/50 max-lg:px-[9px]'
/** Section title of the panel on the phone: the yellow bar before it (ServisPaneli.tsx:146-154 Bolum). From lg nothing changes. */
export const barTitle = "max-lg:flex max-lg:items-center max-lg:gap-2.5 max-lg:before:h-5 max-lg:before:w-1 max-lg:before:shrink-0 max-lg:before:rounded-full max-lg:before:bg-gradient-to-b max-lg:before:from-[#FFD32E] max-lg:before:to-[#FBC300] max-lg:before:content-['']"
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'

/**
  The bell of the panel title (ServisPaneli.tsx:642-652): the unread of the panel list in its name, 9+ over nine,
  read again whenever the panel comes into view (:344); the window is the notification panel of the home page, over
  the panel (:922-929). The list is the server's /notifications for the signed-in account, like :221.
*/
export function PanelBell() {
  const { session } = useBusiness()
  const account = session.account
  // While this bell is on the page, the header and the rail hide theirs (titleBell.ts).
  useBeforePaint(() => { titleBellDrawn(true); return () => titleBellDrawn(false) }, [])
  if (!account) return null
  return <PanelTrigger key={[account.id, account.service?.id].join('/')} account={account} />
}

function PanelTrigger({ account }: { account: Account }) {
  const unread = useUnreadCount(true)
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => { refreshBadge() }, [])
  const opened = useRef(false)
  // The focus goes back once the window is out of the page: an effect after the commit that removed it. A frame
  // asked for at the close can run before that commit, while the modal dialog still makes the rest of the page
  // inert, and that focus is lost.
  useEffect(() => {
    if (open) { opened.current = true; return }
    if (opened.current) { opened.current = false; trigger.current?.focus({ preventScroll: true }) }
  }, [open])
  const close = useCallback(() => show(false), [])
  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-panel-bell
        data-tour="notification"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Bildirimler, ${unread} okunmamış` : 'Bildirimler'}
        onClick={() => show(true)}
        className={cn(focus, 'relative grid size-[46px] shrink-0 place-items-center rounded-2xl border border-white/80 bg-white/50 text-mobile-ink transition-colors hover:bg-white/70')}
      >
        <IonNotifications aria-hidden size={20} />
        {unread > 0 && (
          <span
            data-panel-bell-badge
            className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-[#FFE27A] bg-[#EF4444] px-1 text-[10px] font-bold text-white"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && createPortal(<NotificationPanel account={account} close={close} />, portalRoot())}
    </>
  )
}

export default function PanelHero({ name, service, now = new Date() }: { name: string; service: BusinessService; now?: Date }) {
  const logo = logoUrl(service)
  const reviews = Number(service.ratingCount || 0)
  const open = service.available !== false
  const closing = todayHours(service, now).split('–')[1]
  return (
    // The bottom space is for the summary strip that lies over it.
    <section data-panel-hero className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFDD55] via-[#FBC300] to-[#FBC300] px-5 pb-20 pt-5 text-mobile-ink max-lg:-mx-4 max-lg:rounded-b-[36px] max-lg:rounded-t-none max-lg:px-[18px] max-lg:pb-24 md:max-lg:-mx-6">
      <span aria-hidden className="absolute -right-12 -top-16 size-44 rounded-full bg-white/20 max-lg:-right-[70px] max-lg:-top-[110px] max-lg:size-60" />
      <span aria-hidden className="absolute -bottom-[60px] -left-10 size-[150px] rounded-full border-[26px] border-white/15 lg:hidden" />
      <div className="relative flex items-center gap-4 max-lg:gap-[13px]">
        <span className="grid size-[60px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-white shadow-sm max-lg:rounded-[20px] max-lg:border-[3px] max-lg:border-white max-lg:shadow-[0_8px_12px_rgba(122,82,0,0.25)]">
          {logo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={logo} alt="" className="size-full object-cover" />
            : <MciCarWash aria-hidden size={28} className="text-[#FBC300]" />}
        </span>
        <div className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold tracking-widest">SERVİS PANELİ</span>
          <h1 className="font-display text-xl font-extrabold max-lg:text-[21px] max-lg:leading-7 md:text-2xl lg:text-3xl">{name}</h1>
          <div className="mt-1.5 flex flex-wrap gap-2 max-lg:gap-1.5">
            <span className={chip}><IonStar aria-hidden size={12} className="max-lg:size-[11px]" />{reviews > 0 ? ratingText(service) + ' · ' + reviews + ' yorum' : 'Yorum yok'}</span>
            <span className={chip}>
              <span aria-hidden className={cn('size-2 rounded-full max-lg:size-[7px]', open ? 'bg-emerald-600' : 'bg-red-600')} />
              {open ? (closing ? 'Açık · ' + closing : 'Açık') : 'Kapalı'}
            </span>
          </div>
        </div>
        <PanelBell />
      </div>
    </section>
  )
}

const card = 'min-w-0 rounded-2xl border border-mobile-line bg-white text-center shadow-[0_8px_24px_rgba(90,90,90,0.10)] dark:border-th-border/30 dark:bg-th-bg max-lg:rounded-[20px] max-lg:border-white max-lg:px-3 max-lg:py-3.5 max-lg:text-left max-lg:shadow-[0_10px_16px_rgba(148,107,0,0.16)]'
const label = 'flex min-h-11 lg:min-h-12 items-center justify-center gap-1 px-1 text-xs lg:text-sm font-semibold text-th-fg-sub max-lg:min-h-5 max-lg:justify-start max-lg:px-0 max-lg:text-[11px]'

/** A number that is not read yet is a dash, never a zero. */
export function SummaryStrip({ today, pending, amount, period, onPeriod }: {
  today: number | null
  pending: number | null
  amount: number | null
  period: Period
  onPeriod: (value: Period) => void
}) {
  const value = (text: string) => <strong className={cn('block break-words px-1 font-display font-extrabold tabular-nums text-th-fg max-lg:px-0', text.length > 9 ? 'text-[13px] leading-8 sm:text-2xl' : text.length > 5 ? 'text-base leading-8 sm:text-2xl lg:leading-8' : 'text-[22px] leading-8 sm:text-2xl')}>{text}</strong>
  const unit = (text: string) => <span className="block pb-3 text-xs lg:text-sm text-th-fg-sub max-lg:pb-0 max-lg:text-[11px] max-lg:font-semibold max-lg:leading-4">{text}</span>
  const total = amount === null ? '–' : lira(amount)
  return (
    <div data-summary className="relative -mt-[76px] grid grid-cols-3 gap-2 px-2 max-lg:-mt-24 max-lg:gap-2.5 max-lg:px-0 sm:gap-4 sm:px-5 lg:col-span-2">
      {[['Bugün', today, 'randevu'], ['Sizi bekleyen', pending, 'işlem']].map(([title, count, what]) => (
        <Link key={title} href="/profilim/randevular" className={cn(card, focus)}>
          <span className={label}>{title}</span>
          {value(String(count ?? '–'))}
          {unit(String(what))}
        </Link>
      ))}
      <div className={cn(card, 'relative')}>
        <PeriodMenu period={period} onPick={onPeriod} />
        <Link href="/isletmem/kazanc" className={cn('block rounded-b-2xl', focus)}>
          {value(total)}
          {unit('hakediş')}
        </Link>
      </div>
    </div>
  )
}

function PeriodMenu({ period, onPick }: { period: Period; onPick: (value: Period) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); close() }
    if (event.key === 'Tab') setOpen(false)
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
    const at = items.findIndex(item => item === document.activeElement)
    items[(at + step + items.length) % items.length]?.focus()
  }
  const name = PERIODS.find(p => p.key === period)?.label
  return (
    <div ref={box}>
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Hakediş dönemi: ${name}. Değiştir`}
        onClick={() => setOpen(value => !value)} className={cn(label, focus, 'w-full rounded-t-2xl max-lg:relative max-lg:z-10 max-lg:-my-3 max-lg:min-h-11')}>
        <span className="flex min-w-0 items-center gap-1 max-lg:-ml-1.5 max-lg:gap-[3px] max-lg:rounded-lg max-lg:bg-slate-100 max-lg:px-1.5 max-lg:py-0.5 dark:max-lg:bg-th-overlay/10">{name}<IonChevronDown aria-hidden size={14} className={cn('shrink-0 transition-transform max-lg:size-3', open && 'rotate-180')} /></span>
      </button>
      {open && (
        <div role="menu" aria-label="Hakediş dönemi" onKeyDown={onKeyDown} className="absolute right-0 top-11 z-20 w-48 rounded-2xl border border-mobile-line bg-white p-1.5 text-left shadow-xl dark:border-th-border/40 dark:bg-th-bg max-lg:rounded-[18px]">
          <span aria-hidden className="block px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-th-fg-sub lg:hidden">Hakediş dönemi</span>
          {PERIODS.map(p => (
            <button key={p.key} type="button" role="menuitemradio" aria-checked={p.key === period} tabIndex={-1}
              onClick={() => { onPick(p.key); close() }}
              className={cn(focus, 'flex min-h-11 lg:min-h-12 w-full items-center justify-between rounded-xl px-3 text-sm lg:text-base font-semibold text-th-fg hover:bg-brand-500/10 max-lg:px-2.5 max-lg:font-medium', p.key === period && 'bg-brand-500/15 max-lg:font-bold')}>
              {p.label}{p.key === period && <IonCheckmark aria-hidden size={16} className="max-lg:size-5 max-lg:rounded-full max-lg:bg-mobile-brand max-lg:p-[3px] max-lg:text-mobile-ink" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Opens and closes the business for bookings; the switch moves at once and goes back when the save fails. */
export function OpenSwitch() {
  const { service, busy, save, say } = useBusiness()
  const [wanted, setWanted] = useState<boolean | null>(null)
  const sending = useRef(false)
  // A newer record decides again.
  useEffect(() => { if (!sending.current) setWanted(null) }, [service])
  if (!service) return null
  const open = wanted ?? service.available !== false
  async function apply(available: boolean) {
    if (sending.current || !service) return
    sending.current = true
    setWanted(available)
    const saved = await save('services/' + service.id, 'PUT', { data: { available } }, { done: '' })
    sending.current = false
    if (saved) return
    setWanted(null)
    say({ title: 'Kaydedilemedi', message: 'Durum değiştirilemedi. Bağlantınızı kontrol edip yeniden deneyin.', tone: 'error' })
  }
  function toggle() {
    if (!open) return void apply(true)
    say({
      title: 'Randevuya kapat',
      message: 'Siz yeniden açana kadar müşteriler işletmenize randevu alamaz. Mevcut randevularınız etkilenmez.',
      buttons: [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: () => void apply(false) }],
    })
  }
  const Icon = open ? MciCheckBold : MciLock
  return (
    <div className={cn(panel, 'flex items-center gap-3 space-y-0 max-lg:-mt-2 max-lg:rounded-[22px] max-lg:px-4 max-lg:py-3.5 lg:col-span-2 lg:p-5')}>
      <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center max-lg:size-6', open ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}><Icon size={28} className="max-lg:size-5" /></span>
      <div className="min-w-0 flex-1">
        <strong className="max-lg:text-[15px] max-lg:font-extrabold">{open ? 'Randevuya açık' : 'Randevuya kapalı'}</strong>
        <p id="open-switch-text" className="max-lg:!text-xs max-lg:!font-medium max-lg:!text-th-fg-sub">{open ? 'Müşteriler işletmenize randevu alabilir' : 'Yeniden açana kadar randevu alınamaz'}</p>
      </div>
      <button type="button" role="switch" aria-checked={open} aria-label="Randevuya açık" aria-describedby="open-switch-text" disabled={busy} onClick={toggle}
        className={cn(focus, 'grid min-h-11 lg:min-h-12 shrink-0 place-items-center rounded-xl px-1 disabled:opacity-60')}>
        <span aria-hidden className={cn('block h-7 w-12 rounded-full p-0.5 transition-colors', open ? 'bg-emerald-600' : 'bg-gray-400')}>
          <span className={cn('block size-6 rounded-full bg-white shadow transition-transform', open && 'translate-x-5')} />
        </span>
      </button>
    </div>
  )
}
