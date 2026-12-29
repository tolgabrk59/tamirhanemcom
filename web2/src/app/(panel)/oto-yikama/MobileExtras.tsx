'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { IonClose, MciBellCheck, MciBellRingOutline, MciCalendarClockOutline, MciCarWash, MciMapMarkerPlus, MciShieldCheckOutline, MciTagHeartOutline } from '@/components/icons/mobil'
import { api, login, mobileButton as btn, panel, field, token } from '@/lib/mobil'
import { ILLER } from '@/lib/iller'
import { ILCELER } from '@/lib/ilceler'
import { regionInput } from '@/lib/serviceMode'
import { useTutorialReady } from '@/components/SessionGates'
import { Loader } from '@/components/shared/Loader'

type Area={il:string;ilce:string}
// 2026-12-29 (p24-c): the district is a list of the chosen city's districts (ilceler.ts) in Turkish alphabetical order; no free text.
// Only what regionInput (the gateway's own check, serviceMode.ts) accepts is offered: a listed name the request would refuse must not be pickable.
const ilceSirali:Record<string,string[]>=Object.fromEntries(Object.entries(ILCELER).map(([il,ilceler])=>[il,ilceler.filter(ilce=>regionInput(il,ilce)).sort((a,b)=>a.localeCompare(b,'tr'))]))
const districts=(il:string)=>ilceSirali[il] ?? []
const benefits=[
  {icon:MciShieldCheckOutline,text:'Özenle seçilmiş, onaylı işletmeler'},
  {icon:MciCalendarClockOutline,text:'Birkaç adımda randevu'},
  {icon:MciTagHeartOutline,text:'Açılışa özel fırsatlar'},
]

