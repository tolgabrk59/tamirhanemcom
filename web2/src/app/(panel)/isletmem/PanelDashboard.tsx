'use client'
// Mobile reference: components/servisPaneli/ServisPaneli.tsx, from the summary strip down, in the same order.
import {
  ChevronRight, Clock, AlarmClock, Eye, ImageOff, Lock, MessagesSquare, Percent, Star, Tag, Tags, Wallet, type LucideIcon,
} from '@/components/icons'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import AppointmentList, { type Appointment } from '../profilim/randevular/AppointmentList'
import type { useAccount } from '@/lib/mobil'
import { panel, mobileButton as btn } from '@/lib/mobil'
import { calcEarnings, type EarningsSummary } from '@/lib/earningsRules'
import { money } from '@/lib/paymentStatus'
import { Loader } from '@/components/shared/Loader'
import {
  PERIODS, flowCounts, periodEarned, ratingValues, ratingDistribution, reviewerName, panelWarnings, todayHours,
  type Block, type Period, type Rating, type Service,
} from '@/lib/panelRules'
import { cn } from '@/lib/utils'
import PanelFlow from './PanelFlow'
import { lira, logoUrl, OpenSwitch, ratingText, SummaryStrip } from './PanelHero'

type Props = {
  session: ReturnType<typeof useAccount>
  refresh: () => Promise<void>
  /** error: never read. After a failed reread the old list stays "ready" and visitsFailed is set. */
  visitsState: 'loading' | 'ready' | 'error'
  visitsFailed: boolean
  service: Service
  appointments: Appointment[]
  /** The server's earnings summary; null: not read (yet, or the read failed). The panel never adds amounts up itself. */
  summary: EarningsSummary | null
  /** The last read failed and none was read before: the amounts are 0, as on mobile, with no notice. */
  summaryFailed: boolean
  ratings: Rating[] | null
  ratingsFailed: boolean
  /** null: not read. */
  unanswered: number | null
  questionsFailed: boolean
  blocks: Block[]
  hoursState: 'loading' | 'ready' | 'error'
  /** Suggestions card, between the warnings and the visits to act on. */
  children?: ReactNode
}
const periodKey = 'panel_hakedis_donem'
const warningLinks = { saat: '/isletmem/calisma-saatleri', fiyat: '/isletmem/fiyatlar', foto: '/isletmem/servis-bilgileri', iletisim: '/isletmem/servis-bilgileri' }
const warningIcons = { saat: AlarmClock, fiyat: Tags, foto: ImageOff, iletisim: AlarmClock }
const EXPECTED = ['Onaylandı', 'İşlem Başladı', 'Araç Hazır']
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'
const more = focus + ' inline-flex min-h-11 lg:min-h-12 min-w-11 items-center justify-end text-sm lg:text-base font-semibold underline'
// From lg, while the to-do list is idle (see the grid below): a card of the left column, a card of the right one.
const IDLE_LEFT = 'lg:group-has-[[data-todo-idle]]/panel:col-start-1'
const IDLE_RIGHT = 'lg:group-has-[[data-todo-idle]]/panel:col-start-2 lg:group-has-[[data-todo-idle]]/panel:row-span-2'

