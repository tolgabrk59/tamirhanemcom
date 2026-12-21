"use client"
import {useState,useEffect} from 'react'
import OtpStep from './OtpStep'
import {availabilityState,cleanUsername,socialRegistrationError,OTP_LENGTH_ERROR,type Availability} from '@/lib/authRules'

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
  if(state.status==='available')return <p className="text-xs text-green-500">Kullanılabilir</p>
  return <p className="text-xs text-red-400" role="alert">{state.reason}</p>
}
const PROVIDERS:Record<string,string>={google:'Google',facebook:'Facebook',apple:'Apple'}
const input='w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40'

/** Profile completion of a first social sign-in, as mobile CompleteGoogleProfile: form, then phone verification. */
export default function SocialRegistration({onSubmit,onCancel,busy,provider,error}:{onSubmit:(v:object)=>void;onCancel:()=>void;busy:boolean;provider?:string;error?:string|null}){
  const [username,setUsername]=useState('')
  const [phone,setPhone]=useState('')
  const [code,setCode]=useState('')
  const [terms,setTerms]=useState(false)
  const [kvkk,setKvkk]=useState(false)
  const [explicit,setExplicit]=useState(false)
  const [marketing,setMarketing]=useState(false)
  const [step,setStep]=useState<'form'|'otp'>('form')
  const [sentAt,setSentAt]=useState<number|null>(null)
  const [sending,setSending]=useState(false)
  const [localError,setLocalError]=useState<string|null>(null)
  const nameState=useAvailability('username',username,5),phoneState=useAvailability('phone',phone,10)
  const canContinue=nameState.status==='available'&&phoneState.status==='available'&&terms&&kvkk

  async function send(){
    setSending(true);setLocalError(null)
    try{
      const r=await fetch('/api/auth/otp/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone})})
      const j=await r.json().catch(()=>null)
      if(!r.ok||!j?.success){setLocalError(j?.error||'SMS gönderilemedi');return false}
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
    if(await send())setStep('otp')
  }
  function confirm(){
    if(code.length!==6){setLocalError(OTP_LENGTH_ERROR);return}
    setLocalError(null)
    onSubmit({action:'register',username,phone,otpCode:code,agreements:{service:terms&&kvkk,explicit,marketing}})
  }

  if(step==='otp')return <div className="space-y-3">
    <button type="button" className="text-xs text-th-fg-muted hover:text-th-fg" disabled={busy} onClick={()=>{setStep('form');setLocalError(null)}}>← Bilgileri düzenle</button>
    <OtpStep phone={phone} code={code} onCode={v=>{setCode(v);setLocalError(null)}} error={localError||error||null} sentAt={sentAt} sending={sending} verifying={busy} confirmLabel="Doğrula ve Kayıt Ol" onConfirm={confirm} onResend={()=>{setCode('');void send()}}/>
  </div>

  return <div className="space-y-3">
    <div>
      <h3 className="text-sm font-semibold text-th-fg">Profili Tamamla</h3>
      {provider&&PROVIDERS[provider]&&<p className="text-xs text-th-fg-muted">{PROVIDERS[provider]} hesabınızla devam edin</p>}
    </div>
    <div>
      <p className="text-sm font-medium text-th-fg">Hesap bilgilerinizi tamamlayın</p>
      <p className="text-xs text-th-fg-muted">Kullanıcı adı ve telefon numaranızı girin</p>
    </div>
    <label className="block text-xs font-medium text-th-fg-sub space-y-1.5">Kullanıcı Adı
      <input className={input} placeholder="Kullanıcı adı (min. 5 karakter)" value={username} maxLength={30} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={e=>{setUsername(cleanUsername(e.target.value));setLocalError(null)}}/>
    </label>
    <Hint state={nameState}/>
    <label className="block text-xs font-medium text-th-fg-sub space-y-1.5">Telefon Numarası
      <input className={input} placeholder="5XX XXX XX XX" type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={e=>{setPhone(e.target.value.replace(/[^0-9]/g,'').replace(/^90/,'').replace(/^0/,'').slice(0,10));setLocalError(null)}}/>
    </label>
    <Hint state={phoneState}/>
    <div className="space-y-2 text-xs text-th-fg-sub">
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0" checked={terms} onChange={e=>setTerms(e.target.checked)}/><span><a className="text-brand-500 underline" href="/kullanim-sartlari" target="_blank" rel="noreferrer">Kullanıcı Sözleşmesi</a>&apos;ni okudum, kabul ediyorum. <span className="text-red-400">*</span></span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0" checked={kvkk} onChange={e=>setKvkk(e.target.checked)}/><span><a className="text-brand-500 underline" href="/kvkk" target="_blank" rel="noreferrer">KVKK Aydınlatma Metni</a>&apos;ni okudum. Kişisel verilerimin burada belirtilen amaçlarla işleneceğini anladım. <span className="text-red-400">*</span></span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0" checked={explicit} onChange={e=>setExplicit(e.target.checked)}/><span><a className="text-brand-500 underline" href="/acik-riza" target="_blank" rel="noreferrer">Açık Rıza Metni</a> kapsamında kişiselleştirilmiş kampanya önerileri için randevu geçmişim ve tercihlerimin pazarlama amaçlı profillemeye tabi tutulmasına rıza veriyorum (opsiyonel).</span></label>
      <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="accent-brand-500 mt-0.5 shrink-0" checked={marketing} onChange={e=>setMarketing(e.target.checked)}/><span><a className="text-brand-500 underline" href="/etk" target="_blank" rel="noreferrer">Kampanya ve bilgilendirme</a> mesajları (SMS, e-posta, bildirim) almayı kabul ediyorum.</span></label>
    </div>
    {(localError||error)&&<p role="alert" className="text-xs text-red-400">{localError||error}</p>}
    <button type="button" className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed" disabled={busy||sending||!canContinue} onClick={proceed}>{sending?'Kod gönderiliyor...':'Devam Et'}</button>
    <button type="button" className="w-full text-xs text-th-fg-muted hover:text-th-fg" disabled={busy||sending} onClick={onCancel}>Vazgeç</button>
  </div>
}
