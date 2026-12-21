'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  X,
  ChevronRight,
  ChevronLeft,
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
import { token } from '@/lib/mobil'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/*  Slide 1 — Yolculuğumuz                                           */
/* ------------------------------------------------------------------ */

const journeyServices = [
  { icon: Droplets, label: 'Oto Yıkama', active: true },
  { icon: Wrench, label: 'Oto Sanayi', active: false },
  { icon: Truck, label: 'Çekici', active: false },
  { icon: Shield, label: 'Sigorta/Kasko', active: false },
  { icon: CarFront, label: 'Araç Kiralama', active: false },
]

function Slide1() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center shadow-lg shadow-brand-500/20">
        <span className="text-brand-950 font-display font-black text-2xl">t</span>
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">Yolculuğumuz</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed">
          Araç bakım ihtiyaçlarınız için tek adres. Şimdi oto yıkama ile başlıyoruz!
        </p>
      </div>

      {/* Journey map */}
      <div className="w-full max-w-xs relative">
        {/* Dotted path line */}
        <div className="absolute left-1/2 top-4 bottom-4 w-px border-l-2 border-dashed border-th-border/20 -translate-x-1/2" />

        <div className="relative flex flex-col gap-3">
          {journeyServices.map((svc, i) => (
            <div key={svc.label} className="flex items-center gap-3 relative z-10">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all',
                  svc.active
                    ? 'bg-brand-500 text-brand-950 shadow-md shadow-brand-500/20'
                    : 'bg-th-bg-alt border border-th-border/10 text-th-fg-sub'
                )}
              >
                <svc.icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <span className={cn('text-sm font-medium', svc.active ? 'text-th-fg' : 'text-th-fg-sub')}>
                  {svc.label}
                </span>
              </div>
              <span
                className={cn(
                  'text-xs font-semibold px-2 py-0.5 rounded-full',
                  svc.active
                    ? 'bg-green-500/15 text-green-800 dark:text-green-400'
                    : 'bg-brand-500/10 text-amber-800 dark:text-brand-500'
                )}
              >
                {svc.active ? 'Aktif' : 'Yakında'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom banner */}
      <div className="w-full max-w-xs rounded-xl bg-brand-500/10 border border-brand-500/20 p-3 flex items-center gap-3">
        <Droplets className="w-5 h-5 text-amber-800 dark:text-brand-500 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-th-fg">Oto Yıkama şimdi aktif!</div>
          <div className="text-xs text-th-fg-sub">Hemen randevu almaya başla</div>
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
  { icon: Gift, title: 'İlk Yıkama İndirimi', desc: 'İlk randevuna özel hoş geldin indirimi kazan', color: 'text-pink-400 bg-pink-500/10' },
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
  { icon: CircleCheckBig, label: 'Hazırsın!' },
]

