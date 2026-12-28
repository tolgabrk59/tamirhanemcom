const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/profileRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {GENDERS,FUEL_TYPES,phoneDigits,isMobilePhone,phoneChanged,profileError,profilePayload,avatarError,canonicalPlate,vehicleError,ownPlateDuplicate,vehiclePayload}=out
const person={name:'Ay\u015fe',surname:'Y\u0131lmaz',phone:'5321234567',adress:' Ankara ',birthDate:'1990-05-04',gender:'Kad\u0131n'}
const car={brand:'Fiat',model:'Egea',year:'2020',plate:'34 abc 123',mileage:'50000',fuelType:'Benzin&LPG'}

test('gender and fuel lists match the mobile app',()=>{assert.deepEqual(GENDERS,['Kad\u0131n','Erkek','Di\u011fer']);assert.deepEqual(FUEL_TYPES,['Benzin','Benzin&LPG','Dizel','Hibrit','Elektrik'])})
test('phone is compared on its last ten digits',()=>{assert.equal(phoneDigits('+90 (532) 123 45 67'),'5321234567');assert.equal(phoneChanged('05321234567','+905321234567'),false);assert.equal(phoneChanged('5321234568','5321234567'),true);assert.equal(isMobilePhone('0532 123 45 67'),true);assert.equal(isMobilePhone('2121234567'),false);assert.equal(isMobilePhone('532123456'),false)})
test('name and surname are required',()=>{assert.equal(profileError(person),null);for(const patch of [{name:''},{name:'   '},{surname:''},{surname:undefined}])assert.equal(profileError({...person,...patch}),'Ad ve soyad alanlar\u0131 zorunludur.')})
test('gender outside the Strapi enum is rejected, empty is allowed',()=>{assert.match(profileError({...person,gender:'Belirtmek istemiyorum'}),/cinsiyet/);assert.equal(profileError({...person,gender:''}),null);for(const gender of GENDERS)assert.equal(profileError({...person,gender}),null)})
test('birth date must be an ISO date when given',()=>{assert.match(profileError({...person,birthDate:'04.05.1990'}),/do\u011fum tarihi/);assert.equal(profileError({...person,birthDate:''}),null)})
test('a changed phone must be a Turkish mobile number, an unchanged one is left alone',()=>{assert.match(profileError({...person,phone:'2121234567'},'5321234567'),/5XX/);assert.equal(profileError({...person,phone:'0212 123'},'0212 123'),null);assert.equal(profileError({...person,phone:'5321234568'},'5321234567'),null);assert.equal(profileError({...person,phone:''},'5321234567'),null)})
test('profile payload carries fullName and trimmed fields',()=>{assert.deepEqual(profilePayload({...person,name:' Ay\u015fe ',gender:'',birthDate:''}),{fullName:'Ay\u015fe Y\u0131lmaz',name:'Ay\u015fe',surname:'Y\u0131lmaz',phone:'5321234567',adress:'Ankara',birthDate:null,gender:null})})
test('avatar accepts JPEG, PNG and WebP up to 5 MB',()=>{for(const type of ['image/jpeg','image/png','image/webp'])assert.equal(avatarError({type,size:5*1024*1024}),null);assert.ok(avatarError({type:'image/gif',size:10}));assert.ok(avatarError({type:'image/png',size:5*1024*1024+1}));assert.ok(avatarError({type:'image/png',size:0}));assert.ok(avatarError(null))})
test('plate is compared without spaces, dashes and case',()=>{assert.equal(canonicalPlate(' 34 abc-123 '),'34ABC123');assert.equal(canonicalPlate(null),'')})
test('vehicle requires brand, model, year, plate, mileage and fuel type',()=>{assert.equal(vehicleError(car),null);for(const key of ['brand','model','year','plate','mileage','fuelType'])assert.equal(vehicleError({...car,[key]:''}),'L\u00fctfen t\u00fcm zorunlu alanlar\u0131 doldurunuz.')})
test('fuel type outside the mobile list counts as missing',()=>{assert.equal(vehicleError({...car,fuelType:'LPG'}),'L\u00fctfen t\u00fcm zorunlu alanlar\u0131 doldurunuz.');for(const fuelType of FUEL_TYPES)assert.equal(vehicleError({...car,fuelType}),null)})
test('vehicle numbers and dates are checked',()=>{assert.match(vehicleError({...car,mileage:'-5'}),/Kilometre/);assert.match(vehicleError({...car,mileage:'12.5'}),/Kilometre/);assert.equal(vehicleError({...car,mileage:0}),null);assert.match(vehicleError({...car,last_maintenance_mileage:'abc'}),/Son bak\u0131m/);assert.match(vehicleError({...car,inspection_date:'18.12.2026'}),/muayene/);assert.match(vehicleError({...car,year:'1800'}),/model y\u0131l\u0131/);assert.equal(vehicleError({...car,year:2020,mileage:50000,last_maintenance_mileage:40000,inspection_date:'2027-01-15'}),null)})
test('own duplicate plate ignores the vehicle being edited',()=>{const list=[{id:1,plate:'34ABC123'},{id:2,plate:'06 XY 45'}];assert.equal(ownPlateDuplicate('34 abc 123',list),true);assert.equal(ownPlateDuplicate('34 abc 123',list,1),false);assert.equal(ownPlateDuplicate('06-xy-45',list,'1'),true);assert.equal(ownPlateDuplicate('35ABC123',list),false);assert.equal(ownPlateDuplicate('',list),false)})
test('create payload uses the mobile field names only',()=>{assert.deepEqual(vehiclePayload({...car,paket:' 1.4 Fire ',last_maintenance_mileage:'',inspection_date:'2027-01-15'},false),{brand:'Fiat',model:'Egea',paket:'1.4 Fire',year:2020,plate:'34 ABC 123',mileage:50000,last_maintenance_mileage:0,inspection_date:'2027-01-15',fuelType:'Benzin&LPG',chassisNumber:null,countryCode:'TR',isForeign:false})})
test('update payload leaves country fields out, like the mobile app',()=>{const p=vehiclePayload({...car,last_maintenance_mileage:'45000',countryCode:'DE',isForeign:true},true);assert.equal('countryCode' in p,false);assert.equal('isForeign' in p,false);assert.equal(p.last_maintenance_mileage,45000);assert.equal(p.paket,null);assert.equal(p.inspection_date,null);for(const key of ['make','licensePlate','color','transmission','vin'])assert.equal(key in p,false)})
test('create payload keeps a foreign vehicle country',()=>{const p=vehiclePayload({...car,countryCode:'DE',isForeign:true},false);assert.equal(p.countryCode,'DE');assert.equal(p.isForeign,true)})
test('VIN is optional, trimmed, at most 17 characters and sent as chassisNumber on create and update',()=>{assert.equal(vehiclePayload({...car,chassisNumber:' WVWZZZ1JZXW000001 '},false).chassisNumber,'WVWZZZ1JZXW000001');assert.equal(vehiclePayload({...car,chassisNumber:'abc'},true).chassisNumber,'abc');assert.equal(vehiclePayload({...car,chassisNumber:'  '},true).chassisNumber,null);assert.equal(vehicleError({...car,chassisNumber:'WVWZZZ1JZXW000001'}),null);assert.match(vehicleError({...car,chassisNumber:'WVWZZZ1JZXW0000012'}),/17/)})
test('country code must be two capital letters when given',()=>{assert.equal(vehicleError({...car,countryCode:'DE'}),null);assert.equal(vehicleError({...car,countryCode:''}),null);assert.match(vehicleError({...car,countryCode:'de1'}),/\u00fclke/)})