export function RegionAlert({userId}:{userId?:number}){
  const [city,select]=useState('')
  const [district,edit]=useState('')
  const [visibility,setVisibility]=useState<'loading'|'open'|'closed'|'error'>('loading')
  const [saved,save]=useState<Area|null>(null)
  const [message,notice]=useState('')
  const [failed,fail]=useState(false)
  const [busy,lock]=useState(false)
  const [revision,retry]=useState(0)
  const [ready,setReady]=useState(false)
  const [welcome,setWelcome]=useState(false)
  const legalReady=useTutorialReady()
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
        // A district typed before the list is kept only when the city has it (any case); otherwise the list stays empty and the user is told.
        const ilce=districts(area.il).find(name=>name.toLocaleLowerCase('tr')===area.ilce.toLocaleLowerCase('tr'))
        save(ilce?{il:area.il,ilce}:area)
        select(area.il)
        edit(ilce ?? '')
        if(!ilce && area.ilce)notice('Kayıtlı ilçeniz ('+area.ilce+') bu ile ait değil; ilçeyi listeden yeniden seçin.')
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
  const place=visibility==='open' && area ? [area.ilce,area.il].filter(Boolean).join(' / ') : ''
  async function join(){
    if(writing.current || joined || visibility!=='open')return
    if(!userId){login();return}
    if(!area){notice('Geçerli bir il ve varsa ilçe seçin.');return}
    const session=token()
    if(!session)return login()
    writing.current=true
    lock(true)
    notice('')
    fail(false)
    try {
      const result=await api('bolge-bekleme','POST',area,session)
      if(result.ok!==true)throw Error('Bölge kaydı doğrulanamadı.')
      if(session!==token())return
      save(area)
      notice(result.mesaj)
      try{localStorage.setItem(key,JSON.stringify(area))}catch{ /* Already confirmed by Strapi. */ }
    }catch{
      if(session===token())fail(true)
    }finally{writing.current=false;lock(false)}
  }
  if(!city && visibility!=='open')return null
  return <section aria-label="Bölge bekleme listesi" className="section-container mb-5 lg:mb-8">
    <div className={panel+' !border-amber-400/50 !rounded-[20px] lg:!rounded-2xl max-lg:!border-[#FFE9A6] max-lg:bg-gradient-to-br max-lg:from-[#FFFBEA] max-lg:to-white max-lg:!shadow-[0_4px_12px_rgba(229,166,0,0.14)] dark:max-lg:!border-amber-400/40 dark:max-lg:bg-none'}>
      {/* Phone BolgeHaberKarti: 44 icon seat beside the text (top edges level), radius 20, padding 16. The icon stays a line icon. */}
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center lg:self-center"><MciMapMarkerPlus size={28} className="text-[#E5A600]" aria-hidden/></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15.5px] leading-snug font-extrabold lg:text-base lg:leading-normal lg:font-bold">Bölgenizdeki işletmeler ekleniyor</h2>
          <p className="mt-1 text-[12.5px] leading-[18px] text-th-fg-sub lg:mt-0 lg:text-sm lg:leading-5">{joined && visibility==='open'
            ? (place ? place+' için listedesiniz. ' : 'Listedesiniz. ')+'İlk işletme eklendiğinde size haber vereceğiz.'
            : 'Özenle seçtiğimiz oto yıkamalar çok yakında '+(place || 'bölgenizde')+'. Eklendiğinde ilk siz haberdar olun.'}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <select id="waitlist-city" aria-label="İl" className={field+' md:flex-1'} disabled={busy} ref={citySelect} value={city}
          onChange={e=>{select(e.target.value);edit('');setVisibility('loading');notice('');fail(false)}}>
          <option value="">İl seçin</option>{ILLER.map(il=><option key={il}>{il}</option>)}
        </select>
        <select id="waitlist-district" aria-label="İlçe" className={field+' md:flex-1'} value={district} disabled={busy||!city}
          onChange={e=>{edit(e.target.value);notice('');fail(false)}}>
          {!city ? <option value="">Önce il seçin</option>
            : <><option value="">İlçe seçin (isteğe bağlı)</option>{districts(city).map(ilce=><option key={ilce} value={ilce}>{ilce}</option>)}</>}
        </select>
        {city && visibility==='open' && <>
          <button disabled={busy||joined} className={btn+' disabled:!opacity-100 gap-2 max-lg:!rounded-[14px] max-lg:!text-sm max-lg:!font-extrabold'} onClick={join}>{!joined && !busy && <MciBellRingOutline size={17} aria-hidden/>}{joined?'Listedesiniz ✓':busy?'Kaydediliyor…':userId?'Eklendiğinde Haber Ver':'Haber almak için giriş yapın'}</button>
        </>}
      </div>
      {visibility==='loading' && <Loader size="small" label="Bölge kontrol ediliyor…" />}
      {visibility==='closed' && <p role="status">Bu il için bekleme listesi kapalı.</p>}
      {visibility==='error' && <p role="alert">Bölge durumu alınamadı. <button className="underline min-h-11" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>}
      {city && visibility==='open' && !joined && <p className="text-sm text-th-fg-sub">{userId?'Yeni seçim önceki bölge kaydınızın yerini alır.':'Tarayıcıdan bölge listesine katılmak için giriş yapın.'}</p>}
      {joined && visibility==='open' && <p className="flex w-fit items-center gap-1.5 rounded-[20px] bg-[#E8F7EE] px-3 py-[7px] text-[12.5px] font-bold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400 lg:gap-2 lg:bg-transparent lg:p-0 lg:text-sm lg:font-semibold dark:lg:bg-transparent"><MciBellCheck size={16} aria-hidden/>Haber verilecek</p>}
      {message && <p role="status">{message}</p>}
      {failed && <p role="alert"><strong className="block">Kaydedilemedi</strong>Lütfen daha sonra tekrar deneyin.</p>}
      {userId && <Link className="inline-block underline text-sm" href="/profilim/tercihler">Tarayıcı bildirimlerini ayarla</Link>}
    </div>
    {welcome && legalReady && <dialog ref={welcomeDialog} aria-label="Bölge duyurusu" className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-th-bg text-th-fg p-6 text-center space-y-4 backdrop:bg-black/55"
      onCancel={()=>dismiss()}>
      <button onClick={()=>dismiss()} aria-label="Kapat" className="absolute right-1 top-1 grid size-11 place-items-center"><IonClose size={20} aria-hidden/></button>
      <MciCarWash size={40} className="mx-auto text-[#E5A600]" aria-hidden/>
      <h2 className="text-[19px] font-extrabold leading-tight lg:text-xl lg:font-bold">Bölgenizdeki işletmeler ekleniyor</h2>
      <p className="max-lg:text-[13.5px] max-lg:leading-5 max-lg:text-th-fg-sub">TamirHanem&apos;in harika deneyim sunan oto yıkamaları çok yakında burada. Bölgenizde ilk işletme eklendiğinde size bildirim gönderelim.</p>
      <ul className="space-y-2.5 lg:space-y-2 text-left text-[13px] max-lg:font-semibold lg:text-sm">
        {benefits.map(({icon:Icon,text})=><li key={text} className="flex items-center gap-3">
          <span className="grid size-[30px] shrink-0 place-items-center rounded-[10px] bg-[#FFF6D6] dark:bg-amber-400/10 lg:size-8 lg:bg-transparent dark:lg:bg-transparent"><Icon className="size-4 lg:size-[22px] text-[#E5A600]" aria-hidden/></span>{text}</li>)}
      </ul>
      <button className={btn+' w-full'} onClick={()=>dismiss(true)}>Bölgemi seç</button>
      <button className="min-h-11 max-lg:text-[12.5px] max-lg:font-semibold max-lg:text-th-fg-sub" onClick={()=>dismiss()}>Şimdi değil, uygulamayı gezeyim</button>
    </dialog>}
  </section>
}