function Slide5() {
  return (
    <div className="flex flex-col items-center gap-5">
      {/* Icon */}
      <div className="w-16 h-16 rounded-full bg-brand-500/15 flex items-center justify-center">
        <Rocket className="w-8 h-8 text-amber-800 dark:text-brand-500" />
      </div>

      <div className="text-center">
        <h3 className="font-display font-bold text-xl text-th-fg">Hemen Başla</h3>
        <p className="text-th-fg-sub text-sm mt-1 max-w-xs mx-auto leading-relaxed">
          Hesap oluştur ve aracını ekle, hemen randevu almaya başla!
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

const slides = [
  { Illustration: Slide1, cta: 'Keşfet' },
  { Illustration: Slide2, cta: 'Devam Et' },
  { Illustration: Slide3, cta: 'Anladım' },
  { Illustration: Slide4, cta: 'Devam Et' },
  { Illustration: Slide5, cta: 'Haydi Başlayalım' },
]

/* ------------------------------------------------------------------ */
/*  Modal                                                             */
/* ------------------------------------------------------------------ */

const seenKey='tamirhanem-intro-seen'
const stepKey='tamirhanem-intro-step'

export default function IntroModal() {
  const [current,setCurrent]=useState<number|null>(null)
  const [direction,setDirection]=useState(1)
  const dialog=useRef<HTMLDialogElement>(null)
  const drag=useRef<{x:number;y:number;time:number;pointer:number}|undefined>(undefined)
  const reduced=useReducedMotion()
  const open=current!==null

  useEffect(()=>{
    if (token()) return
    function stop(){
      clearTimeout(timer)
      setCurrent(null)
    }
    function sync(e:StorageEvent){
      if (!e.key || e.key===seenKey || (e.key==='th_user' && token())) stop()
    }
    const timer=setTimeout(()=>{
      try {
        if (token() || localStorage.getItem(seenKey) || document.querySelector('[data-modal-card],dialog[open],[aria-modal="true"]')) return
        const step=Number(localStorage.getItem(stepKey))
        setCurrent(Number.isInteger(step) && step>=0 && step<slides.length ? step : 0)
      } catch { /* Don't interrupt a visit if onboarding state is inaccessible. */ }
    },800)
    window.addEventListener('storage',sync)
    window.addEventListener('th-auth',stop)
    window.addEventListener('open-login-modal',stop)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('storage',sync)
      window.removeEventListener('th-auth',stop)
      window.removeEventListener('open-login-modal',stop)
    }
  },[])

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
  const slide=slides[current]
  const last=current===slides.length-1
  function go(index:number){
    if(current===null || index===current || index<0 || index>=slides.length)return
    setDirection(index>current?1:-1)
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
        if(!event.repeat)go(current+(event.key==='ArrowRight'?1:-1))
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
            drag.current={x:event.clientX,y:event.clientY,time:event.timeStamp,pointer:event.pointerId}
          }}
          onPointerCancel={()=>{drag.current=undefined}}
          onPointerUp={event=>{
            const from=drag.current
            if(!from || from.pointer!==event.pointerId)return
            drag.current=undefined
            const dx=event.clientX-from.x
            const width=event.currentTarget.clientWidth
            if (Math.abs(event.clientY-from.y)>=60)return
            const quick=Math.abs(dx)/Math.max(1,event.timeStamp-from.time)>.35
            if(Math.abs(dx)>width*(quick ? .08 : .16))go(current+(dx<0?1:-1))
          }}>
          <motion.div initial={reduced?false:{x:direction*48,opacity:.5}} animate={{x:0,opacity:1}}
            transition={{duration:.22}} className="px-4 py-3 flex flex-col justify-center min-h-[min(450px,60dvh)]">
            <slide.Illustration/>
          </motion.div>
        </div>
        <div className="shrink-0 px-4 pb-3">
          <div className="flex justify-center">
            {slides.map((_,idx)=><button type="button" key={idx} className="grid size-10 place-items-center"
              aria-label={`${idx+1}. slayt`} aria-current={idx===current} onClick={()=>go(idx)}>
              <span className={cn('h-2 rounded-full transition-all',idx===current?'w-6 bg-brand-500':'w-2 bg-th-fg-sub/50')}/>
            </button>)}
          </div>
          <div className="flex items-center gap-2">
            {current>0 && <button type="button" aria-label="Geri" onClick={()=>go(current-1)}
              className="grid size-11 place-items-center rounded-xl border border-th-border/20"><ChevronLeft size={19}/></button>}
            <button type="button" className="flex flex-1 items-center justify-center gap-2 min-h-11 rounded-xl bg-[#FFC507] text-slate-950 font-semibold text-sm"
              onClick={()=>last?finish('register'):go(current+1)}>
              {slide.cta}{last && <ChevronRight size={17}/>}
            </button>
          </div>
          {last && <p className="text-center text-sm text-th-fg-sub">Zaten hesabın var mı?{' '}
            <button type="button" className="min-h-11 font-semibold text-amber-800 dark:text-brand-500 underline underline-offset-2" onClick={()=>finish('login')}>Giriş yap</button>
          </p>}
        </div>
      </div>
    </dialog>
  )
}
