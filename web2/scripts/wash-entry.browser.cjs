// Loopback-only probe of the car-wash entries after decision D1 (same harness as
// scripts/service-entry.browser.cjs: exported runWashEntry(browser, origin, width); `node scripts/wash-entry.browser.cjs`
// boots the existing production build and the mock on 127.0.0.1 only and never builds, installs or touches a remote system).
//
// Why: the shared service flags (components/ServiceMode useServiceMode, /api/mobil?path=service-flags) used to
// gate every wash surface. D1 keeps that gate on /hizmet-sec only: the wash home (oto-yikama/page.tsx), the
// customer "Ana Sayfa" tab (panelTabs.ts), the campaign tab (/firsatlar) and the wash discounts
// (/firsatlar/indirimler) do not even read the flags. This probe pins that: with Oto Yıkama closed nothing parks,
// hides, redirects or asks for the flags on those pages.
//
// Scenarios (each a fresh guest or signed-in customer context; nothing is written anywhere):
//   OFF: Oto Yıkama closed, Oto Sanayi the only open mode, the flags held back. /oto-yikama shows the wash home and
//     its list and requests no flags. Its "Hizmet seç" link leads to /hizmet-sec, whose grid names Oto Sanayi "Aktif"
//     and Oto Yıkama "Yakında" (the one gate). The "Ana Sayfa" tab points at /oto-yikama and lands there. Guest too.
//   ON / OUT: every flag enabled / no flags row (503): the same wash home and tab, still without reading the flags.
//   HOME: every section has data. The sections stand in the order of the mobile app, one h1 that is not on screen, no
//     removed control, the campaign row (or its shortcuts), the charging stations, the nearest card with and without a location.
//   OFFERS OFF / ON / OUT: /firsatlar is the campaign feed only (the gift, loyalty, stats and discount blocks are
//     gone, with their reads) and follows the stored business type; /firsatlar/indirimler lists the wash discounts.
//   HASH: /firsatlar#tum-indirimler ends on /firsatlar/indirimler and Back does not return to it.

const assert = require('node:assert/strict')
const { GUEST, isGuestLogin } = require('./_guest-session.cjs')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'wash-entry')
const JWT = ['fixture', 'wash', 'jwt'].join('-')
const USER = { id: 72, username: 'Müşteri', email: 'musteri@fixture.invalid', phone: '5550100', services: [] }
const VEHICLE = { id: 7, attributes: { brand: 'Ford', model: 'Focus', plate: 'TEST', year: 2021, fuelType: 'Benzin', vehicle_type: 'otomobil' } }
const CITY = 'Tekirdağ'
const DISTRICT = 'Çorlu'
const TOW = { id: 3144, name: 'Çekici ve Yol Yardım', type: null }
const MOTOR = { id: 14, name: 'Motor Bakım', type: 'industrial' }
const WASH = { id: 3142, name: 'Oto Yıkama', type: 'car_wash' }
const CATEGORIES = [TOW, MOTOR, WASH]
const PRICING = {
  dis_yikama: { otomobil: { active: true, price: 200, duration: 25 } },
  motor_yikama: { otomobil: { active: true, price: 100, duration: 15 } },
}
// Three car_wash businesses feed the wash list (/api/home?kind=services asks Strapi for service_type=car_wash,
// api/home/route.ts target 'services'); 980 is the "En Beğenilenler" card the list check looks for.
const BUSINESSES = [
  { id: 941, name: 'Kuzey Çekici', type: null, categories: [TOW], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 961, name: 'Sanayi Ustası', type: 'industrial', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 980, name: 'Kadıköy Test Yıkama', type: 'car_wash', categories: [WASH], pricing: true, city: 'İstanbul', district: 'Kadıköy', location: 'Kadıköy' },
  { id: 981, name: 'Parlak Yıkama', type: 'car_wash', categories: [WASH], pricing: true, city: 'İstanbul', district: 'Beşiktaş', location: 'Beşiktaş' },
  { id: 985, name: 'Usta Motor Servisi', type: 'industrial', categories: [MOTOR], city: CITY, district: DISTRICT, location: DISTRICT },
  { id: 986, name: 'Parlak Yıkama Motor Bakım', type: 'car_wash', categories: [MOTOR, WASH], pricing: true, city: CITY, district: DISTRICT, location: DISTRICT },
]
// Strapi v4 rows as the routes read them.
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
// /firsatlar rows (firsatlar/page.tsx, AllDiscounts.tsx, CampaignList.tsx): the loyalty row hands out GIFTS wash
// rights with their progress, DISCOUNTED is a car_wash business with a wash-home campaign (/api/campaigns/wash-services
// reads it from wash-home-campaigns/services-with-campaigns) and CAMPAIGN a car_wash platform campaign (/api/campaigns).
const GIFTS = 2
const PROGRESS = { currentWashes: 3, targetWashes: 5, availableRewards: GIFTS, totalSavings: 400 }
const DISCOUNTED = { id: 980, name: 'Kadıköy Test Yıkama', location: 'Kadıköy', rating: 4.6, ratingCount: 12, campaignId: 77, discountPercentage: 20, discountType: 'percentage', campaignTitle: 'Kadıköy İndirimi', campaignType: 'discount', campaignCount: 1 }
const campaignRow = (id, title, discount, end) => ({ id, attributes: { title, description: 'Dış yıkamada indirim', service_type_filter: 'car_wash', is_active: true, publishedAt: '2026-01-01T00:00:00.000Z', end_date: end, discount_percentage: discount, createdAt: '2026-01-01T00:00:00.000Z' } })
const CAMPAIGN = { id: 501, attributes: { title: 'Kadıköy Kampanyası', description: 'Dış yıkamada %20 indirim', service_type_filter: 'car_wash', is_active: true, publishedAt: '2026-01-01T00:00:00.000Z', end_date: '2030-06-30T00:00:00.000Z', discount_percentage: 20, createdAt: '2026-01-01T00:00:00.000Z' } }
// Three of each, so one, two and three columns can be told apart.
const CAMPAIGNS = [CAMPAIGN, campaignRow(502, 'Bahar Temizliği', 15, '2030-07-30T00:00:00.000Z'), campaignRow(503, 'Hafta İçi Yıkama', 10, '2030-08-30T00:00:00.000Z')]
const DISCOUNTS = [DISCOUNTED, { ...DISCOUNTED, id: 981, name: 'Parlak Yıkama', campaignId: 78, discountPercentage: 15 }, { ...DISCOUNTED, id: 986, name: 'Parlak Yıkama Motor Bakım', campaignId: 79, discountPercentage: 10 }]
// HOME rows: a running appointment, the weather and a review, so every section of the wash home is on screen.
const inTwoDays = () => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
const APPOINTMENTS = () => [{ id: 301, attributes: { status: 'Onaylandı', user: { data: { id: USER.id, attributes: {} } }, service: { data: { id: 980, attributes: { name: 'Kadıköy Test Yıkama', service_type: 'car_wash' } } }, matchedDate: [{ date: inTwoDays(), timeSlot: '10:00-11:00' }] } }]
const WEATHER = { city: 'Çorlu', temperature: 18, humidity: 40, windSpeed: 10, weatherCode: 0, isGoodForWash: true, precipitationProbability: 5, washMessageTitle: 'Yıkama Günü', washMessageSubtitle: 'Hava açık', washButtonText: 'Randevu Al', recommendedServices: ['dis_yikama'], forecast: [] }
const REVIEWS = [{ id: 401, attributes: { value: 5, comment: 'Tertemiz oldu', createdAt: '2026-12-01T00:00:00.000Z', user: { data: { id: 5, attributes: { name: 'Ayşe', surname: 'Yılmaz' } } }, service: { data: { id: 980, attributes: { name: 'Kadıköy Test Yıkama' } } } } }]
// /api/ev-chargers reads the live collection, so the page gets this answer instead: two saved stations inside 15 km,
// one outside and one that is not a saved row.
const station = (id, distance, source = 'strapi') => ({ id, name: 'Şarj Noktası ' + id, source, distance, latitude: 41.16, longitude: 27.8, maxPowerKw: 120, connectors: [{ type: 'CCS', powerKw: 120, quantity: 2, currentType: 'DC' }] })
const STATIONS = [station(2, 4.5), station(1, 1.2), station(3, 15.4), station(4, 2, 'google')]
const NO_STATIONS = STATIONS.slice(2)
const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
const MODES = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all']
const flagsWith = closed => ({ service_types: Object.fromEntries(MODES.map(key => [key, { enabled: !closed.includes(key) }])) })
const FLAGS_ON = flagsWith([])
// Oto Yıkama closed, Oto Sanayi the only open mode.
const FLAGS_OFF = flagsWith(['car_wash', 'roadside', 'car_rental', 'insurance', 'all'])
// What the mock Strapi serves now; every scenario sets the state it needs before it opens a page.
// offers turns on the discount and campaign rows above, home the other wash-home rows; the earlier scenarios leave them off.
const fixture = { flags: FLAGS_ON, flagDelay: 0, services: SERVICES, offers: false, home: false }
const remote = []
const writes = []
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
  if (pathname === '/api/services' || pathname === '/api/services/car-wash') {
    // /api/home?kind=services filters Strapi by service_type; a typed list must hold that type only.
    const type = url.searchParams.get('filters[service_type][$eq]')
    const rows = type ? fixture.services.filter(item => item.attributes.service_type === type) : fixture.services
    const byRating = [...rows].sort((a, b) => (b.attributes.rating || 0) - (a.attributes.rating || 0))
    return reply({ data: url.searchParams.get('sort') === 'rating:desc' ? byRating : rows })
  }
  const detailId = Number(pathname.match(/^\/api\/services\/(\d+)$/)?.[1])
  if (detailId) {
    const found = fixture.services.find(item => item.id === detailId)
    if (!found) return reply({ message: 'not found' }, 404)
    return reply({ data: { ...found, attributes: { ...found.attributes, location: found.attributes.district + ' / ' + found.attributes.city } } })
  }
  if (/^\/api\/services\/\d+\/(reviews|appointments|questions|schedule)$/.test(pathname)) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
  if (pathname === '/api/services/summary') return reply({ data: [] })
  if (pathname === '/api/categories') {
    const wanted = url.searchParams.get('filters[name][$eq]')
    const wantedIn = [...url.searchParams.entries()].filter(([key]) => key.startsWith('filters[name][$in]')).map(([, value]) => value)
    const rows = CATEGORIES.filter(c => wantedIn.length ? wantedIn.includes(c.name) : wanted === null || c.name === wanted)
    return reply({ data: rows.map(c => ({ id: c.id, attributes: { name: c.name, category_type: c.type, services: { data: [] } } })) })
  }
  if (pathname === '/api/remote-configs') {
    if (fixture.flagDelay > 0) await new Promise(resolve => setTimeout(resolve, fixture.flagDelay))
    return reply({ data: [{ id: 1, attributes: { feature_flags: fixture.flags } }] })
  }
  if (pathname === '/api/users/me') return req.headers.authorization === 'Bearer ' + JWT ? reply(USER) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/vehicles') return req.headers.authorization === 'Bearer ' + JWT ? reply({ data: [VEHICLE] }) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/app-config') return reply({ features: { paymentMode: 'lead_gen' } })
  if (pathname === '/api/arac-dataveri/unique-brands') return reply({ data: ['FORD', 'TOYOTA'] })
  if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: fixture.home })
  if (fixture.home && pathname === '/api/appointments') return reply({ data: APPOINTMENTS() })
  if (fixture.home && pathname === '/api/weather') return reply({ data: WEATHER })
  if (fixture.home && pathname === '/api/ratings') return reply({ data: REVIEWS })
  if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
  if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
  if (pathname === '/api/platform-loyalty/my-status') return reply({ data: fixture.offers ? { totalWashes: 13, currentCycleWashes: 3, targetWashes: 5, availableRewards: GIFTS } : null })
  if (fixture.offers && pathname === '/api/service-user-wash-counts/my-loyalty-progress') return reply({ data: PROGRESS })
  if (fixture.offers && pathname === '/api/wash-home-campaigns/services-with-campaigns') return reply({ data: DISCOUNTS })
  // The real campaign controller (find) ignores service_type_filter and lists every live campaign; only the
  // car_wash type is narrowed afterwards (visibleCampaigns, like mobile Campaigns.tsx).
  if (fixture.offers && pathname === '/api/campaigns') return reply({ data: CAMPAIGNS, meta: emptyPage.meta })
  if (['/api/campaigns', '/api/favorites', '/api/appointments', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped', '/api/wash-home-campaigns/services-with-campaigns', '/api/service-discounts/active', '/api/ratings', '/api/notifications', '/api/arac-dataveris'].includes(pathname)) return reply(emptyPage)
  return reply({})
})

