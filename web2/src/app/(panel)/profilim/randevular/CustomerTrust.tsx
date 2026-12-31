'use client'
import {useRef,useState,useEffect} from 'react'
import {IonClose,IonMedal,IonShieldCheckmark,IonStar,IonTrophy} from '@/components/icons/mobil'
import {api} from '@/lib/mobil'
import {labels,trustLevel,type Trust} from './TrustBadge'
import {Loader} from '@/components/shared/Loader'

type Reviews={count:number;average:number;comment:string}
// The name is the card title now (AppointmentList); the row keeps only the badge.
export default function CustomerTrust({service,profile:p}:{service:number;profile?:Trust}){
  const dialog=useRef<HTMLDialogElement>(null)
  const request=useRef(0)
  const [reviews,setReviews]=useState<Reviews|null>(null)
  const [failed,fail]=useState(false)
  const [score,setScore]=useState(0)
  const [open,setOpen]=useState(false)
  const value=p?.score??0
  const [label,color]=trustLevel(value)
  useEffect(()=>{
    if(!open)return
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setScore(value);return}
    const start=performance.now()
    let frame=0
    function tick(now:number){
      const t=Math.min(1,Math.max(0,(now-start)/550))
      setScore(Math.round(value*(1-(1-t)**3)))
      if(t<1)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[open,value])
  async function show(){
    if(!p)return
    const id=++request.current
    fail(false);setReviews(null)
    if(!dialog.current?.open){dialog.current?.showModal();setOpen(true)}
    try{
      const response=await api('customer-profile/detail/'+service+'/'+p.userId)
      if(id===request.current)setReviews(response.data)
    }catch{if(id===request.current)fail(true)}
  }
  return <div className="flex items-center justify-end gap-3">
    {p&&<>
      <button type="button" aria-label={'Müşteri güven puanı '+value} aria-haspopup="dialog" onClick={show}
        className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold" style={{color,backgroundColor:color+'15'}}>
        <IonShieldCheckmark size={15}/>{value}
      </button>
      <dialog ref={dialog} aria-label="Müşteri güven puanı" className="fixed inset-0 m-auto max-h-[85dvh] w-[92vw] max-w-sm rounded-3xl bg-white p-0 text-[#5A5A5A] backdrop:bg-slate-900/50"
        onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}
        onClose={()=>{request.current++;setOpen(false);setScore(0);setReviews(null)}}>
        <div className="relative space-y-4 p-4">
          <button type="button" aria-label="Pencereyi kapat" onClick={()=>dialog.current?.close()} className="absolute right-3 top-2 rounded-full bg-slate-100 p-2"><IonClose size={16}/></button>
          <div className="flex items-center gap-3 pr-6">
            <strong className="grid size-16 shrink-0 place-items-center rounded-full border-[3px] text-2xl" style={{color,borderColor:color,backgroundColor:color+'08'}}>{score}</strong>
            <div><h2 className="font-extrabold">{label}</h2><p className="text-xs text-slate-500">Güven Puanı</p>
              <div className="mt-1 flex flex-wrap gap-1">{p.badges.map((badge,i)=>{
                const Icon=badge==='gold'?IonTrophy:badge==='reliable'?IonShieldCheckmark:IonMedal
                return labels[badge]&&<span key={i} className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1 text-xs font-bold" style={{color:badge==='gold'?'#F59E0B':badge==='reliable'?'#10B981':'#64748B'}}><Icon size={12}/>{labels[badge]}</span>
              })}</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
            {[[p.completed,'Tamamlanan','#10B981'],[p.cancelled,'İptal','#EF4444'],[p.attendance.toFixed(0)+'%','Katılım','#3B82F6']].map(([n,title,c])=>
              <div key={title} className="rounded-xl py-3" style={{color:String(c),backgroundColor:c+'10'}}><strong className="block text-lg">{n}</strong>{title}</div>)}
          </div>
          {failed?<p role="alert">Bilgi bulunamadı. <button type="button" className="underline" onClick={show}>Tekrar dene</button></p>
            :!reviews?<Loader label="Yükleniyor…" className="flex justify-center" />:reviews.count>0?<div className="rounded-xl bg-slate-50 p-3 text-sm">
              <div className="flex items-center gap-2"><IonStar size={16} color="#F59E0B"/><strong>{reviews.average}</strong> ({reviews.count} değerlendirme)</div>
              {reviews.comment&&<blockquote className="mt-2 break-words italic">“{reviews.comment}”</blockquote>}
            </div>:null}
          <button type="button" className="min-h-11 w-full rounded-xl bg-[#FBC300] font-bold" onClick={()=>dialog.current?.close()}>Kapat</button>
        </div>
      </dialog>
    </>}
  </div>
}
