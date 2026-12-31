'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { IonClose, IonGridOutline, IonInformationCircle, IonInformationCircleOutline, IonTimeOutline, MciArrowLeft, MciCarWash } from '@/components/icons/mobil'
import { useHomePanel } from '@/components/layout/useHomePanel'
import { useDiscountRights } from '@/lib/useWashRewards'
import { api, login, mobileButton as btn, token } from '@/lib/mobil'
import { useCampaignGate } from '@/lib/useCampaignGate'
import { type CampaignContext } from '@/lib/discovery'
import { happyState, happyWindow, normalizeCampaign } from '@/lib/homeRules'
import { discountAccess } from '@/lib/discountRights'
import {
  discountBadge, firstWashUsedFromStatus, ineligibleHint, lastValidText, loyaltyProgress, money,
  serviceNames, sheetTitle, termsText, typeLabel, untilText, type BusinessCampaign,
} from '@/lib/campaignRules'

type Props = {
  id:number
  name:string
  subtitle:string
  sample?:boolean
  campaigns:BusinessCampaign[]
  signedIn:boolean
  ctx:CampaignContext|null
  close:()=>void
}
/** Below lg: the colour of a campaign type (CarWashHome.tsx campaignTypeColor), dark enough for its text and for white on it. */
const TYPE_TONES:Record<string,[pill:string,badge:string]>={
  first_wash:['max-lg:bg-[#00D4AA]/10 max-lg:text-teal-700 dark:max-lg:text-teal-300','max-lg:bg-teal-700'],
  loyalty:['max-lg:bg-[#667EEA]/10 max-lg:text-indigo-700 dark:max-lg:text-indigo-300','max-lg:bg-indigo-600'],
  happy_hours:['max-lg:bg-[#FBC300]/10 max-lg:text-amber-800 dark:max-lg:text-amber-300','max-lg:bg-amber-700'],
}
const OTHER_TONE:[string,string]=['max-lg:bg-[#FF6B6B]/10 max-lg:text-red-700 dark:max-lg:text-red-300','max-lg:bg-red-600']
const vehicleLabels:Record<string,string>={otomobil:'Otomobil',suv:'SUV',minibus:'Minibüs',pickup:'Pickup'}