export default function PanelDashboard({ session, refresh, visitsState, visitsFailed, service, appointments, summary, summaryFailed, ratings, ratingsFailed, unanswered, questionsFailed, blocks, hoursState, children }: Props) {
  const [period, pick] = useState<Period>('hafta')
  useEffect(() => {
    try {
      const stored = localStorage.getItem(periodKey)
      const match = PERIODS.find(p => p.key === stored)
      if (match) pick(match.key)
    } catch { /* Storage is optional. */ }
  }, [])
  function selectPeriod(value: Period) {
    pick(value)
    try { localStorage.setItem(periodKey, value) } catch { /* Keep the in-memory selection. */ }
  }
  const [now, tick] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const visitsReady = visitsState === 'ready'
  const flow = flowCounts(appointments, now, blocks)
  // ServisPaneli.tsx: donemHakedis = kazanilan of the period, aktarimBekleyen = bekleyen.toplam. No NomuPay / platform split here.
  // ServisPaneli.tsx:392-394: Number(k?.hafta || 0): without a summary the period amount and the waiting amount are 0.
  const earned = summary ? periodEarned(summary.kazanilan, period) : summaryFailed ? 0 : null
  const planned = appointments.filter(a => EXPECTED.includes(a.status) && !a.hiddenByService && !a.archivedByService)
  const expected = planned.reduce((sum, a) => sum + calcEarnings(a, now.getTime()).expected, 0)
  const label = PERIODS.find(p => p.key === period)?.label
  const count = Object.keys(service.car_wash_pricing ?? {}).length
  const reviews = Number(service.ratingCount || 0)
  const shortcuts: { title: string; icon: LucideIcon; href: string; hint: ReactNode; fill: string; badge?: number | null }[] = [
    { title: 'Saat Kapat', icon: Lock, href: '/isletmem/kapali-saatler', fill: 'from-[#94A3B8] to-[#5A5A5A]', hint: hoursState === 'error' ? 'Saatler alınamadı' : hoursState === 'loading' ? <Loader size="small" label="Yükleniyor…" /> : blocks.length ? blocks.length + ' kapalı saat' : 'Hepsi açık' },
    { title: 'Fiyatlar', icon: Tag, href: '/isletmem/fiyatlar', fill: 'from-[#FDBA74] to-[#F97316]', hint: count ? count + ' hizmet' : 'Hizmet ekleyin' },
    { title: 'Çalışma Saatleri', icon: Clock, href: '/isletmem/calisma-saatleri', fill: 'from-[#93C5FD] to-[#3B82F6]', hint: todayHours(service, now) },
    { title: 'İndirimler', icon: Percent, href: '/isletmem/indirimler', fill: 'from-[#FDA4AF] to-[#F43F5E]', hint: 'Kampanya oluştur' },
    { title: 'Yorumlar', icon: Star, href: '/isletmem/yorumlar', fill: 'from-[#6EE7B7] to-[#10B981]', hint: reviews ? ratingText(service) + ' · ' + reviews : 'Henüz yok' },
    { title: 'Sorular', icon: MessagesSquare, href: '/isletmem/sorular', fill: 'from-[#C4B5FD] to-[#8B5CF6]', hint: unanswered === null ? (questionsFailed ? 'Yüklenemedi' : <Loader size="small" label="Yükleniyor…" />) : unanswered ? 'yanıt bekliyor' : 'Hepsi yanıtlı', badge: unanswered },
  ]
  const logo = logoUrl(service)
  return (
    // group/panel: while "Şimdi yapılacaklar" has nothing to do it carries data-todo-idle and is one column from lg
    // (AppointmentList.tsx). The grid then packs two columns (dense), in the same DOM order as on the phone:
    //   left : to-do, earnings, satisfaction, my page   (one row each, IDLE_LEFT)
    //   right: flow, shortcuts                           (two rows each: PanelFlow.tsx, IDLE_RIGHT)
    // so the earnings stand right under the short to-do box instead of under the flow. No row is numbered: the full rows
    // above (warnings, suggestions, the error box) vary. A long flow stretches its two rows; nothing overlaps.
    // With work to do nothing of this applies: the to-do list and the last link keep the whole row, as before.
    <div className="group/panel grid gap-5 lg:grid-cols-2 lg:items-start lg:has-[[data-todo-idle]]:grid-flow-dense">
      <SummaryStrip today={visitsReady ? flow.today : null} pending={visitsReady ? flow.pending : null} amount={earned} period={period} onPeriod={selectPeriod} />
      <OpenSwitch />
      {visitsState === 'loading' ? <Loader label="Panel hazırlanıyor…" className="flex justify-center py-8 lg:col-span-2" /> : <>
        {panelWarnings(service).map(w => {
          const Icon = warningIcons[w.step]
          return (
            <Link key={w.title} href={warningLinks[w.step]} className={cn(focus, 'flex min-h-11 lg:min-h-12 items-center gap-3 rounded-2xl border p-4 lg:col-span-2 lg:p-5',
              w.critical ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400' : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300')}>
              <Icon aria-hidden size={22} className="shrink-0" />
              <span className="min-w-0 flex-1"><strong className="block">{w.title}</strong><span className="block text-sm lg:text-base text-th-fg-sub">{w.text}</span></span>
              <ChevronRight aria-hidden size={20} className="shrink-0" />
            </Link>
          )
        })}
        <div className="empty:hidden lg:col-span-2">{children}</div>
        {visitsFailed && (
          <div role="alert" className={panel + ' lg:col-span-2 lg:p-5'}>
            <p>Randevular yüklenemedi.</p>
            <button type="button" className={btn} onClick={() => void refresh()}>Yeniden dene</button>
          </div>
        )}
        {visitsReady && <>
          <AppointmentList session={session} embedded={{ rows: appointments, actionIds: flow.actionIds, refresh }} />
          <PanelFlow flow={flow} now={now} hoursState={hoursState} />
        </>}

        <section aria-labelledby="earnings-title" className={'min-w-0 space-y-3 ' + IDLE_LEFT}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="earnings-title">Kazanç</h2>
            <Link href="/isletmem/kazanc" className={more}>Detay</Link>
          </div>
          {/* Not read yet: a dash. Read and failed: 0, as on mobile; no notice. */}
          <Link href="/isletmem/kazanc" className={cn(focus, 'block space-y-4 rounded-2xl bg-gradient-to-br from-[#FFDD55] via-[#FFC507] to-[#F5A300] p-5 text-mobile-ink')}>
            <span className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm lg:text-base font-semibold">Aktarım bekleyen</span>
                <span className="block break-words font-display text-3xl font-extrabold tabular-nums">{summary ? money(summary.bekleyen.toplam) : summaryFailed ? money(0) : '–'}</span>
              </span>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/45"><Wallet size={22} /></span>
            </span>
            <span className="grid grid-cols-2 gap-2">
              {[[label + ' hakediş', earned === null ? '–' : lira(earned)], ['Beklenen (' + (visitsReady ? planned.length : '–') + ' onaylı)', visitsReady ? lira(expected) : '–']].map(([title, value]) => (
                <span key={title} className="min-w-0 rounded-xl bg-white/45 p-3">
                  <span className="block text-xs lg:text-sm font-semibold">{title}</span>
                  <span className="block break-words text-lg font-extrabold tabular-nums">{value}</span>
                </span>
              ))}
            </span>
          </Link>
        </section>

        <section aria-labelledby="shortcuts-title" className={'min-w-0 space-y-3 ' + IDLE_RIGHT}>
          <h2 id="shortcuts-title" className="lg:flex lg:min-h-11 lg:items-center lg:text-lg">Hızlı işlemler</h2>
          <nav aria-label="Hızlı işlemler" className="grid grid-cols-3 gap-2.5">
            {shortcuts.map(({ title, icon: Icon, href, hint, fill, badge }) => (
              <Link key={title} href={href} className={cn(focus, 'flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-mobile-line bg-white px-1.5 py-3.5 text-center hover:border-brand-500 dark:border-th-border/30 dark:bg-th-bg')}>
                <span className={cn('relative grid size-12 place-items-center rounded-2xl bg-gradient-to-br text-white', fill)}>
                  <Icon size={23} aria-hidden />
                  {!!badge && <span className="absolute -right-2 -top-1.5 rounded-full bg-red-600 px-1.5 text-xs lg:text-sm font-bold text-white">{badge > 9 ? '9+' : badge}</span>}
                </span>
                <span className="text-xs font-bold sm:text-sm lg:text-base">{title}</span>
                <span className="max-w-full break-words text-xs lg:text-sm text-th-fg-sub">{hint}</span>
              </Link>
            ))}
          </nav>
        </section>

        <Satisfaction ratings={ratings} failed={ratingsFailed} service={service} reviews={reviews} />

        {!!service.id && (
          <Link href={'/servis-ara/' + service.id} className={cn(focus, 'flex items-center gap-4 rounded-2xl border border-mobile-line bg-white p-3 hover:border-brand-500 dark:border-th-border/30 dark:bg-th-bg lg:col-span-2 lg:group-has-[[data-todo-idle]]/panel:col-[1] lg:p-4')}>
            <span className="grid size-[74px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-brand-500/15">
              {logo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logo} alt="" className="size-full object-cover" />
                : <Eye size={28} aria-hidden />}
            </span>
            <span className="min-w-0 flex-1"><strong className="block">Sayfam nasıl görünüyor?</strong>
              <span className="block text-sm lg:text-base text-th-fg-sub">İşletmenizi müşterinin gördüğü haliyle açın</span>
            </span>
            <ChevronRight className="shrink-0" size={20} aria-hidden />
          </Link>
        )}
      </>}
    </div>
  )
}

