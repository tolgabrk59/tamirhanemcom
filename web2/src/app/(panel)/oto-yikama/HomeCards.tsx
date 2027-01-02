'use client'
/* eslint-disable @next/next/no-img-element */
// Top-of-page cards of the car-wash home, mirroring the mobile home screen:
// guest banner, live appointment, weather, search, gift-wash bubble, referral and the connection error state.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  IonCalendarOutline, IonCheckmarkCircleOutline, IonChevronForward, IonClose, IonLogInOutline, IonPersonAddOutline, MciAccountPlus, MciAlertCircleOutline, MciArrowRight,
  MciCarHatchback, MciCarWash, MciCheck, MciChevronRight, MciContentCopy, MciFlagCheckered, MciGift, MciGiftOutline, MciHandshake, MciHandWave, MciLogin, MciMagnify,
  MciMagnifyClose, MciPercentCircle, MciRefresh, MciServerOff, MciShareVariant, MciSprayBottle, MciStore, MciTimerSand, MciUmbrella, MciWaterPercent, MciWeatherWindy, MciWifiOff,
} from '@/components/icons/mobil'
import { api, login, token, mobileButton as btn, panel } from '@/lib/mobil'
import { appointmentRefresh, weatherUpdated } from '@/lib/appointmentEvents'
import { Loader } from '@/components/shared/Loader'
import {
  activeAppointments, appointmentTime, bookingKeys, liveCard, slotLabel, weatherCard, weatherFromPush, searchHome, loyaltyBubble, formatMoney, ERROR_TEXTS,
  type ActiveAppointment, type LiveCard, type Weather, type SearchResults, type HomeCategory, type SearchService, type SearchCampaign, type Loyalty, type ErrorKind, type Campaign,
} from '@/lib/homeRules'

export const ghostButton = 'inline-flex justify-center items-center min-h-11 px-4 py-2 rounded-xl font-semibold border border-th-border/40 text-th-fg hover:bg-th-fg/5 disabled:opacity-50'
export type RoundCampaign = Campaign & { description: string; subtitle: string; serviceName: string; service: { id: number; name: string; location: string; image: string | null } | null }
export type RoundData = { id: string; type: string; label: string; subtitle: string; campaignCount: number; campaigns: RoundCampaign[]; gradientColors?:[string,string] }

/** null until the browser session has been read, then whether a customer or business is signed in. */
export function useSignedIn(): boolean | null {
  const [value, set] = useState<boolean | null>(null)
  useEffect(() => {
    const check = () => set(!!token())
    check()
    window.addEventListener('th-auth', check)
    window.addEventListener('storage', check)
    return () => {
      window.removeEventListener('th-auth', check)
      window.removeEventListener('storage', check)
    }
  }, [])
  return value
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-[20px] sm:rounded-2xl bg-th-bg max-lg:bg-white dark:max-lg:bg-th-bg border border-th-border/30 p-5 max-sm:pt-2 text-th-fg text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <span aria-hidden className="mx-auto mb-4 block h-1 w-9 rounded-full bg-[#E5E5E5] dark:bg-th-fg/20 sm:hidden" />
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="text-[17px] lg:text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Kapat" onClick={onClose} className="grid size-11 -mx-3 -my-2.5 shrink-0 place-items-center text-th-fg-sub hover:text-th-fg">
            <IonClose size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// 40px buttons as in the app; the touch area stays 44px.
const bannerButton = ' max-lg:relative max-lg:!min-h-10 max-lg:flex-1 max-lg:gap-[5px] max-lg:whitespace-nowrap max-lg:!rounded-[10px] max-lg:!px-3 max-lg:!py-0 max-lg:!text-[13px] max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:-inset-y-1 max-lg:before:content-[""]'
export function GuestBanner({ className = 'section-container mb-6' }: { className?: string }) {
  const [dismissed,setDismissed]=useState(true)
  useEffect(()=>{
    function read(){
      try { setDismissed(localStorage.getItem('guestBannerDismissed')==='true') }
      catch { setDismissed(false) }
    }
    read()
    window.addEventListener('storage',read)
    return ()=>window.removeEventListener('storage',read)
  },[])
  if (dismissed) return null
  const open = (tab: 'login' | 'register') => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab } }))
  return (
    <section className={className} aria-label="Misafir">
      {/* Phone sizes of mobile GuestBanner.tsx; the waving hand stands without its gradient disc. */}
      <div className={panel + ' relative sm:flex sm:items-center sm:justify-between sm:gap-4 sm:space-y-0 sm:!pr-12 max-lg:!rounded-[14px] max-lg:!border-[#FBC300]/30 max-lg:!bg-[#FFFEF7] max-lg:!p-3.5 max-lg:!shadow-none dark:max-lg:!bg-th-bg'}>
        <div className="flex min-w-0 items-center gap-2.5 max-sm:pr-6">
          <MciHandWave size={28} className="shrink-0 text-[#FBC300] lg:hidden" aria-hidden />
          <div className="min-w-0">
          <h2 className="text-sm lg:text-base font-bold text-th-fg">TamirHanem&apos;e Hoş Geldin!</h2>
          <p className="text-xs leading-4 lg:text-sm lg:leading-5 text-th-fg-sub">Giriş yap veya kayıt ol, tüm özelliklerden faydalan</p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="button" className={btn + bannerButton + ' max-lg:!font-bold'} onClick={() => open('login')}><IonLogInOutline size={18} className="lg:hidden" aria-hidden />Giriş Yap</button>
          <button type="button" className={ghostButton + bannerButton + ' max-lg:!border-[1.5px] max-lg:!border-[#FBC300] max-lg:bg-white max-lg:!text-[#8A6A00] dark:max-lg:bg-transparent dark:max-lg:!text-brand-500'} onClick={() => open('register')}><IonPersonAddOutline size={18} className="lg:hidden" aria-hidden />Kayıt Ol</button>
        </div>
        <button type="button" className="absolute top-0 right-0 !mt-0 grid size-11 place-items-center" aria-label="Misafir mesajını kapat"
          onClick={()=>{
            setDismissed(true)
            try {localStorage.setItem('guestBannerDismissed','true')} catch { /* Dismiss for this visit. */ }
          }}><IonClose size={20} className="text-th-fg-sub" aria-hidden /></button>
      </div>
    </section>
  )
}

const STEPS = [
  { label: 'TALEP', icon: MciCarHatchback }, { label: 'PLAN', icon: MciHandshake }, { label: 'ONAY', icon: IonCalendarOutline },
  { label: 'İŞLEM', icon: IonCheckmarkCircleOutline }, { label: 'TESLİM', icon: MciCarWash },
]
// Mobile getVisualStepIndex: how many of the five steps are filled.
const STEPS_DONE: Record<string, number> = { Beklemede: 1, 'Tarih Belirlendi': 2, 'Onaylandı': 4, 'İşlem Başladı': 4, 'Araç Hazır': 5 }
/** Phone: mobile AppointmentStepBar. Decorative: the badge and the message say the same in words. */
function StepBar({ status, tone }: { status: string; tone: string }) {
  const done = STEPS_DONE[status] ?? 0
  return (
    <div aria-hidden className="mt-3.5 flex items-start gap-1 px-0.5 lg:hidden">
      {STEPS.map(({ label, icon: Icon }, i) => (
        <div key={label} className="flex min-w-0 flex-1 items-start gap-1" style={{ color: i < done ? tone : '#C7D0DB' }}>
          <Icon size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className={'mt-[5px] block h-1 rounded-sm bg-current' + (i === done - 1 ? ' motion-safe:animate-pulse' : i < done ? '' : ' opacity-40')} />
            <span className={'mt-1 block text-center text-[8.2px] font-bold leading-none' + (i < done ? '' : ' text-th-fg-sub')}>{label}</span>
          </span>
        </div>
      ))}
      <MciFlagCheckered size={18} className="-mt-1 shrink-0 text-[#CBD5E1]" />
    </div>
  )
}

