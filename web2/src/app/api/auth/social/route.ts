import {NextRequest,NextResponse} from 'next/server'
import {rateLimit} from '@/lib/rate-limit'

// The only upstream `code` values the browser may see, per action; anything else stays on the server.
const CODES:Record<string,string[]>={
login:['ACCOUNT_LINK_REQUIRED'],
link:['INVALID_REQUEST','TOKEN_INVALID','WRONG_PASSWORD','ACCOUNT_BLOCKED','ACCOUNT_NOT_FOUND','ALREADY_LINKED','PASSWORD_NOT_SET','TOO_MANY_ATTEMPTS'],
}
export async function POST(req:NextRequest){
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})
try{
const b=await req.json()
const provider=b.provider
const action=b.action==='register'||b.action==='link'?b.action:'login'
if(!['google','apple','facebook'].includes(provider))return reply({message:'Invalid provider'},400)
if(action==='link'&&provider==='apple')return reply({message:'Invalid provider',code:'INVALID_REQUEST'},400)
if(process.env.WEB_SOCIAL_AUTH_ENABLED==='false')return reply({message:'Social login not configured'},503)
const appleConfig=provider==='apple'?appleConfigured():true
if(!appleConfig)return reply({message:'Social login not configured'},503)
const keys:Record<string,string[]>={google:['idToken'],facebook:['accessToken'],apple:['identityToken','nonce','authorizationCode','givenName','familyName']}
const data:Record<string,unknown>={}
if(provider==='apple'&&action==='register'){
if(typeof b.kayitBileti!=='string'||!b.kayitBileti||b.kayitBileti.length>4096)return reply({message:'Invalid registration details'},400)
data.kayitBileti=b.kayitBileti
}
else for(const k of keys[provider])if(typeof b[k]==='string'&&b[k].length<=16384)data[k]=b[k]
if((provider!=='apple'||action==='login')&&(!data[keys[provider][0]]||(provider==='apple'&&!data.nonce)))return reply({message:'Invalid credential'},400)
if(action==='register'){
if(typeof b.username!=='string'||!/^[a-z0-9_]{5,30}$/.test(b.username)||typeof b.phone!=='string'||!/^5[0-9]{9}$/.test(b.phone)||typeof b.otpCode!=='string'||!/^\d{6}$/.test(b.otpCode)||b.agreements?.service!==true)return reply({message:'Invalid registration details'},400)
Object.assign(data,{username:b.username,phone:b.phone,otpCode:b.otpCode,agreements:{service:true,explicit:b.agreements.explicit===true,marketing:b.agreements.marketing===true}})
}
if(action==='link'){
if(typeof b.password!=='string'||!b.password||b.password.length>200)return reply({message:'\u015eifre ge\u00e7ersiz.',code:'INVALID_REQUEST'},400)
if(await rateLimit(req,'auth'))return reply({message:'\u00c7ok fazla deneme yap\u0131ld\u0131. L\u00fctfen bekleyip tekrar deneyin.',code:'TOO_MANY_ATTEMPTS'},429)
data.password=b.password
}
const base=(process.env.STRAPI_API_URL||'https://api.tamirhanem.net/api').trim().replace(/\/$/,'')
const r=await fetch(base+'/'+provider+'-auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',redirect:'error'})
const j=await r.json()
if(!r.ok||!j.success)return reply({message:j.message||(action==='register'?'Kay\u0131t yap\u0131lamad\u0131.':action==='link'?'Bu '+provider[0].toUpperCase()+provider.slice(1)+' hesab\u0131 ba\u011flanamad\u0131. L\u00fctfen \u015fifrenizle giri\u015f yap\u0131n.':provider[0].toUpperCase()+provider.slice(1)+' ile giri\u015f yap\u0131lamad\u0131.'),...(CODES[action]?.includes(j.code)&&{code:j.code})},r.ok?400:r.status)
// New user: Google/Facebook (google-auth.js:178 googleProfile, facebook-auth.js:182 facebookProfile)
// answer success:true,isNewUser:true with no ticket and are continued with the provider credential;
// only Apple issues the 30-minute kayitBileti (apple-auth.js login) and only Apple must carry one.
if(j.isNewUser&&action!=='link'){
if(provider==='apple'){
if(typeof j.kayitBileti!=='string'||!j.kayitBileti||j.kayitBileti.length>4096)return reply({message:'Invalid session'},502)
return reply({success:true,isNewUser:true,kayitBileti:j.kayitBileti,message:'Registration requires phone verification'},200)
}
const profile=publicProfile(provider==='google'?j.googleProfile:j.facebookProfile)
return reply({success:true,isNewUser:true,message:'Registration requires phone verification',...(profile&&{profile})},200)
}
if(typeof j.jwt!=='string'||!j.user?.id)return reply({message:'Invalid session'},502)
const {id,username,name,email,phone,firstName,lastName,surname}=j.user
// The Strapi user stores name and surname; the browser gets the same shape as /api/auth/login.
const first=firstName||name,last=lastName||surname
return reply({success:true,jwt:j.jwt,user:{id,username,name:[first,last].filter(Boolean).join(' ')||username,email,phone,firstName:first,lastName:last}})
}catch{return reply({message:'Beklenmeyen bir hata olu\u015ftu.'},502)}
}

// Privacy: only what the profile card shows. The provider id, sub and the raw object never leave the server.
function publicProfile(raw:unknown){
if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
const p=raw as Record<string,unknown>
const text=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):''
let picture=''
try{const u=new URL(text(p.picture,2048));if(u.protocol==='https:'&&/\.(googleusercontent\.com|fbcdn\.net|fbsbx\.com)$/.test(u.hostname))picture=u.href}catch{}
return {fullName:text(p.fullName,100),email:text(p.email,254),picture}
}

function appleConfigured(){
const id=(process.env.NEXT_PUBLIC_APPLE_CLIENT_ID||'').trim()
const uri=(process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI||'').trim()
if(!id||!uri)return false
// A registered Apple return URL is a real https origin: scheme, host name with a TLD (not "." or a bare label).
try{const u=new URL(uri);return u.protocol==='https:'&&/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)}catch{return false}
}
