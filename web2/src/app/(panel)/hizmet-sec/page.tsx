'use client'
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from '@/components/icons'
import {
  MciApps, MciArrowRight, MciCar, MciCarKey, MciCarWash, MciCarWrench, MciCalendarCheck, MciCheckBold, MciChevronRight, MciCloseCircle, MciMagnifyClose, MciPercentCircle,
  MciRobotHappyOutline, MciShieldCheck, MciSprayBottle, MciStarOutline, MciStore, MciTowTruck, type LucideIcon,
} from '@/components/icons/mobil'
import { api, mobileButton, token, useAccount } from '@/lib/mobil'
import { serviceDestination, serviceModes, type ServiceMode } from '@/lib/serviceMode'
import { generalEnabled, localChoices, personalResults, serviceNames, type SelectionData } from '@/lib/serviceSelection'
import { outageModes, useServiceMode } from '@/components/ServiceMode'
import { Loader } from '@/components/shared/Loader'
import { ServiceWaitlist } from '@/components/ServiceWaitlist'
import { Modal } from '../oto-yikama/HomeCards'
import AssistantChat from '@/components/AssistantChat'
import { homeCategories, type HomeCategory } from '@/lib/homeRules'
import PanelPage from '@/components/panel/PanelPage'

// Mobile SERVICE_TYPE_CONFIGS: icon, its tone and the pale tile behind it.
const icons:Record<ServiceMode,{icon:LucideIcon;tone:string;tile:string}>={
  car_wash:{icon:MciCarWash,tone:'text-[#FBC300]',tile:'bg-[#FBC300]/[0.07]'},
  industrial:{icon:MciCarWrench,tone:'text-[#3B82F6]',tile:'bg-[#3B82F6]/[0.07]'},
  roadside:{icon:MciTowTruck,tone:'text-[#EF4444]',tile:'bg-[#EF4444]/[0.07]'},
  car_rental:{icon:MciCarKey,tone:'text-[#8B5CF6]',tile:'bg-[#8B5CF6]/[0.07]'},
  insurance:{icon:MciShieldCheck,tone:'text-[#F59E0B]',tile:'bg-[#F59E0B]/[0.07]'},
  all:{icon:MciApps,tone:'text-[#FBC300]',tile:'bg-[#FBC300]/[0.07]'},
}
// Result rows without a picture (mobile performGlobalSearch).
const rowIcons:Record<string,{icon:LucideIcon;tone:string}>={
  'SERVİSLER':{icon:MciStore,tone:'bg-[#3B82F6]/[0.08] text-[#3B82F6]'},
  'RANDEVULARIM':{icon:MciCalendarCheck,tone:'bg-[#10B981]/[0.08] text-[#10B981]'},
  'ARAÇLARIM':{icon:MciCar,tone:'bg-[#8B5CF6]/[0.08] text-[#8B5CF6]'},
  'KAMPANYALAR':{icon:MciPercentCircle,tone:'bg-[#F59E0B]/[0.08] text-[#F59E0B]'},
}
const seat='grid size-10 shrink-0 place-items-center rounded-xl '
type Slide={id:number;title:string;subtitle:string;description:string;badge:string;image:string|null}
const fallback:Slide[]=[
  {id:1,title:'Oto Yıkama',subtitle:'Yakınındaki işletmeleri keşfet.',description:'Yakınındaki işletmeleri keşfet.',badge:'Hizmetlerimiz',image:'/discount-backgrounds/3.webp'},
  {id:2,title:'Fırsatları keşfet',subtitle:'Yıkama kampanyalarını incele.',description:'Yıkama kampanyalarını incele.',badge:'Fırsatlar',image:'/discount-backgrounds/2.webp'},
]

