'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, Info, Tags, X } from '@/components/icons'
import { useCampaigns } from '@/lib/useCampaigns'
import { useHomePanel } from '@/components/layout/useHomePanel'
import { Loader } from '@/components/shared/Loader'
import { detailCountdown, longDate, mediaUrl, percentText } from '@/lib/campaignRules'
import { mobileButton, panel } from '@/lib/mobil'
import { formatMoney } from '@/lib/homeRules'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import type { CampaignPayload } from '@/lib/serviceAvailability'
import type { PriceRow } from './ServiceChoices'

/** One look for the three quick actions under the hero (mobile service-detail). */
export const quickAction = 'flex min-w-0 flex-col items-center gap-1.5 px-1 py-1 text-xs font-bold text-th-fg disabled:opacity-50'
export const quickIcon = 'grid size-11 place-items-center rounded-full shadow-md '
export const quickGold = 'bg-gradient-to-b from-[#FFE27A] to-[#FFC507] text-[#5A5A5A]'

// Like mobile service-detail: the business's campaigns are fetched with the jwt, whatever the service flags say.
// The service flags are not a prop: no caller passes them (D1) and nothing here reads them.
export default function ServiceCampaigns({id,name,jwt}:{id:number; name:string; jwt?:string}) {
  const [open,setOpen] = useState(false)
  const close = useCallback(()=>setOpen(false),[])
  // Guests read the same list: the service dialog is public, the session only refines the rows.
  const result = useCampaigns('/api/campaigns?serviceId='+id, jwt)
  return <>
    <button type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}
      className={quickAction}>
      <span className={quickIcon+quickGold}><Tags size={20} aria-hidden/></span>Kampanyalar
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
        {loading ? <Loader label="Kampanyalar yükleniyor…" className="flex justify-center" />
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

/** Native dialog: Escape, focus and the backdrop come from the browser. */
export function Sheet({title,subtitle,onClose,children}:{title:string; subtitle?:string; onClose:()=>void; children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const node=ref.current
    node?.showModal()
    return ()=>node?.close()
  },[])
  return <dialog ref={ref} aria-label={title} className="m-auto w-[94vw] max-w-lg max-h-[85dvh] rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
    onCancel={event=>{event.preventDefault();onClose()}}
    onClose={()=>{if (!ref.current?.open) onClose()}}
    onClick={event=>{if (event.target===event.currentTarget) onClose()}}>
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-th-border/20 bg-th-bg p-4">
      <div className="min-w-0">
        <h2 className="text-lg font-bold break-words">{title}</h2>
        {subtitle && <p className="truncate text-sm text-th-fg-sub">{subtitle}</p>}
      </div>
      <button type="button" className="grid size-11 shrink-0 place-items-center" aria-label="Kapat" onClick={onClose}><X aria-hidden/></button>
    </div>
    <div className="space-y-4 p-4">{children}</div>
  </dialog>
}

const amountText=(c:CampaignPayload)=>c.discountType==='percentage' ? '%'+c.discountValue : formatMoney(c.discountValue)
// Mobile calls every other type "Müdavim" too; the web names only the two types it can be sure of.
const TYPE_NAMES:Partial<Record<CampaignPayload['campaignType'],string>>={first_wash:'İlk Yıkama',loyalty:'Müdavim'}

/** "Mevcut İndirimler": the offers of one row of the price list, cheapest first. */
export function ServiceDiscounts({row,onClose,state,onBook,onLogin}:{
  row?:PriceRow; onClose:()=>void
  // busy: the server is being asked for this click, the button waits; refusal: the server's reason, shown as an alert.
  state:(campaign:CampaignPayload)=>{enabled:boolean; reason:string|null; login?:boolean; busy?:boolean; refusal?:string|null}; onBook:(campaign:CampaignPayload)=>void
  onLogin?:()=>void
}) {
  const [info,setInfo] = useState<CampaignPayload>()
  if (!row?.offers.length) return null
  return <>
    <Sheet title="Mevcut İndirimler" subtitle={SERVICE_LABELS[row.key] || row.key} onClose={onClose}>
      {row.offers.map(({campaign,amount},index)=>{
        const {enabled,reason,login,busy,refusal}=state(campaign)
        return <article key={campaign.id} className={'space-y-3 rounded-2xl border p-4 '+(index===0?'border-brand-500':'border-th-border/20')}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              {index===0 && <span className="inline-block rounded-full bg-[#FFC507] px-2 py-0.5 text-[10px] font-bold text-slate-900">EN UYGUN</span>}
              <h3 className="font-bold break-words">{campaign.title}</h3>
              <p className="flex flex-wrap items-center gap-2 text-xs text-th-fg-sub">
                <strong className="rounded-lg bg-th-overlay/10 px-2 py-0.5 text-th-fg">{amountText(campaign)}</strong>
                {TYPE_NAMES[campaign.campaignType]}
              </p>
            </div>
            <button type="button" className="grid size-11 shrink-0 place-items-center" aria-haspopup="dialog" aria-label={campaign.title+' ayrıntıları'} onClick={()=>setInfo(campaign)}><Info size={20} aria-hidden/></button>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <s className="text-th-fg-sub">{formatMoney(row.price)}</s><ArrowRight size={13} aria-hidden/>
            <strong className="text-base">{formatMoney(amount)}</strong>
            <span className="ml-auto text-xs font-semibold text-emerald-700 dark:text-emerald-400">{formatMoney(row.price-amount)} tasarruf</span>
          </p>
          {reason && <p className="text-sm text-amber-800 dark:text-amber-400">{reason}</p>}
          {refusal && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{refusal}</p>}
          <div className="flex flex-wrap gap-2">
            {login && onLogin && <button type="button" className={mobileButton+' flex-1'} onClick={onLogin}>Giriş yap</button>}
            <button type="button" className={mobileButton+' '+(login && onLogin ? 'flex-1' : 'w-full')} disabled={!enabled} aria-busy={!!busy} onClick={()=>onBook(campaign)}>{busy?'Kontrol ediliyor…':'Randevu Al'}</button>
          </div>
        </article>
      })}
    </Sheet>
    {info && <CampaignInfo campaign={info} onClose={()=>setInfo(undefined)}/>}
  </>
}

function CampaignInfo({campaign,onClose}:{campaign:CampaignPayload; onClose:()=>void}) {
  const type=TYPE_NAMES[campaign.campaignType]
  const facts=[amountText(campaign), type && type+' Kampanyası', campaign.loyaltyWashCount && `(${campaign.loyaltyWashCount} yıkamada 1 ödül)`]
  return <Sheet title={campaign.title} subtitle={facts.filter(Boolean).join(' ')} onClose={onClose}>
    {campaign.description && <section><h3 className="font-bold">Açıklama</h3><p className="whitespace-pre-wrap break-words text-sm">{campaign.description}</p></section>}
    {campaign.terms && <section><h3 className="font-bold">Katılım Şartları</h3><p className="whitespace-pre-wrap break-words text-sm">{campaign.terms}</p></section>}
    {campaign.applicableServices.length>0 && <section>
      <h3 className="font-bold">Geçerli Hizmetler</h3>
      <ul className="mt-2 flex flex-wrap gap-2 text-sm">{campaign.applicableServices.map(key=><li key={key} className="rounded-full bg-th-overlay/10 px-3 py-1">{SERVICE_LABELS[key] || key}</li>)}</ul>
    </section>}
    {!campaign.description && !campaign.terms && <p className="text-sm">Bu kampanya için ek detay bulunmamaktadır.</p>}
    <button type="button" className={mobileButton+' w-full'} onClick={onClose}>Tamam</button>
  </Sheet>
}
