// P19 (2026-12-25): the sign-in / sign-up windows of the mobile app on the web LoginModal, each one read
// from the mobile source first: Onboarding.tsx:1794-1834 (profile photo after the account), 3271-3283
// ("Fotoğraf Ekle"), 3784-3807 ("Kaydet ve Bitir" / "Daha sonra ekleyeceğim"), 3879-3915 ("Hesap Gerekli"),
// 3995-4010 ("Kayıt tamamlandı!"); SignIn.tsx:371-440 (sign-in feedback windows); CompleteGoogleProfile.tsx:
// 389-395 ("Kayıt tamamlandı."). The window is run for real with the hook runtime of social-error.test.cjs (no
// DOM): only fetch, storage, location and the child components are stand-ins; RegisterSteps runs for real.
// Run from web2 with node --test scripts/p19-auth-parity.test.cjs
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
/** load() with names the module reads from the page (window, document, fetch) handed over as the browser would. */
function loadIn(file, map, names, values) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const out = {}
  new Function('exports', 'require', ...names, code)(out, k => (k in map ? map[k] : require(k)), ...values)
  return out
}

const MODAL = 'src/components/shared/LoginModal.tsx'
const STEPS = 'src/components/shared/RegisterSteps.tsx'
const modalSource = () => fs.readFileSync(MODAL, 'utf8')

const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate) }
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body })
const user = { id: 8, username: 'ayse_y', name: 'Ayşe Yılmaz', firstName: 'Ayşe', lastName: 'Yılmaz' }

