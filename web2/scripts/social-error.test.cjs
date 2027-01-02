// Run from web2 with node --test scripts/social-error.test.cjs
// SocialRegistration must show a plain string for /api/auth/otp/send failures: the route answers
// `error` as a string, rate-limit.ts (429) answers `error:{code,message}` (Chrome React #31 otherwise).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file, map) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const out = {}
  new Function('exports', 'require', code)(out, k => (k in map ? map[k] : require(k)), map)
  return out
}
const rules = load('src/lib/authRules.ts', {})
const file = 'src/components/shared/SocialRegistration.tsx'
const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
// The consent names open the shared reader (P19); closed, it draws nothing. Real markup, real React for the static renders below.
const legal = load('src/components/shared/LegalReader.tsx', {
  '@/components/icons': new Proxy({}, { get: () => () => null }),
  '@/components/icons/mobil': new Proxy({}, { get: () => () => null }),
  'react-dom': { createPortal: children => children },
})
const mod = load(file, {
  './OtpStep': { __esModule: true, default: () => null },
  '@/components/icons': { User: () => null },
  '@/components/icons/mobil': new Proxy({}, { get: () => () => null }),
  '@/lib/authRules': rules,
  './LegalReader': legal,
})

test('otpErrorText turns the 429 rate-limit object, plain strings and malformed bodies into safe text', () => {
  const { otpErrorText, OTP_ERROR_FALLBACK } = mod
  assert.equal(typeof otpErrorText, 'function')
  assert.equal(OTP_ERROR_FALLBACK, 'SMS gönderilemedi')
  // rate-limit.ts:108-113: 429 { success:false, error:{ code:'RATE_LIMIT_EXCEEDED', message } }
  assert.equal(
    otpErrorText({ success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Çok fazla istek gönderildi. Lüpfen bekleyip tekrar deneyin.' } }),
    'Çok fazla istek gönderildi. Lüpfen bekleyip tekrar deneyin.',
  )
  // otp/send route: { success:false, error:'...' }
  assert.equal(otpErrorText({ success: false, error: 'Geçerli bir telefon numarası girin' }), 'Geçerli bir telefon numarası girin')
  assert.equal(otpErrorText({ success: false, error: '  SMS servisi yanıt vermedi  ' }), 'SMS servisi yanıt vermedi')
  assert.equal(otpErrorText({ success: false, message: 'üst mesaj' }), 'üst mesaj')
  // Malformed: never an object, never an empty string, never a coerced number.
  for (const body of [
    null,
    undefined,
    {},
    'string body',
    42,
    { error: null },
    { error: '' },
    { error: '   ' },
    { error: 12345 },
    { error: true },
    { error: [] },
    { error: { code: 'RATE_LIMIT_EXCEEDED' } },
    { error: { code: 'RATE_LIMIT_EXCEEDED', message: '' } },
    { error: { code: 'RATE_LIMIT_EXCEEDED', message: '   ' } },
    { error: { code: 'RATE_LIMIT_EXCEEDED', message: 42 } },
    { error: { code: 'X', message: 'ok' }, message: 'ignored' },
    { error: ['a', 'b'] },
  ]) {
    const text = otpErrorText(body)
    assert.equal(typeof text, 'string', JSON.stringify(body))
    assert.ok(text.length > 0, JSON.stringify(body))
    assert.equal(/\[object Object\]/.test(text), false, JSON.stringify(body))
    assert.equal(text === '42' || text === 'true', false, JSON.stringify(body))
  }
  assert.equal(otpErrorText({ error: { code: 'X', message: 'ok' }, message: 'ignored' }), 'ok')
  for (const body of [null, undefined, {}, { error: null }, { error: '' }, { error: { code: 'RATE_LIMIT_EXCEEDED' }, message: '' }])
    assert.equal(otpErrorText(body), OTP_ERROR_FALLBACK, JSON.stringify(body))
})

test('SocialRegistration feeds only otpErrorText(j) into the local error state', () => {
  // The one place the OTP body reaches state; the raw `j?.error ||` form is gone.
  assert.match(source, /if\(!r\.ok\|\|!j\?\.success\)\{setLocalError\(otpErrorText\(j\)\);return false\}/)
  assert.doesNotMatch(source, /setLocalError\(j\?\.error|setLocalError\(j\)/)
  assert.match(source, /export function otpErrorText\(j:unknown\):string/)
  // Both error sinks render strings only: the local state and the parent's `error` prop are string typed.
  assert.match(source, /const \[localError,setLocalError\]=useState<string\|null>\(null\)/)
  assert.match(source, /\{\(localError\|\|error\)&&<p role="alert"/)
})

const React = require('react')
const stub = () => null
const proxy = new Proxy({}, { get: () => stub })
const modalSource = fs.readFileSync('src/components/shared/LoginModal.tsx', 'utf8').replace(/\r\n/g, '\n')
// P19: the consent links and their reader are a stand-in here; the real reader runs in legal-reader.test.cjs and p19-auth-parity.test.cjs.
const legalStub = { __esModule: true, default: 'legal-reader', LegalLink: 'legal-link' }
const modal = load('src/components/shared/LoginModal.tsx', {
  'next/link': { __esModule: true, default: stub },
  'framer-motion': { motion: proxy, AnimatePresence: stub },
  '@/components/icons': proxy,
  '@/components/icons/mobil': proxy,
  '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
  '@/lib/mobil': { api: async () => ({}), token: () => '', useAccount: () => null },
  '@/lib/business-selection': { loginBusiness: () => null, selectBusiness: () => null },
  '@/lib/loginDestination': load('src/lib/loginDestination.ts', {}),
  './SocialLogin': { __esModule: true, default: stub },
  './SocialRegistration': { __esModule: true, default: stub },
  './OtpStep': { __esModule: true, default: stub },
  './SocialLink': { __esModule: true, default: stub },
  './LegalReader': legalStub,
  '@/lib/authRules': rules,
  // P19: the helpers of the welcome/vehicle step; the real ones run in p19-auth-parity.test.cjs.
  './RegisterSteps': { PostRegisterVehicle: stub, RegisterPhoto: stub, uploadRegisterPhoto: async () => true, WELCOME: { register: { title: 'Kayıt tamamlandı!', message: '' }, social: { title: 'Kayıt Başarılı!', message: '' } }, LOGIN_SUCCESS: { title: 'Giriş Başarılı!', message: '' }, LOGIN_FAILED: 'Giriş Başarısız', LOGIN_OFFLINE: 'Bağlantı Hatası', PHOTO_FAILED: 'Profil fotoğrafı yüklenemedi' },
})

test('LoginModal errorText turns route strings, 429 objects and malformed bodies into safe text', () => {
  const { errorText } = modal
  assert.equal(typeof errorText, 'function')
  assert.equal(errorText('Kullanıcı adı veya şifre hatalı.', 'yedek'), 'Kullanıcı adı veya şifre hatalı.')
  // rate-limit.ts 429 body: { success:false, error:{ code, message } }
  assert.equal(errorText({ code: 'RATE_LIMIT_EXCEEDED', message: 'Çok fazla istek gönderildi. Lütfen bekleyip tekrar deneyin.' }, 'yedek'), 'Çok fazla istek gönderildi. Lütfen bekleyip tekrar deneyin.')
  assert.equal(errorText({ message: '  boşluklu  ' }, 'yedek'), 'boşluklu')
  for (const value of [null, undefined, '', '   ', 42, true, [], {}, { code: 'X' }, { code: 'X', message: '' }, { message: 7 }, ['a']]) {
    const text = errorText(value, 'yedek')
    assert.equal(typeof text, 'string')
    assert.equal(/\[object Object\]/.test(text), false, JSON.stringify(value))
    assert.equal(text === '42' || text === 'true', false, JSON.stringify(value))
  }
  assert.equal(errorText({ code: 'X' }, 'yedek'), 'yedek')
  assert.equal(errorText(null, 'yedek'), 'yedek')
})

test('LoginModal routes every auth error through errorText and guards stale answers before state or storage writes', () => {
  // Raw object-to-JSX forms are gone from login, register and the social proxy (OTP send/resend throw normalized text).
  assert.doesNotMatch(modalSource, /setError\(data\.error \|\|/)
  assert.doesNotMatch(modalSource, /throw new Error\(data\.error \|\|/)
  assert.doesNotMatch(modalSource, /throw Error\(d\.message\|\|/)
  assert.match(modalSource, /setError\(errorText\(data\.error, 'Kullanıcı adı veya şifre hatalı\.'\)\)/)
  assert.match(modalSource, /setError\(errorText\(data\?\.error, 'Kayıt başarısız oldu'\)\)/)
  assert.match(modalSource, /throw new Error\(errorText\(data\.error, 'SMS gönderilemedi'\)\)/)
  // A refused social request falls back to the provider's own line (SignIn.tsx:168,232,291; SignUp.tsx:755,797,838); the sign-up's is "Kayıt yapılamadı."
  assert.match(modalSource, /throw Error\(errorText\(d\.message,registering\?'Kayıt yapılamadı\.':provider\?provider\+' ile giriş yapılamadı\.':'Giriş yapılamadı\.'\)\)/)
  // Three async handlers own their attempt + previous token and re-check after the last await.
  const handlers = ['handleLogin', 'handleRegisterForm', 'handleRegisterVerify'].map(name => {
    const start = modalSource.indexOf('const ' + name + ' = async')
    const end = modalSource.indexOf('\n  const ', start + 1)
    const body = modalSource.slice(start, end)
    assert.ok(start >= 0 && body.length > 0, name)
    return { name, body }
  })
  for (const { name, body } of handlers) {
    assert.match(body, /loadingAttempt\.current = attempt/, name)
    assert.match(body, /const stale = \(\) => attempt !== loginAttempt\.current\.version \|\| previous !== token\(\)/, name)
    assert.match(body, /if \(stale\(\)\) return/, name + ' drops a stale answer')
    assert.match(body, /if \(!stale\(\)\) setError\(/, name + ' drops a stale error')
    // Every stale return still reaches the ownership-guarded finally (loading is released).
    assert.match(body, /\} finally \{\s*release\(attempt\)\s*\}/, name)
  }
  // The session write of the standard registration sits behind the stale check.
  const verify = handlers[2].body
  assert.ok(verify.indexOf('if (stale()) return') < verify.indexOf("localStorage.setItem('th_user'"))
  // Closing the modal bumps the generation; a superseded request never clears the newer one's loading flag.
  assert.doesNotMatch(modalSource, /socialAttempt/)
  assert.match(modalSource, /const release = \(attempt: number\) => \{ if \(loadingAttempt\.current === attempt\) \{ loadingAttempt\.current = null; setLoading\(false\) \} \}/)
  // No stale return may bypass cleanup: no ownership check outside finally/release remains.
  assert.equal((modalSource.match(/if \(loadingAttempt\.current === attempt\) \{/g) || []).length, 1)
  // Registration form: the session is re-checked right after the username fetch, succeeded or not, before any SMS.
  const form = handlers[1].body
  assert.ok(form.indexOf('.catch(() => null)') < form.indexOf('if (stale()) return'))
assert.ok(form.indexOf('if (stale()) return') < form.indexOf('await sendOtp(phone)'))
  assert.ok(form.indexOf('if (nameCheck?.ok)') > form.indexOf('.catch(() => null)'))
  assert.doesNotMatch(form, /setLoading\(false\)\s*return/)
  // Resend carries the same session guards and owns otpSending through a symbol.
  const resend = modalSource.slice(modalSource.indexOf('const resendOtp = async'), modalSource.indexOf('const age = ageOn'))
  assert.match(resend, /const previous = token\(\), attempt = loginAttempt\.current\.version, owner = Symbol\(\)/)
  assert.match(resend, /if \(!stale\(\)\) setError\(/)
  assert.match(resend, /finally \{\s*if \(otpOwner\.current === owner\) \{ otpOwner\.current = null; setOtpSending\(false\) \}/)
  // cancel() releases loading and the resend flag at once; the in-flight finally then sees another owner.
  // P19: the picker is dropped by abandonPending itself, on every close path (X, backdrop, Escape included).
  assert.match(modalSource, /if \(loginAttempt\.current === attempt\) attempt\.version\+\+\s*abandonPending\(\)\s*setSocialEpoch\(e=>e\+1\)\s*\}/)
})

test('SocialLogin refuses provider callbacks from a closed, superseded or changed session generation', () => {
  const src = fs.readFileSync('src/components/shared/SocialLogin.tsx', 'utf8')
  // The generation is the parent's ref (AnimatePresence keeps stale props on the retained child); live only guards unmount.
  assert.match(src, /active\?:boolean;generation:\{current:number\}\}/)
  assert.match(src, /const fresh=useCallback\(\(g:number\)=>live\.current&&activeRef\.current&&!disabledRef\.current&&generation\.current===g,\[generation\]\)/)
  // SDK effect deps name fresh and generation (eslint exhaustive-deps); the ref object keeps the identity stable.
  assert.match(src, /return\(\)=>\{active=false\}\},\[appleCfg\.ok,fresh,generation\]\)/)
  assert.match(src, /useEffect\(\(\)=>\{\s*live\.current=true\s*return\(\)=>\{live\.current=false\}\s*\},\[\]\)/)
  // Google, Facebook and Apple callbacks all check the captured generation before reaching the proxy.
  assert.match(src, /const g=generation\.current\s*load\('https:\/\/accounts\.google\.com/)
  assert.match(src, /callback:r=>\{if\(active&&fresh\(g\)&&r\.credential\)callback\.current\(\{provider:'google'/)
  assert.match(src, /r=>\{if\(fresh\(g\)&&r\.authResponse\?\.accessToken\)callback\.current\(\{provider:'facebook'/)
  assert.match(src, /const r=await w\(\)\.AppleID!\.auth\.signIn\(\)[\s\S]{0,200}?if\(!fresh\(g\)\)return/)
  assert.match(src, /\}catch\(e\)\{\s*if\(!fresh\(g\)\)return\s*const code=/)
})
test('LoginModal owns the social generation: every close path invalidates callbacks before onClose', () => {
  // Parent-owned ref handed to both SocialLogin mounts.
  assert.match(modalSource, /const socialGen = useRef\(0\)/)
  assert.equal((modalSource.match(/generation=\{socialGen\}/g) || []).length, 2)
  // Shared close wrapper bumps first, then calls the prop; overlay, X and welcome close use it.
  assert.match(modalSource, /const requestClose = useCallback\(\(\) => \{ abandonPending\(\); onClose\(\) \}, \[abandonPending, onClose\]\)/)
  // P19: the backdrop and the X button close the business picker too (user decision); neither is held back by `choice`.
  assert.doesNotMatch(modalSource, /choice \? undefined : dismiss/)
  assert.equal((modalSource.match(/onClick=\{dismiss\}/g) || []).length, 2)
  assert.doesNotMatch(modalSource, /\{!choice && <button/)
  assert.match(modalSource, /setWelcomeName\(null\)\s*requestClose\(\)/)
  assert.match(modalSource, /onLogin\(user\)\s*requestClose\(\)/)
  // Escape bumps synchronously in the key handler; no raw onClose() call is left in any close path.
  assert.match(modalSource, /e\.key === 'Escape'\) dismiss\(\)/)
  assert.doesNotMatch(modalSource, /if \(!choice && e\.key === 'Escape'\)/, 'Escape closes the picker as well')
  assert.match(modalSource, /\}, \[isOpen, dismiss\]\)/)
  // Only one raw call remains: the requestClose wrapper, which abandons everything before calling the prop.
  assert.equal((modalSource.match(/onClose\(\)/g) || []).length, 1)
  // Prop-driven close and a session change in another tab (cancel) bump too.
  assert.match(modalSource, /if \(!isOpen\) \{ abandonPending\(\); return \}/)
  assert.match(modalSource, /if \(loginAttempt\.current === attempt\) attempt\.version\+\+\s*abandonPending\(\)\s*setSocialEpoch\(e=>e\+1\)\s*\}/)
  // A session change while open remounts the social buttons so the Google SDK re-binds with the new generation.
  assert.match(modalSource, /const \[socialEpoch,setSocialEpoch\]=useState\(0\)/)
  assert.equal(modalSource.split("generation={socialGen} key={'social/'+socialEpoch}").length - 1, 2)
  // socialLogin itself refuses when the modal is closed (rapid reopen), a request is in flight or one was
  // started in the same tick (state not yet re-rendered).
  assert.match(modalSource, /if\(loading\|\|!isOpen\|\|socialSubmitting\.current!==null\)return/)
  // The sign-in window's title never carries over: a social attempt clears it when it starts, and sets it only for the
  // sign-in tab (the social sign-up and the sign-up tab's social buttons show a plain line, CompleteGoogleProfile.tsx:420-424, SignUp.tsx:755,782).
  assert.match(modalSource, /setLoading\(true\);setError\(null\);setErrorTitle\(null\)/)
  assert.match(modalSource, /const titled=tab==='login'&&!registering/)
  assert.match(modalSource, /if\(!stale\(\)\)\{setError\(socialErrorText\(e,credential\.provider,registering\)\);if\(titled\)setErrorTitle\(LOGIN_FAILED\)\}/)
  // Every setter of the title: the password window (two paths), the social window, and five resets (tab switch, open, both
  // attempt starts, "Tekrar Dene"), plus the Apple popup failure (socialSdkError, titled on the sign-in tab only). No other
  // path leaves an old title.
  assert.equal((modalSource.match(/setErrorTitle\(/g) || []).length, 9, 'setErrorTitle call sites')
  assert.match(modalSource, /setErrorTitle\(message&&tab==='login'\?LOGIN_FAILED:null\)/)
})
test('LoginModal abandonPending releases every in-flight social/OTP ref and flag on every close path', () => {
  // P19: it also counts the close (a business check answered after it shows no picker) and drops the picker.
  assert.match(modalSource, /const closeGen = useRef\(0\)/)
  assert.match(modalSource, /const abandonPending = useCallback\(\(\) => \{\s*closeGen\.current\+\+\s*socialGen\.current\+\+\s*loginAttempt\.current\.version\+\+\s*loadingAttempt\.current = null; setLoading\(false\)\s*socialSubmitting\.current = null\s*otpOwner\.current = null; setOtpSending\(false\)\s*socialPendingRef\.current = null; setSocialPending\(null\)\s*socialLinkRef\.current = null; setSocialLink\(null\)\s*setChoice\(null\)\s*\}, \[\]\)/)
  // Close paths that run it: requestClose (X, overlay, welcome), Escape, prop-driven close, session change.
  assert.match(modalSource, /const requestClose = useCallback\(\(\) => \{ abandonPending\(\); onClose\(\) \}, \[abandonPending, onClose\]\)/)
  assert.match(modalSource, /e\.key === 'Escape'\) dismiss\(\)/)
  assert.match(modalSource, /if \(!isOpen\) \{ abandonPending\(\); return \}/)
  assert.match(modalSource, /if \(loginAttempt\.current === attempt\) attempt\.version\+\+\s*abandonPending\(\)/)
  // No close path keeps a hand-rolled partial invalidation.
  assert.doesNotMatch(modalSource, /!isOpen\) \{ loginAttempt\.current\.version\+\+/)
  assert.doesNotMatch(modalSource, /Escape'\) \{ socialGen/)
  // A new attempt after close takes ownership again; the old request's finally cannot release it.
  assert.match(modalSource, /if\(loading\|\|!isOpen\|\|socialSubmitting\.current!==null\)return/)
  assert.match(modalSource, /finally\{if\(socialSubmitting\.current===attempt\)socialSubmitting\.current=null;release\(attempt\)\}/)
  assert.equal((modalSource.match(/socialSubmitting\.current = attempt\n/g) || []).length, 1)
})

test('LoginModal invalidates the pending registration on every form edit, tab switch, back and close; SMS is bound to one phone', () => {
  assert.match(modalSource, /const invalidate = \(\) => \{ loginAttempt\.current\.version\+\+ \}/)
  // Every registration field edit and consent toggle bumps the generation synchronously.
  for (const name of ['RegFirst','RegLast','RegUsername','RegBirthDate','RegEmail','RegPassword','RegPasswordRepeat'])
    assert.equal((modalSource.match(new RegExp('onChange=\\{e => \\{ invalidate\\(\\); set' + name + '\\(', 'g')) || []).length, 1, name)
  for (const name of ['ConsentTerms','ConsentKvkk','ConsentExplicit','ConsentMarketing'])
    assert.equal((modalSource.match(new RegExp('onChange=\\{e => \\{ invalidate\\(\\); set' + name + '\\(e\\.target\\.checked\\) \\}\\}', 'g')) || []).length, 1, name)
  assert.match(modalSource, /onChange=\{e => editPhone\(formatPhone\(e\.target\.value\)\)\}/)
  assert.doesNotMatch(modalSource, /onChange=\{e => setRegPhone\(/)
  assert.match(modalSource, /const editPhone = \(value: string\) => \{ invalidate\(\); regPhoneRef\.current = value; setRegPhone\(value\) \}/)
  // Tab switch and the OTP back button abandon the attempt; tab switch also drops the loading owner.
  assert.match(modalSource, /const switchTab = \(t: 'login' \| 'register'\) => \{\s*(?:\/\/[^\n]*\n\s*)*if\(socialPendingRef\.current\)return\s*invalidate\(\)\s*loadingAttempt\.current = null\s*setTab\(t\)/)
  assert.match(modalSource, /onClick=\{\(\) => \{ invalidate\(\); setRegStep\('form'\); setError\(null\) \}\}/)
  // Close paths abandon everything synchronously via the shared abandonPending().
  assert.match(modalSource, /const requestClose = useCallback\(\(\) => \{ abandonPending\(\); onClose\(\) \}, \[abandonPending, onClose\]\)/)
  assert.match(modalSource, /e\.key === 'Escape'\) dismiss\(\)/)
  // SMS is sent to the captured number and the OTP step opens only if that number is still the live one.
  assert.match(modalSource, /const sendOtp = async \(phone: string = regPhone\) => \{[\s\S]{0,200}?body: JSON\.stringify\(\{ phone \}\)/)
  const form = modalSource.slice(modalSource.indexOf('const handleRegisterForm = async'), modalSource.indexOf('const handleRegisterVerify = async'))
  assert.match(form, /const phone = regPhoneRef\.current\s*await sendOtp\(phone\)\s*if \(stale\(\) \|\| phone !== regPhoneRef\.current\) return\s*setOtpCode\(''\)\s*setRegStep\('otp'\)/)
  assert.match(modalSource, /await sendOtp\(regPhoneRef\.current\)/)
  // The OTP code field itself must not invalidate (typing the code while verifying is legitimate).
  assert.match(modalSource, /onCode=\{code => \{ setOtpCode\(code\); if \(error\) setError\(null\) \}\}/)
})

test('SocialRegistration binds the SMS round trip to the submitted phone and ignores an abandoned submit', () => {
  const src = fs.readFileSync('src/components/shared/SocialRegistration.tsx', 'utf8')
  // Every profile edit bumps the edit generation; phone keeps its live ref.
  assert.match(src, /const editGen=useRef\(0\)\s*const edit=\(apply:\(\)=>void\)=>\{editGen\.current\+\+;apply\(\)\}\s*const editPhone=\(value:string\)=>edit\(\(\)=>\{phoneRef\.current=value;setPhone\(value\)\}\)/)
  assert.match(src, /onChange=\{e=>\{editPhone\(/)
  assert.match(src, /onChange=\{e=>\{edit\(\(\)=>setUsername\(cleanUsername\(e\.target\.value\)\)\);setLocalError\(null\)\}\}/)
  for (const set of ['setTerms','setKvkk','setExplicit','setMarketing'])
    assert.equal((src.split(`onChange={e=>edit(()=>${set}(e.target.checked))}`).length - 1), 1, set)
  assert.doesNotMatch(src, /onChange=\{e=>set(Terms|Kvkk|Explicit|Marketing)\(/)
  // All profile inputs and consents sit in one fieldset locked while sending or busy.
  assert.match(src, /<fieldset disabled=\{busy\|\|sending\} className="min-w-0 space-y-3">\s*<legend className="sr-only">Hesap bilgileri<\/legend>/)
  const fieldset = src.slice(src.indexOf('<fieldset disabled='), src.indexOf('</fieldset>'))
  for (const needle of ['value={username}', 'value={formatPhone(phone)}', 'checked={terms}', 'checked={kvkk}', 'checked={explicit}', 'checked={marketing}'])
    assert.ok(fieldset.includes(needle), needle + ' inside the locked fieldset')
  assert.ok(!fieldset.includes('onClick={proceed}'), 'the submit button stays outside the fieldset (retry remains possible)')
  // The OTP transition needs the same edit generation; confirmation re-validates the consents it submits.
  assert.match(src, /const sentTo=phoneRef\.current,gen=editGen\.current[\s\S]{0,300}?if\(await send\(sentTo\)&&editGen\.current===gen&&phoneRef\.current===sentTo\)setStep\('otp'\)/)
  assert.match(src, /function confirm\(\)\{\s*if\(busy\)return\s*if\(code\.length!==6\)\{setLocalError\(OTP_LENGTH_ERROR\);return\}[\s\S]{0,200}?const invalid=socialRegistrationError\(\{username,phone,terms,kvkk\}\)\s*if\(invalid\)\{setStep\('form'\);setLocalError\(invalid\);return\}/)
  assert.match(src, /onClick=\{\(\)=>\{editGen\.current\+\+;setStep\('form'\);setLocalError\(null\)\}\}/)
  assert.doesNotMatch(src, /onChange=\{e=>\{setPhone\(/)
  assert.match(src, /async function send\(to=phoneRef\.current\)/)
  assert.match(src, /body:JSON\.stringify\(\{phone:to\}\)\}\)/)
  // Resend still targets the number of the open OTP step (the form is not editable there).
  assert.match(src, /onResend=\{\(\)=>\{setCode\(''\);void send\(\)\}\}/)
})

test('LoginModal keeps a pending social registration in charge: tabs are locked, switchTab is inert and a same-tick duplicate submit is refused', () => {
  const src = fs.readFileSync('src/components/shared/LoginModal.tsx', 'utf8')
  // The guard sits before invalidate(): a programmatic tab switch cannot drop the pending attempt or its loading flag.
  assert.match(src, /const switchTab = \(t: 'login' \| 'register'\) => \{\s*(?:\/\/[^\n]*\n\s*)*if\(socialPendingRef\.current\)return\s*invalidate\(\)/)
  // Both top tabs are disabled only while the social profile/OTP/registration is active (E2 tab switch during
  // a standard availability check keeps working, so `loading` is deliberately not part of the lock).
  const tabs = src.slice(src.indexOf('{/* Sekmeler */}'), src.indexOf('{/* Form alanı */}'))
  assert.equal((tabs.match(/disabled=\{!!socialPending\}/g) || []).length, 2)
  assert.equal((tabs.match(/onClick=\{\(\) => switchTab\('(login|register)'\)\}/g) || []).length, 2)
  // Same-tick duplicate social submission: synchronous ref, owned by the attempt, released in cancel() and finally.
  assert.match(src, /const socialSubmitting = useRef<number \| null>\(null\)/)
  assert.match(src, /if\(loading\|\|!isOpen\|\|socialSubmitting\.current!==null\)return/)
  assert.match(src, /loadingAttempt\.current = attempt\s*socialSubmitting\.current = attempt\s/)
  assert.match(src, /\}finally\{if\(socialSubmitting\.current===attempt\)socialSubmitting\.current=null;release\(attempt\)\}/)
  assert.match(src, /loadingAttempt\.current = null; setLoading\(false\)\s*socialSubmitting\.current = null\s*otpOwner\.current = null/)
  // Standard tabs (no pending social registration) still switch and invalidate exactly as before.
  assert.match(src, /setTab\(t\)\s*setError\(null\)\s*setLoading\(false\)/)
  // Vazgeç on the social form stays independent of the tab lock and loading.
  assert.match(src, /onCancel=\{\(\) => \{ socialPendingRef\.current=null; setSocialPending\(null\); setError\(null\) \}\}/)
})

// ── P10-B: the window is run for real with a small hook runtime (no DOM here): state, effects and handlers
// are the component's own, only fetch, storage, location and the child components are stand-ins.
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate) }
function runModal({ props = {}, url = '/', stored = {}, account, fetch = async () => { throw new TypeError('Failed to fetch') }, opener, inert = false } = {}) {
  const cells = [], store = new Map(Object.entries(stored)), listeners = {}, nav = [], calls = [], written = [], picked = []
  let i = 0, dirty = false, queue = []
  const same = (a, b) => a && b && a.length === b.length && a.every((v, n) => Object.is(v, b[n]))
  const react = {
    ...React,
    useState: init => { const n = i++; if (!(n in cells)) cells[n] = typeof init === 'function' ? init() : init; return [cells[n], v => { const next = typeof v === 'function' ? v(cells[n]) : v; if (!Object.is(next, cells[n])) { cells[n] = next; dirty = true } }] },
    useRef: init => { const n = i++; return cells[n] ??= { current: init } },
    useCallback: (fn, deps) => { const n = i++; if (!cells[n] || !same(cells[n].deps, deps)) cells[n] = { fn, deps }; return cells[n].fn },
    useEffect: (fn, deps) => { const n = i++; if (!cells[n] || !same(cells[n].deps, deps)) { const old = cells[n]; cells[n] = { deps }; queue.push(() => { old?.stop?.(); cells[n].stop = fn() }) } },
  }
  const window = {
    addEventListener: (type, fn) => { (listeners[type] ??= new Set()).add(fn) },
    removeEventListener: (type, fn) => listeners[type]?.delete(fn),
    dispatchEvent: event => { for (const fn of [...(listeners[event.type] ?? [])]) fn(event) },
  }
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => { written.push([k, v]); store.set(k, v) }, removeItem: k => store.delete(k) }
  const at = new URL(url, 'https://example.org')
  const location = { pathname: at.pathname, search: at.search, hash: at.hash, assign: to => nav.push(['assign', to]), replace: to => nav.push(['replace', to]) }
  // Focus stand-in: the card gets its ref; `stops` are what the Tab trap finds in it.
  const body = { style: {} }
  const document = { body, activeElement: opener ?? body }
  const focusable = (name, extra) => ({ name, isConnected: true, tabIndex: 0, getClientRects: () => [{}], focus() { document.activeElement = this }, ...extra })
  const card = focusable('card', { tabIndex: -1, stops: [], focused: 0, inert, contains: el => el === card || card.stops.includes(el), querySelectorAll: () => card.stops, focus() { if (card.inert) return; card.focused++; document.activeElement = card } })
  const timers = new Set()
  const attach = make => (type, props, key) => { if (props['data-modal-card'] !== undefined && props.ref) props.ref.current = card; return make(type, props, key) }
  const runtime = require('react/jsx-runtime')
  const map = {
    react,
    'react/jsx-runtime': { ...runtime, jsx: attach(runtime.jsx), jsxs: attach(runtime.jsxs) },
    'next/link': { __esModule: true, default: 'a' },
    'framer-motion': { motion: { div: 'div', form: 'form' }, AnimatePresence: 'x-presence' },
    '@/components/icons': new Proxy({}, { get: (_, name) => 'svg-' + String(name) }),
    '@/components/icons/mobil': new Proxy({}, { get: (_, name) => 'svg-' + String(name) }),
    '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
    '@/lib/mobil': { api: async () => typeof account === 'function' ? account() : account, token: () => JSON.parse(store.get('th_user') || '{}').jwt || '' },
    '@/lib/business-selection': { loginBusiness: a => a.services.length === 1 ? a.services[0] : null, selectBusiness: (a, id) => picked.push(id) },
    '@/lib/loginDestination': load('src/lib/loginDestination.ts', {}),
    './SocialLogin': { __esModule: true, default: 'social-login' },
    './SocialRegistration': { __esModule: true, default: 'social-registration' },
    './OtpStep': { __esModule: true, default: 'otp-step' },
    './SocialLink': { ...load('src/components/shared/SocialLink.tsx', { '@/components/icons': {}, '@/components/icons/mobil': {}, '@/lib/utils': {} }), __esModule: true, default: 'social-link' },
    './LegalReader': legalStub,
    '@/lib/authRules': rules,
    './RegisterSteps': { PostRegisterVehicle: 'post-register-vehicle', RegisterPhoto: 'register-photo', uploadRegisterPhoto: async () => true, WELCOME: { register: { title: 'Kayıt tamamlandı!', message: '' }, social: { title: 'Kayıt Başarılı!', message: '' } }, LOGIN_SUCCESS: { title: 'Giriş Başarılı!', message: '' }, LOGIN_FAILED: 'Giriş Başarısız', LOGIN_OFFLINE: 'Bağlantı Hatası', PHOTO_FAILED: 'Profil fotoğrafı yüklenemedi' },
  }
  const code = ts.transpileModule(modalSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const out = {}
  new Function('exports', 'require', 'window', 'location', 'localStorage', 'document', 'fetch', 'setInterval', 'clearInterval', 'Node', code)(out, k => map[k] ?? require(k), window, location, localStorage, document,
    async (path, init) => { calls.push({ path: String(path), body: init?.body && JSON.parse(init.body) }); return fetch(String(path), init) },
    fn => { timers.add(fn); return fn }, fn => timers.delete(fn), { DOCUMENT_POSITION_PRECEDING: 2, DOCUMENT_POSITION_FOLLOWING: 4 })
  const current = { isOpen: true, onLogin: () => {}, ...props, onClose: () => { current.isOpen = false; dirty = true } }
  let tree
  const render = () => {
    for (let round = 0; round < 25; round++) {
      dirty = false; i = 0
      tree = out.default(current)
      const run = queue; queue = []
      run.forEach(fn => fn())
      if (!dirty) return
    }
    throw Error('render loop')
  }
  const nodes = () => {
    if (dirty) render()
    const found = []
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (node === null || typeof node !== 'object') return
      if (typeof node.type === 'function') return walk(node.type(node.props))
      found.push(node); walk(node.props.children)
    }
    walk(tree)
    return found
  }
  const text = node => Array.isArray(node) ? node.map(text).join('') : node === null || node === undefined || typeof node === 'boolean' ? '' : typeof node === 'object' ? typeof node.type === 'function' ? text(node.type(node.props)) : text(node.props.children) : String(node)
  const all = type => nodes().filter(node => node.type === type)
  const one = (list, what) => { assert.equal(list.length, 1, what + ': ' + list.length); return list[0] }
  const button = name => one(all('button').filter(b => (b.props['aria-label'] ?? text(b).trim()) === name), name)
  const input = (key, value) => one(all('input').filter(node => node.props[key] === value), value)
  const type = (key, value, typed) => input(key, value).props.onChange({ target: { value: typed } })
  render()
  return {
    nav, calls, written, store, picked, props: current, all, button, input, type, text, nodes, one,
    html: () => nodes().length && text(tree),
    /** The window is opened again (the prop turns true): the form comes back as on a fresh open. */
    reopen: () => { current.isOpen = true; dirty = true; nodes() },
    submit: async () => { one(all('form'), 'form').props.onSubmit({ preventDefault() {} }); await flush() },
    key: key => { nodes(); window.dispatchEvent({ type: 'keydown', key }) },
    document, card, focusable, timers,
    /** true when the trap moved the focus itself (the browser's own step is cancelled). */
    tab: shiftKey => { nodes(); let stopped = false; window.dispatchEvent({ type: 'keydown', key: 'Tab', shiftKey, preventDefault() { stopped = true } }); return stopped },
    fire: (type, extra) => { nodes(); window.dispatchEvent({ type, ...extra }) },
    alert: () => all('div').filter(node => node.props.role === 'alert').map(text),
  }
}
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body })
const htmlPage = { ok: false, status: 502, json: async () => JSON.parse('<html>') }
const user = { id: 8, username: 'ayse_y', name: 'Ayşe Yılmaz', firstName: 'Ayşe', lastName: 'Yılmaz' }
async function signIn(options) {
  // P19: the "Giriş Başarılı!" window is skipped here (feedbackMs 0); its own test is in p19-auth-parity.test.cjs.
  const m = runModal({ fetch: async () => json({ success: true, jwt: 'j', user }), account: { id: 8, services: [] }, ...options, props: { feedbackMs: 0, ...options.props } })
  m.type('autoComplete', 'username', 'ayse_y')
  m.type('autoComplete', 'current-password', 'GizliSifre1')
  await m.submit()
  return m
}
function fillRegister(m, patch = {}) {
  const v = { given: 'Ayşe', family: 'Yılmaz', username: 'ayse_y', phone: '5321234567', birth: '1990-05-15', ...patch }
  m.type('autoComplete', 'given-name', v.given); m.type('autoComplete', 'family-name', v.family); m.type('autoComplete', 'username', v.username)
  m.type('placeholder', 'Şifre', 'GizliSifre1'); m.type('placeholder', 'Şifre tekrar', 'GizliSifre1')
  m.type('autoComplete', 'tel-national', v.phone); m.type('autoComplete', 'bday', v.birth)
  for (const n of [0, 1]) m.all('input').filter(node => node.props.type === 'checkbox')[n].props.onChange({ target: { checked: true } })
}
const registerApi = async path => path.includes('availability') ? json({ available: true }) : path.includes('otp/send') ? json({ success: true }) : json({ success: true, jwt: 'j', user })
async function signUp(url, props) {
  const m = runModal({ url, props: { defaultTab: 'register', ...props }, fetch: registerApi })
  fillRegister(m)
  await m.submit()
  const otp = m.one(m.all('otp-step'), 'otp')
  otp.props.onCode('123456')
  m.one(m.all('otp-step'), 'otp').props.onConfirm()
  await flush()
  assert.match(m.html(), /Hoş Geldin, Ayşe!/)
  return m
}

test('login: a customer leaves the landing page with replace, also with a query or hash; elsewhere the page stays', async () => {
  for (const [url, expected] of [['/', [['replace', '/hizmet-sec']]], ['/?ref=1', [['replace', '/hizmet-sec']]], ['/#sss', [['replace', '/hizmet-sec']]], ['/randevu', []]]) {
    const m = await signIn({ url })
    assert.deepEqual(m.nav, expected, url)
    assert.equal(m.props.isOpen, false)
    assert.deepEqual(m.written.map(([key]) => key), ['th_user'])
  }
  const owner = { id: 8, services: [{ id: 4, name: 'A' }] }
  assert.deepEqual((await signIn({ url: '/', account: owner })).nav, [['replace', '/isletmem']])
  assert.deepEqual((await signIn({ url: '/randevu', account: owner })).nav, [['assign', '/isletmem']])
})

test('guest buttons: the landing page opens the hub, any other page only closes the window', () => {
  for (const [label, props] of [['Misafir olarak devam et', {}], ['Şimdilik geç', { defaultTab: 'register', introRegistration: true }]])
    for (const [url, expected] of [['/', [['assign', '/hizmet-sec']]], ['/?ref=1', [['assign', '/hizmet-sec']]], ['/randevu?servis=4', []]]) {
      const m = runModal({ url, props })
      m.button(label).props.onClick()
      m.nodes()
      assert.deepEqual([m.nav, m.props.isOpen], [expected, false], label + ' ' + url)
    }
  assert.doesNotMatch(runModal({ props: { defaultTab: 'register' } }).html(), /Şimdilik geç/, 'only the intro offers it')
})

test('welcome step: X, backdrop, Escape and the button all leave to the hub on the landing page and stay elsewhere', async () => {
  const ways = {
    x: m => m.button('Kapat').props.onClick(),
    backdrop: m => m.one(m.all('div').filter(node => /backdrop-blur/.test(node.props.className ?? '')), 'backdrop').props.onClick(),
    escape: m => m.key('Escape'),
    // P19: the vehicle step's "Daha sonra ekleyeceğim" (Onboarding.tsx:3796) replaced "Şimdilik Geç".
    button: m => m.button('Daha sonra ekleyeceğim').props.onClick(),
  }
  for (const [name, leave] of Object.entries(ways))
    for (const [url, expected] of [['/', [['replace', '/hizmet-sec']]], ['/randevu', []]]) {
      const m = await signUp(url)
      leave(m); m.nodes()
      assert.deepEqual([m.nav, m.props.isOpen], [expected, false], name + ' ' + url)
    }
  // Before a sign-up the same three only close, also on the landing page.
  for (const name of ['x', 'backdrop', 'escape']) {
    const m = runModal({ url: '/' })
    ways[name](m); m.nodes()
    assert.deepEqual([m.nav, m.props.isOpen], [[], false], name)
  }
  // P19: the vehicle form sits inside the window (the stand-in is drawn); the garage route is no longer opened from here.
  const add = await signUp('/randevu')
  assert.equal(add.all('post-register-vehicle').length, 1)
  assert.doesNotMatch(add.html(), /Aracımı Ekle/)
})

test('register tab opens the form at once, in the mobile order, with the business line below', () => {
  const m = runModal()
  m.all('button').filter(b => m.text(b).trim() === 'Kayıt Ol')[0].props.onClick()
  const html = m.html()
  assert.doesNotMatch(html, /Nasıl kayıt olmak|Araç sahibiyim|← Geri/)
  for (const part of ['Yeni Hesap Oluşturun', 'Bilgilerinizi girerek hızlıca kayıt olun', 'İşletme sahibi misiniz?', 'TamirHanem 18+ yaş kullanıcılar için hizmet vermektedir.']) assert.ok(html.includes(part), part)
  const fields = () => m.all('input').filter(node => node.props.type !== 'checkbox').map(node => node.props.id ?? node.props.autoComplete)
  assert.deepEqual(fields(), ['given-name', 'family-name', 'username', 'new-password', 'new-password', 'tel-national', 'bday'])
  assert.equal(m.button('Opsiyonel bilgiler ekle').props['aria-expanded'], false)
  m.button('Opsiyonel bilgiler ekle').props.onClick()
  assert.deepEqual(fields(), ['given-name', 'family-name', 'username', 'new-password', 'new-password', 'tel-national', 'email', 'reg-referral', 'bday'])
  assert.equal(m.button('Opsiyonel bilgileri gizle').props['aria-expanded'], true)
  assert.equal(m.text(m.one(m.all('button').filter(b => b.props.type === 'submit'), 'submit')).trim(), 'Kayıt Ol')
  assert.equal(m.one(m.all('a').filter(a => m.text(a).trim() === 'Servis Başvurusu Yap'), 'business link').props.href, 'https://app.tamirhanem.com/register.html')
  // Each password has its own show button.
  m.button('Şifre tekrarını göster').props.onClick()
  assert.deepEqual([m.input('placeholder', 'Şifre').props.type, m.input('placeholder', 'Şifre tekrar').props.type], ['password', 'text'])
})

test('optional section opens by itself for a pending referral or a default e-mail', async () => {
  const has = (m, id) => m.all('input').some(node => node.props.id === id || node.props.autoComplete === id)
  const plain = { defaultTab: 'register' }
  assert.equal(has(runModal({ props: plain }), 'reg-referral'), false)
  assert.equal(has(runModal({ props: plain, stored: { pending_referral_code: 'ALI123' }, fetch: async () => json({ valid: true }) }), 'reg-referral'), true)
  assert.equal(runModal({ props: { ...plain, defaultEmail: 'a@b.co' } }).input('autoComplete', 'email').props.value, 'a@b.co')
})

test('inline errors appear only after typing or leaving the field', () => {
  const m = runModal({ props: { defaultTab: 'register' } })
  const errors = () => m.all('p').filter(p => p.props.className === 'text-xs text-red-600 dark:text-red-400').map(m.text)
  assert.deepEqual(errors(), [])
  m.type('autoComplete', 'given-name', 'A'); m.type('autoComplete', 'username', 'ali')
  m.type('placeholder', 'Şifre', '123'); m.type('placeholder', 'Şifre tekrar', '12')
  m.type('autoComplete', 'tel-national', '532')
  assert.deepEqual(errors(), ['Ad en az 2 karakter olmalı', 'En az 5 karakter', 'Şifre en az 6 karakter olmalı', 'Şifreler eşleşmiyor'])
  fillRegister(m)
  assert.deepEqual(errors(), [])
  m.type('autoComplete', 'tel-national', ''); m.input('autoComplete', 'tel-national').props.onBlur()
  assert.deepEqual(errors(), ['Telefon numarası gerekli'])
  m.type('autoComplete', 'tel-national', '532')
  assert.deepEqual(errors(), ['Geçerli bir telefon numarası girin'])
  m.type('autoComplete', 'tel-national', '5321234567')
  assert.match(m.html(), /\d+ yaş/)
  m.type('autoComplete', 'bday', ''); assert.deepEqual(errors(), [])
  m.input('autoComplete', 'bday').props.onBlur()
  assert.deepEqual(errors(), ['Doğum tarihi zorunlu'])
  m.type('autoComplete', 'bday', new Date().getFullYear() - 10 + '-01-01')
  assert.deepEqual(errors(), ['18 yaşından küçükler kayıt olamaz'])
  assert.match(m.html(), /(9|10) yaş/)
})

test('phone and username inline errors are tied to their input (aria-invalid, aria-describedby) and announced once', async () => {
  const TAKEN = 'Bu telefon numarası zaten kayıtlı'
  const m = runModal({ props: { defaultTab: 'register' }, fetch: async path => path.includes('availability') ? json({ available: false, reason: TAKEN, format_valid: true }) : registerApi(path) })
  const phone = () => m.input('autoComplete', 'tel-national')
  const user = () => m.input('autoComplete', 'username')
  const described = input => {
    const id = input().props['aria-describedby']
    if (!id) return null
    const p = m.one(m.all('p').filter(node => node.props.id === id), 'error text ' + id)
    return { text: m.text(p), role: p.props.role }
  }
  // Clean fields carry neither attribute.
  assert.equal(phone().props['aria-invalid'], undefined); assert.equal(described(phone), null)
  assert.equal(user().props['aria-invalid'], undefined); assert.equal(described(user), null)
  assert.doesNotMatch(phone().props.className, /red/, 'no error border on a clean field')
  // Username: too short while typing.
  m.type('autoComplete', 'username', 'ali')
  assert.equal(user().props['aria-invalid'], true)
  assert.deepEqual(described(user), { text: 'En az 5 karakter', role: 'alert' })
  assert.match(user().props.className, /border-red-500\/60/)
  m.type('autoComplete', 'username', 'ali_y')
  assert.equal(user().props['aria-invalid'], undefined); assert.equal(described(user), null)
  assert.doesNotMatch(user().props.className, /red/)
  m.type('autoComplete', 'tel-national', '5559998877')
  m.nodes() // the mock runtime arms the availability effect (500 ms timer) on render
  await new Promise(resolve => setTimeout(resolve, 650)); await flush()
  assert.equal(phone().props['aria-invalid'], true)
  assert.deepEqual(described(phone), { text: TAKEN, role: 'alert' })
  assert.match(phone().props.className, /border-red-500\/60/)
  assert.equal(m.all('p').filter(p => p.props.role === 'alert' && m.text(p) === TAKEN).length, 1, 'the warning is one live node, not one per render')
  // Another number clears all of it; a local format error is tied the same way.
  m.type('autoComplete', 'tel-national', '5321')
  assert.equal(phone().props['aria-invalid'], undefined); assert.equal(described(phone), null)
  assert.equal(m.all('p').filter(p => m.text(p) === TAKEN).length, 0)
  phone().props.onBlur(); m.type('autoComplete', 'tel-national', '532')
  assert.equal(phone().props['aria-invalid'], true)
  assert.deepEqual(described(phone), { text: 'Geçerli bir telefon numarası girin', role: 'alert' })
  // The other fields keep their plain hint: no id, no role, no aria on the input.
  m.type('placeholder', 'Şifre', '123')
  const pass = m.input('placeholder', 'Şifre')
  assert.equal(pass.props['aria-invalid'], undefined); assert.equal(pass.props['aria-describedby'], undefined)
  assert.equal(m.all('p').filter(p => m.text(p) === 'Şifre en az 6 karakter olmalı')[0].props.role, undefined)
})

test('an invalid optional e-mail stops before any request; a valid or empty one goes on', async () => {
  for (const [email, sent] of [['a@b', false], ['yok', false], ['', true], [' a@b.co ', true]]) {
    const m = runModal({ props: { defaultTab: 'register' }, fetch: registerApi })
    fillRegister(m)
    m.button('Opsiyonel bilgiler ekle').props.onClick()
    m.type('autoComplete', 'email', email)
    m.button('Opsiyonel bilgileri gizle').props.onClick()
    await m.submit()
    assert.equal(m.calls.some(call => call.path.includes('otp/send')), sent, email)
    if (sent) continue
    assert.deepEqual(m.calls, [])
    assert.deepEqual(m.alert(), ['Geçerli bir e-posta girin.'])
    assert.equal(m.input('autoComplete', 'email').props.value, email, 'the hidden section opens so the value can be fixed')
  }
})

test('login errors: a dropped connection and an unreadable answer have their own texts, both in Turkish', async () => {
  const failed = async options => (await signIn(options)).alert()
  // P19: the app's window titles sit over the same texts (SignIn.tsx:425, 435), and under a title the window has "Tekrar Dene" (942-962).
  assert.deepEqual(await failed({ fetch: undefined }), ['Bağlantı Hatasıİnternet bağlantınızı kontrol edip tekrar deneyin.Tekrar Dene'])
  assert.deepEqual(await failed({ fetch: async () => htmlPage }), ['Giriş BaşarısızBeklenmeyen bir hata oluştu. Lütfen tekrar deneyin.Tekrar Dene'])
  const social = async options => {
    const m = runModal(options)
    m.one(m.all('social-login'), 'social').props.onCredential({ provider: 'google', idToken: 'g' })
    await flush()
    return m.alert()
  }
  // The social window carries the same "Giriş Başarısız" + "Tekrar Dene" for every path (SignIn.tsx:163-169,212-217,942-962).
  const window = text => ['Giriş Başarısız' + text + 'Tekrar Dene']
  const network = window('Bağlantı hatası. Lütfen tekrar deneyin.'), unreadable = window('Beklenmeyen bir hata oluştu.')
  // An unreadable body is the hooks' "Sunucu yanıtı geçersiz." (useGoogleAuth.ts:127, useFacebookAuth.ts:121).
  const invalid = window('Sunucu yanıtı geçersiz.')
  assert.deepEqual(await social({}), network)
  assert.deepEqual(await social({ fetch: async () => htmlPage }), invalid)
  assert.deepEqual(await social({ fetch: async () => json(null) }), unreadable)
  assert.deepEqual(await social({ fetch: async () => json({ message: 'Hesabınız engellenmiştir.' }, 403) }), window('Hesabınız engellenmiştir.'))
  // The account request after the provider answer can fail the same two ways.
  const ok = async () => json({ success: true, jwt: 'j', user })
  assert.deepEqual(await social({ fetch: ok, account: () => { throw new TypeError('Failed to fetch') } }), network)
  assert.deepEqual(await social({ fetch: ok, account: () => JSON.parse('<') }), invalid)
})

const socialButton = (m, provider = 'google') => { m.one(m.all('social-login'), 'social').props.onCredential({ provider, idToken: 'g' }) }
const tab = (m, label) => m.all('button').filter(b => m.text(b).trim() === label)[0].props.onClick()
const retries = m => m.all('button').filter(b => m.text(b).trim() === 'Tekrar Dene').length
const PROVIDERS = [['google', 'Google'], ['apple', 'Apple'], ['facebook', 'Facebook']]

test('social sign-in errors are the app\'s window: "Giriş Başarısız" over the text and "Tekrar Dene" under it for every provider and every path; the button sends nothing (SignIn.tsx:163-169,212-217,231-233,286-292,336-341,942-962)', async () => {
  for (const [provider] of PROVIDERS) {
    const m = runModal({ fetch: async () => json({ message: 'Hesabınız engellenmiştir.' }, 403) })
    const before = m.calls.length
    socialButton(m, provider); await flush()
    assert.deepEqual(m.alert(), ['Giriş BaşarısızHesabınız engellenmiştir.Tekrar Dene'], provider)
    assert.equal(m.calls.length, before + 1, provider + ': one request')
    // "Tekrar Dene" only closes the window (SignIn.tsx:945-947): the box goes, nothing is sent, what was typed stays.
    m.button('Tekrar Dene').props.onClick(); m.nodes()
    assert.deepEqual(m.alert(), [], provider + ': the window closes')
    assert.equal(m.calls.length, before + 1, provider + ': the button sends nothing')
  }
  // No connection: the hooks' text (useGoogleAuth.ts:159, useFacebookAuth.ts:153) under the same title, never a separate "Bağlantı Hatası".
  const offline = runModal()
  socialButton(offline); await flush()
  assert.deepEqual(offline.alert(), ['Giriş BaşarısızBağlantı hatası. Lütfen tekrar deneyin.Tekrar Dene'])
  // Apple's own catch text (useAppleAuth.ts:106-109) under the same title.
  const appleOffline = runModal()
  socialButton(appleOffline, 'apple'); await flush()
  assert.deepEqual(appleOffline.alert(), ['Giriş BaşarısızApple ile giriş yapılamadı. Lütfen tekrar deneyin.Tekrar Dene'])
  // A refused answer without a message names the provider (SignIn.tsx:168,232,291).
  for (const [provider, name] of PROVIDERS) {
    const r = runModal({ fetch: async () => json({ success: false }, 401) })
    socialButton(r, provider); await flush()
    assert.deepEqual(r.alert(), ['Giriş Başarısız' + name + ' ile giriş yapılamadı.Tekrar Dene'])
  }
  // Apple's unreadable body falls back to its own line (useAppleAuth.ts:50,101).
  const apple = runModal({ fetch: async () => htmlPage })
  socialButton(apple, 'apple'); await flush()
  assert.deepEqual(apple.alert(), ['Giriş BaşarısızApple ile giriş yapılamadı.Tekrar Dene'])
})

test('a social attempt never shows the title of an earlier password error; a stale social answer writes nothing', async () => {
  // Password sign-in offline: the "Bağlantı Hatası" window. The social attempt that follows owns the whole box.
  const m = runModal({ fetch: async path => { if (path === '/api/auth/login') throw new TypeError('Failed to fetch'); return json({ message: 'Hesabınız engellenmiştir.' }, 403) } })
  m.type('autoComplete', 'username', 'ayse_y'); m.type('autoComplete', 'current-password', 'gizli')
  await m.submit()
  assert.deepEqual(m.alert(), ['Bağlantı Hatasıİnternet bağlantınızı kontrol edip tekrar deneyin.Tekrar Dene'])
  socialButton(m); await flush()
  assert.deepEqual(m.alert(), ['Giriş BaşarısızHesabınız engellenmiştir.Tekrar Dene'], 'no "Bağlantı Hatası" carried over')
  // The title goes with a successful attempt too: the next failure of the password form is a plain line again.
  m.button('Tekrar Dene').props.onClick()
  m.type('autoComplete', 'current-password', '')
  await m.submit()
  assert.deepEqual(m.alert(), ['Lütfen şifrenizi girin'])
  // Stale: the refused answer arrives after a tab switch (invalidate). No text, no title, no button, on either tab.
  let release
  const held = runModal({ fetch: () => new Promise(resolve => { release = () => resolve(json({ message: 'Geç kaldı.' }, 403)) }) })
  socialButton(held); await flush()
  tab(held, 'Kayıt Ol'); held.nodes()
  release(); await flush()
  assert.deepEqual(held.alert(), [], 'sign-up tab: the stale answer shows nothing')
  assert.equal(retries(held), 0)
  tab(held, 'Giriş Yap'); held.nodes()
  assert.deepEqual(held.alert(), [], 'back on the sign-in tab: still nothing')
  assert.equal(retries(held), 0)
})

test('social sign-up and the sign-up tab\'s social buttons show a plain line: no sign-in title, no "Tekrar Dene" (CompleteGoogleProfile.tsx:420-424; SignUp.tsx:755,782,797,838)', async () => {
  for (const [provider, name] of PROVIDERS) {
    const r = runModal({ props: { defaultTab: 'register' }, fetch: async () => json({ success: false }, 401) })
    socialButton(r, provider); await flush()
    assert.deepEqual(r.alert(), [name + ' ile giriş yapılamadı.'], provider)
    assert.equal(retries(r), 0, provider + ': no "Tekrar Dene" on the sign-up screen')
    assert.doesNotMatch(r.html(), /Giriş Başarısız/)
    // Offline on the sign-up tab: the hooks' text, still plain (SignUp.tsx:755,797); Apple's catch is its own line (useAppleAuth.ts:109).
    const off = runModal({ props: { defaultTab: 'register' } })
    socialButton(off, provider); await flush()
    assert.deepEqual(off.alert(), [provider === 'apple' ? 'Apple ile giriş yapılamadı. Lütfen tekrar deneyin.' : 'Bağlantı hatası. Lütfen tekrar deneyin.'], provider)
    assert.equal(retries(off), 0)
  }
  // The social registration itself (action=register): one line on the profile form, as the register hooks word it. An
  // unreadable body is the register catch line for Google/Facebook (useGoogleAuth.ts:199, useFacebookAuth.ts:193) and
  // "Kayıt yapılamadı." for Apple, whose helper swallows the parse failure (useAppleAuth.ts:50,116).
  const refused = async () => json({ success: false }, 401), unreadable = async () => htmlPage, offline = async () => { throw new TypeError('Failed to fetch') }
  const CONNECTION = 'Bağlantı hatası. Lütfen tekrar deneyin.'
  const answers = {
    google: [[refused, 'Kayıt yapılamadı.'], [unreadable, CONNECTION], [offline, CONNECTION]],
    facebook: [[refused, 'Kayıt yapılamadı.'], [unreadable, CONNECTION], [offline, CONNECTION]],
    apple: [[refused, 'Kayıt yapılamadı.'], [unreadable, 'Kayıt yapılamadı.'], [offline, CONNECTION]],
  }
  for (const [provider, list] of Object.entries(answers)) {
   for (const [answer, expected] of list) {
    const first = provider === 'apple' ? json({ success: true, isNewUser: true, kayitBileti: 'bilet' }) : json({ success: true, isNewUser: true, profile: {} })
    const m = runModal({ fetch: async (path, init) => init?.body && JSON.parse(init.body).action === 'register' ? answer(path, init) : first })
    socialButton(m, provider); await flush()
    m.one(m.all('social-registration'), 'form').props.onSubmit({ action: 'register', username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true } })
    await flush()
    assert.equal(m.one(m.all('social-registration'), 'form').props.error, expected, provider)
    assert.equal(retries(m), 0)
    assert.doesNotMatch(m.html(), /Giriş Başarısız/)
    // Abandoning the profile form leaves nothing behind on the sign-in tab.
    m.one(m.all('social-registration'), 'form').props.onCancel(); m.nodes()
    assert.deepEqual(m.alert(), [])
    assert.equal(retries(m), 0)
   }
  }
})

test('an Apple popup failure reported by SocialLogin (onError) takes the box of the open tab: the sign-in window whose "Tekrar Dene" sends nothing, a plain line on sign-up; an empty message clears it (SignIn.tsx:226,231-233,942-962; SignUp.tsx:797)', async () => {
  // Both mounts hand SocialLogin the same handler.
  assert.equal((modalSource.match(/<SocialLogin onCredential=\{socialLogin\} onError=\{socialSdkError\} disabled=\{loading\} active=\{isOpen\} generation=\{socialGen\}/g) || []).length, 2)
  // Sign-in tab: "Giriş Başarısız" over the app's text and "Tekrar Dene" under it; nothing was or is sent.
  const m = runModal({ fetch: async () => json({ success: true, jwt: 'j', user }) })
  const before = m.calls.length
  m.one(m.all('social-login'), 'social').props.onError('Apple ile giriş yapılamadı. Lütfen tekrar deneyin.'); m.nodes()
  assert.deepEqual(m.alert(), ['Giriş BaşarısızApple ile giriş yapılamadı. Lütfen tekrar deneyin.Tekrar Dene'])
  assert.equal(retries(m), 1)
  assert.equal(m.calls.length, before, 'the failure came before any request')
  m.button('Tekrar Dene').props.onClick(); m.nodes()
  assert.deepEqual(m.alert(), [])
  assert.equal(retries(m), 0)
  assert.equal(m.calls.length, before, '"Tekrar Dene" sends nothing')
  // The window of an earlier password error is replaced whole: its "Bağlantı Hatası" never sits over the Apple text.
  const t = runModal({ fetch: async path => { if (path === '/api/auth/login') throw new TypeError('Failed to fetch'); return json({}) } })
  t.type('autoComplete', 'username', 'ayse_y'); t.type('autoComplete', 'current-password', 'gizli')
  await t.submit()
  assert.deepEqual(t.alert(), ['Bağlantı Hatasıİnternet bağlantınızı kontrol edip tekrar deneyin.Tekrar Dene'])
  t.one(t.all('social-login'), 'social').props.onError('Apple kimliği alınamadı.'); t.nodes()
  assert.deepEqual(t.alert(), ['Giriş BaşarısızApple kimliği alınamadı.Tekrar Dene'])
  // A new Apple attempt resets the box before the popup opens (SignIn.tsx:226): no text, no title, no button.
  t.one(t.all('social-login'), 'social').props.onError(''); t.nodes()
  assert.deepEqual(t.alert(), [])
  assert.equal(retries(t), 0)
  // Sign-up tab: the plain line of SignUp.tsx:797; no sign-in title, no "Tekrar Dene".
  const r = runModal({ props: { defaultTab: 'register' }, fetch: async () => json({}) })
  r.one(r.all('social-login'), 'social').props.onError('Apple ile giriş yapılamadı. Lütfen tekrar deneyin.'); r.nodes()
  assert.deepEqual(r.alert(), ['Apple ile giriş yapılamadı. Lütfen tekrar deneyin.'])
  assert.equal(retries(r), 0)
  assert.doesNotMatch(r.html(), /Giriş Başarısız/)
})

test('a social request that REJECTS after a tab switch writes no error, no title and no button (the catch keeps the stale guard)', async () => {
  // Two rejections: no connection (fetch rejects) and an unreadable body (json() rejects inside the try).
  const cases = [['Bağlantı hatası', (resolve, reject) => reject(new TypeError('Failed to fetch'))], ['Sunucu yanıtı', resolve => resolve(htmlPage)]]
  for (const [text, release] of cases) {
    let fail
    const held = runModal({ fetch: () => new Promise((resolve, reject) => { fail = () => release(resolve, reject) }) })
    socialButton(held); await flush()
    assert.equal(held.calls.length, 1)
    tab(held, 'Kayıt Ol'); held.nodes()
    fail(); await flush()
    assert.deepEqual(held.alert(), [], 'sign-up tab: the stale rejection shows nothing')
    assert.equal(retries(held), 0)
    assert.doesNotMatch(held.html(), new RegExp(text))
    tab(held, 'Giriş Yap'); held.nodes()
    assert.deepEqual(held.alert(), [], 'back on the sign-in tab: still nothing')
    assert.equal(retries(held), 0)
    assert.doesNotMatch(held.html(), new RegExp(text))
    assert.equal(held.calls.length, 1, 'nothing was retried')
  }
})

test('social sign-up: the profile lives in the pending state only, never in storage or in the registration body', async () => {
  const profile = { fullName: 'Ayşe Yılmaz', email: 'gizli@ornek.com', picture: 'https://lh3.googleusercontent.com/a' }
  const m = runModal({ fetch: async (path, init) => JSON.parse(init.body).action === 'register' ? json({ success: true, jwt: 'j', user }) : json({ success: true, isNewUser: true, profile }) })
  m.one(m.all('social-login'), 'social').props.onCredential({ provider: 'google', idToken: 'g' })
  await flush()
  const form = m.one(m.all('social-registration'), 'form')
  assert.deepEqual(form.props.profile, profile)
  form.props.onSubmit({ action: 'register', username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true } })
  await flush()
  assert.deepEqual(m.calls[1].body, { provider: 'google', idToken: 'g', action: 'register', username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true } })
  assert.doesNotMatch(JSON.stringify([m.written, [...m.store]]), /gizli@ornek|googleusercontent|profile/)
  assert.match(m.html(), /Hoş Geldin, Ayşe!/, 'the welcome step stays for a social sign-up')
  m.button('Daha sonra ekleyeceğim').props.onClick()
  assert.deepEqual(m.nav, [['replace', '/hizmet-sec']])
})

test("'Beni Hatırla' is gone: nothing is prefilled or stored and the old value is cleaned", async () => {
  const m = await signIn({ url: '/randevu', stored: { th_remember_user: 'eski' } })
  assert.equal(m.store.has('th_remember_user'), false)
  const fresh = runModal({ stored: { th_remember_user: 'eski' } })
  assert.equal(fresh.input('autoComplete', 'username').props.value, '')
  assert.doesNotMatch(fresh.html(), /Beni Hatırla/)
  for (const part of ['Hesabınıza güvenle erişin', 'Misafir olarak devam et', 'Şifremi Unuttum']) assert.ok(fresh.html().includes(part), part)
})

test('the sign-in and sign-up buttons: one look, the submit first and the way to the other tab last', () => {
  const m = runModal()
  const look = b => ['auth-button', 'auth-stripe'].every(c => b.props.className.split(' ').includes(c))
  const big = () => m.nodes().filter(n => n.type === 'social-login' || (n.type === 'button' && look(n)))
  const order = () => big().map(n => n.type === 'button' ? n.props.type + ' ' + m.text(n).trim() : n.type)
  assert.deepEqual(order(), ['submit Giriş Yap', 'social-login', 'button Kayıt Ol'])
  assert.doesNotMatch(m.html(), /Hesabınız yok mu\?/)
  big().at(-1).props.onClick()
  assert.match(m.html(), /Yeni Hesap Oluşturun/, 'the grey button opens the sign-up tab')
  assert.deepEqual(order(), ['submit Kayıt Ol', 'social-login', 'button Giriş Yap'])
  assert.doesNotMatch(m.html(), /Zaten hesabınız var mı\?/)
  big().at(-1).props.onClick()
  assert.match(m.html(), /Hesabınıza güvenle erişin/, 'and the other one comes back')
})

const twoServices = [{ id: 4, name: 'A' }, { id: 5, name: 'B' }]
test('business picker: full name, photo or icon, type badge and location; a row signs in to that business', async () => {
  const services = [{ id: 4, name: 'A', service_type: 'car_wash', location: 'Kadıköy', picture: 'https://api.example.org/a.jpg' }, { id: 5, name: 'B', service_type: 'all', location: '', picture: '' },
    ...['industrial', 'roadside', 'car_rental', 'insurance', undefined].map((service_type, n) => ({ id: 6 + n, name: 'S', service_type }))]
  const m = await signIn({ account: { id: 8, services } })
  assert.match(m.html(), /Hoş Geldiniz, Ayşe Yılmaz!Servisinizi Seçin/)
  const rows = m.all('button').filter(b => b.props['aria-label'] !== 'Kapat')
  assert.deepEqual(rows.map(m.text), ['AOto YıkamaKadıköy', 'BServis', 'SSanayi', 'SYol Yardım', 'SAraç Kiralama', 'SSigorta', 'SServis'])
  assert.deepEqual(m.all('img').map(img => [img.props.src, img.props.alt]), [['https://api.example.org/a.jpg', '']])
  // Six photo-less rows draw the IonBusiness tile; the type badge of the two rows without a known type (all, none) draws it too.
  assert.equal(m.all('svg-IonBusiness').length, 8)
  rows[0].props.onClick()
  assert.deepEqual([m.picked, m.nav], [[4], [['replace', '/isletmem']]])
  const unnamed = await signIn({ account: { id: 8, services }, fetch: async () => json({ success: true, jwt: 'j', user: { id: 8, username: 'ayse_y' } }) })
  assert.match(unnamed.html(), /^Hoş Geldiniz!Servisinizi/)
})

// P19 (user decision 2026-12-26): the picker is a window like the others. Mobile SignIn.tsx:807 keeps it (Android back does
// nothing); on the web X, Escape and the backdrop close it: nothing is signed in, the choice is gone and the window
// opens again on the form, not on the old account.
test('business picker: X, Escape and the backdrop close it; no sign-in, nothing written, and on reopen the form is back without the old account', async () => {
  const closes = {
    X: m => m.button('Kapat').props.onClick(),
    Escape: m => m.key('Escape'),
    backdrop: m => m.one(m.all('div').filter(node => /backdrop-blur/.test(node.props.className ?? '')), 'backdrop').props.onClick(),
  }
  for (const [how, close] of Object.entries(closes)) {
    const m = await signIn({ account: { id: 8, services: twoServices } })
    assert.match(m.html(), /Servisinizi Seçin/, how)
    assert.equal(m.all('button').filter(b => b.props['aria-label'] === 'Kapat').length, 1, how + ': the X is there')
    close(m); m.nodes()
    assert.equal(m.props.isOpen, false, how + ': closed')
    assert.deepEqual([m.picked, m.nav, m.written, m.store.has('th_user')], [[], [], [], false], how + ': no sign-in, no session')
    m.reopen()
    assert.doesNotMatch(m.html(), /Servisinizi Seçin|Hoş Geldiniz/, how + ': the form, not the old account')
    assert.equal(m.props.isOpen, true, how + ': open again')
  }
})

// P19: the business check is in flight when the window closes (LoginModal.tsx resolveLogin). A single business or a
// customer still completes the sign-in (p19-auth-parity.test.cjs:318); a choice cannot be made for a window that is
// gone, so its late answer is dropped: no picker is left in the state, the reopened window shows the form and the token
// of that attempt signs nothing in.
test('a business check answered after the window closed leaves no picker: the late answer is dropped and the old token signs nothing in', async () => {
  for (const how of ['X', 'Escape', 'backdrop']) {
    let release
    const gate = new Promise(resolve => { release = resolve })
    const m = await signIn({ account: () => gate })
    assert.equal(m.store.has('th_user'), false, 'nothing is written before the choice')
    const closes = { X: () => m.button('Kapat').props.onClick(), Escape: () => m.key('Escape'), backdrop: () => m.one(m.all('div').filter(node => /backdrop-blur/.test(node.props.className ?? '')), 'backdrop').props.onClick() }
    closes[how](); m.nodes()
    assert.equal(m.props.isOpen, false, how + ': closed during the business check')
    release({ id: 8, services: twoServices })
    await flush(); await flush()
    assert.deepEqual([m.picked, m.nav, m.written, m.store.has('th_user')], [[], [], [], false], how + ': the late answer signs nothing in')
    m.reopen()
    assert.doesNotMatch(m.html(), /Servisinizi Seçin|Hoş Geldiniz/, how + ': no picker for the old account')
    assert.equal(m.all('button').filter(b => /^A$|^B$/.test(m.text(b).trim())).length, 0, how + ': no row of the old account to click')
  }
})

test('the card is a labelled dialog, fills a phone screen and has a 44 px close button', async () => {
  for (const m of [runModal(), runModal({ props: { defaultTab: 'register' } }), await signUp('/'), await signIn({ account: { id: 8, services: [{ id: 4 }, { id: 5 }] } })]) {
    const card = m.one(m.all('div').filter(node => node.props.role === 'dialog'), 'dialog')
    assert.equal(card.props['aria-modal'], 'true')
    assert.equal(m.nodes().filter(node => node.props.id === card.props['aria-labelledby']).length, 1, 'one title')
    for (const name of ['max-w-md', 'max-md:h-full', 'max-md:max-h-none', 'max-md:max-w-none', 'max-md:rounded-none', 'max-md:border-0']) assert.ok(card.props.className.split(' ').includes(name), name)
  }
  const m = runModal()
  assert.match(m.button('Kapat').props.className, /w-11 h-11/)
  assert.match(m.all('div')[0].props.className, /max-md:items-stretch max-md:p-0/)
})

test('consents: the KVKK, açık rıza and ETK sentences are the ones of the social form; the distance contract link stays', () => {
  const plain = html => html.replace(/&#x27;|&apos;/g, "'")
  const m = runModal({ props: { defaultTab: 'register' } })
  const mine = m.all('label').filter(node => m.text(node).length > 40).map(m.text)
  const { renderToStaticMarkup } = require('react-dom/server')
  const social = plain(renderToStaticMarkup(React.createElement(mod.default, { onSubmit() {}, onCancel() {}, busy: false })).replace(/<[^>]*>/g, ''))
  assert.equal(mine.length, 4)
  for (const sentence of mine.slice(1)) assert.ok(social.includes(plain(sentence).trim()), sentence)
  assert.ok(mine[0].includes('Mesafeli Hizmet Sözleşmesi'))
})

test('SocialRegistration profile card: name, e-mail, badge and photo without referrer; fallbacks per provider', () => {
  const { renderToStaticMarkup } = require('react-dom/server')
  const show = props => renderToStaticMarkup(React.createElement(mod.default, { onSubmit() {}, onCancel() {}, busy: false, ...props }))
  const full = show({ provider: 'google', profile: { fullName: 'Ayşe Yılmaz', email: 'a@b.co', picture: 'https://lh3.googleusercontent.com/a' } })
  assert.match(full, /<img(?=[^>]*referrerPolicy="no-referrer")(?=[^>]*alt="")(?=[^>]*src="https:\/\/lh3\.googleusercontent\.com\/a")/i)
  for (const part of ['Ayşe Yılmaz', 'a@b.co', '>Google<', '+90']) assert.ok(full.includes(part), part)
  assert.ok(full.indexOf('Ayşe Yılmaz') < full.indexOf('Hesap bilgilerinizi tamamlayın'))
  for (const [provider, name] of [['google', 'Google Kullanıcısı'], ['facebook', 'Facebook Kullanıcısı'], ['apple', 'Apple Kullanıcısı']]) {
    const html = show({ provider })
    assert.ok(html.includes(name)); assert.doesNotMatch(html, /<img/)
  }
  assert.match(source, /onError=\{\(\)=>setPhotoFailed\(true\)\}/)
  assert.match(source, /<OtpStep phone=\{formatPhone\(phone\)\}/)
})

// ── P10 review: focus of the sign-in window ──
const openerButton = () => ({ name: 'opener', isConnected: true, focused: 0 })
test('focus: the card takes it on opening, typing keeps it in the field, closing gives it back to the opener', () => {
  const opener = openerButton()
  opener.focus = () => { opener.focused++; m.document.activeElement = opener }
  const m = runModal({ opener })
  const card = m.one(m.nodes().filter(node => node.props['data-modal-card'] !== undefined), 'card')
  assert.equal(card.props.tabIndex, -1)
  assert.deepEqual([m.document.activeElement.name, m.card.focused], ['card', 1])
  const field = m.focusable('field')
  m.card.stops = [field]
  field.focus()
  m.type('autoComplete', 'username', 'ayse')
  m.type('autoComplete', 'username', 'ayse_y')
  m.nodes()
  assert.deepEqual([m.document.activeElement.name, m.card.focused], ['field', 1], 'a render does not steal the focus')
  m.button('Kapat').props.onClick()
  m.nodes()
  assert.deepEqual([m.document.activeElement.name, opener.focused], ['opener', 1])
})

test('focus on close: a gone opener and a window opened meanwhile are left alone', () => {
  for (const [name, connected, active] of [['gone opener', false, null], ['another window', true, 'other']]) {
    const opener = { ...openerButton(), isConnected: connected }
    opener.focus = () => { opener.focused++ }
    const m = runModal({ opener })
    if (active) m.focusable(active).focus()
    m.button('Kapat').props.onClick()
    m.nodes()
    assert.equal(opener.focused, 0, name)
  }
})

test('focus: Tab and Shift+Tab stay inside the window', () => {
  const m = runModal()
  const [first, middle, last] = ['first', 'middle', 'last'].map(name => m.focusable(name))
  const eye = m.focusable('eye', { tabIndex: -1 }), hidden = m.focusable('hidden', { getClientRects: () => [] })
  m.card.stops = [first, middle, last, eye, hidden]
  const step = (from, shift) => { m.document.activeElement = from; return [m.tab(shift), m.document.activeElement.name ?? 'body'] }
  assert.deepEqual(step(last, false), [true, 'first'])
  assert.deepEqual(step(first, true), [true, 'last'])
  assert.deepEqual(step(m.card, true), [true, 'last'])
  assert.deepEqual(step(m.card, false), [false, 'card'], 'the browser goes to the first one')
  assert.deepEqual([step(middle, false), step(middle, true)], [[false, 'middle'], [false, 'middle']])
  assert.deepEqual([step(m.document.body, false), step(m.document.body, true)], [[true, 'first'], [true, 'last']], 'focus lost with a removed button comes back')
  m.button('Kapat').props.onClick()
  m.nodes()
  assert.deepEqual(step(last, false), [false, 'last'], 'closed: no trap')
})

test('focus: Tab goes on from a button that was disabled while it sent', () => {
  const m = runModal()
  const order = ['first', 'password', 'submit', 'last'].map(name => m.focusable(name))
  order.forEach((el, n) => { el.compareDocumentPosition = other => order.indexOf(other) < n ? 2 : other === el ? 0 : 4 })
  const [first, password, submit, last] = order
  const onFocus = m.one(m.nodes().filter(node => node.props['data-modal-card'] !== undefined), 'card').props.onFocus
  const lose = (el, shift) => {
    m.card.stops = order
    onFocus({ target: el })
    m.card.stops = order.filter(stop => stop !== el)
    m.card.contains = node => node === m.card || order.includes(node)
    m.document.activeElement = m.document.body
    return [m.tab(shift), m.document.activeElement.name]
  }
  assert.deepEqual([lose(submit, true), lose(submit, false)], [[true, 'password'], [true, 'last']])
  assert.deepEqual([lose(first, true), lose(last, false)], [[true, 'last'], [true, 'first']], 'and round at the ends')
  onFocus({ target: submit })
  password.focus()
  assert.equal(m.tab(true), false, 'a focus that is not lost is the browser\'s')
})

test('focus: behind a closing native dialog the card takes it once the page is free, and gives it back to that dialog\'s opener', () => {
  const gone = { ...openerButton(), isConnected: false }
  const m = runModal({ opener: gone, inert: true })
  const tick = () => [...m.timers].forEach(fn => fn())
  tick()
  assert.deepEqual([m.card.focused, m.timers.size], [0, 1])
  const trigger = m.focusable('trigger')
  trigger.focus()
  m.card.inert = false
  tick()
  assert.deepEqual([m.document.activeElement.name, m.timers.size], ['card', 0])
  m.button('Kapat').props.onClick()
  m.nodes()
  assert.equal(m.document.activeElement.name, 'trigger')
  const early = runModal({ inert: true })
  early.button('Kapat').props.onClick()
  early.nodes()
  assert.equal(early.timers.size, 0, 'closing stops the attempts')
})

test('focus: the picker and the welcome step take it again; the code step keeps its own field', async () => {
  const picker = await signIn({ account: { id: 8, services: [{ id: 4, name: 'A' }, { id: 5, name: 'B' }] } })
  assert.match(picker.html(), /Servisinizi Seçin/)
  assert.equal(picker.card.focused, 2)
  const m = runModal({ props: { defaultTab: 'register' }, fetch: registerApi })
  fillRegister(m)
  await m.submit()
  m.one(m.all('otp-step'), 'otp').props.onCode('123456')
  m.nodes()
  assert.equal(m.card.focused, 1, 'the code step does not move the focus to the card')
  m.one(m.all('otp-step'), 'otp').props.onConfirm()
  await flush()
  assert.match(m.html(), /Hoş Geldin, Ayşe!/)
  assert.deepEqual([m.card.focused, m.document.activeElement.name], [2, 'card'])
})

// ── P22: an e-mail account signs in with Google/Facebook for the first time (409 ACCOUNT_LINK_REQUIRED).
const LINK_REQUIRED = () => json({ message: 'Bu e-posta adresi ile kayıtlı bir hesap zaten var.', code: 'ACCOUNT_LINK_REQUIRED' }, 409)
const linkStep = m => m.all('social-link')[0]
const socialCalls = m => m.calls.filter(c => c.path === '/api/auth/social').map(c => c.body)
/** Opens the step; `answer` replies to the link request. */
async function openLink(answer, { provider = 'google', ...options } = {}) {
  const m = runModal({ account: { id: 8, services: [] }, ...options, fetch: async (path, init) => {
    if (path !== '/api/auth/social') return json({})
    return JSON.parse(init.body).action === 'link' ? answer() : LINK_REQUIRED()
  } })
  m.one(m.all('social-login'), 'social').props.onCredential(provider === 'google' ? { provider, idToken: 'g-tok' } : { provider, accessToken: 'f-tok' })
  await flush()
  m.one(m.all('social-link'), 'link step')
  return m
}
const refusal = (code, status = 409) => () => json({ message: 'sunucu metni', code }, status)

test('link: the 409 with its code opens the step instead of an error, on both tabs and for both providers', async () => {
  for (const [provider, name] of [['google', 'Google'], ['facebook', 'Facebook']]) for (const defaultTab of ['login', 'register']) {
    const m = await openLink(refusal('WRONG_PASSWORD'), { provider, props: { defaultTab } })
    assert.deepEqual(m.alert(), [])
    assert.match(m.html(), /Bu e-postayla bir hesabınız var/)
    assert.ok(m.html().includes(name + ' ile girebilmek için şifrenizi bir kez girin, hesaplarınızı bağlayalım.'))
    assert.equal(m.all('form').length, 0, 'neither form is left behind the step')
    linkStep(m).props.onCancel()
    assert.match(m.html(), /Hesabınıza güvenle erişin/, 'Vazgeç goes to the sign-in form')
    assert.equal(m.all('social-link').length, 0)
  }
})

test('link: without the code, for Apple or on a registration the refusal stays the error it was', async () => {
  const old = runModal({ fetch: async () => json({ message: 'Lütfen şifrenizle giriş yapın.' }, 409) })
  socialButton(old); await flush()
  assert.deepEqual(old.alert(), ['Giriş BaşarısızLütfen şifrenizle giriş yapın.Tekrar Dene'])
  const apple = runModal({ fetch: async () => LINK_REQUIRED() })
  apple.one(apple.all('social-login'), 'social').props.onCredential({ provider: 'apple', identityToken: 'i', nonce: 'n' }); await flush()
  assert.equal(apple.all('social-link').length, 0)
  assert.equal(apple.alert().length, 1)
})

test('link: the right password signs in exactly like a social sign-in; password and token are written nowhere', async () => {
  const m = await openLink(() => json({ success: true, jwt: 'j', user }), { provider: 'facebook' })
  linkStep(m).props.onSubmit('GizliSifre1'); await flush()
  assert.deepEqual(socialCalls(m)[1], { provider: 'facebook', accessToken: 'f-tok', action: 'link', password: 'GizliSifre1' })
  assert.equal(JSON.parse(m.store.get('th_user')).jwt, 'j')
  assert.equal(m.props.isOpen, false)
  assert.deepEqual(m.nav, [['replace', '/hizmet-sec']])
  assert.doesNotMatch(JSON.stringify([m.written, [...m.store]]), /GizliSifre1|f-tok/)
  // More than one business: the same picker as every other sign-in.
  const many = await openLink(() => json({ success: true, jwt: 'j', user }), { account: { id: 8, services: twoServices } })
  linkStep(many).props.onSubmit('p'); await flush()
  assert.match(many.html(), /Servisinizi Seçin/)
  assert.equal(many.store.has('th_user'), false)
})

test('link: a wrong password, too many attempts, no password and a dropped line keep the step and its token', async () => {
  let answer
  const m = await openLink(() => answer())
  const send = async next => { answer = next; linkStep(m).props.onSubmit('p'); await flush(); const { code, error, busy } = linkStep(m).props; assert.equal(busy, false); return [code, error] }
  assert.deepEqual(await send(refusal('WRONG_PASSWORD', 401)), ['WRONG_PASSWORD', 'Şifre hatalı.'])
  assert.deepEqual(await send(refusal('TOO_MANY_ATTEMPTS', 429)), ['TOO_MANY_ATTEMPTS', 'Çok fazla deneme yapıldı. Lütfen bekleyip tekrar deneyin.'])
  assert.equal((await send(refusal('PASSWORD_NOT_SET')))[0], 'PASSWORD_NOT_SET')
  assert.deepEqual(await send(() => { throw new TypeError('Failed to fetch') }), [undefined, 'Bağlantı hatası. Lütfen tekrar deneyin.'])
  assert.deepEqual(await send(() => htmlPage), [undefined, 'Sunucu yanıtı geçersiz.'])
  assert.deepEqual(await send(() => json({ message: 'Not Found' }, 404)), ['', 'Hesaplarınız bağlanamadı. Lütfen tekrar deneyin.'])
  assert.ok(socialCalls(m).slice(1).every(b => b.idToken === 'g-tok' && b.action === 'link'))
  assert.deepEqual(m.alert(), [], 'the sign-in window shows nothing meanwhile')
})

test('link: a dead token or an account that cannot be linked returns to the sign-in form with the reason', async () => {
  for (const [code, words] of [['TOKEN_INVALID', /“Google ile devam et” düğmesine yeniden basın/], ['ALREADY_LINKED', /sunucu metni/], ['ACCOUNT_BLOCKED', /engellenmiştir/], ['ACCOUNT_NOT_FOUND', /bulunamadı/]]) {
    const m = await openLink(refusal(code), { props: { defaultTab: 'register' } })
    const old = linkStep(m).props
    old.onSubmit('p'); await flush()
    assert.equal(m.all('social-link').length, 0, code)
    assert.match(m.alert().join(), words, code)
    m.input('autoComplete', 'current-password')
    const sent = m.calls.length
    old.onSubmit('p'); await flush()
    assert.equal(m.calls.length, sent, code + ': the token is gone')
  }
})

test('link: Vazgeç, a tab, closing, another session, the reset page and a new attempt all drop the token at once', async () => {
  const ways = {
    vazgec: m => linkStep(m).props.onCancel(),
    'giris sekmesi': m => tab(m, 'Giriş Yap'),
    'kayit sekmesi': m => tab(m, 'Kayıt Ol'),
    kapat: m => m.button('Kapat').props.onClick(),
    escape: m => m.key('Escape'),
    oturum: m => m.fire('storage', { key: 'th_user' }),
    sifre: m => linkStep(m).props.onForgot(),
  }
  for (const [name, leave] of Object.entries(ways)) {
    // Idle step: a submit kept from it (exit animation) sends nothing any more.
    const m = await openLink(refusal('WRONG_PASSWORD'))
    const old = linkStep(m).props
    leave(m)
    const sent = m.calls.length
    old.onSubmit('p'); await flush()
    assert.equal(m.calls.length, sent, name)
    if (name === 'sifre') assert.deepEqual(m.nav, [['assign', '/sifremi-unuttum']])
    m.reopen()
    assert.equal(m.all('social-link').length, 0, name + ': not back on reopen')
    // Request in flight: its late success signs nobody in and a new attempt is not blocked by it.
    let release
    const held = await openLink(() => new Promise(resolve => { release = () => resolve(json({ success: true, jwt: 'j', user })) }))
    linkStep(held).props.onSubmit('p'); await flush()
    leave(held); held.reopen()
    socialButton(held); await flush()
    assert.equal(held.all('social-link').length, 1, name + ': a new attempt starts at once')
    release(); await flush()
    assert.equal(held.store.has('th_user'), false, name + ': the late answer is dropped')
    assert.equal(held.all('social-link').length, 1)
  }
  // A credential that still arrives from the leaving sign-in form replaces the waiting one.
  const m = runModal({ fetch: async () => LINK_REQUIRED() })
  const { onCredential } = m.one(m.all('social-login'), 'social').props
  onCredential({ provider: 'google', idToken: 'first' }); await flush()
  m.nodes()
  onCredential({ provider: 'facebook', accessToken: 'second' }); await flush()
  linkStep(m).props.onSubmit('p'); await flush()
  assert.deepEqual(socialCalls(m).at(-1), { provider: 'facebook', accessToken: 'second', action: 'link', password: 'p' })
})
