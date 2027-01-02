'use client'
// Mobile reference: app/(user)/OdemeTakibi.tsx "Bekleyen" tab and components/payment/OdemeTakibiKartlari.tsx.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  IonChevronDown, MciArrowTopRight, MciBellOutline, MciBellRingOutline, MciCalendarBlankOutline, MciCalendarClockOutline, MciCarOutline, MciCardTextOutline, MciCarSide, MciCashFast,
  MciCellphoneMessage, MciCheck, MciCheckCircle, MciCheckCircleOutline, MciCreditCardOutline, MciLockCheckOutline, MciLockOpenVariantOutline, MciPhoneOutline, MciPound, MciShieldHalfFull,
  MciTicketPercentOutline, MciWalletOutline, type LucideIcon,
} from '@/components/icons/mobil'
import { api, panel, mobileButton as btn } from '@/lib/mobil'
import { appointmentTimeLabel, earningsSlot, pendingDeadline, calcEarnings, pendingAction, type Earnings, type PendingAppointment } from '@/lib/earningsRules'
import { money, remainingText } from '@/lib/paymentStatus'
import { cn } from '@/lib/utils'
import { PaymentDialog, type PaymentCard } from '../profilim/randevular/PaymentStatus'
import { useBusiness } from './BusinessProvider'
import { Plate } from './PanelFlow'

export type PendingRow = PaymentCard & PendingAppointment & {
  services: string[]
  serviceItems?: { name: string; price: number }[]
}
type Visit = Omit<PaymentCard, 'status'> & { serviceItems?: { name: string; price: number }[]; services?: string[] }

export type Tone = 'green' | 'sky' | 'amber' | 'red' | 'gray'
const TONES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  sky: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  amber: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  gray: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
}
const STATUS: Record<string, { label: string; tone: Tone }> = {
  'Onaylandı': { label: 'ONAYLANDI', tone: 'green' },
  'İşlem Başladı': { label: 'İŞLEM BAŞLADI', tone: 'sky' },
  'Araç Hazır': { label: 'ARAÇ HAZIR', tone: 'sky' },
  'Tarih Belirlendi': { label: 'TARİH ÖNERDİNİZ', tone: 'sky' },
}
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'
const second = focus + ' inline-flex min-h-11 lg:min-h-12 items-center justify-center gap-1.5 rounded-xl border border-th-border/25 px-3 text-sm lg:text-base font-semibold hover:border-brand-500 max-lg:min-h-[46px] max-lg:flex-1 max-lg:whitespace-nowrap max-lg:rounded-[15px] max-lg:border-mobile-line max-lg:px-2.5 max-lg:text-[13px] max-lg:font-extrabold dark:border-th-border/25'
/** The yellow button beside it, same measures on the phone (OdemeTakibiKartlari.tsx btn). */
const first = ' max-lg:min-h-[46px] max-lg:flex-1 max-lg:whitespace-nowrap max-lg:rounded-[15px] max-lg:px-2.5 max-lg:text-[13px] max-lg:font-extrabold'

/** 21 Ara Pzt · 10:00–10:30 */
export function slotText(slot?: { date?: string; timeSlot?: string } | null, startOnly = false) {
  const date = new Date((slot?.date || '').slice(0, 10))
  if (Number.isNaN(date.getTime())) return ''
  const time = startOnly ? slot?.timeSlot?.split('-')[0].trim() : slot?.timeSlot?.replace('-', '–')
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' }) + (time ? ' · ' + time : '')
}
/** Brand and the first two words of the model. */
export const carText = (a?: { vehicleBrand?: string; vehicleModel?: string } | null) =>
  [a?.vehicleBrand, a?.vehicleModel?.trim().split(/\s+/).slice(0, 2).join(' ')].filter(Boolean).join(' ')

export function CardFrame({ tone, label, side, children }: { tone: Tone; label: string; side?: string; children: ReactNode }) {
  return (
    <article className={cn(panel, 'min-w-0 space-y-0 overflow-hidden p-0 max-lg:rounded-3xl max-lg:shadow-[0_10px_18px_rgba(100,116,139,0.12)]')}>
      <div data-tone={tone} className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 text-xs lg:text-sm font-bold max-lg:py-[11px]', TONES[tone])}>
        <span className="max-lg:flex max-lg:items-center max-lg:gap-2 max-lg:font-extrabold max-lg:tracking-wide"><span aria-hidden className="size-2 rounded-full bg-current lg:hidden" />{label}</span>{side && <span className="font-semibold tabular-nums">{side}</span>}
      </div>
      <div className="space-y-3 p-4 max-lg:space-y-3.5">{children}</div>
    </article>
  )
}

