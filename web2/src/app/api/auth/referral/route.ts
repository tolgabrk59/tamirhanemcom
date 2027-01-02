import {NextRequest, NextResponse} from 'next/server'
import {rateLimit} from '@/lib/rate-limit'

const headers = {'Cache-Control':'no-store'}

/** Public referral check; passes Strapi's answer (valid, referrer_name, message) through as the mobile app reads it. */
export async function GET(req:NextRequest) {
  const limited = await rateLimit(req,'public')
  if (limited) return limited
  const code = (req.nextUrl.searchParams.get('code') || '').trim().toUpperCase()
  if (!/^[A-Z0-9]{3,11}$/.test(code)) return NextResponse.json({valid:false,message:'Geçersiz referans kodu'},{headers})
  try {
    const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/,'')
    const res = await fetch(base+'/referrals/validate/'+code,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)})
    if (res.status === 404) return NextResponse.json({valid:false},{status:404,headers})
    if (!res.ok) throw Error()
    const data = await res.json()
    return NextResponse.json({
      valid:data.valid === true,
      referrer_name:typeof data.referrer_name === 'string' ? data.referrer_name : undefined,
      message:typeof data.message === 'string' ? data.message : undefined,
    },{headers})
  } catch {
    return NextResponse.json({error:'Kod doğrulanamadı, daha sonra tekrar deneyin'},{status:502,headers})
  }
}
