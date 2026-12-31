'use client'
/* eslint-disable @next/next/no-img-element */
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { List, Pause, Play } from '@/components/icons'
import { MciArrowRight, MciClock, MciClose, MciFlash, MciGift, MciInformationOutline, MciMedal, MciStore, MciTag } from '@/components/icons/mobil'
import { useHomePanel } from '@/components/layout/useHomePanel'
import { api, token } from '@/lib/mobil'
import { useCampaignGate } from '@/lib/useCampaignGate'
import { campaignContext, campaignEligibility, displayRounds, discountText, formatMoney, happyWindow, serviceNames, type CampaignContext, type Round } from '@/lib/homeRules'
import { HOLD_MS, STORY_MS, storyAge, storyBooking, storyGesture, storyText, type Story } from '@/lib/campaignStories'
import { pendingSummary } from '@/lib/wash'
import type { RoundCampaign, RoundData } from './HomeCards'
import { Loader } from '@/components/shared/Loader'
import styles from './FlashStories.module.css'

const icons = {first_wash:MciGift,loyalty:MciMedal,happy_hours:MciClock,vip_package:MciTag}
const colors = {first_wash:['#FF6B6B','#FF8E53'],loyalty:['#667eea','#764ba2'],happy_hours:['#11998e','#38ef7d'],vip_package:['#F093FB','#F5576C']}
type Props = {rounds:RoundData[]; ctx:CampaignContext|null}
const MAX_CARDS=6
type Card={round:Round; campaigns:RoundCampaign[]; cover:string|null; service:string}
function cardsOf(round:Round,data?:RoundData):Card[] {
  const byService=new Map<number,RoundCampaign[]>()
  for (const c of data?.campaigns || []) {const key=c.service?.id ?? 0; byService.set(key,[...(byService.get(key) || []),c])}
  const cards=[...byService.values()].map(campaigns=>({round,campaigns,cover:campaigns.find(c=>c.service?.image)?.service?.image || null,service:campaigns[0]?.service?.name || ''}))
  return cards.length ? cards : [{round,campaigns:[],cover:null,service:''}]
}
const paletteOf=(type:string,data?:RoundData):[string,string]=>data?.gradientColors || colors[type as keyof typeof colors] as [string,string] || colors.first_wash
const vars=(palette:[string,string])=>({'--c1':palette[0],'--c2':palette[1]} as CSSProperties)

function RoundFace({data,type,label,count}:{data?:RoundData;type:string;label:string;count:number}) {
  const kind=type as keyof typeof icons
  const Icon=icons[kind] || MciTag
  const palette=data?.gradientColors || colors[kind] || colors.first_wash
  const [failed,fail]=useState<string[]>([])
  const photos=new Map<number,string>()
  for (const {service} of data?.campaigns || []) {
    if (service?.image && !failed.includes(service.image)) photos.set(service.id,service.image)
    if (photos.size===3) break
  }
  return <span aria-hidden className={styles.ring}>
    <span className={styles.border} style={{background:'linear-gradient(45deg,'+palette.join(',')+','+palette[0]+')'}}/>
    <span className={styles.face}>
      {!photos.size ? <><Icon size={20}/>{label}</> : <>
        {Array.from(photos,([id,url])=><img key={id} alt="" src={url} referrerPolicy="no-referrer"
          className={photos.size===1?styles.single:styles.avatar} onError={()=>fail(previous=>[...previous,url])}/>)}
        {photos.size>1 && <span className={styles.extra}>+{count>3?count-3:count}</span>}
      </>}
    </span>
    {count>0 && <strong className={styles.count}>{count}</strong>}
  </span>
}

