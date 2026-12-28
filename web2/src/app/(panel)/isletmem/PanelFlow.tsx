'use client'
// Mobile reference: components/servisPaneli/BugununAkisi.tsx.
import { Fragment } from 'react'
import Link from 'next/link'
import {
  IonCheckmarkDone, MciArrowRight, MciBellRing, MciCalendarArrowRight, MciCalendarCheckOutline, MciCalendarWeek, MciCarWash, MciCheckBold, MciClockFast, MciClockOutline,
  MciLock, MciLockClock, type LucideIcon,
} from '@/components/icons/mobil'
import { panel } from '@/lib/mobil'
import type { flowCounts } from '@/lib/panelRules'
import { cn } from '@/lib/utils'
import { barTitle } from './PanelHero'

type Flow = ReturnType<typeof flowCounts>
type State = 'done' | 'ongoing' | 'due' | 'next' | 'future' | 'closed'
/** icon: the colour of the bare icon; solid: the bar and the tag of a card, for the states that draw them. */
const STATES: Record<State, { icon: string; solid: string; pill: string; border: string; Icon: LucideIcon }> = {
  done: { icon: 'text-emerald-600 dark:text-emerald-400', solid: 'bg-[#10B981]', pill: '', border: '', Icon: MciCheckBold },
  ongoing: { icon: 'text-sky-600 dark:text-sky-400', solid: 'bg-[#0EA5E9]', pill: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300', border: 'border-sky-500', Icon: MciCarWash },
  due: { icon: 'text-amber-700 dark:text-amber-400', solid: 'bg-[#F59E0B]', pill: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', border: 'border-amber-500', Icon: MciBellRing },
  next: { icon: 'text-amber-600 dark:text-brand-500', solid: 'bg-[#FFC507]', pill: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', border: 'border-[#FFC507]', Icon: MciClockFast },
  future: { icon: 'text-blue-600 dark:text-blue-400', solid: '', pill: 'bg-blue-50 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300', border: 'border-mobile-line dark:border-th-border/30', Icon: MciClockOutline },
  closed: { icon: 'text-th-fg-sub', solid: '', pill: '', border: 'border-mobile-line dark:border-th-border/30', Icon: MciLock },
}
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'
const time = (date: Date) => date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })

function originalDay(date: Date, now: Date) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const diff = (day(now) - day(date)) / 86400000
  if (diff === 1) return 'Dün'
  if (diff === -1) return 'Yarın'
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}
function waitText(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000))
  const parts = [minutes >= 60 && Math.floor(minutes / 60) + ' sa', minutes % 60 > 0 && minutes % 60 + ' dk']
  return minutes ? parts.filter(Boolean).join(' ') + ' sonra' : 'şimdi'
}

export function Plate({ plate, muted }: { plate?: string | null; muted?: boolean }) {
  if (!plate) return null
  return (
    <span className={cn('inline-flex shrink-0 items-stretch overflow-hidden rounded border border-gray-400 bg-white text-xs font-bold text-gray-900 max-lg:rounded-md max-lg:border-[1.5px] max-lg:border-mobile-text max-lg:text-[10px] max-lg:tracking-wide max-lg:text-mobile-text', muted && 'opacity-60')}>
      <span aria-hidden className="flex items-center bg-blue-800 px-1 text-[9px] text-white max-lg:bg-[#2F5BD3] max-lg:px-[3px] max-lg:text-[7px]">TR</span>
      <span className="px-1.5 py-0.5 max-lg:px-[5px]">{plate.toUpperCase()}</span>
    </span>
  )
}

