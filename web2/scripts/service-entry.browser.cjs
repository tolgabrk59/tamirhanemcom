// Loopback-only probe of the service-type entry of /servis-ara and /randevu against the shared service
// flags (same harness as scripts/industrial-search.browser.cjs: exported runServiceEntry(browser, origin,
// width); `node scripts/service-entry.browser.cjs` boots the existing production build and the mock on
// 127.0.0.1 only and never builds, installs or touches a remote system).
//
// Why: both pages listed every CATEGORY_TYPES row (servis-ara/page.tsx, randevu/page.tsx) whatever the
// remote-configs feature_flags said, so a closed or unverified service could still be chosen and searched.
// Both now read the flags through components/ServiceMode useServiceMode (/api/mobil?path=service-flags,
// api/mobil/route.ts:152-165): the type selector offers the enabled modes only, a typed link to a closed
// mode is emptied with a notice and never searched, and during a config outage (the row carries no flags,
// the route answers 503) only the wash entry stays usable.
//
// Scenarios (each width a fresh guest context; nothing is written anywhere, the booking page is left
// before any submit):
//   ON: every flag enabled. /servis-ara offers "Ana Kategori" + the five types, /randevu "Hizmet türü
//     seçin" + the five; the bare pages keep their wash default.
//   OFF: roadside closed. /servis-ara?tip=roadside empties the type, shows "Bu hizmet şu anda açık
//     değil." and sends no typed search; the selector lacks Oto Yol Yardım; choosing it is impossible, the
//     search stays wash. /randevu lacks the row too and "Oto Yol Yardım" cannot be picked.
//   ALL: every flag closed. The /servis-ara selector is empty, says "Şu anda açık hizmet yok." and sends no
//     search. D1 (lib/serviceMode bookableModes): the wash flag closes /hizmet-sec only, so /randevu still
//     offers and lists Oto Yıkama, and nothing else.
//   OUT: the row carries no flags (503). Only Oto Yıkama is offered on both pages and the wash default is
//     kept; no other type is listed or searched.
//   DELAY: the flags answer late (their request is held). Until they arrive /servis-ara sends no provider
//     request; /randevu lists wash only (D1) and a link for another type waits; once they arrive the closed
//     typed link shows its notice with still no search.
//   PENDING: a detail page opened for a non-wash type waits for the flags with a disabled "Yükleniyor…";
//     it never offers a wash booking in the meantime.
//   WASH-OFF / INDUSTRIAL-OFF / WASH-ON: the wash flag never closes the detail page, the other flags do.
// runDetailAcceptance (390, 820, 1366): the layout, tabs, booking bar, error states, reviews and the switch
// between two businesses of /servis-ara/[id].

const assert = require('node:assert/strict')
const { GUEST, isGuestLogin } = require('./_guest-session.cjs')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'service-entry')
const JWT = ['fixture', 'entry', 'jwt'].join('-')
const USER = { id: 72, username: 'Müşteri', email: 'musteri@fixture.invalid', phone: '5550100', services: [] }
const VEHICLE = { id: 7, attributes: { brand: 'Ford', model: 'Focus', plate: 'TEST', year: 2021, fuelType: 'Benzin', vehicle_type: 'otomobil' } }
const CITY = 'Tekirdağ'
const DISTRICT = 'Çorlu'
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
// MIXED-E: service_type 'all' (api/services/search route.ts:249-252, mobile serviceTypeFilter parity)
// is matched by every main type and reported with serviceTypes in SERVICE_TYPES order (:240, :443),
// car_wash first, so its booking tip is wash unless the visitor's selected industrial tip is kept. Its
// name and categories hold none of the other scenarios' query words, so it never enters their answers.
const MULTI = { id: 987, name: 'Çorlu Sanayi Bakım', type: 'all', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT }
// MIXED-G: an explicitly industrial provider that also carries a wash price list (contradictory data). The
// detail API (api/services/[id]/route.ts:95 serviceMainTypes over the flattened row) keeps the explicit
// type: attributes.serviceTypes is ['industrial'], never car_wash from the price list.
const CONTRA = { id: 988, name: 'Demir Sanayi Servis', type: 'industrial', categories: [MOTOR], pricing: true, city: CITY, district: DISTRICT, location: DISTRICT }
// WASH-OFF / WASH-ON: the wash provider whose name carries an industrial category, probed through a stale
// ?hizmet=dis_yikama link while its mode is closed in the flags, then open (the control). D1: the detail page keeps the wash choices, price list, campaigns and wash key in both states; only the provider's own type gates.
const WASH_MIXED = { id: 986, name: 'Parlak Yıkama Motor Bakım', type: 'car_wash', categories: [MOTOR, WASH], pricing: true, city: CITY, district: DISTRICT, location: DISTRICT }
// WASH-OFF / WASH-ON campaigns: the wash-home-campaigns/grouped rounds (oto-yikama HomeCards RoundData) as
// lib/serviceAvailability campaignsForService reads them (round.campaigns whose service.data.id is the
// page's). 'discount' is eligible for every context; applicable_car_wash_services lets the detail page
// price the offer. Empty by default, so no other scenario ever sees a campaign.
const CAMPAIGN_WASH = { id: 501, title: 'Dış yıkamada %10', description: 'Otomobil dış yıkama indirimi', campaign_type: 'discount', discount_type: 'percentage', discount_value: 10, applicable_car_wash_services: ['dis_yikama'], end_date: null, service: { data: { id: WASH_MIXED.id } } }
const CAMPAIGN_CONTRA = { ...CAMPAIGN_WASH, id: 502, title: 'Sanayi dış yıkamada %10', service: { data: { id: CONTRA.id } } }
const CAMPAIGN_ROUNDS = [{ id: '1', type: 'discount', label: 'Bu hafta', subtitle: '', campaignCount: 2, campaigns: [CAMPAIGN_WASH, CAMPAIGN_CONTRA] }]
const BUSINESSES = [
  { id: 941, name: 'Kuzey Çekici', type: null, categories: [TOW], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 942, name: 'Güney Destek', type: 'roadside', categories: [TYRE], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 943, name: 'Marmara Oto Merkez', type: null, categories: [OIL], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 951, name: 'Köpük Merkez', type: null, categories: [], pricing: true, city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş' },
  { id: 961, name: 'Sanayi Ustası', type: 'industrial', categories: [OIL], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 980, name: 'Kadıköy Test Yıkama', type: 'car_wash', categories: [WASH], pricing: true, city: 'İstanbul', district: 'Kadıköy', location: 'Kadıköy' },
  { id: 981, name: 'Parlak Yıkama', type: 'car_wash', categories: [WASH], pricing: true, city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş' },
  { id: 985, name: 'Usta Motor Servisi', type: 'industrial', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT },
  WASH_MIXED,
  MULTI,
  CONTRA,
]
// The two businesses of runDetailAcceptance: one with everything the page can show, one with little.
const DAY = { open: '09:00:00.000', close: '19:00:00.000', closed: false }
const RICH = { id: 990, name: 'Akdeniz Yıkama Merkezi', type: 'car_wash', categories: [WASH], pricing: true, city: CITY, district: DISTRICT, location: DISTRICT, extra: {
  description: 'Akdeniz açıklama metni.', is_open_24_7: false,
  working_hours: { monday: DAY, tuesday: DAY, wednesday: DAY, thursday: DAY, friday: DAY, saturday: DAY, sunday: { open: null, close: null, closed: true } },
  success_rate: 96, avg_response_time_minutes: 12, unique_customer_count: 240, experience_years: 8,
  has_wifi: true, has_parking: true, has_tea_coffee: true, has_waiting_room: true,
  gallery: { data: [1, 2, 3, 4].map(n => ({ id: n, attributes: { url: '/uploads/fixture-' + n + '.jpg' } })) },
} }
const PLAIN = { id: 991, name: 'Bozkır Yıkama', type: 'car_wash', categories: [WASH], city: CITY, district: DISTRICT, location: DISTRICT }
// One reviewer with a name, one whose name is only the username the backend filled in, and no text.
const RATINGS = { [RICH.id]: [
  { id: 32, attributes: { value: 4, comment: null, createdAt: '2026-05-02T10:00:00.000Z', user: { data: { id: 802, attributes: { username: 'gizli-kullanici-2', name: 'gizli-kullanici-2', email: 'iki@fixture.invalid' } } } } },
  { id: 31, attributes: { value: 5, comment: 'Akdeniz yorumu: çok temiz.', createdAt: '2026-05-01T10:00:00.000Z', user: { data: { id: 801, attributes: { username: 'gizli-kullanici-1', name: 'Ayşe', surname: 'Yılmaz', email: 'bir@fixture.invalid' } } } } },
] }
// Strapi v4 rows as api/services/search reads them.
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
    rating: business.rating ?? 4 + (business.id % 10) / 10,
    ratingCount: 12,
    is_open_24_7: true,
    available: true,
    phone: '5550100',
    supported_vehicles: { brands: [{ brand: 'Ford' }] },
    categories: { data: business.categories.map(c => ({ id: c.id, attributes: { name: c.name } })) },
    ...(business.pricing ? { car_wash_pricing: PRICING } : {}),
    ...(business.extra || {}),
  },
})
const SERVICES = BUSINESSES.map(row)
// SIXTH: one query ("Filo") answered by six businesses; the five best rated are roadside (closed in that
// scenario), the sixth and worst rated is industrial (open). Strapi serves the list sorted by rating
// (route.ts:314 sort=rating:desc), so an unfiltered slice(0, 5) never reaches the open one.
const SIXTH = [
  { id: 701, name: 'Filo Çekici Bir', type: 'roadside', categories: [TYRE], city: CITY, district: DISTRICT, location: DISTRICT, rating: 4.9 },
  { id: 702, name: 'Filo Çekici İki', type: 'roadside', categories: [TOW], city: CITY, district: DISTRICT, location: DISTRICT, rating: 4.8 },
  { id: 703, name: 'Filo Çekici Üç', type: 'roadside', categories: [TYRE], city: 'Ankara', district: 'Çankaya', location: 'Çankaya', rating: 4.7 },
  { id: 704, name: 'Filo Çekici Dört', type: 'roadside', categories: [TOW], city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş', rating: 4.6 },
  { id: 705, name: 'Filo Çekici Beş', type: 'roadside', categories: [TYRE], city: 'İzmir', district: 'Konak', location: 'Konak', rating: 4.5 },
  { id: 706, name: 'Filo Servis Sanayi', type: 'industrial', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT, rating: 4.1 },
]
const SIXTH_SERVICES = SIXTH.map(row)
const WASH_PROVIDERS = BUSINESSES.filter(business => business.type === 'car_wash' || (business.pricing && business.type === null)).map(business => business.id)
const MODES = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all']
const flagsWith = closed => ({ service_types: Object.fromEntries(MODES.map(key => [key, { enabled: !closed.includes(key) }])) })
const FLAGS_ON = flagsWith([])
// What the mock Strapi serves now; every scenario sets the state it needs before it opens a page.
const fixture = { flags: FLAGS_ON, flagDelay: 0, services: SERVICES, rounds: [], failDetail: 0 }
const remote = []
const writes = []
// Every business detail request that reached the mock Strapi, with the credential it carried (null: none).
const detailReads = []
const mock = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const { pathname } = url
  const reply = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
if (pathname === '/api/guest-auth/login') return reply(GUEST) // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still counted
  if (req.method !== 'GET') {
    writes.push(req.method + ' ' + pathname)
    return reply({ message: 'read-only fixture' }, 405)
  }
  // Strapi answers /api/services sorted by rating (the route asks sort=rating:desc, route.ts:314).
  if (pathname === '/api/services' || pathname === '/api/services/car-wash') {
    const byRating = [...fixture.services].sort((a, b) => (b.attributes.rating || 0) - (a.attributes.rating || 0))
    return reply({ data: url.searchParams.get('sort') === 'rating:desc' ? byRating : fixture.services })
  }
  // The business detail the booking page reads for a /randevu?serviceId= link (randevu/page.tsx:655
  // wants data.attributes.location; :1214 wants the bare record): one row from the current fixture, its
  // location written as "<district> / <city>" so the page's city split (:658, :1223) finds the province.
  const detailId = Number(pathname.match(/^\/api\/services\/(\d+)$/)?.[1])
  if (detailId) {
    detailReads.push({ id: detailId, authorization: req.headers.authorization ?? null })
    if (fixture.failDetail === detailId) return reply({ message: 'fixture failure' }, 500)
    const found = fixture.services.find(item => item.id === detailId)
    if (!found) return reply({ message: 'not found' }, 404)
    return reply({ data: { ...found, attributes: { ...found.attributes, location: found.attributes.district + ' / ' + found.attributes.city } } })
  }
  // The detail page (/servis-ara/[id]) reads the business's reviews, the rating summary, its appointment
  // schedule and the ask-question / offer side paths: empty pages, so no campaign, review or busy slot
  // interferes with the booking routes.
  if (/^\/api\/services\/\d+\/(reviews|appointments|questions|schedule)$/.test(pathname)) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
  if (/^\/api\/saat-kapatmalari\/servis\/\d+$/.test(pathname)) return reply({ data: [] })
  if (pathname === '/api/services/summary') return reply({ data: [] })
  if (pathname === '/api/categories') {
    const wanted = url.searchParams.get('filters[name][$eq]')
    const wantedIn = [...url.searchParams.entries()].filter(([key]) => key.startsWith('filters[name][$in]')).map(([, value]) => value)
    const rows = CATEGORIES.filter(c => wantedIn.length ? wantedIn.includes(c.name) : wanted === null || c.name === wanted)
    return reply({ data: rows.map(c => ({ id: c.id, attributes: { name: c.name, category_type: c.type, services: { data: [] } } })) })
  }
  if (pathname === '/api/wash-home-campaigns/grouped') return reply({ data: fixture.rounds, meta: { pagination: { page: 1, pageCount: 1, total: fixture.rounds.length } } })
  if (pathname === '/api/remote-configs') {
    if (fixture.flagDelay > 0) await new Promise(resolve => setTimeout(resolve, fixture.flagDelay))
    return reply({ data: [{ id: 1, attributes: { feature_flags: fixture.flags } }] })
  }
  if (pathname === '/api/users/me') return req.headers.authorization === 'Bearer ' + JWT ? reply(USER) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/vehicles') return req.headers.authorization === 'Bearer ' + JWT ? reply({ data: [VEHICLE] }) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/app-config') return reply({ features: { paymentMode: 'lead_gen' } })
  if (pathname === '/api/arac-dataveri/unique-brands') return reply({ data: ['FORD', 'TOYOTA'] })
  if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: false })
  if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
  if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
  const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
  if (pathname === '/api/ratings') return reply({ ...emptyPage, data: RATINGS[url.searchParams.get('filters[service][id][$eq]')] || [] })
  if (['/api/campaigns', '/api/favorites', '/api/appointments', '/api/home-page-sliders', '/api/service-discounts/active', '/api/ratings', '/api/notifications', '/api/arac-dataveris'].includes(pathname)) return reply(emptyPage)
  // The public non-wash discounts of one business (servis-ara/[id] ServiceDiscountList): none in this fixture.
  if (/^\/api\/service-discounts\/service\/\d+$/.test(pathname)) return reply(emptyPage)
  return reply({})
})

module.exports = async function runServiceEntry(browser, origin, width) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  const errors = []
  const serverErrors = []
  const summaryPath = '/api/services/summary'
  await page.route('**' + summaryPath, route => {
    assert.equal(route.request().method(), 'POST')
    return route.fulfill({json:{summary:'Yerel test özeti'}})
  })
  const pageWrites = [] // The summary is intercepted above before reaching the server.
  const campaignFetches = [] // every /api/mobil?path=wash-home-campaigns/grouped the page issued
  page.on('request', request => { const url = new URL(request.url()); if (url.pathname === '/api/mobil' && url.searchParams.get('path') === 'wash-home-campaigns/grouped') campaignFetches.push(url.search) })
  const searches = [] // params of every /api/services/search the page issued
  const searchLog = []
  let finished = 0
  const isSearch = request => new URL(request.url()).pathname === '/api/services/search'
  page.on('pageerror', e => errors.push(String(e)))
  page.on('request', request => { if (isSearch(request)) searches.push(Object.fromEntries(new URL(request.url()).searchParams)) })