export function Identity({ tone, name, id, car, service, plate }: { tone: Tone; name: string; id?: number; car?: string; service?: string; plate?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-14 shrink-0 place-items-center text-th-fg max-lg:size-9"><MciCarSide size={36} className="max-lg:size-7" /></span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2"><strong className="min-w-0 truncate max-lg:flex-1 max-lg:font-extrabold">{name}</strong>{id != null && <span className="shrink-0 rounded-md max-lg:rounded-lg max-lg:bg-gray-100 max-lg:px-2 max-lg:py-0.5 max-lg:text-[11px] max-lg:font-bold dark:max-lg:bg-th-overlay/10 bg-th-overlay/[0.025] px-1.5 text-xs lg:text-sm text-th-fg-sub">#{id}</span>}</div>
        {car && <span className="block truncate text-sm lg:text-base text-th-fg-sub max-lg:text-xs max-lg:font-medium">{car}</span>}
        <div className="flex flex-wrap items-center gap-1.5">
          {service && <span className={cn('rounded-md px-2 py-0.5 text-xs lg:text-sm font-bold max-lg:text-[11px] max-lg:font-extrabold', TONES[tone])}>{service.toLocaleUpperCase('tr-TR')}</span>}
          <Plate plate={plate} />
        </div>
      </div>
    </div>
  )
}

/** The last row is the amount that counts. */
export function Breakdown({ rows, children }: { rows: [string, string][]; children?: ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl bg-th-overlay/[0.025] p-3 text-sm lg:text-base max-lg:rounded-2xl max-lg:px-3.5 max-lg:text-[13px]">
      <dl className="space-y-1.5 tabular-nums max-lg:space-y-2">
        {rows.map(([label, value], i) => (
          <div key={label} className={cn('flex justify-between gap-3', i === rows.length - 1 ? 'font-bold' : 'text-th-fg-sub')}><dt>{label}</dt><dd className={cn('shrink-0', i === rows.length - 1 ? 'max-lg:text-[19px] max-lg:font-extrabold max-lg:leading-6' : 'max-lg:font-bold')}>{value}</dd></div>
        ))}
      </dl>
      {children}
    </div>
  )
}

export function DetailToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className={cn(focus, 'inline-flex min-h-11 lg:min-h-12 items-center gap-1 rounded-lg text-sm lg:text-base font-semibold text-th-fg-sub max-lg:text-xs max-lg:font-bold')}>
      {open ? 'Detayları gizle' : 'Detayları gör'}<IonChevronDown aria-hidden size={16} className={cn('transition-transform max-lg:size-[15px]', open && 'rotate-180')} />
    </button>
  )
}

export function Details({ visit, slot, method, children }: { visit?: Visit | null; slot: string; method?: string | null; children?: ReactNode }) {
  const facts: [string, string | undefined, LucideIcon][] = [
    ['Randevu', slot, MciCalendarClockOutline], ['Araç', carText(visit), MciCarOutline], ['Plaka', visit?.vehiclePlate?.toUpperCase(), MciCardTextOutline], ['Telefon', visit?.customerPhone, MciPhoneOutline],
    ['Ödeme', method === 'wallet' ? 'Platform kredisi' : method === 'card' ? 'Kart' : 'Serviste', MciWalletOutline], ['Randevu no', visit ? '#' + visit.id : '', MciPound],
  ]
  return (
    <div className="space-y-2 rounded-xl bg-th-overlay/[0.025] p-3 text-sm lg:text-base max-lg:rounded-none max-lg:border-t max-lg:border-mobile-line max-lg:bg-transparent max-lg:px-0 max-lg:pb-0 max-lg:pt-2.5 max-lg:text-xs dark:border-th-border/20">
      {visit?.serviceItems?.map((item, i) => <div key={i} className="flex justify-between gap-3"><span>{item.name}</span><span className="shrink-0 tabular-nums">{item.price > 0 ? money(item.price) : 'Ücretsiz'}</span></div>)}
      {facts.map(([label, value, Icon]) => value && <div key={label} className="flex justify-between gap-3"><span className="flex items-center gap-2 text-th-fg-sub max-lg:font-semibold"><Icon aria-hidden size={15} className="shrink-0 lg:hidden" />{label}</span><span className="min-w-0 break-words text-right max-lg:text-[13px] max-lg:font-bold">{value}</span></div>)}
      {children}
    </div>
  )
}