test('garage plate comparison uses Turkish casing and skips the edited vehicle', () => {
  const vehicles = [{id: 12, plate: '34\u0130BC123'}]
  assert.equal(out.garagePlateUpper('i \u0131'), '\u0130 I')
  assert.equal(ownPlateDuplicate('34 ibc-123', vehicles), true)
  assert.equal(ownPlateDuplicate('34 \u0131bc-123', vehicles), false)
  assert.equal(ownPlateDuplicate('34 ibc-123', vehicles, 12), false)
  assert.equal(vehiclePayload({...car, plate: out.garagePlateUpper('34ibc123')}, true).plate, vehicles[0].plate)
})

test('phone format: typing, pasted prefixes, and a stored number it would change', () => {
  const { formatPhone, storedPhone } = out
  for (const text of ['5321234567', '0532 123 45 67', '+90 (532) 123-45-67', '0090 532 123 45 67', '53212345678']) assert.equal(formatPhone(text), '(532) 123 45 67', text)
  assert.deepEqual(['', '5', '532', '5321', '532123', '5321234'].map(formatPhone), ['', '(5', '(532', '(532) 1', '(532) 123', '(532) 123 4'])
  assert.equal(formatPhone('(532) '), '(532', 'backspace passes the bracket')
  assert.equal(storedPhone('5321234567'), '(532) 123 45 67')
  for (const odd of ['0212 123', '+49 170 1234567', '']) assert.equal(storedPhone(odd), odd, 'shown as stored: ' + odd)
})
test('calculateAge turns on the birthday; no age for an empty or future date', () => {
  const { calculateAge } = out
  assert.equal(calculateAge('1990-05-04', new Date(2026, 4, 3)), 35)
  assert.equal(calculateAge('1990-05-04', new Date(2026, 4, 4)), 36)
  assert.equal(calculateAge('1990-12-31', new Date(2026, 0, 1)), 35)
  assert.equal(calculateAge('', new Date()), null)
  assert.equal(calculateAge('2030-01-01', new Date(2026, 0, 1)), null)
})

// ---- P15-A: the real pages with the real mobil.ts; every request is answered by `answer` ----
const React = require('react')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')
const h = React.createElement
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body })
const PERSON = { id: 7, username: 'ayse', name: 'Ayşe Yılmaz', firstName: 'Ayşe', lastName: 'Yılmaz', email: 'a@example.org', phone: '5321234567', adress: 'Kayıtlı adres', birthDate: '1990-05-04', gender: 'Kadın', avatar: '' }
const SERVICE = { id: 51, name: 'Test Yıkama', service_type: 'car_wash', picture: '' }