const WASH_HOME = '/oto-yikama'
const SELECTION = '/hizmet-sec'
// /servis-ara is the vantage for the flags (its "Filtreler" window). It draws no tab bar below lg: the bar is a
// tab-root thing (panelTabs.ts isTabBarPath), so clickTab moves to /profilim before it reads the bar.
const VANTAGE = '/servis-ara'
// The pages that draw the phone bar below lg (panelTabs.ts TAB_BAR_PATHS); the other panel pages are sub pages without it.
const BAR_ROOTS = ['/oto-yikama', '/profilim/randevular', '/asistan', '/firsatlar', '/profilim', '/isletmem']
const pathname = page => new URL(page.url()).pathname
const isFlags = url => url.pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags'
// The wash home's own data: every /api/home kind except the two /hizmet-sec reads on load (api/home/route.ts;
// hizmet-sec/page.tsx kinds slides and categories), plus its loyalty read.
const SHARED_KINDS = ['slides', 'categories']
const isWashApi = url =>
  (url.pathname === '/api/home' && !SHARED_KINDS.includes(url.searchParams.get('kind'))) ||
  (url.pathname === '/api/mobil' && (url.searchParams.get('path') || '').startsWith('platform-loyalty'))
// The wash reads of the offers pages, recorded by their mobil path or route. /firsatlar makes none of them any more;
// /firsatlar/indirimler reads the wash businesses and, for a customer, the platform gift row and the wash counts.
const DISCOUNT_PATHS = ['platform-loyalty/my-status', 'service-user-wash-counts/my-all-service-stats']
// Reads of the blocks that left /firsatlar for good (the Müdavim progress and "Genel indirimler").
const GONE_PATHS = ['service-user-wash-counts/my-loyalty-progress', 'service-discounts/active']
const WASH_SERVICES = '/api/campaigns/wash-services'
const offerKey = url => (url.pathname === '/api/mobil' ? url.searchParams.get('path') : url.pathname + url.search)
const isOffersWash = url =>
  (url.pathname === '/api/mobil' && [...DISCOUNT_PATHS, ...GONE_PATHS].includes(url.searchParams.get('path'))) || url.pathname === WASH_SERVICES