page.on('request', request => { const url = new URL(request.url()); if (url.pathname !== summaryPath && url.pathname.startsWith('/api/') && request.method() !== 'GET' && !isGuestLogin(request, url)) pageWrites.push(request.method() + ' ' + url.pathname) })
  page.on('requestfinished', request => { if (isSearch(request)) finished++ })
  page.on('requestfailed', request => { if (isSearch(request)) finished++ })
  page.on('response', async response => {
    const url = new URL(response.url())
    if (isSearch(response.request())) {
      const body = await response.json().catch(() => null)
      // The page aborts a search it replaces (category names arriving late); such an answer has no body to judge.
      if (!body && (await response.finished().catch(error => error))) return
      searchLog.push({ params: Object.fromEntries(url.searchParams), status: response.status(), ids: Array.isArray(body?.data) ? body.data.map(s => s.id).sort((a, b) => a - b) : null })
    }
    if (response.status() >= 500 && url.pathname !== '/api/mobil') serverErrors.push({ path: url.pathname + url.search, status: response.status() })
  })
  page.on('dialog', async dialog => { await dialog.dismiss() })
  // Signed-in customer (th_user) so /randevu opens on the vehicle step; the intro is marked seen. The landing page is
  // for guests only (a session there is sent to /hizmet-sec), so '/' opens without one; signIn() restores it afterwards.
  const SESSION = { id: USER.id, jwt: JWT, username: USER.username, phone: USER.phone }
  await page.addInitScript(user => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    if (location.pathname === '/' && !sessionStorage.getItem('keep-session')) localStorage.removeItem('th_user')
    else localStorage.setItem('th_user', JSON.stringify(user))
  }, SESSION)
  const signIn = () => page.evaluate(user => {
    localStorage.setItem('th_user', JSON.stringify(user))
    window.dispatchEvent(new Event('th-auth'))
  }, SESSION)
  const shot = label => page.screenshot({ path: path.join(out, `service-entry-${width}-${label}.png`) })
  const card = title => page.locator('.glass-card').filter({ hasText: title })
  const nextIn = title => card(title).getByRole('button', { name: 'Devam Et', exact: true })
  const settle = async label => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      if (finished >= searches.length) {
        await page.waitForTimeout(300)
        if (finished >= searches.length) return
      }
      await page.waitForTimeout(50)
    }
    assert.fail(label + ': the searches did not settle ' + JSON.stringify(searchLog.slice(-3)))
  }
  // Waits until the page has read the flags (the service-flags answer recorded) and its searches settled.
  const flagReads = []
  const holdFlags = async () => {
    let release
    const pending = new Promise(resolve => { release = resolve })
    let held = 0
    const match = url => url.pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags'
    const requests = []
    await page.route(match, route => {
      held++
      const request = pending.then(() => route.continue())
      requests.push(request)
      return request
    })
    return async () => {
      release()
      await Promise.all(requests)
      await page.unroute(match)
      assert.ok(held > 0, 'A service-flags request reached the gate')
    }
  }
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags') flagReads.push(response.status())
  })
  const waitFlags = async (start, label) => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      if (flagReads.length > start) { await settle(label); return flagReads.slice(start) }
      await page.waitForTimeout(50)
    }
    assert.fail(label + ': the page never read the service flags')
  }
  // The service-ara main type selector (page.tsx:801-816, the form's first select). Its "Ana Kategori"
  // option is rendered only while the 'all' mode is enabled (810): during the outage the list is the open
  // wash alone. Since P19 the bare page is the nearby wash list (lib/discovery.ts listView) and the same filter
  // form opens in the "Filtreler" window without the glass-card class: the form is told by its search field.
  const araForm = () => page.locator('form:has(input[placeholder="Servis adı veya hizmet ara..."])').first()
  const araType = () => araForm().locator('select').first()
  const araOptions = async () => (await araType().locator('option').allTextContents()).map(text => text.trim())
  const araValues = async () => araType().locator('option').evaluateAll(options => options.map(option => option.value))
  // The search page prints the parked-search notice under the form (page.tsx:1159); the nearby landing prints it in its
  // list notice "Bir Hata Oluştu" (page.tsx:1097).
  const araNotice = () => page.locator('main p.text-th-fg-sub.mb-6, main h2:text-is("Bir Hata Oluştu") + p')
  const araSearch = () => araForm().locator('button[type="submit"]')
  const cards = () => page.locator('h3 a[href^="/servis-ara/"]')
  // The booking calendar of the detail page is on every width (guests too); below lg it closes the page under the tab panel. A guest who taps a slot logs in first.
  const lg = width >= 1024
  const calendarDays = () => page.locator('button[aria-label^="20"]:not([disabled])').filter({ visible: true })
  const calendarSlots = () => page.locator('button:not([disabled])', { hasText: /^\d{2}:\d{2}$/ }).filter({ visible: true })
  const pickCalendarDay = async () => {
    await page.getByRole('heading', { name: 'Randevu Takvimi', exact: true }).waitFor()
    if (await calendarDays().count() < 2) await page.getByRole('button', { name: 'Sonraki ay', exact: true }).click() // the last day of a month
    await calendarDays().nth(1).click()
  }
  const hasCalendar = async label => {
    await page.getByRole('region', { name: 'Randevu', exact: true }).waitFor()
    const title = page.getByRole('heading', { name: 'Randevu Takvimi', exact: true })
    assert.equal(await title.count(), 1, label + ': one calendar on every width')
    assert.ok(await title.isVisible(), label + ': the calendar is visible below lg too')
    assert.ok(await calendarDays().count() > 0, label + ': calendar days below lg')
  }
  const openTab = async name => {
    const tab = page.getByRole('tab', { name, exact: true })
    await tab.click()
    assert.equal(await tab.getAttribute('aria-selected'), 'true', name + ' is the selected tab')
  }
  const openAra = async (query, label) => {
    const searchStart = searches.length
    const start = flagReads.length
    await page.goto(origin + '/servis-ara' + query, { waitUntil: 'domcontentloaded' })
    // The bare page keeps its filter form in the "Filtreler" window (page.tsx filterForm(true)): opened to reach the selector.
    if (!query) {
      await page.getByRole('button', { name: 'Filtreler', exact: true }).click()
      await page.getByRole('dialog', { name: 'Filtreler', exact: true }).waitFor()
    }
    await araType().waitFor()
    await waitFlags(start, label)
    return searchStart
  }
  // Opens /servis-ara and returns as soon as the selector is there, before the flags answer (DELAY).
  const openAraEarly = async query => {
    await page.goto(origin + '/servis-ara' + query, { waitUntil: 'domcontentloaded' })
    await araType().waitFor()
    return flagReads.length
  }
  // Opens /randevu signed-in and passes the vehicle step (the type selector sits in "Hizmetler").
  const openBooking = async label => {
    const start = flagReads.length
    await page.goto(origin + '/randevu', { waitUntil: 'domcontentloaded' })
    const vehicleCard = card('Kayıtlı Araçlarınız')
    await vehicleCard.waitFor()
    await page.getByText('Ford Focus', { exact: true }).waitFor()
    await nextIn('Kayıtlı Araçlarınız').click()
    await card('Hizmetler').waitFor()
    await vehicleCard.waitFor({ state: 'detached' })
    await typeSelect().waitFor()
    await waitFlags(start, label)
  }
  // The service step's type drop-down follows its label ("Hizmet Türü *").
  const typeSelect = () => card('Hizmetler').locator('label').filter({ hasText: 'Hizmet Türü' }).locator('xpath=following::select[1]')
  const typeOptions = async () => (await typeSelect().locator('option').allTextContents()).map(text => text.trim())
  const typeValues = async () => typeSelect().locator('option').evaluateAll(options => options.map(option => option.value))
  const report = {}
  try {

    // ---- ON: every flag enabled ----
    Object.assign(fixture, { flags: FLAGS_ON, flagDelay: 0 })
    let start = await openAra('', 'ON ara')
    // Every selector reading is taken while its page is still open: the booking checks navigate away from
    // /servis-ara, so a value read afterwards is the empty list of a page that is gone.
    const onAra = await araOptions()
    const onAraValues = await araValues()
    assert.deepEqual(onAraValues, ['', 'industrial', 'car_wash', 'roadside', 'car_rental', 'insurance'], 'ON: /servis-ara offers "Ana Kategori" and the five types in order ' + JSON.stringify(onAra))
    assert.equal(await araType().inputValue(), 'car_wash', 'ON: the bare page keeps the wash default')
    await settle('ON ara')
    const onAraDefault = await araType().inputValue()
    assert.equal(onAraDefault, 'car_wash', 'ON: the wash default survives the flags')
    await openBooking('ON booking')
    const onBooking = await typeOptions()
    assert.deepEqual(await typeValues(), ['', 'industrial', 'car_wash', 'roadside', 'car_rental', 'insurance'], 'ON: /randevu offers "Hizmet türü seçin" and the five types ' + JSON.stringify(onBooking))
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'ON: the booking page keeps the wash default')
    await shot('ON')
    report.ON = { ara: onAra, araDefault: onAraDefault, booking: onBooking, bookingDefault: await typeSelect().inputValue() }
    console.log(width, 'ON: /servis-ara ' + JSON.stringify(onAra) + ' default ' + JSON.stringify(onAraDefault) + ' | /randevu ' + JSON.stringify(onBooking))

    // ---- OFF: roadside closed ----
    Object.assign(fixture, { flags: flagsWith(['roadside']), flagDelay: 0 })
    start = await openAra('?tip=roadside', 'OFF ara')
    const offValues = await araValues()
    const offOptions = await araOptions()
    assert.ok(!offValues.includes('roadside'), 'OFF: the closed Oto Yol Yardım is not offered on /servis-ara ' + JSON.stringify(offValues))
    assert.deepEqual(offValues, ['', 'industrial', 'car_wash', 'car_rental', 'insurance'], 'OFF: the other four types stay ' + JSON.stringify(offValues))
    assert.equal(await araType().inputValue(), '', 'OFF: the typed link to the closed mode is emptied to "Ana Kategori"')
    await araNotice().waitFor()
    const offNotice = (await araNotice().textContent()).trim()
    assert.equal(offNotice, 'Bu hizmet şu anda açık değil.', 'OFF: the page names the closed service ' + JSON.stringify(offNotice))
    await settle('OFF ara')
    assert.ok(searches.slice(start).every(entry => entry.categoryType !== 'roadside'), 'OFF: no typed roadside search was sent ' + JSON.stringify(searches.slice(start)))
    assert.deepEqual(searches.slice(start), [], 'OFF: nothing was searched for the closed link ' + JSON.stringify(searches.slice(start)))
    assert.equal(await araSearch().isEnabled(), true, 'OFF: the search button stays usable for the other types')
    const offAraSearches = searches.slice(start)
    await shot('OFF-ara')
    await openBooking('OFF booking')
    const offBooking = await typeValues()
    const offBookingOptions = await typeOptions()
    assert.ok(!offBooking.includes('roadside'), 'OFF: the closed Oto Yol Yardım is not offered on /randevu ' + JSON.stringify(offBooking))
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'OFF: the booking default is the open wash')
    await shot('OFF-booking')
    report.OFF = { ara: offOptions, araValues: offValues, notice: offNotice, araSearches: offAraSearches, booking: offBookingOptions, bookingDefault: await typeSelect().inputValue() }
    console.log(width, 'OFF: /servis-ara ' + JSON.stringify(offOptions) + ' notice "' + offNotice + '" searches ' + JSON.stringify(offAraSearches) + ' | /randevu ' + JSON.stringify(offBookingOptions))

    // ---- ALL: every flag closed ----
    Object.assign(fixture, { flags: flagsWith(MODES), flagDelay: 0 })
    // Since P19 the bare /servis-ara is the nearby wash landing, where wash stays bookable whatever its flag says
    // (lib/serviceMode.ts bookableModes, D1: the car_wash flag closes only /hizmet-sec; page.tsx:391-392 keeps the wash
    // default there). "Nothing is open" is the answer of the search view, opened by the "Ana Kategori" link (tip=all),
    // which needs the all mode itself (page.tsx:402). The landing is checked right after, with its own claim.
    start = await openAra('?tip=all', 'ALL ara')
    const allAraValues = await araValues()
    const allAra = await araOptions()
    assert.deepEqual(allAraValues, [], 'ALL: no service or all option is available ' + JSON.stringify(allAra))
    assert.equal(await araType().inputValue(), '', 'ALL: the wash default is dropped when wash is closed')
    await araNotice().waitFor()
    const allNotice = (await araNotice().textContent()).trim()
    assert.equal(allNotice, 'Şu anda açık hizmet yok.', 'ALL: the page names that nothing is open ' + JSON.stringify(allNotice))
    await settle('ALL ara')
    assert.deepEqual(searches.slice(start), [], 'ALL: nothing was searched ' + JSON.stringify(searches.slice(start)))
    await shot('ALL-ara')
    const allAraSearches = searches.slice(start)
    const landingStart = await openAra('', 'ALL landing')
    const landingValues = await araValues()
    assert.deepEqual(landingValues, ['car_wash'], 'ALL landing: the nearby list offers the wash alone ' + JSON.stringify(await araOptions()))
    assert.equal(await araType().inputValue(), 'car_wash', 'ALL landing: the wash stays the default')
    assert.equal(await page.getByRole('heading', { name: 'Bir Hata Oluştu', exact: true }).count(), 0, 'ALL landing: no "nothing is open" notice while the wash is offered')
    await settle('ALL landing')
    const landingSearches = searches.slice(landingStart)
    assert.ok(landingSearches.length > 0 && landingSearches.every(entry => entry.categoryType === 'car_wash' || !('categoryType' in entry)), 'ALL landing: only the wash search ran ' + JSON.stringify(landingSearches))
    await shot('ALL-landing')
    start = searches.length
    await openBooking('ALL booking')
    const allBookingValues = await typeValues()
    const allBooking = await typeOptions()
    assert.deepEqual(allBookingValues, ['', 'car_wash'], 'ALL: /randevu still offers the wash and nothing else (D1) ' + JSON.stringify(allBooking))
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'ALL: the wash stays the booking default (D1)')
    assert.equal(await page.getByText('Önce hizmet türü seçin').count(), 0, 'ALL: a type is chosen, so the page does not ask for one')
    assert.equal(await nextIn('Hizmetler').isDisabled(), true, 'ALL: Devam Et stays disabled until a business and a service are chosen')
    const allBookingSearches = searches.slice(start)
    assert.ok(allBookingSearches.length > 0 && allBookingSearches.every(entry => entry.wash === '1' && !('categoryType' in entry)), 'ALL: the booking page lists wash only ' + JSON.stringify(allBookingSearches))
    await shot('ALL-booking')
    report.ALL = { ara: allAra, notice: allNotice, araSearches: allAraSearches, landing: landingValues, landingSearches, booking: allBooking, bookingSearches: allBookingSearches, bookingDefault: await typeSelect().inputValue(), devamDisabled: true }
    console.log(width, 'ALL: /servis-ara?tip=all ' + JSON.stringify(allAra) + ' notice "' + allNotice + '" searches ' + JSON.stringify(allAraSearches) + ' | landing ' + JSON.stringify(landingValues) + ' searches ' + JSON.stringify(landingSearches) + ' | /randevu ' + JSON.stringify(allBooking))

    // ---- OUT: the row carries no flags (503): wash only ----
    Object.assign(fixture, { flags: null, flagDelay: 0 })
    start = await openAra('', 'OUT ara')
    const outAraValues = await araValues()
    const outAra = await araOptions()
    assert.deepEqual(outAraValues, ['car_wash'], 'OUT: only Oto Yıkama is offered on /servis-ara ' + JSON.stringify(outAra))
    assert.equal(await araType().inputValue(), 'car_wash', 'OUT: the wash default is kept')
    await settle('OUT ara')
    assert.ok(searches.slice(start).every(entry => entry.categoryType === 'car_wash' || !('categoryType' in entry)), 'OUT: only the wash search ran ' + JSON.stringify(searches.slice(start)))
    await shot('OUT-ara')
    const outAraSearches = searches.slice(start)
    await openBooking('OUT booking')
    const outBookingValues = await typeValues()
    const outBooking = await typeOptions()
    assert.deepEqual(outBookingValues, ['', 'car_wash'], 'OUT: only Oto Yıkama is offered on /randevu ' + JSON.stringify(outBooking))
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'OUT: the booking default is the wash')
    await shot('OUT-booking')
    report.OUT = { ara: outAra, araSearches: outAraSearches, booking: outBooking, bookingDefault: await typeSelect().inputValue() }
    console.log(width, 'OUT: /servis-ara ' + JSON.stringify(outAra) + ' searches ' + JSON.stringify(outAraSearches) + ' | /randevu ' + JSON.stringify(outBooking))

    // ---- OUT2: during the outage a real Hero text + location submit still searches, wash only ----
    // Hero.tsx handleSearch pushes /servis-ara?q=<text>&konum=<label>; the page resolves the label into
    // city + district (initialPlace) and, wash being the only open mode, must search that place with the
    // text under car_wash instead of treating the open 'all' entry as "everything off" (page.tsx:642
    // !defaultType). "Temizle" then leaves the open wash selected, a manual "Ara" searches wash again, and a
    // closed typed link never auto-searches while a manual wash retry stays possible.
    Object.assign(fixture, { flags: null, flagDelay: 0 })
    // The same customer never reaches the landing form: '/' hands a session over to /hizmet-sec.
    await page.goto(origin + '/yardim', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('keep-session', '1'))
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(url => url.pathname === '/hizmet-sec')
    await page.getByRole('heading', { level: 1, name: 'Hangi hizmeti arıyorsunuz?', exact: true }).waitFor()
    assert.equal(await page.locator('#home-service-search').count(), 0, 'OUT2: no landing form for a signed-in customer')
    await page.evaluate(() => sessionStorage.removeItem('keep-session'))
    const out2Flags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    const heroForm = page.locator('form:has(#home-location-search)')
    const heroService = page.locator('#home-service-search')
    const heroLocation = page.locator('#home-location-search')
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(out2Flags, 'OUT2 hero flags')
    await heroService.fill('yıkama')
    await heroLocation.fill('Kadıköy')
    const heroOffers = heroForm.locator('button[type=button]:has(p:text-is("İlçe"))').locator('p.font-medium')
    const offerStart = Date.now()
    let offers = []
    while (Date.now() - offerStart < 10000) {
      offers = (await heroOffers.allTextContents()).map(text => text.trim())
      if (offers.includes('Kadıköy, İstanbul')) break
      await page.waitForTimeout(50)
    }
    assert.ok(offers.includes('Kadıköy, İstanbul'), 'OUT2: the Hero offers "Kadıköy, İstanbul" for "Kadıköy" ' + JSON.stringify(offers))
    await heroForm.locator('button[type=button]:has(p:text-is("Kadıköy, İstanbul")):has(p:text-is("İlçe"))').click()
    assert.equal(await heroLocation.inputValue(), 'Kadıköy, İstanbul', 'OUT2: the location field holds the chosen label')
    const out2Start = searches.length
    await heroForm.locator('button[type=submit]').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'yıkama' && url.searchParams.get('konum') === 'Kadıköy, İstanbul')
    await araType().waitFor()
    await settle('OUT2 landed')
    const out2Landed = searches.slice(out2Start)
    assert.ok(out2Landed.length > 0, 'OUT2: the outage link searched instead of reporting everything off ' + JSON.stringify(out2Landed))
    for (const entry of out2Landed) {
      assert.equal(entry.q, 'yıkama', 'OUT2: the search keeps the text ' + JSON.stringify(entry))
      assert.equal(entry.city, 'İstanbul', 'OUT2: the search names the city of the label ' + JSON.stringify(entry))
      assert.equal(entry.district, 'Kadıköy', 'OUT2: the search names the district of the label ' + JSON.stringify(entry))
      assert.equal(entry.categoryType, 'car_wash', 'OUT2: during the outage the search runs under the only open mode, car_wash ' + JSON.stringify(entry))
    }
    assert.equal(await araNotice().count(), 0, 'OUT2: no "everything off" notice for the searched link')
    assert.equal(await araType().inputValue(), 'car_wash', 'OUT2: the open wash is the selected type after the link')
    await settle('OUT2 results')
    // The Hero's own live suggestion search (Hero.tsx:284, q only, no place) is left out of this judgement.
    const out2Answers = searchLog.filter(entry => entry.params.q === 'yıkama' && entry.params.city === 'İstanbul').map(entry => entry.ids)
    assert.deepEqual(out2Answers, [[980]], 'OUT2: exactly one search returns the matching Kadıköy provider')
    await page.locator('h3 a[href="/servis-ara/980?tip=car_wash"]').waitFor({ state: 'visible' })
    assert.equal(await page.locator('h3 a[href^="/servis-ara/981"]').count(), 0, 'Beşiktaş excluded')
    await shot('OUT2-landed')
    // "Temizle": every filter cleared, the open wash stays selected, and a manual "Ara" searches wash.
    const clearButton = page.locator('form.glass-card button', { hasText: 'Temizle' })
    await clearButton.waitFor()
    await clearButton.click()
    assert.equal(await araType().inputValue(), 'car_wash', 'OUT2: after Temizle the open wash is still the type, never the closed "all" entry ' + await araType().inputValue())
    const qInput = page.locator('form.glass-card input').first()
    assert.equal(await qInput.inputValue(), '', 'OUT2: Temizle emptied the text')
    const out2ClearStart = searches.length
    await araSearch().click()
    await settle('OUT2 manual wash search')
    const out2Manual = searches.slice(out2ClearStart)
    assert.ok(out2Manual.length > 0 && out2Manual.every(entry => entry.categoryType === 'car_wash' && !('q' in entry) && !('city' in entry)), 'OUT2: the manual search after Temizle runs under car_wash with no text and no place ' + JSON.stringify(out2Manual))
    assert.equal(await araNotice().count(), 0, 'OUT2: the manual wash search raised no notice')
    await shot('OUT2-cleared')
    // A closed typed link during the outage never auto-searches; a manual wash retry is still allowed.
    const out2ClosedStart = searches.length
    const out2ClosedFlags = flagReads.length
    await page.goto(origin + '/servis-ara?tip=roadside', { waitUntil: 'domcontentloaded' })
    await araType().waitFor()
    await waitFlags(out2ClosedFlags, 'OUT2 closed link flags')
    await araNotice().waitFor()
    const out2ClosedNotice = (await araNotice().textContent()).trim()
    assert.equal(out2ClosedNotice, 'Bu hizmet şu anda açık değil.', 'OUT2: the closed typed link names the closed service ' + JSON.stringify(out2ClosedNotice))
    assert.notEqual(await araType().inputValue(), 'roadside', 'OUT2: the closed type is never kept selected')
    await settle('OUT2 closed link')
    assert.deepEqual(searches.slice(out2ClosedStart), [], 'OUT2: the closed typed link never auto-searched ' + JSON.stringify(searches.slice(out2ClosedStart)))
    assert.deepEqual(await araValues(), ['car_wash'], 'OUT2: the selector offers the open wash only ' + JSON.stringify(await araOptions()))
    const out2RetryStart = searches.length
    await araType().selectOption('car_wash')
    await araSearch().click()
    await settle('OUT2 manual retry')
    const out2Retry = searches.slice(out2RetryStart)
    assert.ok(out2Retry.length > 0 && out2Retry.every(entry => entry.categoryType === 'car_wash'), 'OUT2: a manual wash retry after the closed link searches wash ' + JSON.stringify(out2Retry))
    await shot('OUT2-retry')
    report.OUT2 = { landed: out2Landed, answers: out2Answers, manual: out2Manual, closedNotice: out2ClosedNotice, closedSearches: [], retry: out2Retry }
    console.log(width, 'OUT2: Hero "yıkama" + "Kadıköy, İstanbul" -> ' + JSON.stringify(out2Landed) + ' answers ' + JSON.stringify(out2Answers) + ' | Temizle + Ara -> ' + JSON.stringify(out2Manual) + ' | tip=roadside -> "' + out2ClosedNotice + '" searches [] | retry ' + JSON.stringify(out2Retry))

    // ---- MIXED: wash + industrial open, everything else (incl. "all") closed ----
    // The Hero is restricted whenever fewer than every mode is open (Hero.tsx:155): service suggestions are
    // filtered to open main types through the API's serviceTypes (matchServices, 255-258), category
    // suggestions to open types (matchCategories, 243-251), and a click sends q + the matching open tip
    // (handleSelectService, 368-378), with the keyboard Enter taking the same path (396-404). Expected:
    // only open-mode suggestions, a clicked "Usta Motor Servisi" landing on /servis-ara?q=...&tip=industrial
    // whose real, non-empty result keeps the industrial type and shows the business, the closed mode's
    // category link absent or disabled (Categories.tsx), and the open industrial category still linked.
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0 })
    const mixedFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(mixedFlags, 'MIXED hero flags')
    // A service suggestion carries a location line under its name (Hero.tsx:687-688); a category
    // suggestion (725) carries the same name class without it.
    const suggestionNames = () => heroForm.locator('button[type=button] p.text-sm.font-medium.truncate')
    const serviceNames = () => heroForm.locator('button[type=button]:has(p.text-th-fg-muted.truncate) p.text-sm.font-medium.truncate')
    const serviceButton = name => heroForm.locator('button[type=button]:has(p.text-th-fg-muted.truncate):has(p.text-sm.font-medium.truncate:text-is(' + JSON.stringify(name) + '))')
    // Types a query, waits for ITS OWN suggestion answer (the Hero's /api/services/search?q= request, 300 ms
    // after the key strokes) and for the list to render, so a stale list is never read.
    const typeAndAwait = async query => {
      const answered = page.waitForResponse(response => {
        const url = new URL(response.url())
        const params = Object.fromEntries(url.searchParams)
        return url.pathname === '/api/services/search' && params.q === query && !('city' in params) && !('categoryType' in params)
      }, { timeout: 15000 })
      await heroService.fill(query)
      const response = await answered
      const body = await response.json().catch(() => null)
      await page.waitForTimeout(250)
      return { status: response.status(), ids: Array.isArray(body?.data) ? body.data.map(s => s.id) : null }
    }
    const readSuggestions = async () => ({ all: (await suggestionNames().allTextContents()).map(text => text.trim()), services: (await serviceNames().allTextContents()).map(text => text.trim()) })
    await typeAndAwait('Usta')
    const usta = await readSuggestions()
    assert.ok(usta.services.includes('Usta Motor Servisi'), 'MIXED: the open industrial provider is suggested for "Usta" ' + JSON.stringify(usta))
    await typeAndAwait('Çekici')
    const cekici = await readSuggestions()
    assert.ok(!cekici.services.includes('Kuzey Çekici'), 'MIXED: the closed roadside business is never suggested ' + JSON.stringify(cekici))
    assert.ok(!cekici.all.includes(TOW.name), 'MIXED: the closed roadside category is never suggested ' + JSON.stringify(cekici))
    // Wash is open too: the wash business carrying the Motor Bakım name is a legitimate suggestion; the
    // closed roadside business is the one that must stay out.
    const motor = await typeAndAwait('Motor Bakım')
    const motorOffers = await readSuggestions()
    assert.ok(motor.status === 200 && (motor.ids || []).length > 0, 'MIXED: the suggestion answer for "Motor Bakım" is real ' + JSON.stringify(motor))
    assert.ok(!motorOffers.all.includes(TOW.name), 'MIXED: the closed roadside category is not suggested under "Motor Bakım" ' + JSON.stringify(motorOffers))
    // Click the open industrial suggestion: q + the open tip, the result keeps the industrial type.
    await typeAndAwait('Usta')
    await serviceButton('Usta Motor Servisi').waitFor({ timeout: 10000 })
    const mixedStart = searches.length
    await serviceButton('Usta Motor Servisi').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Usta Motor Servisi' && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    await araType().waitFor()
    await settle('MIXED landed')
    const mixedSearches = searches.slice(mixedStart)
    assert.ok(mixedSearches.length > 0, 'MIXED: the suggestion searched ' + JSON.stringify(mixedSearches))
    for (const entry of mixedSearches) {
      assert.equal(entry.q, 'Usta Motor Servisi', 'MIXED: the search keeps the business name ' + JSON.stringify(entry))
      assert.equal(entry.categoryType, 'industrial', 'MIXED: the search runs under the industrial tip, never the wash default ' + JSON.stringify(entry))
    }
    assert.equal(await araNotice().count(), 0, 'MIXED: no notice for the clicked open suggestion')
    const mixedAnswers = searchLog.filter(entry => entry.params.q === 'Usta Motor Servisi' && entry.params.categoryType === 'industrial').map(entry => entry.ids)
    assert.ok(mixedAnswers.length > 0 && mixedAnswers.some(ids => ids.includes(985)), 'MIXED: a real, non-empty result lists Usta Motor Servisi (985) ' + JSON.stringify(mixedAnswers))
    await cards().first().waitFor({ timeout: 10000 })
    const mixedVisible = (await cards().allTextContents()).map(text => text.trim())
    assert.ok(mixedVisible.includes('Usta Motor Servisi'), 'MIXED: the clicked business is visible in the results ' + JSON.stringify(mixedVisible))
    const mixedAraValues = await araValues()
    assert.deepEqual(mixedAraValues, ['', 'industrial', 'car_wash'], 'MIXED: combined search and only the two enabled types')
    assert.equal(await araType().inputValue(), 'industrial', 'MIXED: the landing keeps the industrial type selected')
    await shot('MIXED-landed')
    // Keyboard: ArrowDown to the first suggestion (the industrial provider) and Enter take the same path.
    const mixedKeyFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(mixedKeyFlags, 'MIXED keyboard flags')
    await typeAndAwait('Usta')
    await serviceButton('Usta Motor Servisi').waitFor({ timeout: 10000 })
    const mixedKeyStart = searches.length
    // Walk down to the industrial provider's own row (the list may hold "Sanayi Ustası" first).
    let keyIndex = (await serviceNames().allTextContents()).map(text => text.trim()).indexOf('Usta Motor Servisi')
    assert.ok(keyIndex >= 0, 'MIXED: the keyboard path finds the industrial provider in the list')
    for (let step = 0; step <= keyIndex; step++) await heroService.press('ArrowDown')
    await heroService.press('Enter')
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Usta Motor Servisi' && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    await araType().waitFor()
    await settle('MIXED keyboard landed')
    const mixedKeySearches = searches.slice(mixedKeyStart)
    assert.ok(mixedKeySearches.length > 0 && mixedKeySearches.every(entry => entry.q === 'Usta Motor Servisi' && entry.categoryType === 'industrial'), 'MIXED: Enter on the first suggestion searches the same q under the industrial tip ' + JSON.stringify(mixedKeySearches))
    await cards().first().waitFor({ timeout: 10000 })
    assert.ok((await cards().allTextContents()).map(text => text.trim()).includes('Usta Motor Servisi'), 'MIXED: the keyboard path shows the business too')
    await shot('MIXED-keyboard')
    // Categories.tsx: the links of closed modes are absent or disabled; the open ones stay.
    const mixedCatFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await waitFlags(mixedCatFlags, 'MIXED home flags')
    const categoryLinks = page.locator('a.glass-card[href^="/servis-ara?"]')
    await categoryLinks.first().waitFor({ timeout: 30000 })
    const closedLinks = categoryLinks.filter({ hasText: TOW.name })
    const closedCount = await closedLinks.count()
    if (closedCount > 0) assert.equal(await closedLinks.first().getAttribute('aria-disabled'), 'true', 'MIXED: a closed mode\'s category link is disabled ' + await closedLinks.first().getAttribute('href'))
    assert.equal(await categoryLinks.filter({ hasText: MOTOR.name }).count(), 1, 'MIXED: the open industrial category keeps its link')
    await shot('MIXED-categories')
    report.MIXED = { usta, cekici, motor, motorOffers, searches: mixedSearches, answers: mixedAnswers, visible: mixedVisible, keyboard: mixedKeySearches, ara: await araOptions(), closedCategoryLinks: closedCount }
    console.log(width, 'MIXED: "Usta" ' + JSON.stringify(usta.services) + ' "Çekici" ' + JSON.stringify(cekici.all) + ' "Motor Bakım" ' + JSON.stringify(motorOffers.services) + ' | click -> ' + JSON.stringify(mixedSearches) + ' answers ' + JSON.stringify(mixedAnswers) + ' | Enter -> ' + JSON.stringify(mixedKeySearches) + ' | closed category links ' + closedCount)

    // ---- MIXED-B: the full business name typed and the Hero form submitted (q only, no tip) ----
    // With wash + industrial open and "all" off, a q-only link is replayed on the default type
    // (servis-ara/page.tsx:651-659, defaultType = wash first): the search must not bury the industrial
    // business under the wash default. Expected: 985 visible, no closed-mode business listed, and its
    // "Randevu Al" opening /randevu?serviceId=985&tip=industrial where, after the vehicle step, the booking
    // holds the industrial type and the business.
    const mixedBFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(mixedBFlags, 'MIXED-B hero flags')
    await typeAndAwait('Usta Motor Servisi')
    const mixedBStart = searches.length
    await heroForm.locator('button[type=submit]').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Usta Motor Servisi' && url.searchParams.get('tip') === null, { timeout: 15000 })
    await araType().waitFor()
    await settle('MIXED-B landed')
    const mixedBSearches = searches.slice(mixedBStart)
    assert.ok(mixedBSearches.length > 0, 'MIXED-B: the submitted query searched ' + JSON.stringify(mixedBSearches))
    for (const entry of mixedBSearches) {
      assert.equal(entry.q, 'Usta Motor Servisi', 'MIXED-B: the search keeps the typed name ' + JSON.stringify(entry))
      assert.ok(entry.categoryType === 'industrial' || !('categoryType' in entry), 'MIXED-B: an industrial business is never searched under the wash default ' + JSON.stringify(entry))
    }
    assert.equal(await araNotice().count(), 0, 'MIXED-B: no notice for the submitted query')
    const mixedBAnswers = searchLog.filter(entry => entry.params.q === 'Usta Motor Servisi' && !('city' in entry.params)).map(entry => entry.ids)
    assert.ok(mixedBAnswers.length > 0 && mixedBAnswers.some(ids => ids.includes(985)), 'MIXED-B: a real, non-empty result lists Usta Motor Servisi (985) ' + JSON.stringify(mixedBAnswers))
    assert.ok(mixedBAnswers.every(ids => !ids.some(id => [941, 942].includes(id))), 'MIXED-B: no closed roadside business is in the answer ' + JSON.stringify(mixedBAnswers))
    await cards().first().waitFor({ timeout: 10000 })
    const mixedBVisible = (await cards().allTextContents()).map(text => text.trim())
    assert.ok(mixedBVisible.includes('Usta Motor Servisi'), 'MIXED-B: 985 is visible ' + JSON.stringify(mixedBVisible))
    assert.ok(!mixedBVisible.some(name => name === 'Kuzey Çekici' || name === 'Güney Destek'), 'MIXED-B: closed entries are absent from the list ' + JSON.stringify(mixedBVisible))
    await shot('MIXED-B-results')
    // "Randevu Al" of that business: the link names the business and its open type.
    const bookingLink = page.locator('a[href^="/randevu?serviceId=985"]').filter({ hasText: 'Randevu Al' })
    await bookingLink.waitFor({ timeout: 10000 })
    const bookingHref = await bookingLink.first().getAttribute('href')
    assert.match(bookingHref, /serviceId=985/, 'MIXED-B: the booking link names the business ' + bookingHref)
    assert.match(bookingHref, /tip=industrial/, 'MIXED-B: the booking link names the industrial type so the booking page does not fall on its wash default ' + bookingHref)
    await signIn() // the search started on the landing as a guest; the booking needs the customer's vehicles
    await settle('MIXED-B signed in')
    const mixedBBookingFlags = flagReads.length
    await bookingLink.first().click()
    await page.waitForURL(url => url.pathname === '/randevu' && url.searchParams.get('serviceId') === '985' && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    // The booking opens on the vehicle step; pass it and read the service step.
    const bookingVehicleCard = card('Kayıtlı Araçlarınız')
    await bookingVehicleCard.waitFor({ timeout: 10000 }).catch(() => {})
    if (await bookingVehicleCard.count()) {
      await page.getByText('Ford Focus', { exact: true }).waitFor()
      await nextIn('Kayıtlı Araçlarınız').click()
    }
    await card('Hizmetler').waitFor()
    await typeSelect().waitFor()
    await waitFlags(mixedBBookingFlags, 'MIXED-B booking flags')
    await settle('MIXED-B booking')
    const bookingType = await typeSelect().inputValue()
    const bookingTypeOptions = await typeValues()
    assert.equal(bookingType, 'industrial', 'MIXED-B: after the vehicle step the booking holds the industrial type, not the wash default ' + JSON.stringify(bookingTypeOptions))
    const bookingSearchStart = mixedBStart + mixedBSearches.length
    const bookingLogs = searchLog.filter(entry => entry.params.city === CITY && entry.params.categoryType === 'industrial')
    const bookingSearches = searches.slice(bookingSearchStart).filter(entry => entry.city === CITY)
    assert.ok(bookingSearches.length > 0 && bookingSearches.every(entry => entry.categoryType === 'industrial' && !('wash' in entry)), 'MIXED-B: the booking searched the business under industrial ' + JSON.stringify(searches.slice(bookingSearchStart)))
    assert.ok(bookingLogs.length > 0 && bookingLogs.some(log => log.ids?.includes(985)), 'MIXED-B: 985 is in the booking answer ' + JSON.stringify(bookingLogs))
    const chosenBusiness = card('Hizmetler').getByText('Usta Motor Servisi', { exact: true })
    await chosenBusiness.waitFor({ timeout: 10000 })
    assert.equal(await chosenBusiness.count(), 1, 'MIXED-B: the linked business is shown')
    assert.match(await card('Hizmetler').innerText(),/Seçili işletme · Usta Motor Servisi/)
    assert.equal(await nextIn('Hizmetler').isDisabled(), true, 'A service is still required')
    await card('Hizmetler').locator('select:has(option:text-is("Motor Bakım"))').selectOption({ label: MOTOR.name })
    await settle('MIXED-B selected service')
    await chosenBusiness.waitFor()
    await nextIn('Hizmetler').click()
    const businessButton = card('Servis Seçimi').getByRole('button').filter({ hasText: 'Usta Motor Servisi' })
    await businessButton.waitFor()
    assert.equal(await businessButton.getAttribute('aria-pressed'), 'true', '985 stays selected after choosing Motor Bakım')
    assert.equal(await nextIn('Servis Seçimi').isDisabled(), false, 'MIXED-B: business and service selected')
    assert.deepEqual(pageWrites, [], 'MIXED-B: the booking flow wrote nothing ' + JSON.stringify(pageWrites))
    await shot('MIXED-B-booking')
    report.MIXED_B = { searches: mixedBSearches, answers: mixedBAnswers, visible: mixedBVisible, bookingHref, bookingType, bookingTypeOptions, bookingSearches }
    console.log(width, 'MIXED-B: submit "Usta Motor Servisi" -> ' + JSON.stringify(mixedBSearches) + ' answers ' + JSON.stringify(mixedBAnswers) + ' | Randevu Al -> ' + bookingHref + ' | booking type ' + bookingType + ' searches ' + JSON.stringify(bookingSearches))

    // ---- MIXED-D: the three booking routes of the 985 detail surfaces keep the industrial tip ----
    // Expected, wash + industrial open: every surface carries tip=industrial and the booking it leads to holds
    // the industrial type with 985 on the service step. From lg: the panel's "Randevu Al" and "Detaylı
    // Bilgilendirme", the full page's "Randevu Oluştur" and a calendar slot. Below lg there is no "Detay"
    // panel and no calendar: the card's "Detayları Gör" opens the full page.
    const mixedDFlags = flagReads.length
    await page.goto(origin + '/servis-ara?q=' + encodeURIComponent('Usta Motor Servisi'), { waitUntil: 'domcontentloaded' })
    await araType().waitFor()
    await waitFlags(mixedDFlags, 'MIXED-D flags')
    await settle('MIXED-D results')
    // (prefix match: the card name link now carries the page's tip, e.g. /servis-ara/985?tip=...)
    const mixedDCard = page.locator('.glass-card').filter({ has: page.locator('h3 a[href^="/servis-ara/985"]') }).first()
    await mixedDCard.waitFor({ timeout: 10000 })
    const detailButton = mixedDCard.getByRole('button', { name: 'Detay', exact: true })
    const cardDetail = mixedDCard.getByRole('link', { name: 'Detayları Gör', exact: true })
    const cardDetailHref = await cardDetail.getAttribute('href')
    assert.match(cardDetailHref, /^\/servis-ara\/985\?.*tip=industrial/, 'MIXED-D: the card\'s "Detayları Gör" names the industrial type ' + cardDetailHref)
    const verifyDetailBooking = async (trigger, label) => {
      await trigger.click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      const params = new URL(page.url()).searchParams
      assert.equal(params.get('serviceId') || params.get('servis_id'), '985', label)
      assert.equal(params.get('tip'), 'industrial', label)
      await nextIn('Kayıtlı Araçlarınız').click()
      const selected = card('Hizmetler').getByText('Usta Motor Servisi',{exact:true})
      await selected.waitFor({timeout:15000})
      assert.equal(await typeSelect().inputValue(), 'industrial', label)
      console.log(width, 'PASS detail booking', label)
    }
    let panelBookingHref = null, panelDetailHref = null, calendarBookingHref = null
    const mixedDFullFlags = [0]
    if (lg) {
      // Panel: the card's "Detay" button (ServiceCard) opens ServiceDetailPanel.
      await detailButton.waitFor({ timeout: 10000 })
      await detailButton.click()
      const panelBooking = page.locator('a[href^="/randevu?"][href*="servis_id=985"]')
      await panelBooking.waitFor({ timeout: 10000 })
      panelBookingHref = await panelBooking.first().getAttribute('href')
      assert.match(panelBookingHref, /tip=industrial/, 'MIXED-D: the panel\'s "Randevu Al" names the industrial type ' + panelBookingHref)
      const panelDetail = page.locator('a[href^="/servis-ara/985"]', { hasText: 'Detaylı Bilgilendirme' })
      await panelDetail.waitFor({ timeout: 10000 })
      panelDetailHref = await panelDetail.first().getAttribute('href')
      assert.match(panelDetailHref, /tip=industrial/, 'MIXED-D: the panel\'s "Detaylı Bilgilendirme" keeps the industrial type ' + panelDetailHref)
      await shot('MIXED-D-panel')
      const resultsURL = page.url()
      await verifyDetailBooking(panelBooking.first(), 'panel')
      await page.goto(resultsURL)
      await detailButton.click()
      mixedDFullFlags[0] = flagReads.length
      await panelDetail.first().click()
    } else {
      assert.equal(await detailButton.count(), 0, 'MIXED-D: below lg the card offers no "Detay" panel')
      mixedDFullFlags[0] = flagReads.length
      await cardDetail.click()
    }
    // Full page: read its own "Randevu Oluştur".
    await page.waitForURL(url => url.pathname === '/servis-ara/985' && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    await waitFlags(mixedDFullFlags[0], 'MIXED-D full page flags').catch(() => {})
    const fullBooking = page.locator('a[href^="/randevu?"][href*="serviceId=985"]')
    await fullBooking.first().waitFor({ timeout: 15000 })
    assert.equal(await fullBooking.count(), 1, 'MIXED-D: the full page has one booking link')
    assert.equal((await fullBooking.textContent()).trim(), 'Randevu Oluştur', 'MIXED-D: without a chosen service the link says "Randevu Oluştur"')
    const fullBookingHref = await fullBooking.first().getAttribute('href')
    assert.match(fullBookingHref, /tip=industrial/, 'MIXED-D: the full page\'s "Randevu Oluştur" names the industrial type ' + fullBookingHref)
    const detailURL = page.url()
    await hasCalendar('MIXED-D')
    await verifyDetailBooking(fullBooking.first(), 'full page')
    if (lg) {
      // Calendar: pick the second enabled day and the first slot; its route carries the type too.
      await page.goto(detailURL)
      await pickCalendarDay()
      const mixedDBookingFlags = flagReads.length
      await calendarSlots().first().click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      calendarBookingHref = page.url()
      const calendarParams = new URL(calendarBookingHref).searchParams
      assert.equal(calendarParams.get('serviceId'), '985')
      assert.equal(calendarParams.get('tip'), 'industrial')
      assert.ok(calendarParams.get('date') && calendarParams.get('time'))
      const dVehicleCard = card('Kayıtlı Araçlarınız')
      await dVehicleCard.waitFor({ timeout: 10000 }).catch(() => {})
      if (await dVehicleCard.count()) {
        await page.getByText('Ford Focus', { exact: true }).waitFor()
        await nextIn('Kayıtlı Araçlarınız').click()
      }
      await card('Hizmetler').waitFor()
      await typeSelect().waitFor()
      await waitFlags(mixedDBookingFlags, 'MIXED-D booking flags')
    }
    await settle('MIXED-D booking')
    assert.equal(await typeSelect().inputValue(), 'industrial', 'MIXED-D: the booking reached from the detail surface holds the industrial type ' + JSON.stringify(await typeValues()))
    assert.equal(await card('Hizmetler').getByText('Usta Motor Servisi', { exact: true }).count(), 1, 'MIXED-D: 985 is on the service step')
    assert.deepEqual(pageWrites, [], 'MIXED-D: nothing was written ' + JSON.stringify(pageWrites))
    await shot('MIXED-D-booking')
    report.MIXED_D = { cardDetailHref, panelBookingHref, panelDetailHref, fullBookingHref, calendarBookingHref, bookingType: await typeSelect().inputValue() }
    console.log(width, 'MIXED-D: card ' + cardDetailHref + ' | panel ' + panelBookingHref + ' | panel detail ' + panelDetailHref + ' | full page ' + fullBookingHref + ' | calendar ' + calendarBookingHref + ' | booking type ' + report.MIXED_D.bookingType)

    // ---- MIXED-E: a real multi-type provider (service_type 'all') under the selected industrial tip ----
    // api/services/search route.ts:249-252: a row whose service_type is 'all' matches every main type, and
    // :443 reports its serviceTypes in SERVICE_TYPES order (:240), car_wash first. bookingTipFor
    // (lib/serviceCategory) keeps the visitor's selected tip only while a surface hands it over (the
    // card's bookingTip + name link, the panel's selectedTip, the full page's wantedTip); without it the
    // tip is the provider's first enabled type, wash, although Oto Sanayi was chosen. Expected, wash +
    // industrial open and /servis-ara?tip=industrial listing 987: the card name link, the panel's "Randevu
    // Al" and "Detaylı Bilgilendirme", the full page's "Randevu Al" and a calendar slot each carry
    // tip=industrial, and every booking route lands on /randevu with the industrial type and 987
    // preselected on the service step.
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES })
    const multiPath = '/servis-ara/' + MULTI.id
    const mixedEFlags = flagReads.length
    const mixedEAnswer = page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === '/api/services/search' && url.searchParams.get('categoryType') === 'industrial' && !url.searchParams.has('q')
    }, { timeout: 20000 })
    await page.goto(origin + '/servis-ara?tip=industrial', { waitUntil: 'domcontentloaded' })
    const mixedEData = await (await mixedEAnswer).json()
    const multi = (mixedEData?.data || []).find(service => service.id === MULTI.id)
    assert.deepEqual(multi?.serviceTypes, ['car_wash', 'roadside', 'car_rental', 'insurance', 'industrial'], 'MIXED-E: the API lists the multi-type provider under every main type, car_wash first, so an unkept tip falls on wash ' + JSON.stringify(multi?.serviceTypes))
    await araType().waitFor()
    await waitFlags(mixedEFlags, 'MIXED-E flags')
    await settle('MIXED-E results')
    assert.equal(await araType().inputValue(), 'industrial', 'MIXED-E: the typed link keeps industrial selected')
    const mixedECard = page.locator('.glass-card').filter({ has: page.locator('h3 a[href^="' + multiPath + '"]') }).first()
    await mixedECard.waitFor({ timeout: 10000 })
    const eResultsURL = page.url()
    // Reads a link's href again until it carries the tip: every surface renders it once the flags are in.
    const hrefWith = async (locator, pattern, label) => {
      const begin = Date.now()
      let href = null
      while (Date.now() - begin < 15000) {
        href = await locator.first().getAttribute('href').catch(() => null)
        if (href && pattern.test(href)) return href
        await page.waitForTimeout(50)
      }
      return assert.ok(typeof href === 'string' && pattern.test(href), label + ' ' + href)
    }
    const TIP = /tip=industrial/
    // Card: the name link and "Randevu Al" of the multi-type provider name the selected type.
    const cardNameHref = await hrefWith(mixedECard.locator('h3 a[href^="' + multiPath + '"]'), TIP, 'MIXED-E: the card name link keeps the industrial type')
    const cardBookingHref = await hrefWith(mixedECard.locator('a[href^="/randevu?serviceId=' + MULTI.id + '"]'), TIP, 'MIXED-E: the card\'s "Randevu Al" keeps the industrial type')
    // "Detayları Gör" names it at every width; the "Detay" panel exists from lg only.
    const eCardDetail = mixedECard.getByRole('link', { name: 'Detayları Gör', exact: true })
    const cardDetailHrefE = await hrefWith(eCardDetail, TIP, 'MIXED-E: the card\'s "Detayları Gör" keeps the industrial type')
    const eDetailButton = mixedECard.getByRole('button', { name: 'Detay', exact: true })
    const ePanelBooking = page.locator('a[href^="/randevu?"][href*="servis_id=' + MULTI.id + '"]')
    const ePanelDetail = page.locator('a[href^="' + multiPath + '"]', { hasText: 'Detaylı Bilgilendirme' })
    let ePanelBookingHref = null, ePanelDetailHref = null, eCalendarHref = null
    if (lg) {
      await eDetailButton.click()
      ePanelBookingHref = await hrefWith(ePanelBooking, TIP, 'MIXED-E: the panel\'s "Randevu Al" keeps the industrial type, not the wash this provider matches too')
      ePanelDetailHref = await hrefWith(ePanelDetail, TIP, 'MIXED-E: the panel\'s "Detaylı Bilgilendirme" keeps the industrial type')
      await shot('MIXED-E-panel')
    } else assert.equal(await eDetailButton.count(), 0, 'MIXED-E: below lg the card offers no "Detay" panel')
    // Every booking route: /randevu opens on the vehicle step; past it the type is industrial and the
    // provider is preselected on the service step, out of this booking's own industrial answer. The flag
    // and search log positions are taken before the route is triggered, never after the navigation.
    const verifyTypedBooking = async (provider, label, flagStart, logStart) => {
      const params = new URL(page.url()).searchParams
      assert.equal(params.get('serviceId') || params.get('servis_id'), String(provider.id), label + ': the booking names the provider ' + page.url())
      assert.equal(params.get('tip'), 'industrial', label + ': the booking names the industrial type ' + page.url())
      const vehicleCard = card('Kayıtlı Araçlarınız')
      await vehicleCard.waitFor({ timeout: 10000 }).catch(() => {})
      if (await vehicleCard.count()) {
        await page.getByText('Ford Focus', { exact: true }).waitFor()
        await nextIn('Kayıtlı Araçlarınız').click()
      }
      await card('Hizmetler').waitFor()
      await typeSelect().waitFor()
      await waitFlags(flagStart, label + ' flags')
      await settle(label)
      assert.equal(await typeSelect().inputValue(), 'industrial', label + ': the booking holds the industrial type, not the wash default ' + JSON.stringify(await typeValues()))
      const business = card('Hizmetler').getByText(provider.name,{exact:true})
      await business.waitFor({ timeout: 15000 })
      assert.equal(await business.count(), 1, label + ': the provider is preselected on the service step')
      const logs = searchLog.slice(logStart).filter(entry => entry.params.city === CITY && entry.params.categoryType === 'industrial')
      assert.ok(logs.some(log => log.ids?.includes(provider.id)), label + ': the provider is in this booking\'s industrial answer ' + JSON.stringify(logs.map(log => log.ids)))
      assert.deepEqual(pageWrites, [], label + ': the booking flow wrote nothing ' + JSON.stringify(pageWrites))
      await shot('booking-' + label)
    }
    if (lg) {
      const ePanelStart = [flagReads.length, searchLog.length]
      await ePanelBooking.first().click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      await verifyTypedBooking(MULTI, 'MIXED-E panel', ...ePanelStart)
      // Panel detail: the link opens the full page with the tip kept.
      await page.goto(eResultsURL, { waitUntil: 'domcontentloaded' })
      await eDetailButton.click()
      await ePanelDetail.first().click()
    } else {
      // Card booking link, then the card's detail link.
      const eCardStart = [flagReads.length, searchLog.length]
      await mixedECard.locator('a[href^="/randevu?serviceId=' + MULTI.id + '"]').click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      await verifyTypedBooking(MULTI, 'MIXED-E card', ...eCardStart)
      await page.goto(eResultsURL, { waitUntil: 'domcontentloaded' })
      await eCardDetail.click()
    }
    await page.waitForURL(url => url.pathname === multiPath && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    // Full page: its own "Randevu Oluştur" and, from lg, a calendar slot carry the type too.
    const eDetailURL = page.url()
    const eFullBooking = page.locator('a[href^="/randevu?"][href*="serviceId=' + MULTI.id + '"]')
    const eFullBookingHref = await hrefWith(eFullBooking, TIP, 'MIXED-E: the full page\'s "Randevu Oluştur" keeps the industrial type')
    await hasCalendar('MIXED-E')
    const eFullStart = [flagReads.length, searchLog.length]
    await eFullBooking.first().click()
    await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
    await verifyTypedBooking(MULTI, 'MIXED-E full page', ...eFullStart)
    if (lg) {
      // The second enabled day's first slot routes with the type; the "Randevu Oluştur" href above proves the
      // page's booking tip resolved before the slot is read.
      await page.goto(eDetailURL, { waitUntil: 'domcontentloaded' })
      await hrefWith(eFullBooking, TIP, 'MIXED-E: the reopened full page keeps the industrial type')
      await pickCalendarDay()
      await calendarSlots().first().waitFor({ timeout: 15000 })
      const eCalendarStart = [flagReads.length, searchLog.length]
      await calendarSlots().first().click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      eCalendarHref = page.url()
      const eCalendarParams = new URL(eCalendarHref).searchParams
      assert.match(eCalendarParams.get('date') || '', /^\d{4}-\d{2}-\d{2}$/, 'MIXED-E: the calendar slot route names the day ' + eCalendarHref)
      assert.match(eCalendarParams.get('time') || '', /^\d{2}:\d{2}$/, 'MIXED-E: the calendar slot route names the time ' + eCalendarHref)
      await verifyTypedBooking(MULTI, 'MIXED-E calendar', ...eCalendarStart)
    }
    // Card name: the link opens the full page with the tip kept.
    await page.goto(eResultsURL, { waitUntil: 'domcontentloaded' })
    await mixedECard.waitFor({ timeout: 10000 })
    await mixedECard.locator('h3 a[href^="' + multiPath + '"]').click()
    await page.waitForURL(url => url.pathname === multiPath && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    assert.deepEqual(pageWrites, [], 'MIXED-E: nothing was written ' + JSON.stringify(pageWrites))
    report.MIXED_E = { serviceTypes: multi.serviceTypes, cardNameHref, cardBookingHref, cardDetailHref: cardDetailHrefE, panelBookingHref: ePanelBookingHref, panelDetailHref: ePanelDetailHref, fullBookingHref: eFullBookingHref, calendarBookingHref: eCalendarHref, bookingType: 'industrial' }
    console.log(width, 'MIXED-E: serviceTypes ' + JSON.stringify(multi.serviceTypes) + ' | card name ' + cardNameHref + ' | card booking ' + cardBookingHref + ' | card detail ' + cardDetailHrefE + ' | panel ' + ePanelBookingHref + ' | panel detail ' + ePanelDetailHref + ' | full page ' + eFullBookingHref + ' | calendar ' + eCalendarHref + ' | booking type industrial')

    // ---- MIXED-F: the map's "Detayları Gör" keeps the selected industrial tip ----
    // servis-ara/page.tsx renders <ServiceMap services={processedServices}/> once the list is sorted by
    // distance, and ServiceMap.tsx FullMap built its link as '/servis-ara/'+id (id only), so a multi-type
    // provider reached from the map opened on a detail page without tip. Expected: on the industrial list
    // the "Yakınlık" sort shows the map with 987, its "Detayları Gör" carries tip=industrial, and the detail
    // page's "Randevu Al" lands on /randevu with industrial + 987. (A sirala=yakinlik link is the wash-only
    // nearby catalog, api/services/search route.ts:314, not this list; the dialog's own <select
    // aria-label="Haritadaki servis"> picks the pin because every fixture pin shares one coordinate.)
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES, rounds: [] })
    const mapFlags = flagReads.length
    await page.goto(origin + '/servis-ara?tip=industrial', { waitUntil: 'domcontentloaded' })
    await araType().waitFor()
    await waitFlags(mapFlags, 'MIXED-F flags')
    await settle('MIXED-F results')
    await cards().first().waitFor({ timeout: 10000 })
    await page.locator('select[aria-label="Sıralama"]').selectOption('distance')
    await page.locator('button', { hasText: 'Haritada görüntüle' }).first().click()
    const mapDialog = page.locator('dialog[aria-label="Servis haritası"]')
    await mapDialog.waitFor({ timeout: 15000 })
    await mapDialog.locator('select[aria-label="Haritadaki servis"]').selectOption(String(MULTI.id))
    const mapLink = mapDialog.locator('a.btn-gold', { hasText: 'Detayları Gör' })
    const mapHref = await hrefWith(mapLink, TIP, 'MIXED-F: the map\'s "Detayları Gör" keeps the industrial type')
    assert.equal(new URL(mapHref, origin).pathname, multiPath, 'MIXED-F: the map link names the picked provider ' + mapHref)
    await shot('MIXED-F-map')
    const mapStart = [flagReads.length, searchLog.length]
    await mapLink.first().click()
    await page.waitForURL(url => url.pathname === multiPath && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    const mapFullHref = await hrefWith(eFullBooking, TIP, 'MIXED-F: the detail page reached from the map keeps the industrial type')
    await eFullBooking.first().click()
    await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
    await verifyTypedBooking(MULTI, 'MIXED-F map', ...mapStart)
    report.MIXED_F = { mapHref, fullBookingHref: mapFullHref }
    console.log(width, 'MIXED-F: map "Detayları Gör" ' + mapHref + ' | detail "Randevu Al" ' + mapFullHref + ' | booking type industrial')

    // ---- MIXED-G: an explicitly industrial provider with a wash price list books under industrial ----
    // api/services/[id]/route.ts:67 flattens the row and :95 reports attributes.serviceTypes through
    // serviceMainTypes(data): the explicit service_type wins over the price list, so the API says
    // ['industrial']. The detail page used to read service.serviceTypes (undefined: the value sits in
    // attributes) and fell back on the attributes alone, which carry no service_type, so the price list
    // turned the provider into car_wash and its booking link carried tip=car_wash. Expected: opened without
    // a tip, 988's "Randevu Al" and calendar slot carry tip=industrial and no wash key, and the booking
    // holds industrial with 988 preselected; the wash price list itself stays offered while wash is open.
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES })
    const contraPath = '/servis-ara/' + CONTRA.id
    const contraFlags = flagReads.length
    const detailAnswer = page.waitForResponse(response => new URL(response.url()).pathname === '/api/services/' + CONTRA.id, { timeout: 20000 })
    await page.goto(origin + contraPath, { waitUntil: 'domcontentloaded' })
    const contraResponse = await detailAnswer
    const contraDetail = await contraResponse.json()
    // Mobile parity: a signed-in visit reads the detail with the visitor's own JWT, and that answer is never stored.
    assert.deepEqual(detailReads.filter(read => read.id === CONTRA.id).at(-1), { id: CONTRA.id, authorization: 'Bearer ' + JWT }, 'MIXED-G: the signed-in detail request reaches Strapi with the visitor JWT ' + JSON.stringify(detailReads.slice(-3)))
    assert.equal(contraResponse.headers()['cache-control'], 'private, no-store', 'MIXED-G: an answer read with a session is not cacheable')
    assert.deepEqual(contraDetail?.data?.attributes?.serviceTypes, ['industrial'], 'MIXED-G: the detail API keeps the explicit industrial type over the contradictory wash price list ' + JSON.stringify(contraDetail?.data?.attributes?.serviceTypes))
    await waitFlags(contraFlags, 'MIXED-G flags')
    const contraBooking = page.locator('a[href^="/randevu?"][href*="serviceId=' + CONTRA.id + '"]')
    const contraBookingHref = await hrefWith(contraBooking, TIP, 'MIXED-G: without a tip the booking link names the API\'s industrial type, never the wash of its price list')
    assert.ok(!contraBookingHref.includes('car_wash') && !contraBookingHref.includes('hizmet='), 'MIXED-G: the booking link carries neither the wash type nor a wash key ' + contraBookingHref)
    await openTab('Hizmetler')
    await page.getByRole('region', { name: 'Hizmet seçimi', exact: true }).waitFor({ timeout: 15000 })
    assert.equal(await page.getByRole('heading', { name: 'Oto Yıkama Fiyat Listesi', exact: true }).count(), 1, 'MIXED-G: the wash price list is still offered while wash is open')
    await shot('MIXED-G-detail')
    // Calendar slot (from lg): the same type, still no wash key.
    let contraCalHref = null
    if (lg) {
      await pickCalendarDay()
      await calendarSlots().first().waitFor({ timeout: 15000 })
      const contraCalStart = [flagReads.length, searchLog.length]
      await calendarSlots().first().click()
      await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
      contraCalHref = page.url()
      assert.equal(new URL(contraCalHref).searchParams.get('tip'), 'industrial', 'MIXED-G: the calendar slot route keeps industrial ' + contraCalHref)
      assert.ok(!contraCalHref.includes('hizmet='), 'MIXED-G: the calendar slot route carries no wash key ' + contraCalHref)
      await verifyTypedBooking(CONTRA, 'MIXED-G calendar', ...contraCalStart)
    } else await hasCalendar('MIXED-G')
    // "Randevu Al" of the reopened page.
    const contraReopenFlags = flagReads.length
    await page.goto(origin + contraPath, { waitUntil: 'domcontentloaded' })
    await waitFlags(contraReopenFlags, 'MIXED-G reopen flags')
    await hrefWith(contraBooking, TIP, 'MIXED-G: the reopened page keeps industrial')
    const contraStart = [flagReads.length, searchLog.length]
    await contraBooking.first().click()
    await page.waitForURL(url => url.pathname === '/randevu', { timeout: 15000 })
    await verifyTypedBooking(CONTRA, 'MIXED-G booking', ...contraStart)
    report.MIXED_G = { serviceTypes: contraDetail.data.attributes.serviceTypes, bookingHref: contraBookingHref, calendarBookingHref: contraCalHref || null }
    console.log(width, 'MIXED-G: attributes.serviceTypes ' + JSON.stringify(report.MIXED_G.serviceTypes) + ' | booking ' + contraBookingHref + ' | calendar ' + contraCalHref + ' | booking type industrial')

    // ---- MIXED-H: the wash list and the nearby map keep the selected wash key ----
    // tip=car_wash&hizmet=dis_yikama is the wash list of one service: its own title, sort chips and cards, no
    // filter form and no map. The map of the wash businesses is the nearby list (sirala=yakinlik). Expected:
    // the card and the map link of 986 both carry tip=car_wash and hizmet=dis_yikama, the detail page opens on
    // "Hizmetler" with "Dış Yıkama" pressed, its "Devam Et" keeps both, and /randevu opens on car_wash with
    // 986 preselected. (The booking page resolves a wash key through category slugs the fixture does not
    // carry, so the key is asserted up to its URL.)
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES, rounds: [] })
    const washKeyFlags = flagReads.length
    const washKeyStart = searches.length
    await page.goto(origin + '/servis-ara?tip=car_wash&hizmet=dis_yikama', { waitUntil: 'domcontentloaded' })
    await page.getByRole('heading', { level: 1, name: 'Dış Yıkama', exact: true }).waitFor()
    await waitFlags(washKeyFlags, 'MIXED-H flags')
    await settle('MIXED-H results')
    const washCards = page.locator('h2 a[href^="/servis-ara/"]')
    await washCards.first().waitFor({ timeout: 10000 })
    assert.ok(searches.slice(washKeyStart).length > 0 && searches.slice(washKeyStart).every(entry => entry.catalog === 'wash' && entry.categoryType === 'car_wash'), 'MIXED-H: the wash-key link searches the wash catalog only ' + JSON.stringify(searches.slice(washKeyStart)))
    const washKeyVisible = (await washCards.allTextContents()).map(text => text.trim())
    assert.ok(washKeyVisible.includes(WASH_MIXED.name), 'MIXED-H: the wash-key list names 986 ' + JSON.stringify(washKeyVisible))
    await page.getByText('Dış Yıkama hizmeti veren ' + washKeyVisible.length + ' servis', { exact: true }).waitFor()
    assert.equal(await page.locator('form.glass-card, main select').count(), 0, 'MIXED-H: no filter form on the wash list')
    const chips = page.getByRole('group', { name: 'Sıralama', exact: true })
    assert.equal(await chips.getByRole('button', { name: 'Puan', exact: true }).getAttribute('aria-pressed'), 'true', 'MIXED-H: sorted by rating first')
    await chips.getByRole('button', { name: 'Yakınlık', exact: true }).click()
    assert.equal(await chips.getByRole('button', { name: 'Yakınlık', exact: true }).getAttribute('aria-pressed'), 'true', 'MIXED-H: "Yakınlık" is the pressed chip')
    await page.getByText('Konum alınamadı. Yakınlığa göre sıralamak için konum izni verin.', { exact: true }).waitFor({ timeout: 15000 })
    assert.equal(await page.getByRole('button', { name: 'Haritada görüntüle' }).count(), 0, 'MIXED-H: the wash list has no map; the nearby list has it')
    await shot('MIXED-H-list')
    const washCardHref = await washCards.filter({ hasText: WASH_MIXED.name }).getAttribute('href')
    const washCardURL = new URL(washCardHref, origin)
    assert.deepEqual([washCardURL.pathname, washCardURL.searchParams.get('tip'), washCardURL.searchParams.get('hizmet')], ['/servis-ara/' + WASH_MIXED.id, 'car_wash', 'dis_yikama'], 'MIXED-H: the card link keeps the wash type and key ' + washCardHref)
    // The nearby list and its map.
    await page.goto(origin + '/servis-ara?tip=car_wash&hizmet=dis_yikama&sirala=yakinlik', { waitUntil: 'domcontentloaded' })
    await page.getByRole('heading', { level: 1, name: 'Yakındaki Oto Yıkamalar', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Haritada görüntüle' }).first().click()
    const washMapDialog = page.locator('dialog[aria-label="Servis haritası"]')
    await washMapDialog.waitFor({ timeout: 15000 })
    await washMapDialog.locator('select[aria-label="Haritadaki servis"]').selectOption(String(WASH_MIXED.id))
    const washMapLink = washMapDialog.locator('a.btn-gold', { hasText: 'Detayları Gör' })
    const washMapHref = await hrefWith(washMapLink, /tip=car_wash/, 'MIXED-H: the map\'s "Detayları Gör" keeps the car_wash type')
    assert.equal(new URL(washMapHref, origin).searchParams.get('hizmet'), 'dis_yikama', 'MIXED-H: the map\'s "Detayları Gör" keeps the selected wash key ' + washMapHref)
    await shot('MIXED-H-map')
    await washMapLink.first().click()
    await page.waitForURL(url => url.pathname === '/servis-ara/' + WASH_MIXED.id && url.searchParams.get('tip') === 'car_wash' && url.searchParams.get('hizmet') === 'dis_yikama', { timeout: 15000 })
    await page.locator('section[aria-label="Hizmet seçimi"] button[aria-label="Dış Yıkama"][aria-pressed="true"]').waitFor({ timeout: 15000 })
    assert.equal(await page.getByRole('tab', { name: 'Hizmetler', exact: true }).getAttribute('aria-selected'), 'true', 'MIXED-H: a wash-key link opens on the services tab')
    await page.getByRole('region', { name: 'Randevu', exact: true }).getByText('1 hizmet seçildi', { exact: true }).waitFor()
    await page.getByRole('region', { name: 'Randevu', exact: true }).getByRole('link', { name: 'Devam Et', exact: true }).waitFor()
    const washDetailBooking = page.locator('a[href^="/randevu?"][href*="serviceId=' + WASH_MIXED.id + '"]')
    const washDetailHref = await hrefWith(washDetailBooking, /tip=car_wash/, 'MIXED-H: the detail page\'s "Randevu Al" keeps car_wash')
    assert.equal(new URL(washDetailHref, origin).searchParams.get('hizmet'), 'dis_yikama', 'MIXED-H: the detail page\'s "Randevu Al" keeps the wash key ' + washDetailHref)
    await shot('MIXED-H-detail')
    const washBookingFlags = flagReads.length
    await washDetailBooking.first().click()
    await page.waitForURL(url => url.pathname === '/randevu' && url.searchParams.get('serviceId') === String(WASH_MIXED.id) && url.searchParams.get('tip') === 'car_wash' && url.searchParams.get('hizmet') === 'dis_yikama', { timeout: 15000 })
    const washVehicleCard = card('Kayıtlı Araçlarınız')
    await washVehicleCard.waitFor({ timeout: 10000 }).catch(() => {})
    if (await washVehicleCard.count()) {
      await page.getByText('Ford Focus', { exact: true }).waitFor()
      await nextIn('Kayıtlı Araçlarınız').click()
    }
    await card('Hizmetler').waitFor()
    await typeSelect().waitFor()
    await waitFlags(washBookingFlags, 'MIXED-H booking flags')
    await settle('MIXED-H booking')
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'MIXED-H: the booking holds car_wash')
    const washBusiness = card('Hizmetler').getByText(WASH_MIXED.name,{exact:true})
    await washBusiness.first().waitFor({ timeout: 15000 })
    assert.equal(await washBusiness.count(), 1, 'MIXED-H: 986 is preselected on the service step')
    assert.deepEqual(pageWrites, [], 'MIXED-H: nothing was written ' + JSON.stringify(pageWrites))
    await shot('MIXED-H-booking')
    report.MIXED_H = { mapHref: washMapHref, detailBookingHref: washDetailHref, bookingHref: page.url() }
    console.log(width, 'MIXED-H: map ' + washMapHref + ' | detail "Randevu Al" ' + washDetailHref + ' | booking ' + page.url())

    // ---- WASH-OFF: wash closed in the flags, industrial open (D1: the detail page never reads the wash flag) ----
    // The price list, its choices, the wash campaigns and a ?hizmet=dis_yikama link work whatever the flags say
    // about wash (mobile parity), for the industrial page with a wash price list (988) and for the wash-only
    // page (986) alike. The campaigns sit behind the row's discount button ("Mevcut İndirimler").
    Object.assign(fixture, { flags: flagsWith(['car_wash', 'roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES, rounds: CAMPAIGN_ROUNDS })
    const choicesSection = () => page.getByRole('region', { name: 'Hizmet seçimi', exact: true })
    const priceList = () => page.getByRole('heading', { name: 'Oto Yıkama Fiyat Listesi', exact: true })
    const washKeyLinks = () => page.locator('a[href*="hizmet="]')
    const detailRoute = id => page.locator('a[href^="/randevu?"][href*="serviceId=' + id + '"]')
    const chosenWash = () => choicesSection().locator('button[aria-label="Dış Yıkama"][aria-pressed="true"]')
    const choiceButtons = () => choicesSection().locator('button[aria-pressed]')
    const openDetail = async (provider, query, label) => {
      const start = flagReads.length
      const fetchStart = campaignFetches.length
      await page.goto(origin + '/servis-ara/' + provider.id + query, { waitUntil: 'domcontentloaded' })
      await page.getByRole('heading', { level: 2, name: provider.name, exact: true }).waitFor({ timeout: 15000 })
      await waitFlags(start, label + ' flags')
      await settle(label + ' page')
      if (!query.includes('hizmet=')) await openTab('Hizmetler')
      assert.equal(await page.getByRole('tab', { name: 'Hizmetler', exact: true }).getAttribute('aria-selected'), 'true', label + ': the services tab is open')
      await choicesSection().waitFor({ timeout: 15000 })
      assert.equal(await priceList().count(), 1, label + ': the wash price list is offered whatever the flags say (D1)')
      assert.ok(campaignFetches.length > fetchStart, label + ': the wash campaigns are fetched whatever the flags say (D1)')
    }
    // Opens the row's offers, reads the campaign's "Randevu Al" and closes the window again.
    const offerCta = async (title, label) => {
      assert.equal(await page.getByText(title, { exact: true }).count(), 0, label + ': the campaign is named in its window only')
      await choicesSection().getByRole('button', { name: 'Dış Yıkama: %10 indirim', exact: true }).click()
      const offers = page.getByRole('dialog', { name: 'Mevcut İndirimler', exact: true })
      await offers.getByRole('heading', { level: 3, name: title, exact: true }).waitFor()
      const enabled = await offers.getByRole('button', { name: 'Randevu Al', exact: true }).isEnabled()
      await shot(label.replace(' ', '-') + '-offers')
      await offers.getByRole('button', { name: 'Kapat', exact: true }).click()
      await offers.waitFor({ state: 'detached' })
      return enabled
    }
    const washOff = {}
    for (const [key, provider, campaignTitle] of [['industrial', CONTRA, CAMPAIGN_CONTRA.title], ['wash', WASH_MIXED, CAMPAIGN_WASH.title]]) {
      const label = 'WASH-OFF ' + key
      await openDetail(provider, '?hizmet=dis_yikama', label)
      await chosenWash().waitFor({ timeout: 15000 })
      const href = await hrefWith(detailRoute(provider.id), /tip=car_wash/, label + ': the wash-key link books under car_wash, the closed flag notwithstanding (D1)')
      assert.match(href, /hizmet=dis_yikama/, label + ': the chosen wash key rides along (D1) ' + href)
      assert.ok(await washKeyLinks().count() > 0, label + ': wash-key links exist (D1)')
      assert.equal(await page.getByRole('button', { name: 'Şu anda açık değil', exact: true }).count(), 0, label + ': the wash flag never closes the booking (D1)')
      await shot('WASH-OFF-' + key)
      assert.equal(await offerCta(campaignTitle, label), true, label + ': the campaign "Randevu Al" is enabled for a bookable provider (D1)')
      washOff[key] = { bookingHref: href, ctaEnabled: true }
    }
    // Without a key the wash-only page books as wash too.
    await openDetail(WASH_MIXED, '', 'WASH-OFF bare')
    washOff.bare = await hrefWith(detailRoute(WASH_MIXED.id), /tip=car_wash/, 'WASH-OFF bare: the wash-only provider books under car_wash (D1)')

    // ---- INDUSTRIAL-OFF: the provider's only type is closed, wash open ----
    // The gate that is left: 988 is industrial, so with that flag closed its page is read-only although it has
    // a wash price list and the link names a wash key. The list and the offers stay readable; no choice
    // buttons, no booking route from any surface, the offer's "Randevu Al" disabled, "Şu anda açık değil".
    Object.assign(fixture, { flags: flagsWith(['industrial', 'roadside', 'car_rental', 'insurance', 'all']) })
    await openDetail(CONTRA, '?hizmet=dis_yikama', 'INDUSTRIAL-OFF')
    const closedButton = page.getByRole('region', { name: 'Randevu', exact: true }).getByRole('button', { name: 'Şu anda açık değil', exact: true })
    await closedButton.waitFor({ timeout: 15000 })
    assert.equal(await closedButton.isDisabled(), true, 'INDUSTRIAL-OFF: the booking button is disabled')
    assert.equal(await closedButton.getAttribute('title'), 'Bu hizmet şu anda açık değil.', 'INDUSTRIAL-OFF: the button names its reason')
    assert.equal(await choiceButtons().count(), 0, 'INDUSTRIAL-OFF: no choice buttons for a provider whose every type is closed')
    assert.equal(await page.getByText(/hizmet seçildi/).count(), 0, 'INDUSTRIAL-OFF: the wash key of the link chooses nothing')
    assert.equal(await page.locator('a[href^="/randevu?"]').count(), 0, 'INDUSTRIAL-OFF: no booking route')
    if (lg) {
      await pickCalendarDay()
      await page.getByText('Bu işletme randevu kabul etmiyor.', { exact: true }).waitFor()
      assert.equal(await calendarSlots().count(), 0, 'INDUSTRIAL-OFF: no calendar slot')
    }
    await shot('INDUSTRIAL-OFF')
    assert.equal(await offerCta(CAMPAIGN_CONTRA.title, 'INDUSTRIAL-OFF'), false, 'INDUSTRIAL-OFF: the campaign "Randevu Al" is disabled for a closed provider')

    // ---- WASH-ON: the same pages with wash open are the control (the same wash surfaces as WASH-OFF) ----
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SERVICES, rounds: CAMPAIGN_ROUNDS })
    const washOn = {}
    for (const [key, provider, campaignTitle, query] of [['wash', WASH_MIXED, CAMPAIGN_WASH.title, '?hizmet=dis_yikama'], ['industrial', CONTRA, CAMPAIGN_CONTRA.title, '']]) {
      const label = 'WASH-ON ' + key
      await openDetail(provider, query, label)
      if (key === 'wash') {
        const href = await hrefWith(detailRoute(provider.id), /tip=car_wash/, label + ': the wash-key link books under car_wash')
        assert.match(href, /hizmet=dis_yikama/, label + ': the chosen wash key rides along ' + href)
        assert.ok(await washKeyLinks().count() > 0, label + ': wash-key links exist while wash is open')
        washOn[key] = { bookingHref: href, ctaEnabled: true }
      } else {
        washOn[key] = { bookingHref: await hrefWith(detailRoute(provider.id), TIP, label + ': the booking keeps industrial'), ctaEnabled: true }
      }
      await shot('WASH-ON-' + key)
      assert.equal(await offerCta(campaignTitle, label), true, label + ': the campaign "Randevu Al" is enabled while wash is open')
    }
    fixture.rounds = []
    report.WASH_OFF = washOff
    report.WASH_ON = washOn
    console.log(width, 'WASH-OFF: ' + JSON.stringify(washOff) + ' | INDUSTRIAL-OFF: closed, no route, offer disabled | WASH-ON: ' + JSON.stringify(washOn))

    // ---- PENDING: a detail page opened for a non-wash type while the flags are on their way ----
    // Before the flags only wash is known to be open, so a booking now would silently turn an industrial
    // request into a wash. Expected for the industrial (985) and the multi-type (987) provider: a disabled
    // "Yükleniyor…", no booking route and no calendar slot; then the industrial link, or, with industrial
    // closed, "Şu anda açık değil" (985) and the wash the provider also offers (987). A wash visitor never waits.
    const pendingReport = {}
    for (const [provider, open] of [[BUSINESSES.find(b => b.id === 985), true], [MULTI, true], [BUSINESSES.find(b => b.id === 985), false], [MULTI, false]]) {
      const label = 'PENDING ' + provider.id + (open ? ' open' : ' closed')
      Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all', ...(open ? [] : ['industrial'])]) })
      const release = await holdFlags()
      const start = flagReads.length
      await page.goto(origin + '/servis-ara/' + provider.id + '?tip=industrial', { waitUntil: 'domcontentloaded' })
      const booking = page.getByRole('region', { name: 'Randevu', exact: true })
      const waitingButton = booking.getByRole('button', { name: 'Yükleniyor…', exact: true })
      await waitingButton.waitFor({ timeout: 15000 })
      assert.equal(await waitingButton.isDisabled(), true, label + ': the booking waits for the flags')
      if (lg) {
        await pickCalendarDay()
        assert.equal(await calendarSlots().count(), 0, label + ': no calendar slot before the flags')
      }
      await page.waitForTimeout(500)
      assert.equal(flagReads.length, start, label + ': the flags are still on their way')
      assert.equal(await page.locator('a[href^="/randevu?"]').count(), 0, label + ': no booking route before the flags')
      if (open) await shot('PENDING-' + provider.id)
      await release()
      await waitFlags(start, label)
      if (open) pendingReport[label] = await hrefWith(detailRoute(provider.id), TIP, label + ': the industrial booking opens with the flags')
      else if (provider === MULTI) pendingReport[label] = await hrefWith(detailRoute(provider.id), /tip=car_wash/, label + ': the closed type falls back to the wash this provider also offers')
      else {
        await booking.getByRole('button', { name: 'Şu anda açık değil', exact: true }).waitFor()
        assert.equal(await page.locator('a[href^="/randevu?"]').count(), 0, label + ': a closed provider keeps no booking route')
        pendingReport[label] = 'Şu anda açık değil'
      }
    }
    const releaseWash = await holdFlags()
    const washPendingFlags = flagReads.length
    await page.goto(origin + '/servis-ara/' + WASH_MIXED.id, { waitUntil: 'domcontentloaded' })
    pendingReport.wash = await hrefWith(detailRoute(WASH_MIXED.id), /tip=car_wash/, 'PENDING wash: a wash visitor books before the flags arrive (D1)')
    assert.equal(flagReads.length, washPendingFlags, 'PENDING wash: the flags are still on their way')
    await releaseWash()
    await waitFlags(washPendingFlags, 'PENDING wash')
    report.PENDING = pendingReport
    console.log(width, 'PENDING: ' + JSON.stringify(pendingReport))

    // ---- GATE: the flags are still pending while the suggestions are already fetched ----
    // Hero.tsx:255-258 returns the list unfiltered while enabledRef is undefined (matchServices) and the
    // click guard (368-370) is off while restricted is false, so a closed suggestion is selectable before
    // the flags answer. Expected: nothing selectable while pending (no navigation), and once the flags
    // arrive the open match appears without retyping (the re-filter effect, 259-269).
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0 })
    const releaseHero = await holdFlags()
    const gateFlags = flagReads.length
    const heroReady = page.waitForResponse(r => new URL(r.url()).pathname === '/api/categories')
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroReady
    await heroService.waitFor({ timeout: 30000 })
    const gateTyped = await typeAndAwait('Çekici')
    assert.equal(flagReads.length, gateFlags, 'GATE: the flags are still pending after the suggestion answer ' + JSON.stringify(flagReads))
    const gatePending = await readSuggestions()
    // Whatever is on screen while pending, the closed roadside business must not navigate when clicked.
    const gateButton = serviceButton('Kuzey Çekici')
    if (await gateButton.count()) {
      await gateButton.click()
      await page.waitForTimeout(600)
      assert.equal(new URL(page.url()).pathname, '/', 'GATE: a closed suggestion is not selectable while the flags are pending ' + page.url())
      assert.ok(!searches.some(entry => entry.q === 'Kuzey Çekici'), 'GATE: the refused click searched nothing ' + JSON.stringify(searches))
    }
    // Release: the flags arrive while the visitor still sees "Çekici" in the field; the list on screen is
    // re-filtered without retyping (the re-filter effect, 259-269). That query's only match is closed, so
    // it must empty; a fresh "Usta" then shows the open match under the resolved flags.
    assert.deepEqual(gatePending.all, [], 'No suggestion before flags resolve')
    await releaseHero()
    await waitFlags(gateFlags, 'GATE flags released')
    await page.waitForTimeout(400)
    const gateAfterRelease = await readSuggestions()
    assert.ok(!gateAfterRelease.services.includes('Kuzey Çekici'), 'GATE: after the flags arrive the closed suggestion is gone without retyping ' + JSON.stringify(gateAfterRelease))
    assert.ok(!gateAfterRelease.all.includes(TOW.name), 'GATE: the closed roadside category is gone too ' + JSON.stringify(gateAfterRelease))
    await typeAndAwait('Usta')
    const gateOpen = await readSuggestions()
    assert.ok(gateOpen.services.includes('Usta Motor Servisi'), 'GATE: the open match appears once the flags are in ' + JSON.stringify(gateOpen))
    await shot('GATE')
    report.GATE = { pending: gatePending, afterRelease: gateAfterRelease, open: gateOpen }
    console.log(width, 'GATE: pending ' + JSON.stringify(gatePending.services) + ' -> after release ' + JSON.stringify(gateAfterRelease.services) + ' -> "Usta" ' + JSON.stringify(gateOpen.services))

    // ---- SIXTH: the five best-rated matches are closed, the sixth is open ----
    // Hero.tsx:319-324 sliced the API answer to five before filtering, so the open sixth never showed.
    // Expected: the real /api/services/search?q=Filo answer is ordered 701..706 (rating desc), the
    // suggestion list holds the open industrial one only, clicking it lands on q + tip=industrial with
    // that business visible.
    Object.assign(fixture, { flags: flagsWith(['roadside', 'car_rental', 'insurance', 'all']), flagDelay: 0, services: SIXTH_SERVICES })
    const sixthFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(sixthFlags, 'SIXTH flags')
    const sixthAnswer = await typeAndAwait('Filo')
    assert.deepEqual(sixthAnswer.ids, [701, 702, 703, 704, 705, 706], 'SIXTH: the real suggestion answer lists all six, best rated first ' + JSON.stringify(sixthAnswer))
    const sixthOffers = await readSuggestions()
    assert.deepEqual(sixthOffers.services, ['Filo Servis Sanayi'], 'SIXTH: only the open sixth is suggested; the five closed ones ahead of it are not ' + JSON.stringify(sixthOffers))
    const sixthStart = searches.length
    await serviceButton('Filo Servis Sanayi').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Filo Servis Sanayi' && url.searchParams.get('tip') === 'industrial', { timeout: 15000 })
    await araType().waitFor()
    await settle('SIXTH landed')
    const sixthSearches = searches.slice(sixthStart)
    assert.ok(sixthSearches.length > 0 && sixthSearches.every(entry => entry.q === 'Filo Servis Sanayi' && entry.categoryType === 'industrial'), 'SIXTH: the click searches q under the industrial tip ' + JSON.stringify(sixthSearches))
    const sixthResults = searchLog.filter(entry => entry.params.q === 'Filo Servis Sanayi').map(entry => entry.ids)
    assert.ok(sixthResults.length > 0 && sixthResults.every(ids => ids.includes(706) && !ids.some(id => [701, 702, 703, 704, 705].includes(id))), 'SIXTH: the result lists the open business only ' + JSON.stringify(sixthResults))
    await cards().first().waitFor({ timeout: 10000 })
    const sixthVisible = (await cards().allTextContents()).map(text => text.trim())
    assert.ok(sixthVisible.includes('Filo Servis Sanayi'), 'SIXTH: the enabled result is visible ' + JSON.stringify(sixthVisible))
    assert.ok(!sixthVisible.some(name => name.includes('Filo Çekici')), 'SIXTH: no closed business is listed ' + JSON.stringify(sixthVisible))
    await shot('SIXTH-landed')
    report.SIXTH = { answer: sixthAnswer, offers: sixthOffers, searches: sixthSearches, results: sixthResults, visible: sixthVisible }
    console.log(width, 'SIXTH: "Filo" answer ' + JSON.stringify(sixthAnswer.ids) + ' offers ' + JSON.stringify(sixthOffers.services) + ' -> ' + JSON.stringify(sixthSearches) + ' results ' + JSON.stringify(sixthResults) + ' visible ' + JSON.stringify(sixthVisible))

    // ---- ALLW: "all" + car_wash open, every other mode closed (roadside incl. the null 3144) ----
    // serviceCategory.ts:61 lets every category through as soon as "all" is enabled (a closed roadside
    // category included) and :79 hands a closed category the first open type, so its link lands on car_wash.
    // Expected: the closed roadside business and category are never suggested, the 3144 and industrial
    // category links are absent, the wash category stays linked under car_wash, and a clicked wash
    // suggestion opens q + tip=car_wash whose filtered results include that provider.
    Object.assign(fixture, { flags: flagsWith(['industrial', 'roadside', 'car_rental', 'insurance']), flagDelay: 0, services: SERVICES })
    const allwFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(allwFlags, 'ALLW hero flags')
    await typeAndAwait('Çekici')
    const allwClosed = await readSuggestions()
    assert.ok(!allwClosed.services.includes('Kuzey Çekici'), 'ALLW: the closed roadside business is never suggested ' + JSON.stringify(allwClosed))
    assert.ok(!allwClosed.all.includes(TOW.name), 'ALLW: the null-typed 3144 category of a closed mode is never suggested, "all" being open notwithstanding ' + JSON.stringify(allwClosed))
    await typeAndAwait('Motor')
    const allwIndustrial = await readSuggestions()
    assert.ok(!allwIndustrial.services.some(name => name === 'Usta Motor Servisi'), 'ALLW: the closed industrial business is never suggested ' + JSON.stringify(allwIndustrial))
    assert.ok(!allwIndustrial.all.includes(MOTOR.name), 'ALLW: the closed industrial category is never suggested ' + JSON.stringify(allwIndustrial))
    const allwWash = await typeAndAwait('Yıkama')
    const allwWashOffers = await readSuggestions()
    assert.ok(allwWashOffers.services.includes('Parlak Yıkama'), 'ALLW: the open wash business is suggested for "Yıkama" ' + JSON.stringify(allwWashOffers))
    assert.ok(allwWashOffers.services.every(name => BUSINESSES.some(business => business.name === name && WASH_PROVIDERS.includes(business.id))), 'ALLW: only wash businesses are suggested ' + JSON.stringify(allwWashOffers))
    assert.ok(!allwWashOffers.all.includes(MOTOR.name), 'ALLW: a closed industrial category is not attached to a wash suggestion ' + JSON.stringify(allwWashOffers))
    // Click the wash suggestion: q + tip=car_wash, filtered results including that provider.
    const allwStart = searches.length
    await serviceButton('Parlak Yıkama').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Parlak Yıkama' && url.searchParams.get('tip') === 'car_wash', { timeout: 15000 })
    await araType().waitFor()
    await settle('ALLW landed')
    const allwSearches = searches.slice(allwStart)
    assert.ok(allwSearches.length > 0 && allwSearches.every(entry => entry.q === 'Parlak Yıkama' && entry.categoryType === 'car_wash'), 'ALLW: the click searches q under the car_wash tip ' + JSON.stringify(allwSearches))
    const allwResults = searchLog.filter(entry => entry.params.q === 'Parlak Yıkama' && entry.params.categoryType === 'car_wash').map(entry => entry.ids)
    assert.ok(allwResults.length > 0 && allwResults.every(ids => ids.includes(981) && ids.every(id => WASH_PROVIDERS.includes(id))), 'ALLW: the filtered results include the provider and wash businesses only ' + JSON.stringify(allwResults))
    await cards().first().waitFor({ timeout: 10000 })
    const allwVisible = (await cards().allTextContents()).map(text => text.trim())
    assert.ok(allwVisible.includes('Parlak Yıkama'), 'ALLW: the clicked provider is visible ' + JSON.stringify(allwVisible))
    assert.equal(await araType().inputValue(), 'car_wash', 'ALLW: the landing keeps car_wash selected')
    await shot('ALLW-landed')
    // A free-text submit naming the closed industrial business (servis-ara/page.tsx:628 filters by
    // serviceTypes only while "all" is off): with "all" + wash open the closed 985 must still be hidden.
    const allwFreeFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await heroService.waitFor({ timeout: 30000 })
    await waitFlags(allwFreeFlags, 'ALLW free-text flags')
    await typeAndAwait('Usta Motor Servisi')
    const allwFreeStart = searches.length
    await heroForm.locator('button[type=submit]').click()
    await page.waitForURL(url => url.pathname === '/servis-ara' && url.searchParams.get('q') === 'Usta Motor Servisi', { timeout: 15000 })
    await araType().waitFor()
    await settle('ALLW free-text landed')
    const allwFreeSearches = searches.slice(allwFreeStart)
    assert.ok(allwFreeSearches.length > 0, 'ALLW free text: the submitted query searched ' + JSON.stringify(allwFreeSearches))
    assert.equal(await araNotice().count(), 0, 'ALLW free text: no notice')
    const allwFreeAnswers = searchLog.filter(entry => entry.params.q === 'Usta Motor Servisi' && !('city' in entry.params)).map(entry => entry.ids)
    const allwFreeVisible = (await cards().allTextContents()).map(text => text.trim())
    assert.ok(!allwFreeVisible.includes('Usta Motor Servisi'), 'ALLW free text: the closed industrial business is hidden although the API answer names it ' + JSON.stringify({ answers: allwFreeAnswers, visible: allwFreeVisible }))
    assert.ok(!allwFreeVisible.some(name => name === 'Kuzey Çekici' || name === 'Güney Destek'), 'ALLW free text: no closed roadside business is listed ' + JSON.stringify(allwFreeVisible))
    await page.waitForTimeout(600)
    assert.ok(!(await cards().allTextContents()).map(text => text.trim()).includes('Usta Motor Servisi'), 'ALLW free text: 985 stays hidden after settling')
    await shot('ALLW-free-text')
    report.ALLW_FREE_TEXT = { searches: allwFreeSearches, answers: allwFreeAnswers, visible: allwFreeVisible }
    console.log(width, 'ALLW free text: "Usta Motor Servisi" -> ' + JSON.stringify(allwFreeSearches) + ' answers ' + JSON.stringify(allwFreeAnswers) + ' visible ' + JSON.stringify(allwFreeVisible))
    // Categories.tsx: the closed modes' category links are absent, the wash category keeps its car_wash link.
    const allwCatFlags = flagReads.length
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await waitFlags(allwCatFlags, 'ALLW home flags')
    const allwLinks = page.locator('a.glass-card[href^="/servis-ara?"]')
    await allwLinks.first().waitFor({ timeout: 30000 })
    assert.equal(await allwLinks.filter({ hasText: TOW.name }).count(), 0, 'ALLW: the 3144 category link of the closed roadside mode is absent, not re-typed onto car_wash ' + JSON.stringify(await allwLinks.evaluateAll(links => links.map(link => link.getAttribute('href')))))
    assert.equal(await allwLinks.filter({ hasText: MOTOR.name }).count(), 0, 'ALLW: the closed industrial category link is absent')
    const washCategory = allwLinks.filter({ hasText: WASH.name })
    assert.equal(await washCategory.count(), 1, 'ALLW: the wash category keeps its link')
    assert.match(await washCategory.first().getAttribute('href'), /kategori=Oto\+Y%C4%B1kama&tip=car_wash|kategori=Oto%20Y%C4%B1kama&tip=car_wash/, 'ALLW: the wash category link names car_wash ' + await washCategory.first().getAttribute('href'))
    await shot('ALLW-categories')
    report.ALLW = { closed: allwClosed, industrial: allwIndustrial, wash: allwWashOffers, searches: allwSearches, results: allwResults, visible: allwVisible, categoryLinks: await allwLinks.evaluateAll(links => links.map(link => link.getAttribute('href'))) }
    console.log(width, 'ALLW: "Çekici" ' + JSON.stringify(allwClosed.all) + ' "Motor" ' + JSON.stringify(allwIndustrial.all) + ' "Yıkama" ' + JSON.stringify(allwWashOffers.services) + ' | click -> ' + JSON.stringify(allwSearches) + ' results ' + JSON.stringify(allwResults) + ' | links ' + JSON.stringify(report.ALLW.categoryLinks))

    // ---- DELAY: the flags answer late; no provider request before they do ----
    // The mock holds /remote-configs for 3.5 s; api/mobil reads it with a 4 s timeout, so the answer still
    // arrives. /servis-ara?tip=roadside opens with the flags on their way: its typed search is parked
    // (page.tsx:556-559), and once the flags arrive the closed type is emptied with its notice, no search.
    Object.assign(fixture, { flags: flagsWith(['roadside']), flagDelay: 0, services: SERVICES })
    const releaseSearch = await holdFlags()
    const delayStart = searches.length
    const delayFlags = await openAraEarly('?tip=roadside')
    await page.waitForTimeout(2500)
    assert.equal(flagReads.length, delayFlags, 'DELAY: the flags have not answered yet ' + JSON.stringify(flagReads))
    assert.deepEqual(searches.slice(delayStart), [], 'DELAY: /servis-ara sent no provider request before the flags answered ' + JSON.stringify(searches.slice(delayStart)))
    await releaseSearch()
    await waitFlags(delayFlags, 'DELAY ara')
    await settle('DELAY ara')
    assert.equal(await araType().inputValue(), '', 'DELAY: once the flags arrive the closed type is emptied')
    await araNotice().waitFor()
    const delayNotice = (await araNotice().textContent()).trim()
    assert.equal(delayNotice, 'Bu hizmet şu anda açık değil.', 'DELAY: the closed typed link ends on its notice ' + JSON.stringify(delayNotice))
    const delayAraSearches = searches.slice(delayStart)
    assert.deepEqual(delayAraSearches, [], 'DELAY: the closed typed link never searched, before or after the flags ' + JSON.stringify(delayAraSearches))
    await shot('DELAY-ara')
    // /randevu: the wash list does not wait for the flags (D1); nothing but wash is searched before or after.
    const releaseBooking = await holdFlags()
    const delayBookingStart = searches.length
    const delayBookingFlags = flagReads.length
    await page.goto(origin + '/randevu', { waitUntil: 'domcontentloaded' })
    await card('Kayıtlı Araçlarınız').waitFor()
    await nextIn('Kayıtlı Araçlarınız').click()
    await card('Hizmetler').waitFor()
    await page.waitForTimeout(1500)
    assert.equal(flagReads.length, delayBookingFlags, 'DELAY: the booking flags have not answered yet ' + JSON.stringify(flagReads))
    const delayPending = searches.slice(delayBookingStart)
    assert.ok(delayPending.length > 0 && delayPending.every(entry => entry.wash === '1' && !('categoryType' in entry)), 'DELAY: before the flags /randevu lists wash and nothing else (D1) ' + JSON.stringify(delayPending))
    assert.deepEqual(await typeValues(), ['', 'car_wash'], 'DELAY: before the flags wash is the only type on offer (D1)')
    await releaseBooking()
    await waitFlags(delayBookingFlags, 'DELAY booking')
    await settle('DELAY booking')
    assert.equal(await typeSelect().inputValue(), 'car_wash', 'DELAY: the booking page keeps the open wash default once the flags arrive')
    const delayBookingSearches = searches.slice(delayBookingStart)
    assert.ok(delayBookingSearches.length > 0 && delayBookingSearches.every(entry => entry.wash === '1' && !('categoryType' in entry)), 'DELAY: after the flags only the wash list was searched ' + JSON.stringify(delayBookingSearches))
    await shot('DELAY-booking')
    // A booking link for another type: no provider request, and never a wash one, until the flags are in.
    const releaseTyped = await holdFlags()
    const typedStart = searches.length
    const typedFlags = flagReads.length
    const typedDetails = detailReads.length
    await page.goto(origin + '/randevu?serviceId=985&tip=industrial', { waitUntil: 'domcontentloaded' })
    await card('Kayıtlı Araçlarınız').waitFor()
    await nextIn('Kayıtlı Araçlarınız').click()
    await card('Hizmetler').waitFor()
    await page.waitForTimeout(1500)
    assert.equal(flagReads.length, typedFlags, 'DELAY typed: the flags have not answered yet')
    assert.deepEqual(searches.slice(typedStart), [], 'DELAY typed: an industrial booking link searches nothing before the flags ' + JSON.stringify(searches.slice(typedStart)))
    await releaseTyped()
    await waitFlags(typedFlags, 'DELAY typed')
    await settle('DELAY typed')
    assert.equal(await typeSelect().inputValue(), 'industrial', 'DELAY typed: the link keeps its type once the flags arrive')
    const typedSearches = searches.slice(typedStart)
    assert.ok(typedSearches.length > 0 && typedSearches.every(entry => entry.categoryType === 'industrial' && !('wash' in entry)), 'DELAY typed: only industrial was searched ' + JSON.stringify(typedSearches))
    await shot('DELAY-typed')
    // Mobile parity: the business a booking link names is read with the signed-in visitor's JWT.
    const typedReads = detailReads.slice(typedDetails).filter(read => read.id === 985)
    assert.ok(typedReads.length > 0 && typedReads.every(read => read.authorization === 'Bearer ' + JWT), 'DELAY typed: the linked business is read with the visitor JWT ' + JSON.stringify(detailReads.slice(typedDetails)))
    assert.ok(detailReads.every(read => read.authorization === null || read.authorization === 'Bearer ' + JWT), 'no detail request carried another credential (never the server token)')
    report.DELAY = { controlledRelease: true, notice: delayNotice, araSearches: delayAraSearches, bookingSearches: delayBookingSearches }
    console.log(width, 'DELAY: /servis-ara before+after searches ' + JSON.stringify(delayAraSearches) + ' notice "' + delayNotice + '" | /randevu after flags ' + JSON.stringify(delayBookingSearches))

    assert.deepEqual(writes, [], 'nothing was written to the fixture Strapi ' + JSON.stringify(writes))
    assert.deepEqual(serverErrors, [], 'no unexpected 5xx ' + JSON.stringify(serverErrors))
    assert.deepEqual(errors, [], 'page errors ' + JSON.stringify(errors))
    fs.writeFileSync(path.join(out, `service-entry-${width}.json`), JSON.stringify({ width, ...report, searches, searchLog, flagReads, writes, serverErrors, errors }, null, 2))
  } catch (error) {
    await shot('FAIL').catch(() => {})
    console.error('service-entry', width, { url: page.url(), searches, searchLog: searchLog.slice(-6), flagReads, writes, report })
    throw error
  } finally {
    await context.close()
  }
}

