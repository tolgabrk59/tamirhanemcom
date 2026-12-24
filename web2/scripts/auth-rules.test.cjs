const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/authRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {ageOn,registrationError,loginErrorMessage,registerErrorMessage,buildConsents,availabilityState,cleanUsername,CONSENT_SLUGS}=out
const {cleanPassword,cleanReferralCode,registrationEmail,formatTimer,otpClock,referralState,referralToSend,REFERRAL_IDLE,loginInputError,recoveryInputError,recoveryPasswordError,recoveryErrorMessage,socialRegistrationError,NAME_PATTERN,USERNAME_PATTERN}=out
const now=new Date(2026,11,18,12)
const valid={firstName:'Ali',lastName:'Kaya',username:'alikaya',password:'secret1',passwordRepeat:'secret1',phone:'532 123 45 67',birthDate:'1990-05-20',terms:true,kvkk:true}
const err=(patch)=>registrationError({...valid,...patch},now)

test('valid registration passes',()=>assert.equal(err({}),null))
test('names need two characters after trimming',()=>{assert.equal(err({firstName:' A '}),'Ad en az 2 karakter olmal\u0131');assert.equal(err({lastName:'K'}),'Soyad en az 2 karakter olmal\u0131')})
test('username needs five characters',()=>{assert.equal(err({username:'abcd'}),'Kullan\u0131c\u0131 ad\u0131 en az 5 karakter olmal\u0131');assert.equal(err({username:'abcde'}),null)})
test('password length and repeat',()=>{assert.equal(err({password:'12345',passwordRepeat:'12345'}),'\u015eifre en az 6 karakter olmal\u0131');assert.equal(err({passwordRepeat:'secret2'}),'\u015eifreler e\u015fle\u015fmiyor')})
test('phone must be a ten digit mobile number',()=>{for(const phone of ['','532 123 45 6','4321234567','05321234567'])assert.equal(err({phone}),'Ge\u00e7erli bir telefon numaras\u0131 girin');assert.equal(err({phone:'5321234567'}),null)})
test('birth date is required and must be a real day',()=>{for(const birthDate of ['','20.05.1990','1990-02-30','1990-13-01'])assert.equal(err({birthDate}),'Do\u011fum tarihinizi girmelisiniz')})
test('age rule follows the birthday, like the mobile form',()=>{assert.equal(ageOn('2008-12-18',now),18);assert.equal(ageOn('2008-12-19',now),17);assert.equal(ageOn('2008-11-30',now),18);assert.equal(err({birthDate:'2008-12-18'}),null);assert.match(err({birthDate:'2008-12-19'}),/18 ya\u015f\u0131n\u0131 doldurmu\u015f/);assert.match(err({birthDate:'2030-01-01'}),/18 ya\u015f\u0131n\u0131 doldurmu\u015f/)})
test('terms and kvkk are required, in that order',()=>{assert.equal(err({terms:false,kvkk:false}),"Kullan\u0131c\u0131 S\u00f6zle\u015fmesi'ni onaylamal\u0131s\u0131n\u0131z");assert.equal(err({kvkk:false}),"KVKK Ayd\u0131nlatma Metni'ni onaylamal\u0131s\u0131n\u0131z")})
test('checks run in the mobile order',()=>assert.equal(registrationError({firstName:'',lastName:'',username:'',password:'',passwordRepeat:'x',phone:'',birthDate:'',terms:false,kvkk:false},now),'Ad en az 2 karakter olmal\u0131'))
test('username input drops whitespace and upper case',()=>assert.equal(cleanUsername(' Ali Kaya\t'),'alikaya'))

test('login errors map to the mobile messages',()=>{
assert.equal(loginErrorMessage('Invalid identifier or password'),'Kullan\u0131c\u0131 ad\u0131 veya \u015fifre hatal\u0131.')
assert.equal(loginErrorMessage('Your account has been blocked by an administrator'),'Hesab\u0131n\u0131z engellenmi\u015f. L\u00fctfen destek ile ileti\u015fime ge\u00e7in.')
assert.equal(loginErrorMessage('Your account email is not confirmed'),'E-posta adresiniz hen\u00fcz do\u011frulanmam\u0131\u015f.')
assert.equal(loginErrorMessage('Too many requests, please try again later.'),'\u00c7ok fazla deneme yapt\u0131n\u0131z. L\u00fctfen biraz bekleyin.')
assert.equal(loginErrorMessage('User not found'),'Bu kullan\u0131c\u0131 ad\u0131 ile kay\u0131tl\u0131 hesap bulunamad\u0131.')
assert.equal(loginErrorMessage('Internal Server Error'),'Giri\u015f yap\u0131lamad\u0131. L\u00fctfen bilgilerinizi kontrol edin.')
for(const empty of ['',undefined,null,{message:'x'}])assert.equal(loginErrorMessage(empty),'Kullan\u0131c\u0131 ad\u0131 veya \u015fifre hatal\u0131.')
})
test('register errors map to the mobile messages',()=>{
assert.equal(registerErrorMessage('Email or Username are already taken'),'Bu kullan\u0131c\u0131 ad\u0131 zaten kullan\u0131l\u0131yor')
assert.equal(registerErrorMessage('email must be a valid email'),'Bu e-posta adresi zaten kay\u0131tl\u0131')
assert.equal(registerErrorMessage('Telefon numaras\u0131 do\u011frulanmad\u0131.'),'Telefon numaras\u0131 do\u011frulanmad\u0131.')
assert.equal(registerErrorMessage(undefined),'Kay\u0131t ba\u015far\u0131s\u0131z oldu')
})