module.exports = async function runWashEntry(browser, origin, width) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const sessions = []
  // type: the stored business type; place: the browser already allows the location; still: prefers-reduced-motion;
  // chargers: the answer of the station read; campaigns: the held answer of the campaign read (null: it fails); tour: the home guide is not marked finished.
  const session = async (signedIn, { type, place, still, tour, campaigns, chargers = STATIONS } = {}) => {
    const context = await browser.newContext({
      viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference',
      ...(place && { permissions: ['geolocation'], geolocation: { latitude: 41.15, longitude: 27.87 } }),
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    const state = { signedIn, context, page, errors: [], serverErrors: [], pageWrites: [], washApis: [], washFinished: 0, offerApis: [], offerFinished: 0, campaignReads: [], flagReads: [], flagAsks: 0, stations: [], accountAsks: 0, sponsorAsks: [] }
    sessions.push(state)
    page.on('pageerror', e => state.errors.push(String(e)))
    page.on('request', request => {
      const url = new URL(request.url())
      // The road distance is a read that travels as a POST.
  if (url.pathname.startsWith('/api/') && request.method() !== 'GET' && url.pathname !== '/api/services/distance' && !isGuestLogin(request, url)) state.pageWrites.push(request.method() + ' ' + url.pathname + url.search)
      if (isFlags(url)) state.flagAsks++
      if (decodeURIComponent(url.href).includes('/sponsors/')) state.sponsorAsks.push(url.href)
      if (url.pathname === '/api/mobil' && url.searchParams.get('path') === 'account') state.accountAsks++
      if (isWashApi(url)) state.washApis.push(url.pathname + url.search)
    })
    page.on('requestfinished', request => { if (isWashApi(new URL(request.url()))) state.washFinished++ })
    page.on('requestfailed', request => { if (isWashApi(new URL(request.url()))) state.washFinished++ })
    // /firsatlar reads (isOffersWash) and every campaign feed read are tracked apart from the wash home's.
    page.on('request', request => {
      const url = new URL(request.url())
      if (isOffersWash(url)) state.offerApis.push(offerKey(url))
      if (url.pathname === '/api/campaigns') state.campaignReads.push(url.search)
    })
    const countOffer = request => { if (isOffersWash(new URL(request.url()))) state.offerFinished++ }
    page.on('requestfinished', countOffer)
    page.on('requestfailed', countOffer)
    page.on('response', response => {
      const url = new URL(response.url())
      if (isFlags(url)) state.flagReads.push(response.status())
      if (response.status() >= 500 && url.pathname !== '/api/mobil') state.serverErrors.push({ path: url.pathname + url.search, status: response.status() })
    })
    page.on('dialog', async dialog => { await dialog.dismiss() })
    await page.route(url => url.pathname === '/api/ev-chargers', route => {
      state.stations.push(new URL(route.request().url()).search)
      return route.fulfill({ json: { success: true, data: { stations: chargers, count: chargers.length } } })
    })
    if (campaigns !== undefined) {
      const answer = new Promise(resolve => { state.answerCampaigns = resolve })
      await page.route(url => url.pathname === '/api/campaigns', async route => {
        await answer
        await (campaigns ? route.fulfill({ json: { data: campaigns } }) : route.abort())
      })
    }
    if (place) await page.route(url => url.pathname === '/api/services/distance', route => route.fulfill({ json: { success: true, data: [] } }))
    await page.route(url => url.pathname === '/api/geocode', route => route.fulfill({ json: { latitude: 41.15, longitude: 27.87, address: 'Kayımiye Mahallesi, Çorlu, Tekirdağ' } }))
    // The intro is marked seen; a customer (th_user) opens every page signed in, a guest without it.
    await page.addInitScript(({ user, type, tour }) => {
      localStorage.setItem('tamirhanem-intro-seen', '1')
      // The first-visit home guide (HomeTutorial, same as mobile) is a modal over the wash home; it is not under test.
      if (!tour) localStorage.setItem('th-home-tour-' + (user ? user.id : 'guest'), 'done')
      // So is the one-time region notice, a dialog of its own (selection.browser.cjs covers it).
      localStorage.setItem('th-region-wait-' + (user ? user.id : 'guest') + '-welcome', '1')
      if (type) localStorage.setItem('th-service-type-' + (user ? user.id : 0), type)
      if (user) localStorage.setItem('th_user', JSON.stringify(user))
    }, { type, tour, user: signedIn ? { id: USER.id, jwt: JWT, username: USER.username, phone: USER.phone } : null })
    return state
  }
  // Waits until every recorded read of `key` ('wash': the wash home's, 'offer': the offers pages') has finished.
  const settle = async (state, label, key = 'wash') => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      if (state[key + 'Finished'] >= state[key + 'Apis'].length) {
        await state.page.waitForTimeout(300)
        if (state[key + 'Finished'] >= state[key + 'Apis'].length) return
      }
      await state.page.waitForTimeout(50)
    }
    assert.fail(label + ': the ' + key + ' requests did not settle ' + JSON.stringify(state[key + 'Apis'].slice(-3)))
  }
  // Waits until the page has read the flags (the service-flags answer recorded) and its wash requests settled.
  const waitFlags = async (state, start, label) => {
    const begin = Date.now()
    while (Date.now() - begin < 20000) {
      if (state.flagReads.length > start) { await settle(state, label); return state.flagReads.slice(start) }
      await state.page.waitForTimeout(50)
    }
    assert.fail(label + ': the page never read the service flags')
  }
  // Holds every service-flags request of the page until released, so a page that waits for them stays visibly unfinished.
  const holdFlags = async state => {
    let release
    const pending = new Promise(resolve => { release = resolve })
    const requests = []
    await state.page.route(isFlags, route => {
      const request = pending.then(() => route.continue())
      requests.push(request)
      return request
    })
    return async () => {
      release()
      await Promise.all(requests)
      await state.page.unroute(isFlags)
    }
  }
  // D1: the page never asks for the flags. Called once its content is on screen; the pause catches a late reader.
  const noFlags = async (state, asks, label) => {
    await state.page.waitForTimeout(500)
    assert.equal(state.flagAsks, asks, label + ': the service flags are not read here')
  }
  const shot = (state, label) => state.page.screenshot({ path: path.join(out, `wash-entry-${width}-${label}.png`) })
  // Landmarks, read inside the root layout's <main> (app/layout.tsx) so a header or footer link never counts:
  // the wash home's h1 and list card, its actions, the open selection's h1 and grid; the tab bar sits outside
  // <main> and is read by its own nav.
  const main = page => page.locator('main').first()
  const washHeading = page => main(page).getByRole('heading', { level: 1, name: 'Profesyonel Oto Yıkama', exact: true })
  const selectHeading = page => main(page).getByRole('heading', { level: 1, name: 'Hangi hizmeti arıyorsunuz?', exact: true })
  const washList = page => main(page).locator('a[href="/servis-ara/980"]')
  // Controls and blocks that left the wash home; the login button and the bell stand in the header or the rail now.
  const washRemoved = page => [
    main(page).locator('#wash-city'), main(page).getByRole('button', { name: 'Yıkama Bul' }), main(page).locator('a[href="/randevu"]:not(section[aria-label="Oto yıkama"] a)'),
    main(page).locator('[data-tour="login"], [data-tour="notification"]'),
    main(page).getByText(/Nasıl\s+Çalışır|Neden\s+Tamirhanem|Tertemiz\s+Olsun|Oto Yıkama Bul/i),
  ]
  const visible = locator => locator.locator('visible=true')
  const columns = async cards => new Set(await cards.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().left)))).size
  const wantedColumns = width < 768 ? 1 : width < 1280 ? 2 : 3
