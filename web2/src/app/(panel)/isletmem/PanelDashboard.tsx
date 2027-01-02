'use client'
// Mobile reference: components/servisPaneli/ServisPaneli.tsx, from the summary strip down, in the same order.
import {
  IonStar, IonStarOutline, MciChevronRight, MciClockAlertOutline, MciClockOutline, MciEyeOutline, MciForum, MciImageOffOutline, MciLockClock, MciMapMarker,
  MciSale, MciStar, MciStarOutline, MciTagMultiple, MciTagOffOutline, MciWalletOutline, type LucideIcon,
} from '@/components/icons/mobil'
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
import { barTitle, lira, logoUrl, OpenSwitch, ratingText, SummaryStrip } from './PanelHero'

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
const warningIcons = { saat: MciClockAlertOutline, fiyat: MciTagOffOutline, foto: MciImageOffOutline, iletisim: MciMapMarker }
const EXPECTED = ['Onaylandı', 'İşlem Başladı', 'Araç Hazır']
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'
const more = focus + ' inline-flex min-h-11 lg:min-h-12 min-w-11 items-center justify-end text-sm lg:text-base font-semibold underline max-lg:text-[13px] max-lg:font-bold'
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
  const shortcuts: { title: string; icon: LucideIcon; href: string; hint: ReactNode; badge?: number | null }[] = [
    { title: 'Saat Kapat', icon: MciLockClock, href: '/isletmem/kapali-saatler', hint: hoursState === 'error' ? 'Saatler alınamadı' : hoursState === 'loading' ? <Loader size="small" label="Yükleniyor…" /> : blocks.length ? blocks.length + ' kapalı saat' : 'Hepsi açık' },
    { title: 'Fiyatlar', icon: MciTagMultiple, href: '/isletmem/fiyatlar', hint: count ? count + ' hizmet' : 'Hizmet ekleyin' },
    { title: 'Çalışma Saatleri', icon: MciClockOutline, href: '/isletmem/calisma-saatleri', hint: todayHours(service, now) },
    { title: 'İndirimler', icon: MciSale, href: '/isletmem/indirimler', hint: 'Kampanya oluştur' },
    { title: 'Yorumlar', icon: MciStar, href: '/isletmem/yorumlar', hint: reviews ? ratingText(service) + ' · ' + reviews : 'Henüz yok' },
    { title: 'Sorular', icon: MciForum, href: '/isletmem/sorular', hint: unanswered === null ? (questionsFailed ? 'Yüklenemedi' : <Loader size="small" label="Yükleniyor…" />) : unanswered ? 'yanıt bekliyor' : 'Hepsi yanıtlı', badge: unanswered },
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
            <Link key={w.title} href={warningLinks[w.step]} className={cn(focus, 'flex min-h-11 lg:min-h-12 items-center gap-3 rounded-2xl border p-4 max-lg:gap-2.5 max-lg:rounded-[18px] max-lg:p-3 lg:col-span-2 lg:p-5',
              w.critical ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400' : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300')}>
              <Icon aria-hidden size={22} className="shrink-0" />
              <span className="min-w-0 flex-1"><strong className="block max-lg:text-[13px]">{w.title}</strong><span className="block text-sm lg:text-base text-th-fg-sub max-lg:text-xs max-lg:text-th-fg">{w.text}</span></span>
              <MciChevronRight aria-hidden size={20} className="shrink-0 max-lg:size-[22px]" />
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
            <h2 id="earnings-title" className={barTitle}>Kazanç</h2>
            <Link href="/isletmem/kazanc" className={more}>Detay</Link>
          </div>
          {/* Not read yet: a dash. Read and failed: 0, as on mobile; no notice. */}
          <Link href="/isletmem/kazanc" className={cn(focus, 'relative block space-y-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFDD55] via-[#FBC300] to-[#FBC300] p-5 text-mobile-ink max-lg:rounded-[26px] max-lg:shadow-[0_14px_18px_rgba(245,163,0,0.25)]')}>
            <span className="relative flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm lg:text-base font-semibold max-lg:text-xs max-lg:font-bold">Aktarım bekleyen</span>
                <span className="block break-words font-display text-3xl font-extrabold tabular-nums max-lg:text-[34px] max-lg:leading-10 max-lg:tracking-tight">{summary ? money(summary.bekleyen.toplam) : summaryFailed ? money(0) : '–'}</span>
              </span>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/45 max-lg:size-[46px] max-lg:rounded-2xl max-lg:border max-lg:border-white/80 max-lg:bg-white/50"><MciWalletOutline size={22} /></span>
            </span>
            <span className="relative grid grid-cols-2 gap-2 max-lg:gap-2.5">
              {[[label + ' hakediş', earned === null ? '–' : lira(earned)], ['Beklenen (' + (visitsReady ? planned.length : '–') + ' onaylı)', visitsReady ? lira(expected) : '–']].map(([title, value]) => (
                <span key={title} className="min-w-0 rounded-xl bg-white/45 p-3 max-lg:rounded-2xl max-lg:border max-lg:border-white/80 max-lg:bg-white/55 max-lg:py-2.5">
                  <span className="block text-xs lg:text-sm font-semibold max-lg:text-[11px] max-lg:font-bold">{title}</span>
                  <span className="block break-words text-lg font-extrabold tabular-nums max-lg:text-base">{value}</span>
                </span>
              ))}
            </span>
            <span aria-hidden className="pointer-events-none absolute -right-[50px] -top-20 !mt-0 size-[190px] rounded-full bg-white/20 lg:hidden" />
          </Link>
        </section>

        <section aria-labelledby="shortcuts-title" className={'min-w-0 space-y-3 ' + IDLE_RIGHT}>
          <h2 id="shortcuts-title" className={barTitle + ' lg:flex lg:min-h-11 lg:items-center lg:text-lg'}>Hızlı işlemler</h2>
          <nav aria-label="Hızlı işlemler" className="grid grid-cols-3 gap-2.5">
            {shortcuts.map(({ title, icon: Icon, href, hint, badge }) => (
              <Link key={title} href={href} className={cn(focus, 'flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-mobile-line bg-white px-1.5 py-3.5 text-center hover:border-brand-500 dark:border-th-border/30 dark:bg-th-bg max-lg:rounded-[22px] max-lg:px-2 max-lg:shadow-[0_10px_18px_rgba(100,116,139,0.12)]')}>
                {/* Mobile draws them white on a coloured gradient box; the web keeps them bare (user decision). */}
                <span className="relative grid size-12 place-items-center max-lg:size-8">
                  <Icon size={30} aria-hidden className="text-th-fg max-lg:size-[23px]" />
                  {!!badge && <span className="absolute right-0 top-0 rounded-full bg-red-600 px-1.5 text-xs lg:text-sm font-bold text-white max-lg:-right-2.5 max-lg:-top-1.5 max-lg:grid max-lg:h-5 max-lg:min-w-5 max-lg:place-items-center max-lg:border-2 max-lg:border-white max-lg:px-1 max-lg:text-[10px]">{badge > 9 ? '9+' : badge}</span>}
                </span>
                <span className="text-xs font-bold max-lg:text-[13px] max-lg:leading-[18px] sm:text-sm lg:text-base">{title}</span>
                <span className="max-w-full break-words text-xs lg:text-sm text-th-fg-sub max-lg:-mt-1 max-lg:text-[11px] max-lg:font-medium">{hint}</span>
              </Link>
            ))}
          </nav>
        </section>

        <Satisfaction ratings={ratings} failed={ratingsFailed} service={service} reviews={reviews} />

        {!!service.id && (
          <Link href={'/servis-ara/' + service.id} className={cn(focus, 'flex items-center gap-4 rounded-2xl border border-mobile-line bg-white p-3 hover:border-brand-500 dark:border-th-border/30 dark:bg-th-bg max-lg:gap-3.5 max-lg:rounded-3xl max-lg:border-[#FDE68A] max-lg:p-3.5 lg:col-span-2 lg:group-has-[[data-todo-idle]]/panel:col-[1] lg:p-4')}>
            <span className={cn('grid size-[74px] shrink-0 place-items-center overflow-hidden rounded-2xl max-lg:rounded-[20px]', logo && 'bg-brand-500/15')}>
              {logo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logo} alt="" className="size-full object-cover" />
                : <MciEyeOutline size={34} aria-hidden className="text-th-fg max-lg:size-7" />}
            </span>
            <span className="min-w-0 flex-1"><strong className="block max-lg:text-[15px]">Sayfam nasıl görünüyor?</strong>
              <span className="block text-sm lg:text-base text-th-fg-sub max-lg:text-xs max-lg:font-medium">İşletmenizi müşterinin gördüğü haliyle açın</span>
            </span>
            <MciChevronRight className="shrink-0 max-lg:size-[22px]" size={20} aria-hidden />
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
      {[1, 2, 3, 4, 5].map(n => { const Icon = n <= value ? IonStar : IonStarOutline; return <Icon key={n} aria-hidden size={14} className="max-lg:size-[13px]" /> })}
    </span>
  )
}