const versions={'kullanici-sozlesmesi':'v1.5','kvkk':'v1.3','gizlilik-politikasi':'v1.2','iptal-iade':'v1.2','acik-riza':'v1.2','etk':'v1.4'}
const at='2026-12-18T09:00:00.000Z'
test('consents carry type, version and timestamp',()=>assert.deepEqual(buildConsents(versions,{explicit:true,marketing:false},at),[
{type:'terms',version:'v1.5',accepted:true,accepted_at:at},
{type:'kvkk',version:'v1.3',accepted:true,accepted_at:at},
{type:'privacy',version:'v1.2',accepted:true,accepted_at:at},
{type:'refund_policy',version:'v1.2',accepted:true,accepted_at:at},
{type:'explicit',version:'v1.2',accepted:true,accepted_at:at},
{type:'marketing',version:'v1.4',accepted:false,accepted_at:null},
]))
test('optional consents default to declined and unknown versions are skipped',()=>{const rows=buildConsents({'kullanici-sozlesmesi':'v1.5','kvkk':'v1.3'},{},at);assert.deepEqual(rows.map(r=>r.type),['terms','kvkk']);assert.equal(buildConsents(versions,{explicit:'yes'},at).find(r=>r.type==='explicit').accepted,false)})
test('consent slugs cover every row',()=>assert.deepEqual(CONSENT_SLUGS,['kullanici-sozlesmesi','kvkk','gizlilik-politikasi','iptal-iade','acik-riza','etk']))

test('availability answers map like the mobile hook',()=>{
assert.deepEqual(availabilityState({available:true,format_valid:true}),{status:'available'})
assert.deepEqual(availabilityState({available:false,format_valid:false,reason:'En az 5 karakter olmal\u0131'}),{status:'invalid',reason:'En az 5 karakter olmal\u0131'})
assert.deepEqual(availabilityState({available:false,format_valid:true,reason:'Bu kullan\u0131c\u0131 ad\u0131 zaten kullan\u0131l\u0131yor'}),{status:'unavailable',reason:'Bu kullan\u0131c\u0131 ad\u0131 zaten kullan\u0131l\u0131yor'})
assert.deepEqual(availabilityState({available:false,format_valid:false}),{status:'invalid',reason:'Ge\u00e7ersiz format'})
assert.deepEqual(availabilityState({}),{status:'unavailable',reason:'Kullan\u0131lamaz'})
assert.deepEqual(availabilityState(null),{status:'unavailable',reason:'Kullan\u0131lamaz'})
})