export default function PanelFlow({ flow, now, hoursState }: { flow: Flow; now: Date; hoursState: 'loading' | 'ready' | 'error' }) {
  const closed = flow.items.length - flow.today
  const states = flow.items.map((item): State => 'block' in item ? 'closed' : item.state)
  const upcoming = flow.items.findIndex((item, i) => states[i] === 'next' || states[i] === 'future' || (states[i] === 'closed' && item.at > now))
  const counters: [number, string, State][] = [[flow.finished, 'biten', 'done'], [flow.underway, 'süren', 'ongoing'], [flow.waiting, 'sırada', 'next']]
  const footer: [string, number, LucideIcon][] = [['Yarın', flow.tomorrow, MciCalendarArrowRight], ['Bu hafta', flow.weekRemaining, MciCalendarWeek]]
  return (
    // From lg, while "Şimdi yapılacaklar" is idle, the flow heads the right column over two rows (PanelDashboard.tsx).
    <section aria-labelledby="flow-title" className="min-w-0 space-y-3 lg:group-has-[[data-todo-idle]]/panel:col-start-2 lg:group-has-[[data-todo-idle]]/panel:row-span-2">
      <h2 id="flow-title" className={barTitle + ' lg:flex lg:min-h-11 lg:items-center lg:text-lg'}>Bugünün akışı</h2>
      <div className={cn(panel, 'space-y-0 overflow-hidden p-0 max-lg:rounded-[28px] max-lg:shadow-[0_14px_22px_rgba(100,116,139,0.14)]')}>
        <div className="space-y-3 bg-gradient-to-br from-[#FFF4CC] to-white p-4 dark:from-brand-500/15 dark:to-transparent max-lg:space-y-2.5 max-lg:px-3.5 max-lg:pb-3 max-lg:pt-[13px]">
          <div className="flex items-center gap-3 max-lg:gap-[11px]">
            <span className="w-12 shrink-0 overflow-hidden rounded-xl bg-white text-center text-mobile-ink shadow-sm max-lg:w-11 max-lg:rounded-[13px] max-lg:border max-lg:border-[#FDE68A]">
              <span className="block bg-[#FFC507] text-[11px] font-bold max-lg:text-[9px] max-lg:leading-4 max-lg:tracking-wider">{now.toLocaleDateString('tr-TR', { month: 'short' }).toLocaleUpperCase('tr-TR')}</span>
              <span className="block py-0.5 text-xl font-extrabold max-lg:text-[19px] max-lg:leading-[26px]">{now.getDate()}</span>
            </span>
            <div className="min-w-0 flex-1">
              <strong className="block max-lg:font-extrabold max-lg:leading-5">{now.toLocaleDateString('tr-TR', { weekday: 'long' })}</strong>
              <p className="max-lg:!text-xs max-lg:!font-semibold max-lg:!text-th-fg-sub">{flow.today > 0
                ? flow.today + ' randevu' + (closed > 0 ? ' · ' + closed + ' kapalı saat' : '')
                : closed > 0 ? closed + ' kapalı saat' : 'Randevu yok'}</p>
            </div>
            <time className="rounded-full bg-white px-3 py-1 text-sm lg:text-base font-bold tabular-nums text-mobile-ink shadow-sm max-lg:flex max-lg:items-center max-lg:gap-[5px] max-lg:rounded-[10px] max-lg:border max-lg:border-[#EEF0F3] max-lg:px-2 max-lg:text-xs max-lg:shadow-none"><span aria-hidden className="size-[7px] rounded-full bg-[#10B981] lg:hidden" />{time(now)}</time>
          </div>
          {flow.today > 0 && <>
            <ul className="grid grid-cols-3 gap-2 max-lg:gap-1.5">
              {counters.map(([count, text, state]) => {
                const { icon, Icon } = STATES[state]
                return (
                  <li key={text} className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-white/80 px-1 py-2 text-xs lg:text-sm dark:bg-th-overlay/[0.06] max-lg:flex-nowrap max-lg:justify-start max-lg:gap-[5px] max-lg:rounded-[11px] max-lg:px-[7px] max-lg:py-[5px] max-lg:text-[11px] max-lg:font-semibold max-lg:text-th-fg-sub">
                    <span aria-hidden className={cn('grid size-6 place-items-center max-lg:size-[19px]', icon)}><Icon size={20} className="max-lg:size-4" /></span>
                    <span><b className="text-sm lg:text-base max-lg:text-[13px] max-lg:text-th-fg">{count}</b> {text}</span>
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center gap-3">
              <div role="progressbar" aria-label="Tamamlanan randevular" aria-valuemin={0} aria-valuemax={flow.today} aria-valuenow={flow.finished} className="flex h-2 flex-1 gap-1 max-lg:h-[5px]">
                {states.map((state, i) => state !== 'closed' && (
                  <span key={i} className={cn('flex-1 rounded-full', state === 'done' || state === 'ongoing' || state === 'due' ? STATES[state].solid : 'bg-[#E8ECF0] dark:bg-th-overlay/15')} />
                ))}
              </div>
              <span className="text-xs lg:text-sm font-bold tabular-nums max-lg:text-[11px] max-lg:text-th-fg-sub">%{Math.round(flow.finished / flow.today * 100)}</span>
            </div>
          </>}
        </div>

        {flow.items.length > 0 ? (
          <ol className="p-4 max-lg:px-3 max-lg:pb-1 max-lg:pt-3.5">
            {flow.items.map((item, i) => (
              <Fragment key={'block' in item ? 'k' + item.block.id : item.appointment.id}>
                {i > 0 && i === upcoming && (
                  <li data-now className="mb-3 flex items-center gap-2 max-lg:mb-[9px] max-lg:gap-0">
                    <span aria-hidden className="ml-[54px] mr-2.5 size-2.5 shrink-0 rounded-full border-2 border-white bg-[#FFC507] shadow-[0_0_6px_rgba(255,197,7,0.8)] dark:border-th-bg lg:hidden" />
                    <span aria-hidden className="h-0.5 flex-1 bg-[#FFC507] max-lg:bg-gradient-to-r max-lg:from-[#FFC507] max-lg:to-[#FFC507]/0 max-lg:bg-transparent" />
                    <span className="rounded-full bg-[#FFC507] px-2.5 py-0.5 text-xs lg:text-sm font-bold tabular-nums text-mobile-ink max-lg:rounded-lg max-lg:border max-lg:border-[#FDE68A] max-lg:bg-[#FFF8E1] max-lg:px-2 max-lg:text-[10px] max-lg:tracking-wide max-lg:text-[#B45309]">ŞİMDİ {time(now)}</span>
                  </li>
                )}
                <Row item={item} state={states[i]} now={now} priority={!('block' in item) && item.appointment.id === flow.priorityId} last={i === flow.items.length - 1} />
              </Fragment>
            ))}
          </ol>
        ) : hoursState === 'ready' && (
          <div className="flex flex-col items-center gap-2 px-4 py-6 text-center max-lg:gap-1.5 max-lg:px-6 max-lg:pb-[22px]">
            <span aria-hidden className="grid size-14 place-items-center text-th-fg max-lg:mb-1 max-lg:size-10"><MciCalendarCheckOutline size={40} className="max-lg:size-[30px]" /></span>
            <strong className="max-lg:text-[17px]">Bugün takviminiz boş</strong>
            <p className="max-lg:!text-[13px] max-lg:!font-medium max-lg:!leading-[19px] max-lg:!text-th-fg-sub">Yeni randevu geldiğinde bildirim alırsınız; randevular burada saat sırasıyla görünür.</p>
            <Link href="/isletmem/kapali-saatler" className={cn(focus, 'inline-flex min-h-11 lg:min-h-12 items-center gap-2 rounded-xl border border-th-border/20 px-4 text-sm lg:text-base font-semibold max-lg:mt-2.5 max-lg:gap-[7px] max-lg:rounded-[14px] max-lg:border-[1.5px] max-lg:text-[13px] max-lg:font-bold lg:px-5')}>
              <MciLockClock aria-hidden size={16} /> Bugün için saat kapat
            </Link>
          </div>
        )}

        <div className="flex items-center gap-2 border-t border-mobile-line p-3 dark:border-th-border/20 max-lg:bg-[#FAFBFC] max-lg:py-2.5 dark:bg-transparent">
          {footer.map(([title, count, Icon]) => (
            <div key={title} className="flex min-w-0 flex-1 items-center gap-2 text-xs lg:text-sm max-lg:h-11 max-lg:gap-1.5 max-lg:rounded-[13px] max-lg:border max-lg:border-[#EEF0F3] max-lg:bg-white max-lg:px-2 dark:border-th-border/20 dark:bg-transparent">
              <Icon aria-hidden size={18} className="shrink-0 text-th-fg-sub max-lg:size-[15px]" />
              <span className="min-w-0 max-lg:leading-4"><span className="block text-th-fg-sub max-lg:text-[10px] max-lg:font-bold max-lg:leading-[14px]">{title}</span><span className="block font-bold max-lg:whitespace-nowrap max-lg:text-[11px]">{count > 0 ? count + ' randevu' : 'Boş'}</span></span>
            </div>
          ))}
          <Link href="/profilim/randevular" aria-label="Tümü, tüm randevular" className={cn(focus, 'inline-flex min-h-11 lg:min-h-12 shrink-0 items-center gap-1 rounded-xl bg-mobile-brand px-3 text-sm lg:text-base font-bold text-mobile-ink max-lg:text-xs')}>
            Tümü <MciArrowRight aria-hidden size={15} />
          </Link>
        </div>
      </div>
    </section>
  )
}

function Row({ item, state, now, priority, last }: { item: Flow['items'][number]; state: State; now: Date; priority: boolean; last: boolean }) {
  const { icon, solid, border, pill, Icon } = STATES[state]
  const done = state === 'done'
  const line = (under: string | null | undefined, content: React.ReactNode) => (
    <li data-state={state} className="flex gap-2.5 max-lg:gap-0">
      <span className="w-11 shrink-0 pt-1 text-sm lg:text-base font-bold tabular-nums max-lg:text-right max-lg:text-[13px]">
        <span className={done ? 'text-th-fg-sub' : ''}>{time(item.at)}</span>
        {under && <span className="block text-xs lg:text-sm font-normal text-th-fg-sub max-lg:text-[10px] max-lg:font-semibold max-lg:leading-[14px]">{under}</span>}
      </span>
      <span aria-hidden className="flex w-7 shrink-0 flex-col items-center max-lg:mr-1 max-lg:w-[30px]">
        <span className={cn('mt-0.5 grid shrink-0 place-items-center rounded-full', done ? 'size-5 text-th-fg-sub' : 'size-7 max-lg:size-6 ' + icon, priority && 'ring-4 ring-brand-500/25 motion-safe:animate-pulse')}><Icon size={done ? 16 : 22} className={done ? 'max-lg:size-3' : 'max-lg:size-4'} /></span>
        {!last && <span className="w-0.5 flex-1 bg-mobile-line dark:bg-th-border/30 max-lg:my-[3px]" />}
      </span>
      <div className={cn('min-w-0 flex-1', !last && (done ? 'pb-3 max-lg:pb-2' : 'pb-3 max-lg:pb-[11px]'))}>{content}</div>
    </li>
  )
  if ('block' in item) return line(item.block.bitis.slice(0, 5), (
    <Link href="/isletmem/kapali-saatler" className={cn(focus, 'flex min-h-11 lg:min-h-12 items-center gap-2 rounded-xl border border-dashed bg-th-overlay/[0.025] px-3 py-2 text-sm lg:text-base max-lg:rounded-[13px] max-lg:border-[1.5px] max-lg:border-slate-300 max-lg:px-[11px] max-lg:text-xs', border)}>
      <span className="min-w-0 flex-1"><b className="block max-lg:text-th-fg-sub">Kapalı saat</b><span className="block truncate text-xs lg:text-sm text-th-fg-sub max-lg:text-[11px] max-lg:font-medium">{item.block.aciklama || 'Bu aralığa randevu alınamaz'}</span></span>
      <span className="text-xs lg:text-sm font-bold max-lg:underline">Düzenle</span>
    </Link>
  ))

  const { appointment: a, original, otherDay } = item
  const end = (a.panelSlot?.timeSlot ?? a.timeSlot)?.split('-')[1]?.trim()
  const href = '/profilim/randevular?appointmentId=' + a.id
  const customer = <span className="min-w-0 flex-1 truncate font-bold">{a.customerName || 'Müşteri'}</span>
  const price = Number(a.price) > 0 ? Math.round(Number(a.price)).toLocaleString('tr-TR') + ' ₺' : 'Ücretsiz'
  if (done) return line(otherDay ? originalDay(original, now) : null, (
    <Link href={href} prefetch={false} className={cn(focus, 'flex min-h-11 lg:min-h-12 items-center gap-2 rounded-xl px-2 text-sm lg:text-base text-th-fg-sub max-lg:gap-[7px] max-lg:bg-[#F4F5F7] max-lg:px-2.5 max-lg:text-xs dark:bg-transparent')}>
      <Plate plate={a.vehiclePlate} muted />{customer}
      <IonCheckmarkDone aria-hidden size={15} className="shrink-0 max-lg:size-[13px]" />
      <span className="sr-only">{a.status === 'Tamamlandı' ? 'Tamamlandı' : 'Teslim edildi'}</span>
      <span className="tabular-nums">{price}</span>
    </Link>
  ))
  const tag = state === 'due' ? 'SAATİ GELDİ' : state === 'ongoing' ? 'ŞİMDİ' : state === 'next' ? 'SIRADAKİ · ' + waitText(item.at.getTime() - now.getTime()) : ''
  const status = a.status === 'İşlem Başladı' ? 'İşlemde' : a.status === 'Araç Hazır' ? 'Araç hazır' : a.status === 'Beklemede' ? 'Yanıt bekliyor' : a.status
  return line(otherDay ? originalDay(original, now) : end, (
    <Link href={href} prefetch={false} className={cn(focus, 'block space-y-1.5 rounded-xl border p-3 text-sm lg:text-base hover:border-brand-500 max-lg:rounded-[17px] max-lg:px-[11px] max-lg:py-2.5 max-lg:text-[13px] lg:p-4', state !== 'future' && 'max-lg:border-[1.5px]', border, priority && 'bg-brand-500/[0.06] shadow-md')}>
      {tag && <span className="flex flex-wrap items-center gap-2 text-xs lg:text-sm">
        {/* The ink reads 4.43:1 on the blue (#0EA5E9); sky-950 reads 5.01:1 there. The yellow tags keep the ink (5.71:1 or more). */}
        <span className={cn('rounded-full px-2.5 py-0.5 font-bold max-lg:rounded-[7px] max-lg:px-2 max-lg:text-[10px] max-lg:tracking-wide', state === 'ongoing' ? 'text-sky-950' : 'text-mobile-ink', solid)}>{tag}</span>
        {otherDay && <span className="text-th-fg-sub max-lg:text-[11px] max-lg:font-semibold">{originalDay(original, now)} · {time(original)} randevusu</span>}
      </span>}
      <span className="flex items-center gap-2"><Plate plate={a.vehiclePlate} />{customer}<b className="tabular-nums">{price}</b></span>
      <span className="flex flex-wrap items-center justify-between gap-2 text-xs lg:text-sm max-lg:gap-1.5 max-lg:text-[11px]">
        <span className="min-w-0 text-th-fg-sub max-lg:font-medium">
          {a.services?.[0] || 'Oto yıkama'}{a.services && a.services.length > 1 ? ' +' + (a.services.length - 1) : ''}
          {Number(a.duration) > 0 && ' · ' + a.duration + ' dk'}
        </span>
        <span className={cn('rounded-full px-2 py-0.5 font-semibold max-lg:rounded-lg max-lg:px-[7px] max-lg:text-[10px] max-lg:font-bold', pill)}>{status}</span>
      </span>
    </Link>
  ))
}
