'use client'

import { useState, useEffect, useRef, type ComponentType, type PointerEvent as ReactPointerEvent } from 'react'
import { usePathname } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { X, type LucideIcon } from '@/components/icons'
import {
  IonArrowForward, IonCarSport, IonCheckmark, IonCheckmarkCircle, IonChevronForward, IonPersonAdd, IonTimeOutline, MciCalendarCheck, MciCalendarClock,
  MciCarCog, MciCarKey, MciCarWash, MciCashMultiple, MciClockOutline, MciGift, MciLightningBolt, MciMagnify, MciMapMarkerRadius,
  MciMedal, MciRocketLaunch, MciShieldCar, MciStarOutline, MciStarShooting, MciTagMultiple, MciTowTruck, MciViewGrid,
} from '@/components/icons/mobil'
import { api, token } from '@/lib/mobil'
import { enabledModes, serviceLabels, type ServiceMode } from '@/lib/serviceMode'
import { cn } from '@/lib/utils'
import { isLegalPage } from '@/components/layout/legal'
import { Loader } from '@/components/shared/Loader'

/* ------------------------------------------------------------------ */
/*  Plan — which services are on, which slides exist (pure, unit tested) */
/* ------------------------------------------------------------------ */

const introModes = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'] as const
type IntroMode = typeof introModes[number]
const introIcons: Record<IntroMode | 'all', LucideIcon> = { car_wash: MciCarWash, industrial: MciCarCog, roadside: MciTowTruck, insurance: MciShieldCar, car_rental: MciCarKey, all: MciViewGrid }
// Phone colours of the roadmap (Onboarding.tsx:93-99): the circle in the app's colour, the words and badges a shade that reads (4.5:1).
const introTones: Record<IntroMode | 'all', { circle: string; name: string; badge: string }> = {
  car_wash: { circle: 'max-lg:border-[#0EA5E9]/25 max-lg:bg-[#0EA5E9]/10 max-lg:text-[#0EA5E9]', name: 'max-lg:text-sky-700 dark:max-lg:text-sky-400', badge: 'max-lg:bg-sky-700' },
  industrial: { circle: 'max-lg:border-[#FBC300]/25 max-lg:bg-[#FBC300]/10 max-lg:text-[#FBC300]', name: 'max-lg:text-amber-700 dark:max-lg:text-amber-400', badge: 'max-lg:bg-amber-700' },
  roadside: { circle: 'max-lg:border-[#EF5350]/25 max-lg:bg-[#EF5350]/10 max-lg:text-[#EF5350]', name: 'max-lg:text-red-600 dark:max-lg:text-red-400', badge: 'max-lg:bg-red-600' },
  car_rental: { circle: 'max-lg:border-[#4CAF50]/25 max-lg:bg-[#4CAF50]/10 max-lg:text-[#4CAF50]', name: 'max-lg:text-green-700 dark:max-lg:text-green-400', badge: 'max-lg:bg-green-700' },
  insurance: { circle: 'max-lg:border-[#FF9800]/25 max-lg:bg-[#FF9800]/10 max-lg:text-[#FF9800]', name: 'max-lg:text-orange-700 dark:max-lg:text-orange-400', badge: 'max-lg:bg-orange-700' },
  all: { circle: 'max-lg:border-slate-400/25 max-lg:bg-slate-400/10 max-lg:text-slate-500', name: 'max-lg:text-slate-600 dark:max-lg:text-slate-300', badge: 'max-lg:bg-slate-600' },
}
// Local row labels: Çekici / Sigorta-Kasko as the app shows them; lib labels stay for the rest of the site.
export const introLabels: Record<IntroMode | 'all', string> = { ...serviceLabels, roadside: 'Çekici', insurance: 'Sigorta/Kasko' }
const washSlides: IntroSlideId[] = ['wash', 'how', 'campaigns']
export type IntroSlideId = 'journey' | 'wash' | 'how' | 'campaigns' | 'start'

