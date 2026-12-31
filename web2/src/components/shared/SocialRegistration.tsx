"use client"
import {useState,useEffect,useRef} from 'react'
import {IonCheckmarkCircle,IonCloseCircle,IonLogoApple,IonLogoFacebook,IonLogoGoogle,IonPerson,IonPersonOutline} from '@/components/icons/mobil'
import OtpStep from './OtpStep'
import {LegalLink} from './LegalReader'
import {availabilityState,cleanUsername,formatPhone,socialRegistrationError,OTP_LENGTH_ERROR,type Availability} from '@/lib/authRules'

function useAvailability(type:'username'|'phone',value:string,min:number){
  const [state,set]=useState<Availability>({status:'idle'})
  useEffect(()=>{
    if(value.length<min){set({status:'idle'});return}
    set({status:'checking'})
    const c=new AbortController()
    const t=setTimeout(async()=>{
      try{
        const r=await fetch('/api/auth/availability?type='+type+'&value='+encodeURIComponent(value),{signal:c.signal,cache:'no-store'})
        if(!r.ok)throw Error()
        set(availabilityState(await r.json()))
      }catch{if(!c.signal.aborted)set({status:'idle'})}
    },500)
    return()=>{clearTimeout(t);c.abort()}
  },[type,value,min])
  return state
}
function Hint({state}:{state:Availability}){
  if(state.status==='idle')return null
  if(state.status==='checking')return <p className="text-xs text-th-fg-muted">Kontrol ediliyor...</p>
  if(state.status==='available')return <p className="text-xs text-green-700 dark:text-green-500 max-lg:text-[11px]">Kullanılabilir</p>
  return <p className="text-xs text-red-600 dark:text-red-400 max-lg:text-[11px]" role="alert">{state.reason}</p>
}
/** The app's mark at the right end of the field (CompleteGoogleProfile.tsx:499-507); the words are the Hint's. */
function Mark({state}:{state:Availability}){
  if(state.status==='available')return <IonCheckmarkCircle aria-hidden size={20} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#22C55E] lg:hidden"/>
  if(state.status==='idle'||state.status==='checking')return null
  return <IonCloseCircle aria-hidden size={20} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#EF4444] lg:hidden"/>
}
// Error text of /api/auth/otp/send. The route answers `error` as a string, but rate-limit.ts answers
// `error:{code,message}` with 429; only a non-empty string may reach the JSX (React #31 otherwise).
export const OTP_ERROR_FALLBACK='SMS gönderilemedi'
export function otpErrorText(j:unknown):string{
  const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():''
  const error=(j as {error?:unknown}|null)?.error
  const object=typeof error==='object'&&error!==null?(error as {message?:unknown}):null
  return text(error)||text(object?.message)||text((j as {message?:unknown}|null)?.message)||OTP_ERROR_FALLBACK
}
const PROVIDERS:Record<string,string>={google:'Google',facebook:'Facebook',apple:'Apple'}
const LOGOS={google:<IonLogoGoogle aria-hidden size={16} color="#DB4437"/>,facebook:<IonLogoFacebook aria-hidden size={16} color="#1877F2"/>,apple:<IonLogoApple aria-hidden size={16} color="#5A5A5A"/>}
/** What /api/auth/social returns about a first Google/Facebook sign-in; kept in React state only. */
export type SocialProfile={fullName:string;email:string;picture:string}
const input='w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 max-lg:h-12 max-lg:font-normal max-lg:border-[1.5px] max-lg:bg-[#F9FAFB] max-lg:pr-10 max-lg:focus:border-[#FBC300] max-lg:focus:bg-white dark:max-lg:bg-th-overlay/5 dark:max-lg:focus:bg-th-overlay/5 max-lg:placeholder:text-gray-500 dark:max-lg:placeholder:text-th-fg-sub'
const field='block text-xs font-medium text-th-fg-sub space-y-1.5 max-lg:space-y-2 max-lg:text-[13px] max-lg:font-semibold max-lg:text-th-fg'