export default function FlashStories({rounds,ctx}:Props) {
  const [stories,setStories]=useState<Story[]>([])
  const [start,setStart]=useState(0)
  const [busy,setBusy]=useState('')
  const [notice,setNotice]=useState('')
  const active=useRef<AbortController|null>(null)
  const close=useCallback(()=>setStories([]),[])
  const shown=displayRounds(rounds)
  const split=shown.map(r=>({r,data:rounds.find(item=>item.type===r.type),cards:cardsOf(r,rounds.find(item=>item.type===r.type))}))
  const extra=[...split.filter(s=>s.r.type==='vip_package'),...split.filter(s=>s.r.type!=='vip_package')]
    .flatMap(s=>s.cards.slice(1).map(card=>({...card,data:s.data}))).slice(0,Math.max(0,MAX_CARDS-shown.length))
  useEffect(()=>{
    let session=token()
    function reset() {
      if (session===token()) return
      session=token()
      active.current?.abort()
      active.current=null
      setBusy('')
      setNotice('')
      close()
    }
    window.addEventListener('th-auth',reset)
    window.addEventListener('storage',reset)
    return ()=>{
      window.removeEventListener('th-auth',reset)
      window.removeEventListener('storage',reset)
      active.current?.abort()
      active.current=null
    }
  },[close])
  async function press(type:string, campaignId?:number) {
    // Strapi increments all returned views on this GET. Never prefetch or auto-retry.
    if (active.current || stories.length) return
    const session=token()
    const controller=new AbortController()
    active.current=controller
    setBusy(type)
    setNotice('')
    try {
      const {data}=await api('/api/home?kind=round&type='+type,'GET',undefined,session,controller.signal)
      if (controller.signal.aborted || token()!==session) return
      if (!Array.isArray(data)) throw Error()
      if (data.length) {setStart(Math.max(0,data.findIndex((s:Story)=>s.id===campaignId)));setStories(data)}
      else setNotice('Bu kategoride henüz kampanya yok.')
    } catch {
      if (!controller.signal.aborted && token()===session) setNotice('Kampanyalar yüklenemedi. Tekrar denemek için kategoriye dokunun.')
    } finally {
      if (active.current===controller) {active.current=null;setBusy('')}
    }
  }
  return <section className="section-container mb-[22px] lg:mb-10" aria-label="Flaş İndirimler">
    <h2 className="flex items-center gap-2 text-[17px] lg:text-lg font-display font-bold text-th-fg mb-2.5 lg:mb-3"><MciFlash size={20} className="text-[#FFB800]" aria-hidden/>Flaş İndirimler</h2>
    <div className={styles.rounds}>
      {split.map(({r,data,cards})=>
        <Fragment key={r.id}>
          <button type="button" className={styles.round} aria-label={r.subtitle} aria-haspopup="dialog" disabled={!!busy}
            aria-busy={busy===r.type} onClick={()=>press(r.type)}>
            <RoundFace type={r.type} label={r.label} count={r.campaignCount} data={data}/>
            <span>{r.subtitle}</span>
          </button>
          <button type="button" className={styles.card} style={vars(paletteOf(r.type,data))} aria-label={r.subtitle} aria-haspopup="dialog" disabled={!!busy}
            aria-busy={busy===r.type} onClick={()=>press(r.type,cards[0].campaigns[0]?.id)}><CardFace card={cards[0]}/></button>
        </Fragment>)}
      {extra.map(({data,...card})=>
        <button type="button" key={card.round.id+'-'+card.campaigns[0].id} className={styles.card} style={vars(paletteOf(card.round.type,data))}
          aria-label={card.service+' '+card.round.subtitle} aria-haspopup="dialog" disabled={!!busy}
          aria-busy={busy===card.round.type} onClick={()=>press(card.round.type,card.campaigns[0].id)}><CardFace card={card}/></button>)}
    </div>
    {(busy || notice) && <p role="status" className="text-sm text-th-fg-sub">{busy?<Loader size="small" label="Kampanyalar yükleniyor…" status={false} />:notice}</p>}
    {!!stories.length && <Viewer stories={stories} ctx={ctx} close={close} start={start}/>}
  </section>
}

function CardFace({card}:{card:Card}) {
  const [failed,fail]=useState(false)
  const Icon=icons[card.round.type as keyof typeof icons] || MciTag
  const cover=failed ? null : card.cover
  return <>
    {cover && <img alt="" src={cover} referrerPolicy="no-referrer" className={styles.cover} onError={()=>fail(true)}/>}
    {cover && <span className={styles.tint}/>}
    <span className={styles.head}>
      <span className={styles.pill}>{card.round.label}</span>
      <strong>{card.round.subtitle}</strong>
      {card.service && <small>{card.service}</small>}
    </span>
    {!cover && <Icon size={56} className={styles.glyph}/>}
    {card.campaigns.length>1 && <strong className={styles.badge}>{card.campaigns.length}</strong>}
  </>
}

function Artwork({story}:{story:Story}) {
  const [failed,fail]=useState(false)
  const url=story.background || story.image
  const text=storyText(story)
  const Icon=icons[story.campaignType as keyof typeof icons] || MciTag
  const vehicle=story.prices?.vehicle
  return <div className={styles.artwork} style={{background:'linear-gradient(155deg,'+story.gradient.join(',')+')'}}>
    {url && !failed && <img alt="" src={url} draggable={false} referrerPolicy="no-referrer" className={styles.cover} onError={()=>fail(true)}/>}
    {story.background ? <div className={styles.content}>
      <div className={styles.saving}><span>İNDİRİM</span><strong>{text.discount}</strong></div>
      <div className={styles.hero}>
        <span className={styles.badge}><Icon size={16}/>{text.badge}</span>
        <h3>{story.title}</h3>
        {story.description && <p>{story.description}</p>}
        <div className={styles.description}><MciInformationOutline size={16}/><span>{text.description}</span></div>
      </div>
      <div className={styles.bottom}>
        {!!text.services.length && <div className={styles.tags}>
          {text.services.slice(0,3).map((name,i)=><span key={i}>{name}</span>)}
          {text.services.length>3 && <span>+{text.services.length-3}</span>}
        </div>}
        <div className={styles.price}>
          <span>{text.priceLabel}{vehicle && ' · '+({otomobil:'Otomobil',suv:'SUV',minibus:'Minibüs',pickup:'Pickup'}[vehicle])}</span>
          {story.prices ? <div><s>{formatMoney(story.prices.original)}</s><strong>{formatMoney(story.prices.discounted)}</strong><small>KDV Dahil</small></div>
            : <div><strong>{text.discount}</strong> İNDİRİM</div>}
        </div>
      </div>
    </div> : (!url || failed) && <div className={styles.fallback}>
      <Icon size={120}/><h3>{story.title}</h3><strong>{text.fallback}</strong>
    </div>}
  </div>
}

