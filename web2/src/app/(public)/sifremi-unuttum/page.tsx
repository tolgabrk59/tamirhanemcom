"use client"
import {useState,useEffect} from 'react'
import {field,mobileButton as btn,panel,login} from '@/lib/mobil'
import {otpClock,recoveryErrorMessage,recoveryInputError,recoveryPasswordError,RECOVERY_VALIDITY_SECONDS} from '@/lib/authRules'

import { ArrowLeft, Clock, Eye, EyeOff } from '@/components/icons'

function PasswordField({id,label,value,placeholder,onChange}:{
  id:string
  label:string
  value:string
  placeholder:string
  onChange:(value:string)=>void
}){
  const [visible,setVisible]=useState(false)
  const Icon=visible?EyeOff:Eye
  return <div className="text-sm">
    <label htmlFor={id}>{label}</label>
    <div className="relative">
      <input id={id} className={field+' pr-12'} type={visible?'text':'password'} value={value}
        autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        placeholder={placeholder} maxLength={128} onChange={e=>onChange(e.target.value)} />
      <button type="button" aria-controls={id} aria-label={label+(visible?' alanını gizle':' alanını göster')}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-th-fg-sub hover:text-th-fg"
        onClick={()=>setVisible(v=>!v)}>
        <Icon size={20} aria-hidden />
      </button>
    </div>
  </div>
}

type Step=1|2|3|4
const digits=(v:string)=>v.replace(/\D/g,'').replace(/^0/,'').slice(0,10)
function formatPhone(v:string){
  const d=digits(v)
  if(d.length<=3)return d
  if(d.length<=6)return d.slice(0,3)+' '+d.slice(3)
  if(d.length<=8)return d.slice(0,3)+' '+d.slice(3,6)+' '+d.slice(6)
  return d.slice(0,3)+' '+d.slice(3,6)+' '+d.slice(6,8)+' '+d.slice(8)
}