// The discount list is the mobile app's two columns up to lg and three from xl (AllDiscounts, since 5702afb); the
// campaign feed keeps one column on the phone.
const discountColumns = width < 1280 ? 2 : 3
  // The body hides its overflow, so the blocks are measured too; what scrolls inside its own row does not count.
  const fits = async (state, label) => {
    const wide = await state.page.evaluate(() => {
      const scrolls = node => { for (let el = node.parentElement; el && el.tagName !== 'MAIN'; el = el.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(el).overflowX)) return true }
      const out = [...document.querySelectorAll('main *')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.glow-dot') && !scrolls(el))
      return { page: document.documentElement.scrollWidth - innerWidth, out: out.slice(0, 5).map(el => el.tagName + ' ' + el.className) }
    })
    assert.ok(wide.page <= 0 && !wide.out.length, label + ': no sideways scroll ' + JSON.stringify(wide))
  // No narrow phone column: the page box fills the screen; from lg it fills the room right of the visible rail (the
  // list, grid and split pages are lg:max-w-none since 5702afb — before, capped at max-w-6xl = 1152).
    const box = await main(state.page).locator('[data-panel-page]').first().boundingBox()
    // Below lg the bar is on the tab roots only (panelTabs.ts isTabBarPath): a sub page such as the discounts list has none (null).
    const root = BAR_ROOTS.includes(pathname(state.page))
    const home = homeTab(state.page)
    if (width < 1024 && !root) assert.equal(await home.count(), 0, label + ': a sub page draws no tab bar below lg')
    else await home.waitFor() // the bar below lg, the rail from lg
    const tab = width < 1024 && !root ? null : await home.boundingBox()
    const rail = width < 1024 || !tab ? 0 : tab.x + tab.width
  assert.ok(Math.abs(box.width - (width < 1024 ? width : width - rail)) <= 16, label + ': the page width ' + JSON.stringify([box, tab]))
    // Below lg: the bar under the page on a tab root, none on a sub page; from lg: the rail beside the page.
    assert.ok(width < 1024 ? !tab || tab.y > 700 : rail < 120 && box.x >= rail, label + ': the bar below or the rail beside the page ' + JSON.stringify([box, tab]))
  }
  const oneTitle = async (state, label) => assert.equal(await state.page.locator('h1').count(), 1, label + ': one h1')
  const grid = page => main(page).locator('section[aria-label="Hizmetlerimiz"]')
  const homeTab = page => page.locator('nav[aria-label="Uygulama"] a[data-tour="home"]').locator('visible=true')
  const selectionLink = page => page.locator('a[href="/hizmet-sec"][aria-label="TamirHanem ana sayfa"]:visible').first()
  // A guest's home link goes to the public page; from lg the search row names the open selection, below lg it is not drawn.
  const guestSelectionLink = page => main(page).getByRole('link', { name: 'Hizmet seç', exact: true }).first()
  const reachSelection = async (state, label) => {
    const link = guestSelectionLink(state.page)
    if (width >= 1024) {
      await link.waitFor()
      assert.equal(await link.getAttribute('href'), SELECTION, label + ': the wash home offers the open selection')
      await link.click()
    } else {
      assert.equal(await link.isVisible(), false, label + ': the wash home draws no selection link below lg')
      await state.page.goto(origin + SELECTION, { waitUntil: 'domcontentloaded' })
    }
    await landSelection(state, label + ' selection')
  }
  // Offers landmarks, read inside <main>: the campaign tab (firsatlar/page.tsx, CampaignList.tsx) and the wash
  // discounts page (firsatlar/indirimler, AllDiscounts.tsx).
  const OFFERS = '/firsatlar'
  const DISCOUNT_PAGE = '/firsatlar/indirimler'
  const title = (page, name) => main(page).getByRole('heading', { level: 1, name, exact: true })
  const discounts = page => main(page).getByRole('region', { name: 'Tüm İndirimler', exact: true })
  const discountCard = page => discounts(page).locator('a[href="/servis-ara/980"]')
  const campaignFeed = page => main(page).getByRole('region', { name: 'Tamirhanem Fırsatları', exact: true })
  const campaignCard = page => campaignFeed(page).locator('a[href="/firsatlar/kampanya/501"]')
  const offersTab = page => visible(page.getByRole('navigation', { name: 'Uygulama', exact: true }).getByRole('link', { name: 'Fırsatlar', exact: true }))
  // Everything the campaign tab lost: gift count, gift link, Müdavim progress, guest gift prompt, stats, both discount lists.
  const offersRemoved = page => [
    main(page).getByText(/hediye yıkama/i), main(page).locator('a[href*="hediye=1"]'), main(page).getByText(/Müdavim/), main(page).getByText('Max İndirim'),
    main(page).locator('#tum-indirimler'), main(page).getByText(/Genel indirimler/i), main(page).locator('a[href="/servis-ara/980"]'),
  ]
  // The marks are taken before the navigation so a fast answer is still counted.
  const open = async (state, address) => {
    const marks = { flags: state.flagAsks, offer: state.offerApis.length, campaigns: state.campaignReads.length, account: state.accountAsks }
    await state.page.goto(origin + address, { waitUntil: 'domcontentloaded' })
    return marks
  }
  const waitReads = async (state, read, count, label) => {
    const begin = Date.now()
    while (read() < count) {
      if (Date.now() - begin > 20000) assert.fail(label + ': the list was not read again ' + JSON.stringify([state.offerApis, state.campaignReads]))
      await state.page.waitForTimeout(50)
    }
    await settle(state, label, 'offer')
  }
  // The campaign tab: its title, the feed with every campaign, none of the removed blocks and none of their reads. The
  // feed reads `type`, the stored business type, whatever the flags say.
  const assertFeed = async (state, label, marks, type = 'all') => {
    await title(state.page, 'Tamirhanem Fırsatları').waitFor()
    await main(state.page).getByText('Kaçırılmayacak Kampanyalar', { exact: true }).waitFor()
    await campaignCard(state.page).waitFor()
    assert.equal(await campaignCard(state.page).locator('strong.block').innerText(), 'Kadıköy Kampanyası', label + ': the feed shows the car-wash campaign')
    await noFlags(state, marks.flags, label)
    await settle(state, label, 'offer')
    assert.equal(pathname(state.page), OFFERS, label + ': the offers page keeps its address')
    await oneTitle(state, label)
    assert.equal(await offersTab(state.page).getAttribute('aria-current'), 'page', label + ': the Fırsatlar tab is selected')
    const reads = state.campaignReads.slice(marks.campaigns)
    assert.ok(reads.length > 0 && reads.every(entry => new URLSearchParams(entry).get('tip') === type), label + ': the feed reads ' + type + ' ' + JSON.stringify(reads))
    for (const [index, gone] of offersRemoved(state.page).entries()) assert.equal(await gone.count(), 0, label + ': removed block ' + index)
    assert.deepEqual(state.offerApis.slice(marks.offer), [], label + ': no gift, loyalty or discount read')
    const banner = main(state.page).getByRole('region', { name: 'Misafir', exact: true })
    assert.equal(await banner.count(), state.signedIn ? 0 : 1, label + ': the guest banner')
    if (!state.signedIn) assert.equal(state.accountAsks, marks.account, label + ': no account request for a guest')
  }
  // The wash discounts: the business card at once whatever the flags say; a customer's gift row and wash counts are read.
  const assertDiscounts = async (state, label, marks) => {
    await title(state.page, 'İndirimli Yıkamalar').waitFor()
    await main(state.page).getByText('Kampanyalı oto yıkamalar', { exact: true }).waitFor()
    await discountCard(state.page).waitFor()
    assert.equal(await discountCard(state.page).locator('strong.truncate').innerText(), 'Kadıköy Test Yıkama', label + ': the card names the wash business')
    await noFlags(state, marks.flags, label)
    await settle(state, label, 'offer')
    assert.equal(pathname(state.page), DISCOUNT_PAGE, label + ': the discounts page keeps its address')
    await oneTitle(state, label)
    const since = state.offerApis.slice(marks.offer)
    assert.ok(since.includes(WASH_SERVICES), label + ': the wash businesses were requested ' + JSON.stringify(since))
    for (const path of DISCOUNT_PATHS) assert.equal(since.includes(path), state.signedIn, label + ': ' + path + ' ' + JSON.stringify(since))
    for (const path of GONE_PATHS) assert.ok(!since.includes(path), label + ': ' + path + ' is not read any more')
    // The discounts list is a sub page: from lg the rail still marks Fırsatlar (a campaign stays under the tab); below lg the bar
    // is drawn on the tab roots only (panelTabs.ts isTabBarPath), so there is none here and the page keeps no room for it.
    if (width >= 1024) assert.equal(await offersTab(state.page).getAttribute('aria-current'), 'page', label + ': the Fırsatlar tab of the rail is selected')
    else {
      const sub = await state.page.evaluate(() => ({
        tabs: [...document.querySelectorAll('nav[aria-label="Uygulama"], [data-panel-bar]')].filter(node => node.getClientRects().length).length,
        room: parseFloat(getComputedStyle(document.querySelector('main').parentElement).paddingBottom),
      }))
      assert.ok(sub.tabs === 0 && sub.room < 65, label + ': a sub page draws no tab bar and keeps no bar room below lg ' + JSON.stringify(sub))
    }
    return since
  }

  // Opens /oto-yikama; the marks are taken before the navigation so a fast answer is still counted.
  const openWash = async state => {
    const marks = { flags: state.flagAsks, wash: state.washApis.length }
    await state.page.goto(origin + WASH_HOME, { waitUntil: 'domcontentloaded' })
    return marks
  }
  const landSelection = async (state, label) => {
    await state.page.waitForURL(url => url.pathname === SELECTION, { timeout: 20000 })
    await selectHeading(state.page).waitFor()
    await grid(state.page).waitFor()
    assert.equal(pathname(state.page), SELECTION, label + ': the open selection is the landing')
  }
  const assertWashHome = async (state, label, since = 0) => {
    await washHeading(state.page).waitFor()
    assert.equal(pathname(state.page), WASH_HOME, label + ': the wash home keeps its address')
    await washList(state.page).first().waitFor()
    assert.ok(state.washApis.slice(since).some(entry => entry.startsWith('/api/home?kind=services')), label + ': the wash list was requested ' + JSON.stringify(state.washApis.slice(since)))
    await oneTitle(state, label)
    for (const [index, gone] of washRemoved(state.page).entries()) assert.equal(await gone.count(), 0, label + ': removed control ' + index)
    assert.equal(await visible(state.page.locator('[data-tour="login"]')).count(), state.signedIn ? 0 : 1, label + ': the login button of a guest')
    assert.equal(await visible(state.page.locator('[data-tour="notification"]')).count(), state.signedIn ? 1 : 0, label + ': the bell of a customer')
  }
  const gridStates = async (state, label) => {
    const labels = await grid(state.page).locator('button[aria-label]').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))
    assert.ok(labels.includes('Oto Sanayi · Aktif'), label + ': Oto Sanayi is active on the open selection ' + JSON.stringify(labels))
    assert.ok(labels.includes('Oto Yıkama · Yakında'), label + ': Oto Yıkama is coming soon ' + JSON.stringify(labels))
    return labels
  }
  const openVantage = async state => {
    const start = state.flagReads.length
    await state.page.goto(origin + VANTAGE, { waitUntil: 'domcontentloaded' })
    // The bare page opens on its nearby list (lib/discovery.ts listView, mobile nearbyservices.tsx:296-364): the filter
    // form sits in the "Filtreler" window (servis-ara/page.tsx filterForm(true)), so the window is opened to reach its select.
    const filters = state.page.getByRole('button', { name: 'Filtreler', exact: true })
    await filters.waitFor()
    await filters.click()
    const sheet = state.page.getByRole('dialog', { name: 'Filtreler', exact: true })
    await sheet.locator('form select').first().waitFor()
    await shot(state, 'vantage-filters')
    await sheet.getByRole('button', { name: 'Kapat', exact: true }).click()
    await sheet.waitFor({ state: 'detached' })
    const reads = await waitFlags(state, start, 'tab vantage')
    await state.page.waitForTimeout(300)
    return reads
  }
  // Reads the customer "Ana Sayfa" tab (tab bar or rail) and follows it; `wash` marks the wash
  // requests before the click.
  // Below lg the bar is on the tab roots only (panelTabs.ts isTabBarPath) and /servis-ara is not one:
  // the tab is read from /profilim, a root for every role.
  const clickTab = async (state, label, expected) => {
    if (width < 1024) await state.page.goto(origin + '/profilim', { waitUntil: 'domcontentloaded' })
    const tab = homeTab(state.page)
    await tab.waitFor() // the tab bar below lg, the rail from lg: one of them is on screen at every width
    const href = await tab.getAttribute('href')
    assert.equal(href, expected, label + ': the customer "Ana Sayfa" tab points at ' + expected)
    const wash = state.washApis.length
    await tab.click()
    await state.page.waitForURL(url => url.pathname === expected, { timeout: 20000 })
    return { visible: true, href, wash }
  }
  const report = {}
  try {

    // ---- OFF: Oto Yıkama closed, Oto Sanayi open (customer, the flags held back first) ----
    // D1: only /hizmet-sec gates. The wash home loads its list without asking for the flags, and its header's home link
    // leads to the open selection whose grid still names Oto Sanayi "Aktif" and Oto Yıkama "Yakında".
    Object.assign(fixture, { flags: FLAGS_OFF, flagDelay: 0 })
    const off = await session(true)
    const release = await holdFlags(off)
    const offMarks = await openWash(off)
    await assertWashHome(off, 'OFF', offMarks.wash)
    await settle(off, 'OFF')
    await noFlags(off, offMarks.flags, 'OFF')
    await shot(off, 'OFF-home')
    await release()
    const offLink = selectionLink(off.page)
    await offLink.waitFor()
    assert.equal(await offLink.getAttribute('href'), SELECTION, 'OFF: the wash home offers the open selection')
    await offLink.click()
    await landSelection(off, 'OFF selection')
    const offGrid = await gridStates(off, 'OFF')
    await shot(off, 'OFF-selection')
    const offReads = await openVantage(off)
    assert.ok(offReads.every(status => status === 200), 'OFF: the flags answered ' + JSON.stringify(offReads))
    const offTab = await clickTab(off, 'OFF', WASH_HOME)
    if (offTab.visible) {
      await assertWashHome(off, 'OFF tab', offTab.wash)
      await shot(off, 'OFF-tab')
    }
    report.OFF = { flagReads: off.flagReads, washApis: off.washApis, grid: offGrid, tab: offTab }
    console.log(width, 'OFF: wash requests ' + JSON.stringify(off.washApis) + ' flags ' + JSON.stringify(off.flagReads) + ' grid ' + JSON.stringify(offGrid) + ' | tab ' + JSON.stringify(offTab))

    // ---- OFF as a guest ----
    const guest = await session(false)
    const guestMarks = await openWash(guest)
    await assertWashHome(guest, 'OFF guest', guestMarks.wash)
    await settle(guest, 'OFF guest')
    await noFlags(guest, guestMarks.flags, 'OFF guest')
    await shot(guest, 'OFF-guest')
    await reachSelection(guest, 'OFF guest')
    const guestGrid = await gridStates(guest, 'OFF guest')
    await openVantage(guest)
    const guestTab = await clickTab(guest, 'OFF guest', WASH_HOME)
    if (guestTab.visible) {
      await assertWashHome(guest, 'OFF guest tab', guestTab.wash)
      await shot(guest, 'OFF-guest-tab')
    }
    report.OFF_GUEST = { flagReads: guest.flagReads, washApis: guest.washApis, grid: guestGrid, tab: guestTab }
    console.log(width, 'OFF guest: wash requests ' + JSON.stringify(guest.washApis) + ' | tab ' + JSON.stringify(guestTab))


    // ---- ON: every flag enabled ----
    Object.assign(fixture, { flags: FLAGS_ON, flagDelay: 0 })
    const on = await session(true)
    const onMarks = await openWash(on)
    await assertWashHome(on, 'ON', onMarks.wash)
    await settle(on, 'ON')
    await noFlags(on, onMarks.flags, 'ON')
    await shot(on, 'ON')
    const onReads = await openVantage(on)
    assert.ok(onReads.every(status => status === 200), 'ON: the flags answered ' + JSON.stringify(onReads))
    const onTab = await clickTab(on, 'ON', WASH_HOME)
    if (onTab.visible) {
      await assertWashHome(on, 'ON tab', onTab.wash)
      await shot(on, 'ON-tab')
    }
    report.ON = { flagReads: on.flagReads, washApis: on.washApis, tab: onTab }
    console.log(width, 'ON: wash requests ' + JSON.stringify(on.washApis) + ' | tab ' + JSON.stringify(onTab))

    // ---- OUT: the row carries no flags (503): the wash default stays ----
    Object.assign(fixture, { flags: null, flagDelay: 0 })
    const outage = await session(true)
    const outMarks = await openWash(outage)
    await assertWashHome(outage, 'OUT', outMarks.wash)
    await settle(outage, 'OUT')
    await noFlags(outage, outMarks.flags, 'OUT')
    await shot(outage, 'OUT')
    const outReads = await openVantage(outage)
    assert.ok(outReads.includes(503), 'OUT: the flags answered 503 ' + JSON.stringify(outReads))
    const outTab = await clickTab(outage, 'OUT', WASH_HOME)
    if (outTab.visible) {
      await assertWashHome(outage, 'OUT tab', outTab.wash)
      await shot(outage, 'OUT-tab')
    }
    report.OUT = { flagReads: outage.flagReads, washApis: outage.washApis, tab: outTab }
    console.log(width, 'OUT: flags ' + JSON.stringify(outage.flagReads) + ' wash requests ' + JSON.stringify(outage.washApis) + ' | tab ' + JSON.stringify(outTab))

    // ---- HOME: every section has data; member, guest, a known location and reduced motion side by side ----
    Object.assign(fixture, { flags: FLAGS_ON, flagDelay: 0, offers: true, home: true })
    const [member, visitor, near, calm] = await Promise.all([session(true), session(false), session(true, { place: true }), session(false, { still: true, chargers: NO_STATIONS })])
    const offers = (page, name) => main(page).getByRole('region', { name, exact: true })
    const heading = (page, name) => main(page).getByRole('heading', { level: 2 }).filter({ hasText: name })
    const block = (page, name) => main(page).locator('section').filter({ has: page.getByRole('heading', { level: 2 }).filter({ hasText: name }) })
    const nearest = page => block(page, 'En Yakın Servisler')
    const washSection = async state => {
      const { page } = state
      const label = 'HOME ' + (state.signedIn ? 'customer' : 'guest')
      const marks = await openWash(state)
      await assertWashHome(state, label, marks.wash)
      const search = main(page).locator('#wash-search')
      const order = [
        ['arama', search],
        ...(state.signedIn
          ? [['aktif randevu', main(page).locator('a[href="/profilim/randevular?appointmentId=301"]')], ['hava durumu', main(page).locator('a[href="/randevu?hizmet=dis_yikama"]')]]
          : [['misafir', main(page).getByRole('region', { name: 'Misafir', exact: true })]]),
        ['Kampanyalar', offers(page, 'Kampanyalar')],
        ['bölge', main(page).getByRole('region', { name: 'Bölge bekleme listesi', exact: true })],
        ...['Flaş İndirimler', 'Hizmetler', 'İndirimli Yıkamalar', 'En Beğenilenler', 'En Yakın Servisler', 'Favori Servislerim', 'Şarj İstasyonları'].map(name => [name, heading(page, name)]),
        ['davet', main(page).getByRole('button', { name: 'Arkadaşını davet et, her davet için 50 lira kazan', exact: true })],
        ['Son Yorumlar', heading(page, 'Son Yorumlar')], ['Hızlı İpuçları', heading(page, 'Hızlı İpuçları')],
      ]
      for (const [, locator] of order) await locator.waitFor()
      await main(page).getByText('Haritada Keşfet', { exact: true }).waitFor()
      await settle(state, label)
      await page.waitForTimeout(300)
      const tops = []
      for (const [name, locator] of order) tops.push([name, (await locator.boundingBox()).y])
      assert.deepEqual(tops, [...tops].sort((a, b) => a[1] - b[1]), label + ': the sections follow the mobile order')
      assert.equal(new Set(tops.map(item => item[1])).size, tops.length, label + ': every section has its own row')
      if (!state.signedIn) for (const link of ['a[href*="appointmentId"]', 'a[href^="/randevu?hizmet="]']) assert.equal(await main(page).locator(link).count(), 0, label + ': ' + link + ' is for a customer')
      const title = await washHeading(page).boundingBox()
      assert.ok(title.width <= 1 && title.height <= 1, label + ': the h1 is for screen readers only')
      assert.equal(await search.getAttribute('placeholder'), 'Servis, hizmet ya da kategori ara...')
      // The fixture's Strapi answers with three categories that have no wash key: the 15 default cards stand in for them.
      const cards = await block(page, 'Hizmetler').locator('a').evaluateAll(list => list.map(el => [el.getAttribute('href'), el.innerText.trim()]))
      assert.equal(new Set(cards.map(([href]) => href)).size, 15, label + ': the service cards ' + JSON.stringify(cards))
      assert.ok(cards.length === 15 && cards.every(([href, text]) => /^\/servis-ara\?tip=car_wash&hizmet=[a-z_]+$/.test(href) && text), label + ': each card has a name and its own wash key ' + JSON.stringify(cards))
      assert.match(cards[0].join(' '), /hizmet=dis_yikama Dış Yıkama\s[^]*200/, label + ': the lowest price of the fixture')
      if (width < 1024) {
        const bar = await page.evaluate(() => {
          const nav = [...document.querySelectorAll('nav[aria-label="Uygulama"]')].find(el => el.getClientRects().length)
          const back = nav.previousElementSibling, box = nav.getBoundingClientRect(), behind = back.getBoundingClientRect()
          return { bottom: box.bottom, drawn: nav.querySelector('svg[width="140"] path').getBoundingClientRect().bottom, same: Math.abs(behind.top - box.top) <= 1 && Math.abs(behind.bottom - box.bottom) <= 1 && behind.width === box.width, colour: getComputedStyle(back).backgroundColor, page: getComputedStyle(document.body).backgroundColor, z: getComputedStyle(back).zIndex }
        })
        assert.ok(bar.drawn <= bar.bottom + 1, label + ': nothing is drawn below the tab bar ' + JSON.stringify(bar))
        assert.ok(bar.same && bar.colour === bar.page && bar.z === '29', label + ': the page colour is behind the notch ' + JSON.stringify(bar))
      }
      assert.equal(await heading(page, 'İndirimli Yıkamalar').locator('xpath=..').getByRole('link', { name: 'Tümünü Gör' }).getAttribute('href'), DISCOUNT_PAGE, label + ': the discounts link')
      // Only the saved stations inside 15 km, nearest first; asked by place, never by city.
      assert.ok(state.stations.length > 0 && state.stations.every(query => { const q = new URLSearchParams(query); return q.has('lat') && q.has('lng') && !q.has('city') }), label + ': stations are asked by place ' + JSON.stringify(state.stations))
      const stations = block(page, 'Şarj İstasyonları')
      assert.deepEqual((await stations.innerText()).match(/Şarj Noktası \d/g), ['Şarj Noktası 1', 'Şarj Noktası 2'], label + ': the saved stations inside 15 km')
      await stations.getByRole('link', { name: 'Tümünü Gör' }).waitFor()
      if (width >= 768) assert.equal(await columns(stations.getByText(/^Şarj Noktası \d$/)), 2, label + ': the station cards stand side by side')
      // Nothing but the known sections: a block added anywhere, also after the tips, fails.
      const extra = (await main(page).getByRole('heading', { level: 2 }).allInnerTexts()).filter(text => !order.some(([name]) => text.startsWith(name)) && !/^(TamirHanem'e Hoş Geldin|Bölgenizdeki\s+işletmeler)/.test(text))
      assert.deepEqual(extra, [], label + ': no other section')
      // No location: the nearest cards show the rating with its count and no distance.
      // Madde 5: the phone card shows the bare rating (no count in brackets); from sm the count follows it as before.
      if (width < 640) assert.match(await nearest(page).locator('a[href="/servis-ara/980"]').innerText(), /4,0/)
      else assert.match(await nearest(page).locator('a[href="/servis-ara/980"]').innerText(), /\(12\)/)
      assert.doesNotMatch(await nearest(page).locator('a[href="/servis-ara/980"]').innerText(), /\d\s?(km|m)\b/)
      await fits(state, label)
      await page.screenshot({ path: path.join(out, `wash-entry-${width}-HOME-${state.signedIn ? 'uye' : 'misafir'}.png`), fullPage: true })
      return tops.map(item => item[0])
    }
    const orders = await Promise.all([washSection(member), washSection(visitor)])
    // The gift count and link that left /firsatlar live in the bubble of the wash home.
    await member.page.getByRole('button', { name: GIFTS + ' hediye yıkama. Kullanmak için dokun', exact: true }).click()
    const gift = member.page.getByRole('dialog', { name: 'Hediye Yıkama', exact: true })
    assert.equal(await gift.getByRole('link', { name: 'Ücretsiz Yıkamayı Kullan' }).getAttribute('href'), '/randevu?hediye=1', 'HOME: the gift link goes to the gift booking')
    await gift.getByText('3/5', { exact: true }).waitFor()
    await gift.getByRole('button', { name: 'Kapat', exact: true }).click()
    // A known location: the nearest card shows the distance instead of the rating, the stations are asked for that place.
    const nearMarks = await openWash(near)
    await assertWashHome(near, 'HOME location', nearMarks.wash)
    await nearest(near.page).locator('a[href="/servis-ara/980"]').getByText(/\d\s?(km|m)$/).waitFor()
    // Madde 5: on the phone the rating stands on the left and the distance on the right (mobile ServiceCardCompact).
    if (width < 640) assert.match(await nearest(near.page).locator('a[href="/servis-ara/980"]').innerText(), /4,0[\s\S]*?\d\s?(km|m)$/, 'HOME location: the rating on the left, the distance on the right')
    else assert.doesNotMatch(await nearest(near.page).locator('a[href="/servis-ara/980"]').innerText(), /\(12\)|4,0/, 'HOME location: no rating beside the distance')
    await near.page.waitForTimeout(300)
    assert.equal(near.stations.at(-1), '?lat=41.15&lng=27.87', 'HOME location: the stations of that place')
    await openWash(calm)
    // No saved station inside 15 km: the empty text alone, no list link and no map card.
    const none = block(calm.page, 'Şarj İstasyonları')
    await none.getByText('Yakında şarj istasyonu bulunamadı').waitFor()
    assert.equal(await none.getByRole('link').count(), 0, 'HOME: no link without a station')
    assert.equal(await none.getByText(/Şarj Noktası|Haritada Keşfet/).count(), 0, 'HOME: no card without a station')
    // The campaign row: the mock's three campaigns, then held answers. The skeleton, the campaigns and the shortcuts take
    // the same room, an expired campaign stays out, a picture that does not load leaves the plain card.
    const offerLinks = (page, name) => offers(page, name).getByRole('link').evaluateAll(list => list.map(el => el.getAttribute('href')))
    const campaignLinks = [501, 502, 503].map(id => '/firsatlar/kampanya/' + id)
    assert.deepEqual(await offerLinks(visitor.page, 'Kampanyalar'), campaignLinks, 'HOME: each campaign leads to its own page')
    const shortcuts = ['/profilim/araclar', '/asistan', '/servis-ara?tip=car_wash']
    const live = (id, extra) => ({ id, title: 'Kampanya ' + id, discount_percentage: 20, end_date: `2030-0${id}-15T00:00:00.000Z`, campaign_image: null, ...extra })
    const ended = live(9, { end_date: '2020-01-01T00:00:00.000Z' })
    const picture = file => ({ campaign_image: { url: origin + file } })
    const offerCases = [
      ['no campaign', [], 'Kısayollar', shortcuts],
      ['a failed read', null, 'Kısayollar', shortcuts],
      ['one and an expired one', [ended, live(1)], 'Kampanyalar', ['/firsatlar/kampanya/1', ...shortcuts.slice(0, 2)]],
      ['four', [live(1, picture('/brand-logo.png')), live(2, picture('/yok.png')), live(3, { title: 'Uzun başlıklı bir kampanya '.repeat(5) }), live(4)], 'Kampanyalar', ['/firsatlar', ...[1, 2, 3].map(id => '/firsatlar/kampanya/' + id)]],
    ]
    const offerReport = await Promise.all(offerCases.map(async ([what, campaigns, name, links]) => {
      const state = await session(false, { campaigns })
      const { page } = state
      const label = 'HOME offers, ' + what
      await openWash(state)
      const waiting = offers(page, 'Kampanyalar yükleniyor')
      await waiting.waitFor()
      const before = (await waiting.boundingBox()).height
      state.answerCampaigns()
      const section = offers(page, name)
      await section.waitFor()
      assert.deepEqual(await offerLinks(page, name), links, label + ': the links')
      if (what === 'four') {
        await section.scrollIntoViewIfNeeded()
        await page.waitForFunction(() => { const images = [...document.querySelectorAll('section[aria-label="Kampanyalar"] img')]; return images.length === 1 && images[0].complete && images[0].naturalWidth > 0 })
      }
      const after = (await section.boundingBox()).height
      assert.ok(Math.abs(after - before) <= 1, label + ': the sections below stay in place ' + JSON.stringify([before, after]))
      // Madde 10: below md the three shortcuts (and the skeleton) are three equal cards in one row; with campaigns the row slides sideways.
      const cards = section.locator(':scope > div:last-child > a')
      assert.equal(await cards.count(), 3, label + ': three cards')
      assert.equal(await columns(cards), 3, label + ': three side by side at every width')
      assert.ok((await section.getByRole('link').evaluateAll(list => list.map(el => el.getBoundingClientRect().height))).every(height => height >= 44), label + ': touch size')
      if (width < 768) {
        const sizes = await cards.evaluateAll(list => list.map(el => { const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)] }))
        if (what === 'no campaign' || what === 'a failed read') {
          assert.ok(sizes.every(([w, height]) => height >= 88 && height <= 92 && Math.abs(w - sizes[0][0]) <= 1), label + ': three equal 88px cards ' + JSON.stringify(sizes))
          const texts = await cards.locator('span.sr-only').allInnerTexts()
          assert.ok(texts.length === 3 && texts.every(Boolean), label + ': the subtitle is kept for the screen reader')
        } else assert.ok(sizes.every(([w]) => w > 150), label + ': the row slides with wide cards ' + JSON.stringify(sizes))
      }
      await fits(state, label)
      await section.screenshot({ path: path.join(out, `wash-entry-${width}-HOME-offers-${what.replaceAll(' ', '-')}.png`) })
      return [what, before, after]
    }))
    report.HOME = { orders, offers: offerReport, stations: near.stations }
    console.log(width, 'HOME: ' + orders.map(list => list.join(' > ')).join(' | ') + ' offers ' + JSON.stringify(offerReport))
    fixture.home = false

    // ---- OFFERS OFF: Oto Yıkama closed, the flags held back; customer with a stored wash choice, then a guest ----
    // D1: both offers pages are complete without the flags. The feed follows the stored type: the wash choice stays a wash
    // feed although the flags close it, also after a refresh.
    Object.assign(fixture, { flags: FLAGS_OFF, flagDelay: 0, offers: true })
    const closedOffers = await session(true, { type: 'car_wash' })
    await holdFlags(closedOffers)
    await assertFeed(closedOffers, 'OFFERS OFF', await open(closedOffers, OFFERS), 'car_wash')
    await shot(closedOffers, 'OFFERS-OFF')
    const closedReads = closedOffers.campaignReads.length
    await campaignFeed(closedOffers.page).getByRole('button', { name: 'Yenile', exact: true }).click()
    await waitReads(closedOffers, () => closedOffers.campaignReads.length, closedReads + 1, 'OFFERS OFF feed refresh')
    assert.ok(closedOffers.campaignReads.slice(closedReads).every(entry => /^\?tip=car_wash(&|$)/.test(entry)), 'OFFERS OFF: the refreshed feed keeps the stored type ' + JSON.stringify(closedOffers.campaignReads))
    await campaignCard(closedOffers.page).waitFor()
    await assertDiscounts(closedOffers, 'DISCOUNTS OFF', await open(closedOffers, DISCOUNT_PAGE))
    await shot(closedOffers, 'DISCOUNTS-OFF')
    const guestOffers = await session(false, { type: 'industrial' })
    await holdFlags(guestOffers)
    await assertFeed(guestOffers, 'OFFERS OFF guest', await open(guestOffers, OFFERS), 'industrial')
    await shot(guestOffers, 'OFFERS-OFF-guest')
    await assertDiscounts(guestOffers, 'DISCOUNTS OFF guest', await open(guestOffers, DISCOUNT_PAGE))
    await shot(guestOffers, 'DISCOUNTS-OFF-guest')
    report.OFFERS_OFF = [closedOffers, guestOffers].map(({ flagAsks, offerApis, campaignReads }) => ({ flagAsks, offerApis, campaignReads }))
    console.log(width, 'OFFERS OFF: ' + JSON.stringify(report.OFFERS_OFF))

    // ---- HASH: the old address of the discount list; Back leaves it behind ----
    await guestOffers.page.goto(origin + '/yardim', { waitUntil: 'domcontentloaded' })
    await guestOffers.page.goto(origin + OFFERS + '#tum-indirimler', { waitUntil: 'domcontentloaded' })
    await guestOffers.page.waitForURL(origin + DISCOUNT_PAGE)
    await discountCard(guestOffers.page).waitFor()
    await guestOffers.page.goBack({ waitUntil: 'domcontentloaded' })
    await guestOffers.page.waitForTimeout(1200)
    assert.equal(guestOffers.page.url(), origin + '/yardim', 'HASH: Back skips the old address')

    // ---- OFFERS ON: every flag enabled, nothing stored: the lists act ----
    Object.assign(fixture, { flags: FLAGS_ON, flagDelay: 0, offers: true })
    const onOffers = await session(true)
    await assertFeed(onOffers, 'OFFERS ON', await open(onOffers, OFFERS))
    assert.equal(await columns(campaignFeed(onOffers.page).getByRole('link')), wantedColumns, 'OFFERS ON: campaign columns')
    // The chips share one row; a chip filters the feed and the car-wash campaign stays.
    const chips = campaignFeed(onOffers.page).locator('button[aria-pressed]')
    assert.deepEqual(await chips.allInnerTexts(), ['Tümü', 'Son Günler', 'En Yüksek İndirim', 'En Yeni'])
    assert.equal(new Set(await chips.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)))).size, 1, 'OFFERS ON: the chips share one row')
    await fits(onOffers, 'OFFERS ON')
    await shot(onOffers, 'OFFERS-ON')
    const chip = campaignFeed(onOffers.page).getByRole('button', { name: 'En Yüksek İndirim', exact: true })
    await chip.click()
    assert.equal(await chip.getAttribute('aria-pressed'), 'true', 'OFFERS ON: the chip is pressed')
    await campaignCard(onOffers.page).waitFor()
    const onWash = await assertDiscounts(onOffers, 'DISCOUNTS ON', await open(onOffers, DISCOUNT_PAGE))
