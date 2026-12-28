'use client'
import { useEffect, useRef, useState } from 'react'
import { IonClose, MciCarKey, MciCarWash, MciCarWrench, MciClockOutline, MciShieldCheck, MciTowTruck, MciViewGrid, type LucideIcon } from '@/components/icons/mobil'
import { api, login, mobileButton, token } from '@/lib/mobil'
import { serviceNames } from '@/lib/serviceSelection'
import type { ServiceMode } from '@/lib/serviceMode'

// Mobile ServiceTypeSelection.tsx SERVICE_TYPE_CONFIGS: the service's own icon and colour in a pale tile.
const LOOKS:Record<ServiceMode,[LucideIcon,string]>={
  all:[MciViewGrid,'bg-[#FFC507]/10 text-[#FFC507]'],
  industrial:[MciCarWrench,'bg-[#3B82F6]/10 text-[#3B82F6]'],
  car_wash:[MciCarWash,'bg-[#FFC507]/10 text-[#FFC507]'],
  roadside:[MciTowTruck,'bg-[#EF4444]/10 text-[#EF4444]'],
  car_rental:[MciCarKey,'bg-[#8B5CF6]/10 text-[#8B5CF6]'],
  insurance:[MciShieldCheck,'bg-[#F59E0B]/10 text-[#F59E0B]'],
}

// Closing the dialog unmounts it while the server can still be saving the request.
const registrations = new Map<string, Promise<void>>()

function register(key:string,mode:ServiceMode,session:string) {
  const existing=registrations.get(key)
  if(existing)return existing
  const request=api('hizmet-bekleme','POST',{hizmetTuru:mode},session)
    .then(result=>{
      // A 2xx without ok is a refused save, not a connection failure.
      if(result.ok!==true)throw Object.assign(Error('Kayıt doğrulanamadı.'),{status:502})
    })
    .finally(()=>registrations.delete(key))
  registrations.set(key,request)
  return request
}

export function ServiceWaitlist({mode,userId,close}:{
  mode:ServiceMode; userId?:number; close:()=>void
}) {
  const [Icon,look]=LOOKS[mode]
  const dialog=useRef<HTMLDialogElement>(null)
  const [joined,setJoined]=useState<boolean>()
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  // Mobile ServiceTypeSelection.tsx:2377-2379: a refused save and a connection failure are the only two failures shown.
  const [failure,setFailure]=useState<'refused'|'network'>()
  const [revision,retry]=useState(0)
  const [session]=useState(token)
  const key=userId+'/'+mode
  useEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  useEffect(()=>{
    if(!session || !userId)return
    const controller=new AbortController()
    setMessage('')
    setJoined(undefined)
    const pending=registrations.get(key)
    const status=pending ? pending.then(()=>true) :
      api('hizmet-bekleme','GET',undefined,session,controller.signal).then(result=>{
        if(!Array.isArray(result.data))throw Error()
        return result.data.includes(mode)
      })
    status.then(value=>{
      if(!controller.signal.aborted && session===token())setJoined(value)
    }).catch(()=>{
      if(!controller.signal.aborted && session===token())setMessage(pending?'Kayıt doğrulanamadı.':'Bekleme listesi alınamadı.')
    })
    return ()=>controller.abort()
  },[session,userId,mode,revision,key])
  // The list could not be read: the status is unknown, yet the save is offered (mobile ServiceTypeSelection.tsx:961-968
  // swallows that failure and opens the dialog all the same).
  const unread=joined===undefined && !!message
  const checking=!!userId && !!session && joined===undefined && !unread
  async function join(){
    if(busy || joined || session!==token())return
    if(!userId || !session){close();login();return}
    if(joined===undefined && !unread)return
    setBusy(true)
    setFailure(undefined)
    try {
      await register(key,mode,session)
      if(session===token())setJoined(true)
    } catch(e){
      // api() tags a non-2xx answer with its status; a rejected fetch (no status) is a connection failure.
      if(session===token())setFailure(e instanceof Error && 'status' in e?'refused':'network')
    } finally {
      setBusy(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="waiting-title" onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close()}}
    className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-th-bg text-th-fg shadow-2xl backdrop:bg-black/55 max-lg:max-w-[300px] max-lg:rounded-[22px] max-lg:bg-white dark:max-lg:bg-th-bg">
    <div className="relative text-center p-6 space-y-4 max-lg:space-y-3.5 max-lg:pt-8">
      <button className="absolute right-2 top-2 grid size-11 place-items-center" aria-label="Pencereyi kapat" onClick={close}><span className="grid place-items-center max-lg:size-7 max-lg:rounded-full max-lg:bg-[#5A5A5A]/5"><IonClose size={18} className="max-lg:size-[15px]" aria-hidden/></span></button>
      <div className={'mx-auto grid place-items-center size-16 rounded-[20px] '+look}><Icon size={32} aria-hidden/></div>
      <h2 className="font-bold text-lg lg:text-xl" id="waiting-title">{serviceNames[mode]}</h2>
      <p className="inline-flex items-center gap-1 rounded-full bg-[#FFC507] px-3 py-0.5 text-xs font-bold text-slate-950 max-lg:gap-[5px] max-lg:rounded-xl max-lg:bg-[#FFC507]/10 max-lg:py-[5px] max-lg:tracking-wide max-lg:text-th-fg"><MciClockOutline size={12} aria-hidden/>Yakında Aktif</p>
      {joined?<p role="status" className="text-sm text-th-fg-sub max-lg:text-[13px] max-lg:leading-[19px]">Listedesiniz. Bu hizmet açıldığında size bildirim göndereceğiz.</p>
        :<p role="status" className="text-sm text-th-fg-sub max-lg:text-[13px] max-lg:leading-[19px]">Bu hizmet çok yakında aktif olacak.<br/>Açıldığında size haber vermemizi ister misiniz?</p>}
      {message && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{message}</p>}
      {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-300"><strong className="block">Kaydedilemedi</strong>{failure==='network'?'Bağlantı hatası. Lütfen tekrar deneyin.':'Lütfen daha sonra tekrar deneyin.'}</p>}
      {unread && <button className={mobileButton} onClick={()=>retry(n=>n+1)}>Tekrar dene</button>}
      <button type="button" className={mobileButton+' w-full disabled:!opacity-100 max-lg:text-sm max-lg:font-bold max-lg:tracking-wide '+(joined?'max-lg:bg-[#E8F5E9] max-lg:shadow-none dark:max-lg:bg-[#E8F5E9]':'')} disabled={busy || checking || joined===true} onClick={join}>
        {checking?'Kontrol ediliyor…':busy?'Kaydediliyor…':joined?'Listedesiniz ✓':userId?'Açılınca Bana Haber Ver':'Haber Almak İçin Giriş Yapın'}
      </button>
      <button type="button" className="block mx-auto min-h-11 underline max-lg:!mt-1 max-lg:px-4 max-lg:text-[13px] max-lg:font-medium max-lg:text-th-fg-sub max-lg:no-underline" onClick={close}>Kapat</button>
    </div>
  </dialog>
}