export function PaymentButton({ primary, disabled, onClick }: { primary?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={cn(primary ? btn : second, primary && 'gap-1.5 px-3 text-sm lg:text-base' + first)}><MciCashFast aria-hidden size={16} />Ödeme durumu</button>
}
/** Without a visit there is nothing to open: a disabled button stays in its place. */
export function VisitLink({ id }: { id?: number }) {
  const content = <><MciArrowTopRight aria-hidden size={16} />Randevuyu aç</>
  return id ? <Link href={'/profilim/randevular?appointmentId=' + id} className={second}>{content}</Link>
    : <button type="button" disabled className={second + ' disabled:opacity-50'}>{content}</button>
}

export function Empty({ Icon, title, text }: { Icon: LucideIcon; title: string; text: string }) {
  return (
    <div className={cn(panel, 'py-10 text-center')}>
      <Icon aria-hidden size={44} className="mx-auto text-th-fg-sub max-lg:size-14" />
      <strong className="block max-lg:!mt-4 max-lg:text-[17px]">{title}</strong>
      <p className="max-lg:!mt-2 max-lg:!text-[13px] max-lg:!text-th-fg-sub">{text}</p>
    </div>
  )
}

/** The pending visits. The page owns the list, so its counts and totals follow every change made here. */
export default function EarningsPending({ rows, failed, change, onCompleted }: {
  rows: PendingRow[]
  /** The last read failed: no rows do not mean that there are none. */
  failed: boolean
  change: (update: (rows: PendingRow[]) => PendingRow[]) => void
  onCompleted: () => void
}) {
  const { say } = useBusiness()
  const [payment, showPayment] = useState<PendingRow | null>(null)
  const [busy, setBusy] = useState(0)
  const sending = useRef(false)
  const [reminder, setReminder] = useState<PendingRow | null>(null)
  const [reminderError, setReminderError] = useState('')
  const [reminded, setReminded] = useState<number[]>([])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    // Mobile OdemeTakibi updates the pending-card clock every second.
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  async function post(row: PendingRow, action: string, done: (reply: Reply) => void, failed: (message: string) => void) {
    if (sending.current) return
    sending.current = true
    setBusy(row.id)
    try {
      done(await api('appointments/' + row.id + '/' + action, 'POST', {}))
    } catch (e) {
      failed((e as Error).message)
    } finally {
      sending.current = false
      setBusy(0)
    }
  }
  function complete(row: PendingRow) {
    say('')
    return post(row, 'confirm-completion', reply => {
      const appointment = reply.appointment
      if (reply.success !== true || !appointment || Number(appointment.id) !== row.id || appointment.serviceCompletionConfirmed !== true ||
        !['İşlem Başladı', 'Araç Hazır', 'Tamamlandı'].includes(appointment.status)) {
        onCompleted()
        throw Error('Tamamlama yanıtı doğrulanamadı. Randevuyu kontrol edin.')
      }
      say(reply.message || 'Tamamlama onayınız kaydedildi.')
      change(list => list.map(item => item.id === row.id ? {
        ...item,
        status: appointment.status,
        completedByService: true,
        completedByUser: appointment.userCompletionConfirmed || item.completedByUser,
        updatedAt: appointment.updatedAt || new Date().toISOString(),
      } : item).filter(item => item.status !== 'Tamamlandı'))
      if (appointment.status === 'Tamamlandı') onCompleted()
    }, say)
  }
  function remind(row: PendingRow) {
    if (reminded.includes(row.id)) return
    setReminderError('')
    void post(row, 'send-reminder', reply => {
      if (reply.success !== true || Number(reply.data?.appointmentId) !== row.id || !reply.data?.smsSent || !reply.data?.notificationCreated)
        throw Error('Hatırlatma doğrulanamadı. Tekrar göndermeden önce randevuyu kontrol edin.')
      setReminded(list => [...list, row.id])
    }, setReminderError)
  }

  // Its own box: the spacing of the tab would move the windows from their place.
  return <div>
    {!rows.length ? !failed && <Empty Icon={MciCalendarBlankOutline} title="Bekleyen randevu yok" text="Onaylanmış randevularınız burada görünecek" /> : (
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {rows.map(row => (
          <PendingCard key={row.id} row={row} now={now} busy={busy} reminded={reminded.includes(row.id)}
            onComplete={() => void complete(row)} onRemind={() => { setReminderError(''); setReminder(row) }} onPayment={() => showPayment(row)} />
        ))}
      </div>
    )}
    {reminder && (
      <ReminderDialog id={reminder.id} sent={reminded.includes(reminder.id)} busy={!!busy} error={reminderError} close={() => setReminder(null)} send={() => remind(reminder)} />
    )}
    {payment && <PaymentDialog a={payment} role="servis" onClose={() => showPayment(null)} />}
  </div>
}
type Reply = {
  success?: boolean
  message?: string
  data?: { appointmentId?: number; smsSent?: boolean; notificationCreated?: boolean }
  appointment?: { id: number; status: string; serviceCompletionConfirmed?: boolean; userCompletionConfirmed?: boolean; updatedAt?: string }
}

function guarantee({ level, label, minimum, hoursLeft }: Earnings): [LucideIcon, string] {
  if (level === 'tam') return [MciLockCheckOutline, 'Müşteri artık iptal edemez; hakediş kesinleşti.']
  if (hoursLeft === 999) return [MciLockOpenVariantOutline, label]
  if (level === 'yok') return [MciLockOpenVariantOutline, 'Randevuya 24 saatten fazla var; müşteri ücretsiz iptal edebilir.']
  return [MciShieldHalfFull, label + ' ' + money(minimum)]
}

function PendingCard({ row, now, busy, reminded, onComplete, onRemind, onPayment }: {
  row: PendingRow; now: number; busy: number; reminded: boolean; onComplete: () => void; onRemind: () => void; onPayment: () => void
}) {
  const [open, setOpen] = useState(false)
  const earnings = calcEarnings(row, now)
  const action = pendingAction(row, earnings.hoursLeft)
  const deadline = pendingDeadline(row)
  const slot = earningsSlot(row)
  const status = STATUS[row.status] ?? { label: row.status.toLocaleUpperCase('tr-TR'), tone: 'sky' as const }
  const waiting = !!row.completedByService && !row.completedByUser
  const left = earnings.hoursLeft === 999 ? 'Tarih belirsiz' : appointmentTimeLabel(earnings.hoursLeft)
  const names = row.services.filter(Boolean)
  const [Guard, guard] = guarantee(earnings)
  const method: [LucideIcon, string] = row.paymentMethod === 'wallet' ? [MciTicketPercentOutline, 'Kredi'] : row.paymentMethod === 'card' ? [MciCreditCardOutline, 'Kart'] : [MciWalletOutline, 'Serviste']
  const Method = method[0]
  return (
    <CardFrame tone={earnings.hoursLeft <= 0 && !waiting ? 'red' : status.tone} label={status.label} side={[slotText(slot, true), left].filter(Boolean).join(' · ')}>
      <Identity tone={status.tone} name={row.customerName || 'Müşteri'} id={row.id} car={carText(row)} plate={row.vehiclePlate}
        service={names.length > 2 ? names.slice(0, 2).join(', ') + ' +' + (names.length - 2) : names.join(', ') || 'Oto yıkama'} />
      <Breakdown rows={[
        ['Müşterinin ödediği', money(earnings.amount)],
        [earnings.credit ? 'Kredi farkı' : 'Platform payı', '− ' + money(earnings.platform)],
        [earnings.credit ? 'Fatura tutarınız (KDV dahil)' : 'Size kalacak', money(earnings.expected)],
      ]}>
        <div className="flex items-start gap-2 border-t border-th-border/10 pt-2 text-xs lg:text-sm text-th-fg-sub">
          <Guard aria-hidden size={15} className="shrink-0 max-lg:size-3.5" />
          <span className="min-w-0 flex-1">{guard}</span>
          <span className="inline-flex shrink-0 items-center gap-1 max-lg:rounded-lg max-lg:border max-lg:border-mobile-line max-lg:bg-white max-lg:px-[7px] max-lg:py-0.5 max-lg:text-[11px] max-lg:font-bold dark:border-th-border/20 dark:bg-transparent"><Method aria-hidden size={13} />{method[1]}</span>
        </div>
      </Breakdown>
      {deadline !== null && (
        <div className="rounded-xl bg-sky-500/10 p-3">
          <p role="timer" className="font-semibold tabular-nums">Otomatik tamamlanmaya {remainingText(deadline - now)}</p>
          <p>Müşteri onaylarsa hemen tamamlanır; ödeme tamamlanmadan 24 saat sonra aktarılır.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {action === 'complete' && (
          <button type="button" className={btn + ' gap-1.5 text-sm lg:text-base' + first} disabled={!!busy} onClick={onComplete}><MciCheckCircleOutline aria-hidden size={16} />{busy === row.id ? 'Tamamlanıyor…' : 'Tamamla'}</button>
        )}
        {action === 'remind' && (
          // Not disabled once sent: the closed window gives the focus back to this button. It only opens the result.
          <button type="button" className={btn + ' gap-1.5 text-sm lg:text-base' + first} disabled={!!busy} aria-disabled={reminded || undefined} onClick={onRemind}>
            {reminded ? <MciCheck aria-hidden size={16} /> : <MciBellRingOutline aria-hidden size={16} />}{reminded ? 'Hatırlatıldı' : 'Müşteriye hatırlat'}
          </button>
        )}
        <PaymentButton primary={action === 'status'} onClick={onPayment} />
        <VisitLink id={row.id} />
      </div>
      <DetailToggle open={open} onToggle={() => setOpen(value => !value)} />
      {open && <Details visit={row} slot={slotText(slot)} method={row.paymentMethod} />}
    </CardFrame>
  )
}

function ReminderDialog({ id, sent, busy, error, close, send }: {
  id: number
  sent: boolean
  busy: boolean
  error: string
  close: () => void
  send: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="earnings-reminder-title"
      className="m-auto w-[92vw] max-w-sm rounded-2xl max-lg:rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
      onCancel={event => { event.preventDefault(); if (!busy) close() }}
      onClose={event => {
        // The browser may close a dialog on a second Escape without asking.
        if (event.currentTarget.open) return
        if (busy) event.currentTarget.showModal()
        else close()
      }}
      onClick={event => { if (!busy && event.target === event.currentTarget) close() }}
    >
      <div className="space-y-4 p-5 text-sm lg:text-base">
        <span aria-hidden className={cn('mx-auto grid size-14 place-items-center', sent ? 'text-emerald-600 dark:text-emerald-400' : 'text-th-fg max-lg:text-blue-600 dark:max-lg:text-blue-400')}>{sent ? <MciCheckCircle size={40} className="max-lg:size-11" /> : <MciBellRingOutline size={40} className="max-lg:size-7" />}</span>
        <h3 id="earnings-reminder-title" className="text-center text-lg font-bold" aria-live="polite">
          {sent ? 'Hatırlatma Gönderildi' : 'Müşteriye Hatırlat'}
        </h3>
        <p className="text-center">Randevu #{id}</p>
        {sent ? <>
          <p>Müşteriye bildirim ve SMS olarak hatırlatma gönderildi.</p>
          <p>Müşteri onaylarsa randevu hemen tamamlanır; ödemeniz 24 saat sonra aktarılır.</p>
          <button type="button" className={btn + ' w-full'} onClick={close}>Tamam</button>
        </> : <>
          <div className="flex items-center gap-2"><MciCellphoneMessage aria-hidden size={18} />SMS ile bildirim gönderilecek</div>
          <div className="flex items-center gap-2"><MciBellOutline aria-hidden size={18} />Push bildirim gönderilecek</div>
          <p>Müşteri onay verirse randevu hemen tamamlanır; ödemeniz 24 saatlik itiraz süresinden sonra hesabınıza aktarılır.</p>
          {error && <div role="alert" className="font-medium text-red-700 dark:text-red-400">{error}</div>}
          <div className="flex justify-end gap-3">
            <button type="button" className="min-h-11 lg:min-h-12 px-3 font-semibold" onClick={close} disabled={busy}>Vazgeç</button>
            <button type="button" className={btn} onClick={send} disabled={busy}>{busy ? 'Gönderiliyor…' : 'Gönder'}</button>
          </div>
        </>}
      </div>
    </dialog>
  )
}