function site({ user = PERSON, services = [], answer = () => undefined, stored = {}, geolocation, location = '/profilim' } = {}) {
  const store = new Map(Object.entries({ ...(user && { th_user: JSON.stringify({ ...user, jwt: 'jwt-a' }) }), ...stored }))
  const calls = [], events = [], nav = [], map = {}
  // The picker's lookup timer is collected here; flush() fires what the 500ms pause would.
  const timers = []
  let timerId = 0
  // The real module: _paths.cjs does not take the "(panel)" segment of the page's import.
  const homeCards = {}
  const window = Object.assign(new EventTarget(), { location: new URL('https://example.org' + location), history: { replaceState() {} } })
  const dispatch = window.dispatchEvent.bind(window)
  window.dispatchEvent = event => { events.push(event); return dispatch(event) }
  const leaflet = {
    map: () => ({ setView() { return this }, on(name, fn) { map[name] = fn }, panTo(point) { map.centre = point }, invalidateSize() {}, remove() { map.removed = true } }),
    tileLayer: () => ({ addTo() {} }), divIcon: () => ({}),
    marker: point => { map.marker = point; return { addTo() { return this }, setLatLng(next) { map.marker = next } } },
  }
  const r = createRenderer({
    stubs: {
      'next/navigation': { useRouter: () => ({ replace: url => nav.push(url), push: url => nav.push(url) }), usePathname: () => location },
      'next/link': { default: ({ children, ...props }) => h('a', props, children) },
      '@/components/icons': new Proxy({}, { get: () => 'svg' }),
      'leaflet/dist/leaflet.css': {}, '@/components/service-search/ServiceMap.module.css': { default: {} }, leaflet,
      '@/app/(panel)/oto-yikama/HomeCards': homeCards,
      '../../../../package.json': { default: require('../package.json') },
      '@/components/panel/useGoBack': { useGoBack: () => () => nav.push('back') },
      './useGoBack': { useGoBack: () => () => {} },
    },
    globals: {
      window, setTimeout: fn => { timers.push({ id: ++timerId, fn }); return timerId }, clearTimeout: id => { const t = timers.find(x => x.id === id); if (t) t.fn = () => {} },
      document: { body: null, activeElement: null },
      StorageEvent: class extends Event {},
      navigator: { geolocation }, ResizeObserver: class { observe() {} disconnect() {} },
      localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key) },
      fetch: async (url, { method = 'GET', body, signal } = {}) => {
        const { pathname, searchParams } = new URL(url, 'https://example.org')
        const call = { method, target: searchParams.get('path') || pathname, query: Object.fromEntries(searchParams), body: typeof body === 'string' ? JSON.parse(body) : body, signal }
        calls.push(call)
        const own = await answer(call)
        if (own) return own
        if (call.target === 'account') return json({ id: user.id, services, service: services[0] || null })
        if (call.target === '/api/auth/profile') return json({ success: true, user })
        return json({ success: true, data: [] })
      },
    },
  })
  Object.assign(homeCards, r.load(appPath('oto-yikama/HomeCards.tsx')))
  return {
    r, calls, events, nav, map, store,
    async flush() { for (const { fn } of timers.splice(0)) fn(); await r.settle(); await r.settle() },
    async tap(lat, lng) { map.click({ latlng: { wrap: () => ({ lat, lng }) } }); await r.settle() },
    band: () => r.text(r.find(node => node.props['data-location-band'] !== undefined)[0]),
    sent: (method, target) => calls.filter(call => call.method === method && (!target || call.target === target)),
    async open(file) { r.set(h(r.load(appPath(file)).default)); await r.settle(); return this },
    async press(label) { r.press(label); await r.settle() },
    async fill(id, value) { r.find(node => node.props.id === id)[0].props.onChange({ target: { value } }); await r.settle() },
    value: id => r.find(node => node.props.id === id)[0].props.value,
    alert: () => r.find(node => node.props.role === 'alertdialog').map(node => r.text(node))[0],
    named: name => r.find(node => node.props['aria-label'] === name),
    links: () => r.find(node => node.type === 'a').map(node => node.props.href),
    async pick(file) { const input = r.find(node => node.type === 'input' && node.props.type === 'file')[0]; input.props.onChange({ target: { files: [file], value: 'x' } }); await r.settle() },
  }
}
const image = new File([new Uint8Array(4)], 'a.png', { type: 'image/png' })
const PROFILE_PAGE = 'profilim/page.tsx', EDIT = 'profilim/duzenle/page.tsx', PRIVACY = 'profilim/gizlilik/page.tsx'

test('E30-01/03/04/10/12 profile: one heading, settings bell, no statistics or picker, brand and version', async () => {
  const s = await site().open(PROFILE_PAGE)
  const h1 = s.r.find(node => node.type === 'h1')
  assert.deepEqual(h1.map(node => s.r.text(node)), ['Profilim'])
  const text = s.r.text()
  assert.match(text, /Hesabınız ve ayarlarınız/)
  assert.match(text, /Ayşe Yılmaz5321234567/)
  assert.equal(s.named('Bildirim ayarları')[0].props.href, '/profilim/tercihler')
  assert.doesNotMatch(text, /TAMAMLANAN|RANDEVU\b|E-POSTA|TELEFON|Hizmet türü/)
  assert.ok(!s.calls.some(call => call.target === '/api/user/stats'))
  assert.ok(text.includes('Tamirhanemv' + require('../package.json').version))
  assert.equal(s.r.find(node => node.props.src === '/brand-logo.png').length, 1)

  const owner = await site({ services: [SERVICE] }).open(PROFILE_PAGE)
  assert.deepEqual(owner.r.find(node => node.type === 'h1').map(node => owner.r.text(node)), ['İşletmem'])
  assert.match(owner.r.text(), /İşletme bilgileri ve ayarlar.*Test YıkamaOto Yıkama Servisi/)
  for (const page of [s, owner]) {
    assert.equal(page.r.find(node => node.type === 'select').length, 0, 'no service type picker')
    assert.ok(!page.links().includes('/hizmet-sec'))
    assert.ok(!page.calls.some(call => call.target === 'service-flags'))
  }
})