/** The customer's most advanced running car-wash appointment; opens its detail in "Randevularım". */
export function LiveAppointment({ userId, variant = 'card', fallback }: {
  userId: number
  /** card: the row under the search. band: the yellow opening band of the Pano layout. */
  variant?: 'card' | 'band'
  /** Drawn when a read is over and no appointment is running. */
  fallback?: React.ReactNode
}) {
  const [items, setItems] = useState<ActiveAppointment[]>([])
  const [read, setRead] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let active = true
    let pending: ReturnType<typeof setTimeout> | undefined
    const load = () => {
      clearTimeout(pending)
      pending = undefined
      return api('/api/home?kind=appointments')
        .then((r) => {
          if (active) setItems(activeAppointments(r.data || [], userId))
        })
        .catch(() => {})
        // A failed read is over too: the band then shows what it was given for that case, never a guess.
        .finally(() => { if (active) setRead(true) })
    }
    // A booking change reaches the open page as an invalidation: the socket bridge sends the refresh and the inbox
    // event together, booking screens send th-booking. One read per burst; a read-state update is not a change.
    const schedule = () => {
      clearTimeout(pending)
      pending = setTimeout(load, 150)
    }
    const events = [appointmentRefresh, 'th-booking', 'th-inbox-push']
    load()
    const timer = setInterval(load, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    events.forEach((name) => window.addEventListener(name, schedule))
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(timer)
      clearTimeout(pending)
      events.forEach((name) => window.removeEventListener(name, schedule))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId])
  const apt = items[0]
  const vm = apt ? liveCard(apt, now) : null
  const ticking = !!vm?.countdown
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ticking ? 1000 : 30000)
    return () => clearInterval(id)
  }, [ticking])
  if (variant === 'band') {
    // Until the first read is over nothing is known: a quiet placeholder, so a visitor with an appointment never
    // sees the invitation for a moment.
    if (!apt || !vm) return read ? fallback ?? null : <AppointmentBandPending />
    return <AppointmentBand apt={apt} vm={vm} extra={items.length - 1} now={now} />
  }
  if (!apt || !vm) return null
  const subtitle = [apt.serviceNames.join(', '), apt.vehicleLabel].filter(Boolean).join(' · ')
  const extra = items.length - 1
  return (
    <section className="section-container mb-3.5 lg:mb-6">
      <Link
        href={`/profilim/randevular?appointmentId=${apt.id}`}
        aria-label={`${apt.serviceName}, ${vm.badge}. ${vm.message}. Detayları aç`}
        className="relative block overflow-hidden rounded-[22px] border bg-white px-[13px] pb-[11px] pt-3 shadow-[0_6px_14px_rgba(90,90,90,0.07)] hover:brightness-105 dark:bg-th-bg lg:rounded-2xl lg:bg-th-bg lg:p-4 lg:shadow-none"
        style={{ borderColor: vm.tone + '55' }}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-16 lg:hidden" style={{ background: `linear-gradient(${vm.tone}1A, ${vm.tone}00)` }} />
        <div className="relative flex items-center gap-2.5 lg:gap-3">
          {apt.serviceImage ? (
            <img src={apt.serviceImage} alt="" className="size-10 lg:size-11 rounded-xl object-cover shrink-0" />
          ) : (
            <span className="size-10 lg:size-11 flex items-center justify-center shrink-0 rounded-xl bg-[#FFF4CC] text-[#5A5A5A] lg:bg-transparent lg:text-th-fg"><MciCarWash className="size-5 lg:size-7" aria-hidden /></span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] leading-5 font-extrabold lg:text-base lg:font-bold text-th-fg truncate">{apt.serviceName}</p>
            {!!subtitle && <p className="text-[11.5px] max-lg:font-medium lg:text-xs text-th-fg-sub truncate">{subtitle}</p>}
          </div>
          <span className="inline-flex max-w-[46%] shrink-0 items-center gap-[5px] rounded-full border px-2 py-1 text-[10px] font-extrabold lg:max-w-none lg:px-2.5 lg:text-[11px] lg:font-bold" style={{ color: vm.tone, borderColor: vm.tone + '47', backgroundColor: vm.tone + '1A' }}>
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current motion-safe:animate-pulse lg:hidden" />
            <span className="truncate">{vm.badge}</span>
          </span>
        </div>
        <StepBar status={apt.status} tone={vm.tone} />
        <div className="mt-2 flex items-center justify-between gap-2 lg:mt-3 lg:gap-3">
          {vm.countdown ? (
            <div className="flex items-center gap-2 min-w-0" aria-label={`${vm.countdown.label} ${vm.countdown.value}`}>
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 font-extrabold tabular-nums text-[13px] lg:px-2.5 lg:text-sm lg:font-bold" style={{ color: vm.tone, borderColor: vm.tone + '3D', backgroundColor: vm.tone + '14' }}>
                <MciTimerSand className="size-[13px] lg:size-3.5" aria-hidden />
                {vm.countdown.value}
              </span>
              <span className="text-[11.5px] max-lg:font-semibold lg:text-xs text-th-fg-sub truncate">{vm.countdown.label}</span>
            </div>
          ) : (
            <p className="text-xs max-lg:font-semibold max-lg:text-th-fg lg:text-sm text-th-fg-sub min-w-0 truncate">{vm.message}</p>
          )}
          <div className="flex items-center gap-2 shrink-0">
            {!!vm.timeLabel && (
              <div className="text-right">
                <p className="text-xs font-semibold text-th-fg">{vm.timeLabel}</p>
                {!!vm.extendedMinutes && <p className="text-[11px]" style={{ color: vm.tone }}>+{vm.extendedMinutes} dk uzatıldı</p>}
              </div>
            )}
            <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: vm.tone + '1F' }}>
              <IonChevronForward className="size-3.5 lg:size-4" style={{ color: vm.tone }} aria-hidden />
            </span>
          </div>
        </div>
      </Link>
      {extra > 0 && (
        <Link href="/profilim/randevular" className="relative mt-1.5 flex w-fit items-center gap-0.5 text-[11.5px] font-semibold text-th-fg-sub before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:text-th-fg max-lg:ml-auto max-lg:px-1 lg:mt-2 lg:gap-1 lg:text-xs lg:font-normal">
          +{extra} aktif randevu daha <IonChevronForward size={12} aria-hidden />
        </Link>
      )}
    </section>
  )
}