function Slider(){
  // null until the answer: the fallback image must not flash before the real slides.
  const [slides,setSlides]=useState<Slide[]|null>(null)
  const [index,setIndex]=useState(0)
  const [paused,pause]=useState(false)
  const start=useRef<number|null>(null)
  const [broken,fail]=useState<string[]>([])
  useEffect(()=>{
    const controller=new AbortController()
    api('/api/home?kind=slides','GET',undefined,'',controller.signal).then(({data})=>{
      if(controller.signal.aborted)return
      setIndex(0);setSlides(Array.isArray(data) && data.length?data:fallback)
    }).catch(()=>{if(!controller.signal.aborted)setSlides(fallback)})
    return ()=>controller.abort()
  },[])
  useEffect(()=>{
    if(paused || !slides || slides.length<2)return
    const timer=setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%slides.length)},5000)
    return ()=>clearInterval(timer)
  },[slides,paused])
  const slide=slides?.[index]
  const image=slide?.image && !broken.includes(slide.image)?slide.image:fallback[0].image!
  // Mobile ServiceTypeSelection.tsx:450-492, 2738-2745: the picture is cut by an oval mask, flat on top and lower on
  // the left; the badge, the title and the text are one absolutely placed column over the cut-out corner, on the right,
  // so they take no row of their own (:494-521, 2666-2679); the page indicator hangs below the box at the bottom right
  // (:523-535, 2795-2807). Phone measures: the app's scale is width/375 (:163), so its gaps are 12 (3.2vw) and the
  // box is 375:260. The panel adds its 56 px top bar and 65 px tab bar, so here the box is 11:7 and the text sits
  // 76 px above the box bottom: the six cards end at 774.8 at 390x844, above the bar (779) and the browser test's
  // limit (788) (scripts/selection.test.cjs, "phone layout"). The same oval cut stays at every breakpoint; from sm only the layout around it changes.
  return <section aria-label="Duyurular" className="relative"
    onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}
    onTouchStart={e=>{start.current=e.touches[0].clientX;pause(true)}}
    onTouchEnd={e=>{
      const dx=e.changedTouches[0].clientX-(start.current ?? e.changedTouches[0].clientX)
      if(Math.abs(dx)>45 && slides)setIndex(i=>(i+slides.length+(dx<0?1:-1))%slides.length)
      start.current=null;pause(false)
    }}>
    <svg aria-hidden="true" className="absolute size-0"><defs><clipPath id="th-slide-oval" clipPathUnits="objectBoundingBox"><path d="M0,0H1V0.615Q0.5,0.654 0,0.923Z"/></clipPath></defs></svg>
    <div className={'relative aspect-[11/7] sm:aspect-[3/2] overflow-hidden'+(slide?'':' grid place-items-center')} style={{clipPath:'url(#th-slide-oval)'}}>
      {slide?<Link href="/firsatlar" aria-label={slide.title||'Duyurular'} className="absolute inset-0">
        <img alt="" className="absolute size-full object-cover" src={image} onError={()=>fail(prev=>[...prev,image])}/>
        <span className="absolute inset-0 bg-gradient-to-t from-[#5A5A5A]/30 to-transparent"/>
      </Link>:<Loader2 className="animate-spin" aria-label="Duyurular yükleniyor"/>}
    </div>
    {slide && <div key={index} className="pointer-events-none absolute inset-x-5 top-[calc(100%-76px)] z-10 flex flex-col items-end gap-1 sm:relative sm:inset-x-auto sm:top-auto sm:-mt-14 sm:pb-12 md:-mt-16">
      <span className="inline-flex max-w-full items-center gap-1 rounded-2xl border-[1.5px] border-[#FBC300] bg-white px-2.5 py-1 text-[9px] font-bold leading-3 tracking-[0.3px] text-[#8A6A00] lg:text-[#FBC300] sm:leading-4 dark:bg-th-bg dark:text-brand-500"><MciStarOutline size={12} aria-hidden="true"/>{slide.badge||'Özel Kampanya'}</span>
      <strong className="max-w-full text-center text-sm lg:text-base font-bold leading-[18px] text-[#5A5A5A] line-clamp-1 break-words sm:line-clamp-2 dark:text-th-fg">{slide.title}</strong>
      <span className="max-w-full text-right text-[11px] font-medium leading-[15px] text-[#7A7A7A] line-clamp-1 break-words sm:line-clamp-2 dark:text-th-fg-sub">{slide.description||slide.subtitle}</span>
    </div>}
    {slides && slides.length>1 && <div className="absolute -bottom-4 right-5 z-10 flex items-center gap-1.5 rounded-full bg-[#5A5A5A]/60 px-2.5 sm:bottom-2 sm:z-auto sm:py-1">
      {slides.map((s,i)=><button key={s.id} className="grid h-6 min-w-6 place-items-center" aria-current={index===i} aria-label={i+1+'. duyuru'} onClick={()=>setIndex(i)}>
        <span className={index===i?'h-1.5 w-5 rounded-full bg-[#FBC300]':'h-1.5 w-1.5 rounded-full bg-white/60'}/>
      </button>)}
    </div>}
  </section>
}

