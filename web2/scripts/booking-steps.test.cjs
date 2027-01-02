const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const {appPath} = require('./_paths.cjs')
const lib = {}
new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/bookingSteps.ts','utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS}
}).outputText)(lib)

for (const [entry, middle] of [[{},['Hizmetler','Servis Seçimi']], [{campaign:'multiple'},['Hizmetler']], [{noShow:true},['Hizmetler']], [{campaign:'single'},[]], [{detail:true},[]], [{locked:true,noShow:true},[]]]) {
  test(`booking steps ${JSON.stringify(entry)}`, () => {
    const ready = {'form-services':true,'form-provider':true}
    const steps = lib.bookingSteps(entry,ready)
    for(const step of steps)ready[step.key]=false
    assert.deepEqual(steps.map(step=>step.label),['Araç Seçimi',...middle,'Tarih/Saat','Onay'])
    for (const [index,step] of steps.entries()) {
      assert.equal(step.number,index+1)
      assert.deepEqual(lib.bookingSteps(entry,ready).map(item=>item.reachable),steps.map((_,position)=>position<=index))
      ready[step.key]=true
    }
    for(const key of ['form-vehicle','form-services','form-provider','form-date']){
      assert.equal(lib.bookingSteps(entry,{...ready,[key]:false}).at(-1).reachable,false)
    }
  })
}
test('booking has no inline OTP and resumes an existing payment before refusal',()=>{
  const source=fs.readFileSync(appPath('randevu/page.tsx'),'utf8')
  assert.doesNotMatch(source,/\/api\/otp\/|\/api\/auth\/create-profile|\/payment\/wallet|step-membership/)
  assert.match(source,/matchingPending\(userId, selection\)[\s\S]+?const stop=refusal\(\)/)
  assert.doesNotMatch(source,/Doğrulandı/)
  assert.match(source,/\{phone && \(\s*<div className="flex justify-between items-center">\s*<span className="text-th-fg-sub flex items-center gap-1.5">\s*<Phone/)
})

// ─── The real /randevu page (mini renderer, every request answered from the fixtures) ───
// A service-page link (/randevu?date=…&time=…&serviceId=…&tip=car_wash) is the customer's slot choice: it
// stays through the vehicle and the first service pick, step 4 opens with date and time filled, the slot
// rules (30-day window, working hours, duration, closures) decide whether it is still usable, and only
// a business change, the last service going away or the customer's own change drops it.
const { createRenderer } = require('./_render.cjs')
const { appPath: bookingPage, srcFile } = require('./_paths.cjs')
const { jsx } = require('react/jsx-runtime')

const SHOP = { id: 990, name: 'Işıltı Oto Yıkama', location: 'Şeyhsinan Mah., Çorlu', service_type: 'car_wash', is_open_24_7: true,
  is_insured: true, available: true, rating: 4.1, campaigns: [], discount: null, has_discount: false, discount_description: null,
  car_wash_pricing: { dis_yikama: { otomobil: { active: true, price: 300, duration: 30 }, suv: { active: true, price: 350, duration: 30 } } } }
const OTHER_SHOP = { ...SHOP, id: 991, name: 'Parlak Oto Yıkama' }
const CATEGORY = { id: 1, name: 'Dış Yıkama', slug: 'dis-yikama', category_type: 'car_wash' }
// A plain percentage campaign at the linked business: chosen automatically once the basket is priced.
const OFFER = { id: 31, title: 'Yıkama fırsatı', campaign_type: 'discount', service: { id: SHOP.id }, discount_type: 'percentage',
  discount_value: 10, applicable_car_wash_services: ['dis_yikama'] }
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const dayAfterTomorrow = () => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
// Two days ahead: inside the 30-day window whatever the clock says.
const linkDate = () => dayAfterTomorrow()
const link = (query) => `date=${linkDate()}&time=11:00&serviceId=${SHOP.id}&tip=car_wash${query ? '&' + query : ''}`
const options_of = (r, node) => node.children.map(child => r.text(child))
const none = () => null

/** The page with a signed-in customer, no saved vehicle unless given, and the fixture answers. */
async function open({ query = '', vehicles = [], shops = [SHOP], closures = [], offers = [] } = {}) {
  const params = new URLSearchParams(query)
  const element = tag => ({ children, ...props }) => jsx(tag, { ...props, children })
  const motion = new Proxy({}, { get: (_, tag) => element(tag) })
  const calls = { api: [], fetch: [], confirms: 0 }
  const apiAnswers = {
    account: { id: 72 }, '/api/user/vehicles': { data: vehicles }, 'app-config': { features: { paymentMode: 'enabled' } },
    'wash-home-campaigns/grouped': { data: offers.length ? [{ campaigns: offers }] : [] }, '/api/user/appointments': { data: [] }, '/api/user/telafi': { data: null },
    '/api/user/wallet': { data: { balance: 0 } }, 'platform-loyalty/eligible-services': { data: { availableRewards: 0, services: [] } },
    'service-user-wash-counts/my-all-service-stats': { data: { services: [] } }, 'platform-loyalty/my-status': { data: { availableRewards: 0 } },
    ['saat-kapatmalari/servis/' + shops[0].id]: { data: closures }, ['services/' + shops[0].id]: { data: shops[0] },
    ['service-user-wash-counts/my-status/' + shops[0].id]: { data: { total_washes: 0 } },
  }
  const fetchAnswers = url => {
    if (url.startsWith('/api/brands?')) return { success: true, data: [{ brand: 'SEAT' }, { brand: 'Volkswagen' }] }
    if (url.startsWith('/api/models?brand=SEAT')) return { success: true, data: [{ model: 'Arona' }, { model: 'Ateca' }] }
    if (url.startsWith('/api/models?brand=Volkswagen')) return { success: true, data: [{ model: 'Tiguan' }] }
    if (url === '/api/categories') return { success: true, data: [CATEGORY] }
    if (url.startsWith('/api/services/search')) return { success: true, data: shops }
    if (url.startsWith('/api/services/')) return { data: shops[0] }
    return { success: true, data: [] }
  }
  const location = { search: '', href: 'https://example.org/randevu', replace() {}, reload() {}, assign() {} }
  const window = { addEventListener() {}, removeEventListener() {}, scrollTo() {}, innerHeight: 800, location,
    history: { length: 1, replaceState() {} }, confirm: () => { calls.confirms++; return true } }
  window.parent = window
  const r = createRenderer({
    stubs: {
      'next/navigation': { useSearchParams: () => params, useRouter: () => ({ back() {}, push() {}, replace() {} }) },
      'next/link': { default: element('a') },
      'framer-motion': { motion, AnimatePresence: ({ children }) => children },
      '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : none }),
      '@/lib/mobil': { login() {}, api: async path => { calls.api.push(path); return apiAnswers[path] ?? {} } },
      '@/components/ServiceMode': { useServiceMode: () => ({ enabled: ['industrial', 'roadside', 'car_rental', 'insurance', 'all'] }) },
      '@/components/shared/AnimatedSection': { default: ({ children }) => children },
      '@/components/panel/PanelPage': { default: element('main') },
      '@/lib/useBookingLocation': { useBookingLocation: () => ({ point: null, state: 'idle', locate() {} }) },
      '@/lib/useRoadDistances': { useRoadDistances: () => new Map() },
      './BookingControls': { BookingGate: () => jsx('gate'), PriceOptions: none, RightOption: none },
      './CardPayment': { default: none, PaymentFrameReturn: none }, './TelafiReminder': { default: none },
    },
    globals: {
      fetch: async url => { calls.fetch.push(String(url)); return { ok: true, status: 200, json: async () => fetchAnswers(String(url)) } },
      localStorage: { getItem: key => key === 'th_user' ? JSON.stringify({ id: 72, jwt: 'jwt', phone: '5550100', name: 'Test Müşteri' }) : null },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      window, location, confirm: window.confirm,
    },
  })
  r.set(jsx(r.load(bookingPage('randevu/page.tsx')).default, {}))
  await r.settle()
  const dateInput = () => r.find(node => node.type === 'input' && node.props.type === 'date')[0]
  return Object.assign(r, { calls,
    // The one select offering `option`, changed to `value` (default: the option itself).
    pick: async (option, value = option) => {
      const select = r.find(node => node.type === 'select' && options_of(r, node).includes(option)).at(-1)
      assert.ok(select, 'a select offers ' + option)
      select.props.onChange({ target: { value } })
      await r.settle()
    },
    date: () => dateInput()?.props.value,
    // B10: the hours are chips (aria-pressed buttons); the chosen one is pressed.
    time: () => { const on = r.find(node => node.type === 'button' && node.props['aria-pressed'] === true && /^\d\d:\d\d$/.test(r.text(node).trim()))[0]; return on ? r.text(on).trim() : '' },
    heading: () => r.find(node => node.type === 'h2').map(node => r.text(node)).at(-1),
    next: async () => { r.press('Devam Et'); await r.settle() },
    back: async () => { r.press('Geri'); await r.settle() },
    canGoNext: () => !r.button('Devam Et').props.disabled,
    // B5: a wash service is a card (aria-pressed), a tap adds or removes it; the drop-down stays for the other types.
    service: async name => {
      const card = r.find(node => node.type === 'button' && node.props['aria-pressed'] !== undefined && r.text(node).trim().startsWith(name))[0]
      assert.ok(card, 'a service card ' + name)
      card.props.onClick()
      await r.settle()
    },
    // The new vehicle every step needs: plate, year and fuel (brand and model are the scenario's choice).
    vehicle: async () => {
      r.type('Plaka', '34ABC123'); await r.settle()
      await r.pick('2024'); await r.pick('Benzin')
    },
    // Brand, model and the first service, up to the provider step.
    toProviders: async (brand, model) => {
      await r.vehicle()
      await r.pick(brand); await r.pick(model)
      await r.next(); await r.service('Dış Yıkama'); await r.next()
    },
    toDate: async (brand, model) => { await r.toProviders(brand, model); await r.next() },
    chooseSlot: async (date = linkDate(), time = '11:00') => {
      dateInput().props.onChange({ target: { value: date } })
      await r.settle()
      await r.press(time); await r.settle()
    },
  })
}

test('F3: the link\'s date and time survive the vehicle (any class), the first service and the linked business; step 4 opens with both filled', async () => {
  const r = await open({ query: link() })
  assert.equal(r.heading(), 'Araç Seçimi')
  await r.toProviders('Volkswagen', 'Tiguan') // SUV: another class, another duration and price
  assert.equal(r.heading(), 'Servis Seçimi')
  await r.press('Değiştir'); await r.settle() // B6: the linked business shows as a summary; the list opens on demand
  assert.ok(r.find(node => node.type === 'button' && node.props['aria-pressed'] === true && r.text(node).includes(SHOP.name)).length === 1, 'the linked business is selected')
  await r.next()
  assert.equal(r.heading(), 'Tarih ve Saat')
  assert.deepEqual([r.date(), r.time()], [linkDate(), '11:00'])
  assert.ok(r.canGoNext(), 'a valid linked slot continues')
})

test('F3: the same class keeps a chosen slot too; another class drops a slot the customer picked, never the link\'s', async () => {
  // No slot in the link: the customer picks one at step 4, goes back and changes the model.
  const chosen = await open({ query: `serviceId=${SHOP.id}&tip=car_wash` })
  await chosen.toDate('SEAT', 'Arona')
  assert.equal(chosen.heading(), 'Tarih ve Saat')
  await chosen.chooseSlot()
  assert.equal(chosen.time(), '11:00')
  const backToVehicle = async () => { for (let step = 0; step < 3; step++) await chosen.back(); assert.equal(chosen.heading(), 'Araç Seçimi') }
  const forwardToDate = async () => { for (let step = 0; step < 3; step++) await chosen.next(); assert.equal(chosen.heading(), 'Tarih ve Saat') }
  await backToVehicle()
  await chosen.pick('Ateca') // otomobil → otomobil
  await forwardToDate()
  assert.deepEqual([chosen.date(), chosen.time()], [linkDate(), '11:00'], 'same class: the chosen slot stays')
  await backToVehicle()
  await chosen.pick('Volkswagen'); await chosen.pick('Tiguan') // otomobil → suv
  await forwardToDate()
  assert.deepEqual([chosen.date(), chosen.time()], ['', ''], 'another class: the chosen slot is dropped as before')
  // The link's slot, on the other hand, is kept through the same change.
  const linked = await open({ query: link() })
  await linked.vehicle()
  await linked.pick('SEAT'); await linked.pick('Arona')
  await linked.pick('Volkswagen'); await linked.pick('Tiguan')
  await linked.next(); await linked.service('Dış Yıkama'); await linked.next(); await linked.next()
  assert.deepEqual([linked.date(), linked.time()], [linkDate(), '11:00'], 'the link\'s slot stays through the class change')
})

test('F3: a business change or the last service going away clears the linked slot as before', async () => {
  // With a chosen campaign both paths ask first and clear the slot (as before).
  const r = await open({ query: link(), shops: [SHOP, OTHER_SHOP], offers: [OFFER] })
  await r.toProviders('SEAT', 'Arona')
  await r.back()
  const card = r.find(node => node.type === 'button' && node.props['aria-pressed'] === true && r.text(node).startsWith('Dış Yıkama'))[0]
  assert.ok(card, 'the chosen service card is pressed')
  card.props.onClick()
  await r.settle()
  assert.equal(r.calls.confirms, 1, 'the removal asks first')
  await r.service('Dış Yıkama')
  await r.next()
  await r.next()
  assert.equal(r.heading(), 'Tarih ve Saat')
  assert.deepEqual([r.date(), r.time()], ['', ''], 'the last service removed: the slot is cleared, a later service does not bring it back')
  // Another business at step 3.
  const s = await open({ query: link(), shops: [SHOP, OTHER_SHOP], offers: [OFFER] })
  await s.toProviders('SEAT', 'Arona')
  await s.press('Değiştir'); await s.settle()
  const other = s.find(node => node.type === 'button' && node.props['aria-pressed'] === false && s.text(node).includes(OTHER_SHOP.name))[0]
  assert.ok(other, 'the other business is listed')
  other.props.onClick()
  await s.settle()
  assert.equal(s.calls.confirms, 1, 'the business change asks first')
  await s.next()
  assert.equal(s.heading(), 'Tarih ve Saat')
  assert.deepEqual([s.date(), s.time()], ['', ''], 'another business: the slot is cleared')
  assert.equal(s.canGoNext(), false, 'no slot: the date step does not continue')
  // Without a campaign neither path asks and today's behaviour stands: the business change clears, the last
  // service alone does not.
  const plain = await open({ query: link(), shops: [SHOP, OTHER_SHOP] })
  await plain.toProviders('SEAT', 'Arona')
  await plain.back()
  plain.find(node => node.type === 'button' && node.props['aria-pressed'] === true && plain.text(node).startsWith('Dış Yıkama'))[0].props.onClick()
  await plain.settle()
  await plain.service('Dış Yıkama')
  await plain.next(); await plain.next()
  assert.equal(plain.heading(), 'Tarih ve Saat')
  assert.deepEqual([plain.date(), plain.time()], [linkDate(), '11:00'], 'no campaign: the last service alone keeps the slot (as before)')
})

test('F3: a linked slot the rules refuse is not shown as selected and cannot continue', async () => {
  const day = WEEKDAYS[new Date(linkDate() + 'T12:00:00Z').getUTCDay()]
  // 11:00 before the business opens at 12:00 that day: the time goes, the date stays.
  const early = { ...SHOP, is_open_24_7: false, working_hours: { [day]: { open: '12:00', close: '18:00', closed: false } } }
  const r = await open({ query: link(), shops: [early] })
  await r.toDate('SEAT', 'Arona')
  assert.deepEqual([r.date(), r.time()], [linkDate(), ''], 'a closed hour is not selected')
  assert.equal(r.canGoNext(), false)
  assert.equal(r.find(node => node.type === 'button' && r.text(node).trim() === '11:00' && !node.props.disabled).length, 0, '11:00 is not selectable')
  await r.press('12:00'); await r.settle()
  assert.equal(r.canGoNext(), true, 'a listed time continues')
  // Closed that day, a closure over the hour, a time off the grid, yesterday and beyond 30 days.
  const closedDay = { ...SHOP, is_open_24_7: false, working_hours: { [day]: { closed: true } } }
  const scenarios = [
    [{ shops: [closedDay] }, [linkDate(), '']],
    [{ closures: [{ tarih: linkDate(), baslangic: '10:30', bitis: '12:00' }] }, [linkDate(), '']],
    [{ query: link().replace('time=11:00', 'time=11:10') }, [linkDate(), '']],
    [{ query: link().replace(linkDate(), new Date(Date.now() - 86400000).toISOString().slice(0, 10)) }, ['', '']],
    [{ query: link().replace(linkDate(), new Date(Date.now() + 32 * 86400000).toISOString().slice(0, 10)) }, ['', '']],
  ]
  for (const [options, expected] of scenarios) {
    const s = await open({ ...options, query: options.query ?? link() })
    await s.toDate('SEAT', 'Arona')
    assert.equal(s.heading(), 'Tarih ve Saat')
    assert.deepEqual([s.date(), s.time()], expected, JSON.stringify(options))
    assert.equal(s.canGoNext(), false, 'refused slot: no continue')
  }
})

test('F4: model years come from the shared vehicle rule (newest first, next year from October on), not a fixed 2025 list', async () => {
  const page = fs.readFileSync(bookingPage('randevu/page.tsx'), 'utf8')
  assert.doesNotMatch(page, /2025 - i/, 'no fixed year list')
  assert.match(page, /import \{[^}]*modelYears[^}]*\} from '@\/lib\/vehicleRules'/)
  // Read while the signed-in form is drawn, never at module load: a server/client year gap cannot reach hydration.
  assert.match(page, /const vehicleYears = useMemo\(\(\) => modelYears\(\), \[\]\)/)
  assert.equal(page.split('vehicleYears = ').length, 2, 'one year list, inside the component')
  const r = await open({ query: `serviceId=${SHOP.id}&tip=car_wash` })
  const { modelYears, START_YEAR } = r.load(srcFile('src/lib/vehicleRules'))
  const years = modelYears()
  assert.equal(years[0], new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0))
  assert.equal(years.at(-1), START_YEAR)
  const offered = r.find(node => node.type === 'select' && options_of(r, node).includes(String(years[0])))[0]
  assert.ok(offered, 'the newest model year is offered')
  assert.deepEqual(options_of(r, offered).slice(1), years.map(String), 'the page offers exactly the shared list')
})