function runModal({ props = {}, url = '/', stored = {}, account, fetch = async () => { throw new TypeError('Failed to fetch') }, opener, inert = false } = {}) {
  const cells = [], store = new Map(Object.entries(stored)), listeners = {}, nav = [], calls = [], written = [], picked = []
  let i = 0, dirty = false, queue = [], base = 0
  // Hookful children (RegisterSteps) get their own cell region after LoginModal's hooks, so a re-render or a second
  // tree walk reads the same cells; social-error's string stand-ins never needed this.
  const bases = new Map()
  // Each consent link (LegalReader's LegalLink) is its own instance with its own cells: keyed by its page, as React keeps them apart.
  const child = (type, props) => {
    const key = legal && type === legal.LegalLink ? 'legal-link:' + props.href : type
    if (!bases.has(key)) bases.set(key, base + 100 * (bases.size + 1))
    const before = i
    i = bases.get(key)
    try { return type(props) } finally { i = before }
  }
  const same = (a, b) => a && b && a.length === b.length && a.every((v, n) => Object.is(v, b[n]))
  const React = require('react')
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
  const body = { style: {} }
  const document = { body, activeElement: opener ?? body }
  const card = { isConnected: true, tabIndex: -1, stops: [], focused: 0, inert, contains: el => el === card || card.stops.includes(el), querySelectorAll: () => card.stops, focus() { if (card.inert) return; card.focused++; document.activeElement = card } }
  // A field with a ref (the sign-in inputs the focus goes back to) gets its own stand-in element: focus() moves the page's activeElement.
  const fields = {}
  const attach = make => (type, props, key) => {
    if (props['data-modal-card'] !== undefined && props.ref) props.ref.current = card
    if (type === 'input' && props.ref) props.ref.current = fields[props.autoComplete] ??= { isConnected: true, focus() { document.activeElement = this } }
    return make(type, props, key)
  }
  const runtime = require('react/jsx-runtime')
  const svg = new Proxy({}, { get: (_, name) => 'svg-' + String(name) })
  const rules = load('src/lib/authRules.ts', {})
  const libs = { '@/components/icons': svg, '@/components/icons/mobil': svg, '@/lib/profileRules': load('src/lib/profileRules.ts', {}), '@/lib/vehicleRules': load('src/lib/vehicleRules.ts', {}) }
  // RegisterSteps (photo picker, avatar upload, vehicle form) runs for real with this run's hook cells.
  const steps = load(STEPS, { react, ...libs })
  const fake = async (path, init) => { calls.push({ path: String(path), init }); return fetch(String(path), init) }
  global.fetch = fake
  // The reader of the consent texts (LegalReader) runs for real with this run's hook cells: the page, the body and the
  // network are the stand-ins above.
  const legal = loadIn('src/components/shared/LegalReader.tsx', { react, 'react/jsx-runtime': { ...runtime, jsx: attach(runtime.jsx), jsxs: attach(runtime.jsxs) }, 'react-dom': { createPortal: children => children }, '@/components/icons': svg, '@/components/icons/mobil': svg }, ['window', 'document', 'fetch'], [window, document, fake])
  const map = {
    react,
    'react/jsx-runtime': { ...runtime, jsx: attach(runtime.jsx), jsxs: attach(runtime.jsxs) },
    'next/link': { __esModule: true, default: 'a' },
    'framer-motion': { motion: { div: 'div', form: 'form' }, AnimatePresence: 'x-presence' },
    '@/components/icons': svg,
    '@/components/icons/mobil': svg,
    '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
    '@/lib/mobil': { api: async () => typeof account === 'function' ? account() : account, token: () => JSON.parse(store.get('th_user') || '{}').jwt || '' },
    '@/lib/business-selection': { loginBusiness: a => a.services.length === 1 ? a.services[0] : null, selectBusiness: (a, id) => picked.push(id) },
    '@/lib/loginDestination': load('src/lib/loginDestination.ts', {}),
    './SocialLogin': { __esModule: true, default: 'social-login' },
    './SocialRegistration': { __esModule: true, default: 'social-registration' },
    './OtpStep': { __esModule: true, default: 'otp-step' },
    './SocialLink': { ...load('src/components/shared/SocialLink.tsx', { '@/components/icons': {}, '@/components/icons/mobil': {}, '@/lib/utils': {} }), __esModule: true, default: 'social-link' },
    './LegalReader': legal,
    '@/lib/authRules': rules,
    './RegisterSteps': steps,
  }
  const code = ts.transpileModule(modalSource(), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const out = {}
  // The "Giriş yapıldı." wait is held until the test lets it pass (elapse): on a busy machine a real 40 ms could end
  // before the assertions about the open window ran. Every other timer is the real one.
  const held = []
  const timeout = (fn, ms) => ms > 0 && ms === current.feedbackMs ? held.push(fn) : setTimeout(fn, ms)
  new Function('exports', 'require', 'window', 'location', 'localStorage', 'document', 'fetch', 'setInterval', 'clearInterval', 'setTimeout', 'Node', code)(out, k => map[k] ?? require(k), window, location, localStorage, document, fake,
    fn => fn(), () => {}, timeout, { DOCUMENT_POSITION_PRECEDING: 2, DOCUMENT_POSITION_FOLLOWING: 4 })
  const current = { isOpen: true, feedbackMs: 0, onLogin: () => {}, ...props, onClose: () => { current.isOpen = false; dirty = true } }
  let tree
  const render = () => {
    for (let round = 0; round < 25; round++) {
      dirty = false; i = 0
      tree = out.default(current)
      const run = queue; queue = []
      run.forEach(fn => fn())
      if (!dirty) { base = i; return }
    }
    throw Error('render loop')
  }
  const nodes = () => {
    if (dirty) render()
    const found = []
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (node === null || typeof node !== 'object') return
      if (typeof node.type === 'function') return walk(child(node.type, node.props))
      found.push(node); walk(node.props.children)
    }
    walk(tree)
    return found
  }
  const text = node => Array.isArray(node) ? node.map(text).join('') : node === null || node === undefined || typeof node === 'boolean' ? '' : typeof node === 'object' ? typeof node.type === 'function' ? text(child(node.type, node.props)) : text(node.props.children) : String(node)
  const all = type => nodes().filter(node => node.type === type)
  const one = (list, what) => { assert.equal(list.length, 1, what + ': ' + list.length); return list[0] }
  const button = name => one(all('button').filter(b => (b.props['aria-label'] ?? text(b).trim()) === name), name)
  const input = (key, value) => one(all('input').filter(node => node.props[key] === value), value)
  const type = (key, value, typed) => input(key, value).props.onChange({ target: { value: typed } })
  const byId = (tag, id) => one(all(tag).filter(node => node.props.id === id), id)
  render()
  return {
    nav, calls, written, store, picked, props: current, all, button, input, type, text, nodes, one, byId, steps, field: name => fields[name],
    html: () => nodes().length && text(tree),
    /** The window is opened again (the prop turns true): as on a fresh open. */
    reopen: () => { current.isOpen = true; dirty = true; nodes() },
    /** Draws again without a change of its own: the effects a child queued in the last walk run here (as a second tick would). */
    tick: () => { dirty = true; nodes() },
    /** The sign-in window's time is over: it was asked for exactly once. */
    elapse: async () => { assert.equal(held.length, 1, 'one sign-in window wait'); held.shift()(); await flush(); await flush() },
    waiting: () => held.length,
    submit: async () => { one(all('form'), 'form').props.onSubmit({ preventDefault() {} }); await flush() },
    key: key => { nodes(); window.dispatchEvent({ type: 'keydown', key }) },
    document, card, window,
    fire: (type, extra) => { nodes(); window.dispatchEvent({ type, ...extra }) },
    alert: () => all('div').filter(node => node.props.role === 'alert').map(text),
    status: () => all('div').filter(node => node.props.role === 'status').map(text),
    bodies: () => calls.map(call => ({ path: call.path, auth: call.init?.headers?.Authorization ?? '', body: call.init?.body })),
  }
}