test('names accept only letters and spaces, Turkish included',()=>{
assert.equal(err({firstName:'\u00c7a\u011fr\u0131 \u0130lker',lastName:'\u00d6zt\u00fcrk \u015eahin'}),null)
for(const firstName of ['Ali2','Ali-Can','Ali.','A_li','Ali!'])assert.equal(err({firstName}),'Ad en az 2 karakter olmal\u0131 ve \u00f6zel karakter i\u00e7ermemelidir.')
assert.equal(err({lastName:"O'Neil"}),'Soyad en az 2 karakter olmal\u0131 ve \u00f6zel karakter i\u00e7ermemelidir.')
assert.equal(err({firstName:'1'}),'Ad en az 2 karakter olmal\u0131')
assert.equal(NAME_PATTERN.source,'^[a-zA-Z\u00e7\u00c7\u011f\u011e\u0131\u0130\u00f6\u00d6\u015f\u015e\u00fc\u00dc\\s]+$')
})
test('username allows lower case, digits and underscore only',()=>{
const message='Kullan\u0131c\u0131 ad\u0131 sadece k\u00fc\u00e7\u00fck harf, rakam ve alt \u00e7izgi i\u00e7erebilir.'
for(const username of ['ali.kaya','ali-kaya','Alikaya','ali\u00e7kaya','ali@kaya'])assert.equal(err({username}),message)
assert.equal(err({username:'ali_kaya_34'}),null)
assert.equal(USERNAME_PATTERN.source,'^[a-z0-9_]+$')
})
test('username characters are checked after the password rules, as on mobile',()=>{
assert.equal(err({username:'ali.kaya',password:'123',passwordRepeat:'123'}),'\u015eifre en az 6 karakter olmal\u0131')
assert.equal(err({username:'ali.kaya',passwordRepeat:'other12'}),'\u015eifreler e\u015fle\u015fmiyor')
assert.equal(err({username:'a.b'}),'Kullan\u0131c\u0131 ad\u0131 en az 5 karakter olmal\u0131')
})
test('password input drops whitespace and stops at 30 characters',()=>{assert.equal(cleanPassword(' se cret\t1 '),'secret1');assert.equal(cleanPassword('x'.repeat(40)).length,30)})
test('placeholder e-mail is username@temp.com, typed e-mail wins',()=>{assert.equal(registrationEmail('','alikaya'),'alikaya@temp.com');assert.equal(registrationEmail('  ',' alikaya '),'alikaya@temp.com');assert.equal(registrationEmail(' a@b.co ','alikaya'),'a@b.co')})

test('referral input keeps A-Z and digits, at most the 11 characters Strapi issues',()=>{assert.equal(cleanReferralCode(' ali-k_aya 12!'),'ALIKAYA12');assert.equal(cleanReferralCode('abcdefghijklmnop'),'ABCDEFGHIJK');assert.equal(cleanReferralCode('deneme1a2b3'),'DENEME1A2B3');assert.equal(cleanReferralCode('\u00e7\u015f\u00f6'),'')})
test('referral answers map like mobile',()=>{
assert.deepEqual(referralState(200,{valid:true,referrer_name:'Ay\u015fe',reward_amount:50}),{valid:true,referrerName:'Ay\u015fe',error:null})
assert.deepEqual(referralState(200,{valid:true}),{valid:true,referrerName:null,error:null})
assert.deepEqual(referralState(200,{valid:false,message:'Ge\u00e7ersiz referral kodu'}),{valid:false,referrerName:null,error:'Ge\u00e7ersiz referral kodu'})
assert.deepEqual(referralState(200,{valid:false}),{valid:false,referrerName:null,error:'Ge\u00e7ersiz referans kodu'})
assert.deepEqual(referralState(404,null),{valid:false,referrerName:null,error:'Bu referans kodu bulunamad\u0131'})
for(const status of [0,400,429,500,502])assert.deepEqual(referralState(status,null),{valid:null,referrerName:null,error:'Kod do\u011frulanamad\u0131, daha sonra tekrar deneyin'})
})
test('only a validated referral code is sent, anything else is null',()=>{
assert.equal(referralToSend('ALI123',referralState(200,{valid:true})),'ALI123')
assert.equal(referralToSend('ALI123',referralState(200,{valid:false})),null)
assert.equal(referralToSend('ALI123',referralState(502,null)),null)
assert.equal(referralToSend('ALI123',REFERRAL_IDLE),null)
assert.equal(referralToSend('',referralState(200,{valid:true})),null)
})

test('login asks for the username, then the password',()=>{assert.equal(loginInputError('  ','x'),'L\u00fctfen kullan\u0131c\u0131 ad\u0131n\u0131z\u0131 girin');assert.equal(loginInputError('ali',''),'L\u00fctfen \u015fifrenizi girin');assert.equal(loginInputError(' ali ','x'),null)})

test('otp timer shows m:ss',()=>{assert.equal(formatTimer(120),'2:00');assert.equal(formatTimer(65),'1:05');assert.equal(formatTimer(9),'0:09');assert.equal(formatTimer(-3),'0:00')})
test('otp code is valid for 120 s and resend unlocks after 60 s',()=>{
const t=1000000
assert.deepEqual(otpClock(null,t),{left:120,text:'2:00',expired:false,canResend:false})
assert.deepEqual(otpClock(t,t),{left:120,text:'2:00',expired:false,canResend:false})
assert.deepEqual(otpClock(t,t+59999),{left:61,text:'1:01',expired:false,canResend:false})
assert.deepEqual(otpClock(t,t+60000),{left:60,text:'1:00',expired:false,canResend:true})
assert.deepEqual(otpClock(t,t+120000),{left:0,text:'0:00',expired:true,canResend:true})
assert.deepEqual(otpClock(t,t+500000),{left:0,text:'0:00',expired:true,canResend:true})
assert.deepEqual(otpClock(t,t+61000,180),{left:119,text:'1:59',expired:false,canResend:true})
})

