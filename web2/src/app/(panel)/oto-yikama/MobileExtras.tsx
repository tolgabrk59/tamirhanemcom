'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { IonClose, MciAlertCircleOutline, MciBellCheck, MciBellRingOutline, MciCalendarClockOutline, MciCarWash, MciMapMarkerPlus, MciShieldCheckOutline, MciTagHeartOutline } from '@/components/icons/mobil'
import { api, login, mobileButton as btn, panel, field, token } from '@/lib/mobil'
import { ILLER } from '@/lib/iller'
import { ILCELER } from '@/lib/ilceler'
import { regionInput } from '@/lib/serviceMode'
import { getStoredPoint, locationEnabled, requestLocation } from '@/lib/devicePermissions'
import { useTutorialReady } from '@/components/SessionGates'
import { Loader } from '@/components/shared/Loader'

type Area={il:string;ilce:string}
// 2026-12-29 (p24-c): the district is a list of the chosen city's districts (ilceler.ts) in Turkish alphabetical order; no free text.
// Only what regionInput (the gateway's own check, serviceMode.ts) accepts is offered: a listed name the request would refuse must not be pickable.
const ilceSirali:Record<string,string[]>=Object.fromEntries(Object.entries(ILCELER).map(([il,ilceler])=>[il,ilceler.filter(ilce=>regionInput(il,ilce)).sort((a,b)=>a.localeCompare(b,'tr'))]))
const districts=(il:string)=>ilceSirali[il] ?? []
// The map writes "Hakkâri"; the list has "Hakkari".
const plain=(text:string)=>text.toLocaleLowerCase('tr').replace(/â/g,'a').replace(/î/g,'i').replace(/û/g,'u')
const same=(a:string,b:string)=>plain(a)===plain(b)
/** The city and the district of an address line of /api/geocode ("street, neighbourhood, district, province"): only the
  * last part can be the city and only the part just before it the district, so a street or a neighbourhood that carries
  * a city's or a district's name is never taken for one. No listed city at the end: no region (the list is offered). */
export function areaOfAddress(address:string):Area|null{
  const parts=address.split(',').map(part=>part.trim()).filter(Boolean)
  const il=ILLER.find(name=>same(name,parts[parts.length-1] ?? ''))
  if(!il)return null
  const before=parts[parts.length-2] ?? ''
  return regionInput(il,districts(il).find(name=>same(name,before)) ?? '')
}
/** A modal <dialog> follows its flag: the browser keeps the focus inside and closes on Escape. The first focus is set
  * here (React's autoFocus runs before the dialog is open, so it does nothing). */