test('E30-01/02/11 guest: bell and photo ask for the sign-in; the banner is dismissed for good', async () => {
  for (const name of ['Bildirim ayarları', 'Profil fotoğrafı']) {
    const s = await site({ user: null }).open(PROFILE_PAGE)
    s.named(name)[0].props.onClick(); await s.r.settle()
    assert.match(s.alert(), /^Giriş Gerekli/, name)
    assert.equal(s.r.find(node => node.props['data-camera-badge'] !== undefined).length, 0)
  }
  const s = await site({ user: null }).open(PROFILE_PAGE)
  assert.match(s.r.text(), /TamirHanem'e Hoş Geldin!/)
  s.named('Misafir mesajını kapat')[0].props.onClick(); await s.r.settle()
  assert.doesNotMatch(s.r.text(), /Hoş Geldin/)
  assert.equal(s.store.get('guestBannerDismissed'), 'true')
  assert.doesNotMatch((await site({ user: null, stored: { guestBannerDismissed: 'true' } }).open(PROFILE_PAGE)).r.text(), /Hoş Geldin/)
  assert.equal((await site().open(PROFILE_PAGE)).named('Misafir').length, 0, 'not for a member')
})

test('E30-05 the stored service type decides the offers row, without the service flags', async () => {
  for (const [stored, favourites, offers] of [[{}, 'Favori Servislerim', true], [{ 'th-service-type-7': 'all' }, 'Favori Servislerim', true], [{ 'th-service-type-7': 'car_wash' }, 'Favori Oto Yıkama Servislerim', false]]) {
    const s = await site({ stored }).open(PROFILE_PAGE)
    assert.ok(s.r.text().includes(favourites))
    assert.equal(s.links().includes('/profilim/teklifler?gecmis=1'), offers)
    assert.ok(!s.calls.some(call => call.target === 'service-flags'))
  }
})

test('E30-02 customer photo: one POST, the picture changes; remove only when there is one, after a question', async () => {
  let avatar = ''
  const s = await site({ answer: ({ method, target }) => {
    if (target !== '/api/user/avatar') return
    avatar = method === 'POST' ? 'https://cdn.example.org/new.png' : ''
    return json({ success: true, avatar })
  } }).open(PROFILE_PAGE)
  const shown = () => s.named('Profil fotoğrafı')[0].children.filter(node => node.type === 'img').map(node => node.props.src)
  const open = async () => { s.named('Profil fotoğrafı')[0].props.onClick(); await s.r.settle() }
  await open()
  assert.match(s.r.text(), /Profil fotoğrafınızı değiştirin.*Galeriden Seç.*Fotoğraf Çek.*Fotoğraflarınız güvenli bir şekilde işlenir/)
  assert.doesNotMatch(s.r.text(), /Fotoğrafı Kaldır/)
  assert.equal(s.r.find(node => node.props.capture === 'user').length, 1, 'the camera input')
  await s.pick(new File(['x'], 'a.gif', { type: 'image/gif' }))
  assert.match(s.alert(), /^Hata/); await s.press('Tamam')
  assert.equal(s.sent('POST').length, 0, 'a wrong file is not sent')
  await s.pick(image)
  assert.match(s.alert(), /^BaşarılıProfil fotoğrafınız güncellendi!/)
  assert.equal(s.sent('POST', '/api/user/avatar').length, 1)
  await s.press('Tamam')
  assert.equal(s.r.find(node => node.type === 'dialog').length, 0)
  assert.deepEqual(shown(), ['https://cdn.example.org/new.png'])
  await open()
  await s.press('Fotoğrafı Kaldır')
  assert.match(s.alert(), /^Profil Fotoğrafını Kaldır/)
  await s.press('İptal')
  assert.equal(s.sent('DELETE').length, 0)
  await s.press('Fotoğrafı Kaldır'); await s.press('Kaldır')
  assert.match(s.alert(), /Profil fotoğrafınız kaldırıldı!/)
  await s.press('Tamam')
  assert.equal(s.sent('DELETE', '/api/user/avatar').length, 1)
  assert.deepEqual(shown(), [])
})

test('E30-02 business photo goes to the service; a failed upload keeps the window; a dropped session stops the request', async () => {
  let fail = true
  const s = await site({ services: [SERVICE], answer: ({ method, target }) => {
    if (target === 'story-upload') return fail ? json({ message: 'olmadı' }, 400) : json([{ id: 88 }])
    if (method === 'PUT') return json({ data: {} })
  } }).open(PROFILE_PAGE)
  s.named('Profil fotoğrafı')[0].props.onClick(); await s.r.settle()
  assert.match(s.r.text(), /Servis profil fotoğrafınızı değiştirin/)
  await s.pick(image)
  assert.match(s.alert(), /^HataProfil fotoğrafı yüklenirken bir hata oluştu: olmadı/)
  await s.press('Tamam')
  assert.equal(s.r.find(node => node.type === 'dialog').length, 1)
  fail = false
  await s.pick(image)
  assert.deepEqual(s.sent('PUT').map(call => [call.target, call.body]), [['services/51', { data: { ProfilePicture: 88 } }]])
  assert.equal(s.sent('POST', '/api/user/avatar').length, 0)
  await s.press('Tamam')
  assert.ok(s.events.some(event => event.type === 'th-account-retry'), 'the account record is refreshed')

  const slow = await site({ answer: ({ target }) => target === '/api/user/avatar' ? new Promise(() => {}) : undefined }).open(PROFILE_PAGE)
  slow.named('Profil fotoğrafı')[0].props.onClick(); await slow.r.settle()
  await slow.pick(image)
  slow.r.set(null); await slow.r.settle()
  assert.equal(slow.sent('POST', '/api/user/avatar')[0].signal.aborted, true)
})

test('E16-12 a profile that cannot be read shows no form; Tekrar Dene fills it', async () => {
  let status = 503
  const s = await site({ answer: ({ method, target }) => method === 'GET' && target === '/api/auth/profile' && status !== 200 ? json({ success: false }, status) : undefined }).open(EDIT)
  assert.equal(s.r.find(node => node.type === 'form').length, 0)
  assert.doesNotMatch(s.r.text(), /Değişiklikleri Kaydet/)
  status = 200
  await s.press('Tekrar Dene')
  assert.equal(s.value('pf-adres'), 'Kayıtlı adres')
  assert.equal(s.sent('PUT').length, 0)
  const slow = await site({ answer: ({ target }) => target === '/api/auth/profile' ? new Promise(() => {}) : undefined }).open(EDIT)
  assert.match(slow.r.text(), /Profil Yükleniyor\.\.\./)
  assert.equal(slow.r.find(node => node.type === 'form').length, 0)
})

test('E16-04/05/08/09 edit form: heading, order, limits, age, gender chips and the closed password section', async () => {
  const s = await site().open(EDIT)
  assert.deepEqual(s.r.find(node => node.type === 'h1').map(node => s.r.text(node)), ['Profili Düzenle'])
  assert.match(s.r.text(), /Kişisel bilgilerinizi güncelleyin.*En iyi sonuç için 1:1 oranında fotoğraf seçin/)
  const order = s.r.find(node => /^(input|textarea)$/.test(node.type)).map(node => node.props.id || node.props.value)
  assert.deepEqual(order, ['pf-kullanici', 'pf-ad', 'pf-soyad', 'pf-telefon', 'pf-eposta', 'pf-dogum', 'pf-adres', 'Kadın', 'Erkek', 'Diğer', 'pf-sifre-current', 'pf-sifre-new', 'pf-sifre-confirm'])
  const birth = s.r.find(node => node.props.id === 'pf-dogum')[0].props
  assert.deepEqual([birth.min, birth.max], ['1931-01-01', '2010-12-31'])
  assert.equal(s.r.text(s.r.find(node => node.props['data-age'] !== undefined)[0]), out.calculateAge('1990-05-04') + ' yaşında')
  assert.equal(s.value('pf-telefon'), '(532) 123 45 67')
  const details = s.r.find(node => node.type === 'details')
  assert.equal(details.length, 1)
  assert.ok(!details[0].props.open, 'closed at first')
})

test('E16-06 save: missing name opens "Eksik Bilgi" without a PUT; success closes with "Harika!" and goes back', async () => {
  const s = await site({ answer: ({ method }) => method === 'PUT' ? json({ success: true, user: { id: 7 } }) : undefined }).open(EDIT)
  const save = async () => { await s.r.submit(s.r.find(node => node.type === 'form')[0]); await s.r.settle() }
  await s.fill('pf-ad', ' '); await save()
  assert.match(s.alert(), /^Eksik BilgiAd ve soyad alanları zorunludur\./)
  await s.press('Tamam')
  await s.fill('pf-ad', 'Fatma'); await s.fill('pf-telefon', '2121234567'); await save()
  assert.match(s.alert(), /^Geçersiz Numara/)
  await s.press('Tamam')
  await s.fill('pf-telefon', '5321234567'); await s.fill('pf-dogum', '2015-01-01'); await save()
  assert.match(s.alert(), /1931 ile 2010/)
  await s.press('Tamam')
  assert.equal(s.sent('PUT').length, 0)
  await s.fill('pf-dogum', '1990-05-04'); await save()
  assert.equal(s.sent('PUT').length, 1)
  assert.equal(s.sent('PUT')[0].body.name, 'Fatma')
  assert.equal(s.sent('PUT')[0].body.phone, '5321234567')
  assert.match(s.alert(), /^Başarılı!Profil bilgileriniz başarıyla güncellendi\./)
  assert.deepEqual(s.nav, [])
  await s.press('Harika!')
  assert.deepEqual(s.nav, ['back'])
  const refused = await site({ answer: ({ method }) => method === 'PUT' ? json({ success: false, error: 'olmadı' }, 400) : undefined }).open(EDIT)
  await refused.r.submit(refused.r.find(node => node.type === 'form')[0]); await refused.r.settle()
  assert.equal(refused.alert(), 'HataolmadıTamam')
})

test('E16-05/10 a stored date outside the limits stays saveable; an emptied e-mail opens no code window and is kept', async () => {
  const s = await site({ user: { ...PERSON, birthDate: '1925-02-03' }, answer: ({ method }) => method === 'PUT' ? json({ success: true, user: { id: 7 } }) : undefined }).open(EDIT)
  await s.fill('pf-eposta', '')
  assert.match(s.r.text(), /kayıtlı e-postanız değişmez/)
  await s.r.submit(s.r.find(node => node.type === 'form')[0]); await s.r.settle()
  assert.equal(s.r.find(node => node.props.role === 'dialog').length, 0)
  assert.equal(s.sent('POST', '/api/profile/verify').length, 0)
  assert.equal(s.sent('PUT').length, 1)
  assert.equal(s.sent('PUT')[0].body.birthDate, '1925-02-03')
  assert.equal(s.value('pf-eposta'), 'a@example.org')
})

test('E16-09/11 phone change: the code window has the mobile texts, answers inside itself and keeps the form', async () => {
  const s = await site({ answer: ({ method, target, body }) => {
    if (target === '/api/profile/verify') return method === 'PUT' && body.otp !== '123456' ? json({ success: false, error: 'Kod hatalı' }, 400) : json({ success: true, verificationToken: 'makbuz' })
    if (method === 'PUT') return json({ success: true, user: { id: 7 } })
  } }).open(EDIT)
  await s.fill('pf-telefon', '0533 987 65 43')
  assert.equal(s.value('pf-telefon'), '(533) 987 65 43')
  assert.equal(s.r.find(node => node.type === 'button' && s.r.text(node).trim() === 'Doğrula').length, 0, 'no inline button')
  const save = async () => { await s.r.submit(s.r.find(node => node.type === 'form')[0]); await s.r.settle() }
  const box = () => s.r.find(node => node.props.role === 'dialog')
  await save()
  assert.match(s.r.text(box()[0]), /\(533\) 987 65 43 numarasına gönderdiğimiz 6 haneli kodu girin\./)
  assert.match(s.r.text(box()[0]), /Kodu tekrar gönder \(60s\)/)
  await s.fill('pf-otp', '123'); await s.press('Doğrula ve Kaydet')
  const warning = () => s.r.find((node, parents) => node.props.role === 'alert' && parents.includes(box()[0])).map(node => s.r.text(node))
  assert.deepEqual(warning(), ['Lütfen 6 haneli kodu girin.'])
  assert.equal(s.sent('PUT').length, 0)
  await s.fill('pf-otp', '111111'); assert.deepEqual(warning(), [])
  await s.press('Doğrula ve Kaydet')
  assert.deepEqual(warning(), ['Kod hatalı'])
  await s.press('Vazgeç')
  assert.equal(box().length, 0)
  assert.equal(s.value('pf-telefon'), '(533) 987 65 43')
  await save(); await s.fill('pf-otp', '123456'); await s.press('Doğrula ve Kaydet')
  const put = s.sent('PUT', '/api/auth/profile')
  assert.equal(put.length, 1)
  assert.deepEqual([put[0].body.phone, put[0].body.phoneVerificationToken], ['5339876543', 'makbuz'])
})

test('E16-10 a new e-mail is verified by code while saving, then the rest is saved', async () => {
  const s = await site({ answer: ({ method, target }) => method === 'PUT' || target === '/api/profile/verify' ? json({ success: true, user: { id: 7 } }) : undefined }).open(EDIT)
  await s.fill('pf-eposta', 'yeni@example.org')
  await s.r.submit(s.r.find(node => node.type === 'form')[0]); await s.r.settle()
  assert.deepEqual(s.sent('POST', '/api/profile/verify').map(call => [call.body.type, call.body.value]), [['email', 'yeni@example.org']])
  assert.equal(s.sent('PUT').length, 0)
  await s.fill('pf-otp', '123456'); await s.press('Doğrula ve Kaydet')
  assert.equal(s.sent('PUT', '/api/auth/profile').length, 1)
  assert.match(s.alert(), /^Başarılı!/)
})

test('E16-02 deletion from the edit page: Vazgeç sends nothing; the session ends after "Tamam"; a failure keeps it', async () => {
  let status = 500
  const s = await site({ answer: ({ method }) => method === 'DELETE' ? json(status === 200 ? { cleanupComplete: true } : { message: 'olmadı' }, status) : undefined }).open(EDIT)
  await s.press('Hesabımı kalıcı olarak sil')
  assert.match(s.alert(), /^Hesabınızı Silmek İstediğinize Emin Misiniz\?Bu işlem geri alınamaz\./)
  await s.press('Vazgeç')
  assert.equal(s.sent('DELETE').length, 0)
  await s.press('Hesabımı kalıcı olarak sil'); await s.press('Hesabımı Sil')
  assert.match(s.alert(), /^Silme Başarısızolmadı/)
  assert.ok(s.store.has('th_user'))
  await s.press('Tamam')
  status = 200
  await s.press('Hesabımı kalıcı olarak sil'); await s.press('Hesabımı Sil')
  assert.equal(s.sent('DELETE', 'users/delete-account').length, 2)
  assert.match(s.alert(), /^Hesabınız Silindi/)
  assert.ok(!s.store.has('th_user'))
  assert.ok(!s.events.some(event => event.type === 'th-logout'), 'the events wait')
  await s.press('Tamam')
  assert.deepEqual(s.events.map(event => event.type).filter(type => /^th-(auth|logout)|open-login/.test(type)), ['th-auth', 'th-logout', 'open-login-modal'])
  assert.deepEqual(s.nav, ['/profilim'])
})

/** The picker alone, with a stand-in for leaflet. */
async function picker(options) {
  const s = site(options), places = []
  let closed = 0
  const { default: LocationPicker } = s.r.load(srcPath('src/components/account/LocationPicker.tsx'))
  s.r.set(h(LocationPicker, { onConfirm: (place, fallback) => places.push([place, fallback]), onClose: () => { closed++ }, fallbackAddress: options.fallbackAddress }))
  await s.r.settle()
  const tap = async (lat, lng) => { s.map.click({ latlng: { wrap: () => ({ lat, lng }) } }); await s.r.settle() }
  const band = () => s.r.text(s.r.find(node => node.props['data-location-band'] !== undefined)[0])
  return { ...s, places, tap, band, closed: () => closed }
}
const denied = { getCurrentPosition: (_, fail) => fail({ code: 1 }) }
const allowed = { getCurrentPosition: done => done({ coords: { latitude: 41, longitude: 29 } }) }

test('E16-01 map: a tap looks the address up, the band shows it, Konumu Onayla only hands it over', async () => {
  const s = await picker({ geolocation: denied, answer: ({ target, query }) => target === '/api/geocode' ? json({ address: 'Adres ' + query.lat }) : undefined })
  assert.deepEqual(s.map.marker, [39.9334, 32.8597], 'a refused permission leaves the map on Ankara')
  assert.equal(s.band(), 'Haritaya dokunarak konum seçin')
  assert.equal(s.r.find(node => node.props.role === 'alert').length, 0, 'no warning before the GPS button')
  await s.press('Konumu Onayla')
  assert.deepEqual([s.places, s.closed(), s.calls.length], [[], 1, 0], 'nothing chosen, nothing changed')
  await s.tap(40.5, 30.25)
  assert.deepEqual(s.map.marker, [40.5, 30.25], 'the marker moves at once')
  assert.equal(s.band(), 'Adres aranıyor...')
  assert.equal(s.calls.length, 0, 'the lookup waits for the taps to stop')
  assert.equal(s.r.button('Konumu Onayla').props.disabled, true, 'confirm waits for the lookup')
  await s.flush()
  assert.equal(s.band(), 'Adres 40.500000')
  assert.deepEqual(s.calls.map(call => [call.query.lat, call.query.lon]), [['40.500000', '30.250000']])
  assert.equal(s.r.button('Konumu Onayla').props.disabled, false, 'confirm opens once the address is in')
  await s.press('Konumu Onayla')
  assert.equal(s.calls.length, 1, 'no request on confirm')
  assert.deepEqual(s.places, [[{ latitude: 40.5, longitude: 30.25, address: 'Adres 40.500000' }, false]])
  s.named('Konumumu kullan')[0].props.onClick(); await s.r.settle()
  assert.match(s.r.text(s.r.find(node => node.props.role === 'alert')[0]), /^İzin Gerekli/)
})

test('E16-01 map: one lookup after the last tap, which wins; a failed lookup falls back to the mobile names', async () => {
  const waiting = []
  const s = await picker({ geolocation: denied, answer: () => new Promise(done => waiting.push(done)) })
  await s.tap(40, 30); await s.tap(41, 31)
  assert.deepEqual(s.map.marker, [41, 31], 'the marker follows the last tap')
  assert.equal(s.calls.length, 0, 'no request before the pause')
  await s.flush()
  assert.deepEqual(s.calls.map(call => [call.query.lat, call.query.lon]), [['41.000000', '31.000000']], 'one request, for the last tap')
  waiting[0](json({ address: 'İkinci' })); await s.r.settle()
  assert.equal(s.band(), 'İkinci')
  const failed = await picker({ geolocation: allowed, answer: () => json({}, 502) })
  assert.deepEqual(failed.map.marker, [41, 29], 'starts at the own place')
  assert.equal(failed.calls.length, 0, 'without choosing an address')
  await failed.tap(40, 30)
  assert.equal(failed.band(), 'Adres aranıyor...')
  await failed.flush(); await failed.flush()
  assert.equal(failed.band(), 'Seçilen konum')
  await failed.press('Konumu Onayla')
  assert.deepEqual(failed.places, [[{ latitude: 40, longitude: 30, address: 'Seçilen konum' }, true]], 'the coordinates go with the mobile name')
  failed.named('Konumumu kullan')[0].props.onClick(); await failed.r.settle()
  await failed.flush()
  assert.equal(failed.band(), 'Mevcut konum')
})

test('E16-01 map: a failed lookup keeps a typed address instead of the fallback name', async () => {
  const s = await picker({ geolocation: denied, fallbackAddress: 'Kayıtlı adres', answer: () => json({}, 502) })
  await s.tap(40, 30); await s.flush()
  assert.equal(s.band(), 'Kayıtlı adres')
  await s.press('Konumu Onayla')
  assert.deepEqual(s.places, [[{ latitude: 40, longitude: 30, address: 'Kayıtlı adres' }, true]])
  const found = await picker({ geolocation: denied, fallbackAddress: 'Kayıtlı adres', answer: () => json({ address: 'Bulunan' }) })
  await found.tap(40, 30); await found.flush()
  assert.equal(found.band(), 'Bulunan')
  await found.press('Konumu Onayla')
  assert.deepEqual(found.places, [[{ latitude: 40, longitude: 30, address: 'Bulunan' }, false]], 'a found address replaces the typed one')
})

test('E16-01 /api/geocode: coordinates are checked, the address follows the mobile order, q keeps working', async () => {
  const asked = []
  let reply = { name: 'Park', address: { road: 'Atatürk Bulvarı', house_number: '12', suburb: 'Kızılay Mahallesi', town: 'Çankaya', province: 'Ankara', postcode: '06420', country: 'Türkiye' } }
  const route = {}
  new Function('exports', 'require', 'fetch', ts.transpileModule(require('fs').readFileSync(srcPath('src/app/api/geocode/route.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(
    route, () => ({ NextResponse: Response }), async url => { asked.push(new URL(url)); return reply instanceof Response ? reply : Response.json(reply) })
  const get = async query => { const answer = await route.GET({ nextUrl: new URL('https://example.org/api/geocode?' + query) }); return [answer.status, await answer.json()] }
  for (const bad of ['lat=91&lon=30', 'lat=40&lon=181', 'lat=&lon=30', 'lat=abc&lon=30', 'lat=40', 'lon=30']) assert.equal((await get(bad))[0], 400, bad)
  assert.equal(asked.length, 0)
  assert.deepEqual(await get('lat=39.9&lon=32.8'), [200, { latitude: 39.9, longitude: 32.8, address: 'Atatürk Bulvarı No: 12, Kızılay Mahallesi, Çankaya, Ankara, 06420, Türkiye' }])
  assert.deepEqual([asked[0].pathname, asked[0].searchParams.get('lat'), asked[0].searchParams.get('lon')], ['/reverse', '39.9', '32.8'])
  reply = { error: 'Unable to geocode' }
  assert.equal((await get('lat=0&lon=0'))[1].address, '')
  reply = new Response('', { status: 503 })
  assert.equal((await get('lat=39.9&lon=32.8'))[0], 502)
  reply = [{ lat: '41', lon: '29', display_name: 'X' }]
  assert.deepEqual(await get('q=' + encodeURIComponent('Çorlu, Tekirdağ')), [200, { latitude: 41, longitude: 29, displayName: 'X' }])
})

test('E16-01 the edit form takes the confirmed address', async () => {
  const s = await site({ geolocation: denied }).open(EDIT)
  await s.press('Haritadan Seç')
  assert.equal(s.r.find(node => node.type === 'dialog').length, 1)
  assert.match(s.r.text(), /Konum Seç/)
  await s.press('Konumu Onayla')
  assert.equal(s.r.find(node => node.type === 'dialog').length, 0)
  assert.equal(s.value('pf-adres'), 'Kayıtlı adres', 'nothing chosen')
  // A failed lookup must not overwrite the typed address with "Seçilen konum"; a found one replaces it.
  const geocode = reply => ({ target }) => (target === '/api/geocode' ? reply : undefined)
  const failed = await site({ geolocation: denied, answer: geocode(json({}, 502)) }).open(EDIT)
  await failed.fill('pf-adres', 'Yazdığım adres')
  await failed.press('Haritadan Seç')
  await failed.tap(40, 30); await failed.flush()
  assert.equal(failed.band(), 'Yazdığım adres')
  await failed.press('Konumu Onayla')
  assert.equal(failed.value('pf-adres'), 'Yazdığım adres')
  const empty = await site({ geolocation: denied, answer: geocode(json({}, 502)) }).open(EDIT)
  await empty.fill('pf-adres', '  ')
  await empty.press('Haritadan Seç')
  await empty.tap(40, 30); await empty.flush()
  assert.equal(empty.band(), 'Seçilen konum', 'an empty field keeps the mobile behaviour')
  await empty.press('Konumu Onayla')
  assert.equal(empty.value('pf-adres'), 'Seçilen konum')
  const found = await site({ geolocation: denied, answer: geocode(json({ address: 'Bulunan' })) }).open(EDIT)
  await found.fill('pf-adres', 'Yazdığım adres')
  await found.press('Haritadan Seç')
  await found.tap(40, 30); await found.flush()
  await found.press('Konumu Onayla')
  assert.equal(found.value('pf-adres'), 'Bulunan')
})

test('E30 the re-auth dialog: its three text buttons are at least 44px tall', async () => {
  const reauth = { code: 'PHONE_CHANGE_REAUTH_REQUIRED', oldPhoneLast4: '4567' }
  const form = s => s.r.find(node => node.type === 'form' && node.props['aria-label'] === 'Kişisel Bilgiler')[0]
  const answered = methods => ({ method, target }) => (method === 'PUT' && target === '/api/auth/profile' ? json({ ...reauth, methods }, 400)
    : target === '/api/profile/verify' ? json({ success: true, verificationToken: 't' }) : undefined)
  // The new number is verified first (SMS window), then the save asks for the identity again.
  const save = async (methods, s) => {
    await s.fill('pf-telefon', '5339876543')
    await s.r.submit(form(s)); await s.r.settle()
    await s.fill('pf-otp', '123456')
    await s.press('Doğrula ve Kaydet')
    await s.r.settle(); await s.r.settle()
  }
  const both = await site({ answer: answered(['password', 'old_phone']) }).open(EDIT)
  await save(['password', 'old_phone'], both)
  assert.ok(both.r.button('Şifremle doğrula').props.className.split(' ').includes('min-h-11'))
  assert.ok(both.r.button('Vazgeç').props.className.split(' ').includes('min-h-11'), 'Vazgeç is 44px tall')
  await both.press('Şifremle doğrula')
  assert.ok(both.r.button('Eski numarama kod gönder').props.className.split(' ').includes('min-h-11'), 'Eski numarama kod gönder is 44px tall')
  const code = await site({ answer: answered(['old_phone']) }).open(EDIT)
  await save(['old_phone'], code)
  const primary = s => s.r.find(node => node.type === 'button' && s.r.text(node).trim() === 'Kod Gönder')[0]
  assert.ok(primary(code), 'the code step is offered')
  primary(code).props.onClick({ preventDefault() {}, currentTarget: primary(code) }); await code.r.settle(); await code.r.settle()
  assert.ok(code.r.button('Kodu tekrar gönder'), 'the resend button is shown after the code went out')
  assert.ok(code.r.button('Kodu tekrar gönder').props.className.split(' ').includes('min-h-11'), 'Kodu tekrar gönder is 44px tall')
})

const blocked = [{ kullaniciId: 3, ad: 'Ali' }, { kullaniciId: 4, ad: 'Can' }]
test('E29-01 blocked users in the privacy page: removed without a question; a failure keeps the row', async () => {
  let status = 500
  const s = await site({ answer: ({ method, target }) => target === 'kullanici-engelleri' ? json({ data: blocked }) : method === 'DELETE' ? json({ message: 'olmadı' }, status) : undefined }).open(PRIVACY)
  const rows = () => s.r.find(node => /engelini kaldır$/.test(node.props['aria-label'] || '')).map(node => node.props['aria-label'])
  assert.deepEqual(rows(), ['Ali engelini kaldır', 'Can engelini kaldır'])
  const remove = async () => { s.named('Ali engelini kaldır')[0].props.onClick(); await s.r.settle() }
  await remove()
  assert.equal(rows().length, 2)
  assert.ok(s.r.find(node => node.props.role === 'alert').some(node => s.r.text(node) === 'olmadı'))
  status = 200
  await remove()
  assert.deepEqual(rows(), ['Can engelini kaldır'])
  assert.deepEqual(s.sent('DELETE').map(call => call.target), ['kullanici-engelleri/3', 'kullanici-engelleri/3'])
  assert.match((await site().open(PRIVACY)).r.text(), /Engellediğiniz kullanıcı yok\. Bir yorumdaki veya sorudaki ⋯ düğmesinden/)
})

test('E29-04/05 privacy page: mobile section order, icon boxes, no web-only links', async () => {
  const s = await site().open(PRIVACY)
  assert.deepEqual(s.r.find(node => node.type === 'h2').map(node => s.r.text(node)), ['Açık Rıza Tercihlerim', 'Engellenen Kullanıcılar', 'Hizmet Gereği İşlenen Veriler', 'KVKK Hakları', 'Tehlikeli Bölge'])
  assert.ok(!s.links().some(href => ['/kvkk', '/hesap-silme', '/profilim/engellenenler'].includes(href)))
  assert.ok(s.links().includes('/profilim/yasal'))
  assert.match(s.r.text(), /Kişisel Verileri Koruma Kurulu/)
  assert.equal(s.r.find(node => node.props['data-icon-box'] !== undefined).length, 10)
})

test('E29-07 an unread consent draws no switch and sends nothing; a retry shows the server value', async () => {
  let status = 503
  const s = await site({ answer: ({ method, target }) => {
    if (target === 'privacy-profile') return json({ id: 7, consent_marketing_accepted: true }, status)
    if (method === 'POST') return json({ message: 'x' }, 500)
  } }).open(PRIVACY)
  const etk = () => s.r.find(node => node.props.role === 'switch' && /ETK/.test(node.props['aria-label']))
  assert.equal(etk().length, 0)
  assert.equal(s.r.find(node => node.props.role === 'switch').length, 1, 'the assistant switch stays usable')
  status = 200
  await s.press('Tekrar Dene')
  assert.equal(etk()[0].props['aria-checked'], true)
  assert.equal(s.sent('POST').length, 0)
  etk()[0].props.onClick(); await s.r.settle()
  assert.equal(s.sent('POST', 'user-consents')[0].body.data.accepted, false)
  assert.equal(etk()[0].props['aria-checked'], true, 'a refused change goes back')
  assert.match(s.alert(), /Tercih kaydedilemedi/)
})

test('E30-09 one help body: the panel page has the panel heading and a way to the contact page', async () => {
  const s = await site({ location: '/profilim/yardim' }).open('profilim/yardim/page.tsx')
  assert.deepEqual(s.r.find(node => node.type === 'h1').map(node => s.r.text(node)), ['Yardım Merkezi'])
  assert.deepEqual(s.links(), ['/profilim/destek', '/iletisim'])
  const { metadata } = s.r.load(appPath('profilim/yardim/page.tsx'))
  assert.equal(metadata.alternates.canonical, 'https://tamirhanem.com/yardim')
  const questions = () => s.r.find(node => node.props['aria-expanded'] !== undefined).length
  const all = questions()
  s.r.type('Yardım konularında ara', 'zzzz'); await s.r.settle()
  assert.match(s.r.text(), /eşleşen konu bulunamadı/)
  s.r.type('Yardım konularında ara', 'iptal'); await s.r.settle()
  assert.ok(questions() > 0 && all > 0)
})

test('E30-07/E29-01 the removed pages redirect', () => {
  for (const [page, target] of [['odeme', '/profilim/odeme/gecmis'], ['engellenenler', '/profilim/gizlilik']]) {
    const seen = []
    const r = createRenderer({ stubs: { 'next/navigation': { redirect: url => seen.push(url) } } })
    r.load(appPath('profilim/' + page + '/page.tsx')).default()
    assert.deepEqual(seen, [target])
  }
})