const registerApi = async (path, init) => path.includes('availability') ? json({ available: true }) : path.includes('otp/send') ? json({ success: true }) : json({ success: true, jwt: 'j', user })
function fillRegister(m, patch = {}) {
  const v = { given: 'Ayşe', family: 'Yılmaz', username: 'ayse_y', phone: '5321234567', birth: '1990-05-15', ...patch }
  m.type('autoComplete', 'given-name', v.given); m.type('autoComplete', 'family-name', v.family); m.type('autoComplete', 'username', v.username)
  m.type('placeholder', 'Şifre', 'GizliSifre1'); m.type('placeholder', 'Şifre tekrar', 'GizliSifre1')
  m.type('autoComplete', 'tel-national', v.phone); m.type('autoComplete', 'bday', v.birth)
  for (const n of [0, 1]) m.all('input').filter(node => node.props.type === 'checkbox')[n].props.onChange({ target: { checked: true } })
}
async function signUp(url = '/', options = {}) {
  const m = runModal({ url, props: { defaultTab: 'register' }, fetch: registerApi, ...options })
  fillRegister(m)
  await m.submit()
  const otp = m.one(m.all('otp-step'), 'otp')
  otp.props.onCode('123456')
  m.one(m.all('otp-step'), 'otp').props.onConfirm()
  await flush()
  return m
}
const jpeg = () => new File([new Uint8Array([255, 216, 255])], 'ben.jpg', { type: 'image/jpeg' })
const catalog = async (path) => {
  if (path.includes('/vehicles/catalog?brand=FIAT')) return json({ success: true, data: ['Egea', 'Fiorino'] })
  if (path.includes('/vehicles/catalog')) return json({ success: true, data: ['FIAT', 'Renault'] })
  return json({ success: true, id: 5 })
}
const withCatalog = (extra = async () => {}) => async (path, init) => {
  if (await extra(path, init)) return await extra(path, init)
  return /\/api\/user\/vehicles/.test(String(path)) ? catalog(path) : registerApi(path, init)
}
function fillVehicle(m) {
  m.byId('select', 'arac-marka').props.onChange({ target: { value: 'FIAT' } })
  m.byId('select', 'arac-model').props.onChange({ target: { value: 'Egea' } })
  m.byId('select', 'arac-yil').props.onChange({ target: { value: '2020' } })
  m.byId('input', 'arac-plaka').props.onChange({ target: { value: '34abc123' } })
  m.byId('input', 'arac-kilometre').props.onChange({ target: { value: '120000' } })
  m.one(m.all('button').filter(b => b.props.role === 'radio' && m.text(b).trim() === 'Benzin'), 'Benzin').props.onClick()
}
const vehicleForm = m => m.one(m.all('form'), 'form')
const saveVehicle = async m => { await vehicleForm(m).props.onSubmit({ preventDefault() {} }); await flush() }

test('1 registration fields: four consent boxes as on mobile (Onboarding.tsx:3343-3398); the optional part offers "Fotoğraf Ekle" (3271-3283) and no gender picker (the app renders none)', () => {
  const m = runModal({ props: { defaultTab: 'register' } })
  const source = modalSource()
  assert.ok(source.includes("from './RegisterSteps'"), 'the helpers live in one module used only by LoginModal')
  // Six consent rows come from the register route (authRules.buildConsents over the 4 boxes); the form itself has the app's 4 boxes.
  assert.equal(m.all('input').filter(node => node.props.type === 'checkbox').length, 4)
  assert.doesNotMatch(m.html(), /Cinsiyet/)
  assert.doesNotMatch(m.html(), /Fotoğraf Ekle/, 'the photo sits in the optional part')
  m.button('Opsiyonel bilgiler ekle').props.onClick()
  assert.match(m.html(), /Fotoğraf Ekle/)
  // The picker opens on demand: no file input is in the tree until "Fotoğraf Ekle" is pressed.
  assert.equal(m.all('input').filter(node => node.props.type === 'file').length, 0)
  m.button('Fotoğraf Ekle').props.onClick()
  const picker = m.one(m.all('input').filter(node => node.props.type === 'file'), 'file input')
  assert.equal(picker.props.accept, 'image/jpeg,image/png,image/webp')
  // A wrong file is refused with the avatar rule; a JPEG is kept by the form and the optional field order is unchanged.
  picker.props.onChange({ target: { files: [new File([new Uint8Array(1)], 'a.gif', { type: 'image/gif' })] } })
  assert.match(m.html(), /Profil fotoğrafı JPEG, PNG veya WebP olmalı/)
  m.button('Fotoğraf Ekle').props.onClick()
  m.one(m.all('input').filter(node => node.props.type === 'file'), 'file input').props.onChange({ target: { files: [jpeg()] } })
  assert.doesNotMatch(m.html(), /Profil fotoğrafı JPEG/)
  assert.equal(m.button('Profil fotoğrafını değiştir').props['aria-label'], 'Profil fotoğrafını değiştir')
  const fields = () => m.all('input').filter(node => !['checkbox', 'file'].includes(node.props.type)).map(node => node.props.id ?? node.props.autoComplete)
  assert.deepEqual(fields(), ['given-name', 'family-name', 'username', 'new-password', 'new-password', 'tel-national', 'email', 'reg-referral', 'bday'])
})

