'use client'
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Bot, CarFront, Check, ChevronRight, Droplets, Grid2X2, Loader2, Search, ShieldCheck, Truck, Wrench, X } from 'lucide-react'
import { api, mobileButton, token, useAccount } from '@/lib/mobil'
import { serviceDestination, serviceModes, type ServiceMode } from '@/lib/serviceMode'
import { generalEnabled, localChoices, personalResults, serviceNames, type SelectionData } from '@/lib/serviceSelection'
import { outageModes, useServiceMode } from '@/components/ServiceMode'
import { ServiceWaitlist } from '@/components/ServiceWaitlist'
import { Modal } from '../oto-yikama/HomeCards'
import AssistantChat from '@/components/AssistantChat'
import { homeCategories, type HomeCategory } from '@/lib/homeRules'
import PanelPage from '@/components/panel/PanelPage'

const icons={car_wash:Droplets,industrial:Wrench,roadside:Truck,car_rental:CarFront,insurance:ShieldCheck,all:Grid2X2}
const colors={car_wash:'#854d0e',industrial:'#2563eb',roadside:'#dc2626',car_rental:'#7c3aed',insurance:'#b45309',all:'#0f766e'}
type Slide={id:number;title:string;subtitle:string;badge:string;image:string|null}
const fallback:Slide[]=[
  {id:1,title:'Oto Yıkama',subtitle:'Yakınındaki işletmeleri keşfet.',badge:'Hizmetlerimiz',image:'/discount-backgrounds/3.webp'},
  {id:2,title:'Fırsatları keşfet',subtitle:'Yıkama kampanyalarını incele.',badge:'Fırsatlar',image:'/discount-backgrounds/2.webp'},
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
  return <section aria-label="Duyurular" className={'relative overflow-hidden rounded-3xl bg-slate-900 text-white min-h-36 md:min-h-96'+(slide?'':' grid place-items-center')}
    onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}
    onTouchStart={e=>{start.current=e.touches[0].clientX;pause(true)}}
    onTouchEnd={e=>{
      const dx=e.changedTouches[0].clientX-(start.current ?? e.changedTouches[0].clientX)
      if(Math.abs(dx)>45 && slides)setIndex(i=>(i+slides.length+(dx<0?1:-1))%slides.length)
      start.current=null;pause(false)
    }}>
    {slide?<Link href="/firsatlar" className="relative flex flex-col justify-end items-start min-h-36 md:min-h-96 px-5 pt-4 pb-10">
      <img alt="" className="absolute size-full inset-0 object-cover" src={image} onError={()=>fail(prev=>[...prev,image])}/>
      <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/15"/>
      <span className="relative bg-[#FFC507] text-slate-950 rounded-lg py-1 px-2 text-xs font-bold">{slide.badge}</span>
      <strong className="relative text-xl md:text-2xl font-bold mt-2 line-clamp-2 break-words">{slide.title}</strong>
      <span className="relative text-sm line-clamp-2">{slide.subtitle}</span>
    </Link>:<Loader2 className="animate-spin" aria-label="Duyurular yükleniyor"/>}
    {slides && slides.length>1 && <div className="absolute bottom-0 inset-x-0 flex justify-center">
      {slides.map((s,i)=><button key={s.id} className="size-10 grid place-items-center" aria-current={index===i} aria-label={i+1+'. duyuru'} onClick={()=>setIndex(i)}>
        <span className={index===i?'rounded-full bg-[#FFC507] w-5 h-2':'rounded-full bg-white/70 size-2'}/>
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
  const rowClass='flex min-h-14 w-full items-center gap-3 px-2 py-2 text-left rounded-xl hover:bg-th-fg/5'
  return <section aria-label="Hizmet arama sonuçları" className="md:col-span-2 space-y-3 rounded-2xl border border-th-border/20 p-4">
    {!!types.length&&<div><h2 className="font-bold">HİZMET TİPLERİ</h2>
      {types.map(type=>{
        const Icon=icons[type]
        return <button key={type} className={rowClass} onClick={()=>select(type)}>
          <Icon color={colors[type]}/>{serviceNames[type]}
          <span className="ml-auto text-sm">{enabled.includes(type)?'Açık':'Yakında'}</span><ChevronRight size={18}/>
        </button>
      })}
    </div>}
    {!!washes.length&&<div><h2 className="font-bold">OTO YIKAMA HİZMETLERİ</h2>
      {washes.map(([key,label])=>{
        const icon=categories.find(c=>c.key===key)?.icon
        return <button key={key} className={rowClass} onClick={()=>select('car_wash',key)}>
          {icon?<img alt="" src={icon} className="size-9 rounded-lg object-cover"/>:<Droplets/>}{label}
          {!enabled.includes('car_wash') && <span className="rounded-full bg-[#FFC507] px-2 py-0.5 text-[10px] font-bold text-slate-950">Yakında</span>}<ChevronRight className="ml-auto" size={18}/>
        </button>
      })}
    </div>}
    {groups.map(([title,rows])=>!!rows.length&&<div key={title}>
      <h2 className="font-bold">{title}</h2>
      {rows.map(row=><Link key={row.id} className={rowClass} href={row.href} prefetch={false}>
        {row.image && <img alt="" className="size-9 rounded-lg object-cover" src={row.image}/>}
        <span className="min-w-0"><strong className="block truncate">{row.title}</strong><span className="text-sm text-th-fg-sub">{row.subtitle}</span></span>
        <ChevronRight className="ml-auto shrink-0" size={18}/>
      </Link>)}
    </div>)}
    {busy?<p role="status">Aranıyor...</p>:current?.failed?<p role="alert">Bazı sonuçlar yüklenemedi. <button className="min-h-11 underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>
      : !types.length&&!washes.length&&!groups.some(([,rows])=>rows.length>0)&&<p role="status">&quot;{query}&quot; için sonuç bulunamadı</p>}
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
      if(!fallback){notice('Hizmet durumu doğrulanamadı. Lütfen tekrar deneyin.');return}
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
  return <PanelPage variant="grid" columns={2} className="space-y-4 pt-4">
    <header className="md:col-span-2 rounded-3xl bg-gradient-to-r from-[#FFD32E] to-[#FFC507] p-4 md:p-5 text-slate-950">
      <div className="flex items-end gap-2.5">
        {/* lg ve üzerindeki ekranlarda logo sol rayda görünür. */}
        <img alt="" src="/brand-logo.png" className="lg:hidden h-10 w-auto shrink-0 self-center"/>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Merhaba 👋</p>
          {/* Telefonda tek satır: 360 px'te 13 px, 390 px'te 15 px, geniş ekranda 24 px. */}
          <h1 className="font-display text-[clamp(13px,calc(6.67vw-11px),24px)] leading-7 md:leading-8 font-extrabold">Hangi hizmeti arıyorsunuz?</h1>
        </div>
        <div className="relative shrink-0">
          {/* Mobildeki gibi düğmenin üstünde durur, bandın yüksekliğine katılmaz. */}
          {!chatMounted && <span className="pointer-events-none absolute bottom-full right-0 mb-1 whitespace-nowrap rounded-xl border-[1.5px] border-[#FFC507] bg-white px-3 py-1 text-[11px] leading-4 font-semibold shadow-sm">Nasıl yardımcı olabilirim?</span>}
          <button type="button" aria-label="Asistan" onClick={()=>{mountChat(true);setChatOpen(true)}} className="grid size-11 place-items-center rounded-xl bg-white/90 shadow-sm focus-visible:ring-2 focus-visible:ring-slate-950"><Bot size={22}/></button>
        </div>
      </div>
    </header>
    <div className="md:col-span-2 flex items-center gap-2 rounded-2xl border border-th-border/25 bg-th-bg px-3 shadow-sm focus-within:ring-2 focus-within:ring-amber-400">
      <Search className="shrink-0" size={20}/>
      <input type="search" aria-label="Hizmet ara" autoComplete="off" maxLength={100} value={query} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if(e.key==='Escape')search('')}} placeholder="Hizmet, Servis veya Kampanya Ara..." className="bg-transparent min-w-0 flex-1 min-h-12 text-sm outline-none [&::-webkit-search-cancel-button]:hidden"/>
      {!!query&&<button aria-label="Aramayı temizle" className="grid size-11 place-items-center" onClick={()=>search('')}><X size={18}/></button>}
    </div>
    {message && <p role="alert" className="md:col-span-2">{message}</p>}
    {!enabled || moving?<p className="md:col-span-2 flex items-center gap-2" role="status"><Loader2 className="animate-spin"/>{moving?'Hizmet açılıyor…':'Hizmetler yükleniyor…'}</p>:
      query.trim()?<Results userId={userId} enabled={enabled} query={query.trim()} select={select}/>:<>
        <Slider/>
        <section aria-label="Hizmetlerimiz">
          <div className="flex justify-between items-center mb-4">
            <h2 className="border-l-4 border-[#FFC507] pl-2 font-bold text-xl">Hizmetlerimiz</h2>
            <span className="text-xs font-semibold rounded-full bg-amber-400/20 px-3 py-1">KEŞFET</span>
          </div>
          <div className="grid grid-cols-3 gap-x-2 gap-y-4 sm:gap-4">
            {serviceModes.map(mode=>{
              const Icon=icons[mode],main=mode==='car_wash',active=enabled.includes(mode)
              return <button type="button" key={mode} aria-label={serviceNames[mode]+(active?' · Aktif':' · Yakında')}
                className={'relative rounded-2xl border border-th-border/15 flex flex-col gap-2 min-w-0 items-center justify-center p-2 shadow-sm transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-amber-500 '+
                  (main?'col-span-2 row-span-2 !items-start text-left bg-gradient-to-br from-[#ffdb65] via-[#ffc507] to-[#f6a826] text-slate-950 !p-5':'min-h-24 sm:min-h-28 bg-th-bg')}
                onClick={()=>select(mode)}>
                <span className={'grid place-items-center rounded-xl '+(main?'size-14 bg-white/90':'size-10')}
                  style={{color:colors[mode],backgroundColor:main?undefined:colors[mode]+'1a'}}>
                  <Icon size={main?32:23}/>
                </span>
                <strong className={main?'text-xl sm:text-2xl font-extrabold':'text-xs sm:text-sm'}>{serviceNames[mode]}</strong>
                {main&&<span className="text-sm">Premium Parlaklık</span>}
                {active && main && <Check className="absolute top-4 right-4 bg-white rounded-full p-1 text-green-700"/>}
                {!active?<span className="absolute -top-2 rounded-full px-2 py-0.5 bg-[#FFC507] text-slate-950 font-bold text-[10px]">Yakında</span>:
                  main?<span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold inline-flex gap-2 items-center"><span className="size-2 rounded-full bg-green-700"/>AKTİF</span>:
                    <ArrowRight className="absolute right-2 top-2" size={15}/>}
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
  if(checking || owner)return <p role="status" className="p-6">Hesap kontrol ediliyor…</p>
  if(error)return <p role="alert" className="p-6">{error} <button className={mobileButton} onClick={retryAccount}>Tekrar dene</button></p>
  return <Selection key={account?.id || 'guest'} userId={account?.id}/>
}
