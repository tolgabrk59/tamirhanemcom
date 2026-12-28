'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Clock, Tag, X } from '@/components/icons'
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
    return <li key={c.id} className={'space-y-3 rounded-2xl border border-th-border/20 p-4'+(selected?'':' cursor-pointer')}
      onClick={selected ? undefined : e=>{if (!(e.target as Element).closest('button,a')) setInfo(c.id)}}>
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-red-700 px-2 py-2 text-center text-sm font-bold text-white">
          {discountBadge(c.discountType,c.discountValue)}
          <span className="block text-[10px] tracking-wide">İNDİRİM</span>
        </span>
        <div className="min-w-0 flex-1 break-words">
          <p className="text-xs font-semibold text-th-fg-sub">{typeLabel(c.campaignType)}</p>
          <h3 className="font-bold">{c.title}</h3>
          {!selected && !!c.applicableServices?.length && <p className="text-sm text-th-fg-sub">{serviceNames(c.applicableServices)}</p>}
        </div>
      </div>
      {windowText && <p className="flex items-center gap-2 text-sm"><Clock size={16}/><span>{windowText}{live && <span className="font-semibold" style={{color:live==='active'?'#10B981':'#FFB800'}}>{live==='active'?' · Şu an aktif':' · Yakında'}</span>}</span></p>}
      {selected && <div className="space-y-2 text-sm">
        <p>{termsText(c.campaignType)}</p>
        {!!c.applicableServices?.length && <p><strong className="block">Geçerli Hizmetler</strong>{serviceNames(c.applicableServices)}</p>}
        {!!c.applicableVehicleTypes?.length && <p><strong className="block">Araç tipleri</strong>{c.applicableVehicleTypes.map(t=>vehicleLabels[t] || t).join(', ')}</p>}
        {Number(c.minOrderAmount)>0 && <p>Minimum sepet tutarı {money(Number(c.minOrderAmount))}</p>}
        {Number(c.maxDiscountAmount)>0 && <p>En fazla {money(Number(c.maxDiscountAmount))} indirim</p>}
      </div>}
      {c.endDate && <p className="text-xs text-th-fg-sub">{selected ? lastValidText(c.endDate) : untilText(c.endDate)}</p>}
      {!selected && <p className="text-xs text-th-fg-sub">Detaylar için karta dokun</p>}
      {hint && <p className="rounded-xl bg-th-fg/5 p-2 text-sm">{!unknown && <strong className="block">Bu fırsattan yararlanamıyorsun</strong>}{hint}</p>}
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
    className="mx-auto !mt-auto !mb-0 max-h-[88dvh] w-full max-w-lg rounded-t-3xl bg-th-bg text-th-fg backdrop:bg-black/55 sm:!mb-auto sm:rounded-3xl">
    <div inert={leaving}>
      <header className="sticky top-0 z-10 flex gap-2 items-center bg-th-bg p-4 border-b border-th-border/20">
        {selected ? <button type="button" aria-label="İndirimlere dön" className="grid place-items-center size-11" onClick={back}><ArrowLeft/></button>
          : <Tag className="shrink-0" size={21}/>}
        <div className="min-w-0 flex-1">
          <h2 id="discount-title" className="truncate font-bold text-lg">{selected?'Kullanım Koşulları':name}</h2>
          <p className="truncate text-sm text-th-fg-sub">{selected?name:subtitle}</p>
        </div>
        <button type="button" aria-label="Kapat" className="grid place-items-center size-11" onClick={()=>dismiss()}><X/></button>
      </header>
      <div className="space-y-3 p-4 pb-6">
        {rights.failed && <div role="alert" className="text-sm">Kampanya hakkınız doğrulanamadı. <button type="button" className="min-h-11 underline" onClick={rights.retry}>Tekrar dene</button></div>}
        {!visible.length ? <div className="py-4 text-center space-y-3">
          <strong>{used?'Kampanyayı daha önce kullandın':'Aktif kampanya bulunmuyor.'}</strong>
          <p className="text-sm text-th-fg-sub">{used?'Bu servisin ilk yıkama fırsatı artık geçerli değil. ':''}Yeni bir kampanya yayınlandığında burada görünecek.</p>
          <button type="button" className={btn} onClick={()=>dismiss()}>Diğer Kampanyaları Gör</button>
        </div> : <>
          {!selected && <p className="font-semibold">{sheetTitle({campaignCount:visible.length})}</p>}
          <ul className="space-y-3">{selected?showCampaign(selected):visible.map(showCampaign)}</ul>
        </>}
      </div>
    </div>
  </dialog>
}