test('forgot password input checks',()=>{
assert.equal(recoveryInputError(' ','5321234567'),'L\u00fctfen kullan\u0131c\u0131 ad\u0131n\u0131z\u0131 girin')
assert.equal(recoveryInputError('ali','532 123 45'),'Ge\u00e7erli bir telefon numaras\u0131 girin')
assert.equal(recoveryInputError('ali','532 123 45 67'),null)
assert.equal(recoveryPasswordError('12345','12345'),'\u015eifre en az 6 karakter olmal\u0131')
assert.equal(recoveryPasswordError('123456','123457'),'\u015eifreler e\u015fle\u015fmiyor')
assert.equal(recoveryPasswordError('123456','123456'),null)
})
test('forgot password errors: network, 404, 403 and the backend message',()=>{
assert.equal(recoveryErrorMessage('send',0,null),'Sunucuya ba\u011flan\u0131lamad\u0131. \u0130nternet ba\u011flant\u0131n\u0131z\u0131 kontrol edin.')
assert.equal(recoveryErrorMessage('send',404,{message:'x'}),'Servis bulunamad\u0131. L\u00fctfen daha sonra tekrar deneyin.')
assert.equal(recoveryErrorMessage('send',403,{message:'x'}),'Eri\u015fim engellendi. L\u00fctfen daha sonra tekrar deneyin.')
assert.equal(recoveryErrorMessage('send',429,{success:false,message:'\u00c7ok fazla deneme yap\u0131ld\u0131.'}),'\u00c7ok fazla deneme yap\u0131ld\u0131.')
assert.equal(recoveryErrorMessage('send',400,{error:{message:'A'},message:'B'}),'A')
assert.equal(recoveryErrorMessage('send',500,{}),'Beklenmeyen bir hata olu\u015ftu.')
assert.equal(recoveryErrorMessage('send',200,{success:false}),'SMS g\u00f6nderilemedi')
assert.equal(recoveryErrorMessage('send',200,{success:false,message:'M'}),'M')
assert.equal(recoveryErrorMessage('resend',0,null),'SMS servisi \u015fu an kullan\u0131lam\u0131yor')
assert.equal(recoveryErrorMessage('resend',404,{message:'M'}),'M')
assert.equal(recoveryErrorMessage('reset',0,null),'Sunucuya ba\u011flan\u0131lamad\u0131.')
assert.equal(recoveryErrorMessage('reset',400,{message:'B',error:{message:'A'}}),'B')
assert.equal(recoveryErrorMessage('reset',400,{}),'\u015eifre de\u011fi\u015ftirme s\u0131ras\u0131nda bir hata olu\u015ftu.')
assert.equal(recoveryErrorMessage('reset',200,{success:false}),'\u015eifre de\u011fi\u015ftirilemedi.')
})

test('social sign-up checks follow the mobile profile completion form',()=>{
const ok={username:'alikaya',phone:'5321234567',terms:true,kvkk:true}
assert.equal(socialRegistrationError(ok),null)
assert.equal(socialRegistrationError({...ok,username:' abc '}),'Kullan\u0131c\u0131 ad\u0131 en az 5 karakter olmal\u0131d\u0131r.')
assert.equal(socialRegistrationError({...ok,username:'ali.kaya'}),'Kullan\u0131c\u0131 ad\u0131 sadece k\u00fc\u00e7\u00fck harf, rakam ve alt \u00e7izgi i\u00e7erebilir.')
assert.equal(socialRegistrationError({...ok,phone:'532123456'}),'Ge\u00e7erli bir telefon numaras\u0131 girin.')
assert.equal(socialRegistrationError({...ok,terms:false,kvkk:false}),'Kullan\u0131c\u0131 s\u00f6zle\u015fmesini onaylaman\u0131z zorunludur.')
assert.equal(socialRegistrationError({...ok,kvkk:false}),'KVKK ayd\u0131nlatma metnini onaylaman\u0131z zorunludur.')
})
test('phone formatting: empty, partial, full and pasted +90',()=>{
for(const [input,shown] of [['',''],['5','5'],['532','532'],['5321','532 1'],['532123','532 123'],['5321234','532 123 4'],['53212345','532 123 45'],['532123456','532 123 45 6'],['5321234567','532 123 45 67'],['+90 532 123 45 67','532 123 45 67'],['0532 123 45 67','532 123 45 67'],['532123456789','532 123 45 67'],['abc','']])assert.equal(out.formatPhone(input),shown,input)
})
