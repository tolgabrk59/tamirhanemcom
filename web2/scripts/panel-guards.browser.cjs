// Loopback-only probe for P06 (panel guards). Boots the existing production build; every /api call of the page is
// answered here, so nothing leaves 127.0.0.1. `PROBE_WIDTH=390 node scripts/panel-guards.browser.cjs guest` runs one
// width and one group (guest, login, state, pages, business, forms, home); without them every width and group runs.
//
// GUEST      : every (hesap) page and /isletmem shows "Giriş Gerekli" at its own address; no login window opens by itself.
// OPEN       : guest pages stay open, no guard card.
// IN PLACE   : login from the card opens the same page without a reload; ?ekle=1 still opens the add-car form.
// WINDOWS    : the car form and the two profile windows cover the header, the bottom bar and the rail; their close button works.
// CUSTOMER   : /isletmem and /isletmem/sorular lead to /profilim with one "Erişim yok" notice.
// OLD URL    : every old /isletmem?bolum=...#... address opens its new page once (P07); Back does not return to it.
// FORMS      : the business pages with a real record: each form opens, saves once and sends the expected body.
// OWNER      : login on /isletmem/kazanc keeps the address; login elsewhere goes to /isletmem.
// ERROR/SLOW : /account 503 shows the retry card (never a redirect); a slow /account never flashes the guest card.
// PAGES      : /profilim/randevular/gecmis and /profilim/yasal (P08), their old hash addresses and the seven documents.
// HOME       : '/' is for guests: a session goes to /hizmet-sec or /isletmem without one visible landing frame (P10).
// SESSION    : logout and account change on a guarded page; logout on /profilim; account deletion message.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')

const out = path.join('output', 'playwright', 'panel-guards')
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const SERVICE = { id: 51, name: 'Test işletmesi', service_type: 'car_wash' }
const USERS = {
  musteri: { id: 71, username: 'musteri', name: 'Test Müşteri', phone: '5550100', jwt: 'fixture-musteri', services: [] },
  ikinci: { id: 72, username: 'ikinci', name: 'İkinci Müşteri', phone: '5550101', jwt: 'fixture-ikinci', services: [] },
  isletme: { id: 73, username: 'isletme', name: 'Test Sahip', phone: '5550102', jwt: 'fixture-isletme', services: [SERVICE] },
}
const HESAP = ['araclar', 'duzenle', 'cuzdanim', 'favoriler', 'degerlendirmeler', 'bildirimler', 'odeme', 'odeme/gecmis',
  'teklifler', 'gizlilik', 'engellenenler', 'tercihler', 'sorular', 'randevular/gecmis'].map(name => '/profilim/' + name)
const SECTIONS = { bilgiler: 'servis-bilgileri', fiyatlar: 'fiyatlar', imkanlar: 'imkanlar', saatler: 'calisma-saatleri', kapali: 'kapali-saatler', personel: 'personel', indirimler: 'indirimler', yorumlar: 'yorumlar' }
const OWNER = ['/isletmem', '/isletmem/sorular', '/isletmem/kazanc', '/isletmem/indirimler/yeni', '/isletmem/indirimler/5', ...Object.values(SECTIONS).map(name => '/isletmem/' + name)]
// The answer of /api/campaigns/<id> (normalizeCampaign): inside its dates, no business.
const CAMPAIGN = { id: 5, is_active: true, publishedAt: '2026-12-01T00:00:00.000Z', title: 'Misafire açık kampanya', description: 'Test', campaign_category: 'Bakım', terms_conditions: '',
  discount_percentage: 15, start_date: '2026-12-01T00:00:00.000Z', end_date: '2030-12-31T00:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z', service_type_filter: 'all', campaign_image: null, service: null, services: [] }
const CAMPAIGN_PAGE = '/firsatlar/kampanya/' + CAMPAIGN.id
const LEGAL_DELAY = 1200
const OPEN = ['/hizmet-sec', '/oto-yikama', '/servis-ara', '/firsatlar', '/firsatlar/indirimler', CAMPAIGN_PAGE, '/asistan', '/profilim', '/profilim/destek', '/yardim',
  '/profilim/yasal', '/profilim/yasal/kvkk']

const washPrice = price => ({ price, duration: 30, active: true })
const business = () => ({
  writes: [],
  service: {
    id: 51, name: 'Test işletmesi', service_type: 'car_wash', location: 'Çorlu, Tekirdağ', latitude: 41.16, longitude: 27.8, phone: '5321234567',
    available: true, categories: [{ id: 4 }], ProfilePicture: null, gallery: [], has_wifi: true, is_open_24_7: false,
    working_hours: Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => [day, { open: '09:00:00.000', close: '18:00:00.000', closed: false }])),
    car_wash_pricing: { dis_yikama: { otomobil: washPrice(200), suv: washPrice(260) }, ic_temizlik: { otomobil: washPrice(300) } },
  },
  people: [{ id: 11, name: 'Ayşe Usta', phone: '5550111', specialization: 'Kasa' }],
  blocks: [],
  campaigns: [{ id: 5, service: { id: 51 }, title: 'HAFTA SONU', description: 'İki gün', is_active: true, campaign_type: 'first_wash', discount_type: 'percentage', discount_value: 10,
    applicable_car_wash_services: ['dis_yikama'], start_date: '2026-12-01T00:00:00.000Z', end_date: '2030-12-31T00:00:00.000Z', story_background_key: 'bg_2', views: 3, clicks: 2, conversions: 1 }],
})
/** Answers one owner request from the record above, or returns undefined. */
function answer(store, method, url, body) {
  const target = url.searchParams.get('path') || ''
  if (url.pathname === '/api/categories') return [{ id: 4, name: 'Oto Yıkama', category_type: 'car_wash' }, { id: 6, name: 'Detay', category_type: 'car_wash' }]
  if (url.pathname !== '/api/mobil') return
  if (method !== 'GET') {
    store.writes.push({ method, target, body })
    if (target === 'services/51') {
      const { categories, ...fields } = body.data
      Object.assign(store.service, fields, categories && { categories: categories.map(id => ({ id })) })
    } else if (target === 'technicians') store.people.push({ id: 12, ...body.data })
    else if (target === 'saat-kapatmalari') store.blocks.push({ id: 21, ...body })
    else if (target === 'saat-kapatmalari/21') store.blocks = []
    else if (target === 'wash-home-campaigns/my-service') store.campaigns.push({ ...store.campaigns[0], id: 6, ...body.data })
    else if (target === 'wash-home-campaigns/my-service/5' && method === 'PUT') Object.assign(store.campaigns[0], body.data)
    else if (target === 'wash-home-campaigns/my-service/5/toggle-active') store.campaigns[0].is_active = !store.campaigns[0].is_active
    else return { fixture: 'unknown write' }
    return { success: true, data: {} }
  }
  if (target === 'services/51') return { data: store.service }
  if (target === 'technicians') return { data: store.people }
  if (target === 'technicians/atamalar') return { data: { sayilar: { 11: { ay: 2, toplam: 9 } } } }
  if (target === 'saat-kapatmalari/benim') return { data: store.blocks }
  if (target === 'business-campaigns/51') return { data: store.campaigns }
}