test('1 profile photo: after the account exists the photo goes to /api/user/avatar with the new token (Onboarding.tsx:1794-1834); a failed upload is only noted on the welcome step', async () => {
  for (const [avatar, noted] of [[json({ success: true, avatar: '/uploads/ben.jpg' }), false], [json({ success: false, error: 'Fotoğraf yüklenemedi' }, 400), true]]) {
    const m = runModal({ props: { defaultTab: 'register' }, fetch: async (path, init) => String(path) === '/api/user/avatar' ? avatar : registerApi(path, init) })
    fillRegister(m)
    m.button('Opsiyonel bilgiler ekle').props.onClick()
    m.button('Fotoğraf Ekle').props.onClick()
    m.one(m.all('input').filter(node => node.props.type === 'file'), 'file input').props.onChange({ target: { files: [jpeg()] } })
    await m.submit()
    m.one(m.all('otp-step'), 'otp').props.onCode('123456')
    m.one(m.all('otp-step'), 'otp').props.onConfirm()
    await flush(); await flush()
    const upload = m.bodies().find(call => call.path === '/api/user/avatar')
    assert.ok(upload, 'the photo is uploaded once the account exists')
    assert.equal(upload.auth, 'Bearer j')
    assert.ok(upload.body instanceof FormData && upload.body.get('files') instanceof File, "multipart field 'files'")
    // The registration itself is unchanged by the photo (the register body carries no file).
    const register = m.bodies().find(call => call.path === '/api/auth/register')
    assert.equal(JSON.parse(register.body).consents.terms, true)
    assert.equal(m.html().includes('Profil fotoğrafı yüklenemedi'), noted, noted ? 'a failure is noted' : 'no note on success')
  }
})

test('2 vehicle step inside the window: "Kayıt tamamlandı!" (Onboarding.tsx:3995-4010), the garage form with "Kaydet ve Bitir" (3784-3787) and "Daha sonra ekleyeceğim" (3791-3797)', async () => {
  const m = await signUp('/', { fetch: withCatalog() })
  const html = m.html()
  for (const part of ['Kayıt tamamlandı!', 'Bir sonraki adıma yönlendiriliyorsun.', 'Hoş Geldin, Ayşe!', 'Kaydet ve Bitir', 'Daha sonra ekleyeceğim', 'Marka', 'Model', 'Yıl', 'Plaka', 'Kilometre', 'Yakıt Türü']) assert.ok(html.includes(part), part)
  assert.doesNotMatch(html, /Aracımı Ekle|Şimdilik Geç/, 'the window no longer sends to /profilim/araclar?ekle=1')
  // Mobile field messages (vehicleRules.postRegisterError) come first.
  await saveVehicle(m)
  assert.match(m.html(), /Lütfen marka, model ve yıl seçin\./)
  fillVehicle(m)
  await saveVehicle(m)
  const saved = m.bodies().find(call => call.path === '/api/user/vehicles')
  assert.ok(saved, 'POST /api/user/vehicles')
  assert.equal(saved.auth, 'Bearer j')
  assert.deepEqual(JSON.parse(saved.body), { brand: 'FIAT', model: 'Egea', paket: null, year: 2020, plate: '34ABC123', mileage: 120000, last_maintenance_mileage: 0, inspection_date: null, fuelType: 'Benzin', chassisNumber: null, countryCode: 'TR', isForeign: false })
  // Saved: on to the service hub like the garage form and the app's completeOnboarding.
  assert.deepEqual(m.nav, [['replace', '/hizmet-sec']])
  assert.equal(m.props.isOpen, false)
  // "Daha sonra ekleyeceğim" leaves the way "Şimdilik Geç" did: on to the hub from the landing page, elsewhere it stays.
  const later = await signUp('/randevu', { fetch: withCatalog() })
  later.button('Daha sonra ekleyeceğim').props.onClick()
  assert.deepEqual([later.nav, later.props.isOpen], [[], false])
})

test('2 vehicle step: a refused save keeps the window and shows the server text; a dropped connection has its own text', async () => {
  for (const [answer, message] of [[() => json({ success: false, error: 'Bu plaka başka bir hesapta kayıtlı.' }, 409), 'Bu plaka başka bir hesapta kayıtlı.'], [async () => { throw new TypeError('Failed to fetch') }, 'Araç bilgileri kaydedilirken bir sorun oluştu. Lütfen tekrar deneyin.']]) {
    const m = await signUp('/', { fetch: withCatalog(async (path, init) => String(path) === '/api/user/vehicles' && init?.method === 'POST' ? answer() : null) })
    fillVehicle(m)
    await saveVehicle(m)
    assert.deepEqual(m.alert(), [message])
    assert.deepEqual([m.nav, m.props.isOpen], [[], true])
  }
})