export default function Recovery(){
  const [step,setStep]=useState<Step>(1)
  const [username,setUsername]=useState('')
  const [phone,setPhone]=useState('')
  const [code,setCode]=useState('')
  const [password,setPassword]=useState('')
  const [repeat,setRepeat]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [sentAt,setSentAt]=useState<number|null>(null)
  const [now,setNow]=useState(0)

  useEffect(()=>{
    if(sentAt===null||step===4)return
    setNow(Date.now())
    const t=setInterval(()=>setNow(Date.now()),1000)
    return()=>clearInterval(t)
  },[sentAt,step])
  const clock=otpClock(sentAt,Math.max(now,sentAt??0),RECOVERY_VALIDITY_SECONDS)

  // status 0: the recovery service could not be reached
  async function call(action:'send-otp'|'reset',extra:object={}){
    try{
      const r=await fetch('/api/auth/recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,username:username.trim(),phone:digits(phone),...extra})})
      const data=await r.json().catch(()=>null)
      if(data?.unreachable)return{ok:false,status:0,data:null}
      return{ok:r.ok&&data?.success===true,status:r.status,data}
    }catch{return{ok:false,status:0,data:null}}
  }

  async function sendCode(resend:boolean){
    if(busy||(resend&&!clock.canResend))return
    setError('')
    if(resend)setCode('')
    else{
      const invalid=recoveryInputError(username,phone)
      if(invalid){setError(invalid);return}
    }
    setBusy(true)
    const r=await call('send-otp')
    setBusy(false)
    if(!r.ok){setError(recoveryErrorMessage(resend?'resend':'send',r.status,r.data));return}
    setSentAt(Date.now())
    if(!resend)setStep(2)
  }

  function checkCode(){
    setError('')
    if(code.length!==6){setError('6 haneli doğrulama kodunu girin');return}
    setStep(3)
  }

  async function changePassword(){
    if(busy)return
    setError('')
    const invalid=recoveryPasswordError(password,repeat)
    if(invalid){setError(invalid);return}
    setBusy(true)
    const r=await call('reset',{code,password,passwordConfirmation:repeat})
    setBusy(false)
    if(!r.ok){setError(recoveryErrorMessage('reset',r.status,r.data));return}
    setPassword('');setRepeat('');setCode('')
    setStep(4)
  }

  function back(){
    setError('')
    if(step===1){
      if(history.length>1) history.back()
      else login()
      return
    }
    if(step===2){setCode('');setStep(1)}
    if(step===3){setPassword('');setRepeat('');setStep(2)}
  }

  const errorBox=error&&<p role="alert" className="text-sm text-red-500">{error}</p>
  return <div className="max-w-md mx-auto p-4"><section className={panel}>
    {step!==4&&<button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-th-fg-sub" onClick={back}>
      <ArrowLeft size={16} aria-hidden /> Geri
    </button>}
    <h1 className="text-xl font-bold">Şifre Yenileme</h1>
    <p className="text-sm opacity-70">Şifrenizi güvenle sıfırlayın</p>
    <p className="text-xs opacity-70" aria-label={'Adım '+step+' / 4'}>{[1,2,3,4].map(s=><span key={s} className={'inline-block w-6 h-6 leading-6 text-center rounded-full border mr-2 '+(s<=step?'font-bold border-current':'opacity-50')}>{s}</span>)}</p>

    {step===1&&<form className="space-y-3" noValidate onSubmit={e=>{e.preventDefault();sendCode(false)}}>
      <label className="block text-sm">Kullanıcı Adı
        <input className={field} value={username} placeholder="Kullanıcı adınızı girin" autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={e=>{setUsername(e.target.value);setError('')}}/>
      </label>
      <label className="block text-sm">Telefon Numarası
        <span className="flex items-center gap-2"><span>+90</span><input className={field} type="tel" inputMode="numeric" value={phone} placeholder="5XX XXX XX XX" maxLength={14} autoComplete="tel-national" onChange={e=>{setPhone(formatPhone(e.target.value));setError('')}}/></span>
      </label>
      <p className="text-sm opacity-80">Hesabınıza kayıtlı kullanıcı adı ve telefon numaranızı girin. Doğrulama kodu SMS ile gönderilecektir.</p>
      {errorBox}
      <button className={btn} disabled={busy}>{busy?'Gönderiliyor...':'Doğrulama Kodu Gönder'}</button>
    </form>}

    {step===2&&<form className="space-y-3" noValidate onSubmit={e=>{e.preventDefault();checkCode()}}>
      <h2 className="font-semibold">Doğrulama Kodu</h2>
      <p className="text-sm">+90 {phone} numarasına gönderilen 6 haneli kodu girin.</p>
      <input className={field+' text-center tracking-[0.4em]'} value={code} placeholder="000000" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Doğrulama Kodu" autoFocus onChange={e=>{setCode(e.target.value.replace(/\D/g,'').slice(0,6));setError('')}}/>
      <div className="flex items-center justify-between text-sm">
        <span role="timer" aria-label="Kalan süre" className="inline-flex items-center gap-1 rounded-lg bg-[#FBC300]/10 px-2.5 py-1.5 text-[13px] font-semibold">
          <Clock size={14} aria-hidden />
          {clock.text}
        </span>
        <button type="button" className="underline disabled:opacity-40 disabled:no-underline" disabled={!clock.canResend||busy} onClick={()=>sendCode(true)}>Tekrar Gönder</button>
      </div>
      {errorBox}
      <button className={btn} disabled={busy}>Doğrula ve Devam Et</button>
    </form>}

    {step===3&&<form className="space-y-3" noValidate onSubmit={e=>{e.preventDefault();changePassword()}}>
      <PasswordField id="new-password" label="Yeni Şifre" placeholder="En az 6 karakter"
        value={password} onChange={v=>{setPassword(v);setError('')}} />
      <PasswordField id="repeat-password" label="Yeni Şifre Tekrar" placeholder="Şifrenizi tekrar girin"
        value={repeat} onChange={v=>{setRepeat(v);setError('')}} />
      <ul className="text-sm space-y-1">
        <li className={password.length>=6?'text-green-600':'opacity-60'}>{password.length>=6?'✓':'○'} En az 6 karakter</li>
        <li className={password.length>0&&password===repeat?'text-green-600':'opacity-60'}>{password.length>0&&password===repeat?'✓':'○'} Şifreler eşleşiyor</li>
      </ul>
      {errorBox}
      <button className={btn} disabled={busy}>{busy?'Değiştiriliyor...':'Şifreyi Değiştir'}</button>
    </form>}

    {step===4&&<>
      <h2 className="font-semibold">Şifreniz Değiştirildi!</h2>
      <p className="text-sm">Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.</p>
      <button className={btn} onClick={login}>Giriş Yap</button>
    </>}
  </section></div>
}