// `enabled` undefined = flags not read yet: the journey slide only, nothing promised. The three middle
// slides describe the wash service only, so they exist once the flags say the wash is on.
export function introPlan(enabled: ServiceMode[] | undefined) {
  // Five service rows, plus "Tüm Hizmetler" as a sixth row only while the all flag is on.
  const services = [...introModes, ...((enabled?.includes('all') ? ['all'] : []) as (IntroMode | 'all')[])]
    .map(mode => ({ mode, active: !!enabled?.includes(mode) }))
  const wash = !!enabled?.includes('car_wash')
  const slides: IntroSlideId[] = enabled ? ['journey', ...(wash ? washSlides : []), 'start'] : ['journey']
  return { services, wash, slides }
}

// Journey slide words (pure): the wash line only while the wash is the one open service.
export function introTexts(services: ReturnType<typeof introPlan>['services'], loading: boolean) {
  const active = services.filter(s => s.active).map(s => s.mode)
  const anyActive = active.length > 0
  const washOnly = active.includes('car_wash') && active.every(mode => mode === 'car_wash' || mode === 'all')
  return {
    subtitle: 'Araç bakım ihtiyaçlarınız için tek adres.' + (washOnly ? ' Şimdi oto yıkama ile başlıyoruz!' : ''),
    banner: loading ? 'Hizmetler yükleniyor…' : active.includes('car_wash') ? 'Oto Yıkama şimdi aktif!' : anyActive ? 'Açık hizmetler burada' : 'Henüz açık hizmet yok',
    note: loading ? 'Birazdan hazır' : anyActive ? 'Hemen randevu almaya başla' : 'Yakında burada olacağız',
  }
}

/** The dashed hand-drawn line between two services (Onboarding.tsx:2705-2757); phone only. */
function Wave({ d, className, box = '0 0 45 15' }: { d: string; className: string; box?: string }) {
  return <svg aria-hidden viewBox={box} fill="none" className={'pointer-events-none absolute opacity-60 lg:hidden ' + className}><path d={d} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="5 5" /></svg>
}
const TITLE = 'font-display font-bold text-xl text-th-fg max-lg:text-2xl max-lg:font-extrabold max-lg:leading-8'
const CARD = 'flex items-center gap-3 rounded-xl bg-th-bg-alt border border-th-border/10 p-3 max-lg:border-[1.5px] max-lg:border-gray-200 max-lg:bg-white dark:max-lg:border-th-border/15 dark:max-lg:bg-th-overlay/5'

/* ------------------------------------------------------------------ */
/*  Slide 1 — Yolculuğumuz                                           */
/* ------------------------------------------------------------------ */