test('3 "Hesap Gerekli" window: without a session the vehicle step offers "Şimdilik Geç" and "Hesap Oluştur" (Onboarding.tsx:2379-2383, 3879-3915)', async () => {
  const m = await signUp('/randevu', { fetch: withCatalog() })
  assert.doesNotMatch(m.html(), /Hesap Gerekli/)
  m.store.delete('th_user')
  m.fire('storage', { key: 'th_user' })
  const html = m.html()
  for (const part of ['Hesap Gerekli', "Aracınızı kaydedebilmek ve TamirHanem'in tüm özelliklerinden faydalanabilmek için hesap oluşturmanız gerekmektedir.", 'Şimdilik Geç', 'Hesap Oluştur']) assert.ok(html.includes(part), part)
  assert.doesNotMatch(html, /Kaydet ve Bitir/, 'the form is not drawn without a session')
  // "Hesap Oluştur": the registration form replaces the window (the app goes back to its register slide).
  m.button('Hesap Oluştur').props.onClick()
  const back = m.html()
  assert.match(back, /Yeni Hesap Oluşturun/)
  assert.doesNotMatch(back, /Hesap Gerekli/)
  // "Şimdilik Geç": the window closes as "Daha sonra ekleyeceğim" does.
  const n = await signUp('/randevu', { fetch: withCatalog() })
  n.store.delete('th_user')
  n.fire('storage', { key: 'th_user' })
  n.button('Şimdilik Geç').props.onClick()
  assert.deepEqual([n.nav, n.props.isOpen], [[], false])
})

test('3 social sign-up: "Kayıt tamamlandı." (CompleteGoogleProfile.tsx:389-395) over the same vehicle step', async () => {
  const social = async (path, init) => String(path) === '/api/auth/social'
    ? (JSON.parse(init.body).action === 'register' ? json({ success: true, jwt: 'j', user }) : json({ success: true, isNewUser: true, profile: { fullName: 'Ayşe Yılmaz', email: 'g@x.co', picture: '' } }))
    : registerApi(path, init)
  const m = runModal({ fetch: withCatalog(social) })
  m.one(m.all('social-login'), 'social').props.onCredential({ provider: 'google', idToken: 'g' })
  await flush()
  m.one(m.all('social-registration'), 'form').props.onSubmit({ action: 'register', username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true } })
  await flush()
  const html = m.html()
  for (const part of ['Kayıt tamamlandı.', 'Hesabınız oluşturuldu, yönlendiriliyorsunuz...', 'Hoş Geldin, Ayşe!', 'Kaydet ve Bitir', 'Daha sonra ekleyeceğim']) assert.ok(html.includes(part), part)
  assert.doesNotMatch(html, /Kayıt tamamlandı!/)
})

test('4 sign-in windows: "Giriş yapıldı." before the redirect (SignIn.tsx:389-394, 1200 ms), then the hub; a refused answer is "Giriş Başarısız" (422-427), a dropped connection "Bağlantı Hatası" (432-439)', async () => {
  const enter = async (options) => {
    const m = runModal({ fetch: async () => json({ success: true, jwt: 'j', user }), account: { id: 8, services: [] }, ...options })
    m.type('autoComplete', 'username', 'ayse_y')
    m.type('autoComplete', 'current-password', 'GizliSifre1')
    await m.submit()
    return m
  }
  const m = await enter({ props: { feedbackMs: 40 } })
  const shown = m.html()
  for (const part of ['Giriş yapıldı.', 'Hoş geldiniz, yönlendiriliyorsunuz...']) assert.ok(shown.includes(part), part)
  assert.deepEqual([m.nav, m.props.isOpen], [[], true], 'nothing happens while the window is up')
  assert.deepEqual(m.status(), ['Giriş yapıldı.Hoş geldiniz, yönlendiriliyorsunuz...'])
  await m.elapse()
  assert.deepEqual([m.nav, m.props.isOpen], [[['replace', '/hizmet-sec']], false], 'then the landing page moves on')
  // A refused answer and a dropped connection carry the app's window titles over the same Turkish texts.
  const refused = await enter({ fetch: async () => json({ success: false, error: 'Kullanıcı adı veya şifre hatalı.' }) })
  assert.deepEqual(refused.alert(), ['Giriş BaşarısızKullanıcı adı veya şifre hatalı.Tekrar Dene'])
  const offline = await enter({ fetch: async () => { throw new TypeError('Failed to fetch') } })
  assert.deepEqual(offline.alert(), ['Bağlantı Hatasıİnternet bağlantınızı kontrol edip tekrar deneyin.Tekrar Dene'])
  // A later empty submit shows its plain validation message without the stale title.
  offline.type('autoComplete', 'current-password', '')
  await offline.submit()
  assert.deepEqual(offline.alert(), ['Lütfen şifrenizi girin'])
})

