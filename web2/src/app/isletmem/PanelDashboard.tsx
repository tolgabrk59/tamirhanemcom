'use client'
import { Clock, Lock, Tag, Percent, Star, MessagesSquare, Eye, ChevronRight, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import AppointmentList, { type Appointment } from '../profilim/randevular/AppointmentList'
import type { useAccount } from '@/lib/mobil'
import { field, panel, mobileButton as btn } from '@/lib/mobil'
import {
  PERIODS, flowCounts, earnings, ratingValues, ratingDistribution, reviewerName, panelWarnings, todayHours,
  type Block, type Period, type Rating, type Service, type Settlement,
} from '@/lib/panelRules'
type Props = {
  session: ReturnType<typeof useAccount>
  refresh: () => Promise<void>
  visitsState: 'loading' | 'ready' | 'error'
  service: Service | null
  appointments: Appointment[]
  settlements: Settlement[]
  ratings: Rating[]
  unanswered: number | null
  staffCount: number
  blocks: Block[]
  hoursState: 'loading' | 'ready' | 'error'
}
const periodKey = 'panel_hakedis_donem'
const settings = '/isletmem?bolum=ayarlar#'
const warningLinks = { saat: settings + 'saatler', fiyat: settings + 'fiyatlar', foto: '/profilim', iletisim: settings + 'bilgiler' }
const money = (v: number) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
const time = (date: Date) => date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
function originalDay(date: Date, now: Date) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const diff = (day(now) - day(date)) / 86400000
  if (diff === 1) return 'Dün'
  if (diff === -1) return 'Yarın'
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}
function nextLabel(ms: number) {
  const minutes = Math.round(ms / 60000)
  const parts = [minutes >= 60 && Math.floor(minutes / 60) + ' sa', minutes % 60 > 0 && minutes % 60 + ' dk']
  return 'Sıradaki · ' + (minutes ? parts.filter(Boolean).join(' ') + ' sonra' : 'şimdi')
}