export default function DiscountPanel({id,name,subtitle,sample,campaigns,signedIn,ctx,close}:Props) {
  const {ref,leaving,dismiss} = useHomePanel(close)
  const [info,setInfo] = useState<number|null>(null)
  const [now,tick] = useState(Date.now)
  const action = useRef(false)
  const gate = useCampaignGate()
  const rights = useDiscountRights(id,signedIn,ctx,campaigns.some(c=>c.campaignType==='first_wash'),
    campaigns.some(c=>c.campaignType==='loyalty'))
  const used = signedIn && (rights.status ? firstWashUsedFromStatus(rights.status) : ctx?.firstWashUsed.has(id))
  const visible = campaigns.filter(c=>!(used && c.campaignType==='first_wash'))
  const selected = visible.find(c=>c.id===info)
  const back = () => selected ? setInfo(null) : dismiss()

  // Give focus back to the button that opened the sheet while the sheet is still in the page. A login window opened
  // from here waits for the modal dialog to go and then takes the focused element as its own opener.
  useLayoutEffect(()=>{
    const dialog=ref.current
    const opener=document.activeElement as HTMLElement|null
    return ()=>{
      dialog?.close()
      if (opener?.isConnected && opener!==document.body) opener.focus({preventScroll:true})
    }
  },[ref])

  useEffect(()=>{
    const ends=campaigns.map(c=>Date.parse(c.endDate || '')).filter(t=>t>now)
    const nextMinute = now + (60000 - now % 60000)
    const refresh=()=>tick(Date.now())
    const timer=setTimeout(refresh,Math.max(0,Math.min(nextMinute,...ends)-Date.now()))
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[campaigns,now])
  useEffect(()=>{
    ref.current?.scrollTo(0,0)
    ref.current?.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll:true})
  },[ref,selected?.id])

  function showCampaign(c:BusinessCampaign) {
    const state=discountAccess(c,id,!!sample,signedIn,rights,now)
    const progress=rights.status ? loyaltyProgress(c,rights.status.total_washes) : null
    const hint=state.eligible ? null : ineligibleHint(state.reason,progress)
    const campaign=normalizeCampaign(c)
    const windowText=happyWindow(campaign)
    const live=happyState(campaign,now)
    // While the right is being checked, or could not be checked, the hint says so; "you cannot use it" would be a guess.
    const unknown=(rights.loading || rights.failed) && (c.campaignType==='first_wash' || c.campaignType==='loyalty')
    const [pill,badge]=TYPE_TONES[c.campaignType || ''] ?? OTHER_TONE
    const refused=gate.refusal?.id===c.id ? gate.refusal.reason : null
    function book(){
      // The session is read at the click, not when the sheet opened: another tab may have signed in or out since.
      // The server decides and the click is counted for the account signed in now, never for the old one.
      const session=token()
      if (action.current || gate.busy!=null || refused || !discountAccess(c,id,!!sample,signedIn,rights).eligible) return
      action.current=true
      const go=()=>{
        void api('/api/home?kind=click&id='+c.id,'POST',{},session).catch(()=>{})
        dismiss('/randevu?serviceId='+id+'&campaign='+c.id)
      }
      // The server's decision for a signed-in customer, asked once per click (src/lib/useCampaignGate.ts); a guest goes on as before.
      void gate.ask(c.id,session,go).then(went=>{if (!went) action.current=false})
    }
    // Mobile (CarWashHome.tsx campaign card, onPress={openInfoFor}): a tap on the card opens its terms. A tap on one of
    // the card's own buttons stays that button's; the "Kullanım Koşulları" button is the same path for the keyboard.
    return <li key={c.id} className={'space-y-3 rounded-2xl border border-th-border/20 p-4 max-lg:rounded-[14px] max-lg:border-[#F0F0F0] max-lg:p-3.5 max-lg:shadow-[0_2px_8px_rgba(90,90,90,0.06)] dark:max-lg:border-th-border/20'+(selected?'':' cursor-pointer')}
      onClick={selected ? undefined : e=>{if (!(e.target as Element).closest('button,a')) setInfo(c.id)}}>
      <p className={'!mb-2.5 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold lg:hidden '+pill}><span className="size-1.5 rounded-full bg-current" aria-hidden/>{typeLabel(c.campaignType)}</p>
      <div className="flex items-start gap-3 max-lg:!mt-0 max-lg:items-center">
        <span className={'rounded-xl bg-red-700 px-2 py-2 text-center text-sm font-bold text-white max-lg:min-w-[55px] max-lg:shrink-0 max-lg:rounded-[10px] max-lg:px-3 max-lg:text-base max-lg:font-extrabold max-lg:leading-5 '+badge}>
          {discountBadge(c.discountType,c.discountValue)}
          <span className="block text-[10px] tracking-wide max-lg:text-[8px] max-lg:font-semibold max-lg:leading-[10px] max-lg:tracking-normal">İNDİRİM</span>
        </span>
        <div className="min-w-0 flex-1 break-words">
          <p className="text-xs font-semibold text-th-fg-sub max-lg:hidden">{typeLabel(c.campaignType)}</p>
          <h3 className="font-bold max-lg:text-sm max-lg:font-semibold">{c.title}</h3>
          {!selected && !!c.applicableServices?.length && <p className="text-sm text-th-fg-sub max-lg:mt-[3px] max-lg:truncate max-lg:text-xs">{serviceNames(c.applicableServices)}</p>}
        </div>
      </div>
      {windowText && <p className="flex items-center gap-2 text-sm max-lg:gap-1 max-lg:text-[11px] max-lg:font-semibold"><IonTimeOutline size={16} className="shrink-0 max-lg:size-[11px]" aria-hidden/><span>{windowText}{live && <span className="font-semibold" style={{color:live==='active'?'#10B981':'#FBC300'}}>{live==='active'?' · Şu an aktif':' · Yakında'}</span>}</span></p>}
      {selected && <div className="space-y-2 text-sm">
        <p>{termsText(c.campaignType)}</p>
        {!!c.applicableServices?.length && <p><strong className="block">Geçerli Hizmetler</strong>{serviceNames(c.applicableServices)}</p>}
        {!!c.applicableVehicleTypes?.length && <p><strong className="block">Araç tipleri</strong>{c.applicableVehicleTypes.map(t=>vehicleLabels[t] || t).join(', ')}</p>}
        {Number(c.minOrderAmount)>0 && <p>Minimum sepet tutarı {money(Number(c.minOrderAmount))}</p>}
        {Number(c.maxDiscountAmount)>0 && <p>En fazla {money(Number(c.maxDiscountAmount))} indirim</p>}
      </div>}
      {c.endDate && <p className="text-xs text-th-fg-sub max-lg:flex max-lg:items-center max-lg:gap-1 max-lg:border-t max-lg:border-[#F5F5F5] max-lg:pt-2.5 max-lg:text-[11px] dark:max-lg:border-th-border/10"><IonTimeOutline size={12} className="lg:hidden" aria-hidden/>{selected ? lastValidText(c.endDate) : untilText(c.endDate)}</p>}
      {!selected && <p className="text-xs text-th-fg-sub max-lg:!mt-1.5 max-lg:flex max-lg:items-center max-lg:gap-1 max-lg:text-[11px] max-lg:font-medium"><IonInformationCircleOutline size={14} className="lg:hidden" aria-hidden/>Detaylar için karta dokun</p>}
      {hint && <p className="rounded-xl bg-th-fg/5 p-2 text-sm max-lg:text-[11px] max-lg:leading-[15px]"><IonInformationCircle size={12} className="float-left mr-1.5 mt-px text-slate-400 lg:hidden" aria-hidden/>{!unknown && <strong className="block">Bu fırsattan yararlanamıyorsun</strong>}{hint}</p>}
      {refused && <p role="alert" className="rounded-xl bg-th-fg/5 p-2 text-sm">{refused}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {!selected && <button type="button" className="min-h-11 font-semibold underline" onClick={()=>setInfo(c.id)}>Kullanım Koşulları</button>}
        {!signedIn && c.campaignType==='loyalty' && <button type="button" className="min-h-11 underline" onClick={()=>{dismiss(); login()}}>Giriş yap</button>}
        <button type="button" className={btn+(selected?' flex-1':'')} disabled={!state.eligible || gate.busy!=null || !!refused} aria-busy={gate.busy===c.id} onClick={book}>{gate.busy===c.id ? 'Kontrol ediliyor…' : 'Randevu Al'}</button>
      </div>
    </li>
  }

  return <dialog ref={ref} aria-labelledby="discount-title" onCancel={e=>{e.preventDefault();back()}}
    onClick={e=>{if(e.target===e.currentTarget)back()}}
    className="mx-auto !mt-auto !mb-0 max-h-[88dvh] w-full max-w-lg rounded-t-3xl bg-th-bg text-th-fg backdrop:bg-black/55 lg:!mb-auto lg:rounded-3xl max-lg:rounded-t-[20px] max-lg:bg-white dark:max-lg:bg-th-bg">
    <div inert={leaving}>
      <header className="sticky top-0 z-10 flex gap-2 items-center bg-th-bg p-4 border-b border-th-border/20 max-lg:gap-3 max-lg:border-0 max-lg:bg-white max-lg:pb-3 max-lg:pt-7 max-lg:before:absolute max-lg:before:left-1/2 max-lg:before:top-2 max-lg:before:h-1 max-lg:before:w-9 max-lg:before:-translate-x-1/2 max-lg:before:rounded-full max-lg:before:bg-th-border/15 dark:max-lg:bg-th-bg">
        {selected ? <button type="button" aria-label="İndirimlere dön" className="grid place-items-center size-11" onClick={back}><MciArrowLeft aria-hidden/></button>
          : <span className="grid size-[50px] shrink-0 place-items-center rounded-xl bg-[#FFF0F0] text-[#FF6B6B] dark:bg-red-500/10 lg:contents" aria-hidden><MciCarWash className="shrink-0 lg:text-th-fg" size={24}/></span>}
        <div className="min-w-0 flex-1">
          <h2 id="discount-title" className="truncate font-bold text-lg max-lg:text-base">{selected?'Kullanım Koşulları':name}</h2>
          <p className="truncate text-sm text-th-fg-sub max-lg:text-xs">{selected?name:subtitle}</p>
        </div>
        <button type="button" aria-label="Kapat" className="grid place-items-center size-11" onClick={()=>dismiss()}><IonClose size={24} aria-hidden/></button>
      </header>
      <div className="space-y-3 p-4 pb-6">
        {rights.failed && <div role="alert" className="text-sm">Kampanya hakkınız doğrulanamadı. <button type="button" className="min-h-11 underline" onClick={rights.retry}>Tekrar dene</button></div>}
        {!visible.length ? <div className="py-4 text-center space-y-3">
          <strong>{used?'Kampanyayı daha önce kullandın':'Aktif kampanya bulunmuyor.'}</strong>
          <p className="text-sm text-th-fg-sub">{used?'Bu servisin ilk yıkama fırsatı artık geçerli değil. ':''}Yeni bir kampanya yayınlandığında burada görünecek.</p>
          <button type="button" className={btn} onClick={()=>dismiss()}><IonGridOutline size={14} className="mr-1.5 lg:hidden" aria-hidden/>Diğer Kampanyaları Gör</button>
        </div> : <>
          {!selected && <p className="font-semibold max-lg:text-sm">{sheetTitle({campaignCount:visible.length})}</p>}
          <ul className="space-y-3">{selected?showCampaign(selected):visible.map(showCampaign)}</ul>
        </>}
      </div>
    </div>
  </dialog>
}
