const { appPath } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('fs')
const ts=require('typescript')

const code=ts.transpileModule(fs.readFileSync(appPath('api/auth/social/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const calls=[]
let upstream={status:200,body:{success:true,jwt:'j',user:{id:1,username:'a',email:'e'}}}
global.fetch=async(url,init)=>{calls.push({url:String(url),body:JSON.parse(init.body)});return{ok:upstream.status<400,status:upstream.status,json:async()=>upstream.body}}
const out={}
new Function('require','exports',code)((name)=>name==='next/server'?{NextResponse:{json:(data,init)=>({status:init.status,headers:init.headers,body:data})}}:name==='@/lib/rate-limit'?{rateLimit:async()=>null}:require(name),out)
const POST=out.POST
const req=(b)=>({json:async()=>b})
const env=process.env
function config(o){for(const k of ['WEB_SOCIAL_AUTH_ENABLED','NEXT_PUBLIC_APPLE_CLIENT_ID','NEXT_PUBLIC_APPLE_REDIRECT_URI']){if(o[k]===undefined)delete env[k];else env[k]=o[k]}}
const ok={WEB_SOCIAL_AUTH_ENABLED:'true',NEXT_PUBLIC_APPLE_CLIENT_ID:'com.example.web',NEXT_PUBLIC_APPLE_REDIRECT_URI:'https://example.com/api/auth/social'}
const login={provider:'apple',identityToken:'it',nonce:'raw-nonce',authorizationCode:'ac',givenName:'Ali',familyName:'Kaya'}
const register={provider:'apple',action:'register',kayitBileti:'tkt',username:'alikaya',phone:'5321234567',otpCode:'123456',agreements:{service:true,explicit:true,marketing:false}}
test.afterEach(()=>{calls.length=0;upstream={status:200,body:{success:true,jwt:'j',user:{id:1,username:'a',email:'e'}}}})

test('apple login forwards validated fields incl raw nonce',async()=>{config(ok);const r=await POST(req(login));assert.equal(r.status,200);assert.equal(r.headers['Cache-Control'],'no-store');const{provider,...fields}=login;assert.deepEqual(calls[0].body,fields);assert.ok(calls[0].url.endsWith('/apple-auth/login'))})
test('apple login without nonce is rejected',async()=>{config(ok);const r=await POST(req({...login,nonce:''}));assert.equal(r.status,400);assert.equal(calls.length,0)})
test('apple login new user returns ticket only, no-store',async()=>{config(ok);upstream={status:200,body:{success:true,isNewUser:true,kayitBileti:'T1'}};const r=await POST(req(login));assert.equal(r.status,200);assert.deepEqual(r.body,{success:true,isNewUser:true,kayitBileti:'T1',message:'Registration requires phone verification'})})
test('apple login new user without ticket fails closed',async()=>{config(ok);upstream={status:200,body:{success:true,isNewUser:true}};const r=await POST(req(login));assert.equal(r.status,502)})
test('apple register uses ticket, not identity token',async()=>{config(ok);const r=await POST(req({...register,identityToken:'it',nonce:'n'}));assert.equal(r.status,200);assert.deepEqual(calls[0].body,{kayitBileti:'tkt',username:'alikaya',phone:'5321234567',otpCode:'123456',agreements:{service:true,explicit:true,marketing:false}})})
test('apple register without ticket is rejected',async()=>{config(ok);const r=await POST(req({...register,kayitBileti:undefined,identityToken:'it',nonce:'n'}));assert.equal(r.status,400);assert.equal(calls.length,0)})
test('apple register keeps filters and service agreement',async()=>{config(ok);for(const p of [{username:'Bad Name'},{phone:'4321234567'},{otpCode:'12345'},{agreements:{explicit:true}}]){const r=await POST(req({...register,...p}));assert.equal(r.status,400)}assert.equal(calls.length,0)})
test('apple fails closed when disabled or config missing',async()=>{
for(const o of [{...ok,WEB_SOCIAL_AUTH_ENABLED:'false'},{...ok,NEXT_PUBLIC_APPLE_CLIENT_ID:''},{...ok,NEXT_PUBLIC_APPLE_CLIENT_ID:undefined},{...ok,NEXT_PUBLIC_APPLE_REDIRECT_URI:'http://example.com/cb'},{...ok,NEXT_PUBLIC_APPLE_REDIRECT_URI:' '},{},undefined]){if(o)config(o);else for(const k of Object.keys(ok))delete env[k];const r=await POST(req(login));assert.equal(r.status,503);assert.equal(r.body.message,'Social login not configured')}
assert.equal(calls.length,0)})
test('google and facebook unaffected by apple config',async()=>{
config({WEB_SOCIAL_AUTH_ENABLED:'true'});let r=await POST(req({provider:'google',idToken:'g'}));assert.equal(r.status,200);assert.deepEqual(calls[0].body,{idToken:'g'});
r=await POST(req({provider:'facebook',accessToken:'f'}));assert.equal(r.status,200);assert.deepEqual(calls[1].body,{accessToken:'f'});
r=await POST(req({provider:'google'}));assert.equal(r.status,400);assert.equal(calls.length,2)})
test('upstream failure and invalid session keep status mapping',async()=>{
config(ok);upstream={status:401,body:{success:false,message:'Token expired'}};let r=await POST(req(login));assert.equal(r.status,401);assert.equal(r.body.message,'Token expired');
upstream={status:200,body:{success:true,user:{id:1}}};r=await POST(req(login));assert.equal(r.status,502);
r=await POST(req({provider:'twitter'}));assert.equal(r.status,400)})

// Real first-login shapes: google-auth.js:178 → {success:true,isNewUser:true,googleProfile},
// facebook-auth.js:182 → {success:true,isNewUser:true,facebookProfile}; no kayitBileti on either.
const details={username:'ayse_y',phone:'5321234567',otpCode:'123456',agreements:{service:true,explicit:false,marketing:true}}
for(const [provider,credential,profileKey] of [['google',{idToken:'g-tok'},'googleProfile'],['facebook',{accessToken:'fb-tok'},'facebookProfile']]){
test(provider+' first login returns isNewUser with only the public profile, no ticket or raw object, then registers with the provider credential',async()=>{
config({WEB_SOCIAL_AUTH_ENABLED:'true'})
upstream={status:200,body:{success:true,isNewUser:true,[profileKey]:{sub:'sub-1',email:'a@b.com',name:'Ayşe',picture:'https://img'}}}
const first=await POST(req({provider,...credential}))
assert.equal(first.status,200)
assert.deepEqual(first.body,{success:true,isNewUser:true,message:'Registration requires phone verification',profile:{fullName:'',email:'a@b.com',picture:''}})
assert.equal(JSON.stringify(first.body).includes('Ayşe'),false)
assert.equal(JSON.stringify(first.body).includes('sub-1'),false)
assert.ok(calls[0].url.endsWith('/'+provider+'-auth/login'))
calls.length=0
upstream={status:200,body:{success:true,jwt:'j2',user:{id:7,username:'ayse_y',name:'Ayşe'}}}
const done=await POST(req({provider,action:'register',...credential,...details}))
assert.equal(done.status,200)
assert.equal(done.body.jwt,'j2')
assert.equal(done.body.user.id,7)
assert.ok(calls[0].url.endsWith('/'+provider+'-auth/register'))
assert.deepEqual(calls[0].body,{...credential,...details})
assert.equal('kayitBileti' in calls[0].body,false)
// No ticket is ever demanded from a Google/Facebook new user; a stray one is not forwarded.
upstream={status:200,body:{success:true,isNewUser:true}}
const stray=await POST(req({provider,...credential,kayitBileti:'x'}))
assert.equal(stray.status,200)
assert.equal('kayitBileti' in stray.body,false)
assert.equal('kayitBileti' in calls[1].body,false)
// Apple keeps failing closed without its ticket.
config(ok);calls.length=0
upstream={status:200,body:{success:true,isNewUser:true}}
assert.equal((await POST(req(login))).status,502)
calls.length=0
assert.equal((await POST(req({...register,kayitBileti:undefined,identityToken:'it'}))).status,400)
assert.equal(calls.length,0)
})}

test('apple redirect URI is validated with URL parsing and a host, not a pattern',async()=>{
// Google/Facebook never depend on it, so probe the gate through an Apple login instead.
const gate=async uri=>{config({...ok,NEXT_PUBLIC_APPLE_REDIRECT_URI:uri});calls.length=0;return (await POST(req(login))).status}
for(const uri of ['https://example.org','https://example.org/auth/apple/callback','HTTPS://EXAMPLE.COM/cb',' https://example.com/cb ','https://tamirhanem.com.tr/api/auth/social?x=1#y']){assert.equal(await gate(uri),200,uri)}
for(const uri of ['https://','http://example.com/cb','ftp://example.com/cb','example.com/cb','//example.com/cb','https://?q','https://exa mple.com','not a url','https://.','https://localhost/cb']){assert.equal(await gate(uri),503,uri);assert.equal(calls.length,0,uri)}
config({...ok,NEXT_PUBLIC_APPLE_REDIRECT_URI:'https://'});calls.length=0;assert.equal((await POST(req({provider:'google',idToken:'g'}))).status,200,'google unaffected')
})

for(const [provider,credential,key,idKey,hosts] of [
['google',{idToken:'g'},'googleProfile','googleId',['https://lh3.googleusercontent.com/a/x=s96-c']],
['facebook',{accessToken:'f'},'facebookProfile','facebookId',['https://platform-lookaside.fbsbx.com/p?asid=1','https://scontent.fist1-1.fna.fbcdn.net/v/p.jpg']],
])test(provider+' new user: only fullName, email and an allowed https picture reach the browser',async()=>{
config({WEB_SOCIAL_AUTH_ENABLED:'true'})
const first=async profile=>{upstream={status:200,body:{success:true,isNewUser:true,[key]:profile}};const r=await POST(req({provider,...credential}));assert.equal(r.status,200);assert.equal(r.headers['Cache-Control'],'no-store');return r.body}
const full={[idKey]:'id-9',sub:'sub-9',name:'Ay',surname:'Yıl',fullName:' Ayşe Yılmaz ',email:'a@b.com'}
for(const picture of hosts){
const body=await first({...full,picture})
assert.deepEqual(body.profile,{fullName:'Ayşe Yılmaz',email:'a@b.com',picture})
assert.doesNotMatch(JSON.stringify(body),/id-9|sub-9/)
}
for(const picture of ['http://lh3.googleusercontent.com/a','https://evil.example/a.jpg','https://googleusercontent.com.evil.example/a','https://evilfbcdn.net/a','javascript:alert(1)','not a url','',null,42,{url:'https://a.fbcdn.net/x'}])
assert.equal((await first({...full,picture})).profile.picture,'',String(picture))
const long=(await first({fullName:'x'.repeat(300),email:'e'.repeat(300)})).profile
assert.deepEqual([long.fullName.length,long.email.length],[100,254])
assert.deepEqual((await first({fullName:{a:1},email:['x']})).profile,{fullName:'',email:'',picture:''})
for(const none of [undefined,null,'text',['a']])assert.deepEqual(await first(none),{success:true,isNewUser:true,message:'Registration requires phone verification'})
})
test('apple stays ticket-only even when the backend sends a profile',async()=>{
config(ok);upstream={status:200,body:{success:true,isNewUser:true,kayitBileti:'T1',appleProfile:{appleId:'a-1',fullName:'Ali',email:'a@b.com'}}}
assert.deepEqual((await POST(req(login))).body,{success:true,isNewUser:true,kayitBileti:'T1',message:'Registration requires phone verification'})
})
test('existing social user: name and surname of the Strapi user fill firstName, lastName and the full name',async()=>{
config({WEB_SOCIAL_AUTH_ENABLED:'true'})
const user=async u=>{upstream={status:200,body:{success:true,jwt:'j',user:{id:1,username:'ayse_y',...u}}};const {name,firstName,lastName}=(await POST(req({provider:'google',idToken:'g'}))).body.user;return [name,firstName,lastName]}
assert.deepEqual(await user({name:'Ayşe',surname:'Yılmaz'}),['Ayşe Yılmaz','Ayşe','Yılmaz'])
assert.deepEqual(await user({name:'Eski',surname:'Soyad',firstName:'Ayşe',lastName:'Yılmaz'}),['Ayşe Yılmaz','Ayşe','Yılmaz'])
assert.deepEqual(await user({}),['ayse_y',undefined,undefined])
})