function Results({userId,enabled,query,select}:{userId?:number;enabled:ServiceMode[];query:string;select:(mode:ServiceMode,key?:string)=>void}){
  const {types,washes}=localChoices(query)
  const wash=washes.length>0
  const general=generalEnabled(enabled)
  const [snapshot,set]=useState<{query:string;data:Partial<SelectionData>;failed:boolean}>()
  const [revision,retry]=useState(0)
  const [categories,setCategories]=useState<HomeCategory[]>([])
  useEffect(()=>{
    if(!wash)return
    const controller=new AbortController()
    api('/api/home?kind=categories','GET',undefined,'',controller.signal)
      .then(r=>{if(!controller.signal.aborted)setCategories(homeCategories(r.data,[]))}).catch(()=>{})
    return ()=>controller.abort()
  },[wash])
  useEffect(()=>{
    if(!userId)return
    const controller=new AbortController()
    const session=token()
    set(undefined)
    const timer=setTimeout(async()=>{
      const paths:Partial<Record<keyof SelectionData,string>>={
        visits:'/api/user/appointments',vehicles:'/api/user/vehicles',campaigns:'/api/campaigns?tip=all',
      }
      if(general)paths.directory='/api/home?kind=directory&q='+encodeURIComponent(query)
      if(wash){paths.wash='/api/home?kind=search';paths.rounds='/api/home?kind=rounds'}
      const data:Partial<SelectionData>={}
      let failed=false
      await Promise.all(Object.entries(paths).map(async([key,path])=>{
        try{
          const result=await api(path,'GET',undefined,session,controller.signal)
          if(!Array.isArray(result.data))throw Error()
          Object.assign(data,{[key]:result.data})
        }catch{failed=true}
      }))
      if(!controller.signal.aborted && session===token())set({query,data,failed})
    },300)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,userId,general,wash,revision])
  const current=snapshot?.query===query?snapshot:null
  const results=personalResults(query,userId||0,enabled,current?.data||{})
  const groups=[['SERVİSLER',results.services],['RANDEVULARIM',results.appointments],['ARAÇLARIM',results.vehicles],['KAMPANYALAR',results.offers]] as const
  const busy=!!userId&&!current
  const rowClass='flex min-h-14 w-full items-center gap-3 px-2 py-2 text-left rounded-xl hover:bg-th-fg/5 max-lg:text-sm max-lg:font-semibold'
  return <section aria-label="Hizmet arama sonuçları" className="md:col-span-2 space-y-3 rounded-[20px] border border-th-border/20 bg-white p-2 py-3 shadow-[0_10px_20px_rgba(90,90,90,0.12)] dark:bg-th-bg max-lg:border-transparent dark:max-lg:border-th-border/30 max-lg:[&_h2]:px-2 max-lg:[&_h2]:py-2 max-lg:[&_h2]:text-xs max-lg:[&_h2]:font-semibold max-lg:[&_h2]:tracking-[0.5px] max-lg:[&_h2]:text-th-fg-sub lg:rounded-2xl lg:bg-transparent lg:p-5 lg:shadow-none dark:lg:bg-transparent">
    {!!types.length&&<div><h2 className="font-bold">HİZMET TİPLERİ</h2>
      {types.map(type=>{
        const {icon:Icon,tone,tile}=icons[type]
        return <button key={type} className={rowClass} onClick={()=>select(type)}>
          <span className={seat+tone+' '+tile}><Icon size={18} aria-hidden/></span>{serviceNames[type]}
          <span className="ml-auto text-xs font-normal lg:text-base">{enabled.includes(type)?'Açık':'Yakında'}</span><MciChevronRight size={20} className="text-[#8A8A8A]" aria-hidden/>
        </button>
      })}
    </div>}
    {!!washes.length&&<div><h2 className="font-bold">OTO YIKAMA HİZMETLERİ</h2>
      {washes.map(([key,label])=>{
        const icon=categories.find(c=>c.key===key)?.icon
        return <button key={key} className={rowClass} onClick={()=>select('car_wash',key)}>
          {icon?<img alt="" src={icon} className="size-10 rounded-xl object-cover"/>:<span className={seat+'bg-[#00D4AA]/[0.08] text-[#00D4AA]'}><MciSprayBottle size={18} aria-hidden/></span>}{label}
          {!enabled.includes('car_wash') && <span className="rounded-full bg-[#FBC300] px-2 py-0.5 text-[10px] font-bold text-mobile-text">Yakında</span>}<MciChevronRight className="ml-auto text-[#8A8A8A]" size={20} aria-hidden/>
        </button>
      })}
    </div>}
    {groups.map(([title,rows])=>!!rows.length&&<div key={title}>
      <h2 className="font-bold">{title}</h2>
      {rows.map(row=>{
        const {icon:Icon,tone}=rowIcons[title]
        return <Link key={row.id} className={rowClass} href={row.href} prefetch={false}>
        {row.image ? <img alt="" className="size-10 rounded-xl object-cover" src={row.image}/> : <span className={seat+tone}><Icon size={18} aria-hidden/></span>}
        <span className="min-w-0"><strong className="block truncate max-lg:font-semibold">{row.title}</strong><span className="text-xs font-normal lg:text-base text-th-fg-sub">{row.subtitle}</span></span>
        <MciChevronRight className="ml-auto shrink-0 text-[#8A8A8A]" size={20} aria-hidden/>
      </Link>})}
    </div>)}
    {busy?<Loader label="Aranıyor..." className="flex justify-center" />:current?.failed?<p role="alert">Bazı sonuçlar yüklenemedi. <button className="min-h-11 lg:min-h-12 underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>
      : !types.length&&!washes.length&&!groups.some(([,rows])=>rows.length>0)&&<p role="status" className="max-lg:py-8 max-lg:text-center max-lg:text-sm max-lg:font-medium max-lg:text-th-fg-sub"><MciMagnifyClose size={48} className="mx-auto mb-4 text-[#8A8A8A] lg:hidden" aria-hidden/>&quot;{query}&quot; için sonuç bulunamadı</p>}
  </section>
}

