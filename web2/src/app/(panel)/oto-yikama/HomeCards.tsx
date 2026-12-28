'use client'
/* eslint-disable @next/next/no-img-element */
// Top-of-page cards of the car-wash home, mirroring the mobile home screen:
// guest banner, live appointment, weather, search, gift-wash bubble, referral and the connection error state.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Percent, SprayCan, Store } from '@/components/icons'
import Link from 'next/link'
import { AlertCircle, Car, Check, ChevronRight, Copy, Gift, Hourglass, RefreshCw, Search, Share2, Umbrella, WifiOff, Wind, Droplets, X } from '@/components/icons'
import { api, login, token, mobileButton as btn, panel } from '@/lib/mobil'
import { weatherUpdated } from '@/lib/appointmentEvents'
import { Loader } from '@/components/shared/Loader'
import {
  activeAppointments, bookingKeys, liveCard, weatherCard, weatherFromPush, searchHome, loyaltyBubble, formatMoney, ERROR_TEXTS,
  type ActiveAppointment, type Weather, type SearchResults, type HomeCategory, type SearchService, type SearchCampaign, type Loyalty, type ErrorKind, type Campaign,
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
        className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-th-bg border border-th-border/30 p-5 text-th-fg text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Kapat" onClick={onClose} className="p-1 -m-1 text-th-fg-muted hover:text-th-fg">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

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
      <div className={panel + ' relative sm:flex sm:items-center sm:justify-between sm:gap-4 sm:space-y-0 !pr-12'}>
        <div className="min-w-0">
          <h2 className="font-bold text-th-fg">TamirHanem&apos;e Hoş Geldin!</h2>
          <p className="text-sm text-th-fg-sub">Giriş yap veya kayıt ol, tüm özelliklerden faydalan</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="button" className={btn} onClick={() => open('login')}>Giriş Yap</button>
          <button type="button" className={ghostButton} onClick={() => open('register')}>Kayıt Ol</button>
        </div>
        <button type="button" className="absolute top-0 right-0 !mt-0 grid size-11 place-items-center" aria-label="Misafir mesajını kapat"
          onClick={()=>{
            setDismissed(true)
            try {localStorage.setItem('guestBannerDismissed','true')} catch { /* Dismiss for this visit. */ }
          }}><X size={18}/></button>
      </div>
    </section>
  )
}