// "Tekrar Dene" of the app's sign-in window (SignIn.tsx:942-962): the button only closes the window; the typed values stay
// and nothing is sent again (the user presses the sign-in button). On the web it belongs to the titled error box only: a
// validation message has no title, and the app's sign-up window says "Tamam" (Onboarding.tsx:3983-3988).
test('4c "Tekrar Dene" (SignIn.tsx:942-962) sits under a titled sign-in error only; it clears the title and the message, keeps what was typed, sends nothing and leaves the focus in a field', async () => {
  const retries = m => m.all('button').filter(b => m.text(b).trim() === 'Tekrar Dene')
  const sent = m => m.calls.filter(call => call.path === '/api/auth/login')
  const signIn = async m => { m.type('autoComplete', 'username', 'ayse_y'); m.type('autoComplete', 'current-password', 'GizliSifre1'); await m.submit(); return m }
  const refused = await signIn(runModal({ fetch: async () => json({ success: false, error: 'Kullanıcı adı veya şifre hatalı.' }, 401) }))
  assert.deepEqual(refused.alert(), ['Giriş BaşarısızKullanıcı adı veya şifre hatalı.Tekrar Dene'])
  const retry = refused.one(retries(refused), 'Tekrar Dene')
  assert.equal(retry.props.type, 'button', 'never a submit')
  const before = refused.calls.length
  retry.props.onClick()
  assert.deepEqual(refused.alert(), [], 'the title and the message are gone')
  assert.equal(retries(refused).length, 0, 'the button goes with them')
  assert.equal(refused.calls.length, before, 'nothing is sent')
  assert.equal(refused.input('autoComplete', 'username').props.value, 'ayse_y', 'the identifier stays')
  assert.equal(refused.input('autoComplete', 'current-password').props.value, 'GizliSifre1', 'the password stays')
  assert.equal(refused.document.activeElement, refused.field('current-password'), 'the focus goes to the password field, not the body')
  // The user sends again: once, with the kept values.
  await refused.submit()
  assert.equal(sent(refused).length, 2)
  assert.deepEqual(JSON.parse(sent(refused)[1].init.body), { identifier: 'ayse_y', password: 'GizliSifre1' })
  // A dropped connection: the same button. An emptied field is where the focus goes.
  const offline = await signIn(runModal())
  assert.deepEqual(offline.alert(), ['Bağlantı Hatasıİnternet bağlantınızı kontrol edip tekrar deneyin.Tekrar Dene'])
  offline.type('autoComplete', 'username', '')
  offline.one(retries(offline), 'Tekrar Dene').props.onClick()
  assert.deepEqual(offline.alert(), [])
  assert.equal(sent(offline).length, 1, 'nothing is sent')
  assert.equal(offline.document.activeElement, offline.field('username'), 'the first empty field gets the focus')
  // No title, no button: a validation message ...
  const plain = runModal()
  plain.type('autoComplete', 'username', 'ayse_y')
  await plain.submit()
  assert.deepEqual(plain.alert(), ['Lütfen şifrenizi girin'])
  assert.equal(retries(plain).length, 0, 'no button under a validation message')
  // ... and a sign-up error (the app's sign-up window says "Tamam", Onboarding.tsx:3983-3988).
  const signUp = runModal({ props: { defaultTab: 'register' }, fetch: async path => String(path).includes('availability') ? json({ available: true }) : json({ success: false, error: 'SMS şu an kullanılamıyor.' }, 503) })
  fillRegister(signUp)
  await signUp.submit()
  assert.deepEqual(signUp.alert(), ['SMS şu an kullanılamıyor.'])
  assert.equal(retries(signUp).length, 0, 'no button under a sign-up error')
})

test('4 a close during "Giriş yapıldı." (Escape, X, backdrop) or while the business check is in flight no longer loses the session: the business check, the session write, onLogin and the redirect each run once, whenever the close comes (SignIn.tsx:401-404: the app\'s timer runs on regardless); a session another tab wrote meanwhile still wins; a close before the answer still cancels', async () => {
  const enter = async (options) => {
    const m = runModal({ fetch: async () => json({ success: true, jwt: 'j', user }), account: { id: 8, services: [] }, ...options })
    m.type('autoComplete', 'username', 'ayse_y')
    m.type('autoComplete', 'current-password', 'GizliSifre1')
    await m.submit()
    return m
  }
  const signedIn = m => JSON.parse(m.store.get('th_user') || 'null')?.jwt
  const closes = {
    Escape: m => m.key('Escape'),
    X: m => m.button('Kapat').props.onClick(),
    backdrop: m => m.one(m.all('div').filter(node => node.props.onClick && String(node.props.className).includes('backdrop-blur')), 'backdrop').props.onClick(),
  }
  for (const [how, close] of Object.entries(closes)) {
    let checks = 0, logins = 0
    const m = await enter({ account: () => { checks++; return { id: 8, services: [] } }, props: { feedbackMs: 40, onLogin: () => { logins++ } } })
    close(m)
    assert.equal(m.props.isOpen, false, how + ': closed')
    assert.equal(signedIn(m), undefined, how + ': nothing is written while the window is up')
    await m.elapse()
    assert.deepEqual([signedIn(m), checks, logins, m.nav], ['j', 1, 1, [['replace', '/hizmet-sec']]], how + ': the sign-in completes, once')
    await flush()
    assert.equal(m.waiting(), 0, how + ': no second wait')
    assert.deepEqual([checks, logins, m.nav], [1, 1, [['replace', '/hizmet-sec']]], how + ': nothing runs a second time')
  }
  for (const [how, close] of Object.entries(closes)) {
    let release, checks = 0, logins = 0
    const gate = new Promise(resolve => { release = resolve })
    const m = await enter({ account: () => { checks++; return gate }, props: { feedbackMs: 0, onLogin: () => { logins++ } } })
    close(m)
    assert.equal(m.props.isOpen, false, how + ': closed during the business check')
    assert.equal(signedIn(m), undefined)
    release({ id: 8, services: [] })
    await flush(); await flush()
    assert.deepEqual([signedIn(m), checks, logins, m.nav], ['j', 1, 1, [['replace', '/hizmet-sec']]], how + ": the check's answer still completes the sign-in, once")
  }
  // Another tab wrote a session during the wait: it wins.
  const other = await enter({ props: { feedbackMs: 40 } })
  other.store.set('th_user', JSON.stringify({ jwt: 'other-tab', id: 9 }))
  other.key('Escape')
  await other.elapse()
  assert.deepEqual([signedIn(other), other.nav], ['other-tab', []], 'nothing is written over it and nobody is redirected')
  // Closed before the answer: cancelled, as before.
  let answer
  const late = runModal({ fetch: () => new Promise(resolve => { answer = resolve }), props: { feedbackMs: 0 } })
  late.type('autoComplete', 'username', 'ayse_y')
  late.type('autoComplete', 'current-password', 'GizliSifre1')
  late.one(late.all('form'), 'form').props.onSubmit({ preventDefault() {} })
  await flush()
  late.key('Escape')
  answer(json({ success: true, jwt: 'late', user }))
  await flush()
  assert.deepEqual([signedIn(late), late.nav, late.props.isOpen], [undefined, [], false], 'an answer nobody waits for is dropped')
  // Google/Facebook: the same once the server has granted the sign-in.
  let release, logins = 0
  const gate = new Promise(resolve => { release = resolve })
  const s = runModal({
    fetch: async path => String(path) === '/api/auth/social' ? json({ success: true, jwt: 'j', user }) : json({}),
    account: () => gate, props: { onLogin: () => { logins++ } },
  })
  s.one(s.all('social-login'), 'social').props.onCredential({ provider: 'google', idToken: 'g' })
  await flush()
  assert.equal(s.calls.length, 1, 'the business check is in flight')
  s.key('Escape')
  assert.equal(s.props.isOpen, false)
  release({ id: 8, services: [] })
  await flush(); await flush()
  assert.deepEqual([signedIn(s), logins, s.nav], ['j', 1, [['replace', '/hizmet-sec']]], 'a granted social sign-in is not cancelled by the close either')
})