type ViewerProps={stories:Story[];ctx:CampaignContext|null;close:()=>void;start:number}
function Viewer({stories,ctx,close,start}:ViewerProps) {
  const {ref,leaving,dismiss}=useHomePanel(close)
  const [session]=useState(token)
  const [index,setIndex]=useState(start)
  const [paused,pause]=useState(false)
  const [held,hold]=useState(false)
  const [hidden,hide]=useState(false)
  const [listing,list]=useState(false)
  const [drag,move]=useState(0)
  const [now,tick]=useState(Date.now)
  const listButton=useRef<HTMLButtonElement>(null)
  const [checks,setChecks]=useState<{ctx:CampaignContext|null; status:CampaignContext; pending:Set<number>}|null>()
  const [retry,refresh]=useState(0)
  const [logoError,setLogoError]=useState('')
  const clicked=useRef(false)
  const gesture=useRef<{pointer:number;start:number;x:number;y:number;timer:number}|null>(null)
  const story=stories[index]
  const text=storyText(story)
  const gate=useCampaignGate()
  // The server's refusal of this story's campaign (src/lib/useCampaignGate.ts); another story has its own answer.
  const refusal=gate.refusal?.id===story.id ? gate.refusal.reason : null
  // The story waits while the server is asked, so the answer is shown on the story that was clicked.
  const stopped=paused || held || hidden || listing || leaving || drag>0 || gate.busy!=null
  const booking=storyBooking(story,now)
  const first=stories[0].campaignType==='first_wash'
  const personal=!!session && (first || story.campaignType==='loyalty')

  useEffect(()=>{
    if (!personal) return
    const controller=new AbortController()
    setChecks(undefined)
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])
    const read=(path:string)=>api(path,'GET',undefined,session,signal).then(r=>r.data)
    // my-status can create a record on Strapi. Do not call it as stories advance.
    Promise.all([first ? read('/api/user/appointments') : [], ctx ? null : read('service-user-wash-counts/my-all-service-stats')])
      .then(([appointments,stats])=>{
        if (controller.signal.aborted || token()!==session) return
        if (!Array.isArray(appointments) || (!ctx && !Array.isArray(stats?.services))) throw Error()
        setChecks({ctx,status:ctx || campaignContext(stats.services),pending:pendingSummary(appointments).firstWashServices})
      }).catch(()=>{if(!controller.signal.aborted && token()===session) setChecks(null)})
    return ()=>controller.abort()
  },[ctx,first,personal,retry,session])
  useEffect(()=>{
    const visibility=()=>hide(document.hidden)
    document.addEventListener('visibilitychange',visibility)
    const clock=setInterval(()=>tick(Date.now()),1000)
    return ()=>{
      document.removeEventListener('visibilitychange',visibility)
      clearInterval(clock)
      clearTimeout(gesture.current?.timer)
    }
  },[])
  const serviceId=story.service?.id
  const right=!personal || !serviceId ? null : checks===null ? 'Kampanya hakkınız doğrulanamadı.'
    : !checks || checks.ctx!==ctx ? 'Kampanya hakkınız kontrol ediliyor…'
    : checks.pending.has(serviceId) ? 'Bekleyen veya onaylanmış ilk yıkama randevunuz var.'
    : campaignEligibility(story,serviceId,checks.status).reason
  const reason=booking.reason || right

  function book(){
    if (clicked.current || leaving || reason || refusal || gate.busy!=null || token()!==session) return
    const {url}=storyBooking(story)
    if (!url) return
    const go=()=>{
      clicked.current=true
      void api('/api/home?kind=click&id='+story.id,'POST',{},session).catch(()=>{})
      dismiss(url)
    }
    // The server's decision for a signed-in customer, asked once per click (src/lib/useCampaignGate.ts); a guest goes on as before.
    void gate.ask(story.id,session,go)
  }
  function clearGesture(){
    clearTimeout(gesture.current?.timer)
    gesture.current=null
    hold(false)
    move(0)
  }
  function go(next:number){
    clearGesture()
    if (next>=stories.length) return dismiss()
    if (next>=0) setIndex(next)
    if (listing) listButton.current?.focus({preventScroll:true})
    list(false)
  }
  function down(event:PointerEvent<HTMLDivElement>){
    if (event.button!==0 || !event.isPrimary || gesture.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,start:performance.now(),
      timer:window.setTimeout(()=>hold(true),HOLD_MS)}
  }
  function up(event:PointerEvent<HTMLDivElement>){
    const start=gesture.current
    if (!start || start.pointer!==event.pointerId) return
    const box=event.currentTarget.getBoundingClientRect()
    const action=storyGesture(performance.now()-start.start,start.x-box.left,box.width,event.clientX-start.x,event.clientY-start.y)
    clearGesture()
    if (action==='close') dismiss()
    else if (action==='next') go(index+1)
    else if (action==='previous') go(index-1)
  }

  return <dialog ref={ref} className={styles.viewer} aria-label="Flaş İndirimler" data-leaving={leaving}
    onCancel={event=>{event.preventDefault();if(listing)go(index);else dismiss()}}
    onKeyDown={event=>{
      if (listing || event.repeat) return
      if (event.key==='ArrowRight') go(index+1)
      else if (event.key==='ArrowLeft') go(index-1)
      else if (event.key===' ' && event.target===event.currentTarget) pause(v=>!v)
      else return
      event.preventDefault()
    }}
    onClick={event=>{if(event.target===event.currentTarget)dismiss()}}>
    <div className={styles.frame} inert={leaving} data-paused={stopped} data-index={index} data-dragging={drag>0}
      style={{transform:drag?'translateY('+drag+'px) scale('+Math.max(.9,1-drag/3000)+')':undefined}}>
      <Artwork key={index} story={story}/>
      <div className={styles.surface} data-story-surface="" onPointerDown={down} onPointerUp={up}
        onPointerMove={e=>{if(gesture.current?.pointer===e.pointerId)move(Math.max(0,e.clientY-gesture.current.y))}}
        onLostPointerCapture={clearGesture} onPointerCancel={clearGesture} onContextMenu={e=>e.preventDefault()}/>
      <header>
        <div className={styles.timeline} aria-hidden>
          {stories.map((item,i)=><span key={item.id}>
            {i<=index && <i key={index} className={i===index?styles.progress:undefined}
              style={{animationDuration:STORY_MS+'ms',animationPlayState:stopped?'paused':'running'}}
              onAnimationEnd={i===index?()=>go(i+1):undefined}/>}
          </span>)}
        </div>
        <div className={styles.toolbar}>
          <span className={styles.logo}>{story.service?.image && story.service.image!==logoError
            ? <img alt="" src={story.service.image} onError={e=>setLogoError(e.currentTarget.src)} referrerPolicy="no-referrer"/>
            : <MciStore size={20}/>}</span>
          <div className={styles.business} aria-live="polite">
            <strong>{story.service?.name || 'Servis'} <small>{storyAge(story.createdAt,now)}</small></strong>
            <span>{text.type} · {index+1}/{stories.length}</span>
            <span className="sr-only">{story.title} {text.discount}</span>
          </div>
          <button type="button" ref={listButton} aria-label={listing?'Hikâyeye dön':'Kampanya listesi'} aria-expanded={listing} onClick={()=>list(!listing)}><List/></button>
          <button type="button" disabled={listing} aria-label={paused?'Oynat':'Duraklat'} onClick={()=>pause(v=>!v)}>{paused?<Play/>:<Pause/>}</button>
          <button type="button" aria-label="Kapat" onClick={()=>dismiss()}><MciClose/></button>
        </div>
      </header>
      {listing && <div className={styles.list}>
        {stories.map((c,i)=><button type="button" key={c.id} aria-current={index===i} onClick={()=>go(i)}>
          <span>{c.service?.name} · {discountText(c)}</span>
          <strong>{c.title}</strong>
          {c.description && <span>{c.description}</span>}
          {happyWindow(c) && <span>{happyWindow(c)}</span>}
          {!!c.applicableServices.length && <span>{serviceNames(c.applicableServices)}</span>}
        </button>)}
      </div>}
      {!listing && <footer>
        {refusal ? <p role="alert">{refusal}</p> : reason ? <p role="status">{reason}</p> : null}
        {personal && checks===null && !booking.reason
          ? <button type="button" onClick={()=>refresh(v=>v+1)}>Tekrar dene</button>
          : gate.busy!=null
            ? <button type="button" disabled aria-busy>Kontrol ediliyor…</button>
            : <button type="button" disabled={!!reason || !!refusal} onClick={book}>Randevu Al <MciArrowRight size={20}/></button>}
      </footer>}
    </div>
  </dialog>
}