function Satisfaction({ ratings, failed, service, reviews }: { ratings: Rating[] | null; failed: boolean; service: Service; reviews: number }) {
  const at = (r: Rating) => Date.parse(r.createdAt || '') || 0
  const latest = ratings && [...ratings].sort((a, b) => at(b) - at(a))[0]
  return (
    <section aria-labelledby="satisfaction-title" className={'min-w-0 space-y-3 ' + IDLE_LEFT}>
      <div className="flex min-h-11 lg:min-h-12 flex-wrap items-center justify-between gap-2">
        <h2 id="satisfaction-title" className={barTitle}>Müşteri memnuniyeti</h2>
        {latest && <Link href="/isletmem/yorumlar" className={more}>Tüm yorumlar</Link>}
      </div>
      <div className={panel + ' max-lg:rounded-3xl lg:p-5'}>
        {!ratings ? <p>{failed ? 'Yorumlar alınamadı.' : <Loader label="Yorumlar yükleniyor…" className="flex justify-center" />}</p> : latest ? <>
          <div className="flex items-center gap-4">
            <span className="shrink-0 rounded-2xl bg-gradient-to-br from-[#FFF8E1] to-[#FFE9A8] px-4 py-3 text-center text-mobile-ink max-lg:grid max-lg:size-[92px] max-lg:content-center max-lg:rounded-3xl max-lg:p-0">
              <span className="block font-display text-3xl font-extrabold">{ratingText(service)}</span>
              <span className="block text-xs lg:text-sm max-lg:text-[11px] max-lg:font-bold">{reviews} yorum</span>
            </span>
            <div className="flex-1 space-y-1.5">
              {ratingDistribution(ratingValues(ratings)).map(d => (
                <div key={d.n} className="flex items-center gap-2 text-xs lg:text-sm max-lg:text-[11px]">
                  <span className="w-3 max-lg:w-2.5 max-lg:font-bold max-lg:leading-4 max-lg:text-th-fg-sub">{d.n}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-th-border/20 max-lg:h-1.5">
                    <span className="block h-2 rounded-full bg-gradient-to-r from-[#FFD32E] to-[#FBC300]" style={{ width: Math.round(d.ratio * 100) + '%' }} />
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-1 rounded-xl bg-th-overlay/[0.025] p-3 max-lg:space-y-1.5 max-lg:rounded-none max-lg:border-t max-lg:border-mobile-line max-lg:bg-transparent max-lg:px-0 max-lg:pb-0 dark:border-th-border/20">
            <div className="flex items-center justify-between gap-2">
              <strong className="min-w-0 truncate max-lg:text-sm">{reviewerName(latest.user?.data?.attributes)}</strong>
              <Stars value={Math.round(Number(latest.value) || 0)} />
            </div>
            {latest.comment && <p className="line-clamp-3 break-words max-lg:!text-[13px] max-lg:!leading-[19px] max-lg:!text-th-fg-sub">{latest.comment}</p>}
            {at(latest) > 0 && <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:text-[11px]">{new Date(at(latest)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
          </div>
        </> : (
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center text-th-fg max-lg:size-6"><MciStarOutline size={28} className="max-lg:size-5" /></span>
            <div className="min-w-0">
              <strong className="max-lg:text-[15px]">Henüz yorum yok</strong>
              <p className="max-lg:!text-xs max-lg:!text-th-fg-sub">Tamamlanan randevulardan sonra müşterileriniz değerlendirme yapabilir.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
