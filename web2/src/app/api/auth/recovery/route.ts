import {NextRequest,NextResponse} from 'next/server'
import {rateLimit} from '@/lib/rate-limit'

const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})

/** SMS password recovery; Strapi's own message and status reach the client, as in the mobile app. */
export async function POST(req:NextRequest){
  const limited=await rateLimit(req,'auth')
  if(limited)return limited
  let b:Record<string,unknown>
  try{b=await req.json()}catch{return reply({success:false,message:'Geçersiz bilgiler'},400)}
  const action=b?.action
  if(action!=='send-otp'&&action!=='reset')return reply({success:false,message:'Geçersiz bilgiler'},400)
  if(typeof b.username!=='string'||!b.username.trim()||b.username.length>100)return reply({success:false,message:'Lütfen kullanıcı adınızı girin'},400)
  if(typeof b.phone!=='string'||!/^5[0-9]{9}$/.test(b.phone))return reply({success:false,message:'Geçerli bir telefon numarası girin'},400)
  const data:Record<string,string>={username:b.username.trim(),phone:b.phone}
  if(action==='reset'){
    if(typeof b.code!=='string'||!/^\d{6}$/.test(b.code))return reply({success:false,message:'6 haneli doğrulama kodunu girin'},400)
    if(typeof b.password!=='string'||b.password.length<6||b.password.length>128)return reply({success:false,message:'Şifre en az 6 karakter olmalı'},400)
    if(b.password!==b.passwordConfirmation)return reply({success:false,message:'Şifreler eşleşmiyor'},400)
    Object.assign(data,{code:b.code,password:b.password,passwordConfirmation:b.passwordConfirmation})
  }
  const base=(process.env.STRAPI_API_URL||'https://api.tamirhanem.net/api').trim().replace(/\/$/,'')
  let r:Response
  try{
    r=await fetch(base+'/password-recovery/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
  }catch{
    return reply({success:false,unreachable:true},502)
  }
  const j=await r.json().catch(()=>null)
  const nested=j?.error&&typeof j.error==='object'?j.error.message:undefined
  const body={
    success:r.ok&&j?.success===true,
    ...(typeof j?.message==='string'?{message:j.message}:{}),
    ...(typeof nested==='string'?{error:{message:nested}}:{}),
  }
  return reply(body,r.ok?200:r.status)
}
