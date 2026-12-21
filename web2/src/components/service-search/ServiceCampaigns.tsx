'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useState } from 'react'
import { ChevronRight, Megaphone, X } from 'lucide-react'
import { useCampaigns } from '@/lib/useCampaigns'
import { useHomePanel } from '@/components/layout/useHomePanel'
import { detailCountdown, longDate, mediaUrl, percentText } from '@/lib/campaignRules'
import { mobileButton, panel } from '@/lib/mobil'

export default function ServiceCampaigns({id,name,jwt}:{id:number; name:string; jwt?:string}) {
  const [open,setOpen] = useState(false)
  const close = useCallback(()=>setOpen(false),[])
  const result = useCampaigns(jwt ? '/api/campaigns?serviceId='+id : null, jwt)
  return <>
    <button type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}
      className="flex items-center justify-center gap-2 border border-th-border/20 py-3 rounded-xl font-medium text-sm hover:border-brand-500/30 hover:text-brand-500">
      <Megaphone className="w-4 h-4"/>Kampanyalar
    </button>
    {open && <CampaignPanel name={name} result={result} close={close}/>}
  </>
}

function CampaignPanel({name,result,close}:{name:string; result:ReturnType<typeof useCampaigns>; close:()=>void}) {
  const {ref,leaving,dismiss} = useHomePanel(close)
  const {loading,error,campaigns,refresh} = result
  return <dialog ref={ref} aria-labelledby="service-campaign-title"
    className="m-auto w-[94vw] max-w-lg max-h-[85dvh] rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
    onCancel={event=>{event.preventDefault();dismiss()}}
    onClick={event=>{if (event.target===event.currentTarget) dismiss()}}>
    <div inert={leaving}>
      <div className="sticky top-0 z-10 bg-th-bg flex items-center justify-between border-b border-th-border/20 p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold" id="service-campaign-title">Aktif Kampanyalar</h2>
          <p className="text-sm text-th-fg-sub truncate">{name}</p>
        </div>
        <button autoFocus type="button" className="grid size-11 shrink-0 place-items-center" aria-label="Kapat" onClick={()=>dismiss()}><X/></button>
      </div>
      <div className="space-y-3 p-4">
        {loading ? <p role="status">Kampanyalar yükleniyor…</p>
          : error ? <div className="space-y-3"><p role="alert">{error}</p><button type="button" onClick={refresh} className={mobileButton}>Tekrar dene</button></div>
          : !campaigns.length ? <div className="space-y-3 text-center py-6">
            <h3 className="font-bold">Aktif Kampanya Yok</h3>
            <p className="text-sm text-th-fg-sub">Bu servis şu anda aktif bir kampanya sunmuyor. Yeni kampanyalar eklendiğinde bildirim alabilirsiniz.</p>
            <button type="button" onClick={()=>dismiss()} className={mobileButton}>Tamam</button>
          </div> : campaigns.map(c=>{
            const image=mediaUrl(c.campaign_image)
            const countdown=detailCountdown(c.end_date)
            const discount=percentText(c)
            return <button type="button" key={c.id} className={panel+' block w-full text-left overflow-hidden !p-0'}
              onClick={()=>dismiss('/firsatlar/kampanya/'+c.id)}>
              <span className="relative flex min-h-32 flex-col justify-between gap-6 bg-slate-800 text-white p-4">
                {image && <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-50"/>}
                <span className="relative flex items-center justify-between gap-2">
                  {discount && <strong className="rounded-full bg-[#FFC507] px-3 py-1 text-slate-950">{discount}</strong>}
                  {countdown?.urgent && <span className="rounded-full bg-red-700 px-3 py-1 text-sm">{countdown.text}</span>}
                </span>
                <strong className="relative text-lg line-clamp-2 break-words">{c.title}</strong>
              </span>
              {c.description && <span className="line-clamp-2 break-words px-4 text-sm">{c.description}</span>}
              <span className="flex items-center justify-between px-4 pb-4 gap-2 text-xs">
                <span className="text-th-fg-sub">{c.start_date && longDate(c.start_date)+' – '}{longDate(c.end_date)}</span>
                <span className="inline-flex items-center font-bold">Detaylar<ChevronRight size={16}/></span>
              </span>
            </button>
          })}
      </div>
    </div>
  </dialog>
}