/** The customer's most advanced running car-wash appointment; opens its detail in "Randevularım". */
export function LiveAppointment({ userId }: { userId: number }) {
  const [items, setItems] = useState<ActiveAppointment[]>([])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let active = true
    const load = () =>
      api('/api/home?kind=appointments')
        .then((r) => {
          if (active) setItems(activeAppointments(r.data || [], userId))
        })
        .catch(() => {})
    load()
    const timer = setInterval(load, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(timer)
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
  if (!apt || !vm) return null
  const subtitle = [apt.serviceNames.join(', '), apt.vehicleLabel].filter(Boolean).join(' · ')
  const extra = items.length - 1
  return (
    <section className="section-container mb-6">
      <Link
        href={`/profilim/randevular?appointmentId=${apt.id}`}
        aria-label={`${apt.serviceName}, ${vm.badge}. ${vm.message}. Detayları aç`}
        className="block rounded-2xl border bg-th-bg p-4 hover:brightness-105"
        style={{ borderColor: vm.tone + '55' }}
      >
        <div className="flex items-center gap-3">
          {apt.serviceImage ? (
            <img src={apt.serviceImage} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
          ) : (
            <span className="w-11 h-11 flex items-center justify-center shrink-0"><Car className="w-7 h-7 text-th-fg icon-accent" /></span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold text-th-fg truncate">{apt.serviceName}</p>
            {!!subtitle && <p className="text-xs text-th-fg-sub truncate">{subtitle}</p>}
          </div>
          <span className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold" style={{ color: vm.tone, borderColor: vm.tone + '47', backgroundColor: vm.tone + '1A' }}>
            {vm.badge}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          {vm.countdown ? (
            <div className="flex items-center gap-2 min-w-0" aria-label={`${vm.countdown.label} ${vm.countdown.value}`}>
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold tabular-nums text-sm" style={{ color: vm.tone, borderColor: vm.tone + '3D', backgroundColor: vm.tone + '14' }}>
                <Hourglass className="w-3.5 h-3.5" />
                {vm.countdown.value}
              </span>
              <span className="text-xs text-th-fg-sub truncate">{vm.countdown.label}</span>
            </div>
          ) : (
            <p className="text-sm text-th-fg-sub min-w-0 truncate">{vm.message}</p>
          )}
          <div className="flex items-center gap-2 shrink-0">
            {!!vm.timeLabel && (
              <div className="text-right">
                <p className="text-xs font-semibold text-th-fg">{vm.timeLabel}</p>
                {!!vm.extendedMinutes && <p className="text-[11px]" style={{ color: vm.tone }}>+{vm.extendedMinutes} dk uzatıldı</p>}
              </div>
            )}
            <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: vm.tone + '1F' }}>
              <ChevronRight className="w-4 h-4" style={{ color: vm.tone }} />
            </span>
          </div>
        </div>
      </Link>
      {extra > 0 && (
        <Link href="/profilim/randevular" className="mt-2 inline-flex items-center gap-1 text-xs text-th-fg-sub hover:text-th-fg">
          +{extra} aktif randevu daha <ChevronRight className="w-3 h-3" />
        </Link>
      )}
    </section>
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
        className="relative flex min-h-[88px] gap-2 overflow-hidden rounded-2xl p-3 text-white bg-gradient-to-br from-[#FF9500] to-[#FF6B00] shadow-[0_3px_8px_rgba(0,0,0,0.12)] hover:brightness-105 md:gap-3 md:p-4"
      >
        {/* Below md the sizes are those of mobile WeatherSection; from md the same card is larger. */}
        <span aria-hidden className="pointer-events-none absolute inset-0">
          <span className="absolute -right-[30px] -top-[30px] size-[100px] rounded-full bg-white/[0.08]" />
          <span className="absolute -bottom-10 left-[60px] size-20 rounded-full bg-white/5" />
        </span>
        <div className="relative flex min-w-0 flex-1 flex-col justify-center">
          <p className="mb-[3px] flex items-center gap-1.5 text-[28px] font-bold leading-[1.2] md:mb-0 md:gap-2">
            <span aria-hidden>{card.emoji}</span>
            {card.temperature}
          </p>
          <p className="mb-0.5 truncate text-sm font-bold leading-[1.2] md:mb-0 md:text-base">{card.title}</p>
          <p className="line-clamp-2 text-[11px] leading-[14px] text-white/85 md:text-sm md:text-white/90">{card.subtitle}</p>
        </div>
        <div className="relative flex shrink-0 flex-col items-end justify-between md:justify-center md:gap-2">
          <p className="flex flex-col items-end text-[10px] leading-[1.2] text-white/85 md:flex-row md:items-center md:gap-3 md:text-xs">
            <span className="mb-0.5 inline-flex items-center gap-[3px] md:mb-0 md:gap-1"><Droplets className="size-3 text-white/80" />{card.humidity}</span>
            <span className="mb-0.5 inline-flex items-center gap-[3px] md:mb-0 md:gap-1"><Wind className="size-3 text-white/80" />{card.wind}</span>
          </p>
          <span className="mt-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded-[10px] bg-white/25 px-2.5 py-[7px] text-xs font-semibold leading-[1.2] md:mt-0 md:gap-1 md:px-3 md:text-sm">
            {card.button}
            <ChevronRight className="size-3.5 md:size-4" />
          </span>
          {card.precipitation && (
            <span className="mt-[3px] inline-flex items-center gap-[3px] text-[9px] leading-[1.2] text-white/80 md:mt-0 md:gap-1 md:text-[11px] md:text-white/90"><Umbrella className="size-2.5 text-white/90 md:size-3" />{card.precipitation}</span>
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
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-mobile-brand pointer-events-none lg:left-3 lg:w-4 lg:h-4 lg:text-th-fg-sub" />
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
        className="input-dark h-11 !pl-11 rounded-full border-[1.5px] border-[#FDE9A8] bg-white text-mobile-ink shadow-[0_4px_14px_rgba(90,90,90,0.10)] placeholder:text-[#BDBDBD] focus:border-mobile-brand focus:shadow-[0_0_0_3px_rgba(255,197,7,0.2)] dark:border-mobile-brand/50 dark:bg-th-bg dark:text-th-fg lg:h-auto lg:!pl-9 lg:rounded-xl lg:border lg:border-[var(--input-border)] lg:bg-[var(--input-bg)] lg:text-[rgb(var(--th-fg))] lg:shadow-none lg:placeholder:text-[var(--input-placeholder)] lg:focus:border-[var(--input-focus-border)] lg:focus:shadow-[0_0_0_3px_var(--input-focus-ring)]" />
      {visible && (
        <div className="absolute left-0 right-0 top-full mt-2 z-30 max-h-[var(--wash-height,55dvh)] overflow-y-auto overscroll-contain rounded-2xl border border-th-border/30 bg-th-bg shadow-xl p-2 text-left"
          onMouseDown={e=>e.preventDefault()}>
          <div id="wash-results" role="listbox" aria-label="Arama sonuçları" aria-busy={loading}>
            {GROUPS.filter(g=>results[g.key].length).map(g=>{
              const Icon=g.key==='categories'?SprayCan:g.key==='services'?Store:Percent
              return <div role="group" aria-label={g.title} key={g.key} className="mb-1">
                <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-th-fg-sub">{g.title}</p>
                {results[g.key].map(item=>{
                  const icon=item.image || (g.key==='categories' && categories?.find(c=>c.key===item.id)?.icon)
                  const i=items.indexOf(g.key+'-'+item.id)
                  return <Link key={g.key+item.id} id={'wash-option-'+i} role="option" aria-selected={active===i}
                    href={item.href} tabIndex={-1} onClick={clear} prefetch={false}
                    className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-th-fg/5 aria-selected:bg-amber-400/25">
                    {icon ? <img src={icon} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" /> :
                      <span className="w-9 h-9 flex items-center justify-center shrink-0"><Icon className="w-6 h-6 text-th-fg icon-accent"/></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-th-fg truncate">{item.title}</span>
                      {!!item.subtitle && <span className="block text-xs text-th-fg-sub truncate">{item.subtitle}</span>}
                    </span>
                    <ChevronRight className="w-4 h-4 text-th-fg-sub shrink-0"/>
                  </Link>
                })}
              </div>
            })}
          </div>
          {loading ? <Loader size="small" label="Aranıyor..." className="p-3" />
            : current.failed.length ? <p className="p-2 text-sm" role="alert">
              {current.failed.join(' ve ')} yüklenemedi. <button type="button" className="min-h-11 underline" onClick={()=>{root.current?.querySelector('input')?.focus();retry(n=>n+1);select('')}}>Tekrar dene</button>
            </p> : !items.length && <p role="status" className="p-4 text-sm text-th-fg-sub text-center break-words">&quot;{query}&quot; için sonuç bulunamadı</p>}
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
const corner = (box: Box) => bubbleAt(box, window.innerWidth - bubbleSize(box).width - BUBBLE_EDGE, window.innerHeight - bubbleSize(box).height - 96)
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Floating gift-wash bubble (customers only). Closing it hides it until the numbers change. */
export function LoyaltyBubble({ loyalty, userId }: { loyalty: Loyalty; userId: number }) {
  const dismissStorage = 'home.loyaltyBubble.dismissedFor.' + userId
  const placeStorage = 'home.loyaltyBubble.position.' + userId
  const bubble = loyaltyBubble(loyalty)
  const [hidden, setHidden] = useState(true)
  const [open, setOpen] = useState(false)
  // null: the default corner (right-3 bottom-24); once moved, the pixel place.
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
  // A turned or resized window keeps the side and pulls the height back inside.
  const placed = place !== null
  useEffect(() => {
    if (!placed) return
    const fit = () => setPlace(now => (now ? bubbleAt(box, now.x, now.y, now.side) : now))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [placed, box])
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
          className={'fixed z-40 flex items-center rounded-full border-2 border-[#FFB800] bg-white shadow-lg text-[#5A5A5A]' + (place ? '' : ' right-3 bottom-24')}
          style={place ? { left: place.x, top: place.y } : undefined}>
          <button type="button" onClick={() => { if (!swallowed.current) setOpen(true) }} onKeyDown={onKeyDown}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
            aria-label={`${bubble.title}. ${bubble.subtitle}`}
            className="flex cursor-grab touch-none select-none items-center gap-2 pl-1.5 pr-1 py-1.5 text-left">
            <span className="w-9 h-9 flex items-center justify-center shrink-0"><Gift className="w-7 h-7 icon-accent" /></span>
            <span>
              <span className="block text-sm font-bold leading-tight">{bubble.title}</span>
              <span className="block text-[11px] text-[#8A8A8A] leading-tight">{bubble.subtitle}</span>
            </span>
          </button>
          <button type="button" onClick={dismiss} aria-label="Kapat" className="p-2 text-[#8A8A8A] hover:text-[#5A5A5A]"><X className="w-4 h-4" /></button>
        </div>
      )}
      {open && (
        <Modal title="Hediye Yıkama" onClose={close}>
          <p className="text-sm text-th-fg-sub -mt-2 mb-4">
            {loyalty.hasReward ? `${loyalty.availableRewards} ücretsiz yıkama hakkın hazır!` : `${loyalty.washesUntilReward || loyalty.targetWashes - loyalty.currentWashes} yıkama sonra bedava!`}
          </p>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-20 h-20 rounded-full border-4 border-brand-500 flex items-center justify-center shrink-0">
              <span className="text-2xl font-extrabold">{loyalty.currentWashes}</span>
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
            <p className="inline-flex items-center gap-2 rounded-full bg-[#FFB800]/15 px-3 py-1.5 text-sm font-semibold mb-4"><Gift className="w-4 h-4 text-th-fg icon-accent" />{loyalty.availableRewards} kullanılabilir ödül</p>
          )}
          <h3 className="font-bold mb-2">Nasıl Çalışır?</h3>
          <ol className="space-y-2 mb-5">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm text-th-fg-sub">
                <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-500 font-bold text-xs flex items-center justify-center shrink-0">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Link href={loyalty.hasReward ? '/randevu?hediye=1' : '/randevu'} className={btn + ' w-full gap-2'}>
            {loyalty.hasReward ? 'Ücretsiz Yıkamayı Kullan' : 'Yıkama Yaptır'}
            <ChevronRight className="w-4 h-4" />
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
    <section className="section-container mb-10">
      <div className="rounded-2xl bg-[#5A5A5A] text-white p-4">
        <div className="flex items-start justify-between gap-3">
          <button type="button" onClick={press} aria-label="Arkadaşını davet et, her davet için 50 lira kazan" className="text-left min-w-0">
            <span className="block text-[11px] font-bold tracking-wider text-[#FFC107]">ARKADAŞINI DAVET ET</span>
            <span className="block text-lg font-extrabold">Her davete <span className="text-[#FFC107]">₺50</span> kazan</span>
            <span className="block text-sm text-white/80">Arkadaşın ilk yıkamasını yapınca kazanırsın</span>
          </button>
          <button type="button" onClick={data.code ? share : press} aria-label="Davet bağlantısını paylaş" className="w-10 h-10 rounded-full bg-[#FFC107] text-[#5A5A5A] flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {data.loading ? (
            <Loader size="small" label="Kodun yükleniyor..." />
          ) : data.code ? (
            <button type="button" onClick={copy} aria-label={`Davet kodu ${data.code}, kopyala`} className="inline-flex items-center gap-2 rounded-full border border-[#FFC107]/60 px-3 py-1.5 text-sm">
              <span className="font-bold tracking-widest">{data.code}</span>
              {copied ? <Check className="w-4 h-4 text-[#FFC107]" /> : <Copy className="w-4 h-4 text-[#FFC107]" />}
              <span className="text-[#FFC107]">{copied ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          ) : (
            <button type="button" onClick={press} className="text-sm text-white/80 underline-offset-2 hover:underline">
              {data.error ? 'Kod yüklenemedi, tekrar dene' : signedIn ? 'Kodun yükleniyor...' : 'Davet kodunu almak için dokun'}
            </button>
          )}
          {data.stats && data.stats.total_invites > 0 && (
            <span className="text-sm text-white/80">{data.stats.completed} davet · {formatMoney(Number(data.stats.total_earned))}</span>
          )}
        </div>
        {notice && <p role="status" className="mt-2 text-sm text-[#FFC107]">{notice}</p>}
      </div>
      {modal === 'login' && (
        <Modal title="Giriş Gerekli" onClose={close}>
          <p className="text-sm text-th-fg-sub mb-5">Arkadaşlarını davet edip ₺50 kazanmak için giriş yapmanız gerekiyor. Şimdi giriş yapmak ister misiniz?</p>
          <div className="flex gap-2 justify-end">
            <button type="button" className={ghostButton} onClick={close}>Vazgeç</button>
            <button type="button" className={btn} onClick={() => { close(); login() }}>Giriş Yap</button>
          </div>
        </Modal>
      )}
      {modal === 'detail' && data.code && (
        <Modal title="Arkadaşını Davet Et" onClose={close}>
          <p className="text-sm text-th-fg-sub -mt-2 mb-4">Arkadaşın ilk yıkamasını yaptığında <strong className="text-th-fg">₺50</strong> kazan!</p>
          <p className="text-[11px] font-bold tracking-wider text-th-fg-muted mb-1">DAVET KODUN</p>
          <button type="button" onClick={copy} className="w-full flex items-center justify-between gap-3 rounded-xl border border-dashed border-th-border/50 px-4 py-3 mb-4">
            <span className="text-xl font-extrabold tracking-widest">{data.code}</span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-500">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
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
          <button type="button" onClick={share} className={btn + ' w-full gap-2 mb-4'}><Share2 className="w-4 h-4" />Arkadaşlarınla Paylaş</button>
          {notice && <p role="status" className="text-sm text-th-fg-sub mb-3">{notice}</p>}
          <h3 className="font-bold mb-2">Nasıl Çalışır?</h3>
          <ol className="space-y-2">
            {['Kodunu arkadaşınla paylaş', 'Arkadaşın kayıt olurken kodunu girsin', 'İlk yıkamasını yaptığında ₺50 kazan!'].map((step, i) => (
              <li key={step} className="flex gap-3 text-sm text-th-fg-sub">
                <span className="w-6 h-6 rounded-full bg-brand-500/15 text-brand-500 font-bold text-xs flex items-center justify-center shrink-0">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </section>
  )
}

export function ConnectionError({ kind, retrying, onRetry }: { kind: ErrorKind; retrying: boolean; onRetry: () => void }) {
  const text = ERROR_TEXTS[kind]
  const Icon = kind === 'network' ? WifiOff : AlertCircle
  return (
    <section className="section-container mb-16">
      <div className="glass-card p-8 text-center" role="alert">
        <span className="mx-auto mb-4 w-16 h-16 flex items-center justify-center"><Icon className="w-12 h-12 text-th-fg icon-accent" /></span>
        <h2 className="text-xl font-bold text-th-fg mb-2">{text.title}</h2>
        <p className="text-sm text-th-fg-sub mb-5">{text.description}</p>
        <button type="button" className={btn + ' gap-2'} disabled={retrying} onClick={onRetry}>
          <RefreshCw className={'w-4 h-4' + (retrying ? ' animate-spin' : '')} />
          Tekrar Dene
        </button>
        <p className="text-xs text-th-fg-muted mt-4">{text.hint}</p>
      </div>
    </section>
  )
}