module.exports = async function run(browser, origin, width, only) {
  const group = name => !only || only === name
  fs.mkdirSync(out, { recursive: true })
  const opened = []
  const passed = []
  const session = async (user, options = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const state = { context, page, errors: [], deny: false, delay: 0, deletes: 0, unexpected: [], fail: null, campaignCalls: [], likes: [], holdLegal: false, held: 0, ...options }
    opened.push(state)
    page.on('pageerror', error => state.errors.push(page.url() + ' ' + error.message))
    page.on('console', message => {
      if (/Minified React error|hydration failed/i.test(message.text())) state.errors.push(page.url() + ' ' + message.text())
    })
    await page.addInitScript(stored => {
      localStorage.setItem('tamirhanem-intro-seen', '1')
      localStorage.setItem('th-home-tour-guest', 'done')
      // Seeded once: a later full page load must keep the session the scenario left behind.
      if (stored && !localStorage.getItem('fixture-seeded')) localStorage.setItem('th_user', JSON.stringify(stored))
      localStorage.setItem('fixture-seeded', '1')
      window.seen = []
      let titled = false
      new MutationObserver(() => {
        const title = !!document.querySelector('main h1')
        if (titled && !title) window.titleLost = document.querySelector('main .animate-spin') ? 'loader' : document.querySelector('main')?.textContent.slice(0, 120) || 'empty'
        titled = title
        const text = document.querySelector('main')?.textContent || ''
        for (const word of ['Giriş Gerekli', 'Randevularınız Burada Görünür', 'Erişim yok', 'İşletme hesabı gerekiyor', 'Hizmetlerimiz'])
          if (text.includes(word) && !window.seen.includes(word)) window.seen.push(word)
      }).observe(document, { childList: true, subtree: true })
    }, user && USERS[user])
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (state.holdLegal && /\/chunks\/app\/.*\/profilim\/yasal\/.*\.js$/.test(decodeURIComponent(url.pathname))) {
        state.held++
        await pause(LEGAL_DELAY)
      }
      if (!url.pathname.startsWith('/api/')) return route.continue()
      const caller = Object.values(USERS).find(item => request.headers().authorization === 'Bearer ' + item.jwt)
      const target = url.searchParams.get('path')
      const json = (body, status = 200) => route.fulfill({ status, json: body })
      if (url.pathname.startsWith('/api/campaigns/')) {
        state.campaignCalls.push({ path: url.pathname, authorization: request.headers().authorization })
        if (url.pathname === '/api/campaigns/' + CAMPAIGN.id) return json({ data: CAMPAIGN })
      }
      if (url.pathname === '/api/auth/login') {
        const body = request.postDataJSON()
        const { services, jwt, ...profile } = USERS[body.identifier]
        return json({ success: true, jwt, user: profile })
      }
      if (state.fail && target === state.fail) return json({ message: 'fixture' }, 503)
      const own = state.store && (caller?.id === 73 || url.pathname === '/api/categories') && answer(state.store, request.method(), url, request.method() === 'GET' ? null : request.postDataJSON())
      if (own) {
        await pause(request.method() === 'GET' ? 0 : state.store.slow || 250)
        return json(own)
      }
      if (request.method() === 'DELETE' && target === 'users/delete-account') {
        state.deletes++
        return json({ success: true, cleanupComplete: true })
      }
      if (state.profile && url.pathname === '/api/auth/profile')
        return request.method() === 'GET' ? json({ success: true, user: state.profile }) : json({ code: 'PHONE_CHANGE_REAUTH_REQUIRED', methods: ['password'], oldPhoneLast4: '4567' }, 403)
      if (state.profile && url.pathname === '/api/profile/verify') return json({ success: true, verificationToken: 'fixture' })
      if (request.method() !== 'GET') {
        state.unexpected.push(request.method() + ' ' + url.pathname + url.search)
        return json({ success: true, data: {} })
      }
      if (target === 'account') {
        await pause(state.delay)
        if (state.deny) return json({ message: 'fixture' }, 503)
        if (!caller) return json({ message: 'fixture' }, 401)
        return json({ id: caller.id, services: caller.services, service: caller.services[0] || null })
      }
      if (url.pathname === '/api/auth/profile')
        return state.denyProfile ? json({ success: false, error: 'fixture' }, 500) : json({ success: true, user: { id: caller?.id, name: caller?.name, avatar: origin + '/brand-logo.png' } })
      if (url.pathname === '/api/user/likes') {
        state.likes.push(url.search)
        if (url.searchParams.get('kind') === 'ratings')
          return json({ success: true, data: [{ id: 1, serviceName: 'Yıkama ' + caller?.id, serviceLocation: '', serviceImage: null, rating: 5, comment: '', createdAt: '2026-12-01' }] })
      }
      if (target === 'support-conversations/my') return json({ success: true, categoryStats: {}, totalUnread: caller?.id === 71 ? 7 : 0 })
      if (target === 'legal-consent/status') return json({ success: true, data: { documents: [] } })
      if (target === 'notifications/preferences') return json({ success: true, data: { masterEnabled: true, categorySettings: {} } })
      return json({ success: true, data: [], disabled: [], features: { paymentMode: 'lead_gen' } })
    })
    return state
  }
  const go = (state, address) => state.page.goto(origin + address, { waitUntil: 'domcontentloaded' })
  const main = state => state.page.locator('main')
  const card = state => main(state).getByRole('heading', { name: 'Giriş Gerekli', exact: true })
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  const modal = state => state.page.locator('[data-modal-card]').first()
  const alert = state => state.page.getByRole('alertdialog')
  const address = state => { const url = new URL(state.page.url()); return url.pathname + url.search }
  const atPath = (state, wanted) => state.page.waitForFunction(value => location.pathname === value, wanted)
  const seen = (state, word) => state.page.evaluate(value => window.seen.includes(value), word)
  const stored = state => state.page.evaluate(() => localStorage.getItem('th_user'))
  const shot = (state, name) => state.page.screenshot({ path: path.join(out, `${width}-${name}.png`) })
  const fits = async (state, name) => assert.ok(await state.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': no sideways scroll')
  const signIn = async (state, identifier) => {
    await modal(state).locator('input[autocomplete="username"]').fill(identifier)
    await modal(state).locator('input[autocomplete="current-password"]').fill('GizliSifre123')
    await modal(state).locator('form button[type="submit"]').click()
  }
  const setSession = (state, user) => state.page.evaluate(value => {
    if (value) localStorage.setItem('th_user', JSON.stringify(value))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  }, user && USERS[user])
  const done = async (state, name) => {
    assert.deepEqual(state.errors, [], name + ': page errors')
    assert.deepEqual(state.unexpected, [], name + ': unexpected writes')
    await state.context.close()
    passed.push(name)
  }

  let current = ''
  try {
    let state
    if (group('guest')) {
    current = 'GUEST'
    state = await session()
    for (const url of [...HESAP, ...OWNER]) {
      current = 'GUEST ' + url
      await go(state, url)
      await card(state).waitFor()
      await pause(400)
      assert.equal(address(state), url, 'the address stays')
      assert.equal(await modal(state).count(), 0, 'the login window does not open by itself')
      assert.equal(await button(main(state), 'Giriş Yap').count(), 1)
      assert.equal(await button(main(state), 'Kayıt Ol').count(), 1)
      await fits(state, url)
      if (url === '/profilim/araclar') await shot(state, 'misafir')
    }
    current = 'GUEST randevular'
    await go(state, '/profilim/randevular')
    await main(state).getByText('Randevularınız Burada Görünür').waitFor()
    await shot(state, 'misafir-randevular')
    current = 'GUEST booking'
    await go(state, '/randevu')
    const gate = state.page.getByRole('dialog', {name:'Giriş Gerekli'})
    await gate.waitFor()
    assert.equal(await button(gate,'Giriş Yap').count(),1)
    assert.equal(await button(gate,'Vazgeç').count(),1)
    assert.equal(await modal(state).count(),0)
    for (const url of OPEN) {
      current = 'OPEN ' + url
      state.campaignCalls = []
      await go(state, url)
      await main(state).waitFor()
      if (url === CAMPAIGN_PAGE) await main(state).getByRole('heading', { name: CAMPAIGN.title, exact: true }).waitFor()
      if (url === '/firsatlar/indirimler') await main(state).getByRole('heading', { level: 1, name: 'İndirimli Yıkamalar', exact: true }).waitFor()
      await pause(500)
      assert.equal(await card(state).count(), 0, 'open to guests')
      assert.equal(await seen(state, 'Giriş Gerekli'), false, 'the guard card never flashes')
      assert.equal(address(state).split('?')[0], url)
      const api = { [CAMPAIGN_PAGE]: '/api/campaigns/' + CAMPAIGN.id, '/firsatlar/indirimler': '/api/campaigns/wash-services' }[url]
      if (api) {
        assert.ok(state.campaignCalls.some(call => call.path === api), 'the page asks for ' + api)
        assert.ok(state.campaignCalls.every(call => call.authorization === undefined), 'a guest request has no Authorization header')
      }
    }
    await done(state, 'GUEST + OPEN')

    for (const user of [null, 'musteri']) {
      current = 'ASSISTANT footer ' + (user || 'misafir')
      state = await session(user)
      const footer = state.page.locator('footer')
      await go(state, '/asistan')
      await main(state).getByRole('heading', { name: 'TamirHanem Asistan' }).waitFor()
      await pause(500)
      assert.equal(await footer.isVisible(), width >= 768, 'the phone assistant has no legal footer')
      if (width < 768) {
        const scrolled = await state.page.evaluate(() => { window.scrollTo(0, 9999); return { top: window.scrollY, extra: document.documentElement.scrollHeight - innerHeight } })
        assert.deepEqual(scrolled, { top: 0, extra: 0 }, 'the document does not scroll')
      }
      await shot(state, 'asistan-' + (user || 'misafir'))
      await go(state, '/profilim')
      await main(state).waitFor()
      await footer.getByRole('link', { name: 'KVKK' }).first().waitFor()
      await done(state, current)
    }
    }

    if (group('login')) {

    current = 'IN PLACE'
    state = await session()
    await go(state, '/profilim/degerlendirmeler')
    await card(state).waitFor()
    await state.page.evaluate(() => { window.sameDocument = true })
    await button(main(state), 'Giriş Yap').click()
    await signIn(state, 'musteri')
    await main(state).getByText('Yıkama 71').waitFor()
    assert.equal(address(state), '/profilim/degerlendirmeler')
    assert.equal(await state.page.evaluate(() => window.sameDocument), true, 'no reload')
    current = 'ACCOUNT CHANGE'
    await setSession(state, 'ikinci')
    await main(state).getByText('Yıkama 72').waitFor()
    assert.equal(await main(state).getByText('Yıkama 71').count(), 0, 'the previous account is gone')
    current = 'LOGOUT'
    await setSession(state, null)
    await card(state).waitFor()
    await pause(400)
    assert.equal(address(state), '/profilim/degerlendirmeler', 'logout keeps the address')
    assert.equal(await main(state).getByText('Yıkama 72').count(), 0)
    await done(state, 'IN PLACE + ACCOUNT CHANGE + LOGOUT')

    current = 'RATINGS profile and type'
    state = await session('musteri')
    const summary = main(state).getByRole('region', { name: 'Profil Özeti', exact: true })
    await go(state, '/profilim/degerlendirmeler')
    await summary.getByText('Test Müşteri', { exact: true }).waitFor()
    assert.equal(await summary.locator('img').getAttribute('src'), origin + '/brand-logo.png')
    await main(state).getByText('Tüm değerlendirmeleriniz', { exact: true }).waitFor()
    assert.ok(state.likes.length && state.likes.every(query => !query.includes('tip=')), 'no type filter')
    await state.page.evaluate(() => localStorage.setItem('th-service-type-71', 'car_wash'))
    state.likes = []
    state.denyProfile = true
    await go(state, '/profilim/degerlendirmeler')
    await main(state).getByText('Oto yıkama değerlendirmeleriniz', { exact: true }).waitFor()
    await main(state).getByText('Yıkama 71').waitFor()
    assert.ok(state.likes.length && state.likes.every(query => query.endsWith('&tip=car_wash')), 'only car wash')
    await summary.getByText('Kullanıcı', { exact: true }).waitFor()
    assert.equal(await summary.locator('[data-photo-placeholder]').count(), 1)
    await done(state, 'RATINGS profile and type')

    current = 'WALLET LOGOUT'
    state = await session('musteri')
    for (const url of ['/profilim/cuzdanim', '/profilim/odeme/gecmis', '/profilim/teklifler', '/profilim/duzenle', '/profilim/araclar']) {
      current = 'LOGOUT ' + url
      await setSessionAfter(state, url)
    }
    async function setSessionAfter(target, url) {
      await target.page.goto(origin + '/profilim/destek', { waitUntil: 'domcontentloaded' })
      await setSession(target, 'musteri')
      await go(target, url)
      await button(target.page, 'Bildirimler').or(target.page.locator('main h1')).first().waitFor()
      await pause(500)
      await setSession(target, null)
      await card(target).waitFor()
      await pause(500)
      assert.equal(address(target), url, 'an emptied session does not navigate')
    }
    await done(state, 'LOGOUT on data pages')

    current = 'ADD CAR'
    state = await session()
    await go(state, '/profilim/araclar?ekle=1')
    await card(state).waitFor()
    await button(main(state), 'Giriş Yap').click()
    await signIn(state, 'musteri')
    await state.page.getByRole('heading', { name: 'Araç Ekle', exact: true }).waitFor()
    await done(state, 'ADD CAR')

    current = 'WINDOWS car form'
    state = await session('musteri', { profile: { id: 71, username: 'musteri', firstName: 'Test', lastName: 'Müşteri', email: '', phone: '5321234567', gender: 'Kadın', birthDate: '1990-01-01' } })
    // Every fixed bar of the panel is sampled at its centre and near its corners: the point must belong to the window.
    const covers = async name => {
      const dialog = state.page.getByRole('dialog', { name, exact: true })
      await dialog.waitFor()
      await pause(800) // the page has faded in
      const bars = await dialog.evaluate(box => [...document.querySelectorAll('header, nav')].flatMap(bar => {
        const r = bar.getBoundingClientRect()
        if (getComputedStyle(bar).position !== 'fixed' || !r.width || !r.height || box.contains(bar)) return []
        const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 24, r.top + 24], [r.right - 24, r.top + 24], [r.left + 24, r.bottom - 12], [r.right - 24, r.bottom - 12]]
        return [{ bar: bar.tagName + ' ' + [r.left, r.top, r.width, r.height].map(Math.round).join(','), covered: points.map(([x, y]) => box.contains(document.elementFromPoint(x, y))) }]
      }))
      assert.equal(bars.length, width < 1024 ? 2 : 1, 'the bars of this width ' + JSON.stringify(bars))
      assert.ok(bars.every(item => item.covered.every(Boolean)), name + ' covers the bars ' + JSON.stringify(bars))
      return dialog
    }
    await go(state, '/profilim/araclar')
    await button(main(state), 'Araç Ekle').first().click()
    let shown = await covers('Yeni Araç Ekle')
    await shot(state, 'pencere-arac')
    const sheet = await shown.locator('[data-vehicle-form]').boundingBox()
    if (width < 768) assert.ok(Math.abs(sheet.y + sheet.height - 900) < 2, 'the form sits on the bottom edge')
    else assert.ok(Math.abs(2 * sheet.y + sheet.height - 900) < 4, 'the form is centred')
    assert.equal(await button(shown, 'İptal').count(), 0)
    await button(shown, 'Kapat').click()
    await shown.waitFor({ state: 'detached' })
    current = 'WINDOWS profile'
    await go(state, '/profilim/duzenle')
    await state.page.waitForFunction(() => document.querySelector('#pf-telefon')?.value === '(532) 123 45 67')
    const change = async () => {
      await state.page.locator('#pf-telefon').fill('5339876543')
      await main(state).locator('form[aria-label="Kişisel Bilgiler"]').evaluate(form => form.requestSubmit())
      await state.page.getByRole('dialog', { name: 'Doğrulama' }).waitFor()
    }
    await change()
    shown = await covers('Doğrulama')
    await shot(state, 'pencere-dogrulama')
    await button(shown, 'Vazgeç').click()
    await shown.waitFor({ state: 'detached' })
    await change()
    await state.page.locator('#pf-otp').fill('123456')
    await button(state.page, 'Doğrula ve Kaydet').click()
    shown = await covers('Kimliğinizi Doğrulayın')
    await shot(state, 'pencere-duzenle')
    await button(shown, 'Vazgeç').click()
    await shown.waitFor({ state: 'detached' })
    for (const [url, title] of [['/profilim/cuzdanim', 'TamirHanem Cüzdan'], ['/profilim/odeme/gecmis', 'Geçmiş Ödemelerim']]) {
      await go(state, url)
      await main(state).getByRole('heading', { level: 1, name: title, exact: true }).waitFor()
      await main(state).getByText('Online ödeme kapalı', { exact: true }).waitFor()
      assert.equal(await main(state).getByRole('link', { name: 'Ana Sayfaya Dön' }).getAttribute('href'), '/oto-yikama')
      assert.equal(await button(main(state), 'Geri Dön').count(), 1)
    }
    await done(state, 'WINDOWS')

    current = 'CUSTOMER'
    state = await session('musteri')
    for (const url of ['/isletmem', '/isletmem/sorular', '/isletmem/fiyatlar']) {
      current = 'CUSTOMER ' + url
      await go(state, url)
      await atPath(state, '/profilim')
      await alert(state).getByText('Erişim yok', { exact: true }).waitFor()
      if (url === '/isletmem') await shot(state, 'erisim-yok')
      await button(alert(state), 'Tamam').click()
      await alert(state).waitFor({ state: 'detached' })
      await pause(300)
      assert.equal(address(state), '/profilim', 'the notice leaves no query behind')
      assert.equal(await main(state).getByText('Test Müşteri').first().isVisible(), true)
      await state.page.reload({ waitUntil: 'domcontentloaded' })
      await main(state).getByText('Test Müşteri').first().waitFor()
      await pause(300)
      assert.equal(await alert(state).count(), 0, 'shown once')
    }
    await done(state, 'CUSTOMER')

    current = 'OWNER in place'
    state = await session()
    await go(state, '/isletmem/kazanc')
    await card(state).waitFor()
    await state.page.evaluate(() => { window.sameDocument = true })
    await button(main(state), 'Giriş Yap').click()
    await signIn(state, 'isletme')
    await main(state).locator('[data-owner-panel]').first().waitFor()
    await pause(800)
    assert.equal(address(state), '/isletmem/kazanc')
    assert.equal(await state.page.evaluate(() => window.sameDocument), true, 'no reload')
    await done(state, 'OWNER in place')

    current = 'OWNER elsewhere'
    state = await session()
    await go(state, '/profilim/destek')
    await main(state).getByText('Ödeme Sorunları').waitFor()
    await go(state, '/firsatlar')
    await main(state).waitFor()
    await pause(800)
    await state.page.evaluate(() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'login' } })))
    await signIn(state, 'isletme')
    // The login goes to /isletmem while the tab itself sends an owner to Kazanç; either may win, no other page and no loop.
    const ownerPages = ['/isletmem', '/isletmem/kazanc']
    await state.page.waitForFunction(pages => pages.includes(location.pathname), ownerPages)
    await main(state).locator('[data-owner-panel]').first().waitFor()
    await pause(800)
    assert.ok(ownerPages.includes(address(state)), 'the owner stays in the panel ' + address(state))
    await done(state, 'OWNER elsewhere')

    current = 'OWNER from help'
    state = await session()
    await go(state, '/yardim')
    await main(state).first().waitFor()
    await pause(800)
    await state.page.evaluate(() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'login' } })))
    await signIn(state, 'isletme')
    await atPath(state, '/isletmem')
    await main(state).locator('[data-owner-panel]').first().waitFor()
    await pause(800)
    assert.equal(address(state), '/isletmem')
    await done(state, 'OWNER from help')

    current = 'CUSTOMER logs in on /isletmem'
    state = await session()
    await go(state, '/isletmem')
    await card(state).waitFor()
    await button(main(state), 'Giriş Yap').click()
    await signIn(state, 'musteri')
    await atPath(state, '/profilim')
    await alert(state).getByText('Erişim yok', { exact: true }).waitFor()
    await done(state, 'CUSTOMER logs in on /isletmem')
    }

    if (group('state')) {

    // A removed page redirects (third value) only once the account is known.
    for (const [user, url, target = url] of [['musteri', '/profilim/odeme', '/profilim/odeme/gecmis'], ['musteri', '/profilim/engellenenler', '/profilim/gizlilik'], ['isletme', '/isletmem/kazanc'], ['musteri', '/profilim/randevular']]) {
      current = 'ERROR ' + url
      state = await session(user, { deny: true })
      await go(state, url)
      await button(main(state), 'Tekrar dene').waitFor()
      await pause(500)
      assert.equal(address(state), url, 'a failed /account never redirects')
      assert.equal(await card(state).count(), 0)
      assert.equal(await button(main(state), 'Çıkış Yap').count(), 1)
      if (user === 'isletme') await shot(state, 'hata')
      state.deny = false
      await button(main(state), 'Tekrar dene').click()
      await button(main(state), 'Tekrar dene').waitFor({ state: 'detached' })
      await pause(500)
      await atPath(state, target)
      assert.equal(address(state), target)
      for (const word of ['Giriş Gerekli', 'Erişim yok', 'Randevularınız Burada Görünür']) assert.equal(await seen(state, word), false, word)
      await done(state, current)
    }

    for (const [user, url] of [['musteri', '/profilim/gizlilik'], ['musteri', '/profilim/sorular'], ['musteri', '/profilim/randevular'], ['isletme', '/isletmem']]) {
      current = 'SLOW ' + url
      state = await session(user, { delay: 1100 })
      await go(state, url)
      await pause(700)
      assert.equal(await main(state).getByRole('status').first().isVisible(), true, 'a loading state is announced')
      await pause(1500)
      assert.equal(address(state), url)
      for (const word of ['Giriş Gerekli', 'Erişim yok', 'İşletme hesabı gerekiyor', 'Randevularınız Burada Görünür'])
        assert.equal(await seen(state, word), false, 'no flash of ' + word)
      await done(state, current)
    }

    current = 'PROFILE LOGOUT'
    state = await session('musteri')
    await go(state, '/profilim')
    await main(state).getByText('Test Müşteri').first().waitFor()
    await main(state).getByRole('button', { name: 'ÇIKIŞ YAP', exact: true }).click()
    await alert(state).getByRole('button').last().click()
    await modal(state).waitFor()
    await pause(500)
    assert.equal(address(state), '/profilim')
    await main(state).getByText('Misafir Kullanıcı').waitFor()
    await done(state, 'PROFILE LOGOUT')

    current = 'DELETE'
    state = await session('musteri')
    await go(state, '/profilim/gizlilik')
    await main(state).getByRole('button', { name: /^Hesabımı Sil/ }).click()
    await button(alert(state), 'Hesabımı Sil').click()
    await alert(state).getByText('Hesabınız Silindi', { exact: true }).waitFor()
    await pause(600)
    assert.equal(await alert(state).getByText('Hesabınız Silindi', { exact: true }).isVisible(), true, 'the message stays')
    assert.equal(await stored(state), null, 'the session is removed at once')
    assert.equal(state.deletes, 1)
    await shot(state, 'hesap-silindi')
    await button(alert(state), 'Tamam').click()
    await atPath(state, '/profilim')
    await modal(state).waitFor()
    await done(state, 'DELETE')

    current = 'SUPPORT'
    state = await session('musteri')
    await go(state, '/profilim/destek')
    await main(state).getByText('7 okunmamış mesaj').waitFor()
    await setSession(state, null)
    await main(state).getByText('7 okunmamış mesaj').waitFor({ state: 'detached' })
    assert.equal(await card(state).count(), 0, 'support stays open to guests')
    await done(state, 'SUPPORT')
    }

    if (group('pages')) {
    const h1 = (state, name) => main(state).getByRole('heading', { level: 1, name, exact: true })
    for (const [user, title, empty] of [
      ['musteri', 'Geçmiş Randevular', 'Geçmiş Randevu Yok'],
      ['isletme', 'Servis Geçmişi', 'Servis Geçmişi Boş'],
    ]) {
      current = 'HISTORY ' + user
      state = await session(user)
      // The old address keeps its query and leaves no hash; Back does not return to it.
      await go(state, '/profilim')
      await button(main(state), 'ÇIKIŞ YAP').waitFor()
      await go(state, '/profilim/randevular?kaynak=eski#gecmis')
      await atPath(state, '/profilim/randevular/gecmis')
      await h1(state, title).waitFor()
      assert.equal(address(state), '/profilim/randevular/gecmis?kaynak=eski')
      assert.equal(new URL(state.page.url()).hash, '')
      await main(state).getByText(empty, { exact: true }).waitFor()
      assert.equal(await main(state).getByRole('group', { name: 'Randevu durumu' }).count(), 0, 'no status chips')
      assert.equal(await main(state).getByRole('group', { name: 'Geçmiş filtresi' }).count(), 1, 'mobile history chips remain')
      assert.equal(await main(state).getByRole('region', { name: 'Geçmiş özeti' }).count(), 0, 'no summary for an empty history')
      assert.equal(await button(main(state), 'Aktif').count(), 0, 'no Aktif tab')
      await fits(state, current)
      await shot(state, 'gecmis-' + user)
      await state.page.goBack({ waitUntil: 'domcontentloaded' })
      await pause(600)
      assert.equal(address(state), '/profilim', 'Back leaves the history page')
      current = 'LIST ' + user
      await go(state, '/profilim/randevular')
      await main(state).getByRole('group', { name: 'Randevu durumu' }).waitFor()
      // PD: one chip row in the mobile order, Tümü pressed by default; the history is its own page.
      assert.equal(await button(main(state), 'Aktif').count(), 0, 'no Aktif tab on the list')
      assert.equal(await button(main(state), 'Geçmiş').count(), 0, 'no Geçmiş tab on the list')
      assert.equal(await main(state).getByRole('group', { name: 'Randevu durumu' }).locator('button[aria-pressed="true"]').innerText(), 'Tümü (0)')
      assert.equal(await main(state).getByRole('group', { name: 'Randevu durumu' }).getByRole('button').count(), user === 'isletme' ? 9 : 5)
      await done(state, 'HISTORY ' + user)
    }

    current = 'LEGAL'
    state = await session()
    await go(state, '/profilim#yasal')
    await atPath(state, '/profilim/yasal')
    await h1(state, 'Yasal Dokümanlar').waitFor()
    const links = main(state).locator('a[href^="/profilim/yasal/"]')
    const hrefs = await links.evaluateAll(items => items.map(item => item.getAttribute('href')))
    const titles = new Set()
    assert.deepEqual(hrefs.map(href => href.split('/').pop()), ['kullanici-sozlesmesi', 'kvkk', 'gizlilik-politikasi', 'acik-riza', 'mesafeli-hizmet', 'iptal-iade', 'etk'])
    await fits(state, 'legal list')
    await shot(state, 'yasal')
    for (const href of hrefs) {
      current = 'LEGAL ' + href
      const response = await go(state, href)
      assert.equal(response.status(), 200)
      // A stale page is served once more while it is renewed (an earlier run may have stored an empty one).
      for (let attempt = 0; attempt < 5 && !(await main(state).locator('article').count()); attempt++) {
        await pause(700)
        await go(state, href)
      }
      // The h1 is counted after every script has run.
      await state.page.waitForLoadState('load')
      await state.page.waitForFunction(() => !document.querySelector('main .animate-spin'))
      await main(state).getByRole('heading', { level: 1 }).first().waitFor()
      // The server text alone proves nothing: React has to own the article before the page is judged.
      await state.page.waitForFunction(() => { const node = document.querySelector('main article'); return node && Object.keys(node).some(key => key.startsWith('__reactProps')) })
      await pause(300)
      assert.equal(await main(state).locator('.animate-spin').count(), 0, 'no loading screen left')
      assert.ok((await main(state).locator('article').innerText()).trim().length > 0, 'the document has a text')
      titles.add(await main(state).getByRole('heading', { level: 1 }).first().innerText())
      assert.equal(await main(state).getByRole('heading', { level: 1 }).count(), 1, 'one h1')
      const lost = await state.page.evaluate(() => window.titleLost)
      assert.equal(lost, undefined, 'nothing replaces the server text')
      await fits(state, href)
      if (href.endsWith('/kvkk')) await shot(state, 'yasal-kvkk')
    }
    assert.equal(titles.size, hrefs.length, 'every address shows its own document ' + JSON.stringify([...titles]))
    current = 'LEGAL unknown'
    assert.equal((await go(state, '/profilim/yasal/yok')).status(), 404)
    current = 'LEGAL menu'
    await go(state, '/profilim')
    await main(state).locator('a[href="/profilim/yasal"]').first().click()
    await atPath(state, '/profilim/yasal')
    await done(state, 'LEGAL')

    // The page's own script arrives late: the server text must stay on screen, in every frame, until React owns it.
    const vanished = []
    for (const user of [null, 'musteri']) {
      state = await session(user, { holdLegal: true })
      await state.page.addInitScript(() => {
        window.frames_ = { shown: 0, lost: 0, waiting: 0 }
        const sample = () => {
          const article = document.querySelector('main article')
          const visible = !!article && article.getClientRects().length > 0 && article.innerText.trim().length > 0
          if (visible) {
            window.frames_.shown++
            if (!Object.keys(article).some(key => key.startsWith('__reactProps'))) window.frames_.waiting++
          } else if (window.frames_.shown) window.frames_.lost++
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      for (const href of hrefs) {
        current = 'LEGAL SLOW SCRIPT ' + (user || 'misafir') + ' ' + href
        state.held = 0
        await go(state, href)
        await state.page.waitForFunction(() => { const node = document.querySelector('main article'); return node && Object.keys(node).some(key => key.startsWith('__reactProps')) })
        await pause(300)
        const result = await state.page.evaluate(() => ({ ...window.frames_, title: window.titleLost }))
        assert.ok(state.held > 0, 'the script of the page was held back')
        assert.ok(result.shown > 0, 'the text was on screen')
        if (result.lost || result.title) vanished.push({ user: user || 'misafir', href, ...result })
        else assert.ok(result.waiting > 0, 'the server text was on screen before React owned it')
      }
      await done(state, 'LEGAL SLOW SCRIPT ' + (user || 'misafir'))
    }
    assert.deepEqual(vanished, [], 'the server text never disappears')
    }

    if (group('business')) {
    state = await session('isletme')
    for (const [old, wanted] of [
      ['?bolum=panel', '/isletmem'], ['?bolum=kazanc', '/isletmem/kazanc'], ['?bolum=ayarlar', '/profilim'],
      ...Object.entries(SECTIONS).map(([hash, name]) => ['?bolum=ayarlar&kaynak=eski#' + hash, '/isletmem/' + name + '?kaynak=eski']),
    ]) {
      current = 'OLD URL ' + old
      await go(state, '/yardim')
      await main(state).waitFor()
      await go(state, '/isletmem' + old)
      await state.page.waitForFunction(value => location.pathname + location.search === value, wanted)
      await pause(500)
      assert.equal(new URL(state.page.url()).hash, '', 'no hash left')
      await state.page.goBack({ waitUntil: 'domcontentloaded' })
      await pause(500)
      assert.equal(address(state), '/yardim', 'Back skips the old address')
    }
    const titles = []
    for (const name of ['kazanc', ...Object.values(SECTIONS), 'indirimler/yeni']) {
      current = 'PAGE ' + name
      await go(state, '/isletmem/' + name)
      await main(state).locator('[data-owner-panel]').first().waitFor()
      const title = main(state).getByRole('heading', { level: 1 })
      await title.first().waitFor()
      await pause(700)
      assert.equal(await title.count(), 1, 'one h1')
      titles.push(await title.innerText())
      assert.equal(await main(state).locator('details:not([open]) form').count(), 0, 'forms are open')
      await fits(state, current)
      await shot(state, 'isletme-' + name.replace('/', '-'))
    }
    console.log(width, titles.join(' | '))
    await done(state, 'BUSINESS')
    }

    if (group('forms')) {
    const store = business()
    state = await session('isletme', { store })
    const { page } = state
    page.on('dialog', dialog => dialog.accept())
    const area = main(state)
    const status = text => area.getByRole('status').filter({ hasText: text }).first().waitFor()
    // A result window instead of the status line: checked, closed with the named button.
    const closeAlert = async (title, text, name = 'Tamam') => {
      const box = alert(state).filter({ has: page.getByRole('heading', { name: title, exact: true }) })
      await box.getByText(text).waitFor()
      await button(box, name).click()
      await box.waitFor({ state: 'detached' })
    }
    const windowOf = name => page.getByRole('dialog', { name, exact: true })
    // Double click: the lock must let one write through.
    const saveOnce = async (name, count = 1, title, text) => {
      const before = store.writes.length
      await button(area, name).last().dblclick()
      if (title) await closeAlert(title, text)
      else await status('Kaydedildi')
      await pause(400)
      assert.equal(store.writes.length, before + count, current + ': one write')
      return store.writes.at(-1)
    }
    const open = async (name, ready) => {
      current = 'FORM ' + name
      await go(state, '/isletmem/' + name)
      await ready().waitFor()
      await pause(400)
      await fits(state, current)
      await shot(state, 'form-' + name.replace('/', '-'))
    }
    const columns = selector => page.evaluate(selector => getComputedStyle(document.querySelector(selector)).gridTemplateColumns.split(' ').length, selector)
    // Phone keys go with the page: the user must be able to read the last row while it is open.
    const saveClearsTabs = async () => {
      const result = await page.evaluate(() => {
        const save = [...document.querySelectorAll('button')].filter(node => node.textContent.trim() === 'Kaydet').map(node => node.getBoundingClientRect()).find(r => r.bottom > innerHeight - 200)
        const bar = [...document.querySelectorAll('div')].map(node => ({ node, r: node.getBoundingClientRect() }))
          .filter(item => getComputedStyle(item.node).position === 'fixed' && item.r.bottom >= innerHeight - 2 && item.r.top < innerHeight - 20).map(item => item.r)[0]
        return save && bar ? save.bottom <= bar.top + 1 : true
      })
      assert.ok(result, current + ': the fixed Kaydet stays above the tab bar')
    }

    // Tamam of a result window goes back: there must be a real page before the first form, not about:blank.
    await go(state, '/isletmem')
    await open('servis-bilgileri', () => area.getByLabel('Servis Adını Düzenle'))
    assert.equal(await area.getByText('Çorlu, Tekirdağ', { exact: true }).count(), 1, 'the saved address is a row')
    await area.getByLabel('Servis Adını Düzenle').click()
    const nameSheet = windowOf('Servis Adını Düzenle')
    await nameSheet.getByLabel('Servis adı').fill('Yeni ad')
    let sent = await saveOnce('Kaydet')
    assert.equal(sent.method + ' ' + sent.target, 'PUT services/51')
    assert.deepEqual(sent.body, { data: { name: 'Yeni ad' } }, 'a window sends its own field only')

    await area.getByLabel('Telefon Numarasını Düzenle').click()
    const phoneSheet = windowOf('Telefon Numarasını Düzenle')
    await phoneSheet.getByLabel('Telefon numarası').fill('555 999 88 77')
    sent = await saveOnce('Kaydet')
    assert.equal(sent.body.data.phone, 905559998877, '90 + the ten digits (normalizePhone)')

    await area.getByLabel('Adres Düzenle').click()
    const addressSheet = windowOf('Adres Düzenle')
    await addressSheet.getByLabel('Adres').fill('Yeni adres satırı')
    // The map lies over the sheet: the first Escape closes the map alone.
    await addressSheet.getByRole('button', { name: 'Haritadan Seç' }).click()
    await page.locator('[data-location-band]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('[data-location-band]').waitFor({ state: 'detached' })
    assert.equal(await addressSheet.count(), 1, 'the address window stays')
    sent = await saveOnce('Kaydet')
    assert.deepEqual([sent.body.data.location, sent.body.data.latitude, sent.body.data.longitude], ['Yeni adres satırı', 41.16, 27.8], 'the saved place stays')

    await area.getByLabel('Hizmetleri Seç').click()
    const categorySheet = windowOf('Hizmetleri Seç')
    await categorySheet.getByLabel('Detay').check()
    sent = await saveOnce('Kaydet')
    assert.deepEqual(sent.body.data.categories, [4, 6])

    await area.getByRole('switch', { name: 'Müsaitlik' }).click()
    sent = await saveOnce('Kaydet', 1, 'Başarılı', 'Servis bilgileri güncellendi.')
    assert.equal(sent.body.data.available, false, 'the switch waits for the general Kaydet')
    assert.notEqual(address(state), '/isletmem/servis-bilgileri', 'Tamam goes back')

    await open('fiyatlar', () => area.getByRole('button', { name: /Dış Yıkama/ }).first())
    assert.equal(await area.getByText('2 hizmet seçili').count(), 1)
    await button(area, /Dış Yıkama/).first().click()
    assert.equal(await columns('section[aria-label="Dış Yıkama"] .grid.grid-cols-2'), width >= 1280 ? 4 : 2, current + ': vehicle columns')
    await area.getByRole('button', { name: 'Dış Yıkama, SUV: 260,00 ₺, 30 dk' }).click()
    // C2, real keys one at a time: the field keeps the typed text; a text that is no amount is refused, not rewritten.
    const priceField = windowOf('Dış Yıkama').getByLabel('Fiyat (₺)')
    const keyPrice = async text => {
      await priceField.press('Control+A')
      for (const key of text) await priceField.pressSequentially(key)
      assert.equal(await priceField.inputValue(), text, 'the price field keeps the typed text')
    }
    assert.equal(await priceField.inputValue(), '260')
    await keyPrice('1.270,5')
    await keyPrice('2.7.0')
    const unsaved = store.writes.length
    await button(windowOf('Dış Yıkama'), 'Kaydet').click()
    await windowOf('Dış Yıkama').getByText('Geçerli bir fiyat girin').waitFor()
    assert.equal(store.writes.length, unsaved, 'a price that is no amount is not sent')
    await keyPrice('270')
    sent = await saveOnce('Kaydet')
    assert.deepEqual(sent.body, { data: { car_wash_pricing: { dis_yikama: { otomobil: washPrice(200), suv: washPrice(270) }, ic_temizlik: { otomobil: washPrice(300) } } } })
    // A second save starts from the record read after the first one.
    await button(area, /İç Temizlik/).first().click()
    await area.getByRole('button', { name: 'İç Temizlik, Otomobil: 300,00 ₺, 30 dk' }).click()
    await windowOf('İç Temizlik').getByLabel('Fiyat (₺)').fill('310')
    sent = await saveOnce('Kaydet')
    assert.deepEqual(sent.body.data.car_wash_pricing.dis_yikama, { otomobil: washPrice(200), suv: washPrice(270) }, 'the first save is kept')
    assert.equal(sent.body.data.car_wash_pricing.ic_temizlik.otomobil.price, 310)
    const titled = store.writes.length
    await area.getByRole('button', { name: 'Kaydet', exact: true }).click() // the round one in the title
    await pause(700)
    assert.deepEqual([store.writes.length, store.writes.at(-1).body.data.car_wash_pricing.ic_temizlik.otomobil.price], [titled + 1, 310], 'Kaydet in the title sends the prices')

    await open('imkanlar', () => area.getByRole('switch', { name: 'Ücretsiz WiFi' }))
    assert.equal(await area.getByRole('switch', { name: 'Ücretsiz WiFi' }).isChecked(), true)
    assert.equal(await columns('main .grid.items-start'), width >= 1280 ? 3 : width >= 768 ? 2 : 1, current + ': group columns')
    const beforePerks = store.writes.length
    await area.getByRole('switch', { name: 'TV' }).click()
    await area.getByRole('switch', { name: 'Klima' }).click()
    await status('Kaydedildi')
    await pause(600)
    assert.equal(store.writes.length, beforePerks + 1, current + ': two switches in 800 ms go in one PUT')

    await open('calisma-saatleri', () => area.getByLabel('Pazartesi açılış', { exact: true }))
    if (width < 768) await saveClearsTabs()
    await area.getByLabel('Pazartesi açılış', { exact: true }).fill('08:30')
    sent = await saveOnce('Kaydet', 1, 'Kaydedildi', 'Çalışma saatleriniz güncellendi.')
    assert.equal(sent.body.data.is_open_24_7, false)
    assert.equal(sent.body.data.working_hours.monday.open, '08:30:00.000')
    assert.equal(sent.body.data.working_hours.sunday.close, '18:00:00.000')
    assert.notEqual(address(state), '/isletmem/calisma-saatleri', 'Tamam goes back')

    const chips = name => area.getByRole('radiogroup', { name, exact: true }).getByRole('radio')
    await open('kapali-saatler', () => chips('Gün').first())
    assert.equal(await chips('Gün').count(), 30)
    await chips('Gün').nth(1).click()
    assert.equal(await area.getByRole('radiogroup', { name: 'Bitiş', exact: true }).count(), 0, 'no end before a start')
    assert.equal(await button(area, 'Saat aralığı seçin').isDisabled(), true)
    await chips('Başlangıç').nth(1).click()
    await chips('Bitiş').nth(1).click()
    sent = await saveOnce('09:30–10:30 arasını kapat', 1, 'Saat kapatıldı', '09:30–10:30 arasına randevu alınamaz.')
    assert.equal(sent.method + ' ' + sent.target, 'POST saat-kapatmalari')
    assert.deepEqual([sent.body.baslangic, sent.body.bitis], ['09:30', '10:30'])
    await button(area, 'Aç').click()
    await closeAlert('Saati yeniden aç', '09:30–10:30 yeniden randevuya açılsın mı?', 'Vazgeç')
    assert.equal(store.writes.at(-1), sent, 'Vazgeç sends nothing')
    await button(area, 'Aç').click()
    await closeAlert('Saati yeniden aç', '09:30–10:30 yeniden randevuya açılsın mı?', 'Aç')
    await status('Saat yeniden açıldı.')
    assert.equal(store.writes.at(-1).method + ' ' + store.writes.at(-1).target, 'DELETE saat-kapatmalari/21')
    await area.getByText('Kapalı saatiniz yok').waitFor()

    await open('personel', () => area.getByText('Ayşe Usta'))
    await button(area, 'Personel Ekle').click()
    const staff = windowOf('Yeni Personel Ekle')
    await staff.getByLabel('Personel Adı *').fill('Mehmet Usta')
    sent = await saveOnce('Kaydet', 1, 'Başarılı', 'Personel eklendi.')
    assert.equal(sent.body.data.name, 'Mehmet Usta')
    await area.getByText('Mehmet Usta').waitFor()
    assert.equal(await page.getByRole('dialog').count(), 0, 'the window stays closed')
    await button(area, 'Personel Ekle').click()
    assert.equal(await staff.getByLabel('Personel Adı *').inputValue(), '', 'a new window is empty')
    await page.keyboard.press('Escape')
    await staff.waitFor({ state: 'detached' })
    assert.ok(await button(area, 'Personel Ekle').evaluate(el => el === document.activeElement), 'the focus is back on the opener')

    // The business cannot be read: an error with a way out, never an endless loader.
    current = 'FORM unreadable business'
    state.fail = 'services/51'
    await go(state, '/isletmem/personel')
    await area.getByRole('alert').getByText('İşletme bilgileri alınamadı.').waitFor()
    assert.equal(await area.getByText('Personel yükleniyor...').count(), 0)
    await shot(state, 'personel-hata')
    state.fail = null
    await button(area, 'Tekrar Dene').click()
    await area.getByText('Ayşe Usta').waitFor()
    assert.equal(await area.getByRole('alert').count(), 0)
    state.fail = 'services/51'
    await go(state, '/isletmem/kapali-saatler')
    await area.getByRole('alert').getByText(/kapalı saatler alınamadı/).waitFor()
    assert.equal(await area.getByText('Çalışma saatleri yükleniyor…').count(), 0)
    assert.equal(await area.locator('form').count(), 0)
    state.fail = null
    await button(area, 'Yenile').click()
    await chips('Gün').first().waitFor()
    assert.equal(await area.getByRole('alert').count(), 0)

    await open('indirimler', () => area.getByText('HAFTA SONU'))
    await button(area, 'Durdur').click()
    await closeAlert('Durduruldu', 'İndirim geçici olarak durduruldu.')
    await button(area, 'Başlat').waitFor()
    await area.getByRole('link', { name: 'Düzenle', exact: true }).click()
    await atPath(state, '/isletmem/indirimler/5')
    current = 'FORM indirimler/5'
    const heading = root => root.getByLabel('İndirim Başlığı *', { exact: true })
    const designer = windowOf('Görsel Oluştur')
    await heading(area).waitFor()
    assert.equal(await heading(area).inputValue(), 'HAFTA SONU')
    await shot(state, 'form-indirim-duzenle')
    await fits(state, current)
    await area.getByRole('button', { name: /^Otomatik/ }).click()
    assert.equal(await designer.getByRole('button', { name: 'Arka plan 2', exact: true }).getAttribute('aria-pressed'), 'true', 'opens with the saved look')
    await page.keyboard.press('Escape')
    await designer.waitFor({ state: 'detached' })
    await heading(area).fill('HAFTA İÇİ')
    // C1, real keys one at a time: no text on the way shows NaN and the field keeps what was typed.
    const amount = area.locator('input[name="discount_value"]')
    const keyIn = async text => {
      await amount.press('Control+A')
      for (const key of text) {
        await amount.pressSequentially(key)
        assert.doesNotMatch(await area.innerText(), /NaN/, current + ': typing ' + text)
      }
      assert.equal(await amount.inputValue(), text, current + ': the field keeps the typed text')
    }
    assert.equal(await amount.inputValue(), '10', 'the saved value opens as it is')
    await keyIn('12,5')
    sent = await saveOnce('İndirimi Güncelle', 1, 'Başarılı!', 'İndirim başarıyla güncellendi!')
    assert.equal(sent.method + ' ' + sent.target, 'PUT wash-home-campaigns/my-service/5')
    assert.equal(sent.body.data.discount_value, 12.5, '"12,5" typed key by key is 12.5 %')
    assert.deepEqual(Object.keys(sent.body.data).filter(key => key.startsWith('story_')), [], 'a closed designer changes nothing')
    await atPath(state, '/isletmem/indirimler')
    await area.getByText('HAFTA İÇİ').waitFor()
    await page.goBack()
    await pause(600)
    assert.equal(address(state), '/isletmem/indirimler', 'Back does not reopen the saved form')

    await open('indirimler/yeni', () => heading(area))
    // The help of a type: Escape closes it and the focus returns to the card; the same card opens it again.
    const loyalty = page.locator('input[name="campaign_type"][value="loyalty"]')
    const help = windowOf('Müdavim')
    const pickLoyalty = () => area.locator('label').filter({ has: loyalty }).click()
    await pickLoyalty()
    await help.getByText('Müşterileriniz belirlediğiniz sayıda').waitFor()
    await page.keyboard.press('Escape')
    await help.waitFor({ state: 'detached' })
    assert.ok(await loyalty.evaluate(el => el === document.activeElement && el.checked), 'the focus is back on the card')
    await pickLoyalty()
    await help.getByLabel('Bir daha hatırlatma').check()
    await button(help, 'Anladım').click()
    await help.waitFor({ state: 'detached' })
    await pickLoyalty()
    await pause(300)
    assert.equal(await help.count(), 0, 'not shown again')
    await area.locator('label').filter({ has: page.locator('input[name="campaign_type"][value="first_wash"]') }).click()
    await button(windowOf('İlk Yıkama'), 'Anladım').click()

    await heading(area).fill('yeni kampanya')
    await amount.fill('20')
    await area.locator('label').filter({ has: page.locator('input[name="services"][value="dis_yikama"]') }).click()
    assert.equal(await area.locator('input[name="services"][value="dis_yikama"]').isChecked(), true)
    // C1: "12,5" is 12.5 % of the 200,00 ₺ car price; a fixed "1.500" is 1500 ₺ (never 1,5 ₺), so it is refused here.
    const beside = area.getByRole('region', { name: 'Önizleme' })
    const kind = value => area.locator('label').filter({ has: page.locator(`input[name="discount_type"][value="${value}"]`) }).click()
    await keyIn('12,5')
    if (width >= 1024) await beside.getByText('175,00 ₺').first().waitFor()
    await kind('fixed_amount')
    await keyIn('1.500')
    const unsent = store.writes.length
    await button(area, 'İndirimi Oluştur').last().click()
    await closeAlert('Hata Oluştu', /Sabit indirim tutarı seçili hizmetlerin toplam fiyatından \(200,00 ₺\) düşük olmalı/, 'Kapat')
    assert.equal(store.writes.length, unsent, 'a fixed "1.500" is not sent as 1,5')
    await keyIn('1.5.')
    await button(area, 'İndirimi Oluştur').last().click()
    await closeAlert('Hata Oluştu', 'Geçerli bir indirim değeri girin', 'Kapat')
    assert.equal(store.writes.length, unsent, 'a text that is no amount is not sent')
    await kind('percentage')
    await keyIn('20')
    // The price is in the preview of the designer at every width, and beside the form from lg.
    await area.getByRole('button', { name: /^Otomatik/ }).click()
    // %20 of the 200,00 ₺ car price (the campaign above fills 20).
    await designer.getByText('160,00 ₺').waitFor()
    await button(designer, 'Görseli Oluştur').click()
    await designer.waitFor({ state: 'detached' })
    const preview = area.getByRole('region', { name: 'Önizleme' })
    if (width >= 1024) await preview.getByText('160,00 ₺').first().waitFor()
    else assert.equal(await preview.count(), 0, 'no preview beside the form below lg')
    sent = await saveOnce('İndirimi Oluştur', 1, 'Başarılı!', 'İndirim başarıyla oluşturuldu!')
    assert.equal(sent.method + ' ' + sent.target, 'POST wash-home-campaigns/my-service')
    assert.equal(sent.body.data.title, 'YENİ KAMPANYA')
    assert.equal(sent.body.data.service_id, 51)
    assert.deepEqual([sent.body.data.story_background_key, sent.body.data.story_overlay_color, sent.body.data.story_font_color], ['bg_1', '#5A5A5A', 'white'])
    await atPath(state, '/isletmem/indirimler')
    await area.getByText('YENİ KAMPANYA').waitFor()

    // Leaving during a slow save: the campaign is saved, the user stays on the page they opened (P07 review).
    current = 'FORM leave while saving'
    await go(state, '/isletmem/indirimler/5')
    await heading(area).waitFor()
    const count = store.writes.length
    store.slow = 1500
    await button(area, 'İndirimi Güncelle').click()
    await pause(200)
    await page.locator('a[href="/profilim/randevular"]:visible').first().click()
    await atPath(state, '/profilim/randevular')
    await pause(2000)
    store.slow = 0
    assert.equal(store.writes.length, count + 1)
    assert.equal(address(state), '/profilim/randevular', 'a finished save does not pull the user back')

    // Opened in a new tab (no history): Geri goes up the parents and never bounces back.
    current = 'FORM back without history'
    const tab = await session('isletme', { store })
    await tab.page.addInitScript(() => Object.defineProperty(History.prototype, 'length', { get: () => 1 }))
    await go(tab, '/isletmem/indirimler/5')
    await heading(main(tab)).waitFor()
    await tab.page.getByRole('button', { name: /^Geri/ }).locator('visible=true').first().click()
    await atPath(tab, '/isletmem/indirimler')
    await main(tab).getByText('YENİ KAMPANYA').waitFor()
    await tab.page.getByRole('button', { name: /^Geri/ }).locator('visible=true').first().click()
    await atPath(tab, '/profilim')
    await tab.context.close()

    current = 'FORM close'
    await go(state, '/profilim')
    await area.getByRole('link', { name: 'Servis İndirimleri' }).click()
    await area.getByRole('link', { name: 'Düzenle', exact: true }).first().click()
    await heading(area).waitFor()
    await page.getByRole('button', { name: /^Geri/ }).locator('visible=true').first().click()
    await atPath(state, '/isletmem/indirimler')
    await page.goBack()
    await atPath(state, '/profilim')

    current = 'FORM unknown campaign'
    await go(state, '/isletmem/indirimler/999')
    await area.getByText('İndirim bulunamadı.').waitFor()
    await done(state, 'FORMS')
    }

    if (group('home')) {
    // Per frame: is the landing hero what the visitor really sees (not hidden, not under the cover of HomeRedirect)?
    // Counted across documents in sessionStorage; a guest visit proves that the counter does see the landing.
    const watch = async target => {
      await target.page.addInitScript(() => {
        const add = key => sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) || 0) + 1))
        const sample = () => {
          const field = document.querySelector('#home-service-search')
          if (!field) return
          const hero = field.closest('section')
          const box = hero.getBoundingClientRect()
          const top = document.elementFromPoint(innerWidth / 2, Math.min(innerHeight - 100, Math.max(box.top + 100, 100)))
          if (getComputedStyle(hero).visibility === 'visible' && top && hero.contains(top)) add('landing-frames')
        }
        const channel = new MessageChannel()
        channel.port1.onmessage = sample // right after the paint of the frame
        const frame = () => { sample(); channel.port2.postMessage(0); requestAnimationFrame(frame) }
        requestAnimationFrame(frame)
        if (location.pathname === '/') add('landing-documents')
      })
      return target
    }
    const count = (target, key = 'landing-frames') => target.page.evaluate(name => Number(sessionStorage.getItem(name) || 0), key)
    const field = target => target.page.locator('#home-service-search')
    const hub = target => main(target).getByRole('heading', { level: 1, name: 'Hangi hizmeti arıyorsunuz?', exact: true })
    const brand = target => target.page.getByRole('link', { name: 'TamirHanem ana sayfa', exact: true })
    const publicSite = target => target.page.getByRole('link', { name: 'Normal Site', exact: true })
    // The landing is server-rendered: its field is visible before anything listens. Wait until the header buttons are live,
    // the first moment a visitor could press 'Giriş', then send the event once.
    const openLogin = async target => {
      await target.page.waitForFunction(() => [...document.querySelectorAll('header button')].some(node => Object.keys(node).some(key => key.startsWith('__reactProps'))))
      await target.page.evaluate(() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'login' } })))
    }

    current = 'HOME guest'
    state = await watch(await session())
    await go(state, '/')
    await field(state).waitFor()
    await pause(1500)
    assert.equal(address(state), '/', 'a guest stays on the landing')
    assert.ok(await count(state) > 10, 'the frame counter sees the landing of a guest: ' + await count(state))
    await fits(state, current)
    await shot(state, 'home-misafir')
    await go(state, '/hizmet-sec')
    await hub(state).waitFor()
    await brand(state).waitFor()
    assert.equal(await brand(state).getAttribute('href'), '/', 'guest brand')
    assert.equal(await publicSite(state).getAttribute('href'), '/', 'a guest can go to the public site')
    await shot(state, 'hizmet-sec-misafir')
    current = 'HOME guest continues'
    await go(state, '/')
    await field(state).waitFor()
    await openLogin(state)
    await button(modal(state), 'Misafir olarak devam et').click()
    await atPath(state, '/hizmet-sec')
    await hub(state).waitFor()
    assert.equal(await stored(state), null)
    current = 'HOME guest signs in'
    await go(state, '/yardim')
    await go(state, '/?ref=1')
    await field(state).waitFor()
    await openLogin(state)
    await signIn(state, 'musteri')
    await atPath(state, '/hizmet-sec')
    await hub(state).waitFor()
    const beforeBack = await count(state)
    await state.page.goBack({ waitUntil: 'domcontentloaded' })
    await pause(1000)
    assert.equal(address(state), '/yardim', 'Back does not return to the landing')
    assert.equal(await count(state), beforeBack, 'Back shows no landing frame')
    await done(state, 'HOME guest')

    for (const [user, wanted] of [['musteri', '/hizmet-sec'], ['isletme', '/isletmem']]) {
      for (const url of ['/', '/?utm=x', '/#yaygin-problemler']) {
        current = 'HOME ' + user + ' ' + url
        state = await watch(await session(user, { delay: 300 }))
        await go(state, '/yardim')
        await main(state).waitFor()
        await state.page.goto(origin + url, { waitUntil: 'commit' }).catch(error => { if (!/interrupted|ERR_ABORTED/.test(error.message)) throw error })
        await atPath(state, wanted)
        await brand(state).waitFor()
        await pause(500)
        assert.equal(address(state), wanted)
        assert.ok(await count(state, 'landing-documents') > 0, 'the landing document was really opened')
        assert.equal(await count(state), 0, 'no landing frame before the redirect')
        assert.equal(await brand(state).getAttribute('href'), wanted, 'the brand leads to the start page of the role')
        assert.equal(await publicSite(state).count(), 0, 'no way out to the public site')
        if (user === 'isletme') assert.equal(await seen(state, 'Hizmetlerimiz'), false, 'an owner never sees the service cards')
        if (url === '/') {
          await fits(state, current)
          await shot(state, user === 'musteri' ? 'hizmet-sec' : 'home-isletme')
        }
        await state.page.goBack({ waitUntil: 'domcontentloaded' })
        await pause(800)
        assert.equal(address(state), '/yardim', 'Back does not return to the landing')
        assert.equal(await count(state), 0, 'Back shows no landing frame')
        await done(state, current)
      }
    }

    current = 'HOME in-app link'
    state = await watch(await session('musteri'))
    await go(state, '/kurumsal')
    await state.page.waitForLoadState('load')
    const link = state.page.locator('footer a[href="/"]').first()
    await link.scrollIntoViewIfNeeded()
    await pause(800)
    await state.page.evaluate(() => { window.sameDocument = true })
    await link.click()
    await atPath(state, '/hizmet-sec')
    await hub(state).waitFor()
    assert.equal(await state.page.evaluate(() => window.sameDocument), true, 'a client-side navigation')
    assert.equal(await count(state), 0, 'no landing frame')
    await done(state, current)

    current = 'HOME unknown role'
    state = await session('musteri', { delay: 2500 })
    await go(state, '/hizmet-sec')
    await main(state).getByText('Hesap kontrol ediliyor…', { exact: true }).waitFor()
    await pause(500)
    assert.equal(await brand(state).count(), 0, 'no brand link while the role is unknown')
    assert.equal(await publicSite(state).count(), 0)
    await hub(state).waitFor()
    assert.equal(await brand(state).getAttribute('href'), '/hizmet-sec')
    await done(state, current)

    current = 'HOME broken session'
    state = await watch(await session())
    const complaints = []
    state.page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) complaints.push(message.text()) })
    await state.page.addInitScript(() => localStorage.setItem('th_user', '{bozuk'))
    await go(state, '/')
    await field(state).waitFor()
    await pause(1500)
    assert.equal(address(state), '/')
    assert.ok(await count(state) > 10, 'the landing is shown')
    assert.deepEqual(complaints, [], 'no console error')
    await done(state, current)

    current = 'HOME referral'
    const code = target => target.page.evaluate(() => localStorage.getItem('pending_referral_code') || sessionStorage.getItem('pending_referral_code'))
    state = await watch(await session('musteri'))
    await go(state, '/ref/ABC123')
    await atPath(state, '/hizmet-sec')
    await hub(state).waitFor()
    await pause(1000)
    assert.equal(await code(state), null, 'a signed-in user gets no pending referral')
    assert.equal(await modal(state).count(), 0, 'no sign-up window')
    assert.equal(await count(state), 0)
    await done(state, current)
    current = 'HOME referral guest'
    state = await session()
    await go(state, '/ref/ABC123')
    await modal(state).waitFor()
    // The window may open while the move to '/' is still going on; it has to survive it.
    await atPath(state, '/')
    await pause(1000)
    assert.equal(address(state), '/')
    assert.equal(await modal(state).isVisible(), true, 'the sign-up window stays open on the landing')
    assert.match(String(await code(state)), /ABC123/, 'a guest keeps the code')
    await done(state, current)
    }

    assert.ok(passed.length, 'unknown group ' + only)

    console.log(width, only || 'all', 'PASS', passed.join(' | '))
  } catch (error) {
    const state = opened.at(-1)
    console.error('panel-guards', width, 'FAIL at', current, { passed, url: state?.page.url(), errors: state?.errors, unexpected: state?.unexpected })
    await shot(state, 'FAIL-' + (only || 'all')).catch(() => {})
    throw error
  } finally {
    for (const state of opened) await state.context.close().catch(() => {})
  }
}

