'use client'
import { useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { MapPin, X } from 'lucide-react'
import { api, login, mobileButton as btn, panel, field, token } from '@/lib/mobil'
import { ILLER } from '@/lib/iller'
import { regionInput, serviceLabels, serviceModes, type ServiceMode } from '@/lib/serviceMode'
import { ServiceWaitlist } from '@/components/ServiceWaitlist'
import { TutorialReady } from '@/components/SessionGates'

type Area={il:string;ilce:string}

export function RegionAlert({userId}:{userId?:number}){
  const [city,select]=useState('')
  const [district,edit]=useState('')
  const [visibility,setVisibility]=useState<'loading'|'open'|'closed'|'error'>('loading')
  const [saved,save]=useState<Area|null>(null)
  const [message,notice]=useState('')
  const [busy,lock]=useState(false)
  const [revision,retry]=useState(0)
  const [ready,setReady]=useState(false)
  const [welcome,setWelcome]=useState(false)
  const legalReady=useContext(TutorialReady)
  const welcomeDialog=useRef<HTMLDialogElement>(null)
  const citySelect=useRef<HTMLSelectElement>(null)
  const writing=useRef(false)
  const key='th-region-wait-'+(userId || 'guest')
  const welcomeKey=key+'-welcome'

  useEffect(()=>{
    try {
      const row=JSON.parse(localStorage.getItem(key) || 'null')
      const area=regionInput(row?.il,row?.ilce)
      if(area && ILLER.includes(area.il)){
        save(area)
        select(area.il)
        edit(area.ilce)
      }
    } catch { /* Storage is optional. */ }
    setReady(true)
  },[key])
  useEffect(()=>{
    if(!ready)return
    const controller=new AbortController()
    setVisibility('loading')
    api('bolge-bekleme/durum?il='+encodeURIComponent(city),'GET',undefined,'',controller.signal)
      .then(r=>{
        if(!controller.signal.aborted)setVisibility(r.goster===true?'open':'closed')
      }).catch(()=>{if(!controller.signal.aborted)setVisibility('error')})
    return ()=>controller.abort()
  },[city,ready,revision])

  useEffect(()=>{
    if(!legalReady || visibility!=='open' || saved || city)return
    const timer=setTimeout(()=>{
      try {
        if(!localStorage.getItem(welcomeKey) && localStorage.getItem('th-home-tour-'+(userId||'guest'))==='done' &&
            !document.hidden && !document.querySelector('dialog[open],[aria-modal="true"],[data-modal-card],#wash-results') &&
            document.activeElement===document.body) setWelcome(true)
      }catch { /* Keep the inline card. */ }
    },1100)
    return ()=>clearTimeout(timer)
  },[legalReady,visibility,saved,welcomeKey,userId,city])
  useEffect(()=>{
    if(!welcome || !legalReady)return
    const node=welcomeDialog.current
    if(!node)return
    node.showModal()
    return ()=>node.close()
  },[welcome,legalReady])
  function dismiss(focus=false){
    setWelcome(false)
    try {localStorage.setItem(welcomeKey,'1')}catch { /* This visit only. */ }
    if(focus)requestAnimationFrame(()=>{
      citySelect.current?.scrollIntoView({block:'center'})
      citySelect.current?.focus({preventScroll:true})
    })
  }
  const area=regionInput(city,district)
  const joined=!!area && area.il===saved?.il && area.ilce===saved.ilce
  async function join(){
    if(writing.current || joined || visibility!=='open')return
    if(!userId){login();return}
    if(!area){notice('Geçerli bir il ve varsa ilçe seçin.');return}
    const session=token()
    if(!session)return login()
    writing.current=true
    lock(true)
    notice('')
    try {
      const result=await api('bolge-bekleme','POST',area,session)
      if(result.ok!==true)throw Error('Bölge kaydı doğrulanamadı.')
      if(session!==token())return
      save(area)
      notice(result.mesaj)
      try{localStorage.setItem(key,JSON.stringify(area))}catch{ /* Already confirmed by Strapi. */ }
    }catch(e){
      if(session===token())notice(e instanceof Error?e.message:'Bölge kaydı doğrulanamadı.')
    }finally{writing.current=false;lock(false)}
  }
  if(!city && visibility!=='open')return null
  return <section aria-label="Bölge bekleme listesi" className="section-container mb-8">
    <div className={panel+' !border-amber-400/50'}>
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center shrink-0 bg-[#FFC507] text-slate-950 rounded-xl"><MapPin/></span>
        <div>
          <h2 className="font-bold">Bölgenizdeki işletmeler ekleniyor</h2>
          <p className="text-sm text-th-fg-sub">{joined && visibility==='open' ? [saved?.ilce,saved?.il].filter(Boolean).join(' / ')+' için listedesiniz.' : 'Bölgenize yeni bir oto yıkama eklendiğinde haber alın.'}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <select id="waitlist-city" aria-label="İl" className={field+' md:flex-1'} disabled={busy} ref={citySelect} value={city}
          onChange={e=>{select(e.target.value);edit('');setVisibility('loading');notice('')}}>
          <option value="">İl seçin</option>{ILLER.map(il=><option key={il}>{il}</option>)}
        </select>
        {city && visibility==='open' && <>
          <input id="waitlist-district" className={field+' md:flex-1'} aria-label="İlçe" placeholder="İlçe (isteğe bağlı)" disabled={busy} maxLength={60}
            value={district} onChange={e=>{edit(e.target.value);notice('')}}/>
          <button disabled={busy||joined} className={btn+' disabled:!opacity-100'} onClick={join}>{joined?'Listedesiniz ✓':busy?'Kaydediliyor…':userId?'Eklendiğinde Haber Ver':'Haber almak için giriş yapın'}</button>
        </>}
      </div>
      {visibility==='loading' && <p role="status">Bölge kontrol ediliyor…</p>}
      {visibility==='closed' && <p role="status">Bu il için bekleme listesi kapalı.</p>}
      {visibility==='error' && <p role="alert">Bölge durumu alınamadı. <button className="underline min-h-11" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>}
      {city && visibility==='open' && !joined && <p className="text-sm text-th-fg-sub">{userId?'Yeni seçim önceki bölge kaydınızın yerini alır.':'Tarayıcıdan bölge listesine katılmak için giriş yapın.'}</p>}
      {message && <p role="status">{message}</p>}
      {userId && <Link className="inline-block underline text-sm" href="/profilim/tercihler">Tarayıcı bildirimlerini ayarla</Link>}
    </div>
    {welcome && legalReady && <dialog ref={welcomeDialog} aria-label="Bölge duyurusu" className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-th-bg text-th-fg p-6 text-center space-y-4 backdrop:bg-black/55"
      onCancel={()=>dismiss()}>
      <button onClick={()=>dismiss()} aria-label="Kapat" className="absolute right-1 top-1 grid size-11 place-items-center"><X size={18}/></button>
      <MapPin size={40} className="mx-auto text-amber-600"/>
      <h2 className="font-bold text-xl">Bölgenizdeki işletmeler ekleniyor</h2>
      <p>Yeni bir oto yıkama açıldığında size haber vermemizi ister misiniz?</p>
      <button className={btn+' w-full'} onClick={()=>dismiss(true)}>Bölgemi seç</button>
      <button className="min-h-11" onClick={()=>dismiss()}>Şimdilik geç</button>
    </dialog>}
  </section>
}

export default function MobileExtras({userId}:{userId?:number}){
  const [disabled,types]=useState<ServiceMode[]>([])
  const [mode,open]=useState<ServiceMode>()
  useEffect(()=>{
    const controller=new AbortController()
    api('service-flags','GET',undefined,'',controller.signal).then(r=>{
      if(!controller.signal.aborted && Array.isArray(r.disabled)) types(serviceModes.filter(key=>r.disabled.includes(key)))
    }).catch(()=>{})
    return ()=>controller.abort()
  },[])
  useEffect(()=>{
    if(disabled.length && location.hash==='#bekleme-listesi'){
      document.getElementById('bekleme-listesi')?.focus()
      document.getElementById('bekleme-listesi')?.scrollIntoView({block:'start'})
    }
  },[disabled])
  return <section className="section-container mb-12">
    <div id="bekleme-listesi" tabIndex={-1} className={panel+' scroll-mt-24'}>
      <Link href="/hizmet-sec" className="inline-block font-bold underline">Hizmet seç</Link>
      {!!disabled.length && <><h2 className="font-bold">Yakında açılacak hizmetler</h2>
        <div className="flex flex-wrap gap-3">{disabled.map(id=><button key={id} type="button" className="min-h-11 rounded-xl px-4 border border-th-border/30"
          aria-haspopup="dialog" onClick={()=>open(id)}>{serviceLabels[id]}</button>)}</div></>}
    </div>
    {mode && <ServiceWaitlist mode={mode} userId={userId} close={()=>open(undefined)}/>}
  </section>
}