/** Five stars; read as "n yıldız". */
function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={value + ' yıldız'} className="flex shrink-0 text-amber-500">
      {[1, 2, 3, 4, 5].map(n => <Star key={n} aria-hidden size={14} className={n <= value ? 'fill-current' : ''} />)}
    </span>
  )
}

function Satisfaction({ ratings, failed, service, reviews }: { ratings: Rating[] | null; failed: boolean; service: Service; reviews: number }) {
  const at = (r: Rating) => Date.parse(r.createdAt || '') || 0
  const latest = ratings && [...ratings].sort((a, b) => at(b) - at(a))[0]
  return (
    <section aria-labelledby="satisfaction-title" className={'min-w-0 space-y-3 ' + IDLE_LEFT}>
      <div className="flex min-h-11 lg:min-h-12 flex-wrap items-center justify-between gap-2">
        <h2 id="satisfaction-title">Müşteri memnuniyeti</h2>
        {latest && <Link href="/isletmem/yorumlar" className={more}>Tüm yorumlar</Link>}
      </div>
      <div className={panel + ' lg:p-5'}>
        {!ratings ? <p>{failed ? 'Yorumlar alınamadı.' : <Loader label="Yorumlar yükleniyor…" className="flex justify-center" />}</p> : latest ? <>
          <div className="flex items-center gap-4">
            <span className="shrink-0 rounded-2xl bg-gradient-to-br from-[#FFF8E1] to-[#FFE9A8] px-4 py-3 text-center text-mobile-ink">
              <span className="block font-display text-3xl font-extrabold">{ratingText(service)}</span>
              <span className="block text-xs lg:text-sm">{reviews} yorum</span>
            </span>
            <div className="flex-1 space-y-1.5">
              {ratingDistribution(ratingValues(ratings)).map(d => (
                <div key={d.n} className="flex items-center gap-2 text-xs lg:text-sm">
                  <span className="w-3">{d.n}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-th-border/20">
                    <span className="block h-2 rounded-full bg-gradient-to-r from-[#FFD32E] to-[#F5A300]" style={{ width: Math.round(d.ratio * 100) + '%' }} />
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-1 rounded-xl bg-th-overlay/[0.025] p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="min-w-0 truncate">{reviewerName(latest.user?.data?.attributes)}</strong>
              <Stars value={Math.round(Number(latest.value) || 0)} />
            </div>
            {latest.comment && <p className="line-clamp-3 break-words">{latest.comment}</p>}
            {at(latest) > 0 && <span className="block text-xs lg:text-sm text-th-fg-sub">{new Date(at(latest)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
          </div>
        </> : (
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#FFE27A] to-[#FFC507] text-mobile-ink"><Star size={20} /></span>
            <div className="min-w-0">
              <strong>Henüz yorum yok</strong>
              <p>Tamamlanan randevulardan sonra müşterileriniz değerlendirme yapabilir.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
