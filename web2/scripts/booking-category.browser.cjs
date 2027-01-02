const { appPath } = require('./_paths.cjs')
// Loopback-only probe for the /randevu service step, the booking submit and /api/services/search against the
// real Web2 API routes with a fixture Strapi (same harness as scripts/industrial-search.browser.cjs: exported
// runBookingCategory(browser, origin, width); `node scripts/booking-category.browser.cjs` boots the existing
// production build and the mock on 127.0.0.1 only and never builds, installs or touches a remote system).
//
// Why: the randevu page (appPath('randevu/page.tsx')) offered "Hizmet Seçin" from the raw category_type, so the live null-typed
// 3144 "Çekici ve Yol Yardım" never appeared under "Oto Yol Yardım" (it now reads the shared classifier,
// src/lib/serviceCategory). Its non-car-wash search sent the category names without the main type, so a
// wash business carrying "Motor Bakım" was listed under Oto Servis, and the explicit choice never narrowed
// the list. The submit sent the chosen names joined as `category`, api/randevu-talebi looked that string up
// by name and stored a null category on an appointment whose Strapi `category` is a manyToOne (m4240 schema:
// selected_services is a car wash field; note and faultDescription are free text).
//
// Scenarios (each width a fresh signed-in context; the only write is the booking POST to the loopback mock):
//   B (booking, 3144): "Oto Yol Yardım" offers exactly the live null category 3144 and the typed roadside
//     category, never the null Oto Servis one. Outside car wash the page searches only once a city is chosen;
//     with the city the automatic names list (3144 included) lists the tow and tyre providers of the city;
//     choosing 3144 sends the main type + selected=<3144> (page.tsx:932-933) and narrows the search and the
//     list to the tow provider; "Devam Et" is disabled until city + category and lands on "Randevu Onayı".
//     Nothing is submitted.
//   C (booking, Motor Bakım): choosing Motor Bakım sends the main type + selected=<Motor Bakım> and narrows
//     to the industrial provider; the wash business carrying the same name is never listed. The automatic
//     (type-only) search is asserted to name the main type too: a page that sends only the names lets the
//     wash business in (the route's legacy name filter, apiChecks A) and fails here on purpose.
//   S (submit, multi-service): two roadside services chosen, a customer note typed, "Randevu Oluştur". The
//     page posts the names as an array; the real api/randevu-talebi posts ONE appointment to the loopback
//     Strapi carrying the primary category id (3144) and a note with every chosen name and the location,
//     with the customer note preserved and no car-wash selected_services; the page shows "Randevunuz Alındı!".
//     No other write happens anywhere and no request leaves the loopback.
//   A (API, once): an untyped provider without categories but a valid car_wash_pricing is listed by
//     categoryType=car_wash and by the booking's wash=1 list, never under industrial or roadside; the
//     untyped unpriced one is industrial only; 3144 is roadside; Motor Bakım ∩ Oto Servis keeps the wash
//     business out while the name alone lets it in; the wash list still refuses an unknown vehicle type.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'booking-category')
fs.mkdirSync(out, { recursive: true }) // api.json is written before the per-width run creates it
const JWT = ['fixture', 'booking', 'jwt'].join('-')
const USER = { id: 72, username: 'Müşteri', email: 'musteri@fixture.invalid', phone: '5550100', services: [] }
const VEHICLE = { id: 7, attributes: { brand: 'Ford', model: 'Focus', plate: 'TEST', year: 2021, fuelType: 'Benzin', vehicle_type: 'otomobil' } }
const CITY = 'Tekirdağ'
const DISTRICT = 'Çorlu'
const CUSTOMER_NOTE = 'Çekme sandığı sağ ön, akşam sonra arayın.'
// The live null-typed roadside category, a typed roadside one, a null Oto Servis one, the Motor Bakım
// category that a wash business also carries, and the wash category.
const TOW = { id: 3144, name: 'Çekici ve Yol Yardım', type: null }
const TYRE = { id: 21, name: 'Lastik Değişimi', type: 'roadside' }
const OIL = { id: 3126, name: 'Yağ Değişimi', type: null }
const MOTOR = { id: 14, name: 'Motor Bakım', type: 'industrial' }
const WASH = { id: 3142, name: 'Oto Yıkama', type: 'car_wash' }
const CATEGORIES = [TOW, TYRE, OIL, MOTOR, WASH]
const PRICING = {
  dis_yikama: { otomobil: { active: true, price: 200, duration: 25 } },
  motor_yikama: { otomobil: { active: true, price: 100, duration: 15 } },
}
const BUSINESSES = [
  { id: 941, name: 'Kuzey Çekici', type: null, categories: [TOW], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 942, name: 'Güney Destek', type: 'roadside', categories: [TYRE], city: CITY, district: DISTRICT, location: DISTRICT },
  // Oto Servis through its null category: never listed under Oto Yol Yardım.
  { id: 943, name: 'Marmara Oto Merkez', type: null, categories: [OIL], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 944, name: 'İstanbul Çekici Merkez', type: null, categories: [TOW], city: 'İstanbul', district: 'Kadıköy', location: 'Kadıköy' },
  // The wash business without a category row and without a service_type: its price list is its only type.
  { id: 951, name: 'Köpük Merkez', type: null, categories: [], pricing: true, city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş' },
  { id: 961, name: 'Sanayi Ustası', type: 'industrial', categories: [OIL], city: CITY, district: DISTRICT, location: DISTRICT },
  // Untyped, uncategorized and unpriced: the uncategorized general Oto Servis, never a wash.
  { id: 971, name: 'Boş Garaj', type: null, categories: [], city: 'Ankara', district: 'Çankaya', location: 'Çankaya' },
  { id: 981, name: 'Parlak Yıkama', type: 'car_wash', categories: [WASH], pricing: true, city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş' },
  // Motor Bakım: the industrial provider, and the wash business carrying the same category name (C).
  { id: 985, name: 'Usta Motor Servisi', type: 'industrial', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 986, name: 'Parlak Yıkama Motor Bakım', type: 'car_wash', categories: [MOTOR, WASH], pricing: true, city: CITY, district: DISTRICT, location: DISTRICT },
]
// Strapi v4 rows as api/services/search reads them: attributes + categories.data, a name only per category.
const row = business => ({
  id: business.id,
  attributes: {
    name: business.name,
    location: business.location,
    district: business.district,
    city: business.city,
    service_type: business.type,
    latitude: '41.16',
    longitude: '27.88',
    rating: 4 + (business.id % 10) / 10,
    ratingCount: 12,
    is_open_24_7: true,
    available: true,
    phone: '5550100',
    supported_vehicles: { brands: [{ brand: 'Ford' }] },
    categories: { data: business.categories.map(c => ({ id: c.id, attributes: { name: c.name } })) },
    ...(business.pricing ? { car_wash_pricing: PRICING } : {}),
  },
})
const SERVICES = BUSINESSES.map(row)
const FLAGS_ON = { service_types: Object.fromEntries(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'].map(key => [key, { enabled: true }])) }
const TOW_PROVIDERS = [941, 944]
const ROADSIDE_PROVIDERS = [941, 942, 944]
const WASH_PROVIDERS = [951, 981, 986]
const INDUSTRIAL_PROVIDERS = [943, 961, 971, 985]
const sorted = list => [...list].sort()
// An explicit choice narrows a non-wash search to the chosen names: the page sends them as `selected` with
// the main type (a single `category`, or a `categories` list holding only the choice, narrow the same way).
const nameList = value => (value || '').split(',').map(item => item.trim()).filter(Boolean)
const namesExactly = (value, names) => JSON.stringify(nameList(value).sort()) === JSON.stringify([...names].sort())
const narrowedTo = (params, ...names) => {
  const key = ['selected', 'category', 'categories'].find(item => item in params)
  if (!key) return false
  // A `categories` list is the automatic type list unless it holds the choice and nothing else.
  return namesExactly(params[key], names)
}

// What the real routes sent to the fixture Strapi, what tried to write, the appointments they created, and
// every request that tried to leave the loopback (none may).
const strapi = []
const writes = []
const appointmentPosts = []
const remote = []
const mock = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const { pathname } = url
  const reply = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  const bearer = req.headers.authorization === 'Bearer ' + JWT
  let body = ''
  for await (const chunk of req) body += chunk
  strapi.push({ method: req.method, path: pathname + url.search, bearer })
  // The one write this probe allows: the booking POST, recorded and answered with an id.
  if (req.method === 'POST' && pathname === '/api/appointments') {
    appointmentPosts.push({ path: pathname, data: JSON.parse(body || '{}').data ?? null })
    return reply({ data: { id: 5001 + appointmentPosts.length } })
  }
  if (req.method !== 'GET') {
    writes.push(req.method + ' ' + pathname)
    return reply({ message: 'read-only fixture' }, 405)
  }
  // Fixture Strapi: the businesses (the car-wash list too, so the route's own rule is exercised), the
  // categories (null types kept, the name filter honoured), the signed-in customer and vehicle; the rest
  // empty.
  if (pathname === '/api/services' || pathname === '/api/services/car-wash') return reply({ data: SERVICES })
  if (pathname === '/api/categories') {
    const wanted = url.searchParams.get('filters[name][$eq]')
    // The booking route resolves every chosen name with filters[name][$in][i] (src/lib/appointmentCategories).
    const wantedIn = [...url.searchParams.entries()].filter(([key]) => key.startsWith('filters[name][$in]')).map(([, value]) => value)
    const rows = CATEGORIES.filter(c => wantedIn.length ? wantedIn.includes(c.name) : wanted === null || c.name === wanted)
    return reply({ data: rows.map(c => ({ id: c.id, attributes: { name: c.name, category_type: c.type, services: { data: [] } } })) })
  }
  if (pathname === '/api/users/me') return bearer ? reply(USER) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/vehicles') return bearer ? reply({ data: [VEHICLE] }) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/appointments') return reply({ data: [] })
  if (pathname === '/api/app-config') return reply({ features: { paymentMode: 'lead_gen' } })
  if (pathname === '/api/arac-dataveri/unique-brands') return reply({ data: ['FORD', 'TOYOTA'] })
  if (pathname === '/api/remote-configs') return reply({ data: [{ id: 1, attributes: { feature_flags: FLAGS_ON } }] })
  // The booking page reads the shared service flags through the mobile API (components/ServiceMode
  // useServiceMode(0) -> /api/mobil?path=service-flags): every mode explicitly enabled, so the type
  // selector offers all five and the scenarios below see the normal, all-open shape.
  if (pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags') {
    return reply({ disabled: Object.keys(FLAGS_ON.service_types).filter(key => FLAGS_ON.service_types[key]?.enabled !== true) })
  }
  const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
  if (['/api/favorites', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped', '/api/service-discounts/active', '/api/ratings', '/api/notifications', '/api/arac-dataveris'].includes(pathname)) return reply(emptyPage)
  if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: false })
  if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
  if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
  return reply({})
})

// A: the search API on the same fixture, straight from Node to the real Next route.
async function apiChecks(origin) {
  const call = async query => {
    const response = await fetch(origin + '/api/services/search?' + query)
    const body = await response.json().catch(() => null)
    return { status: response.status, ids: Array.isArray(body?.data) ? body.data.map(s => s.id).sort((a, b) => a - b) : null, rows: body?.data ?? [] }
  }
  const pricingOf = (result, id) => result.rows.find(s => s.id === id)?.car_wash_pricing
  const inCity = '&city=' + encodeURIComponent(CITY)
  const report = {}
  const carWash = await call('categoryType=car_wash')
  assert.equal(carWash.status, 200)
  assert.deepEqual(carWash.ids, WASH_PROVIDERS, 'A: the untyped, uncategorized wash business is listed under Oto Yıkama with the typed ones ' + JSON.stringify(carWash.ids))
  assert.equal(pricingOf(carWash, 951)?.dis_yikama?.otomobil?.active, true, 'A: its price list travels with the row (the booking filters on it)')
  report.carWash = carWash.ids
  const industrial = await call('categoryType=industrial')
  assert.deepEqual(industrial.ids, INDUSTRIAL_PROVIDERS, 'A: industrial keeps the uncategorized unpriced general service and the typed ones; the wash businesses stay out ' + JSON.stringify(industrial.ids))
  report.industrial = industrial.ids
  const roadside = await call('categoryType=roadside')
  assert.deepEqual(roadside.ids, ROADSIDE_PROVIDERS, 'A: the null 3144 category is roadside for the API too ' + JSON.stringify(roadside.ids))
  report.roadside = roadside.ids
  const before = strapi.length
  const wash = await call('wash=1&vehicleType=otomobil')
  assert.equal(wash.status, 200)
  assert.deepEqual(wash.ids, WASH_PROVIDERS, 'A: the booking wash list (wash=1) keeps the untyped, uncategorized priced business and drops the typed non-wash and the unpriced rows ' + JSON.stringify(wash.ids))
  assert.equal(pricingOf(wash, 951)?.dis_yikama?.otomobil?.active, true, 'A: the wash list carries the price list')
  const from = strapi.slice(before).find(entry => entry.path.startsWith('/api/services/car-wash'))
  assert.ok(from && from.path === '/api/services/car-wash?vehicleType=otomobil', 'A: wash=1 reads the Strapi car-wash list of the vehicle type ' + JSON.stringify(strapi.slice(before)))
  report.wash = { ids: wash.ids, from: from.path }
  const unknown = await call('wash=1&vehicleType=unknown')
  assert.equal(unknown.status, 400, 'A: an unknown vehicle type is still refused')
  report.washUnknownType = unknown.status
  const booking = await call('categories=' + encodeURIComponent(TOW.name) + inCity)
  assert.deepEqual(booking.ids, [941], 'A: the booking query (name + city) lists the 3144 provider of that city ' + JSON.stringify(booking.ids))
  const bookingAll = await call('categories=' + encodeURIComponent(TOW.name))
  assert.deepEqual(bookingAll.ids, TOW_PROVIDERS, 'A: the name alone lists both 3144 providers ' + JSON.stringify(bookingAll.ids))
  report.booking = { city: booking.ids, all: bookingAll.ids }
  const typedRoadside = await call('categories=' + encodeURIComponent([TOW.name, TYRE.name].join(',')) + '&categoryType=roadside' + inCity)
  assert.deepEqual(typedRoadside.ids, [941, 942], 'A: the roadside names with the main type list the city\'s roadside providers only ' + JSON.stringify(typedRoadside.ids))
  const typedMotor = await call('category=' + encodeURIComponent(MOTOR.name) + '&categoryType=industrial' + inCity)
  assert.deepEqual(typedMotor.ids, [985], 'A: Motor Bakım ∩ Oto Servis lists the industrial provider only; the wash business carrying the name never shows ' + JSON.stringify(typedMotor.ids))
  const legacyMotor = await call('categories=' + encodeURIComponent(MOTOR.name) + inCity)
  assert.deepEqual(legacyMotor.ids, [985, 986], 'A: the name alone (no main type) is the legacy filter that lets the wash business in — why the page must send the type ' + JSON.stringify(legacyMotor.ids))
  // The page's own explicit form: selected=<names> with the main type.
  const selectedTow = await call('selected=' + encodeURIComponent(TOW.name) + '&categoryType=roadside' + inCity)
  assert.deepEqual(selectedTow.ids, [941], 'A: selected 3144 + Oto Yol Yardım lists the 3144 provider of the city only ' + JSON.stringify(selectedTow.ids))
  const selectedBoth = await call('selected=' + encodeURIComponent([TOW.name, TYRE.name].join(',')) + '&categoryType=roadside' + inCity)
  assert.deepEqual(selectedBoth.ids, [941, 942], 'A: both selected names + the type list their providers of the city ' + JSON.stringify(selectedBoth.ids))
  const selectedMotor = await call('selected=' + encodeURIComponent(MOTOR.name) + '&categoryType=industrial' + inCity)
  assert.deepEqual(selectedMotor.ids, [985], 'A: selected Motor Bakım + Oto Servis keeps the wash business out ' + JSON.stringify(selectedMotor.ids))
  const selectedMotorUntyped = await call('selected=' + encodeURIComponent(MOTOR.name) + inCity)
  assert.deepEqual(selectedMotorUntyped.ids, [985, 986], 'A: a selection without the main type falls back to the name filter and lets the wash business in — why the page must send the type ' + JSON.stringify(selectedMotorUntyped.ids))
  report.motorBakim = { typed: typedMotor.ids, nameOnly: legacyMotor.ids }
  report.selected = { tow: selectedTow.ids, both: selectedBoth.ids, motor: selectedMotor.ids, motorUntyped: selectedMotorUntyped.ids }
  // The booking route refuses a partially resolved selection BEFORE any Strapi write (route.ts:58-59): one
  // real name plus one the fixture does not know must be a 502 with no appointment and no vehicle write.
  // Sent straight from Node (not the page), so the page's own write log stays the scenario's.
  const post = async payload => {
    const response = await fetch(origin + '/api/randevu-talebi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + JWT },
      // route.ts:32-38 reads jwt and userId from the body (the page sends both); /users/me gets the Bearer.
      body: JSON.stringify({ jwt: JWT, userId: USER.id, vehicle_id: VEHICLE.id, city: CITY, district: DISTRICT, ...payload }),
    })
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  const writesBefore = writes.length + appointmentPosts.length
  const partial = await post({ wash: false, categories: [TOW.name, 'Bilinmeyen Hizmet X'] })
  assert.equal(partial.status, 502, 'A: a partially resolved selection is refused with 502 ' + JSON.stringify(partial.body))
  assert.equal(writes.length + appointmentPosts.length, writesBefore, 'A: the refused request wrote nothing to the fixture Strapi ' + JSON.stringify(writes))
  const malformed = await post({ wash: false, categories: 'Çekici ve Yol Yardım' })
  assert.equal(malformed.status, 400, 'A: a non-array categories field is refused with 400 ' + JSON.stringify(malformed.body))
  assert.equal(writes.length + appointmentPosts.length, writesBefore, 'A: the malformed request wrote nothing')
  // An explicit empty selection is refused the same way (appointmentCategories.ts:12-13), never booked without a category.
  const empty = await post({ wash: false, categories: [] })
  assert.equal(empty.status, 400, 'A: categories: [] is refused with 400 ' + JSON.stringify(empty.body))
  assert.equal(empty.body?.error, 'Geçersiz kategori seçimi.', 'A: the empty selection names the invalid-category reason ' + JSON.stringify(empty.body))
  assert.equal(writes.length + appointmentPosts.length, writesBefore, 'A: the empty selection wrote nothing to the fixture Strapi ' + JSON.stringify(writes))
  report.partial = { status: partial.status, message: partial.body?.error || partial.body?.message, malformed: malformed.status, empty: empty.status }
  assert.deepEqual(writes, [], 'A: the API checks wrote nothing')
  assert.deepEqual(appointmentPosts, [], 'A: the API checks created no appointment')
  return report
}

module.exports = async function runBookingCategory(browser, origin, width) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  const errors = []
  const serverErrors = []
  const searches = [] // params of every search the page issued
  const searchLog = [] // params, status and ids of every search answer
  const pageWrites = [] // non-GET requests to the API
  const tales = [] // bodies the page posted to /api/randevu-talebi
  const dialogs = []
  let finished = 0 // searches that completed or failed
  const isSearch = request => new URL(request.url()).pathname === '/api/services/search'
  page.on('pageerror', e => errors.push(String(e)))
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss() })
  page.on('request', request => {
    const url = new URL(request.url())
    if (isSearch(request)) searches.push(Object.fromEntries(url.searchParams))
    if (url.pathname === '/api/randevu-talebi' && request.method() === 'POST') tales.push(request.postDataJSON())
    if (url.pathname.startsWith('/api/') && request.method() !== 'GET') pageWrites.push(request.method() + ' ' + url.pathname)
  })
  page.on('requestfinished', request => { if (isSearch(request)) finished++ })
  page.on('requestfailed', request => { if (isSearch(request)) finished++ })
  page.on('response', async response => {
    const url = new URL(response.url())
    if (isSearch(response.request())) {
      const body = await response.json().catch(() => null)
      searchLog.push({ params: Object.fromEntries(url.searchParams), status: response.status(), ids: Array.isArray(body?.data) ? body.data.map(s => s.id).sort((a, b) => a - b) : null })
    }
    if (response.status() >= 500) serverErrors.push({ path: url.pathname + url.search, status: response.status() })
  })
  // Signed-in customer (th_user) so the page opens on the vehicle step; the intro is marked seen.
  await page.addInitScript(user => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('th_user', JSON.stringify(user))
  }, { id: USER.id, jwt: JWT, username: USER.username, phone: USER.phone })
  const shot = label => page.screenshot({ path: path.join(out, `booking-category-${width}-${label}.png`) })
  const card = title => page.locator('.glass-card').filter({ hasText: title })
  const nextIn = title => card(title).getByRole('button', { name: 'Devam Et', exact: true })
  // The service step's drop-downs follow their labels ("Hizmet Türü *", "Hizmet Seçin *", "Şehir *").
  const service = () => page.locator('.glass-card').filter({has:page.getByRole('heading',{name:/^(Hizmetler|Servis Seçimi)$/})})
  const providers = async () => {
    await nextIn('Hizmetler').click()
    await group().waitFor()
  }
  const confirm = async () => {
    await nextIn('Servis Seçimi').click()
    await nextIn('Tarih ve Saat').click()
  }
  const selectAfter = text => service().locator('label').filter({ hasText: text }).locator('xpath=following::select[1]')
  const typeSelect = () => selectAfter('Hizmet Türü')
  const subSelect = () => selectAfter('Hizmet Seçin')
  const citySelect = () => selectAfter(/^Şehir/)
  const options = async () => (await subSelect().locator('option').allTextContents()).map(text => text.trim())
  const group = () => service().getByRole('group', { name: 'Servisler', exact: true })
  const listedNames = async () => sorted((await group().locator('span.font-semibold').allTextContents()).map(text => text.trim()))
  const loader = () => service().getByText('Servisler yükleniyor...')
  // The answer to the first search issued since `start` that satisfies `pick`, waited until the loader is gone.
  const answer = async (start, pick, label) => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      const entry = searchLog.slice(start).find(pick)
      if (entry) {
        await loader().waitFor({ state: 'detached' }).catch(() => {})
        return entry
      }
      await page.waitForTimeout(50)
    }
    assert.fail(label + ': no search answer ' + JSON.stringify(searchLog.slice(start)))
  }
  // Waits until every search finished and the loader stayed away for 300 ms.
  const settle = async label => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      if (finished >= searches.length && (await loader().count()) === 0) {
        await page.waitForTimeout(300)
        if (finished >= searches.length && (await loader().count()) === 0) return
      }
      await page.waitForTimeout(50)
    }
    assert.fail(label + ': the searches did not settle ' + JSON.stringify(searchLog.slice(-3)))
  }
  // Opens /randevu signed-in, passes the vehicle step and lands on "Hizmetler". The page opens on the
  // default type "car_wash" (page.tsx:326), so the opening search is the signed-in car-wash list without a
  // city (wash=1, page.tsx:926-928); it must settle before the scenario's own searches are counted.
  const reachService = async () => {
    await page.goto(origin + '/randevu', { waitUntil: 'domcontentloaded' })
    await card('Kayıtlı Araçlarınız').waitFor()
    await page.getByText('Ford Focus', { exact: true }).waitFor()
    await nextIn('Kayıtlı Araçlarınız').click()
    await service().waitFor()
    await card('Kayıtlı Araçlarınız').waitFor({ state: 'detached' })
    const opening = await answer(0, entry => entry.params.wash === '1' && !('city' in entry.params), 'opening car-wash search')
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'the service step opens on the default type "Oto Yıkama" (page.tsx:326), never blank')
    await service().getByText('Bu türde kategori bulunamadı.').waitFor()
    assert.equal(await nextIn('Hizmetler').isDisabled(), true, 'Devam Et is disabled before a category is chosen')
    assert.deepEqual(opening.ids, WASH_PROVIDERS, 'the opening car-wash search lists the fixture wash businesses ' + JSON.stringify(opening.ids))
    assert.equal(await service().locator('div', { hasText: /^Önce şehir seçin$/ }).count(), 0, 'car wash searches every city: no "Önce şehir seçin" status under the default type (the district option may carry the words)')
    await settle('opening car-wash search')
    return searches.length
  }
  // Picks the type, then the city (the automatic search), then the names in order.
  const choose = async (start, type, names) => {
    await typeSelect().selectOption(type)
    assert.equal(await typeSelect().inputValue(), type)
    await subSelect().waitFor()
    await citySelect().selectOption(CITY)
    const automatic = await answer(start, entry => entry.params.city === CITY, type + ': automatic search')
    assert.equal(await group().count(),0,'the list waits for the provider step')
    for (const name of names) await subSelect().selectOption({ label: name })
    return automatic
  }
  const report = {}
  try {
    // ---- B: 3144 under Oto Yol Yardım -> automatic search, narrowed choice, "Devam Et" lands on the confirmation ----
    const postsAtStart = appointmentPosts.length
    const bStart = await reachService()
    await typeSelect().selectOption('roadside')
    assert.equal(await typeSelect().inputValue(), 'roadside', 'B: the type drop-down holds "Oto Yol Yardım"')
    await subSelect().waitFor()
    const offered = await options()
    assert.deepEqual(offered, ['Hizmet seçin (birden fazla seçilebilir)', TOW.name, TYRE.name], 'B: under Oto Yol Yardım the drop-down offers the live null category 3144 and the typed roadside one, never the null Oto Servis one ' + JSON.stringify(offered))
    // page.tsx:2433-2436: outside car wash and without a city the list area is a div with this text (the
    // district drop-down's blank option carries the same words, 2394 — not the status).
    const waitCity = service().locator('div', { hasText: /^Önce şehir seçin$/ })
    await waitCity.waitFor()
    assert.equal(await waitCity.count(), 1, 'B: exactly one "Önce şehir seçin" status in the list area')
    assert.equal(searches.length, bStart, 'B: outside car wash nothing is searched before a city')
    assert.equal(await nextIn('Hizmetler').isDisabled(), true, 'B: Devam Et stays disabled without a city and a category')
    await shot('B-1-type')

    await citySelect().selectOption(CITY)
    const cityAnswer = await answer(bStart, entry => entry.params.city === CITY, 'B: city')
    assert.equal(cityAnswer.params.categoryType, 'roadside', 'B: the automatic search names the main type ' + JSON.stringify(cityAnswer.params))
    assert.ok(!('categories' in cityAnswer.params) || cityAnswer.params.categories === [TOW.name, TYRE.name].join(','), 'B: the automatic names list is every roadside category, 3144 included ' + JSON.stringify(cityAnswer.params))
    assert.equal(cityAnswer.status, 200)
    assert.deepEqual(cityAnswer.ids, [941, 942], 'B: the automatic search lists the tow and tyre providers of the city, never the Oto Servis one or the other city ' + JSON.stringify(cityAnswer.ids))
    assert.equal(await group().count(),0,'business selection is separate')
    assert.equal(await waitCity.count(), 0, 'B: with the city the "Önce şehir seçin" status is gone')
    const cityListed = cityAnswer.ids
    assert.deepEqual(cityListed,[941,942])
    assert.equal(await nextIn('Hizmetler').isDisabled(), true, 'B: Devam Et stays disabled without a category')
    await shot('B-2-city')

    await subSelect().selectOption({ label: TOW.name })
    await service().getByRole('button', { name: TOW.name + ' hizmetini kaldır' }).waitFor()
    const afterChoice = await options()
    assert.deepEqual(afterChoice, ['1 hizmet seçildi — ekle...', TYRE.name], 'B: the chosen category leaves the drop-down and the blank option counts it ' + JSON.stringify(afterChoice))
    const chosenAnswer = await answer(bStart, entry => entry.params.city === CITY && narrowedTo(entry.params, TOW.name), 'B: chosen')
    assert.equal(chosenAnswer.params.categoryType, 'roadside', 'B: the chosen search keeps the main type ' + JSON.stringify(chosenAnswer.params))
    assert.ok('selected' in chosenAnswer.params && namesExactly(chosenAnswer.params.selected, [TOW.name]) && !('categories' in chosenAnswer.params), 'B: the explicit choice is sent as selected=<3144> with the type, never the automatic list ' + JSON.stringify(chosenAnswer.params))
    assert.equal(chosenAnswer.status, 200)
    assert.deepEqual(chosenAnswer.ids, [941], 'B: the chosen search lists exactly the 3144 provider of the city ' + JSON.stringify(chosenAnswer.ids))
    await providers()
    assert.equal(await service().getByText('Güney Destek', { exact: true }).count(),0)
    const chosenListed = await listedNames()
    assert.deepEqual(chosenListed, ['Kuzey Çekici'], 'B: the list narrows to the tow provider ' + JSON.stringify(chosenListed))
    assert.equal(await service().getByText('Marmara Oto Merkez', { exact: true }).count(), 0, 'B: the Oto Servis provider of the city is never listed')
    assert.equal(await nextIn('Servis Seçimi').isDisabled(),false)
    await shot('B-3-chosen')

    await confirm()
    await page.getByRole('heading', { name: 'Randevu Onayı' }).waitFor()
    await shot('B-4-confirm')
    assert.equal(await page.getByRole('button', { name: 'Randevu Oluştur', exact: true }).count(), 1, 'B: the confirm step is the end of B; nothing is submitted')
    assert.deepEqual(pageWrites, [], 'B: the booking flow wrote nothing')
    assert.equal(appointmentPosts.length, postsAtStart, 'B: no appointment reached the fixture Strapi')
    assert.deepEqual(dialogs, [], 'B: no confirm dialog appeared')
    report.B = {
      offered,
      city: { request: cityAnswer.params, ids: cityAnswer.ids, listed: cityListed },
      chosen: { request: chosenAnswer.params, ids: chosenAnswer.ids, listed: chosenListed, options: afterChoice },
      searches: searches.slice(bStart),
      landed: 'Randevu Onayı',
    }
    console.log(width, 'B: "Oto Yol Yardım" drop-down ' + JSON.stringify(offered.slice(1)) + ' | city -> ' + JSON.stringify(cityAnswer.params) + ' -> ' + cityAnswer.ids.join() + ' listed ' + JSON.stringify(cityListed) + ' | 3144 chosen -> ' + JSON.stringify(chosenAnswer.params) + ' -> ' + chosenAnswer.ids.join() + ' listed ' + JSON.stringify(chosenListed) + ' | Devam Et disabled before type/city/category, enabled after -> ' + report.B.landed + ' | writes ' + pageWrites.length)

    // ---- C: Motor Bakım under Oto Servis -> the wash business carrying the name never shows ----
    const cStart = await reachService()
    const cAutomatic = await choose(cStart, 'industrial', [])
    const cOffered = (await options()).slice(1)
    assert.deepEqual(cOffered, [OIL.name, MOTOR.name], 'C: under Oto Servis the drop-down offers the null Oto Servis category and Motor Bakım, never the roadside or wash ones ' + JSON.stringify(cOffered))
    assert.equal(cAutomatic.params.categoryType, 'industrial', 'C: the automatic search names the main type ' + JSON.stringify(cAutomatic.params))
    assert.deepEqual(cAutomatic.ids, [943, 961, 985], 'C: the typed Oto Servis search keeps the wash business carrying "Motor Bakım" out ' + JSON.stringify(cAutomatic.ids))
    const cAutomaticListed = cAutomatic.ids
    assert.equal(await group().count(),0,'no premature list')
    await shot('C-1-type')
    await subSelect().selectOption({ label: MOTOR.name })
    const narrowed = await answer(cStart, entry => entry.params.city === CITY && narrowedTo(entry.params, MOTOR.name), 'C: Motor Bakım')
    assert.equal(narrowed.params.categoryType, 'industrial', 'C: the narrowed search keeps the main type ' + JSON.stringify(narrowed.params))
    assert.ok('selected' in narrowed.params && namesExactly(narrowed.params.selected, [MOTOR.name]) && !('categories' in narrowed.params), 'C: the choice is sent as selected=<Motor Bakım> with the type, never the automatic list ' + JSON.stringify(narrowed.params))
    assert.deepEqual(narrowed.ids, [985], 'C: Motor Bakım ∩ Oto Servis lists the industrial provider only; the wash provider carrying the same name never shows ' + JSON.stringify(narrowed.ids))
    await providers()
    await service().getByText('Usta Motor Servisi', { exact: true }).waitFor()
    const cListed = await listedNames()
    assert.deepEqual(cListed, ['Usta Motor Servisi'], 'C: the list narrows to the industrial provider ' + JSON.stringify(cListed))
    assert.equal(await service().getByText('Parlak Yıkama Motor Bakım', { exact: true }).count(), 0, 'C: the wash provider is never listed')
    assert.equal(await nextIn('Servis Seçimi').isDisabled(),false)
    await shot('C-2-motor')
    assert.deepEqual(pageWrites, [], 'C: nothing was written')
    report.C = { offered: cOffered, automatic: { request: cAutomatic.params, ids: cAutomatic.ids, listed: cAutomaticListed }, narrowed: { request: narrowed.params, ids: narrowed.ids, listed: cListed } }
    console.log(width, 'C: Oto Servis drop-down ' + JSON.stringify(cOffered) + ' | automatic -> ' + JSON.stringify(cAutomatic.params) + ' -> ' + cAutomatic.ids.join() + ' | Motor Bakım -> ' + JSON.stringify(narrowed.params) + ' -> ' + narrowed.ids.join() + ' listed ' + JSON.stringify(cListed) + ' | wash provider never listed')

    // ---- S: two roadside services + a customer note, "Randevu Oluştur" -> one appointment POST to the loopback Strapi ----
    const sStart = await reachService()
    await choose(sStart, 'roadside', [TOW.name, TYRE.name])
    const districtSelect = service().locator('select:has(option:text-is("Çorlu"))')
    await districtSelect.selectOption({ label: DISTRICT })
    assert.equal(await districtSelect.inputValue(), DISTRICT)
    await settle('S: two services')
    const multi = searchLog.filter(entry => entry.params.city === CITY).at(-1)
    assert.equal(multi.params.categoryType, 'roadside', 'S: every non-wash search names the main type ' + JSON.stringify(multi.params))
    assert.ok('selected' in multi.params && namesExactly(multi.params.selected, [TOW.name, TYRE.name]) && !('categories' in multi.params), 'S: the two chosen names are sent as selected=<both> with the type ' + JSON.stringify(multi.params))
    assert.ok(multi.ids.length >= 1 && multi.ids.every(id => [941, 942].includes(id)), 'S: the two-service search stays within the chosen names of the city ' + JSON.stringify(multi.ids))
    assert.equal(await service().locator('button[aria-label$="hizmetini kaldır"]').count(), 2, 'S: both services are chosen')
    assert.equal(await nextIn('Hizmetler').isDisabled(), false, 'S: Devam Et is enabled')
    await shot('S-1-two-services')
    await providers()
    await confirm()
    await page.getByRole('heading', { name: 'Randevu Onayı' }).waitFor()
    await page.getByPlaceholder('Aracınızdaki sorunu detaylı açıklayabilirsiniz...').fill(CUSTOMER_NOTE)
    const contract = page.getByRole('checkbox', { name: /mesafeli hizmet sözleşmesini kabul ediyorum/ })
    if (await contract.count()) await contract.check()
    await shot('S-2-confirm')
    const before = appointmentPosts.length
    assert.equal(before, postsAtStart, 'No appointment was created before confirmation')
    await page.getByRole('button', { name: 'Randevu Oluştur', exact: true }).click()
    await page.getByRole('heading', { name: 'Randevunuz Alındı!' }).waitFor()
    await shot('S-3-done')
    assert.equal(appointmentPosts.length, before + 1, 'S: exactly one appointment reached the loopback Strapi')
    const talep = tales.at(-1)
    assert.equal(talep.wash, false, 'S: the request is not a car wash booking')
    assert.deepEqual(talep.categories, [TOW.name, TYRE.name], 'S: the page posts the chosen names as an array in selection order ' + JSON.stringify(talep.categories))
    assert.equal(talep.categoryType, 'roadside', 'S: the submit names the main type (page.tsx:1422) ' + JSON.stringify({ categoryType: talep.categoryType }))
    assert.equal(talep.notes, CUSTOMER_NOTE, 'S: the page forwards the customer note')
    assert.equal(talep.city, CITY, 'S: the submit names the city')
    assert.equal(talep.district, DISTRICT, 'S: the submit names the selected district')
    const data = appointmentPosts.at(-1).data
    assert.equal(Number(data.category), TOW.id, 'S: the appointment carries the primary category id (3144), never a joined name or null -> ' + JSON.stringify(data.category))
    assert.equal(data.status, 'Beklemede', 'S: the appointment is created pending ' + JSON.stringify(data.status))
    assert.equal(data.note, CITY + ' / ' + DISTRICT + ' | Kategoriler: ' + [TOW.name, TYRE.name].join(', '), 'S: the note is the location plus every chosen name in selection order (route.ts:341-344) -> ' + JSON.stringify(data.note))
    assert.ok(data.faultDescription === CUSTOMER_NOTE || String(data.note).includes(CUSTOMER_NOTE), 'S: the customer note is preserved -> ' + JSON.stringify({ note: data.note, faultDescription: data.faultDescription }))
    assert.equal(data.faultDescription, CUSTOMER_NOTE, 'S: the customer note lands in faultDescription (route.ts:345)')
    assert.equal(Number(data.user), USER.id)
    assert.equal(Number(data.vehicle), VEHICLE.id)
    assert.ok(data.service == null, 'S: a request without a business carries no service -> ' + JSON.stringify(data.service))
    assert.ok(data.selected_services == null, 'S: selected_services is a car wash field only -> ' + JSON.stringify(data.selected_services))
    assert.deepEqual(writes, [], 'S: nothing else was written to the fixture Strapi ' + JSON.stringify(writes))
    assert.deepEqual([...pageWrites].sort(), ['POST /api/notifications/sms', 'POST /api/notifications/whatsapp', 'POST /api/randevu-talebi'], 'S: the page posted the booking and its two notifications, nothing else ' + JSON.stringify(pageWrites))
    assert.deepEqual(remote, [], 'S: no request left the loopback ' + JSON.stringify(remote))
    assert.deepEqual(dialogs, [], 'S: no confirm dialog appeared')
    report.S = { search: { request: multi.params, ids: multi.ids }, posted: talep, appointment: data, pageWrites, landed: 'Randevunuz Alındı!' }
    console.log(width, 'S: two services -> ' + JSON.stringify(multi.params) + ' -> ' + multi.ids.join() + ' | posted categories ' + JSON.stringify(talep.categories) + ' | appointment category ' + JSON.stringify(data.category) + ' note ' + JSON.stringify(data.note) + ' faultDescription ' + JSON.stringify(data.faultDescription) + ' | posts ' + JSON.stringify([...pageWrites].sort()) + ' -> ' + report.S.landed)

    assert.deepEqual(serverErrors, [], 'no 5xx')
    assert.deepEqual(errors, [], 'page errors')
    assert.equal(finished, searches.length, 'every search finished')
    fs.writeFileSync(path.join(out, `booking-category-${width}.json`), JSON.stringify({ width, ...report, searchLog, serverErrors, errors, strapiPaths: [...new Set(strapi.map(entry => entry.method + ' ' + entry.path))] }, null, 2))
  } catch (error) {
    fs.writeFileSync(path.join(out, `booking-category-${width}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('booking-category', width, { url: page.url(), searches, searchLog: searchLog.slice(-6), serverErrors, pageWrites, appointmentPosts, remote, strapiPaths: [...new Set(strapi.map(entry => entry.method + ' ' + entry.path))] })
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module) {
  ;(async () => {
    const { chromium } = require('playwright')
    const listen = server =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
      })
    // Nothing may leave this process: every outbound fetch to another host is refused and recorded (the live
    // credentials were already blanked by scripts/_env.cjs, before Next loaded .env.local).
    const loopbackFetch = global.fetch
    global.fetch = async (input, init) => {
      const target = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
      if (target.hostname !== '127.0.0.1') {
        remote.push(target.href)
        throw new Error('loopback-only harness refused ' + target.href)
      }
      return loopbackFetch(input, init)
    }
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
    process.env.NODE_ENV = 'production'
    const app = require('next')({ dev: false, hostname: '127.0.0.1' })
    const server = http.createServer(app.getRequestHandler())
    let browser
    try {
      await app.prepare()
      const origin = await listen(server)
      // The first fetch of the process blocks its event loop (2s idle, 14s measured on a slowed one), and the fixture Strapi
      // lives in this same process: taken here, so it does not run out the 15s limit of the route's own first request.
      await (await loopbackFetch(process.env.STRAPI_API_URL + '/app-config')).text()
      strapi.length = 0
      const api = await apiChecks(origin)
      fs.writeFileSync(path.join(out, 'api.json'), JSON.stringify(api, null, 2))
      console.log('A: API car_wash ' + api.carWash.join() + ' | industrial ' + api.industrial.join() + ' | roadside ' + api.roadside.join() + ' | wash=1 ' + api.wash.ids.join() + ' from ' + api.wash.from + ' | unknown vehicle type ' + api.washUnknownType + ' | booking ' + JSON.stringify(api.booking) + ' | Motor Bakım typed ' + api.motorBakim.typed.join() + ' name-only ' + api.motorBakim.nameOnly.join() + ' | selected ' + JSON.stringify(api.selected))
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
      for (const width of [390, 1366]) await module.exports(browser, origin, width)
      assert.deepEqual(remote, [], 'no request left the loopback ' + JSON.stringify(remote))
    } finally {
      if (browser) await browser.close()
      server.close()
      server.closeAllConnections()
      mock.close()
      mock.closeAllConnections()
      await app.close().catch(() => {})
    }
  })().then(
    () => process.exit(0),
    error => {
      console.error(error)
      process.exit(1)
    },
  )
}