function useModal(open:boolean){
  const node=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=node.current
    if(!open || !dialog)return
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return ()=>dialog.close()
  },[open])
  return node
}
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
  // Store app 2.3.0: the card has one button and the region comes from the device's place. `need` is the app's
  // "Konum gerekli" window; `form` is the city and district list, kept for a visitor who does not share the place.
  const [form,setForm]=useState(false)
  const [need,setNeed]=useState(false)
  const [locating,setLocating]=useState(false)
  // Once the card is on the page it stays: closing the list empties the city and the status is read again.
  const [shown,show]=useState(false)
  const legalReady=useTutorialReady()
  const welcomeDialog=useRef<HTMLDialogElement>(null)
  const formDialog=useModal(form)
  const needDialog=useModal(need)
  const opener=useRef<HTMLButtonElement>(null)
  const writing=useRef(false)
  const wasOpen=useRef(false)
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
        if(controller.signal.aborted)return
        setVisibility(r.goster===true?'open':'closed')
        if(r.goster===true)show(true)
      }).catch(()=>{if(!controller.signal.aborted)setVisibility('error')})
    return ()=>controller.abort()
  },[city,ready,revision])

  useEffect(()=>{
    if(!legalReady || visibility!=='open' || saved || city || form || need || locating || busy)return
    const timer=setTimeout(()=>{
      try {
        if(!localStorage.getItem(welcomeKey) && localStorage.getItem('th-home-tour-'+(userId||'guest'))==='done' &&
            !document.hidden && !document.querySelector('dialog[open],[aria-modal="true"],[data-modal-card],#wash-results') &&
            document.activeElement===document.body) setWelcome(true)
      }catch { /* Keep the inline card. */ }
    },1100)
    return ()=>clearTimeout(timer)
  },[legalReady,visibility,saved,welcomeKey,userId,city,form,need,locating,busy])
  // A removed <dialog> gives the focus to nobody: it goes back to the card's button when the last window closes.
  useEffect(()=>{
    if(form || need){wasOpen.current=true;return}
    if(!wasOpen.current)return
    wasOpen.current=false
    opener.current?.focus()
  },[form,need])
  useEffect(()=>{
    if(!welcome || !legalReady)return
    const node=welcomeDialog.current
    if(!node)return
    node.showModal()
    return ()=>node.close()
  },[welcome,legalReady])
  function dismiss(choose=false){
    setWelcome(false)
    try {localStorage.setItem(welcomeKey,'1')}catch { /* This visit only. */ }
    if(choose)void notify()
  }
  const area=regionInput(city,district)
  const joined=!!area && area.il===saved?.il && area.ilce===saved.ilce
  const place=visibility==='open' && area ? [area.ilce,area.il].filter(Boolean).join(' / ') : ''
  /** The record itself; the same request for the list and for the place. */
  async function send(target:Area){
    const session=token()
    if(!session)return login()
    writing.current=true
    lock(true)
    notice('')
    fail(false)
    try {
      const result=await api('bolge-bekleme','POST',target,session)
      if(result.ok!==true)throw Error('Bölge kaydı doğrulanamadı.')
      if(session!==token())return
      save(target)
      select(target.il)
      edit(target.ilce)
      notice(result.mesaj || 'Bölgeniz kaydedildi. Eklendiğinde haber vereceğiz.')
      setForm(false)
      try{localStorage.setItem(key,JSON.stringify(target))}catch{ /* Already confirmed by Strapi. */ }
    }catch{
      if(session===token())fail(true)
    }finally{writing.current=false;lock(false)}
  }
  async function join(){
    if(writing.current || joined || visibility!=='open')return
    if(!userId){login();return}
    if(!area){notice('Geçerli bir il ve varsa ilçe seçin.');return}
    await send(area)
  }
  function openForm(note=''){
    setNeed(false)
    fail(false)
    if(note)notice(note)
    show(true)
    setForm(true)
  }
  /** Closing the list without a record puts the saved region back, so the card says what is stored. */
  function closeForm(){
    if(writing.current)return
    setForm(false)
    notice('')
    select(saved?.il ?? '')
    edit(saved && districts(saved.il).includes(saved.ilce) ? saved.ilce : '')
    fail(false)
  }
  /** The card's button, as on the app: the place decides the region. The browser's own question stands for the app's
    * permission; a refusal or no fix opens "Konum gerekli". A visitor who turned the location off is not asked. */
  async function notify(){
    if(writing.current || locating)return
    if(!userId){login();return}
    if(!locationEnabled()){openForm();return}
    setLocating(true)
    notice('')
    fail(false)
    let timer:ReturnType<typeof setTimeout>|undefined
    try {
      // A question of the browser that is never answered never ends: after half a minute it counts as no place.
      const result=await Promise.race([requestLocation(),new Promise<'failed'>(done=>{timer=setTimeout(()=>done('failed'),30000)})])
      if(result!=='granted'){setNeed(true);return}
      const point=getStoredPoint()
      let found:Area|null=null
      try {
        if(point)found=areaOfAddress(String((await api(`/api/geocode?lat=${point.latitude}&lon=${point.longitude}&format=short`,'GET',undefined,''))?.address || ''))
      }catch{ /* No address: the list below. */ }
      if(!found){openForm('Konumunuzdan il belirlenemedi; il ve ilçeyi listeden seçin.');return}
      select(found.il)
      edit(found.ilce)
      if(found.il===saved?.il && found.ilce===saved.ilce)return
      // A closed list is said by the card (the status of the chosen city); nothing is sent.
      const status=await api('bolge-bekleme/durum?il='+encodeURIComponent(found.il),'GET',undefined,'')
      if(status.goster!==true)return
      await send(found)
    }catch{
      fail(true)
    }finally{clearTimeout(timer);setLocating(false)}
  }
  if(!city && visibility!=='open' && !form && !need && !shown)return null
  const feedback=<>
    {visibility==='loading' && <Loader size="small" label="Bölge kontrol ediliyor…" />}
    {visibility==='closed' && <p role="status">Bu il için bekleme listesi kapalı.</p>}
    {visibility==='error' && <p role="alert">Bölge durumu alınamadı. <button className="underline min-h-11" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>}
    {message && <p role="status">{message}</p>}
    {failed && <p role="alert"><strong className="block">Kaydedilemedi</strong>Lütfen daha sonra tekrar deneyin.</p>}
  </>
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
      {/* The list's own button has the same words: while the list is open only the saved state stays here. */}
      {(!form || (joined && visibility==='open')) && <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {joined && visibility==='open'
          ? <>
            <button disabled className={btn+' disabled:!opacity-100 gap-2 max-lg:!rounded-[14px] max-lg:!text-sm max-lg:!font-extrabold'}>Listedesiniz ✓</button>
            <button ref={opener} type="button" aria-haspopup="dialog" className="min-h-11 px-3 text-sm font-semibold underline" onClick={()=>openForm()}>Bölgeyi değiştir</button>
          </>
          : <button ref={opener} type="button" disabled={busy||locating} className={btn+' disabled:!opacity-100 gap-2 max-lg:!rounded-[14px] max-lg:!text-sm max-lg:!font-extrabold md:flex-1'} onClick={notify}>{!busy && !locating && <MciBellRingOutline size={17} aria-hidden/>}{locating?'Konum alınıyor…':busy?'Kaydediliyor…':userId?'Eklendiğinde Haber Ver':'Haber almak için giriş yapın'}</button>}
      </div>}
      {!form && feedback}
      {joined && visibility==='open' && <p className="flex w-fit items-center gap-1.5 rounded-[20px] bg-[#E8F7EE] px-3 py-[7px] text-[12.5px] font-bold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400 lg:gap-2 lg:bg-transparent lg:p-0 lg:text-sm lg:font-semibold dark:lg:bg-transparent"><MciBellCheck size={16} aria-hidden/>Haber verilecek</p>}
      {userId && <Link className="inline-block underline text-sm" href="/profilim/tercihler">Tarayıcı bildirimlerini ayarla</Link>}
    </div>
    {/* The app's "Konum gerekli" window, with its words and its one button; the list is a quieter second way. */}
    {need && <dialog ref={needDialog} aria-labelledby="region-need-title" aria-describedby="region-need-text" className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-th-bg text-th-fg p-6 text-center space-y-4 backdrop:bg-black/55"
      onCancel={()=>setNeed(false)}>
      <MciAlertCircleOutline size={40} className="mx-auto text-[#E5A600]" aria-hidden/>
      <h2 id="region-need-title" className="text-[19px] font-extrabold leading-tight lg:text-xl lg:font-bold">Konum gerekli</h2>
      <p id="region-need-text" className="text-[13.5px] leading-5 text-th-fg-sub lg:text-sm">Bölgenizi belirleyebilmemiz için konum izni vermeniz gerekir. Konum iznini açtıktan sonra tekrar deneyin.</p>
      <button data-autofocus className={btn+' w-full'} onClick={()=>setNeed(false)}>Tamam</button>
      <button className="min-h-11 text-[12.5px] font-semibold text-th-fg-sub lg:text-sm" onClick={()=>openForm()}>İl/ilçe seç</button>
    </dialog>}
    {/* The city and district list: a sheet at the bottom of a phone, a centred window from lg. */}
    {form && <dialog ref={formDialog} aria-labelledby="region-form-title" className="!mx-auto !mb-0 !mt-auto w-full max-w-lg space-y-3 rounded-t-3xl bg-th-bg p-5 pb-[calc(20px+env(safe-area-inset-bottom))] text-th-fg backdrop:bg-black/55 lg:!m-auto lg:rounded-3xl lg:p-6"
      onCancel={event=>{event.preventDefault();closeForm()}}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="region-form-title" className="text-[17px] font-extrabold lg:text-lg lg:font-bold">Bölgenizi seçin</h2>
        <button type="button" onClick={closeForm} aria-label="Kapat" className="-mr-2 grid size-11 shrink-0 place-items-center"><IonClose size={20} aria-hidden/></button>
      </div>
      <div className="flex flex-col gap-3">
        <select id="waitlist-city" aria-label="İl" data-autofocus className={field} disabled={busy} value={city}
          onChange={e=>{select(e.target.value);edit('');setVisibility('loading');notice('');fail(false)}}>
          <option value="">İl seçin</option>{ILLER.map(il=><option key={il}>{il}</option>)}
        </select>
        <select id="waitlist-district" aria-label="İlçe" className={field} value={district} disabled={busy||!city}
          onChange={e=>{edit(e.target.value);notice('');fail(false)}}>
          {!city ? <option value="">Önce il seçin</option>
            : <><option value="">İlçe seçin (isteğe bağlı)</option>{districts(city).map(ilce=><option key={ilce} value={ilce}>{ilce}</option>)}</>}
        </select>
        {city && visibility==='open' && !joined &&
          <button disabled={busy} className={btn+' disabled:!opacity-100 gap-2 max-lg:!rounded-[14px] max-lg:!text-sm max-lg:!font-extrabold'} onClick={join}>{!busy && <MciBellRingOutline size={17} aria-hidden/>}{busy?'Kaydediliyor…':'Eklendiğinde Haber Ver'}</button>}
      </div>
      {feedback}
      {joined && visibility==='open' && <p className="text-sm text-th-fg-sub">Bu bölge kayıtlı. Değiştirmek için başka bir il ya da ilçe seçin.</p>}
      {city && visibility==='open' && !joined && <p className="text-sm text-th-fg-sub">Yeni seçim önceki bölge kaydınızın yerini alır.</p>}
    </dialog>}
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