if (require.main === module) {
  ;(async () => {
    const { chromium } = require('playwright')
    const listen = server => new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
    })
    const mock = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      // The legal pages revalidate after 5 minutes, so a later run reads them from here.
      const slug = new URL(req.url, 'http://127.0.0.1').searchParams.get('filters[slug][$eq]')
      if (slug && req.url.includes('/legal-documents')) return res.end(JSON.stringify({ data: [{ id: 1, attributes: { slug, version: 'v1.0', title: 'Belge ' + slug, effective_date: '2026-12-01',
        content_md: '# Belge\n\n## Bir\n\nMetin\n\n## İki\n\nMetin\n\n## Üç\n\nMetin\n\n## Dört\n\nMetin' } }] }))
      res.end(JSON.stringify({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }))
    })
    const remote = []
    const loopbackFetch = global.fetch
    global.fetch = async (input, init) => {
      const target = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
      if (target.hostname !== '127.0.0.1') {
        remote.push(target.href)
        throw new Error('loopback-only harness refused ' + target.href)
      }
      return loopbackFetch(input, init)
    }
    for (const name of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_IDS', 'NETGSM_USERNAME', 'NETGSM_PASSWORD', 'NETGSM_HEADER', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) process.env[name] = ''
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
    process.env.STRAPI_API_TOKEN = 'loopback-fixture'
    process.env.NODE_ENV = 'production'
    const app = require('next')({ dev: false, hostname: '127.0.0.1' })
    const server = http.createServer(app.getRequestHandler())
    let browser
    try {
      await app.prepare()
      const origin = await listen(server)
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
      for (const width of process.env.PROBE_WIDTH ? [Number(process.env.PROBE_WIDTH)] : [390, 820, 1366]) await module.exports(browser, origin, width, process.argv[2])
      assert.deepEqual(remote, [], 'no request left the loopback')
    } finally {
      if (browser) await browser.close()
      server.close()
      server.closeAllConnections()
      mock.close()
      mock.closeAllConnections()
      await app.close().catch(() => {})
    }
  })().then(() => process.exit(0), error => { console.error(error); process.exit(1) })
}
