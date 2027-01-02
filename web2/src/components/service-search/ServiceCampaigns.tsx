'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  IonArrowForward, IonCalendarOutline, IonClose, IonInformationCircleOutline, IonMegaphone, IonPricetag, IonPricetags, IonPricetagsOutline,
  IonTimeOutline, MciArrowDown, MciFire, MciMedal, MciStarCircle, MciTagMultiple,
} from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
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
export const quickGold = 'bg-gradient-to-b from-[#FFE27A] to-[#FBC300] text-[#5A5A5A]'

// Mobile windows (modalContent, campaignModalContent): below lg a sheet at the bottom edge, radius 24; the round close button is 44px.
const bottomSheet = 'max-lg:!mb-0 max-lg:w-full max-lg:rounded-b-none max-lg:bg-white dark:max-lg:bg-th-bg'
const closeButton = 'grid size-11 shrink-0 place-items-center max-lg:rounded-full max-lg:bg-[#F5F7FB] max-lg:text-[#4B5563] dark:max-lg:bg-th-overlay/10 dark:max-lg:text-th-fg'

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
      <span className={quickIcon+quickGold}><MciTagMultiple size={20} aria-hidden/></span>Kampanyalar
    </button>
    {open && <CampaignPanel name={name} result={result} close={close}/>}
  </>
}