// The acceptance list of the service detail page (docs/panel-parity/raw/p11-p14-spec.json, review.groups[2]),
// as a guest. Its own context: the 500 it asks for must not count as an unexpected one in runServiceEntry.
async function runDetailAcceptance(browser, origin, width) {
  fs.mkdirSync(out, { recursive: true })
  const lg = width >= 1024
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  const errors = [], serverErrors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', response => { if (response.status() >= 500) serverErrors.push(new URL(response.url()).pathname) })
  // The photos live on the production host: the optimizer is answered here, nothing leaves the loopback.
  await page.route('**/_next/image**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#7aa5c9"/></svg>' }))
  await page.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('th-home-tour-guest', 'done')
  })
  const shot = (label, options) => page.screenshot({ path: path.join(out, `detail-${width}-${label}.png`), ...options })
  const h1 = name => page.getByRole('heading', { level: 1, name, exact: true })
  const heading = name => page.getByRole('heading', { level: 2, name, exact: true })
  const tab = name => page.getByRole('tab', { name, exact: true })
  const bar = page.getByRole('region', { name: 'Randevu', exact: true })
  const box = async locator => { const b = await locator.boundingBox(); assert.ok(b, 'visible ' + locator); return b }
  const label = 'DETAIL ' + width
  try {
    Object.assign(fixture, { flags: FLAGS_ON, flagDelay: 0, services: [...SERVICES, row(RICH), row(PLAIN)], rounds: [], failDetail: 0 })
    const guestDetails = detailReads.length
    const reviewsAnswer = page.waitForResponse(response => new URL(response.url()).pathname === '/api/services/' + RICH.id + '/reviews')
    await page.goto(origin + '/servis-ara/' + RICH.id)
    await heading(RICH.name).waitFor()
    // P19: the one h1 is the panel title (mobile service-detail.tsx:934); the business name stays on the cover as an h2.
    await h1('Servis Detayı').waitFor()
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, label + ': one h1, the panel title')
    assert.equal(await page.locator('main h1 + p').innerText(), 'Hizmet bilgileri ve randevu', label + ': the panel subtitle')
    // Reviews: the public name only; no username, e-mail or phone in the answer.
    const reviewsText = await (await reviewsAnswer).text()
    assert.deepEqual(JSON.parse(reviewsText).data.map(review => [review.id, review.user.name, review.comment]), [[32, 'Müşteri', null], [31, 'Ayşe Y.', 'Akdeniz yorumu: çok temiz.']], label + ': reviewer names')
    for (const secret of ['username', 'gizli-kullanici', 'fixture.invalid', 'Yılmaz']) assert.ok(!reviewsText.includes(secret), label + ': the reviews JSON holds no ' + secret)

    // Hero, three actions, four tabs, one panel.
    await page.getByRole('button', { name: 'Paylaş', exact: true }).waitFor()
    const actions = [page.getByRole('link', { name: 'Yol Tarifi', exact: true }), page.getByRole('button', { name: 'Kampanyalar', exact: true }), page.getByRole('button', { name: 'Favorilere ekle', exact: true })]
    const actionBoxes = []
    for (const action of actions) { assert.equal(await action.count(), 1, label + ': one of each quick action'); actionBoxes.push(await box(action)) }
    assert.ok(actionBoxes.every(b => Math.abs(b.y - actionBoxes[0].y) <= 1 && b.height >= 44), label + ': the quick actions share one row ' + JSON.stringify(actionBoxes))
    assert.equal((await actions[2].innerText()).trim(), 'Favori', label + ': the heart shows its state')
    assert.deepEqual((await page.getByRole('tablist', { name: 'Servis bölümleri' }).getByRole('tab').allTextContents()), ['Genel Bakış', 'Hizmetler', 'Yorumlar', 'Fotoğraflar'], label + ': the four tabs')
    assert.equal(await tab('Genel Bakış').getAttribute('aria-selected'), 'true', label + ': a plain link opens the overview')
    assert.equal(await page.getByRole('tabpanel').count(), 1, label + ': one tab panel')

    const noOverflow = async name => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), label + ' ' + name + ': no horizontal scroll')
    const noPhone = async name => assert.equal(await page.evaluate(() => /555\s*0100/.test(document.documentElement.innerText) || !!document.querySelector('main a[href^="tel:"]')), false, label + ' ' + name + ': the business phone is not shown')
    // Below lg the bar reaches the screen edge behind the tab bar (its colour fills the notch), its controls stay
    // above the tab bar and the end of the document scrolls clear of it.
    // The service page is a sub page: the tab bar is drawn on the tab roots only (panelTabs.ts isTabBarPath), so
    // there is none below lg and the bar ends with the screen.
    const checkBar = async name => {
      const position = await bar.evaluate(el => getComputedStyle(el).position)
      if (lg) return assert.equal(position, 'static', label + ' ' + name + ': no fixed bar from lg')
      assert.equal(position, 'fixed', label + ' ' + name + ': the booking bar is fixed')
      assert.equal(await page.locator('nav[aria-label="Uygulama"]').filter({ visible: true }).count(), 0, label + ' ' + name + ': a sub page draws no tab bar below lg')
      const barBox = await box(bar)
      assert.ok(barBox.x === 0 && Math.abs(barBox.width - width) <= 1, label + ' ' + name + ': the bar has the full width ' + JSON.stringify(barBox))
      const edge = await page.evaluate(() => innerHeight)
      assert.ok(Math.abs(barBox.y + barBox.height - edge) <= 2, label + ' ' + name + ': without a tab bar the bar ends with the screen ' + JSON.stringify([barBox, edge]))
      const controls = await bar.locator('a, button').evaluateAll(list => list.filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect().bottom))
      // Without a tab bar the page's own bar keeps its padding only (pb-[calc(1.5rem+…)], no 65px strip): the controls end on it.
      const padding = await bar.evaluate(el => parseFloat(getComputedStyle(el).paddingBottom))
      const lowest = Math.max(...controls)
      assert.ok(padding < 65 && controls.length > 0 && Math.abs(edge - lowest - padding) <= 1, label + ' ' + name + ': no strip under the controls, the bar ends with the screen ' + JSON.stringify([controls, padding, edge]))
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
      await page.waitForTimeout(200)
      const end = await page.evaluate(() => {
        const fixed = el => { for (let at = el; at; at = at.parentElement) if (getComputedStyle(at).position === 'fixed') return true; return false }
        return Math.max(...[...document.querySelectorAll('main p, main h2, main button, main a, main dd, footer a, footer p')].filter(el => el.getClientRects().length && !fixed(el)).map(el => el.getBoundingClientRect().bottom))
      })
      assert.ok(end <= (await box(bar)).y + 1, label + ' ' + name + ': the last content is not covered ' + end + ' ' + JSON.stringify(barBox))
      await shot(name + '-end')
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.waitForTimeout(100)
    }
    const calendar = heading('Randevu Takvimi'), breadcrumb = page.getByRole('navigation', { name: 'Sayfa yolu', exact: true })
    await heading('Çalışma saatleri').waitFor()
    for (const name of ['Konum', 'Çalışma saatleri']) assert.equal(await heading(name).count(), 1, label + ': one "' + name + '"')
    assert.deepEqual([await calendar.count(), await breadcrumb.count()], [1, lg ? 1 : 0], label + ': the calendar on every width, the breadcrumb from lg')
    assert.equal(await bar.getByRole('button', { name: 'Soru Sor', exact: true }).count(), 1, label + ': without a choice the bar offers "Soru Sor"')
    assert.match(await bar.getByRole('link', { name: 'Randevu Oluştur', exact: true }).getAttribute('href'), new RegExp('serviceId=' + RICH.id + '&tip=car_wash$'), label + ': and "Randevu Oluştur"')
    await noPhone('overview')
    await noOverflow('overview')
    await shot('overview')
    await shot('overview-full', { fullPage: true })
    const summary = await box(page.getByRole('region', { name: 'Özet', exact: true }))
    const hours = await box(heading('Çalışma saatleri').locator('xpath=..'))
    if (width >= 768) assert.ok(hours.x >= summary.x + summary.width && hours.y < summary.y + summary.height, label + ': the hours stand beside the metrics ' + JSON.stringify([summary, hours]))
    else assert.ok(hours.y >= summary.y + summary.height, label + ': one column on the phone')
    if (lg) {
      const side = await box(bar), tabs = await box(page.getByRole('tablist', { name: 'Servis bölümleri' }))
      const place = await box(heading('Konum'))
      assert.ok(side.x >= tabs.x + tabs.width, label + ': the booking card is in the right column')
      assert.ok(side.y < place.y && place.y < hours.y + hours.height, label + ': the booking card comes first')
      assert.equal(await bar.locator('xpath=..').evaluate(el => getComputedStyle(el).position), 'sticky', label + ': the right column is sticky')
      await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }))
      await page.waitForTimeout(200)
      const stuck = await box(bar)
      assert.ok(stuck.y >= 0 && stuck.y < 60, label + ': the booking card stays in view while scrolling ' + JSON.stringify(stuck))
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    }
    await checkBar('overview')

    // The other tabs: one panel each time; the right column keeps its place from lg and leaves with the overview below it.
    await tab('Yorumlar').click()
    const panelOf = page.getByRole('tabpanel')
    await panelOf.getByText('Ayşe Y.', { exact: true }).waitFor()
    assert.equal(await panelOf.getByText('Yorum yok', { exact: true }).count(), 1, label + ': a rating without text says "Yorum yok"')
    assert.equal(await panelOf.getByText('Müşteri', { exact: true }).count(), 1, label + ': a reviewer without a name is "Müşteri"')
    assert.equal(await page.getByText(/gizli-kullanici/).count(), 0, label + ': no username on the page')
    await noOverflow('reviews')
    await shot('reviews')
    await tab('Fotoğraflar').click()
    const photos = panelOf.getByRole('link')
    await photos.nth(3).waitFor()
    const columns = new Set(await photos.evaluateAll(links => links.map(link => Math.round(link.getBoundingClientRect().x)))).size
  // The gallery is three columns up to xl and four from xl (servis-ara/[id] "grid-cols-3 … xl:grid-cols-4", since
  // 5702afb; before, two on the phone and three from md).
  assert.equal(columns, width >= 1280 ? 4 : 3, label + ': photo columns')
    assert.equal(await page.getByRole('tabpanel').count(), 1, label + ': still one tab panel')
    for (const name of ['Konum', 'Çalışma saatleri']) assert.equal(await heading(name).count(), lg ? 1 : 0, label + ': "' + name + '" on another tab')
    await noOverflow('photos')
    await shot('photos')

    // The wash link: services tab, the pressed service, the bar with its total.
    await page.goto(origin + '/servis-ara/' + RICH.id + '?hizmet=dis_yikama')
    await page.getByRole('button', { name: 'Dış Yıkama', exact: true, pressed: true }).waitFor()
    assert.equal(await tab('Hizmetler').getAttribute('aria-selected'), 'true', label + ': a wash link opens the services tab')
    await bar.getByText('1 hizmet seçildi', { exact: true }).waitFor()
    await bar.getByText('KDV Dahil').waitFor()
    assert.equal(await bar.getByRole('button', { name: 'Soru Sor', exact: true }).count(), 0, label + ': the total replaces "Soru Sor"')
    const washHref = new URL(await bar.getByRole('link', { name: 'Devam Et', exact: true }).getAttribute('href'), origin)
    assert.deepEqual([washHref.pathname, washHref.searchParams.get('serviceId'), washHref.searchParams.get('tip'), washHref.searchParams.get('hizmet')], ['/randevu', String(RICH.id), 'car_wash', 'dis_yikama'], label + ': the booking link keeps hizmet and tip')
    await noPhone('services')
    await noOverflow('services')
    await shot('services')
    await checkBar('services')

    // Switching businesses in the app: the first one's name, text, prices and reviews are gone while the second loads.
    const hold = id => {
      let release
      const pending = new Promise(resolve => { release = resolve })
      const match = url => url.pathname === '/api/services/' + id
      return page.route(match, async route => { await pending; await route.continue().catch(() => {}) }).then(() => async () => { release(); await page.waitForTimeout(100); await page.unroute(match) })
    }
    const goTo = href => page.evaluate(to => window.next.router.push(to), href)
    const nothingOf = async (business, name) => assert.equal(await page.getByText(new RegExp(business.name.split(' ')[0])).count(), 0, label + ' ' + name + ': nothing of ' + business.name + ' is shown')
    await page.goto(origin + '/servis-ara/' + RICH.id)
    await page.getByText('Akdeniz yorumu: çok temiz.').waitFor()
    const releasePlain = await hold(PLAIN.id)
    await goTo('/servis-ara/' + PLAIN.id)
    await page.waitForURL('**/servis-ara/' + PLAIN.id)
    await page.getByRole('status').filter({ hasText: 'Yükleniyor...' }).first().waitFor()
    await nothingOf(RICH, 'while loading')
    await releasePlain()
    await heading(PLAIN.name).waitFor()
    await nothingOf(RICH, 'after loading')
    await tab('Yorumlar').click()
    await page.getByRole('tabpanel').getByText('Henüz yorum yok', { exact: true }).waitFor()
    // A late answer of the business left behind never replaces the current one.
    const releaseRich = await hold(RICH.id)
    await goTo('/servis-ara/' + RICH.id)
    await page.waitForURL('**/servis-ara/' + RICH.id)
    await goTo('/servis-ara/' + PLAIN.id)
    await page.waitForURL('**/servis-ara/' + PLAIN.id)
    await heading(PLAIN.name).waitFor()
    await releaseRich()
    await page.waitForTimeout(500)
    await heading(PLAIN.name).waitFor()
    await nothingOf(RICH, 'after a late answer')

    // Failures: a 500 can be retried in place, an unknown business is its own page.
    assert.deepEqual(serverErrors, [], label + ': no 5xx before the asked one')
    fixture.failDetail = RICH.id
    await page.goto(origin + '/servis-ara/' + RICH.id)
    await h1('Servis bilgileri yüklenemedi').waitFor()
    await shot('error')
    fixture.failDetail = 0
    await page.getByRole('button', { name: 'Tekrar dene', exact: true }).click()
    await heading(RICH.name).waitFor()
    assert.deepEqual([...new Set(serverErrors)], ['/api/services/' + RICH.id], label + ': only the asked 500')
    await page.goto(origin + '/servis-ara/999999')
    await h1('Servis Bulunamadı').waitFor()
    assert.equal(await page.getByRole('button', { name: 'Tekrar dene', exact: true }).count(), 0, label + ': nothing to retry for an unknown business')
    await shot('missing')
    // Mobile parity: a guest's detail requests (first read, switch, 500, retry, unknown id) reach Strapi with no credential at all.
    const guestReads = detailReads.slice(guestDetails)
    assert.ok(guestReads.some(read => read.id === RICH.id) && guestReads.some(read => read.id === 999999), label + ': the guest detail requests were seen ' + JSON.stringify(guestReads))
    assert.deepEqual(guestReads.filter(read => read.authorization !== null), [], label + ': a guest detail request carries no Authorization header')
    assert.deepEqual(errors, [], label + ': page errors ' + JSON.stringify(errors))
    console.log(width, 'PASS detail acceptance: hero, 3 actions, 4 tabs, booking bar, columns, photos ' + columns + ', wash link, switch, late answer, 500 + retry, 404, reviews')
  } catch (error) {
    await shot('FAIL').catch(() => {})
    console.error('detail acceptance', width, { url: page.url(), errors, serverErrors })
    throw error
  } finally {
    fixture.failDetail = 0
    fixture.services = SERVICES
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
    process.env.STRAPI_API_TOKEN = ['loopback', 'fixture'].join('-')
    process.env.NODE_ENV = 'production'
    const app = require('next')({ dev: false, hostname: '127.0.0.1' })
    const server = http.createServer(app.getRequestHandler())
    let browser
    try {
      await app.prepare()
      const origin = await listen(server)
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
      for (const width of [390, 820, 1366]) await runDetailAcceptance(browser, origin, width)
      for (const width of [390, 1366]) await module.exports(browser, origin, width)
      assert.deepEqual(writes, [], 'nothing was written to the fixture Strapi ' + JSON.stringify(writes))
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
