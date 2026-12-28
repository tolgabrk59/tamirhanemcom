'use client'
import { useEffect, useRef, useState } from 'react'
import { Bell, Check, Clock, X } from '@/components/icons'
import { api, login, mobileButton, token } from '@/lib/mobil'
import { serviceNames } from '@/lib/serviceSelection'
import type { ServiceMode } from '@/lib/serviceMode'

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
    className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-th-bg text-th-fg shadow-2xl backdrop:bg-black/55">
    <div className="relative text-center p-6 space-y-4">
      <button className="absolute right-2 top-2 grid size-11 place-items-center" aria-label="Pencereyi kapat" onClick={close}><X size={18}/></button>
      <div className="mx-auto grid place-items-center size-16 text-th-fg icon-accent">{joined?<Check size={44}/>:<Bell size={44}/>}</div>
      <h2 className="font-bold text-xl" id="waiting-title">{serviceNames[mode]}</h2>
      <p className="inline-flex items-center gap-1 rounded-full bg-[#FFC507] px-3 py-0.5 text-xs font-bold text-slate-950"><Clock size={14}/>Yakında Aktif</p>
      {joined?<p role="status" className="text-sm text-th-fg-sub">Listedesiniz. Bu hizmet açıldığında size bildirim göndereceğiz.</p>
        :<p role="status" className="text-sm text-th-fg-sub">Bu hizmet çok yakında aktif olacak.<br/>Açıldığında size haber vermemizi ister misiniz?</p>}
      {message && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{message}</p>}
      {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-300"><strong className="block">Kaydedilemedi</strong>{failure==='network'?'Bağlantı hatası. Lütfen tekrar deneyin.':'Lütfen daha sonra tekrar deneyin.'}</p>}
      {unread && <button className={mobileButton} onClick={()=>retry(n=>n+1)}>Tekrar dene</button>}
      <button type="button" className={mobileButton+' w-full disabled:!opacity-100'} disabled={busy || checking || joined===true} onClick={join}>
        {checking?'Kontrol ediliyor…':busy?'Kaydediliyor…':joined?'Listedesiniz ✓':userId?'Açılınca Bana Haber Ver':'Haber Almak İçin Giriş Yapın'}
      </button>
      <button type="button" className="block mx-auto min-h-11 underline" onClick={close}>Kapat</button>
    </div>
  </dialog>
}