/** Profile completion of a first social sign-in, as mobile CompleteGoogleProfile: form, then phone verification. */
export default function SocialRegistration({onSubmit,onCancel,busy,provider,profile,error}:{onSubmit:(v:object)=>void;onCancel:()=>void;busy:boolean;provider?:string;profile?:SocialProfile;error?:string|null}){
  const [username,setUsername]=useState('')
  const [phone,setPhone]=useState('')
  // Live phone: the SMS goes to the number captured at submit, and the OTP step opens only if it is unchanged.
  const phoneRef=useRef('')
  // Every profile edit (username, phone, any consent) bumps the edit generation: an SMS or OTP transition
  // that was in flight for the previous values is abandoned, exactly like the standard registration form.
  const editGen=useRef(0)
  const edit=(apply:()=>void)=>{editGen.current++;apply()}
  const editPhone=(value:string)=>edit(()=>{phoneRef.current=value;setPhone(value)})
  const [code,setCode]=useState('')
  const [terms,setTerms]=useState(false)
  const [kvkk,setKvkk]=useState(false)
  const [explicit,setExplicit]=useState(false)
  const [marketing,setMarketing]=useState(false)
  const [step,setStep]=useState<'form'|'otp'>('form')
  const [sentAt,setSentAt]=useState<number|null>(null)
  const [sending,setSending]=useState(false)
  const [photoFailed,setPhotoFailed]=useState(false)
  const [localError,setLocalError]=useState<string|null>(null)
  const nameState=useAvailability('username',username,5),phoneState=useAvailability('phone',phone,10)
  const canContinue=nameState.status==='available'&&phoneState.status==='available'&&terms&&kvkk

  async function send(to=phoneRef.current){
    setSending(true);setLocalError(null)
    try{
      const r=await fetch('/api/auth/otp/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:to})})
      const j=await r.json().catch(()=>null)
      if(!r.ok||!j?.success){setLocalError(otpErrorText(j));return false}
      setSentAt(Date.now())
      return true
    }catch{setLocalError('SMS servisi şu an kullanılamıyor');return false}
    finally{setSending(false)}
  }
  async function proceed(){
    if(sending||busy)return
    const invalid=socialRegistrationError({username,phone,terms,kvkk})
    if(invalid){setLocalError(invalid);return}
    setCode('')
    const sentTo=phoneRef.current,gen=editGen.current
    // Abandoned (any input or consent edited, cancelled) while the availability checks or the SMS were in
    // flight: stay on the form. The inputs are also locked by the fieldset while sending.
    if(await send(sentTo)&&editGen.current===gen&&phoneRef.current===sentTo)setStep('otp')
  }
  function confirm(){
    if(busy)return
    if(code.length!==6){setLocalError(OTP_LENGTH_ERROR);return}
    // Validate once more at confirmation: the consents of this OTP step are the ones submitted.
    const invalid=socialRegistrationError({username,phone,terms,kvkk})
    if(invalid){setStep('form');setLocalError(invalid);return}
    setLocalError(null)
    onSubmit({action:'register',username,phone,otpCode:code,agreements:{service:terms&&kvkk,explicit,marketing}})
  }

  if(step==='otp')return <div className="space-y-3">
    <button type="button" className="text-xs text-th-fg-muted hover:text-th-fg max-lg:min-h-11 max-lg:text-th-fg-sub" disabled={busy} onClick={()=>{editGen.current++;setStep('form');setLocalError(null)}}>← Bilgileri düzenle</button>
    <OtpStep phone={formatPhone(phone)} code={code} onCode={v=>{setCode(v);setLocalError(null)}} error={localError||error||null} sentAt={sentAt} sending={sending} verifying={busy} confirmLabel="Doğrula ve Kayıt Ol" onConfirm={confirm} onResend={()=>{setCode('');void send()}}/>
  </div>

  return <div className="space-y-3">
    <div>
      <h3 className="text-sm font-semibold text-th-fg max-lg:hidden">Profili Tamamla</h3>
      {provider&&PROVIDERS[provider]&&<p className="text-xs text-th-fg-muted max-lg:hidden">{PROVIDERS[provider]} hesabınızla devam edin</p>}
      {/* Apple: the identity token is not re-sent; the backend ticket (apple-auth.js register) expires in 30 min. */}
      {provider==='apple'&&<p className="text-xs text-th-fg-muted">Apple oturumunuz 30 dakika geçerli; süreyi aşarsanız Apple ile yeniden giriş yapmanız gerekir.</p>}
    </div>
    {provider&&PROVIDERS[provider]&&<div className="flex items-center gap-3 rounded-xl border border-th-border/15 bg-th-overlay/5 p-3 max-lg:rounded-2xl max-lg:bg-transparent max-lg:p-4">
      {profile?.picture&&!photoFailed
        // eslint-disable-next-line @next/next/no-img-element -- provider hosts, shown once and never optimised or cached by us
        ?<img src={profile.picture} alt="" referrerPolicy="no-referrer" onError={()=>setPhotoFailed(true)} className="h-12 w-12 shrink-0 rounded-full object-cover max-lg:border-2 max-lg:border-[#FBC300]/30"/>
        :<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-th-overlay/10 text-th-fg-muted max-lg:bg-[#FBC300]/15 max-lg:text-[#FBC300]"><IonPerson className="h-6 w-6"/></span>}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-th-fg max-lg:text-[15px] max-lg:font-bold">{profile?.fullName||PROVIDERS[provider]+' Kullanıcısı'}</p>
        {profile?.email&&<p className="truncate text-xs text-th-fg-muted max-lg:text-th-fg-sub">{profile.email}</p>}
      </div>
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-red-100 lg:hidden">{LOGOS[provider as keyof typeof LOGOS]}</span>
      <span className="shrink-0 rounded-full bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-th-fg max-lg:sr-only">{PROVIDERS[provider]}</span>
    </div>}
    <div>
      <p className="text-sm font-medium text-th-fg max-lg:text-base max-lg:font-bold">Hesap bilgilerinizi tamamlayın</p>
      <p className="text-xs text-th-fg-muted max-lg:mt-1 max-lg:text-[13px] max-lg:text-th-fg-sub">Kullanıcı adı ve telefon numaranızı girin</p>
    </div>
    {/* Locked while the SMS is being sent or the registration is in flight: no input or consent may change underneath it. */}
    <fieldset disabled={busy||sending} className="min-w-0 space-y-3">
    <legend className="sr-only">Hesap bilgileri</legend>
    <label className={field}>Kullanıcı Adı
      <span className="relative block max-lg:mt-2">
      <IonPersonOutline aria-hidden size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-th-fg-sub lg:hidden"/>
      <input className={input+' max-lg:pl-11'} placeholder="Kullanıcı adı (min. 5 karakter)" value={username} maxLength={30} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={e=>{edit(()=>setUsername(cleanUsername(e.target.value)));setLocalError(null)}}/>
      <Mark state={nameState}/>
      </span>
    </label>
    <Hint state={nameState}/>
    <label className={field}>Telefon Numarası
      <span className="flex gap-2 max-lg:mt-2">
      <span className="flex items-center rounded-xl border border-th-border/15 bg-th-overlay/5 px-3 text-sm text-th-fg-sub max-lg:font-semibold max-lg:text-th-fg">+90</span>
      <span className="relative block flex-1">
      <input className={input} placeholder="5XX XXX XX XX" type="tel" inputMode="numeric" autoComplete="tel-national" value={formatPhone(phone)} onChange={e=>{editPhone(e.target.value.replace(/[^0-9]/g,'').replace(/^90/,'').replace(/^0/,'').slice(0,10));setLocalError(null)}}/>
      <Mark state={phoneState}/>
      </span>
      </span>
    </label>
    <Hint state={phoneState}/>
    <div className="space-y-2 text-xs text-th-fg-sub max-lg:space-y-3 max-lg:leading-[18px]">
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" checked={terms} onChange={e=>edit(()=>setTerms(e.target.checked))}/><span><LegalLink className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold" href="/kullanim-sartlari">Kullanıcı Sözleşmesi</LegalLink>&apos;ni okudum, kabul ediyorum. <span className="text-red-600 dark:text-red-400">*</span></span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" checked={kvkk} onChange={e=>edit(()=>setKvkk(e.target.checked))}/><span><LegalLink className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold" href="/kvkk">KVKK Aydınlatma Metni</LegalLink>&apos;ni okudum. Kişisel verilerimin burada belirtilen amaçlarla işleneceğini anladım. <span className="text-red-600 dark:text-red-400">*</span></span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" checked={explicit} onChange={e=>edit(()=>setExplicit(e.target.checked))}/><span><LegalLink className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold" href="/acik-riza">Açık Rıza Metni</LegalLink> kapsamında kişiselleştirilmiş kampanya önerileri için randevu geçmişim ve tercihlerimin pazarlama amaçlı profillemeye tabi tutulmasına rıza veriyorum (opsiyonel).</span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0 max-lg:mt-0 max-lg:size-5" checked={marketing} onChange={e=>edit(()=>setMarketing(e.target.checked))}/><span><LegalLink className="text-amber-800 dark:text-brand-500 underline max-lg:font-semibold" href="/etk">Kampanya ve bilgilendirme</LegalLink> mesajları (SMS, e-posta, bildirim) almayı kabul ediyorum.</span></label>
    </div>
    </fieldset>
    {(localError||error)&&<p role="alert" className="text-xs text-red-600 dark:text-red-400 max-lg:text-[13px] max-lg:font-medium">{localError||error}</p>}
    <button type="button" className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed max-lg:h-12 max-lg:gap-2 max-lg:!text-[#5A5A5A] max-lg:rounded-[14px] max-lg:text-base max-lg:font-bold" disabled={busy||sending||!canContinue} onClick={proceed}>{!sending&&<IonCheckmarkCircle aria-hidden size={20} className="lg:hidden"/>}{sending?'Kod gönderiliyor...':'Devam Et'}</button>
    <button type="button" className="w-full text-xs text-th-fg-muted hover:text-th-fg max-lg:min-h-11 max-lg:text-sm max-lg:text-th-fg-sub" disabled={busy||sending} onClick={onCancel}>Vazgeç</button>
  </div>
}