test('4 the windows are declared once, with the mobile words; the vehicle step no longer leaves to the garage page', () => {
  const s = load(STEPS, { '@/components/icons': new Proxy({}, { get: (_, name) => 'svg-' + String(name) }), '@/components/icons/mobil': new Proxy({}, { get: (_, name) => 'svg-' + String(name) }), '@/lib/profileRules': load('src/lib/profileRules.ts', {}), '@/lib/vehicleRules': load('src/lib/vehicleRules.ts', {}) })
  assert.deepEqual(s.WELCOME, { register: { title: 'Kayıt tamamlandı!', message: 'Bir sonraki adıma yönlendiriliyorsun.' }, social: { title: 'Kayıt tamamlandı.', message: 'Hesabınız oluşturuldu, yönlendiriliyorsunuz...' } })
  assert.deepEqual(s.LOGIN_SUCCESS, { title: 'Giriş yapıldı.', message: 'Hoş geldiniz, yönlendiriliyorsunuz...' })
  assert.equal(s.LOGIN_FAILED, 'Giriş Başarısız')
  assert.equal(s.LOGIN_OFFLINE, 'Bağlantı Hatası')
  const source = modalSource()
  assert.match(source, /feedbackMs = 1200,/, "the sign-in window lasts as long as the app's (SignIn.tsx:404)")
  assert.doesNotMatch(source, /profilim\/araclar\?ekle=1/)
})

test('4b a close during "Giriş yapıldı." while the account has several businesses: the window is gone when the business check answers, so no picker is left behind; the reopened window shows the form and that token signs nothing in', async () => {
  const closes = {
    Escape: m => m.key('Escape'),
    X: m => m.button('Kapat').props.onClick(),
    backdrop: m => m.one(m.all('div').filter(node => node.props.onClick && String(node.props.className).includes('backdrop-blur')), 'backdrop').props.onClick(),
  }
  for (const [how, close] of Object.entries(closes)) {
    let checks = 0, logins = 0
    const m = runModal({ fetch: async () => json({ success: true, jwt: 'j', user }), account: () => { checks++; return { id: 8, services: [{ id: 4, name: 'A' }, { id: 5, name: 'B' }] } }, props: { feedbackMs: 40, onLogin: () => { logins++ } } })
    m.type('autoComplete', 'username', 'ayse_y')
    m.type('autoComplete', 'current-password', 'GizliSifre1')
    await m.submit()
    close(m)
    assert.equal(m.props.isOpen, false, how + ': closed during the wait')
    await m.elapse()
    assert.deepEqual([checks, m.store.has('th_user'), logins, m.picked, m.nav], [1, false, 0, [], []], how + ': the check ran for nobody; nothing is signed in')
    m.reopen()
    assert.doesNotMatch(m.html(), /Servisinizi Seçin|Hoş Geldiniz/, how + ': no picker for the old account')
    assert.equal(m.all('button').filter(b => /^[AB]$/.test(m.text(b).trim())).length, 0, how + ': nothing to click with the old token')
  }
})