function Slide1({ services, loading }: { services: ReturnType<typeof introPlan>['services']; loading: boolean }) {
  const texts = introTexts(services, loading)
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      {/* eslint-disable-next-line @next/next/no-img-element -- one small local file, drawn on the phone only */}
      <img src="/brand-logo.png" alt="" className="size-[72px] lg:hidden" />
      <div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center shadow-lg shadow-brand-500/20 max-lg:hidden">
        <span className="text-mobile-text font-display font-black text-2xl">t</span>
      </div>

      <div className="text-center">
        <h3 className={TITLE}>Yolculuğumuz</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed max-lg:text-[13px] max-lg:leading-5">
          {texts.subtitle}
        </p>
      </div>

      {/* Journey map */}
      <div className="w-full max-w-xs relative max-lg:my-3 max-lg:max-w-sm">
        {/* Dotted path line */}
        <div className="absolute left-1/2 top-4 bottom-4 w-px border-l-2 border-dashed border-th-border/20 -translate-x-1/2 max-lg:hidden" />

        {/* Phone: the app's two rows, the second one from right to left. */}
        <div className="relative flex flex-col gap-3 max-lg:gap-7">
          {[services.slice(0, 3), services.slice(3)].map((row, r) => (
          <div key={r} className={cn('flex flex-col gap-3 max-lg:flex-row max-lg:justify-center max-lg:gap-9', r === 1 && 'max-lg:flex-row-reverse')}>
          {row.map((svc, i) => {
            const Icon = introIcons[svc.mode], tone = introTones[svc.mode]
            return (
            <div key={svc.mode} className="flex items-center gap-3 relative z-10 max-lg:w-20 max-lg:flex-col max-lg:gap-1.5">
              <div
                className={cn(
                  'w-10 h-10 flex items-center justify-center shrink-0 transition-all max-lg:size-12 max-lg:rounded-full max-lg:border-[2.5px]',
                  !loading && svc.active
                    ? 'text-th-fg'
                    : 'text-th-fg-sub',
                  tone.circle
                )}
              >
                <Icon className="w-7 h-7 max-lg:size-[22px]" />
              </div>
              {i < row.length - 1 && <Wave d="M 0 7.5 Q 11 -2, 22.5 7.5 Q 34 17, 45 7.5" className={cn('top-4 h-[15px] w-9', r ? 'right-full' : 'left-full', tone.name)} />}
              {r === 1 && i === 0 && <Wave box="0 0 35 90" d="M 33 8 Q 34 38, 30 65 Q 25 82, 6 82" className={cn('-top-12 left-[66px] h-[76px] w-[30px]', introTones.roadside.name)} />}
              <div className="flex-1 min-w-0 max-lg:flex-none max-lg:text-center">
                <span className={cn('text-sm font-medium truncate max-lg:block max-lg:whitespace-nowrap max-lg:text-[11px] max-lg:font-semibold max-lg:leading-4', svc.active ? 'text-th-fg' : 'text-th-fg-sub', tone.name)}>
                  {introLabels[svc.mode]}
                </span>
              </div>
              <span
                className={cn(
                  'text-xs font-semibold px-2 py-0.5 rounded-full max-lg:inline-flex max-lg:items-center max-lg:gap-[3px] max-lg:rounded-xl max-lg:px-2.5 max-lg:py-1 max-lg:text-[10px] max-lg:font-bold max-lg:leading-none max-lg:whitespace-nowrap',
                  loading
                    ? 'bg-th-bg-alt border border-th-border/10 text-th-fg-sub'
                    : svc.active
                    ? 'bg-green-500/15 text-green-800 dark:text-green-400 max-lg:text-white dark:max-lg:text-white'
                    : 'bg-brand-500/10 text-amber-800 dark:text-brand-500 max-lg:text-white dark:max-lg:text-white',
                  !loading && tone.badge
                )}
                aria-label={introLabels[svc.mode] + (loading ? ' · Kontrol ediliyor' : svc.active ? ' · Aktif' : ' · Yakında')}
              >
                {!loading && (svc.active ? <IonCheckmarkCircle aria-hidden size={10} className="lg:hidden" /> : <IonTimeOutline aria-hidden size={10} className="lg:hidden" />)}
                {loading ? '…' : svc.active ? 'Aktif' : 'Yakında'}
              </span>
            </div>
            )
          })}
          </div>
          ))}
        </div>
      </div>

      {/* Bottom banner — promises nothing before the flags are read */}
      <div role="status" className="w-full max-w-xs rounded-xl bg-brand-500/10 border border-brand-500/20 p-3 flex items-center gap-3 max-lg:rounded-[14px] max-lg:border-sky-200 max-lg:bg-sky-50 dark:max-lg:border-sky-500/30 dark:max-lg:bg-sky-500/10">
        <MciCarWash className="w-5 h-5 text-th-fg shrink-0 max-lg:size-7 max-lg:text-[#0EA5E9]" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-th-fg max-lg:text-sm max-lg:font-bold max-lg:text-sky-900 dark:max-lg:text-sky-200">{texts.banner}</div>
          <div className="text-xs text-th-fg-sub max-lg:text-sky-700 dark:max-lg:text-sky-300">{texts.note}</div>
        </div>
        {!loading && services.some(s => s.active) && <IonCheckmark aria-hidden size={26} className="shrink-0 text-[#0EA5E9] motion-safe:animate-pulse lg:hidden" />}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slide 2 — TamirHanem Oto Yıkama ile Tanışın                      */
/* ------------------------------------------------------------------ */

const features = [
  { icon: MciMapMarkerRadius, title: 'Yakınındaki Yıkamalar', desc: 'Konumuna göre en yakın oto yıkamaları keşfet' },
  { icon: MciCalendarCheck, title: 'Kolay Randevu', desc: 'Tek tıkla randevu al, sıra bekleme' },
  { icon: MciStarOutline, title: 'Değerlendirmeler', desc: 'Gerçek kullanıcı yorumlarını incele' },
  { icon: MciCashMultiple, title: 'Şeffaf Fiyatlar', desc: 'Tüm paketleri ve fiyatları önceden gör' },
]

function Slide2() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 flex items-center justify-center">
        <MciCarWash className="w-10 h-10 text-th-fg max-lg:size-16 max-lg:text-[#0EA5E9]" />
      </div>

      <div className="text-center">
        <h3 className={TITLE}>
          TamirHanem<br />Oto Yıkama ile Tanışın
        </h3>
        <p className="text-th-fg-sub text-sm mt-1">Aracınızı profesyonel ellere bırakın</p>
      </div>

      {/* Feature cards */}
      <div className="flex flex-col gap-2 w-full max-w-xs max-lg:max-w-sm max-lg:gap-3">
        {features.map((f) => (
          <div
            key={f.title}
            className={cn(CARD, 'max-lg:gap-3.5 max-lg:rounded-2xl max-lg:p-3.5')}
          >
            <div className="w-9 h-9 flex items-center justify-center shrink-0 max-lg:size-11 max-lg:rounded-xl max-lg:bg-[#FBC300]/[0.12]">
              <f.icon className="w-6 h-6 text-th-fg max-lg:text-[#FBC300]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-th-fg max-lg:text-[15px] max-lg:font-bold">{f.title}</div>
              <div className="text-xs text-th-fg-sub leading-snug">{f.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slide 3 — Nasıl Çalışır?                                         */
/* ------------------------------------------------------------------ */

const steps = [
  { num: 1, icon: MciMagnify, title: 'Ara ve Seç', desc: 'Yakınındaki oto yıkamaları keşfet ve birini seç' },
  { num: 2, icon: MciCalendarClock, title: 'Randevu Al', desc: 'Uygun tarih ve saati belirle, paketini seç' },
  { num: 3, icon: MciCarWash, title: 'Git ve Yıkat', desc: 'Randevu saatinde git, aracını teslim et' },
  { num: 4, icon: MciStarShooting, title: 'Değerlendir', desc: 'Hizmeti puanla, deneyimini paylaş' },
]

function Slide3() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 flex items-center justify-center">
        <MciLightningBolt className="w-10 h-10 text-th-fg max-lg:size-14 max-lg:text-[#FBC300]" />
      </div>

      <div className="text-center">
        <h3 className={TITLE}>Nasıl Çalışır?</h3>
        <p className="text-th-fg-sub text-sm mt-1">4 kolay adımda aracınızı yıkatın</p>
      </div>

      {/* Steps */}
      <div className="flex flex-col gap-2 w-full max-w-xs max-lg:max-w-sm max-lg:gap-2.5">
        {steps.map((s, i) => (
          <div key={s.num} className="relative max-lg:flex max-lg:items-center max-lg:gap-3.5">
            {/* Phone: the number stands beside the card, a line down to the next one. */}
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-[#FBC300] text-sm font-extrabold text-[#5A5A5A] lg:hidden">{s.num}</span>
            {i < steps.length - 1 && <span aria-hidden className="absolute left-[15px] top-[calc(50%+20px)] h-7 w-0.5 bg-gray-200 dark:bg-th-border/20 lg:hidden" />}
          <div className={cn(CARD, 'max-lg:min-w-0 max-lg:flex-1 max-lg:rounded-[14px]')}>
            <div className="w-9 h-9 flex items-center justify-center shrink-0 max-lg:size-10 max-lg:rounded-xl max-lg:bg-[#FBC300]/[0.12]">
              <span className="font-display font-bold text-xl text-th-fg max-lg:sr-only">{s.num}</span>
              <s.icon aria-hidden size={20} className="text-[#FBC300] lg:hidden" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-th-fg max-lg:font-bold">{s.title}</div>
              <div className="text-xs text-th-fg-sub leading-snug">{s.desc}</div>
            </div>
          </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slide 4 — İndirimler ve Kampanyalar                               */
/* ------------------------------------------------------------------ */

const campaigns = [
  { icon: MciGift, color: 'max-lg:text-[#FF6B6B]', title: 'İlk Yıkama İndirimi', desc: 'İlk randevuna özel hoş geldin indirimi kazan!' },
  { icon: MciMedal, color: 'max-lg:text-[#667eea]', title: 'Müdavim İndirimi', desc: 'Düzenli gittiğin yıkamalardan sadakat ödülü al!' },
  { icon: MciClockOutline, color: 'max-lg:text-[#11998e]', title: 'Fırsat Saatleri', desc: 'Belirli gün ve saatlerde ekstra indirimlerden yararlan!' },
  { icon: MciTagMultiple, color: 'max-lg:text-[#F5576C]', title: 'Genel İndirimler', desc: 'Yıkamaların sunduğu kampanyaları keşfet!' },
]

function Slide4() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 flex items-center justify-center">
        <MciTagMultiple className="w-10 h-10 text-th-fg max-lg:size-14 max-lg:text-[#FBC300]" />
      </div>

      <div className="text-center">
        <h3 className={TITLE}>İndirimler ve Kampanyalar</h3>
        <p className="text-th-fg-sub text-sm mt-1">Oto yıkamalarda sizi bekleyen fırsatlar</p>
      </div>

      {/* 2x2 grid */}
      <div className="grid grid-cols-2 gap-2 w-full max-w-xs max-lg:max-w-sm max-lg:gap-3">
        {campaigns.map((c) => (
          <div
            key={c.title}
            className={cn(CARD, 'flex-col gap-0 text-center max-lg:rounded-2xl max-lg:p-4')}
          >
            <div className="w-10 h-10 flex items-center justify-center mb-2">
              <c.icon className={cn('w-7 h-7 text-th-fg max-lg:size-9', c.color)} />
            </div>
            <div className="text-xs font-semibold text-th-fg mb-0.5 max-lg:mb-1 max-lg:text-[13px] max-lg:font-bold">{c.title}</div>
            <div className="text-xs text-th-fg-sub leading-snug">{c.desc}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slide 5 — Hemen Başla                                             */
/* ------------------------------------------------------------------ */

const onboardSteps = [
  { icon: IonPersonAdd, label: 'Hızlı Kayıt' },
  { icon: IonCarSport, label: 'Araç Ekle' },
  { icon: IonCheckmark, label: 'Hazır Başla!' },
]

function Slide5({ anyActive }: { anyActive: boolean }) {
  return (
    <div className="flex flex-col items-center gap-5">
      {/* Icon */}
      <div className="w-16 h-16 flex items-center justify-center">
        <MciRocketLaunch className="w-10 h-10 text-th-fg max-lg:size-[72px] max-lg:text-[#FBC300]" />
      </div>

      <div className="text-center">
        <h3 className={cn(TITLE, 'max-lg:text-[28px] max-lg:leading-9')}>Hemen Başla</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed max-lg:mt-2.5 max-lg:text-[15px] max-lg:leading-[22px]">
          {anyActive
            ? 'Hesap oluştur ve aracını ekle, hemen randevu almaya başla!'
            : 'Hesap oluştur ve aracını ekle; hizmetler açıldığında hazır ol.'}
        </p>
      </div>

      {/* 3 step icons */}
      <div className="flex items-center gap-2 max-lg:items-start">
        {onboardSteps.map((s, i) => (
          <div key={s.label} className="flex items-center gap-2 max-lg:items-start">
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 flex items-center justify-center">
                <s.icon className={cn('w-7 h-7 text-th-fg', i < onboardSteps.length - 1 ? 'max-lg:text-[#FBC300]' : 'max-lg:text-[#10B981]')} />
              </div>
              <span className={cn('text-xs font-medium text-th-fg-sub max-lg:w-14 max-lg:text-center max-lg:font-bold max-lg:text-th-fg', i === onboardSteps.length - 1 && 'max-lg:text-emerald-700 dark:max-lg:text-emerald-400')}>{s.label}</span>
            </div>
            {i < onboardSteps.length - 1 && (
              <><span aria-hidden className="mt-[26px] h-[3px] w-8 rounded-sm bg-[#FBC300]/50 lg:hidden" /><IonChevronForward aria-hidden className="w-4 h-4 text-th-fg-sub/40 -mt-5 max-lg:hidden" /></>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slides config                                                     */
/* ------------------------------------------------------------------ */

type IntroProps = { services: ReturnType<typeof introPlan>['services']; loading: boolean; anyActive: boolean }
// Mobile Onboarding.tsx:4015-4042 draws one primary button per slide: roadmap "Keşfet", howto "Anladım", features and
// discounts "Devam Et", cta "Haydi Başlayalım" + arrow-forward. The "info" block (:3000-3027, a single forward label) belongs to no slide
// (:296-350) and no intro page has a "Geri" (grep 0), so the web has neither; the dots and the arrow keys go back.
const slideById: Record<IntroSlideId, { Illustration: ComponentType<IntroProps>; cta: string }> = {
  journey: { Illustration: Slide1, cta: 'Keşfet' },
  wash: { Illustration: Slide2, cta: 'Devam Et' },
  how: { Illustration: Slide3, cta: 'Anladım' },
  campaigns: { Illustration: Slide4, cta: 'Devam Et' },
  start: { Illustration: Slide5, cta: 'Haydi Başlayalım' },
}
/** The button text of a slide, as the app labels it. */
export const introCta = (id: IntroSlideId) => slideById[id].cta
// Before the flags are read only the journey slide exists; a closed wash drops its slides.
const slidesFor = (enabled: ServiceMode[] | undefined) => introPlan(enabled).slides.map(id => ({ id, ...slideById[id] }))

/* ------------------------------------------------------------------ */
/*  Modal                                                             */
/* ------------------------------------------------------------------ */

const seenKey='tamirhanem-intro-seen'
const stepKey='tamirhanem-intro-step'

// Where the pointer is against the dialog's own box. A touch keeps the dialog as its target while it moves (implicit
// capture), so the target alone cannot tell the dimmed backdrop around the card from the card itself.
const outsideDialog=(event:ReactPointerEvent<HTMLDialogElement>)=>{
  const box=event.currentTarget.getBoundingClientRect()
  return event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom
}

export default function IntroModal() {
  const [current,setCurrent]=useState<number|null>(null)
  const [direction,setDirection]=useState(1)
  const [enabled,setEnabled]=useState<ServiceMode[]|undefined>()
  const enabledRef=useRef<ServiceMode[]|undefined>(undefined)
  enabledRef.current=enabled
  // The saved step is applied once the deck is known; it never jumps after the visitor moved on.
  const resumed=useRef(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const drag=useRef<{x:number;y:number;time:number;pointer:number;touch:boolean}|undefined>(undefined)
  // The backdrop closes the intro only for a tap that both went down and came up outside the card; a press that
  // starts on the backdrop and ends on the card (or the other way round) is a drag, not a tap.
  const backdrop=useRef({down:false,up:false})
  const reduced=useReducedMotion()
  const open=current!==null
  const pathname=usePathname()

  // Flags are read only while the dialog is open; a failed read keeps the wash-only default.
  useEffect(()=>{
    if(!open)return
    let active=true
    api('service-flags','GET',undefined,'').then(result=>{
      if(active)setEnabled(enabledModes(result.disabled))
    }).catch(()=>{ if(active)setEnabled(enabledModes(null)) })
    return ()=>{active=false}
  },[open])

  useEffect(()=>{
    if(enabled===undefined || resumed.current || current===null)return
    resumed.current=true
    try {
      const step=Number(localStorage.getItem(stepKey))
      const count=slidesFor(enabled).length
      if(Number.isInteger(step) && step>=0 && step<count)setCurrent(step)
    } catch { /* Resume is optional. */ }
  },[enabled,current])

  // Who signs in has passed the intro; remembered so a later logout does not reopen it.
  function markSeen(){
    try {localStorage.setItem(seenKey,'1')} catch { /* Session only. */ }
  }

  useEffect(()=>{
    if (token()) {markSeen();return}
    // A legal page never shows the intro: nothing is armed there, and a dialog still waiting (the open timer or the
    // flags read) closes without marking the visit seen. Leaving the page re-runs this effect through `pathname`.
    if (isLegalPage(pathname)) { setCurrent(null); return }
    function stop(){
      clearTimeout(timer)
      setCurrent(null)
    }
    function auth(){
      if (token()) markSeen()
      stop()
    }
    function sync(e:StorageEvent){
      if (!e.key || e.key===seenKey || (e.key==='th_user' && token())) stop()
    }
    const timer=setTimeout(()=>{
      try {
        if (location.pathname==='/sifremi-unuttum' || isLegalPage(location.pathname)) return
        if (token() || localStorage.getItem(seenKey) || document.querySelector('[data-modal-card],dialog[open],[aria-modal="true"]')) return
        const step=Number(localStorage.getItem(stepKey))
        const count=slidesFor(enabledRef.current).length
        setCurrent(Number.isInteger(step) && step>=0 && step<count ? step : 0)
      } catch { /* Don't interrupt a visit if onboarding state is inaccessible. */ }
    },800)
    window.addEventListener('storage',sync)
    window.addEventListener('th-auth',auth)
    window.addEventListener('open-login-modal',stop)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('storage',sync)
      window.removeEventListener('th-auth',auth)
      window.removeEventListener('open-login-modal',stop)
    }
  },[pathname])

  useEffect(()=>{
    if(!open || !dialog.current) return
    const node=dialog.current
    const previous=document.documentElement.style.overflow
    node.showModal()
    document.documentElement.style.overflow='hidden'
    return ()=>{
      node.close()
      document.documentElement.style.overflow=previous
    }
  },[open])

  function finish(tab?:'login'|'register'|'guest'){
    setCurrent(null)
    try {
      localStorage.setItem(seenKey,'1')
      localStorage.removeItem(stepKey)
    } catch { /* The dialog still closes for this visit. */ }
    if (tab==='guest' && location.pathname==='/' && !location.search && !location.hash) location.assign('/hizmet-sec')
    else if ((tab==='register'||tab==='login') && !token()) window.dispatchEvent(new CustomEvent('open-login-modal',{detail:{tab,intro:true}}))
    window.dispatchEvent(new Event('th-intro-finished'))
  }

  if(current===null)return null
  const plan=introPlan(enabled)
  const slides=slidesFor(enabled)
  const currentSlide=Math.min(current,slides.length-1)
  const slide=slides[currentSlide]
  const last=currentSlide===slides.length-1
  const pending=enabled===undefined
  const illustrationProps={services:plan.services,loading:pending,anyActive:plan.services.some(s=>s.active)}
  function go(index:number){
    if(current===null || index===currentSlide || index<0 || index>=slides.length)return
    setDirection(index>currentSlide?1:-1)
    setCurrent(index)
    try {localStorage.setItem(stepKey,String(index))} catch { /* Session only. */ }
  }

  return (
    <dialog ref={dialog} aria-label="TamirHanem tanıtımı"
      className="m-auto w-[calc(100%-1.5rem)] max-w-md max-h-[calc(100dvh-1.5rem)] rounded-2xl bg-th-bg text-th-fg border border-th-border/20 shadow-2xl overflow-hidden max-lg:h-[calc(100dvh-8rem)] max-lg:max-h-[calc(100dvh-8rem)] max-lg:bg-white dark:max-lg:bg-th-bg backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onCancel={event=>{event.preventDefault();finish()}}
      onPointerDown={event=>{backdrop.current={down:event.target===event.currentTarget && outsideDialog(event),up:false}}}
      onPointerCancel={()=>{backdrop.current={down:false,up:false}}}
      onPointerUp={event=>{
        if(backdrop.current.down && outsideDialog(event))backdrop.current.up=true
        backdrop.current.down=false
      }}
      onClick={event=>{
        const tap=backdrop.current.up
        backdrop.current.up=false
        if(tap && event.target===event.currentTarget)finish()
      }}
      onKeyDown={event=>{
        if(event.key!=='ArrowRight' && event.key!=='ArrowLeft')return
        event.preventDefault()
        if(!event.repeat)go(currentSlide+(event.key==='ArrowRight'?1:-1))
      }}>
      <div className="flex flex-col max-h-[calc(100dvh-1.75rem)] max-lg:h-full max-lg:max-h-none">
        <header className="flex shrink-0 items-center justify-between px-4 pt-2 max-lg:justify-end max-lg:px-5 max-lg:pt-4">
          <div className="flex items-center gap-2 text-amber-800 dark:text-brand-500 max-lg:hidden">
            <IonCarSport size={17}/><span className="text-xs font-bold tracking-wider uppercase font-display">TamirHanem</span>
          </div>
          <button type="button" onClick={()=>finish('guest')} className="flex min-h-11 items-center gap-1 px-2 text-sm text-th-fg-sub hover:text-th-fg max-lg:rounded-full max-lg:bg-[#5A5A5A]/5 max-lg:px-4 max-lg:font-medium dark:max-lg:bg-th-overlay/10 max-lg:[&>svg]:hidden">
            Geç <X size={16}/>
          </button>
        </header>
        <div key={current} className="min-h-0 max-lg:flex max-lg:flex-1 max-lg:flex-col overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y" aria-live="polite"
          onPointerDown={event=>{
            if(event.button!==0 || !event.isPrimary)return
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current={x:event.clientX,y:event.clientY,time:event.timeStamp,pointer:event.pointerId,touch:event.pointerType==='touch'}
          }}
          onPointerCancel={()=>{drag.current=undefined}}
          onPointerUp={event=>{
            const from=drag.current
            if(!from || from.pointer!==event.pointerId)return
            drag.current=undefined
            const dx=event.clientX-from.x
            const width=event.currentTarget.clientWidth
            if (Math.abs(event.clientY-from.y)>=60)return
            if (last && !pending && from.touch && dx < -50) {finish('register');return}
            const quick=Math.abs(dx)/Math.max(1,event.timeStamp-from.time)>.35
            if(Math.abs(dx)>width*(quick ? .08 : .16))go(currentSlide+(dx<0?1:-1))
          }}>
          <motion.div initial={reduced?false:{x:direction*48,opacity:.5}} animate={{x:0,opacity:1}}
            transition={{duration:.22}} className="px-4 py-3 flex flex-col justify-center min-h-[min(450px,60dvh)] max-lg:my-auto max-lg:shrink-0">
            <slide.Illustration {...illustrationProps}/>
          </motion.div>
        </div>
        <div className="shrink-0 px-4 pb-3 max-lg:flex max-lg:flex-col max-lg:items-center max-lg:pb-5">
          <div className="flex justify-center max-lg:order-3 max-lg:mt-1">
            {!pending && slides.map((_,idx)=><button type="button" key={idx} className="grid size-10 place-items-center max-lg:h-11 max-lg:w-6"
              aria-label={`${idx+1}. slayt`} aria-current={idx===currentSlide} onClick={()=>go(idx)}>
              <span className={cn('h-2 rounded-full transition-all',idx===currentSlide?'w-6 bg-brand-500 max-lg:w-2 max-lg:bg-[#FBC300]':'w-2 bg-th-fg-sub/50 max-lg:bg-gray-300 dark:max-lg:bg-th-fg-sub/50')}/>
            </button>)}
          </div>
          <div className={cn('flex items-center gap-2', last && !pending ? 'max-lg:w-full max-lg:max-w-[280px]' : 'max-lg:min-w-[180px]')}>
            {pending ? <p role="status" className="flex flex-1 items-center justify-center gap-2 min-h-11 text-sm text-th-fg-sub">
              <Loader size="small" label="Hizmetler yükleniyor…" status={false} />
            </p> : <button type="button" className="flex w-full items-center justify-center gap-2 min-h-11 rounded-xl bg-[#FBC300] text-mobile-text font-semibold text-sm max-lg:min-h-12 max-lg:rounded-full max-lg:px-7 max-lg:text-[15.5px] max-lg:font-extrabold"
              onClick={()=>last?finish('register'):go(currentSlide+1)}>
              {slide.cta}{last && <IonArrowForward size={20}/>}
            </button>}
          </div>
          {!pending && last && <p className="text-center text-sm text-th-fg-sub">Zaten hesabın var mı?{' '}
            <button type="button" className="min-h-11 font-semibold text-amber-800 dark:text-brand-500 underline underline-offset-2" onClick={()=>finish('login')}>Giriş yap</button>
          </p>}
        </div>
      </div>
    </dialog>
  )
}
