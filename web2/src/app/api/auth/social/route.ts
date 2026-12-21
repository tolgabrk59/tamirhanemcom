import {NextRequest,NextResponse} from 'next/server'
export async function POST(req:NextRequest){
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})
try{
const b=await req.json()
const provider=b.provider
const action=b.action==='register'?'register':'login'
if(!['google','apple','facebook'].includes(provider))return reply({message:'Invalid provider'},400)
if(process.env.WEB_SOCIAL_AUTH_ENABLED==='false'||provider==='apple')return reply({message:'Social login not configured'},503)
const keys:Record<string,string[]>={google:['idToken'],facebook:['accessToken'],apple:['identityToken','nonce','authorizationCode','givenName','familyName']}
const data:Record<string,unknown>={}
for(const k of keys[provider])if(typeof b[k]==='string'&&b[k].length<=16384)data[k]=b[k]
if(!data[keys[provider][0]]||(provider==='apple'&&!data.nonce))return reply({message:'Invalid credential'},400)
if(action==='register'){
if(provider==='apple'||typeof b.username!=='string'||!/^[a-z0-9_]{5,30}$/.test(b.username)||typeof b.phone!=='string'||!/^5[0-9]{9}$/.test(b.phone)||typeof b.otpCode!=='string'||!/^\d{6}$/.test(b.otpCode)||b.agreements?.service!==true)return reply({message:'Invalid registration details'},400)
Object.assign(data,{username:b.username,phone:b.phone,otpCode:b.otpCode,agreements:{service:true,explicit:b.agreements.explicit===true,marketing:b.agreements.marketing===true}})
}
const base=(process.env.STRAPI_API_URL||'https://api.tamirhanem.net/api').trim().replace(/\/$/,'')
const r=await fetch(base+'/'+provider+'-auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',redirect:'error'})
const j=await r.json()
if(!r.ok||!j.success)return reply({message:j.message||(action==='register'?'Kay\u0131t yap\u0131lamad\u0131.':provider[0].toUpperCase()+provider.slice(1)+' ile giri\u015f yap\u0131lamad\u0131.')},r.ok?400:r.status)
if(j.isNewUser)return reply({success:true,isNewUser:true,message:'Registration requires phone verification'},200)
if(typeof j.jwt!=='string'||!j.user?.id)return reply({message:'Invalid session'},502)
const {id,username,name,email,phone,firstName,lastName,surname}=j.user
return reply({success:true,jwt:j.jwt,user:{id,username,name,email,phone,firstName,lastName:lastName||surname}})
}catch{return reply({message:'Beklenmeyen bir hata olu\u015ftu.'},502)}
}