function Selection({userId}:{userId?:number}){
  const router=useRouter()
  const {enabled,choose,refresh}=useServiceMode(userId || 0)
  const [query,search]=useState('')
  const [waiting,show]=useState<ServiceMode>()
  const [message,notice]=useState('')
  // The chat mounts on the first open and stays mounted; closing only hides it.
  const [chatMounted,mountChat]=useState(false)
  const [chatOpen,setChatOpen]=useState(false)
  const [moving,start]=useState(false)
  const navigation=useRef<AbortController|null>(null)
  useEffect(()=>()=>navigation.current?.abort(),[])
  async function select(mode:ServiceMode, key?:string) {
    if(!enabled || navigation.current)return
    const controller=new AbortController()
    navigation.current=controller
    const session=token()
    notice('')
    let modes:ServiceMode[]
    try {
      modes=await refresh(controller.signal)
    } catch {
      if(controller.signal.aborted)return
      const fallback=outageModes(mode,enabled)
      if(!fallback){
        // Mobile ServiceTypeSelection.tsx:1697-1704: a type shown as closed opens the waiting list from the flags on
        // screen; the save needs no fresh flags. A type shown as open keeps the outage notice.
        if(!enabled.includes(mode)){show(mode);return}
        notice('Hizmet durumu doğrulanamadı. Lütfen tekrar deneyin.');return
      }
      modes=fallback
    } finally {
      navigation.current=null
    }
    if(controller.signal.aborted || session!==token())return
    const href=serviceDestination(mode,modes,key)
    if(!href){show(mode);return}
    const failed=choose(mode,modes)
    if(failed){notice(failed);return}
    navigation.current=controller
    start(true)
    // A category opens the filtered list directly; an owner never reaches this grid (D5 redirect above).
    router.replace(href)
  }
  return <PanelPage variant="grid" columns={2} className="space-y-3 pt-4">
    <header className="md:col-span-2 rounded-3xl bg-gradient-to-r from-[#FFD32E] to-[#FBC300] p-4 md:p-5 text-[#5A5A5A] lg:text-mobile-text">
      <div className="flex items-end gap-2.5">
        {/* lg ve üzerindeki ekranlarda logo sol rayda görünür. */}
        <img alt="" src="/brand-logo.png" className="lg:hidden h-10 w-auto shrink-0 self-center"/>
        <div className="min-w-0 flex-1">
          <p className="text-sm lg:text-base font-medium">Merhaba 👋</p>
          {/* Telefonda tek satır: 360 px'te 13 px, 390 px'te 15 px, geniş ekranda 24 px. */}
          <h1 className="font-display text-[clamp(13px,calc(6.67vw-11px),24px)] leading-7 md:leading-8 font-extrabold">Hangi hizmeti arıyorsunuz?</h1>
        </div>
        <div className="relative shrink-0">
          {/* Mobildeki gibi düğmenin üstünde durur, bandın yüksekliğine katılmaz. */}
          {!chatMounted && <span className="pointer-events-none absolute bottom-full right-0 mb-1 whitespace-nowrap rounded-xl border-[1.5px] border-[#FBC300] bg-white px-3 py-1 text-[11px] leading-4 font-semibold shadow-sm">Nasıl yardımcı olabilirim?</span>}
          <button type="button" aria-label="Asistan" onClick={()=>{mountChat(true);setChatOpen(true)}} className="grid size-11 place-items-center rounded-xl lg:bg-white/90 lg:shadow-sm focus-visible:ring-2 focus-visible:ring-slate-950"><img alt="" src="/testbott.webp" className="size-14 max-w-none lg:hidden"/><MciRobotHappyOutline size={24} className="hidden lg:block" aria-hidden/></button>
        </div>
      </div>
    </header>
    <div className="md:col-span-2 flex items-center gap-2.5 lg:gap-2 rounded-[14px] lg:rounded-2xl border border-[#5A5A5A]/[0.08] bg-white px-3.5 shadow-[0_3px_8px_rgba(90,90,90,0.06)] dark:border-th-border/25 dark:bg-th-bg lg:border-th-border/25 lg:bg-th-bg lg:px-3 lg:shadow-sm focus-within:ring-2 focus-within:ring-amber-400">
      <MciCarWrench className="shrink-0 size-[26px] text-[#FBC300] lg:size-5 lg:text-th-fg" aria-hidden/>
      <input type="search" aria-label="Hizmet ara" autoComplete="off" maxLength={100} value={query} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if(e.key==='Escape')search('')}} placeholder="Hizmet, Servis veya Kampanya Ara..." className="bg-transparent min-w-0 flex-1 min-h-12 text-[13px] font-medium lg:text-base lg:font-normal outline-none [&::-webkit-search-cancel-button]:hidden"/>
      {!!query&&<button aria-label="Aramayı temizle" className="grid size-11 place-items-center" onClick={()=>search('')}><MciCloseCircle size={20} className="text-[#9CA3AF]" aria-hidden/></button>}
    </div>
    {message && <p role="alert" className="md:col-span-2">{message}</p>}
    {!enabled || moving?<p className="md:col-span-2 flex items-center gap-2" role="status">{moving?<Loader size="small" label="Hizmet açılıyor…" status={false} />:<Loader size="small" label="Hizmetler yükleniyor…" status={false} />}</p>:
      query.trim()?<Results userId={userId} enabled={enabled} query={query.trim()} select={select}/>:<>
        <Slider/>
        {/* mobile ServiceTypeSelection.tsx:2161-2166, 2829-2833: typeback.png behind the slider and the grid at 10 %; here behind
            this section alone (E38-5). isolate keeps -z-10 above the page and below the cards; -inset-4 never passes the page's px-4. */}
        <section aria-label="Hizmetlerimiz" className="relative isolate">
          <span aria-hidden className="pointer-events-none absolute -inset-4 -z-10 bg-[url('/typeback.webp')] bg-[length:512px] opacity-10" />
          {/* mobile :715-726: paddingTop 10, title scaleFont(17) = 18 px, marginBottom 12; the phone takes them scaled (vw). */}
          <div className="flex justify-between items-center mb-[3.2vw] pt-[2.667vw] sm:mb-4 sm:pt-0">
            <h2 className="border-l-4 border-[#FBC300] pl-2 font-bold text-[18px] leading-6 sm:text-xl">Hizmetlerimiz</h2>
            <span className="inline-flex items-center gap-[5px] rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-[9px] py-[3px] text-[9.5px] font-bold leading-[14px] tracking-[0.6px] text-[#5F6C80] dark:border-th-border/30 dark:bg-th-fg/5 dark:text-th-fg-sub lg:rounded-full lg:border-0 lg:bg-amber-400/20 lg:px-3 lg:py-1 lg:text-sm lg:font-semibold lg:tracking-normal lg:text-th-fg dark:lg:bg-amber-400/20 dark:lg:text-th-fg"><span aria-hidden className="size-[5px] rounded-full bg-[#FBC300] lg:hidden"/>KEŞFET</span>
          </div>
          {/* mobile :544-549, 769-773, 854-856, 932-935: card 76 scaled (20.267vw), gaps 6 and 12 scaled; the big card
              spans two rows plus the gap, so the right column equals it. Smaller inner measures: :786-792 padding 14,
              gap 8; :822-852 icon 54, title 16, text 11; :863-877, 917-930 icon 34, gap 4, label. */}
          <div className="grid grid-cols-3 gap-x-[1.6vw] gap-y-[3.2vw] sm:gap-4">
            {serviceModes.map(mode=>{
              const {icon:Icon,tone,tile}=icons[mode],main=mode==='car_wash',active=enabled.includes(mode)
              return <button type="button" key={mode} aria-label={serviceNames[mode]+(active?' · Aktif':' · Yakında')}
                className={'relative rounded-2xl border border-th-border/15 flex flex-col min-w-0 items-center justify-center p-2 shadow-sm transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-amber-500 '+
                  (main?'col-span-2 row-span-2 gap-2 lg:!items-start text-center lg:text-left max-lg:!rounded-[20px] max-lg:!border-transparent max-lg:!text-[#5A5A5A] max-lg:!shadow-[0_6px_14px_rgba(245,166,35,0.25)] bg-gradient-to-br from-[#ffdb65] via-[#FBC300] to-[#FBC300] text-mobile-text !p-3.5 sm:!p-5':'gap-1 sm:gap-2 min-h-[20.267vw] sm:min-h-28 bg-th-bg'+' max-lg:!border-[#5A5A5A]/[0.04] max-lg:!bg-white max-lg:!shadow-[0_5px_14px_rgba(90,90,90,0.08)] dark:max-lg:!border-th-border/20 dark:max-lg:!bg-th-bg')}
                onClick={()=>select(mode)}>
                {main && <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px] lg:hidden"><MciCarWash size={100} className="absolute -bottom-2.5 -right-[15px] text-white/[0.13]"/></span>}
                <span className={'relative grid items-center '+(main?'size-[54px] lg:size-14 max-lg:justify-items-center max-lg:rounded-2xl max-lg:bg-white/[0.92] max-lg:shadow-[0_3px_8px_rgba(90,90,90,0.12)]':'size-9 sm:size-10 justify-items-center rounded-[11px] lg:!bg-transparent '+tile)}>
                  <Icon aria-hidden className={main?'size-[34px] text-[#FBC300] lg:size-11 lg:text-mobile-text':'size-[22px] lg:size-7 '+tone}/>
                </span>
                <strong className={main?'relative text-[17px] leading-5 sm:text-2xl font-extrabold':'text-[10px] leading-[14px] sm:text-sm lg:text-base'}>{serviceNames[mode]}</strong>
                {main&&<span className="relative max-lg:-mt-1 max-lg:font-medium text-[11px] leading-[13px] sm:text-sm lg:text-base">Premium Parlaklık</span>}
                {active && main && <span className="absolute right-2.5 top-2.5 grid size-[26px] place-items-center rounded-full bg-white text-[#22C55E] shadow-[0_2px_4px_rgba(90,90,90,0.12)] lg:right-4 lg:top-4 lg:size-6 lg:text-green-700 lg:shadow-none"><MciCheckBold size={14} aria-hidden/></span>}
                {!active?<span className="absolute -top-[7px] rounded-lg px-2 py-0.5 bg-[#FBC300] text-[#5A5A5A] font-bold text-[9px] leading-3 tracking-[0.5px] lg:-top-2 lg:rounded-full lg:text-[10px] lg:leading-[inherit] lg:tracking-normal lg:text-mobile-text">Yakında</span>:
                  main?<span className="relative rounded-xl bg-white/80 px-3 py-[5px] text-[10px] font-extrabold leading-[13px] tracking-[0.5px] text-green-800 lg:rounded-full lg:py-1 lg:text-sm lg:font-bold lg:tracking-normal lg:text-inherit inline-flex gap-[5px] lg:gap-2 items-center"><span className="size-1.5 lg:size-2 rounded-full bg-[#22C55E] lg:bg-green-700 max-lg:motion-safe:animate-pulse"/>AKTİF</span>:
                    <MciArrowRight className="absolute right-2 top-2" size={15} aria-hidden/>}
              </button>
            })}
          </div>
        </section>
      </>}
    {waiting&&<ServiceWaitlist key={waiting} mode={waiting} userId={userId} close={()=>show(undefined)}/>}
    {chatMounted&&<div hidden={!chatOpen}><Modal title="TamirHanem Asistan" onClose={()=>setChatOpen(false)}><AssistantChat compact onLogin={()=>setChatOpen(false)}/></Modal></div>}
  </PanelPage>
}

export default function ServiceSelectionPage(){
  const {account,checking,error,retryAccount}=useAccount()
  const router=useRouter()
  // D5: an owner never sees the service grid; the existing line stays on screen until the page changes.
  const owner=!!account?.service
  useEffect(()=>{if(owner)router.replace('/isletmem')},[owner,router])
  if(checking || owner)return <Loader label="Hesap kontrol ediliyor…" className="flex justify-center p-6" />
  if(error)return <p role="alert" className="p-6">{error} <button className={mobileButton + ' lg:min-h-12 lg:px-5 lg:text-base'} onClick={retryAccount}>Tekrar dene</button></p>
  return <Selection key={account?.id || 'guest'} userId={account?.id}/>
}
