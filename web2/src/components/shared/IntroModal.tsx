'use client'

import { useState, useEffect, useRef, type ComponentType } from 'react'
import { usePathname } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { type LucideIcon } from 'lucide-react'
import {
  X,
  ChevronRight,
  Sparkles,
  Droplets,
  Wrench,
  Truck,
  Shield,
  CarFront,
  MapPin,
  CalendarCheck,
  MessageSquareText,
  Receipt,
  Search,
  Clock,
  Star,
  Zap,
  Tag,
  Gift,
  Timer,
  BadgePercent,
  Rocket,
  UserPlus,
  CarIcon,
  CircleCheckBig,
} from 'lucide-react'
import { api, token } from '@/lib/mobil'
import { enabledModes, serviceLabels, type ServiceMode } from '@/lib/serviceMode'
import { cn } from '@/lib/utils'
import { isLegalPage } from '@/components/layout/legal'

/* ------------------------------------------------------------------ */
/*  Plan — which services are on, which slides exist (pure, unit tested) */
/* ------------------------------------------------------------------ */

const introModes = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'] as const
type IntroMode = typeof introModes[number]
const introIcons: Record<IntroMode | 'all', LucideIcon> = { car_wash: Droplets, industrial: Wrench, roadside: Truck, insurance: Shield, car_rental: CarFront, all: Sparkles }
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

/* ------------------------------------------------------------------ */
/*  Slide 1 — Yolculuğumuz                                           */
/* ------------------------------------------------------------------ */