function CampaignPanel({name,result,close}:{name:string; result:ReturnType<typeof useCampaigns>; close:()=>void}) {
  const {ref,leaving,dismiss} = useHomePanel(close)
  const {loading,error,campaigns,refresh} = result
  return <dialog ref={ref} aria-labelledby="service-campaign-title"
    className={'m-auto w-[94vw] max-w-lg max-h-[85dvh] rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50 '+bottomSheet}
    onCancel={event=>{event.preventDefault();dismiss()}}
    onClick={event=>{if (event.target===event.currentTarget) dismiss()}}>
    <div inert={leaving}>
      <div className="sticky top-0 z-10 bg-th-bg flex items-center justify-between border-b border-th-border/20 p-4 max-lg:border-0 max-lg:bg-white max-lg:px-5 max-lg:pt-5 dark:max-lg:bg-th-bg">
        <span className="mr-3 grid size-11 shrink-0 place-items-center rounded-full bg-[#FFF6D8] text-[#E6B006] dark:bg-brand-500/15 lg:hidden" aria-hidden><IonPricetag size={20}/></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold" id="service-campaign-title">Aktif Kampanyalar</h2>
          <p className="text-sm text-th-fg-sub truncate max-lg:mt-0.5 max-lg:text-[13px]">{name}</p>
        </div>
        <button autoFocus type="button" className={closeButton} aria-label="Kapat" onClick={()=>dismiss()}><IonClose size={22} aria-hidden/></button>
      </div>
      <div className="space-y-3 p-4 max-lg:space-y-4 max-lg:px-5 max-lg:pb-10 max-lg:pt-1">
        {loading ? <Loader label="Kampanyalar yükleniyor…" className="flex justify-center" />
          : error ? <div className="space-y-3"><p role="alert">{error}</p><button type="button" onClick={refresh} className={mobileButton}>Tekrar dene</button></div>
          : !campaigns.length ? <div className="space-y-3 text-center py-6 max-lg:px-6">
            <span className="mx-auto !mb-4 grid size-[92px] place-items-center rounded-full border border-[#FBC300]/25 bg-[#FBC300]/10 text-[#FBC300] lg:hidden" aria-hidden><IonPricetagsOutline size={48}/></span>
            <h3 className="font-bold max-lg:text-lg">Aktif Kampanya Yok</h3>
            <p className="text-sm text-th-fg-sub max-lg:text-[13px] max-lg:leading-5">Bu servis şu anda aktif bir kampanya sunmuyor. Yeni kampanyalar eklendiğinde bildirim alabilirsiniz.</p>
            <button type="button" onClick={()=>dismiss()} className={mobileButton+' max-lg:!mt-5 max-lg:rounded-3xl max-lg:px-9 max-lg:text-[15px] max-lg:font-bold'}>Tamam</button>
          </div> : campaigns.map(c=>{
            const image=mediaUrl(c.campaign_image)
            const countdown=detailCountdown(c.end_date)
            const discount=percentText(c)
            return <button type="button" key={c.id} className={panel+' block w-full text-left overflow-hidden !p-0 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-[0_6px_16px_rgba(90,90,90,0.12)] dark:max-lg:border'}
              onClick={()=>dismiss('/firsatlar/kampanya/'+c.id)}>
              <span className={cn('relative flex min-h-32 flex-col justify-between gap-6 bg-slate-800 text-white p-4 max-lg:h-[180px] max-lg:p-3', !image && 'max-lg:bg-gradient-to-br max-lg:from-[#FFE082] max-lg:to-[#FBC300]')}>
                {image && <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-50 max-lg:opacity-100"/>}
                {!image && <IonMegaphone size={48} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#5A5A5A]/40 lg:hidden" aria-hidden/>}
                <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-b from-transparent to-black/75 lg:hidden" aria-hidden/>
                <span className="relative flex items-center justify-between gap-2 max-lg:flex-row-reverse max-lg:items-start">
                  {discount && <strong className="rounded-full bg-[#FBC300] px-3 py-1 text-mobile-text max-lg:rounded-xl max-lg:bg-red-600 max-lg:py-1.5 max-lg:text-center max-lg:font-extrabold max-lg:leading-5 max-lg:text-white">{discount}<span className="block text-[9px] font-semibold leading-[10px] lg:hidden" aria-hidden>İNDİRİM</span></strong>}
                  {countdown?.urgent && <span className="rounded-full bg-red-700 px-3 py-1 text-sm max-lg:mr-auto max-lg:inline-flex max-lg:items-center max-lg:gap-1 max-lg:rounded-[10px] max-lg:px-2.5 max-lg:text-[11px] max-lg:font-bold"><IonTimeOutline size={12} className="lg:hidden" aria-hidden/>{countdown.text}</span>}
                </span>
                <strong className="relative text-lg line-clamp-2 break-words max-lg:font-extrabold max-lg:leading-6">{c.title}</strong>
              </span>
              {c.description && <span className="line-clamp-2 break-words px-4 text-sm max-lg:px-3.5 max-lg:text-[13px] max-lg:leading-[19px]">{c.description}</span>}
              <span className="flex items-center justify-between px-4 pb-4 gap-2 text-xs max-lg:px-3.5 max-lg:pb-3.5">
                <span className="text-th-fg-sub max-lg:font-medium"><IonCalendarOutline size={14} className="mr-[5px] inline align-[-2px] lg:hidden" aria-hidden/>{c.start_date && longDate(c.start_date)+' – '}{longDate(c.end_date)}</span>
                <span className="inline-flex shrink-0 items-center gap-1.5 font-bold max-lg:rounded-[10px] max-lg:bg-[#FFF6D8] max-lg:px-3.5 max-lg:py-2 max-lg:text-[13px] max-lg:text-[#8A6A00] dark:max-lg:bg-brand-500/15 dark:max-lg:text-mobile-brand">Detaylar<IonArrowForward size={16} aria-hidden/></span>
              </span>
            </button>
          })}
      </div>
    </div>
  </dialog>
}

/** Native dialog: Escape, focus and the backdrop come from the browser. */
export function Sheet({title,subtitle,icon,center,onClose,children}:{title:string; subtitle?:string; icon?:ReactNode; center?:boolean; onClose:()=>void; children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const node=ref.current
    node?.showModal()
    return ()=>node?.close()
  },[])
  return <dialog ref={ref} aria-label={title} className={'m-auto w-[94vw] max-w-lg max-h-[85dvh] rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50 '+(center ? 'max-lg:max-w-md max-lg:rounded-[20px] max-lg:bg-white dark:max-lg:bg-th-bg' : bottomSheet)}
    onCancel={event=>{event.preventDefault();onClose()}}
    onClose={()=>{if (!ref.current?.open) onClose()}}
    onClick={event=>{if (event.target===event.currentTarget) onClose()}}>
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-th-border/20 bg-th-bg p-4 max-lg:border-0 max-lg:bg-white max-lg:px-5 max-lg:pb-3 max-lg:pt-5 dark:max-lg:bg-th-bg">
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-bold break-words">{title}</h2>
        {subtitle && <p className="truncate text-sm text-th-fg-sub max-lg:text-xs max-lg:font-medium">{subtitle}</p>}
      </div>
      <button type="button" className={closeButton} aria-label="Kapat" onClick={onClose}><IonClose size={24} aria-hidden/></button>
    </div>
    <div className={'space-y-4 p-4 max-lg:px-5 max-lg:pt-3 '+(center ? 'max-lg:pb-5' : 'max-lg:pb-10')}>{children}</div>
  </dialog>
}

const amountText=(c:CampaignPayload)=>c.discountType==='percentage' ? '%'+c.discountValue : formatMoney(c.discountValue)
// Mobile calls every other type "Müdavim" too; the web names only the two types it can be sure of.
const TYPE_NAMES:Partial<Record<CampaignPayload['campaignType'],string>>={first_wash:'İlk Yıkama',loyalty:'Müdavim'}

/** Below lg: the colours of a row (service-detail.tsx discountModalItem): the cheapest pink, first wash green, the rest indigo.
 *  Text tones are one step darker than the app's, which are under 4.5:1 on white. */
const TONES = {
  best: { edge: 'max-lg:!border-pink-500/20 max-lg:!border-l-pink-500 max-lg:bg-[#FFF5F9] dark:max-lg:bg-pink-500/10', tint: 'max-lg:bg-pink-500/10 max-lg:text-pink-700 dark:max-lg:text-pink-300', text: 'max-lg:text-pink-700 dark:max-lg:text-pink-300' },
  first: { edge: 'max-lg:!border-l-emerald-500', tint: 'max-lg:bg-emerald-500/10 max-lg:text-emerald-700 dark:max-lg:text-emerald-400', text: 'max-lg:text-emerald-700 dark:max-lg:text-emerald-400' },
  other: { edge: 'max-lg:!border-l-indigo-500', tint: 'max-lg:bg-indigo-500/10 max-lg:text-indigo-700 dark:max-lg:text-indigo-300', text: 'max-lg:text-emerald-700 dark:max-lg:text-emerald-400' },
}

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
    <Sheet title="Mevcut İndirimler" subtitle={SERVICE_LABELS[row.key] || row.key} onClose={onClose}
      icon={<IonPricetags size={22} className="shrink-0 text-emerald-600 lg:hidden" aria-hidden/>}>
      {row.offers.map(({campaign,amount},index)=>{
        const {enabled,reason,login,busy,refusal}=state(campaign)
        const tone=index===0 ? TONES.best : campaign.campaignType==='first_wash' ? TONES.first : TONES.other
        const Icon=campaign.campaignType==='first_wash' ? MciStarCircle : MciMedal
        return <article key={campaign.id} className={'space-y-3 rounded-2xl border p-4 max-lg:relative max-lg:border-l-4 max-lg:p-3.5 max-lg:shadow-[0_3px_8px_rgba(90,90,90,0.08)] '+tone.edge+' '+(index===0?'border-brand-500':'border-th-border/20')}>
          <div className="flex items-start gap-3 max-lg:items-center max-lg:gap-2.5">
            <span className={'grid size-10 shrink-0 place-items-center rounded-xl lg:hidden '+tone.tint} aria-hidden><Icon size={20}/></span>
            <div className="min-w-0 flex-1 space-y-1">
              {index===0 && <span className="inline-block rounded-full bg-[#FBC300] px-2 py-0.5 text-[10px] font-bold text-mobile-text max-lg:absolute max-lg:-top-2.5 max-lg:left-[18px] max-lg:inline-flex max-lg:items-center max-lg:gap-[3px] max-lg:rounded-lg max-lg:bg-pink-600 max-lg:text-[9px] max-lg:font-extrabold max-lg:tracking-wide max-lg:text-white"><MciFire size={10} className="lg:hidden" aria-hidden/>EN UYGUN</span>}
              <h3 className="font-bold break-words max-lg:text-sm max-lg:font-semibold">{campaign.title}</h3>
              <p className="flex flex-wrap items-center gap-2 text-xs text-th-fg-sub">
                <strong className={'rounded-lg bg-th-overlay/10 px-2 py-0.5 text-th-fg max-lg:rounded-md max-lg:font-extrabold '+tone.tint}>{amountText(campaign)}</strong>
                {TYPE_NAMES[campaign.campaignType]}
              </p>
            </div>
            <button type="button" className="grid size-11 shrink-0 place-items-center" aria-haspopup="dialog" aria-label={campaign.title+' ayrıntıları'} onClick={()=>setInfo(campaign)}><IonInformationCircleOutline size={22} className={tone.text} aria-hidden/></button>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm max-lg:gap-1.5 max-lg:border-t max-lg:border-black/5 max-lg:pt-2.5 dark:max-lg:border-th-border/10">
            <s className="text-th-fg-sub">{formatMoney(row.price)}</s><IonArrowForward size={12} aria-hidden/>
            <strong className={'text-base '+tone.text}>{formatMoney(amount)}</strong>
            <span className={'ml-auto inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 max-lg:rounded-lg max-lg:px-1.5 max-lg:py-[3px] max-lg:text-[11px] max-lg:font-bold '+(index===0 ? tone.tint : 'max-lg:bg-emerald-500/10')}><MciArrowDown size={9} className="lg:hidden" aria-hidden/>{formatMoney(row.price-amount)} tasarruf</span>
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
  return <Sheet center title={campaign.title} subtitle={facts.filter(Boolean).join(' ')} onClose={onClose}>
    {campaign.description && <section><h3 className="font-bold max-lg:mb-1.5 max-lg:text-[13px]">Açıklama</h3><p className="whitespace-pre-wrap break-words text-sm max-lg:text-[13px] max-lg:leading-5 max-lg:text-th-fg-sub">{campaign.description}</p></section>}
    {campaign.terms && <section><h3 className="font-bold max-lg:mb-1.5 max-lg:text-[13px]">Katılım Şartları</h3><p className="whitespace-pre-wrap break-words text-sm max-lg:text-[13px] max-lg:leading-5 max-lg:text-th-fg-sub">{campaign.terms}</p></section>}
    {campaign.applicableServices.length>0 && <section>
      <h3 className="font-bold max-lg:text-[13px]">Geçerli Hizmetler</h3>
      <ul className="mt-2 flex flex-wrap gap-2 text-sm">{campaign.applicableServices.map(key=><li key={key} className="rounded-full bg-th-overlay/10 px-3 py-1 max-lg:rounded-[10px] max-lg:border max-lg:border-emerald-500/20 max-lg:bg-[#F0FDF4] max-lg:py-1.5 max-lg:text-xs max-lg:font-semibold max-lg:text-emerald-700 dark:max-lg:bg-emerald-500/10 dark:max-lg:text-emerald-400">{SERVICE_LABELS[key] || key}</li>)}</ul>
    </section>}
    {!campaign.description && !campaign.terms && <p className="text-sm">Bu kampanya için ek detay bulunmamaktadır.</p>}
    <button type="button" className={mobileButton+' w-full max-lg:min-h-12 max-lg:rounded-[14px] max-lg:bg-[#F5F7FB] max-lg:text-[15px] max-lg:text-[#4B5563] max-lg:shadow-none dark:max-lg:bg-th-overlay/10 dark:max-lg:text-th-fg'} onClick={onClose}>Tamam</button>
  </Sheet>
}