// P19: the consent texts open in the screen, as mobile CompleteGoogleProfile.tsx:180-191 and LegalModal.tsx do. The web's
// text is its own document page (LegalDocument.tsx); the reader (shared/LegalReader.tsx) reads it. The form under the
// reader is not touched: typed values, boxes and the open window stay, and reading ticks nothing.
test('5 consent texts: a click on a name reads the document page into one window in the screen; the typed form and its boxes stay; the window gives the focus back to the name', async () => {
  const titles = {
    '/kullanim-sartlari': 'Kullanıcı Sözleşmesi', '/gizlilik': 'Gizlilik Politikası', '/mesafeli-satis-sozlesmesi': 'Mesafeli Hizmet Sözleşmesi',
    '/iptal-iade': 'İptal ve İade Politikası', '/kvkk': 'KVKK Aydınlatma Metni', '/acik-riza': 'Açık Rıza Metni', '/etk': 'Ticari Elektronik İleti (ETK) Onay Metni',
  }
  const page = title => `<html><body><h1 class="text-3xl">${title}</h1><p class="text-th-fg-muted text-sm">\n Sürüm <!-- -->1.3<!-- --> · Yürürlük: <!-- -->10 Aralık 2026<!-- -->\n</p><article class="glass-card p-6 legal-md"><h2 id="a">1. MADDE</h2><p>${title} metni.</p></article></body></html>`
  const m = runModal({ props: { defaultTab: 'register' }, fetch: async (path, init) => (path in titles ? { ok: true, status: 200, text: async () => page(titles[path]) } : registerApi(path, init)) })
  const links = m.all('a').filter(a => a.props.href in titles)
  assert.deepEqual(links.map(a => a.props.href), Object.keys(titles), 'the seven names of the register form (discovery.browser.cjs)')
  assert.ok(links.every(a => a.props.target === '_blank' && /noopener/.test(a.props.rel)), 'each stays a link to its page in a new tab')
  assert.match(m.text(links[3]), /İptal ve İade Politikası/)
  m.type('autoComplete', 'username', 'ayse_y')
  const boxes = () => m.all('input').filter(node => node.props.type === 'checkbox')
  boxes()[0].props.onChange({ target: { checked: true } })
  const reader = () => m.all('div').filter(node => node.props.role === 'dialog' && node.props['aria-labelledby'] === 'legal-reader-title')
  assert.equal(reader().length, 0)
  let focused = 0
  const kvkk = links.find(a => a.props.href === '/kvkk')
  const event = { prevented: 0, button: 0, preventDefault() { this.prevented++ }, currentTarget: { focus() { focused++ } } }
  kvkk.props.onClick(event)
  await flush()
  // Two draws: the first walk queues the reader's effects (a child's hooks run in the walk), the second runs them.
  m.tick()
  m.tick()
  assert.deepEqual([event.prevented, focused, reader().length], [1, 1, 1], 'no new tab; the focus is on the name; one window')
  assert.equal(reader()[0].props['aria-modal'], 'true')
  assert.deepEqual(m.calls.filter(call => call.path === '/kvkk').map(call => call.init?.cache), ['no-store'], 'the page is read once')
  await flush(); await flush()
  for (const part of ['KVKK Aydınlatma Metni', 'Sürüm 1.3 · Yürürlük: 10 Aralık 2026']) assert.ok(m.html().includes(part), part)
  assert.deepEqual(m.all('article').map(node => node.props.dangerouslySetInnerHTML.__html), ['<h2 id="a">1. MADDE</h2><p>KVKK Aydınlatma Metni metni.</p>'], 'the text of the page')
  assert.deepEqual(boxes().map(b => b.props.checked), [true, false, false, false], 'reading ticks nothing')
  // The window's own X closes it: the form is as it was and the sign-in window stays.
  m.all('button').filter(b => b.props['aria-label'] === 'Kapat')[1].props.onClick()
  await flush()
  assert.equal(reader().length, 0)
  assert.deepEqual([m.input('autoComplete', 'username').props.value, boxes().map(b => b.props.checked), m.props.isOpen, m.written, m.nav], ['ayse_y', [true, false, false, false], true, [], []])
  assert.equal(m.calls.filter(call => call.path === '/kvkk').length, 1, 'nothing more is asked')
})

// SCREEN-STATUS E40-8: the web-only "Beni Hatırla" box is gone. The app has none either: SignIn.tsx / SignUp.tsx /
// AuthContext.tsx never contain "hatırla" or "remember" (read 2026-12-26). What stays is the one clean-up of the old key.
test('E40-8: no "Beni Hatırla" box remains in LoginModal; the old storage key is only removed', () => {
  const src = fs.readFileSync('src/components/shared/LoginModal.tsx', 'utf8')
  assert.equal(/Beni Hatırla/i.test(src.replace(/\/\/ The 'Beni Hatırla' box is gone[^\n]*/, '')), false, 'no label, no comment besides the clean-up note')
  assert.equal((src.match(/th_remember_user/g) || []).length, 1, 'the key is read nowhere')
  assert.match(src, /try \{ localStorage\.removeItem\('th_remember_user'\) \} catch \{\}/)
})