function Slide1({ services, loading }: { services: ReturnType<typeof introPlan>['services']; loading: boolean }) {
  const texts = introTexts(services, loading)
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center shadow-lg shadow-brand-500/20">
        <span className="text-brand-950 font-display font-black text-2xl">t</span>
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">Yolculuğumuz</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed">
          {texts.subtitle}
        </p>
      </div>

      {/* Journey map */}
      <div className="w-full max-w-xs relative">
        {/* Dotted path line */}
        <div className="absolute left-1/2 top-4 bottom-4 w-px border-l-2 border-dashed border-th-border/20 -translate-x-1/2" />

        <div className="relative flex flex-col gap-3">
          {services.map((svc) => (
            <div key={svc.mode} className="flex items-center gap-3 relative z-10">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all',
                  !loading && svc.active
                    ? 'bg-brand-500 text-brand-950 shadow-md shadow-brand-500/20'
                    : 'bg-th-bg-alt border border-th-border/10 text-th-fg-sub'
                )}
              >
                {(() => { const Icon = introIcons[svc.mode]; return <Icon className="w-5 h-5" /> })()}
              </div>
              <div className="flex-1 min-w-0">
                <span className={cn('text-sm font-medium truncate', svc.active ? 'text-th-fg' : 'text-th-fg-sub')}>
                  {introLabels[svc.mode]}
                </span>
              </div>
              <span
                className={cn(
                  'text-xs font-semibold px-2 py-0.5 rounded-full',
                  loading
                    ? 'bg-th-bg-alt border border-th-border/10 text-th-fg-sub'
                    : svc.active
                    ? 'bg-green-500/15 text-green-800 dark:text-green-400'
                    : 'bg-brand-500/10 text-amber-800 dark:text-brand-500'
                )}
                aria-label={introLabels[svc.mode] + (loading ? ' · Kontrol ediliyor' : svc.active ? ' · Aktif' : ' · Yakında')}
              >
                {loading ? '…' : svc.active ? 'Aktif' : 'Yakında'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom banner — promises nothing before the flags are read */}
      <div role="status" className="w-full max-w-xs rounded-xl bg-brand-500/10 border border-brand-500/20 p-3 flex items-center gap-3">
        <Droplets className="w-5 h-5 text-amber-800 dark:text-brand-500 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-th-fg">{texts.banner}</div>
          <div className="text-xs text-th-fg-sub">{texts.note}</div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Slide 2 — TamirHanem Oto Yıkama ile Tanışın                      */
/* ------------------------------------------------------------------ */

const features = [
  { icon: MapPin, title: 'Yakınındaki Yıkamalar', desc: 'Konumuna göre en yakın oto yıkamaları keşfet' },
  { icon: CalendarCheck, title: 'Kolay Randevu', desc: 'Tek tıkla randevu al, sıra bekleme' },
  { icon: MessageSquareText, title: 'Değerlendirmeler', desc: 'Gerçek kullanıcı yorumlarını incele' },
  { icon: Receipt, title: 'Şeffaf Fiyatlar', desc: 'Tüm paketleri ve fiyatları önceden gör' },
]

function Slide2() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-green-500/15 flex items-center justify-center">
        <CarFront className="w-8 h-8 text-green-800 dark:text-green-400" />
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">
          TamirHanem<br />Oto Yıkama ile Tanışın
        </h3>
        <p className="text-th-fg-sub text-sm mt-1">Aracınızı profesyonel ellere bırakın</p>
      </div>

      {/* Feature cards */}
      <div className="flex flex-col gap-2 w-full max-w-xs">
        {features.map((f) => (
          <div
            key={f.title}
            className="flex items-center gap-3 rounded-xl bg-th-bg-alt border border-th-border/10 p-3"
          >
            <div className="w-9 h-9 rounded-lg bg-brand-500/10 flex items-center justify-center shrink-0">
              <f.icon className="w-4.5 h-4.5 text-amber-800 dark:text-brand-500" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-th-fg">{f.title}</div>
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
  { num: 1, icon: Search, title: 'Ara ve Seç', desc: 'Yakınındaki oto yıkamaları keşfet ve birini seç', color: 'text-blue-400 bg-blue-500/10' },
  { num: 2, icon: CalendarCheck, title: 'Randevu Al', desc: 'Uygun tarih ve saati belirle, paketini seç', color: 'text-amber-800 dark:text-brand-500 bg-brand-500/10' },
  { num: 3, icon: CarFront, title: 'Git ve Yıkat', desc: 'Randevu saatinde git, aracını teslim et', color: 'text-green-800 dark:text-green-400 bg-green-500/10' },
  { num: 4, icon: Star, title: 'Değerlendir', desc: 'Hizmeti puanla, deneyimini paylaş', color: 'text-orange-400 bg-orange-500/10' },
]

function Slide3() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500/15 flex items-center justify-center">
        <Zap className="w-8 h-8 text-amber-800 dark:text-brand-500" />
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">Nasıl Çalışır?</h3>
        <p className="text-th-fg-sub text-sm mt-1">4 kolay adımda aracınızı yıkatın</p>
      </div>

      {/* Steps */}
      <div className="flex flex-col gap-2 w-full max-w-xs">
        {steps.map((s) => (
          <div
            key={s.num}
            className="flex items-center gap-3 rounded-xl bg-th-bg-alt border border-th-border/10 p-3"
          >
            <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.color.split(' ').slice(1).join(' '))}>
              <span className={cn('font-display font-bold text-sm', s.color.split(' ')[0])}>{s.num}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-th-fg">{s.title}</div>
              <div className="text-xs text-th-fg-sub leading-snug">{s.desc}</div>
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
  { icon: Gift, title: 'İlk Yıkama İndirimi', desc: 'İlk randevuna özel hoş geldin indirimi kazan!', color: 'text-pink-400 bg-pink-500/10' },
  { icon: Timer, title: 'Müdavim İndirimi', desc: 'Düzenli gittiğin yıkamalardan sadakat ödülü al!', color: 'text-purple-400 bg-purple-500/10' },
  { icon: Clock, title: 'Fırsat Saatleri', desc: 'Belirli gün ve saatlerde ekstra indirimlerden yararlan!', color: 'text-green-800 dark:text-green-400 bg-green-500/10' },
  { icon: BadgePercent, title: 'Genel İndirimler', desc: 'Yıkamaların sunduğu kampanyaları keşfet!', color: 'text-amber-800 dark:text-brand-500 bg-brand-500/10' },
]

function Slide4() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500/15 flex items-center justify-center">
        <Tag className="w-8 h-8 text-amber-800 dark:text-brand-500" />
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">İndirimler ve Kampanyalar</h3>
        <p className="text-th-fg-sub text-sm mt-1">Oto yıkamalarda sizi bekleyen fırsatlar</p>
      </div>

      {/* 2x2 grid */}
      <div className="grid grid-cols-2 gap-2 w-full max-w-xs">
        {campaigns.map((c) => (
          <div
            key={c.title}
            className="rounded-xl bg-th-bg-alt border border-th-border/10 p-3 flex flex-col items-center text-center"
          >
            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center mb-2', c.color.split(' ').slice(1).join(' '))}>
              <c.icon className={cn('w-5 h-5', c.color.split(' ')[0])} />
            </div>
            <div className="text-xs font-semibold text-th-fg mb-0.5">{c.title}</div>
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
  { icon: UserPlus, label: 'Hızlı Kayıt' },
  { icon: CarIcon, label: 'Araç Ekle' },
  { icon: CircleCheckBig, label: 'Hazır Başla!' },
]

function Slide5({ anyActive }: { anyActive: boolean }) {
  return (
    <div className="flex flex-col items-center gap-5">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500/15 flex items-center justify-center">
        <Rocket className="w-8 h-8 text-amber-800 dark:text-brand-500" />
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">Hemen Başla</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed">
          {anyActive
            ? 'Hesap oluştur ve aracını ekle, hemen randevu almaya başla!'
            : 'Hesap oluştur ve aracını ekle; hizmetler açıldığında hazır ol.'}
        </p>
      </div>

      {/* 3 step icons */}
      <div className="flex items-center gap-2">
        {onboardSteps.map((s, i) => (
          <div key={s.label} className="flex items-center gap-2">
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-2xl bg-th-bg-alt border border-th-border/10 flex items-center justify-center">
                <s.icon className="w-6 h-6 text-amber-800 dark:text-brand-500" />
              </div>
              <span className="text-xs font-medium text-th-fg-sub">{s.label}</span>
            </div>
            {i < onboardSteps.length - 1 && (
              <ChevronRight className="w-4 h-4 text-th-fg-sub/40 -mt-5" />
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
      className="m-auto w-[calc(100%-1.5rem)] max-w-md max-h-[calc(100dvh-1.5rem)] rounded-2xl bg-th-bg text-th-fg border border-th-border/20 shadow-2xl overflow-hidden backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onCancel={event=>{event.preventDefault();finish()}}
      onClick={event=>{if(event.target===event.currentTarget)finish()}}
      onKeyDown={event=>{
        if(event.key!=='ArrowRight' && event.key!=='ArrowLeft')return
        event.preventDefault()
        if(!event.repeat)go(currentSlide+(event.key==='ArrowRight'?1:-1))
      }}>
      <div className="flex flex-col max-h-[calc(100dvh-1.75rem)]">
        <header className="flex shrink-0 items-center justify-between px-4 pt-2">
          <div className="flex items-center gap-2 text-amber-800 dark:text-brand-500">
            <Sparkles size={17}/><span className="text-xs font-bold tracking-wider uppercase font-display">TamirHanem</span>
          </div>
          <button type="button" onClick={()=>finish('guest')} className="flex min-h-11 items-center gap-1 px-2 text-sm text-th-fg-sub hover:text-th-fg">
            Geç <X size={16}/>
          </button>
        </header>
        <div key={current} className="min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y" aria-live="polite"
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
            transition={{duration:.22}} className="px-4 py-3 flex flex-col justify-center min-h-[min(450px,60dvh)]">
            <slide.Illustration {...illustrationProps}/>
          </motion.div>
        </div>
        <div className="shrink-0 px-4 pb-3">
          <div className="flex justify-center">
            {!pending && slides.map((_,idx)=><button type="button" key={idx} className="grid size-10 place-items-center"
              aria-label={`${idx+1}. slayt`} aria-current={idx===currentSlide} onClick={()=>go(idx)}>
              <span className={cn('h-2 rounded-full transition-all',idx===currentSlide?'w-6 bg-brand-500':'w-2 bg-th-fg-sub/50')}/>
            </button>)}
          </div>
          <div className="flex items-center gap-2">
            {pending ? <p role="status" className="flex flex-1 items-center justify-center gap-2 min-h-11 text-sm text-th-fg-sub">
              <span className="h-4 w-4 rounded-full border-2 border-th-fg-sub/40 border-t-brand-500 animate-spin" aria-hidden="true"/>Hizmetler yükleniyor…
            </p> : <button type="button" className="flex w-full items-center justify-center gap-2 min-h-11 rounded-xl bg-[#FFC507] text-slate-950 font-semibold text-sm"
              onClick={()=>last?finish('register'):go(currentSlide+1)}>
              {slide.cta}{last && <ChevronRight size={17}/>}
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