export default function PanelDashboard({ session, refresh, visitsState, service, appointments, settlements, ratings, unanswered, staffCount, blocks, hoursState }: Props) {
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
  const blockCount = blocks.length
  const flow = flowCounts(appointments, now, blocks),
    money_ = earnings(settlements, period, now),
    values = ratingValues(ratings),
    latest = ratings[0],
    warnings = panelWarnings(service),
    label = PERIODS.find((p) => p.key === period)?.label || 'Bu hafta'
  const count = Object.keys(service?.car_wash_pricing ?? {}).length
  const rating = Number(service?.rating || 0).toFixed(1).replace('.', ',')
  const reviews = Number(service?.ratingCount || 0)
  const shortcuts = [
    { title: 'Saat Kapat', icon: Lock, href: settings + 'kapali', hint: hoursState === 'error' ? 'Saatler alınamadı' : hoursState === 'loading' ? 'Yükleniyor…' : blockCount ? blockCount + ' kapalı saat' : 'Hepsi açık' },
    { title: 'Fiyatlar', icon: Tag, href: settings + 'fiyatlar', hint: count ? count + ' hizmet' : 'Hizmet ekleyin' },
    { title: 'Çalışma Saatleri', icon: Clock, href: settings + 'saatler', hint: todayHours(service, now) },
    { title: 'İndirimler', icon: Percent, href: settings + 'indirimler', hint: 'Kampanya oluştur' },
    { title: 'Yorumlar', icon: Star, href: settings + 'yorumlar', hint: reviews ? rating + ' · ' + reviews : 'Henüz yok' },
    { title: 'Sorular', icon: MessagesSquare, href: '/isletmem/sorular', hint: unanswered === null ? 'Yüklenemedi' : unanswered ? 'Yanıt bekliyor' : 'Hepsi yanıtlı', badge: unanswered },
  ]
  const link = 'flex items-center gap-2 rounded-xl border border-th-border/15 px-3 py-3 text-sm font-semibold hover:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500'
  const stat = 'rounded-xl bg-th-overlay/[0.04] border border-th-border/10 px-4 py-3'
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {warnings.length > 0 && (
        <div className={panel + ' lg:col-span-2 border-gold/40 bg-gold/5'}>
          {warnings.map((w) => (
            <Link href={warningLinks[w.step]} key={w.title} className={'block text-left ' + (w.critical ? 'text-red-600' : '')}>
              <strong>{w.title}</strong> · {w.text}
            </Link>
          ))}
        </div>
      )}
      {visitsState === 'ready' ? (
        <AppointmentList session={session} embedded={{ rows: appointments, actionIds: flow.actionIds, refresh }} />
      ) : visitsState === 'error' ? (
        <div className={panel + ' lg:col-span-2'}>
          Randevular yüklenemedi. <button className={btn} onClick={refresh}>Yeniden dene</button>
        </div>
      ) : <p role="status">Randevular yükleniyor…</p>}
      <section className={panel + ' min-w-0'} aria-label="Bugünün akışı">
        <div className="flex items-center justify-between gap-2">
          <h2>Bugünün akışı</h2>
          <time className="font-semibold tabular-nums">{time(now)}</time>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/profilim/randevular" className={stat}>Bugün · <b>{flow.today}</b> randevu</Link>
          <Link href="/profilim/randevular" className={stat}>Sizi bekleyen · <b>{flow.pending}</b></Link>
        </div>
        {flow.today > 0 && <div className="space-y-1 text-sm">
          <div className="flex justify-between gap-2">
            <span>{flow.finished} biten</span><span>{flow.underway} süren</span><span>{flow.waiting} sırada</span>
          </div>
          <progress aria-label="Tamamlanan randevular" className="block h-2 w-full accent-brand-500" value={flow.finished} max={flow.today} />
        </div>}
        {!flow.items.length && hoursState !== 'ready' ? null : !flow.items.length ? <div className="space-y-2 py-3 text-center">
          <p className="font-bold">Bugün takviminiz boş</p>
          <Link className="inline-block text-sm underline" href={settings + 'kapali'}>Bugün için saat kapat</Link>
        </div> : <ol className="space-y-2">
          {flow.items.map(item => {
            if ('block' in item) return (
              <li key={'block-' + item.block.id}>
                <Link href={settings + 'kapali'} className={link + ' bg-th-overlay/5'}>
                  <span className="shrink-0 tabular-nums">{time(item.at)}<br />{item.block.bitis.slice(0, 5)}</span>
                  <span className="min-w-0 flex-1 break-words">Kapalı saat
                    <span className="block text-xs font-normal">{item.block.aciklama || 'Bu aralığa randevu alınamaz'}</span>
                  </span>
                  <span>Düzenle</span>
                </Link>
              </li>
            )
            const { appointment: a, state } = item
            const tag = state === 'due' ? 'Saati geldi' : state === 'ongoing' ? 'Şimdi' :
              state === 'next' ? nextLabel(item.at.getTime() - now.getTime()) : ''
            const status = a.status === 'Tamamlandı' ? a.status : state === 'done' ? 'Teslim edildi' :
              a.status === 'İşlem Başladı' ? 'İşlemde' : a.status === 'Araç Hazır' ? 'Araç hazır' :
              a.status === 'Beklemede' ? 'Yanıt bekliyor' : a.status
            const end = (a.panelSlot?.timeSlot ?? a.timeSlot)?.split('-')[1]?.trim()
            return (
              <li key={a.id}>
                <Link href={'/profilim/randevular?appointmentId=' + a.id} prefetch={false}
                  className={link + (flow.priorityId === a.id ? ' border-brand-500 bg-brand-500/10' : '')}>
                  <span className="shrink-0 tabular-nums">{time(item.at)}
                    <span className="block text-xs text-th-fg-sub">{item.otherDay ? originalDay(item.original, now) : end}</span>
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    {tag && <span className="block text-xs font-bold">{tag}</span>}
                    {item.otherDay && <span className="block text-xs">{originalDay(item.original, now)} · {time(item.original)} randevusu</span>}
                    <span className="flex flex-wrap justify-between gap-1">
                      <span>{a.customerName || 'Müşteri'}</span>
                      <span>{Number(a.price) > 0 ? Math.round(Number(a.price)).toLocaleString('tr-TR') + ' ₺' : 'Ücretsiz'}</span>
                    </span>
                    <span className="block text-xs font-normal text-th-fg-sub">
                      {a.services?.[0] || 'Oto yıkama'}{a.services && a.services.length > 1 ? ' +' + (a.services.length - 1) : ''}
                      {Number(a.duration) > 0 && ' · ' + a.duration + ' dk'}
                    </span>
                    <span className="text-xs">{a.vehiclePlate && a.vehiclePlate.toUpperCase() + ' · '}{status}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>}
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>Yarın · {flow.tomorrow}</span><span>Bu hafta kalan · {flow.weekRemaining}</span>
          <span>Bu hafta tamamlanan · {flow.weekCompleted}</span>
        </div>
        <Link className={btn} href="/profilim/randevular">Randevuları yönet</Link>
      </section>
      <div className={panel}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Hakediş</h2>
          <Link href="/isletmem?bolum=kazanc" className="text-sm font-semibold underline">Detay</Link>
        </div>
        <label>
          Dönem
          <select className={field} value={period} onChange={(e) => selectPeriod(e.target.value as Period)}>
            {PERIODS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <div className={stat}><p className="text-xs text-th-fg-muted">{label} hakediş</p><p className="text-xl font-display font-bold">{money(money_.period)}</p></div>
          <div className={stat}><p className="text-xs text-th-fg-muted">Aktarım bekleyen</p><p className="text-xl font-display font-bold">{money(money_.pendingTransfer)}</p></div>
        </div>
      </div>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Müşteri memnuniyeti</h2>
          {latest && <Link href={settings + 'yorumlar'} className="text-sm font-semibold underline">Tüm yorumlar</Link>}
        </div>
        {latest ? (
          <>
            <p>
              <span className="text-3xl font-display font-extrabold text-th-fg">{rating}</span>
              <span className="text-th-fg-sub text-sm"> · {reviews} yorum</span>
            </p>
            {ratingDistribution(values).map((d) => (
              <p key={d.n} className="flex gap-2 items-center">
                <span className="w-4">{d.n}</span>
                <span className="flex-1 h-2 rounded bg-th-border/30 overflow-hidden">
                  <span className="block h-2 bg-[#FFC507]" style={{ width: Math.round(d.ratio * 100) + '%' }} />
                </span>
                <span className="w-10 text-right">{Math.round(d.ratio * 100)}%</span>
              </p>
            ))}
            <p>
              <strong>{reviewerName(latest.user?.data?.attributes)}</strong> · {'★'.repeat(Math.round(Number(latest.value) || 0))}
              {latest.comment ? ' · ' + latest.comment : ''}
            </p>
          </>
        ) : (
          <p>Henüz yorum yok.</p>
        )}
      </div>
      <div className={panel}>
        <h2 className="font-bold">Hızlı işlemler</h2>
        <nav aria-label="Hızlı işlemler" className="grid grid-cols-3 gap-2">
          {shortcuts.map(({ title, icon: Icon, href, hint, badge }) => (
            <Link key={title} href={href} scroll={false} className={link + ' min-w-0 flex-col text-center px-1'}>
              <span className="relative rounded-xl bg-brand-500/20 p-2">
                <Icon size={21} aria-hidden />
                {!!badge && <span className="absolute -right-2 -top-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{badge > 9 ? '9+' : badge}</span>}
              </span>
              <span className="text-xs sm:text-sm">{title}</span>
              <span className="text-xs font-normal text-th-fg-sub">{hint}</span>
            </Link>
          ))}
        </nav>
        <Link className={link} href={settings + 'personel'} scroll={false}>
          <Users size={18} aria-hidden /> Personel ve saatleri düzenle ({staffCount})
          <ChevronRight className="ml-auto" size={16} aria-hidden />
        </Link>
      </div>
      {!!service?.id && (
        <Link href={'/servis-ara/' + service.id} className={link + ' lg:col-span-2'}>
          <Eye size={22} aria-hidden />
          <span>Sayfam nasıl görünüyor?
            <span className="block font-normal text-th-fg-sub">İşletmenizi müşterinin gördüğü haliyle açın</span>
          </span>
          <ChevronRight className="ml-auto" size={18} aria-hidden />
        </Link>
      )}
    </div>
  )
}
