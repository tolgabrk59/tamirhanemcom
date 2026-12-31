// Loopback-only probe for the Hero service cards against the shared service flags.
// Exported like damage-report.browser.cjs: runHeroFlags(browser, origin, width, state) against an
// existing isolated production build and the fixture Strapi. `node scripts/hero-flags.browser.cjs`
// boots both itself on 127.0.0.1 only; it never builds, installs or touches a remote system.
// Flags are set through state.flags = { service_types: { car_wash: { enabled: true }, ... } } or
// state.flags = 'fail' (fixture answers 500 → /api/mobil?path=service-flags answers 503).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/hero-flags'

const CARDS = ['Oto Yıkama', 'Oto Sanayi', 'Oto Sigorta', 'Oto Kiralama', 'Yedek Parça']
// useServiceMode keys the stored choice by account; the public home page is a guest (account 0).
const STORAGE_KEY = ['th', 'service', 'type', '0'].join('-')
const USER = { id: 71, jwt: 'fixture-a', username: 'Test A', phone: 'fixture' }
const USER_KEY = ['th', 'service', 'type', String(USER.id)].join('-')
// Each card lands on its own page (lib/serviceMode servicePages); the wash home is no longer the fallback.
// The landing is verified by the page's own h1 and document title (root layout appends " | TamirHanem"),
// never by the URL alone.
const DESTINATIONS = {
  'Oto Yıkama': { mode: 'car_wash', path: '/oto-yikama', heading: 'Profesyonel Oto Yıkama', title: 'Oto Yıkama Hizmetleri | Tamirhanem | TamirHanem' },
  'Oto Sigorta': { mode: 'insurance', path: '/oto-sigorta', heading: 'Araç Sigortanızı Karşılaştırın', title: 'Oto Sigorta Rehberi | Tamirhanem | TamirHanem' },
  'Oto Kiralama': { mode: 'car_rental', path: '/oto-kiralama', heading: 'Güvenilir Araç Kiralama', title: 'Oto Kiralama | Tamirhanem | TamirHanem' },
  'Oto Sanayi': { mode: 'industrial', path: '/oto-sanayi', heading: 'Oto Sanayi Rehberi', title: 'Oto Sanayi Rehberi | Tamirhanem | TamirHanem' },
}
const ALL_ON = { service_types: Object.fromEntries(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'].map(k => [k, { enabled: true }])) }

module.exports = async function runHeroFlags(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const flags = { value: undefined }
  state.flags = flags
  const reads = { remoteConfigs: 0 }
  state.remoteConfigs = () => reads.remoteConfigs
  state.onRemoteConfig = () => { reads.remoteConfigs++ }
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const errors = []
  const consoleErrors = []
  const page = await context.newPage()
  // The first-visit intro is a modal that opens over the hero after a delay (intro-flags covers it).
  await context.addInitScript(() => localStorage.setItem('tamirhanem-intro-seen', '1'))
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  // Every 5xx the browser receives from the production server; only the service-flags 503 during the intentional
  // outage (E/F) is expected, everything else is a fixture gap or an app defect.
  const serverErrors = []
  page.on('response', response => {
    if (response.status() < 500) return
    const url = new URL(response.url())
    serverErrors.push({ path: url.pathname + url.search, status: response.status(), outage: flags.value === 'fail' })
  })
  const pill = label => page.locator('section button[aria-label^="' + label + '"]').first()
  const states = async () => Object.fromEntries(await Promise.all(CARDS.map(async l => [l, await pill(l).getAttribute('aria-label')])))
  const settle = async () => {
    await page.waitForFunction(
      () => !document.querySelector('section button[aria-label$="Kontrol ediliyor"]'),
      null, { timeout: 60000 },
    )
  }
  const expectStates = async (expected, label) => {
    await settle()
    for (const [card, state] of Object.entries(expected)) {
      await page.waitForFunction(
        ([l, s]) => document.querySelector('section button[aria-label^="' + l + '"]')?.getAttribute('aria-label') === s,
        [card, card + ' · ' + state], { timeout: 15000 },
      ).catch(async error => { throw new Error(label + ': ' + JSON.stringify(await states()) + ' — ' + error.message) })
      assert.equal(await pill(card).isDisabled(), state !== 'Aktif', label + ': ' + card + ' disabled=' + (state !== 'Aktif'))
    }
  }
  const navigateClick = async (card, url) => {
    await Promise.all([page.waitForURL(u => new URL(u).pathname === url, { timeout: 60000 }), pill(card).click()])
  }
  const stored = () => page.evaluate(k => localStorage.getItem(k), STORAGE_KEY)
  const storedFor = key => page.evaluate(k => localStorage.getItem(k), key)
  const landed = async target => {
    await page.getByRole('heading', { level: 1, name: target.heading, exact: true }).waitFor({ timeout: 30000 })
    assert.equal(await page.title(), target.title, target.path + ': document title of the mode\'s own page')
    if (target.path !== '/oto-yikama')
      assert.equal(await page.getByRole('heading', { level: 1, name: 'Profesyonel Oto Yıkama' }).count(), 0, target.path + ': not the wash home')
  }
  const report = {}
  try {
    // â”€â”€ Scenario A: every service enabled; each card navigates and stores the choice â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    flags.value = ALL_ON
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Yıkama': 'Aktif', 'Oto Sanayi': 'Aktif', 'Oto Sigorta': 'Aktif', 'Oto Kiralama': 'Aktif', 'Yedek Parça': 'Yakında' }, 'A initial')
    assert.equal(await page.locator('#home-service-search').count(), 1, 'search input present')
    assert.equal(await page.locator('#home-location-search').count(), 1, 'location input present')
    await page.screenshot({ path: path.join(out, `hero-flags-${width}-A-all.png`) })
    const navigated = {}
    for (const [card, target] of Object.entries(DESTINATIONS)) {
      await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
      await settle()
      await navigateClick(card, target.path)
      await landed(target)
      navigated[card] = { url: new URL(page.url()).pathname, title: await page.title(), stored: await stored() }
      assert.equal(navigated[card].stored, target.mode, card + ' stores the choice under ' + STORAGE_KEY)
    }
    report.A = { states: await (async () => { await page.goto(origin + '/', { waitUntil: 'domcontentloaded' }); await settle(); return states() })(), navigated }

    // â”€â”€ Scenario B: only wash enabled; the other three read "Yakında" and do not navigate â”€â”€â”€â”€â”€â”€
    flags.value = { service_types: { car_wash: { enabled: true } } }
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Yıkama': 'Aktif', 'Oto Sanayi': 'Yakında', 'Oto Sigorta': 'Yakında', 'Oto Kiralama': 'Yakında', 'Yedek Parça': 'Yakında' }, 'B wash only')
    await page.screenshot({ path: path.join(out, `hero-flags-${width}-B-wash-only.png`) })
    for (const card of ['Oto Sanayi', 'Oto Sigorta', 'Oto Kiralama', 'Yedek Parça']) {
      const before = page.url()
      await pill(card).click({ force: true }).catch(() => {})
      await page.waitForTimeout(300)
      assert.equal(new URL(page.url()).pathname, '/', card + ' stays on the home page')
      assert.equal(before, page.url())
    }
    report.B = { states: await states() }

    // â”€â”€ Scenario C: wash disabled â†’ wash card is "Yakında"; others still work â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    flags.value = { service_types: { industrial: { enabled: true }, insurance: { enabled: true }, car_rental: { enabled: true } } }
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Yıkama': 'Yakında', 'Oto Sanayi': 'Aktif', 'Oto Sigorta': 'Aktif', 'Oto Kiralama': 'Aktif', 'Yedek Parça': 'Yakında' }, 'C no wash')
    await page.screenshot({ path: path.join(out, `hero-flags-${width}-C-no-wash.png`) })
    await pill('Oto Yıkama').click({ force: true }).catch(() => {})
    await page.waitForTimeout(300)
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/', 'disabled wash card does not navigate')
    await navigateClick('Oto Kiralama', '/oto-kiralama')
    await landed(DESTINATIONS['Oto Kiralama'])
    assert.equal(await stored(), 'car_rental')
    report.C = { states: await (async () => { await page.goto(origin + '/', { waitUntil: 'domcontentloaded' }); await settle(); return states() })() }

    // â”€â”€ Scenario D: flags change while the page is open; the click re-reads them â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    flags.value = { service_types: { car_wash: { enabled: true }, industrial: { enabled: true }, car_rental: { enabled: true }, insurance: { enabled: true } } }
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Sanayi': 'Aktif' }, 'D before change')
    flags.value = { service_types: { car_wash: { enabled: true } } }
    const readsBefore = reads.remoteConfigs
    const storedBefore = await stored()
    await pill('Oto Sanayi').click()
    await page.getByRole('alert').filter({ hasText: 'Bu hizmet şu anda açık değil.' }).waitFor({ timeout: 15000 })
    assert.ok(reads.remoteConfigs > readsBefore, 'the click re-read the flags')
    assert.equal(new URL(page.url()).pathname, '/', 'a mode the fresh flags disable does not navigate')
    assert.equal(await stored(), storedBefore, 'the disabled mode is not stored')
    // The fresh flags reach the grid: only wash stays active after the read.
    await expectStates({ 'Oto Yıkama': 'Aktif', 'Oto Sanayi': 'Yakında', 'Oto Sigorta': 'Yakında', 'Oto Kiralama': 'Yakında' }, 'D after the fresh flags')
    await page.screenshot({ path: path.join(out, `hero-flags-${width}-D-changed.png`) })
    report.D = { alert: await page.locator('section [role="alert"]').innerText(), url: page.url(), remoteConfigReads: reads.remoteConfigs - readsBefore, states: await states() }

    // â”€â”€ Scenario E: outage (503) â†’ safe default: only wash; others are refused with a notice â”€â”€â”€â”€â”€â”€
    flags.value = 'fail'
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Yıkama': 'Aktif', 'Oto Sanayi': 'Yakında', 'Oto Sigorta': 'Yakında', 'Oto Kiralama': 'Yakında', 'Yedek Parça': 'Yakında' }, 'E outage')
    await page.screenshot({ path: path.join(out, `hero-flags-${width}-E-outage.png`) })
    await navigateClick('Oto Yıkama', '/oto-yikama')
    assert.equal(await stored(), 'car_wash', 'wash still navigates on outage')
    report.E = { states: await (async () => { await page.goto(origin + '/', { waitUntil: 'domcontentloaded' }); await settle(); return states() })(), outageNavigations: ['car_wash'] }

    // â”€â”€ Scenario F: flags flip to outage after the page loaded with everything on; the click keeps only wash â”€â”€
    flags.value = { service_types: { car_wash: { enabled: true }, industrial: { enabled: true }, insurance: { enabled: true }, car_rental: { enabled: true } } }
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await expectStates({ 'Oto Sanayi': 'Aktif' }, 'F before outage')
    flags.value = 'fail'
    const storedBeforeF = await stored()
    await pill('Oto Sanayi').click()
    await page.getByRole('alert').filter({ hasText: 'Hizmet durumu doğrulanamadı.' }).waitFor({ timeout: 15000 })
    assert.equal(new URL(page.url()).pathname, '/', 'an outage on click refuses a non-wash mode')
    assert.equal(await stored(), storedBeforeF, 'the refused click stores nothing')
    // The failed refresh leaves no stale active mode on screen: only wash stays usable (ServiceMode.refresh catch).
    await expectStates({ 'Oto Yıkama': 'Aktif', 'Oto Sanayi': 'Yakında', 'Oto Sigorta': 'Yakında', 'Oto Kiralama': 'Yakında', 'Yedek Parça': 'Yakında' }, 'F after the outage: non-wash no longer active')
    const statesAfterOutage = await states()
    await pill('Oto Yıkama').click()
    await page.waitForURL(u => new URL(u).pathname === '/oto-yikama', { timeout: 60000 })
    await landed(DESTINATIONS['Oto Yıkama'])
    assert.equal(await stored(), 'car_wash')
    report.F = { nonWashAlert: 'Hizmet durumu doğrulanamadı. Lütfen tekrar deneyin.', washUrl: new URL(page.url()).pathname, statesAfterOutage }

    // ──── Scenario G: signed in, '/' is not reachable: the visit ends on /hizmet-sec, also with the account answer held ────
    // The choice is keyed by account: nothing is written under the guest key, and after the answer it is stored
    // under the user's own key (the same contract the landing cards had).
    flags.value = ALL_ON
    await context.addInitScript(([user, guestKey]) => {
      localStorage.setItem('th_user', JSON.stringify(user))
      // A signed-in session never reads the guest key; start G without the guest choice left by E/F.
      localStorage.removeItem(guestKey)
    }, [USER, STORAGE_KEY])
    let releaseAccount = () => {}
    state.account.hold = new Promise(resolve => { releaseAccount = resolve })
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(u => new URL(u).pathname === '/hizmet-sec', { timeout: 60000 })
    for (let i = 0; i < 150 && state.account.held.length === 0; i++) await page.waitForTimeout(100)
    assert.ok(state.account.held.length >= 1 && state.account.held.every(a => a === 'Bearer fixture-a'), 'G: the account read reached the fixture and is held ' + JSON.stringify(state.account.held))
    await page.getByText('Hesap kontrol ediliyor…', { exact: true }).waitFor()
    await page.waitForTimeout(800)
    const services = page.getByRole('region', { name: 'Hizmetlerimiz', exact: true })
    const g = { redirectedTo: new URL(page.url()).pathname, landingCards: await page.locator('#home-service-search').count(), gridBeforeAnswer: await services.count(), guestKeyBeforeAnswer: await stored(), userKeyBeforeAnswer: await storedFor(USER_KEY) }
    assert.deepEqual(g, { redirectedTo: '/hizmet-sec', landingCards: 0, gridBeforeAnswer: 0, guestKeyBeforeAnswer: null, userKeyBeforeAnswer: null }, 'G: redirected, no cards and nothing stored before the account answer')
    const readsBeforeG = reads.remoteConfigs
    state.account.hold = null
    releaseAccount()
    await page.getByRole('heading', { level: 1, name: 'Hangi hizmeti arıyorsunuz?', exact: true }).waitFor({ timeout: 30000 })
    await services.getByRole('button', { name: 'Oto Sanayi · Aktif', exact: true }).click()
    await page.waitForURL(u => new URL(u).pathname === '/oto-sanayi', { timeout: 60000 })
    await landed(DESTINATIONS['Oto Sanayi'])
    g.url = new URL(page.url()).pathname
    g.userKey = await storedFor(USER_KEY)
    g.guestKey = await stored()
    g.flagReadsAfterAnswer = reads.remoteConfigs - readsBeforeG
    assert.ok(g.flagReadsAfterAnswer > 0, 'G: the flags were read under the signed-in account')
    assert.equal(g.userKey, 'industrial', 'G: the choice is stored under the signed-in user\'s key after the account answer ' + JSON.stringify(g))
    assert.equal(g.guestKey, null, 'G: the guest key stays untouched')
    report.G = g

    assert.deepEqual(errors, [], 'page errors')
    const unexpected = serverErrors.filter(entry => !(entry.path.startsWith('/api/mobil?path=service-flags') && entry.outage && entry.status === 503))
    report.serverErrors = { intentional503: serverErrors.length - unexpected.length, unexpected }
    assert.deepEqual(unexpected, [], 'no unexpected 5xx (only the service-flags 503 of the intentional outage)')
    fs.writeFileSync(path.join(out, `hero-flags-${width}.json`), JSON.stringify({ width, ...report, consoleErrors: consoleErrors.length, consoleMessages: [...new Set(consoleErrors)].slice(0, 12) }, null, 2))
    console.log(width, 'PASS hero flags:', Object.keys(report).filter(k => k !== 'serverErrors').join(', '), '| 5xx:', serverErrors.length, '(intentional 503:', serverErrors.length - unexpected.length, ') | console errors:', consoleErrors.length)
  } catch (error) {
    fs.writeFileSync(path.join(out, `hero-flags-${width}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('hero-flags', width, { errors, states: await states().catch(() => null), url: page.url() })
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module) {
  ;(async () => {
    const http = require('node:http')
    const { chromium } = require('playwright')
    const listen = server =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
      })
    const state = { errors: [] }
    // Signed-in scenario G: the users/me answer is held until the probe releases it.
    state.account = { hold: null, held: [] }
    const mock = http.createServer(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost')
      const reply = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      if (pathname === '/api/remote-configs') {
        state.onRemoteConfig()
        if (state.flags.value === 'fail') return reply({ error: { message: 'down' } }, 500)
        return reply({ data: [{ id: 1, attributes: { feature_flags: state.flags.value || {} } }] })
      }
      const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
  // Lists read by the home, the wash home (api/home route.ts targets: slides, directory, rounds, search,
  // services, favorites, appointments; since 5702afb the panel homes also read /api/campaigns?tip=…) and the inbox
  // (/api/user/notifications reads users/me + appointments); each proxy needs a `data` array or it answers 502.
if (['/api/services', '/api/services/car-wash', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped',
  '/api/campaigns', '/api/service-discounts/active', '/api/appointments', '/api/favorites'].includes(pathname)) return reply(emptyPage)
      // Region waitlist visibility (api/mobil path=bolge-bekleme/durum): a boolean `goster` is required.
      if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: false })
      if (pathname === '/api/categories') return reply({ data: [] })
      if (pathname === '/api/users/me') {
        if (req.headers.authorization !== 'Bearer fixture-a') return reply({ message: 'Unauthorized' }, 401)
        if (state.account.hold) {
          state.account.held.push(req.headers.authorization)
          await state.account.hold
        }
        return reply({ id: 71, services: [] })
      }
      // Signed-in widgets mounted by the home layout need a minimal valid shape (damage-report.browser.cjs).
      if (pathname === '/api/ratings' || pathname === '/api/notifications') return reply(emptyPage)
      if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
      if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
      return reply({})
    })
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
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
      for (const width of [390, 1366]) await module.exports(browser, origin, width, state)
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