assert.equal(await columns(discounts(onOffers.page).getByRole('article')), discountColumns, 'DISCOUNTS ON: discount columns')
    await fits(onOffers, 'DISCOUNTS ON')
    await shot(onOffers, 'DISCOUNTS-ON')
    // The card's sheet opens on the business's campaign and closes again.
    await discounts(onOffers.page).getByRole('article').filter({ has: onOffers.page.locator('a[href="/servis-ara/980"]') }).getByRole('button', { name: 'Detaylar', exact: true }).click()
    const sheet = onOffers.page.getByRole('dialog', { name: 'Kadıköy Test Yıkama', exact: true })
    await sheet.waitFor()
    await sheet.getByRole('heading', { level: 3, name: 'Kadıköy İndirimi', exact: true }).waitFor()
    await shot(onOffers, 'DISCOUNTS-ON-sheet')
    await sheet.getByRole('button', { name: 'Kapat', exact: true }).click()
    await sheet.waitFor({ state: 'hidden' })
    // The page's refresh reads the wash campaigns again and the card stays.
    const washReads = () => onOffers.offerApis.filter(entry => entry === WASH_SERVICES).length
    assert.equal(onWash.filter(entry => entry === WASH_SERVICES).length, 1, 'DISCOUNTS ON: one read per visit')
    const readsBefore = washReads()
    await main(onOffers.page).getByRole('button', { name: 'Yenile', exact: true }).click()
    await waitReads(onOffers, washReads, readsBefore + 1, 'DISCOUNTS ON refresh')
    await discountCard(onOffers.page).waitFor()
    // "Geri" goes to /firsatlar: through the history, and in a new tab that has none.
    const back = page => visible(page.getByRole('button', { name: 'Geri', exact: true }))
    await back(onOffers.page).click()
    await onOffers.page.waitForURL(origin + OFFERS)
    const [tab] = await Promise.all([onOffers.context.waitForEvent('page'), onOffers.page.evaluate(url => { window.open(url, '_blank', 'noopener') }, origin + DISCOUNT_PAGE)])
    await discountCard(tab).waitFor()
    assert.equal(await tab.evaluate(() => history.length), 1, 'DISCOUNTS ON: the new tab has no history')
    await back(tab).click()
    await tab.waitForURL(origin + OFFERS)
    await tab.close()
    report.OFFERS_ON = { offerApis: onOffers.offerApis, campaignReads: onOffers.campaignReads }
    console.log(width, 'OFFERS ON: ' + JSON.stringify(report.OFFERS_ON))

    // ---- OFFERS OUT: no flags row (503): both pages stay complete ----
    Object.assign(fixture, { flags: null, flagDelay: 0, offers: true })
    const outOffers = await session(true)
    await assertFeed(outOffers, 'OFFERS OUT', await open(outOffers, OFFERS))
    await assertDiscounts(outOffers, 'DISCOUNTS OUT', await open(outOffers, DISCOUNT_PAGE))
    report.OFFERS_OUT = { offerApis: outOffers.offerApis, campaignReads: outOffers.campaignReads }
    console.log(width, 'OFFERS OUT: ' + JSON.stringify(report.OFFERS_OUT))
    fixture.offers = false

    // ---- GUIDE: the home guide is open when a legal text changes (phone width only) ----
    // The consent window (SessionGates) and the guide (a <dialog> in the top layer, it would cover the window) are never
    // in the page together: the gates close the guide in the commit that draws the window. Every change of the page is
    // looked at right after it happens, before the browser can paint or run a later task.
    if (width === 390) {
      const guided = await session(true, { tour: true })
      const law = { waits: false, asks: 0 }
      await guided.page.route(url => url.pathname === '/api/mobil' && url.searchParams.get('path') === 'legal-consent/status', route => {
        law.asks++
        return route.fulfill({ json: { success: true, data: { documents: [{ slug: 'kvkk', title: 'KVKK Aydınlatma Metni', version: 'v9', effectiveDate: null, changeSummary: null, accepted: !law.waits }] } } })
      })
      await guided.page.addInitScript(() => {
        const seen = window.__windows = { consent: 0, together: 0 }
        new MutationObserver(() => {
          if (!document.querySelector('[aria-modal="true"]')) return
          seen.consent++
          if (document.querySelector('dialog[open]')) seen.together++
        }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-modal'] })
      })
      await openWash(guided)
      const guide = guided.page.locator('dialog[data-home-guide][open]')
      const consent = guided.page.getByRole('dialog', { name: 'Yasal Metinlerimizi Güncelledik' })
      await guide.waitFor()
      assert.equal(await consent.count(), 0, 'GUIDE: no consent waits yet')
      law.waits = true
      const asked = law.asks
      // The page comes back to the front: the gates ask again and find a text that waits.
      await guided.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await consent.waitFor()
      assert.ok(law.asks > asked, 'GUIDE: the gates asked again')
      assert.equal(await guide.count(), 0, 'GUIDE: the guide closed under the consent window')
      const seen = await guided.page.evaluate(() => window.__windows)
      assert.ok(seen.consent > 0, 'GUIDE: the observer saw the consent window ' + JSON.stringify(seen))
      assert.equal(seen.together, 0, 'GUIDE: the guide and the consent window were in the page together ' + JSON.stringify(seen))
      report.GUIDE = { ...seen, asks: law.asks }
      console.log(width, 'GUIDE: ' + JSON.stringify(report.GUIDE))
    }

    assert.deepEqual(writes, [], 'nothing was written to the fixture Strapi ' + JSON.stringify(writes))
    for (const state of sessions) {
      assert.deepEqual(state.pageWrites, [], 'no write left the page ' + JSON.stringify(state.pageWrites))
      assert.deepEqual(state.sponsorAsks, [], 'no sponsor picture is requested ' + JSON.stringify(state.sponsorAsks))
      assert.deepEqual(state.serverErrors, [], 'no unexpected 5xx ' + JSON.stringify(state.serverErrors))
      assert.deepEqual(state.errors, [], 'page errors ' + JSON.stringify(state.errors))
    }
    fs.writeFileSync(path.join(out, `wash-entry-${width}.json`), JSON.stringify({ width, ...report, writes }, null, 2))
  } catch (error) {
    for (const state of sessions) await shot(state, 'FAIL').catch(() => {})
    console.error('wash-entry', width, { urls: sessions.map(state => state.page.url()), flags: sessions.map(state => state.flagReads), washApis: sessions.map(state => state.washApis), writes, report })
    throw error
  } finally {
    for (const state of sessions) await state.context.close().catch(() => {})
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
      for (const width of process.env.PROBE_WIDTH ? [Number(process.env.PROBE_WIDTH)] : [390, 820, 1366]) await module.exports(browser, origin, width)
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