const BAND = 'relative overflow-hidden rounded-[20px] bg-[#FBC300] p-5 text-[#5A5A5A] lg:px-8 lg:py-7'
const BAND_TITLE = 'font-display text-[30px] font-extrabold leading-[1.1] tracking-tight lg:text-[44px] lg:leading-[1.05]'
const BAND_BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-semibold text-[#5A5A5A] transition hover:brightness-95 active:scale-[0.98] lg:px-4'
const BAND_ACTIONS = 'mt-5 grid grid-cols-2 gap-2.5 lg:mt-0 lg:flex lg:shrink-0'

/** "1 saat 30 dk" from the minutes the business gave for the work. */
function durationText(minutes: number | null) {
  if (!minutes || !(minutes > 0)) return ''
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours} saat` : '', rest ? `${rest} dk` : ''].filter(Boolean).join(' ')
}

/** The two parts of the band's sentence: the business name follows the lead as it is written, so no suffix is guessed. */
function bandLead(apt: ActiveAppointment, now: number) {
  if (apt.status === 'İşlem Başladı') return { lead: 'Aracın şu an yıkanıyor', when: '' }
  if (apt.status === 'Araç Hazır') return { lead: apt.vehicleReceivedAt ? 'Aracını teslim aldın' : 'Aracın hazır', when: '' }
  if (apt.vehicleDelivered || apt.customerClaimedDelivery) return { lead: 'Aracın işletmede', when: '' }
  const label = slotLabel(appointmentTime(apt.matchedDate), new Date(now))
  const cut = label ? label.lastIndexOf(' ') : -1
  return { lead: 'Aracın sıradaki randevusu', when: label ? `${label.slice(0, cut).toLocaleLowerCase('tr')} ${label.slice(cut + 1)}` : '' }
}

function AppointmentBandPending() {
  return (
    <div className={BAND} aria-busy="true">
      <span className="sr-only" role="status">Randevun okunuyor…</span>
      <span aria-hidden className="block animate-pulse space-y-3">
        <span className="block h-3 w-36 rounded-full bg-[#5A5A5A]/15" />
        <span className="block h-8 w-4/5 rounded-lg bg-[#5A5A5A]/15" />
        <span className="block h-8 w-3/5 rounded-lg bg-[#5A5A5A]/15" />
        <span className="block h-4 w-2/5 rounded-full bg-[#5A5A5A]/15" />
      </span>
    </div>
  )
}

/** The running appointment as the opening band of the Pano layout: what happens to the car, where and when. */
function AppointmentBand({ apt, vm, extra, now }: { apt: ActiveAppointment; vm: LiveCard; extra: number; now: number }) {
  const { lead, when } = bandLead(apt, now)
  const duration = durationText(apt.estimatedDuration)
  const detail = apt.status === 'İşlem Başladı' ? vm.timeLabel : null
  return (
    <div className={BAND}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <span className="block text-[11.5px] font-bold tracking-[0.08em]">OTO YIKAMA · SIRADAKİ RANDEVUN</span>
          <p className={'mt-2.5 ' + BAND_TITLE}>
            {lead} <strong>{apt.serviceName}</strong>{when && <>, {when}</>}.
          </p>
          <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] font-medium">
            {!!apt.vehicleLabel && <li className="inline-flex items-center gap-1.5"><MciCarHatchback size={18} aria-hidden />{apt.vehicleLabel}</li>}
            {apt.serviceNames.length > 0 && <li>{apt.serviceNames.join(' + ')}</li>}
            <li>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[12px] font-bold" style={{ color: vm.tone }}>
                <span aria-hidden className="size-2 rounded-full motion-safe:animate-pulse" style={{ backgroundColor: vm.tone }} />
                {vm.badge}
              </span>
            </li>
            {!!duration && <li>{duration}</li>}
          </ul>
          <p className="mt-2.5 text-[14px] font-medium">
            {vm.countdown ? (
              // Phone: the digits under the label, so a pill floating at the edge of the window never covers them.
              <span className="inline-flex flex-col items-start gap-1 lg:flex-row lg:items-center lg:gap-1.5" aria-label={`${vm.countdown.label} ${vm.countdown.value}`}>
                <span aria-hidden className="inline-flex items-center gap-1.5"><MciTimerSand size={16} />{vm.countdown.label}</span>
                <strong aria-hidden className="font-display text-[24px] font-extrabold leading-none tabular-nums lg:text-[17px]">{vm.countdown.value}</strong>
                {detail && <span aria-hidden>· {detail}</span>}
              </span>
            ) : vm.message}
          </p>
        </div>
        <div className={BAND_ACTIONS}>
          <Link href={`/profilim/randevular?appointmentId=${apt.id}`} className={BAND_BUTTON + ' bg-white'}>Randevuyu gör <IonChevronForward size={16} aria-hidden /></Link>
          <Link href="/randevu" className={BAND_BUTTON + ' border-[1.5px] border-[#5A5A5A]/50'}>Yeni randevu</Link>
        </div>
      </div>
      {extra > 0 && (
        <Link href="/profilim/randevular" className="relative mt-3 inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold underline underline-offset-2">
          +{extra} randevun daha var <IonChevronForward size={14} aria-hidden />
        </Link>
      )}
    </div>
  )
}

/** The same band for a visitor without a running appointment: the way in. */
export function AppointmentInvite() {
  return (
    <div className={BAND}>
      <span className="block text-[11.5px] font-bold tracking-[0.08em]">OTO YIKAMA</span>
      <p className={'mt-2.5 max-w-[26ch] ' + BAND_TITLE}>En yakın servisi bul, randevunu şimdi al.</p>
      <p className="mt-2.5 text-[14px] font-medium lg:text-[15px]">Fiyatları karşılaştır, saatini seç; onay gelince haber veririz.</p>
      <div className={BAND_ACTIONS}>
        <Link href="/randevu" className={BAND_BUTTON + ' bg-white'}>Randevu al <IonChevronForward size={16} aria-hidden /></Link>
        <Link href="/servis-ara?tip=car_wash" className={BAND_BUTTON + ' border-[1.5px] border-[#5A5A5A]/50'}>Servisleri gör</Link>
      </div>
    </div>
  )
}

/** Wash-weather card for signed-in users: refreshed every 30 minutes, hidden when the weather is unavailable. */
export function WeatherCard() {
  const [weather, setWeather] = useState<Weather | null>(null)
  useEffect(() => {
    let active = true
    const load = () =>
      api('/api/home?kind=weather')
        .then((r) => {
          if (active) setWeather(r.data || null)
        })
        .catch(() => {
          if (active) setWeather(null)
        })
    load()
    const timer = setInterval(load, 30 * 60 * 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    // Mobile WeatherSection.tsx:171-180: a weather:updated push replaces the shown weather at once.
    const onWeather = (event: Event) => {
      const next = weatherFromPush((event as CustomEvent).detail)
      if (active && next) setWeather(next)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener(weatherUpdated, onWeather)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(weatherUpdated, onWeather)
    }
  }, [])
  if (!weather) return null
  const card = weatherCard(weather)
  return (
    <section className="section-container mb-6">
      <Link
        href={`/randevu?hizmet=${bookingKeys(card.services).join(',')}`}
        className="relative flex min-h-[88px] gap-2 overflow-hidden rounded-2xl border border-th-border/30 bg-white p-3 text-th-fg shadow-[0_1px_2px_rgba(90,90,90,0.04),0_10px_28px_rgba(90,90,90,0.07)] transition-colors hover:border-[#FBC300] dark:bg-th-bg dark:shadow-none md:gap-3 md:p-4"
      >
        {/* The Pano's own card (the user's colour rule, 2027-01-01: the brand yellow #FBC300, no gradient, no orange).
         * Below md the sizes are those of mobile WeatherSection; from md the same card is larger. */}
        <div className="relative flex min-w-0 flex-1 flex-col justify-center">
          <p className="mb-[3px] flex items-center gap-1.5 text-[28px] font-bold leading-[1.2] md:mb-0 md:gap-2">
            <span aria-hidden>{card.emoji}</span>
            {card.temperature}
          </p>
          <p className="mb-0.5 truncate text-sm font-bold leading-[1.2] md:mb-0 md:text-base">{card.title}</p>
          <p className="line-clamp-2 text-[11px] leading-[14px] text-th-fg-sub md:text-sm">{card.subtitle}</p>
        </div>
        <div className="relative flex shrink-0 flex-col items-end justify-between md:justify-center md:gap-2">
          <p className="flex flex-col items-end text-[10px] leading-[1.2] text-th-fg-sub md:flex-row md:items-center md:gap-3 md:text-xs">
            <span className="mb-0.5 inline-flex items-center gap-[3px] md:mb-0 md:gap-1"><MciWaterPercent className="size-3" aria-hidden />{card.humidity}</span>
            <span className="mb-0.5 inline-flex items-center gap-[3px] md:mb-0 md:gap-1"><MciWeatherWindy className="size-3" aria-hidden />{card.wind}</span>
          </p>
          <span className="mt-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded-[10px] bg-[#FBC300] px-2.5 py-[7px] text-xs font-bold leading-[1.2] text-[#5A5A5A] md:mt-0 md:gap-1 md:px-3 md:text-sm">
            {card.button}
            <MciChevronRight className="size-3.5 md:size-4" aria-hidden />
          </span>
          {card.precipitation && (
            <span className="mt-[3px] inline-flex items-center gap-[3px] text-[9px] leading-[1.2] text-th-fg-sub md:mt-0 md:gap-1 md:text-[11px]"><MciUmbrella className="size-2.5 md:size-3" aria-hidden />{card.precipitation}</span>
          )}
        </div>
      </Link>
    </section>
  )
}

const GROUPS: { key: keyof SearchResults; title: string }[] = [
  { key: 'categories', title: 'OTO YIKAMA HİZMETLERİ' },
  { key: 'services', title: 'SERVİSLER' },
  { key: 'campaigns', title: 'KAMPANYALAR' },
]
// Mobile CarWashHome performGlobalSearch: icon and tone of each group, on a pale tile of the same tone.
const GROUP_LOOK = {
  categories: { icon: MciSprayBottle, tile: 'bg-[#00D4AA]/[0.08] text-[#00D4AA]' },
  services: { icon: MciStore, tile: 'bg-[#3B82F6]/[0.08] text-[#3B82F6]' },
  campaigns: { icon: MciPercentCircle, tile: 'bg-[#F59E0B]/[0.08] text-[#F59E0B]' },
}
/** Home search: 300 ms after typing stops; wash services, businesses (signed-in only) and campaigns. */
export function HomeSearch({ query, onChange, signedIn, categories }: {
  query:string; onChange:(text:string)=>void; signedIn:boolean; categories?:HomeCategory[]
}) {
  const [open,show] = useState(false)
  const [selected,select] = useState('')
  const [revision,retry] = useState(0)
  const [source,setSource] = useState<{
    query:string; signedIn:boolean; revision:number; services?:SearchService[]; campaigns?:SearchCampaign[]
    failed:string[]; loading:boolean
  }>()
  const root = useRef<HTMLDivElement>(null)
  const submit = useRef<(()=>void) | null>(null)
  const visible = open && !!query.trim()
  const current = source?.query===query && source.signedIn===signedIn && source.revision===revision ? source : null
  const results = searchHome(query,current?.services ?? [],current?.campaigns ?? [],signedIn)
  const items = GROUPS.flatMap(group=>results[group.key].map(item=>group.key+'-'+item.id))
  const active = visible ? items.indexOf(selected) : -1
  const hide = () => {show(false);select('');setSource(undefined)}
  useEffect(()=>{
    if(!visible || !root.current)return
    const el=root.current
    function fit(){
      const viewport=window.visualViewport
      const height=viewport?.height ?? innerHeight
      const top=el.getBoundingClientRect().top-(viewport?.offsetTop || 0)
      const menu=Math.max(96,Math.min(448,height*.55,height-225))
      el.style.setProperty('--wash-height',menu+'px')
      const desired=Math.max(76,height-menu-el.offsetHeight-96)
      if(top>desired+1 || top<70)window.scrollBy({top:top-desired,behavior:'instant'})
    }
    fit()
    window.visualViewport?.addEventListener('resize',fit)
    return ()=>window.visualViewport?.removeEventListener('resize',fit)
  },[visible])
  useEffect(()=>{
    if (!visible) return
    const controller=new AbortController()
    const session=token()
    const valid=()=>!controller.signal.aborted && session===token()
    const read=async(kind:string)=>{
      const r=await api('/api/home?kind='+kind,'GET',undefined,session,controller.signal)
      if(!Array.isArray(r.data)) throw Error()
      return r.data
    }
    let started=false
    const search=()=>{
      if(started || !valid()) return
      started=true
      const business=signedIn ? read('search') : Promise.resolve([])
      const offers=read('rounds').then(rows=>(rows as RoundData[]).flatMap(r=>r.campaigns).map(c=>({
        id:c.id,title:c.title,description:c.description,serviceName:c.serviceName,
        applicable:c.applicableServices,serviceId:c.service?.id,
      })))
      const base={query,signedIn,revision}
      setSource({...base,failed:[],loading:true})
      const update=(part:{services:SearchService[]}|{campaigns:SearchCampaign[]}|{failed:string})=>{
        if(!valid()) return
        setSource(previous=>previous && ('failed' in part
          ? {...previous,failed:[...previous.failed,part.failed]} : {...previous,...part}))
      }
      Promise.all([
        business.then(services=>update({services})).catch(()=>update({failed:'Servisler'})),
        offers.then(campaigns=>update({campaigns})).catch(()=>update({failed:'Kampanyalar'})),
      ]).then(()=>{if(valid())setSource(previous=>previous && {...previous,loading:false})})
    }
    submit.current=search
    const timer=setTimeout(search,300)
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))hide()}
    document.addEventListener('pointerdown',outside)
    return ()=>{
      clearTimeout(timer)
      controller.abort()
      submit.current=null
      document.removeEventListener('pointerdown',outside)
    }
  },[query,visible,signedIn,revision])

  useEffect(()=>{
    if(active>=0) document.getElementById('wash-option-'+active)?.scrollIntoView({block:'nearest'})
  },[active])
  function clear(){
    onChange('')
    hide()
  }
  const loading=!current || current.loading
  return (
    <div className="relative min-w-0" ref={root}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))hide()}}>
      <MciMagnify aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-mobile-brand pointer-events-none lg:left-3 lg:w-4 lg:h-4 lg:text-th-fg-sub" />
      <input id="wash-search" name="search" autoComplete="off" type="search" enterKeyHint="search" value={query}
        role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible?'wash-results':undefined}
        aria-activedescendant={active>=0?'wash-option-'+active:undefined}
        onChange={e=>{onChange(e.target.value);select('');setSource(undefined);show(true)}} onFocus={()=>show(true)} onClick={()=>show(true)}
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing) return
          if(e.key==='Escape' && visible){e.preventDefault();hide()}
          if(!query.trim()) return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            show(true)
            if(items.length)select(items[e.key==='ArrowDown'?(active+1)%items.length:(active<=0?items.length-1:active-1)])
          }
          if(e.key==='Enter'){
            e.preventDefault()
            if(active>=0) document.getElementById('wash-option-'+active)?.click()
            else if(visible) submit.current?.()
            else {show(true);requestAnimationFrame(()=>submit.current?.())}
          }
        }}
        placeholder="Servis, hizmet ya da kategori ara..." aria-label="Ara"
        className="input-dark h-11 !pl-11 rounded-full border-[1.5px] border-[#FDE9A8] bg-white text-mobile-ink shadow-[0_4px_14px_rgba(90,90,90,0.10)] placeholder:text-[#BDBDBD] focus:border-mobile-brand focus:shadow-[0_0_0_3px_rgba(251,195,0,0.2)] dark:border-mobile-brand/50 dark:bg-th-bg dark:text-th-fg lg:h-auto lg:!pl-9 lg:rounded-xl lg:border lg:border-[var(--input-border)] lg:bg-[var(--input-bg)] lg:text-[rgb(var(--th-fg))] lg:shadow-none lg:placeholder:text-[var(--input-placeholder)] lg:focus:border-[var(--input-focus-border)] lg:focus:shadow-[0_0_0_3px_var(--input-focus-ring)]" />
      {visible && (
        <div className="absolute left-0 right-0 top-full mt-2 z-30 max-h-[var(--wash-height,55dvh)] overflow-y-auto overscroll-contain rounded-2xl border border-th-border/30 bg-th-bg shadow-xl p-2 text-left"
          onMouseDown={e=>e.preventDefault()}>
          <div id="wash-results" role="listbox" aria-label="Arama sonuçları" aria-busy={loading}>
            {GROUPS.filter(g=>results[g.key].length).map(g=>{
              const {icon:Icon,tile}=GROUP_LOOK[g.key]
              return <div role="group" aria-label={g.title} key={g.key} className="mb-1">
                <p className="px-3 pt-2 pb-2 text-[11px] font-semibold tracking-[0.5px] lg:pb-1 lg:text-xs lg:font-bold lg:tracking-wide text-th-fg-sub">{g.title}</p>
                {results[g.key].map(item=>{
                  const icon=item.image || (g.key==='categories' && categories?.find(c=>c.key===item.id)?.icon)
                  const i=items.indexOf(g.key+'-'+item.id)
                  return <Link key={g.key+item.id} id={'wash-option-'+i} role="option" aria-selected={active===i}
                    href={item.href} tabIndex={-1} onClick={clear} prefetch={false}
                    className="flex items-center gap-3 rounded-xl px-3 py-2 max-lg:mb-1 max-lg:bg-[#FAFAFA] max-lg:px-4 max-lg:py-2.5 dark:max-lg:bg-th-fg/5 hover:bg-th-fg/5 aria-selected:!bg-amber-400/25">
                    {icon ? <img src={icon} alt="" className="size-[38px] rounded-[10px] object-cover shrink-0" /> :
                      <span className={'size-[38px] flex items-center justify-center shrink-0 rounded-[10px] '+tile}><Icon size={18} aria-hidden/></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-th-fg truncate">{item.title}</span>
                      {!!item.subtitle && <span className="block text-xs text-th-fg-sub truncate">{item.subtitle}</span>}
                    </span>
                    <MciChevronRight size={20} className="text-[#8A8A8A] shrink-0" aria-hidden/>
                  </Link>
                })}
              </div>
            })}
          </div>
          {loading ? <Loader size="small" label="Aranıyor..." className="p-3" />
            : current.failed.length ? <p className="p-2 text-sm" role="alert">
              {current.failed.join(' ve ')} yüklenemedi. <button type="button" className="min-h-11 underline" onClick={()=>{root.current?.querySelector('input')?.focus();retry(n=>n+1);select('')}}>Tekrar dene</button>
            </p> : !items.length && <p role="status" className="p-4 text-sm text-th-fg-sub text-center break-words max-lg:py-8 max-lg:font-medium"><MciMagnifyClose size={48} className="mx-auto mb-4 text-[#8A8A8A] lg:hidden" aria-hidden/>&quot;{query}&quot; için sonuç bulunamadı</p>}
        </div>
      )}
    </div>
  )
}

// Mobile components/home/LoyaltyBubble.tsx: a pill floating at the edge of the screen. Dragged, it follows the
// finger or the mouse and sticks to the nearest edge when let go (160-178); the place is remembered (139-143,
// STORAGE_POSITION) and comes back inside the window (81-106). A press under 4 px is a tap (minDistance 4).
// On the web the drag is mouse, touch (pointer events) or the arrow keys; the pill stays a button for the
// keyboard and the screen reader. UI-NOTLARI B.19.
const BUBBLE_EDGE = 12
const BUBBLE_WIDTH = 168
const BUBBLE_HEIGHT = 48
const BUBBLE_TOP = 64
// The default corner, from the bottom of the window. Phone: 51 px above the tab bar (65 px), where the store app
// (2.3.0) shows the pill, so it stands beside a section title and not on the row under it; from lg the former 96 px.
const bubbleBottom = () => (window.innerWidth < 1024 ? 116 : 96)
const ARROW_STEP = 24
type Side = 'left' | 'right'
/** x is from the left edge of the window; side is set once the pill sticks to an edge. */
type BubblePlace = { x: number; y: number; side?: Side }
type Box = { current: HTMLDivElement | null }
const bubbleSize = (box: Box) => ({ width: box.current?.offsetWidth || BUBBLE_WIDTH, height: box.current?.offsetHeight || BUBBLE_HEIGHT })
const clampX = (x: number, width: number) => Math.min(Math.max(BUBBLE_EDGE, x), window.innerWidth - width - BUBBLE_EDGE)
const clampY = (y: number, height: number) => Math.min(Math.max(BUBBLE_TOP, y), window.innerHeight - height - BUBBLE_EDGE)
const edgeX = (side: Side, width: number) => (side === 'left' ? BUBBLE_EDGE : window.innerWidth - width - BUBBLE_EDGE)
const sideOf = (box: Box, x: number) => (x + bubbleSize(box).width / 2 < window.innerWidth / 2 ? 'left' : 'right') as Side
const bubbleAt = (box: Box, x: number, y: number, side?: Side): BubblePlace => {
  const { width, height } = bubbleSize(box)
  return { x: side ? edgeX(side, width) : clampX(x, width), y: clampY(y, height), ...(side ? { side } : {}) }
}
const corner = (box: Box) => bubbleAt(box, window.innerWidth - bubbleSize(box).width - BUBBLE_EDGE, window.innerHeight - bubbleSize(box).height - bubbleBottom())
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Floating gift-wash bubble (customers only). Closing it hides it until the numbers change. */
export function LoyaltyBubble({ loyalty, userId }: { loyalty: Loyalty; userId: number }) {
  const dismissStorage = 'home.loyaltyBubble.dismissedFor.' + userId
  const placeStorage = 'home.loyaltyBubble.position.' + userId
  const bubble = loyaltyBubble(loyalty)
  const [hidden, setHidden] = useState(true)
  const [open, setOpen] = useState(false)
  // null: the default corner (right-3; bottom 116 px on the phone, 96 px from lg); once moved, the pixel place.
  const [place, setPlace] = useState<BubblePlace | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const press = useRef({ id: -1, x: 0, y: 0, from: null as BubblePlace | null, last: null as BubblePlace | null, moved: false })
  // The click that ends a drag is not a press; the next pointer down or key clears it.
  const swallowed = useRef(false)
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(dismissStorage) === bubble.dismissKey)
    } catch {
      setHidden(false)
    }
  }, [bubble.dismissKey, dismissStorage])
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(placeStorage) || 'null') as { side?: string; y?: number } | null
      if (!saved || (saved.side !== 'left' && saved.side !== 'right')) return
      setPlace(bubbleAt(box, 0, Number(saved.y) || 0, saved.side))
    } catch {
      // Unreadable storage: the default corner.
    }
  }, [placeStorage])
  // A turned or resized window keeps the side and pulls the height back inside. The remembered place was computed
  // before the pill was drawn, with its size unknown (168 px): once the pill is on screen it is fitted again with the
  // real size, or a wider pill (lg: larger type) hangs over the edge and jumps when dragged.
  const placed = place !== null
  const shown = !hidden
  useEffect(() => {
    if (!placed || !shown) return
    const fit = () => setPlace(now => (now ? bubbleAt(box, now.x, now.y, now.side) : now))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [placed, shown, box])
  const keep = (next: BubblePlace) => {
    try {
      localStorage.setItem(placeStorage, JSON.stringify({ side: next.side ?? sideOf(box, next.x), y: Math.round(next.y) }))
    } catch {}
  }
  const dismiss = () => {
    try {
      localStorage.setItem(dismissStorage, bubble.dismissKey)
    } catch {}
    setHidden(true)
  }
  const close = useCallback(() => setOpen(false), [])
  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    swallowed.current = false
    const from = place ?? corner(box)
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from, last: from, moved: false }
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {}
  }
  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current
    if (p.id !== event.pointerId || !p.from) return
    const dx = event.clientX - p.x, dy = event.clientY - p.y
    if (!p.moved) {
      if (Math.hypot(dx, dy) < 4) return
      p.moved = true
    }
    p.last = bubbleAt(box, p.from.x + dx, p.from.y + dy)
    setPlace(p.last)
  }
  const onPointerEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current
    if (p.id !== event.pointerId) return
    press.current.id = -1
    if (!p.moved || !p.last) return
    // It sticks to the nearest edge (mobile 171-178); the place is remembered like STORAGE_POSITION.
    const next = bubbleAt(box, p.last.x, p.last.y, sideOf(box, p.last.x))
    setPlace(next)
    keep(next)
    swallowed.current = true
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    swallowed.current = false
    const arrow = ARROWS[event.key]
    if (!arrow) return
    event.preventDefault()
    const from = place ?? corner(box)
    const [dx, dy] = arrow
    const side = dx ? ((dx < 0 ? 'left' : 'right') as Side) : from.side
    const next = bubbleAt(box, side ? edgeX(side, bubbleSize(box).width) : from.x, from.y + dy * ARROW_STEP, side)
    setPlace(next)
    keep(next)
  }
  const steps = [
    <>Her {loyalty.targetWashes} yıkamada <strong>1 ücretsiz yıkama</strong> kazan</>,
    <>Dış yıkama bedeli toplamdan düşülür, dilediğin hizmeti ekleyebilirsin</>,
    <>Hakkın geçerli olduğu işletmelerde otomatik uygulanır</>,
  ]
  return (
    <>
      {!hidden && (
        <div ref={box} data-loyalty-bubble
          className={'fixed z-40 flex items-center rounded-full border-2 border-[#FBC300] bg-white shadow-lg text-[#5A5A5A]' + (place ? '' : ' right-3 bottom-[116px] lg:bottom-24')}
          style={place ? { left: place.x, top: place.y } : undefined}>
          <button type="button" onClick={() => { if (!swallowed.current) setOpen(true) }} onKeyDown={onKeyDown}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
            aria-label={`${bubble.title}. ${bubble.subtitle}`}
            className="flex cursor-grab touch-none select-none items-center gap-[9px] pl-1.5 pr-3.5 py-1.5 text-left lg:gap-2 lg:pr-1">
            <span className="w-9 h-9 flex items-center justify-center shrink-0"><MciGift size={28} className="text-[#FBC300]" aria-hidden /></span>
            <span className="whitespace-nowrap">
              <span className="block text-[12.5px] font-extrabold lg:text-sm lg:font-bold leading-tight">{bubble.title}</span>
              {/* Phone: a thin progress bar while a gift is on its way; the words stay for the screen reader. */}
              <span className={'block text-[10px] font-semibold lg:text-[11px] lg:font-normal text-[#737373] leading-tight' + (loyalty.hasReward ? '' : ' max-lg:sr-only')}>{bubble.subtitle}</span>
              {!loyalty.hasReward && <span aria-hidden className="mt-1 block h-1 w-[74px] overflow-hidden rounded-full bg-[#F1F1F1] lg:hidden"><span className="block h-full rounded-full bg-[#FBC300]" style={{ width: Math.min(100, loyalty.currentWashes / Math.max(1, loyalty.targetWashes) * 100) + '%' }} /></span>}
            </span>
          </button>
          <button type="button" onClick={dismiss} aria-label="Kapat" className={'text-[#8A8A8A] hover:text-[#5A5A5A] max-lg:absolute max-lg:-top-[21px] max-lg:grid max-lg:size-11 max-lg:place-items-center lg:p-2 ' + (place?.side === 'left' ? 'max-lg:-right-[18px]' : 'max-lg:-left-[18px]')}>
            <span className="max-lg:grid max-lg:size-[18px] max-lg:place-items-center max-lg:rounded-full max-lg:border-[1.5px] max-lg:border-white max-lg:bg-[#5A5A5A]/85 max-lg:text-white"><IonClose className="size-2.5 lg:size-4" aria-hidden /></span>
          </button>
        </div>
      )}
      {open && (
        <Modal title="Hediye Yıkama" onClose={close}>
          <p className="text-sm text-th-fg-sub -mt-2 mb-4">
            {loyalty.hasReward ? `${loyalty.availableRewards} ücretsiz yıkama hakkın hazır!` : `${loyalty.washesUntilReward || loyalty.targetWashes - loyalty.currentWashes} yıkama sonra bedava!`}
          </p>
          <div className="flex items-center gap-4 mb-3 rounded-2xl bg-[#F8F9FA] p-4 dark:bg-th-fg/5 lg:mb-4 lg:rounded-none lg:bg-transparent lg:p-0 dark:lg:bg-transparent">
            <div style={{ '--p': Math.min(100, loyalty.currentWashes / Math.max(1, loyalty.targetWashes) * 100) + '%' } as React.CSSProperties}
              className="relative isolate size-20 rounded-full flex items-baseline justify-center shrink-0 max-lg:content-center max-lg:flex-wrap max-lg:bg-[conic-gradient(#00D4AA_var(--p),#F0F0F0_0)] max-lg:before:absolute max-lg:before:inset-2 max-lg:before:-z-10 max-lg:before:rounded-full max-lg:before:bg-[#F8F9FA] max-lg:before:content-[''] dark:max-lg:before:bg-th-bg lg:items-center lg:border-4 lg:border-brand-500">
              <span className="text-2xl font-extrabold max-lg:text-[#0F7A68] dark:max-lg:text-[#00D4AA]">{loyalty.currentWashes}</span>
              <span className="text-sm text-th-fg-sub">/{loyalty.targetWashes}</span>
            </div>
            <dl className="grid grid-cols-3 gap-2 flex-1 text-center">
              {[['Toplam', String(loyalty.totalWashes)], ['Ödül', String(loyalty.totalRewardsEarned)], ['Tasarruf', '—']].map(([label, value]) => (
                <div key={label}>
                  <dd className="font-bold">{value}</dd>
                  <dt className="text-xs text-th-fg-sub">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
          {loyalty.availableRewards > 0 && (
            <p className="inline-flex items-center gap-2 rounded-full bg-[#FBC300]/15 px-3 py-1.5 text-sm font-semibold mb-4"><MciGiftOutline size={16} className="text-[#FBC300]" aria-hidden />{loyalty.availableRewards} kullanılabilir ödül</p>
          )}
          <h3 className="font-bold mb-2">Nasıl Çalışır?</h3>
          <ol className="space-y-2 mb-5">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm text-th-fg-sub">
                <span className="w-6 h-6 rounded-full bg-[#0F7A68] text-white lg:bg-brand-500/15 lg:text-brand-500 font-bold text-xs flex items-center justify-center shrink-0">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Link href={loyalty.hasReward ? '/randevu?hediye=1' : '/randevu'} className={btn + ' w-full gap-2'}>
            {loyalty.hasReward ? <MciGift size={18} aria-hidden /> : <MciCarWash size={18} aria-hidden />}
            {loyalty.hasReward ? 'Ücretsiz Yıkamayı Kullan' : 'Yıkama Yaptır'}
            <MciArrowRight size={18} aria-hidden />
          </Link>
        </Modal>
      )}
    </>
  )
}

type ReferralStats = { total_invites: number; completed: number; total_earned: number }
/** "Arkadaşını davet et": guests are asked to sign in; signed-in users get their code loaded right away. */
export function ReferralCard({ signedIn }: { signedIn: boolean }) {
  const [data, setData] = useState<{ code: string | null; stats: ReferralStats | null; loading: boolean; error: string | null }>({ code: null, stats: null, loading: signedIn, error: null })
  const [modal, setModal] = useState<'none' | 'detail' | 'login'>('none')
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setData((d) => ({ ...d, loading: true, error: null }))
    try {
      const r = await api('referrals/my-code')
      if (r.referral_code) setData({ code: r.referral_code, stats: r.stats || { total_invites: 0, completed: 0, total_earned: 0 }, loading: false, error: null })
      else setData((d) => ({ ...d, loading: false, error: 'Kod alınamadı' }))
    } catch (e) {
      setData((d) => ({ ...d, loading: false, error: e instanceof Error ? e.message : 'Bağlantı hatası' }))
    }
  }, [])
  useEffect(() => {
    if (signedIn) load()
    else setData({ code: null, stats: null, loading: false, error: null })
  }, [signedIn, load])
  const close = useCallback(() => setModal('none'), [])
  function press() {
    if (!signedIn) return setModal('login')
    if (data.error || (!data.code && !data.loading)) return void load()
    if (data.code) setModal('detail')
  }
  async function share() {
    if (!data.code) return
    const text = `🚗 TamirHanem'i dene! En yakın oto yıkamayı bul, anında randevu al.\n\n✨ Kayıt olurken davet kodumu kullan: ${data.code}\n\nhttps://tamirhanem.com`
    try {
      if (navigator.share) await navigator.share({ text, title: 'TamirHanem - Arkadaşını Davet Et' })
      else {
        await navigator.clipboard.writeText(text)
        setNotice('Davet metni kopyalandı.')
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      // Desktop browsers expose navigator.share but often have no share target; copy the text instead.
      try {
        await navigator.clipboard.writeText(text)
        setNotice('Davet metni kopyalandı.')
      } catch {
        setNotice('Davet bağlantısı paylaşılırken bir sorun oluştu.')
      }
    }
  }
  async function copy() {
    if (!data.code) return
    try {
      await navigator.clipboard.writeText(data.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setNotice('Davet kodu panoya kopyalanamadı.')
    }
  }
  return (
    <section className="section-container mb-8 lg:mb-10">
      <div className="relative overflow-hidden rounded-[20px] lg:rounded-2xl bg-[#5A5A5A] text-white p-4 max-lg:shadow-[0_8px_16px_rgba(90,90,90,0.2)]">
        <span aria-hidden className="pointer-events-none absolute inset-0 lg:hidden">
          <span className="absolute -right-[60px] -top-20 size-[170px] rounded-full bg-[#FBC300]/[0.16]" />
          <span className="absolute -bottom-[55px] right-[30px] size-[90px] rounded-full bg-[#FBC300]/10" />
        </span>
        <div className="relative flex items-start justify-between gap-3">
          <button type="button" onClick={press} aria-label="Arkadaşını davet et, her davet için 50 lira kazan" className="text-left min-w-0">
            <span className="block text-[10.5px] font-extrabold tracking-[1.2px] lg:text-[11px] lg:font-bold lg:tracking-wider text-[#FBC300]">ARKADAŞINI DAVET ET</span>
            <span className="mt-1.5 block text-[19px] leading-6 lg:mt-0 lg:text-lg font-extrabold">Her davete <span className="text-[#FBC300]">₺50</span> kazan</span>
            <span className="mt-1 block text-[11.5px] leading-4 font-medium lg:mt-0 lg:text-sm lg:font-normal text-white/80">Arkadaşın ilk yıkamasını yapınca kazanırsın</span>
          </button>
          <button type="button" onClick={data.code ? share : press} aria-label="Davet bağlantısını paylaş" className="size-11 lg:size-10 rounded-full bg-[#FBC300] text-[#5A5A5A] flex items-center justify-center shrink-0">
            <MciShareVariant size={20} aria-hidden />
          </button>
        </div>
        <div className="relative mt-3.5 lg:mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 max-lg:justify-between">
          {data.loading ? (
            <Loader size="small" label="Kodun yükleniyor..." />
          ) : data.code ? (
            <button type="button" onClick={copy} aria-label={`Davet kodu ${data.code}, kopyala`} className="relative inline-flex items-center gap-1.5 rounded-[10px] border-[1.5px] border-dashed border-[#FBC300]/75 bg-[#FBC300]/10 px-3 py-[7px] text-[11.5px] before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] lg:gap-2 lg:rounded-full lg:border lg:border-solid lg:border-[#FBC300]/60 lg:bg-transparent lg:py-1.5 lg:text-sm">
              <span className="text-[13.5px] font-extrabold tabular-nums tracking-[1.4px] lg:text-sm lg:font-bold lg:tracking-widest">{data.code}</span>
              <span aria-hidden className="mx-0.5 h-3.5 w-px bg-[#FBC300]/45 lg:hidden" />
              {copied ? <MciCheck className="size-[13px] lg:size-4 text-[#FBC300]" aria-hidden /> : <MciContentCopy className="size-[13px] lg:size-4 text-[#FBC300]" aria-hidden />}
              <span className="max-lg:font-bold text-[#FBC300]">{copied ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          ) : (
            <button type="button" onClick={press} className="relative text-[11.5px] font-medium lg:text-sm lg:font-normal text-white/80 underline-offset-2 before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:underline">
              {data.error ? 'Kod yüklenemedi, tekrar dene' : signedIn ? 'Kodun yükleniyor...' : 'Davet kodunu almak için dokun'}
            </button>
          )}
          {data.stats && data.stats.total_invites > 0 && (
            <span className="text-[11.5px] font-semibold lg:text-sm lg:font-normal text-white/80">{data.stats.completed} davet · {formatMoney(Number(data.stats.total_earned))}</span>
          )}
        </div>
        {notice && <p role="status" className="mt-2 text-sm text-[#FBC300]">{notice}</p>}
      </div>
      {modal === 'login' && (
        <Modal title="Giriş Gerekli" onClose={close}>
          <MciAccountPlus size={48} className="mx-auto mb-4 text-[#E09A00] lg:hidden" aria-hidden />
          <p className="text-sm text-th-fg-sub mb-5">Arkadaşlarını davet edip ₺50 kazanmak için giriş yapmanız gerekiyor. Şimdi giriş yapmak ister misiniz?</p>
          <div className="flex gap-2 justify-end">
            <button type="button" className={ghostButton} onClick={close}>Vazgeç</button>
            <button type="button" className={btn + ' gap-2'} onClick={() => { close(); login() }}><MciLogin size={20} aria-hidden />Giriş Yap</button>
          </div>
        </Modal>
      )}
      {modal === 'detail' && data.code && (
        <Modal title="Arkadaşını Davet Et" onClose={close}>
          <p className="text-sm text-th-fg-sub -mt-2 mb-4">Arkadaşın ilk yıkamasını yaptığında <strong className="text-th-fg">₺50</strong> kazan!</p>
          <p className="text-[11px] font-bold tracking-wider text-th-fg-muted mb-1">DAVET KODUN</p>
          <button type="button" onClick={copy} className="w-full flex items-center justify-between gap-3 rounded-xl border border-dashed border-th-border/50 px-4 py-3 mb-4">
            <span className="text-xl font-extrabold tracking-widest">{data.code}</span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#8A6A00] dark:text-brand-500 lg:text-brand-500">
              {copied ? <MciCheck size={18} aria-hidden /> : <MciContentCopy size={18} aria-hidden />}
              {copied ? 'Kopyalandı!' : 'Kopyala'}
            </span>
          </button>
          {data.stats && (
            <dl className="grid grid-cols-3 gap-2 text-center mb-4">
              {[['Toplam Davet', String(data.stats.total_invites)], ['Tamamlanan', String(data.stats.completed)], ['Kazanılan', formatMoney(Number(data.stats.total_earned))]].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-th-fg/5 p-2">
                  <dd className="font-bold">{value}</dd>
                  <dt className="text-xs text-th-fg-sub">{label}</dt>
                </div>
              ))}
            </dl>
          )}
          <button type="button" onClick={share} className={btn + ' w-full gap-2 mb-4'}><MciShareVariant size={20} aria-hidden />Arkadaşlarınla Paylaş</button>
          {notice && <p role="status" className="text-sm text-th-fg-sub mb-3">{notice}</p>}
          <h3 className="font-bold mb-2">Nasıl Çalışır?</h3>
          <ol className="space-y-2">
            {['Kodunu arkadaşınla paylaş', 'Arkadaşın kayıt olurken kodunu girsin', 'İlk yıkamasını yaptığında ₺50 kazan!'].map((step, i) => (
              <li key={step} className="flex gap-3 text-sm text-th-fg-sub">
                <span className="w-6 h-6 rounded-full bg-[#4F5FD0] text-white lg:bg-brand-500/15 lg:text-brand-500 font-bold text-xs flex items-center justify-center shrink-0">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </section>
  )
}

// Mobile ERROR_CONTENT: icon and tone per kind; the button tones are darkened until white text reads (4.5:1).
const ERROR_BLUE = { seat: 'text-[#667eea] max-lg:border-[#E0E7FF] max-lg:bg-[#F0F4FF]', button: ' max-lg:!bg-[#4F5FD0] max-lg:!text-white' }
const ERROR_LOOK = {
  network: { icon: MciWifiOff, ...ERROR_BLUE },
  server: { icon: MciServerOff, seat: 'text-[#FF9800] max-lg:border-[#FFE0B2] max-lg:bg-[#FFF3E0]', button: ' max-lg:!bg-[#B45309] max-lg:!text-white' },
  unknown: { icon: MciAlertCircleOutline, ...ERROR_BLUE },
}
export function ConnectionError({ kind, retrying, onRetry }: { kind: ErrorKind; retrying: boolean; onRetry: () => void }) {
  const text = ERROR_TEXTS[kind]
  const { icon: Icon, seat, button } = ERROR_LOOK[kind]
  return (
    <section className="section-container mb-16">
      <div className="glass-card p-8 text-center" role="alert">
        <span className={'mx-auto mb-6 size-[100px] rounded-full max-lg:border-2 dark:max-lg:border-th-border/30 dark:max-lg:bg-th-fg/5 lg:mb-4 lg:size-16 flex items-center justify-center ' + seat}><Icon size={48} aria-hidden /></span>
        <h2 className="text-[22px] lg:text-xl font-bold text-th-fg mb-3 lg:mb-2">{text.title}</h2>
        <p className="text-[15px] leading-[22px] lg:text-sm lg:leading-5 text-th-fg-sub mb-8 lg:mb-5">{text.description}</p>
        <button type="button" className={btn + ' gap-2 max-lg:min-h-12 max-lg:min-w-40' + button} disabled={retrying} onClick={onRetry}>
          <MciRefresh className={'size-5 lg:size-4' + (retrying ? ' animate-spin' : '')} aria-hidden />
          Tekrar Dene
        </button>
        <p className="text-xs text-th-fg-muted mt-4">{text.hint}</p>
      </div>
    </section>
  )
}
