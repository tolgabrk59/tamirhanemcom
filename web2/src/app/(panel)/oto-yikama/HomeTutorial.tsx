'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MciAccountOutline, MciArrowLeft, MciArrowRight, MciBellOutline, MciCalendar, MciCheck, MciHeartOutline, MciLogin, MciRobotOutline, MciTagOutline,
} from '@/components/icons/mobil'
import { useTutorialReady } from '@/components/SessionGates'
import { mobileButton, token } from '@/lib/mobil'

// Texts and order of the mobile guide (components/tutorial/HomeTutorial.tsx:121-195), without a final period as there.
const guest = {target:'login',icon:MciLogin,title:'Giriş Yap',message:'Hesabınıza giriş yaparak tüm özelliklere erişebilirsiniz'}
const customer = [
  {target:'notification',icon:MciBellOutline,title:'Bildirimler',message:'Randevu güncellemeleri ve önemli bildirimleri buradan takip edebilirsiniz'},
  {target:'favourite',icon:MciHeartOutline,title:'Favoriler',message:'Beğendiğiniz servisleri favorilere ekleyerek hızlıca ulaşabilirsiniz'},
]
const common = [
  {target:'appointments',icon:MciCalendar,title:'Randevularım',message:'Tüm randevularınızı buradan görüntüleyebilir ve yönetebilirsiniz'},
  {target:'assistant',icon:MciRobotOutline,title:'TamirHanem Asistan',message:'Yapay zeka destekli asistanımız ile sorularınızı sorun, aracınız hakkında bilgi alın'},
  {target:'campaigns',icon:MciTagOutline,title:'Kampanyalar',message:'Özel indirimler ve kampanyalardan yararlanın'},
  {target:'profile',icon:MciAccountOutline,title:'Profilim',message:'Araçlarınızı ekleyin, profilinizi düzenleyin'},
]

function findTarget(id:string){
  // The tab bar and the rail carry the same data-tour; pick the first one that is actually rendered (the other is display:none).
  return [...document.querySelectorAll<HTMLElement>('[data-tour="'+id+'"]')].find(el=>el.getClientRects().length>0) ?? null
}

export default function HomeTutorial({accountId}:{accountId?:number}) {
  const ready=useTutorialReady()
  const [step,setStep]=useState<number|null>(null)
  // The step belongs to one account: after a sign-out or another sign-in the guide closes and that account starts its own.
  const [owner,setOwner]=useState(accountId)
  if(owner!==accountId){setOwner(accountId);setStep(null)}
  const key='th-home-tour-'+(accountId || 'guest')
  const count=common.length+(accountId?customer.length:1)
  useEffect(()=>{
    if(!ready)return
    const session=token()
    let timer:ReturnType<typeof setTimeout>
    let interacted=false
    function consider(){
      clearTimeout(timer)
      timer=setTimeout(()=>{
        if (interacted || !navigator.onLine || document.hidden || session!==token() || !!accountId!==!!session) return
        try {
          if (!accountId && !localStorage.getItem('tamirhanem-intro-seen')) return
          const saved=localStorage.getItem(key)
          if(saved==='done' || document.querySelector('[data-modal-card],dialog[open],[aria-modal="true"]'))return
          if (![...(accountId?customer:[guest]),...common].every(item=>findTarget(item.target)?.getClientRects().length)) return
          const index=Number(saved)
          setStep(Number.isInteger(index) && index>=0 && index<count ? index : 0)
        } catch { /* Avoid repeating the guide on every visit if storage is blocked. */ }
      },500)
    }
    function interact(event:Event){
      if ((event.target as Element)?.closest?.('dialog')) return
      interacted=true
      clearTimeout(timer)
    }
    function finished(){interacted=false;consider()}
    function offline(){clearTimeout(timer);setStep(null)}
    function sync(event:StorageEvent){if(event.key===key && event.newValue==='done')offline()}
    consider()
    window.addEventListener('th-intro-finished',finished)
    window.addEventListener('storage',sync)
    window.addEventListener('offline',offline)
    window.addEventListener('online',consider)
    document.addEventListener('pointerdown',interact)
    document.addEventListener('keydown',interact)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('th-intro-finished',finished)
      window.removeEventListener('storage',sync)
      window.removeEventListener('offline',offline)
      window.removeEventListener('online',consider)
      document.removeEventListener('pointerdown',interact)
      document.removeEventListener('keydown',interact)
    }
  },[ready,accountId,count,key])

  const steps=accountId?[...customer,...common]:[guest,...common]
  // A guest has one step less than a customer: a step past the end is never drawn.
  if(!ready || step===null || owner!==accountId || step>=steps.length)return null
  function update(next:number|null){
    setStep(next)
    try {localStorage.setItem(key,next===null?'done':String(next))} catch { /* In-memory dismissal. */ }
  }
  return <Guide step={step} steps={steps} update={update}/>
}

function Guide({step,steps,update}:{step:number;steps:typeof common;update:(step:number|null)=>void}) {
  const ref=useRef<HTMLDialogElement>(null)
  const tip=useRef<HTMLDivElement>(null)
  const [rect,setRect]=useState<DOMRect>()
  const item=steps[step]
  const last=step===steps.length-1
  useLayoutEffect(()=>{
    const node=ref.current!
    const previous=document.documentElement.style.overflow
    node.showModal()
    document.documentElement.style.overflow='hidden'
    return ()=>{node.close();document.documentElement.style.overflow=previous}
  },[])
  useLayoutEffect(()=>{
    const target=findTarget(item.target)
    const card=tip.current!
    if(!target || !card)return
    if(!common.includes(item)) target.scrollIntoView({block:'center',behavior:'instant'})
    function measure(){
      if(!target)return
      const box=target.getBoundingClientRect()
      setRect(box)
      const left=Math.max(12,Math.min(window.innerWidth-card.offsetWidth-12,box.left+box.width/2-card.offsetWidth/2))
      const below=window.innerHeight-box.bottom-28
      const above=box.top-28
      card.style.maxHeight=Math.max(100,Math.max(above,below))+'px'
      const top=below>=above ? box.bottom+18 : box.top-card.offsetHeight-18
      card.style.left=left+'px'
      card.style.top=Math.max(8,top)+'px'
    }
    const observer=new ResizeObserver(measure)
    observer.observe(card)
    observer.observe(target)
    window.addEventListener('resize',measure)
    window.addEventListener('scroll',measure)
    measure()
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',measure)
      window.removeEventListener('scroll',measure)
    }
  },[item])
  return <dialog ref={ref} data-home-guide aria-label="Ana sayfa rehberi" className="fixed inset-0 m-0 h-dvh w-screen max-w-none max-h-none bg-transparent text-th-fg overflow-hidden backdrop:bg-transparent"
    onCancel={e=>{e.preventDefault();update(null)}}>
    {rect && <div aria-hidden data-tour-highlight={item.target} className="absolute rounded-2xl border-2 border-[#FBC300] shadow-[0_0_0_200vmax_rgba(0,0,0,.68)]"
      style={{left:rect.left-4,top:rect.top-4,width:rect.width+8,height:rect.height+8}}/>}
    <div ref={tip} className="absolute rounded-[14px] lg:rounded-2xl bg-white dark:bg-th-bg lg:bg-th-bg p-4 w-[min(320px,calc(100vw-24px))] lg:w-[min(350px,calc(100vw-24px))] shadow-xl max-h-[72dvh] overflow-auto">
      <div className="flex gap-3 items-center" aria-live="polite">
        <span className="grid size-11 shrink-0 place-items-center"><item.icon size={28} className="text-th-fg" aria-hidden/></span>
        <h2 className="text-base font-extrabold lg:text-lg lg:font-bold">{item.title}</h2>
      </div>
      <p className="mt-2 text-[13px] leading-[18px] max-lg:font-medium lg:text-sm lg:leading-5 text-th-fg-sub">{item.message}</p>
      <div className="flex items-center gap-3 my-3 text-xs">
        <span className="flex-1 min-w-0 rounded-full bg-[#FBC300]/20 h-[3px] lg:bg-th-fg/15 lg:h-2 overflow-hidden" role="progressbar" aria-label="Rehber ilerlemesi"
          aria-valuenow={step+1} aria-valuemin={0} aria-valuemax={steps.length}>
          <span className="block h-full bg-[#FBC300]" style={{width:100*(step+1)/steps.length+'%'}}/>
        </span>
        {step+1} / {steps.length}
      </div>
      <div className="flex items-center gap-1.5 text-[13px] lg:gap-2 lg:text-sm">
        {step>0 && <button className="inline-flex min-h-11 items-center gap-[3px] px-2.5 max-lg:rounded-[10px] max-lg:bg-[#6B7280]/10 max-lg:font-semibold max-lg:text-th-fg-sub lg:px-3" onClick={()=>update(step-1)}><MciArrowLeft size={18} aria-hidden className="lg:hidden"/>Geri</button>}
        <button className="min-h-11 px-3 ml-auto max-lg:ml-0 max-lg:flex-1 max-lg:rounded-[10px] max-lg:border-[1.5px] max-lg:border-[#FBC300]/30 max-lg:bg-[#FBC300]/5 max-lg:font-bold max-lg:text-th-fg-sub" onClick={()=>update(null)}>Geç</button>
        <button className={mobileButton+' max-lg:flex-1 max-lg:gap-[5px] max-lg:!rounded-[10px] max-lg:!px-3 max-lg:!font-extrabold'} onClick={()=>update(last?null:step+1)}>{last?'Tamamla':'İleri'}{last?<MciCheck size={18} aria-hidden className="lg:hidden"/>:<MciArrowRight size={18} aria-hidden className="lg:hidden"/>}</button>
      </div>
    </div>
  </dialog>
}
