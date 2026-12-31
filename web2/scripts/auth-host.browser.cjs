// Loopback-only probe for P02 (AuthHost): the login window lives in the root layout, Header no longer owns it.
// Same harness as scripts/wash-entry.browser.cjs: `node scripts/auth-host.browser.cjs` boots the existing
// production build and a mock Strapi on 127.0.0.1 only and never builds, installs or touches a remote system.
// `PROBE_WIDTH=390 node scripts/auth-host.browser.cjs` runs one width.
//
// Scenarios (fresh guest context each; the intro and home tour are seeded as seen):
//   MENU       : the top menu opens the window (390: the Sidebar's own open-login-modal event) and "Kapat" closes it.
//   FOCUS      : the window takes the focus (the card, no field), Tab and Shift+Tab stay in it, typing keeps the field,
//              "Kapat" and Escape give the focus back to the button that opened it.
//   HEART/WRITE: guest heart on /servis-ara/51, window, password login: exactly one POST /api/favorites.
//   HEART/CANCEL: guest heart, window closed, login from the menu: no favorite write, no question window
//              (a cancelled window drops the intent; a login that follows does not revive it).
//   ASK        : guest "Soru Sor", window, password login: the question window ("Servise Soru Sor") opens.
//   ERRORS     : wrong password 401, Strapi outage 503 and no connection: each text shows inside the open window, no session.
//   REGISTER   : open-login-modal {tab:'register', email} opens the sign-up form directly, optional section open, e-mail filled.
//   LAYOUT     : login and sign-up fill the screen below 768 px and are a 448 px card above (screenshots of both).

const assert = require('node:assert/strict')
const { GUEST, isGuestLogin } = require('./_guest-session.cjs')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'auth-host')
const JWT = ['fixture', 'auth', 'host'].join('-')
const USER = { id: 72, username: 'Müşteri', email: 'musteri@fixture.invalid', phone: '5550100', services: [] }
const WASH = { id: 3142, name: 'Oto Yıkama', type: 'car_wash' }
const SERVICE = {
  id: 51,
  attributes: {
    name: 'Kadıköy Test Yıkama', location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul', service_type: 'car_wash',
    latitude: '41.0095', longitude: '29.0341', rating: 4.6, ratingCount: 12, phone: '5550100', available: true,
    categories: { data: [{ id: WASH.id, attributes: { name: WASH.name } }] },
    car_wash_pricing: { dis_yikama: { otomobil: { active: true, price: 200, duration: 25 } } },
  },
}
const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
const FLAGS = { service_types: Object.fromEntries(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'].map(key => [key, { enabled: true }])) }
const remote = []
const writes = []

const mock = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const { pathname } = url
  const reply = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  const authorized = () => req.headers.authorization === 'Bearer ' + JWT
if (pathname === '/api/guest-auth/login') return reply(GUEST) // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still counted
  if (req.method !== 'GET') {
    let raw = ''
    for await (const chunk of req) raw += chunk
    writes.push(req.method + ' ' + pathname)
    if (pathname === '/api/auth/local') {
      const body = JSON.parse(raw || '{}')
      if (body.identifier === 'kesinti') return reply({ error: { message: 'Internal Server Error' } }, 500)
      if (body.identifier === 'musteri' && body.password === 'GizliSifre123') return reply({ jwt: JWT, user: USER })
      return reply({ error: { message: 'Invalid identifier or password' } }, 400)
    }
    if (pathname === '/api/favorites') return reply({ data: { id: 151 }, meta: { reused: false } }, 201)
    return reply({ message: 'read-only fixture' }, 405)
  }
  if (pathname === '/api/services' || pathname === '/api/services/car-wash') return reply({ data: [SERVICE] })
  const detailId = Number(pathname.match(/^\/api\/services\/(\d+)$/)?.[1])
  if (detailId) return detailId === SERVICE.id ? reply({ data: SERVICE }) : reply({ message: 'not found' }, 404)
  if (/^\/api\/services\/\d+\/(reviews|appointments|questions|schedule)$/.test(pathname)) return reply(emptyPage)
  if (pathname === '/api/services/summary') return reply({ data: [] })
  if (pathname === '/api/users/me') return authorized() ? reply(USER) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/remote-configs') return reply({ data: [{ id: 1, attributes: { feature_flags: FLAGS } }] })
  if (pathname === '/api/favorites') return authorized() ? reply(emptyPage) : reply({ message: 'Unauthorized' }, 401)
  if (pathname === '/api/app-config') return reply({ features: { paymentMode: 'lead_gen' } })
  if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
  if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
  if (['/api/favorites', '/api/appointments', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped',
    '/api/service-user-wash-counts/my-all-service-stats', '/api/service-discounts/active', '/api/ratings',
    '/api/notifications', '/api/categories', '/api/home'].includes(pathname)) return reply(emptyPage)
  return reply({})
})

const DETAIL = '/servis-ara/' + SERVICE.id

module.exports = async function runAuthHost(browser, origin, width) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const sessions = []
  const report = {}
  const session = async () => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const state = { context, page, errors: [], favoritePosts: 0, pageWrites: [], loginPosts: 0 }
    sessions.push(state)
    page.on('pageerror', e => state.errors.push(String(e)))
    page.on('request', request => {
      const url = new URL(request.url())
 if (request.method() !== 'GET' && url.pathname.startsWith('/api/') && !isGuestLogin(request, url)) state.pageWrites.push(request.method() + ' ' + url.pathname)
      if (request.method() === 'POST' && url.pathname === '/api/favorites') state.favoritePosts++
      if (request.method() === 'POST' && url.pathname === '/api/auth/login') state.loginPosts++
    })
    page.on('dialog', async dialog => { await dialog.dismiss() })
    await page.addInitScript(() => {
      localStorage.setItem('tamirhanem-intro-seen', '1')
      localStorage.setItem('th-home-tour-guest', 'done')
    })
    await page.goto(origin + DETAIL)
    // The heart only exists after the client loaded the service, so the root layout's AuthHost listener is attached too.
    await page.getByRole('button', { name: 'Favorilere ekle', exact: true }).waitFor()
    // One heart and one question button at every width (the page once drew a second pair for the phone).
    for (const name of ['Favorilere ekle', 'Soru Sor']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1, 'one "' + name + '" button')
    assert.deepEqual([(await heart({ page }).innerText()).trim(), await heart({ page }).getAttribute('aria-pressed')], ['Favori', null], 'a guest has no favorite')
    return state
  }
  const shot = (state, name) => state.page.screenshot({ path: path.join(out, `auth-host-${width}-${name}.png`), fullPage: false })
  const dialog = page => page.locator('[data-modal-card]').first()
  const noDialog = page => page.waitForFunction(() => document.querySelector('[data-modal-card]') === null)
  // The detail page is in the panel: the phone header (<lg) and the rail (lg+) both carry their own login button.
  const openFromMenu = async state => {
    await state.page.locator('header, nav[aria-label="Uygulama"]').getByRole('button', { name: 'Giriş Yap', exact: true }).filter({ visible: true }).click()
    return width >= 1024 ? 'rail button' : 'header button'
  }
  const closeWindow = async state => {
    await dialog(state.page).getByRole('button', { name: 'Kapat' }).click()
    await noDialog(state.page)
  }
  // Below md the window is the whole screen (there is no backdrop to press), from md up a centred 448 px card.
  const checkLayout = async (state, name) => {
    await state.page.waitForTimeout(500) // opening animation
    // On a busy machine the scale-in may still run after 500 ms: measure the card once its box stands still.
    await dialog(state.page).evaluate(async el => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const width = () => el.getBoundingClientRect().width
      for (let last = -1, still = 0, i = 0; still < 10 && i < 300; i++) {
        still = width() === last ? still + 1 : 0
        last = width()
        await frame()
      }
    })
    const box = await dialog(state.page).evaluate(el => {
      const { x, y, width: w, height: h } = el.getBoundingClientRect()
      return { x, y, w, h, radius: getComputedStyle(el).borderTopLeftRadius, overflow: el.scrollWidth - el.clientWidth }
    })
    const close = await dialog(state.page).getByRole('button', { name: 'Kapat' }).boundingBox()
    if (width < 768) assert.deepEqual([box.x, box.y, box.w, box.h, box.radius], [0, 0, width, 900, '0px'], name + ': full screen ' + JSON.stringify(box))
    else assert.ok(box.w === 448 && Math.abs(box.x - (width - 448) / 2) <= 1 && box.y > 0, name + ': centred 448 px card ' + JSON.stringify(box))
    assert.ok(box.overflow <= 0, name + ': no sideways scroll ' + JSON.stringify(box))
    assert.ok(close.width >= 44 && close.height >= 44, name + ': Kapat is at least 44x44 ' + JSON.stringify(close))
    await shot(state, name)
    return box
  }
  const passwordLogin = async state => {
    const card = dialog(state.page)
    await card.locator('input[autocomplete="username"]').fill('musteri')
    await card.locator('input[autocomplete="current-password"]').fill('GizliSifre123')
    await card.locator('form button[type="submit"]').click()
    await state.page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, JWT)
    await noDialog(state.page)
    await state.page.waitForTimeout(600)
  }
  const heart = state => state.page.getByRole('button', { name: 'Favorilere ekle', exact: true })
  const questionWindow = state => state.page.getByRole('dialog', { name: 'Servise Soru Sor', exact: true })
  const finished = async state => { assert.deepEqual(state.errors, [], 'page errors ' + JSON.stringify(state.errors)); await state.context.close() }

  try {
    let state = await session()
    assert.equal(await openFromMenu(state), width >= 1024 ? 'rail button' : 'header button')
    await dialog(state.page).waitFor()
    const loginLayout = await checkLayout(state, 'login')
    const focused = () => state.page.evaluate(() => {
      const el = document.activeElement, card = document.querySelector('[data-modal-card]')
      return { card: el === card, inside: !!card?.contains(el), name: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 40), field: el.getAttribute('autocomplete') || '' }
    })
    assert.equal((await focused()).card, true, 'FOCUS: the card has the focus, no field opens the phone keyboard ' + JSON.stringify(await focused()))
    const stops = []
    do { // one full round, starting at the first stop
      await state.page.keyboard.press('Tab')
      const at = await focused()
      assert.equal(at.inside && !at.card, true, 'FOCUS: Tab stays in the window ' + JSON.stringify([stops, at]))
      stops.push(at.field || at.name)
    } while (stops.length < 40 && (stops.length < 2 || stops.at(-1) !== stops[0]))
    assert.deepEqual([stops[0], stops.at(-1), stops.at(-2)], ['Kapat', 'Kapat', 'Misafir olarak devam et'], 'FOCUS: Tab goes round ' + JSON.stringify(stops))
    await state.page.keyboard.press('Shift+Tab')
    assert.equal((await focused()).name, 'Misafir olarak devam et', 'FOCUS: Shift+Tab goes round')
    await dialog(state.page).locator('input[autocomplete="username"]').click()
    await state.page.keyboard.type('ayse_y')
    assert.deepEqual([(await focused()).field, await dialog(state.page).locator('input[autocomplete="username"]').inputValue()], ['username', 'ayse_y'], 'FOCUS: typing keeps the field')
    await closeWindow(state)
    assert.equal((await focused()).name, 'Giriş Yap', 'FOCUS: back on the opener after Kapat')
    await state.page.keyboard.press('Enter')
    await dialog(state.page).waitFor()
    assert.equal((await focused()).card, true, 'FOCUS: a second opening takes it again')
    await state.page.keyboard.press('Escape')
    await noDialog(state.page)
    assert.equal((await focused()).name, 'Giriş Yap', 'FOCUS: back on the opener after Escape')
    report.menu = { opens: true, closes: true, layout: loginLayout, tabStops: stops }
    await finished(state)

    state = await session()
    await heart(state).click()
    await dialog(state.page).waitFor()
    await passwordLogin(state)
    assert.equal(state.favoritePosts, 1, 'HEART/WRITE: exactly one favorite write')
    const saved = state.page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })
    await saved.waitFor()
    assert.deepEqual([(await saved.innerText()).trim(), await saved.getAttribute('aria-pressed')], ['Favoride', null], 'HEART/WRITE: the heart is saved')
    assert.equal(await heart(state).count(), 0, 'HEART/WRITE: no unsaved heart is left')
    await state.page.waitForTimeout(800)
    assert.equal(state.favoritePosts, 1, 'HEART/WRITE: still one write after settling')
    assert.equal(await questionWindow(state).count(), 0)
    report.heartThenLogin = { favoritePosts: state.favoritePosts, loginPosts: state.loginPosts }
    await finished(state)

    state = await session()
    await heart(state).click()
    await dialog(state.page).waitFor()
    await closeWindow(state)
    await openFromMenu(state)
    await dialog(state.page).waitFor()
    await passwordLogin(state)
    await state.page.waitForTimeout(1000)
    assert.equal(state.favoritePosts, 0, 'HEART/CANCEL: a cancelled window leaves no pending favorite')
    assert.equal(await questionWindow(state).count(), 0, 'HEART/CANCEL: no question window')
    report.cancelThenLogin = { favoritePosts: state.favoritePosts, loginPosts: state.loginPosts }
    await finished(state)

    state = await session()
    await state.page.getByRole('button', { name: 'Soru Sor', exact: true }).click()
    await dialog(state.page).waitFor()
    await passwordLogin(state)
    await questionWindow(state).waitFor()
    await questionWindow(state).getByRole('textbox', { name: 'Sorunuz', exact: true }).waitFor()
    await shot(state, 'question')
    assert.equal(state.favoritePosts, 0, 'ASK: no favorite write')
    report.askThenLogin = { questionWindow: true, favoritePosts: state.favoritePosts }
    await finished(state)

    state = await session()
    await openFromMenu(state)
    await dialog(state.page).waitFor()
    const attempt = async (identifier, status, text) => {
      const card = dialog(state.page)
      await card.locator('input[autocomplete="username"]').fill(identifier)
      await card.locator('input[autocomplete="current-password"]').fill('YanlisSifre1')
      const answer = status && state.page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/login')
      await card.locator('form button[type="submit"]').click()
      if (status) assert.equal((await answer).status(), status, 'ERRORS: status for ' + identifier)
      await card.getByRole('alert').filter({ hasText: text }).waitFor()
      assert.equal(await card.getByRole('alert').count(), 1, 'ERRORS: one message at a time')
      assert.equal(await card.locator('form button[type="submit"]').isEnabled(), true, 'ERRORS: the form can be sent again')
      assert.equal(await state.page.evaluate(() => localStorage.getItem('th_user')), null, 'ERRORS: no session')
    }
    await attempt('musteri', 401, 'Kullanıcı adı veya şifre hatalı')
  // The submit button drops the focus while it sends: Shift+Tab goes on from there, not from the end of the window.
  // The titled error carries "Tekrar Dene" (SignIn.tsx:942-962) right above the submit button: that is the first stop.
  // Since 242e9a4 "Şifremi Unuttum" stands under the social buttons, after the submit button (before: above the error
  // window), and the show-password button is no tab stop: going back from "Tekrar Dene" reaches the password field, and
  // the password options are reached forward from the submit button, past the social buttons.
    await state.page.keyboard.press('Shift+Tab')
    assert.equal(await state.page.evaluate(() => document.activeElement.textContent.trim()), 'Tekrar Dene', 'ERRORS: Shift+Tab goes on from the submit button')
    await state.page.keyboard.press('Shift+Tab')
  assert.equal(await state.page.evaluate(() => document.activeElement.getAttribute('autocomplete')), 'current-password', 'ERRORS: then back to the password field')
  await dialog(state.page).getByRole('button', { name: 'Tekrar Dene', exact: true }).focus()
  await state.page.keyboard.press('Tab')
  assert.equal(await state.page.evaluate(() => document.activeElement.type), 'submit', 'ERRORS: Tab from "Tekrar Dene" reaches the submit button')
  for (let stops = 0; stops < 8 && await state.page.evaluate(() => document.activeElement.textContent.trim()) !== 'Şifremi Unuttum'; stops++) await state.page.keyboard.press('Tab')
  assert.equal(await state.page.evaluate(() => document.activeElement.textContent.trim()), 'Şifremi Unuttum', 'ERRORS: the password options follow the social buttons')
    await attempt('kesinti', 503, 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.')
    await state.page.route('**/api/auth/login', route => route.abort('failed'))
    await attempt('musteri', 0, 'İnternet bağlantınızı kontrol edip tekrar deneyin.')
    await state.page.unroute('**/api/auth/login')
    await passwordLogin(state)
    report.loginErrors = { wrongPassword: 401, outage: 503, offline: true, thenLogin: true }
    await finished(state)

    state = await session()
    await state.page.evaluate(email => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register', email } })), 'ornek@fixture.invalid')
    await dialog(state.page).waitFor()
    // The sign-up form opens directly (no role question); a given e-mail opens the optional section by itself.
    await dialog(state.page).getByRole('heading', { name: 'Yeni Hesap Oluşturun' }).waitFor()
    assert.equal(await dialog(state.page).getByText('Nasıl kayıt olmak istiyorsunuz?').count() + await dialog(state.page).getByRole('button', { name: /Araç sahibiyim/ }).count(), 0, 'REGISTER: no role question')
    await dialog(state.page).locator('input[autocomplete="email"]').waitFor()
    assert.equal(await dialog(state.page).getByRole('button', { name: 'Opsiyonel bilgileri gizle' }).getAttribute('aria-expanded'), 'true')
    assert.equal((await dialog(state.page).locator('form button[type="submit"]').innerText()).trim(), 'Kayıt Ol')
    assert.equal(await dialog(state.page).locator('input[autocomplete="email"]').inputValue(), 'ornek@fixture.invalid')
    assert.equal(await dialog(state.page).locator('input[autocomplete="username"]').getAttribute('placeholder'), 'En az 5 karakter', 'the sign-up form, not the login form')
    assert.equal(state.loginPosts + state.favoritePosts, 0, 'REGISTER: nothing is written')
    report.register = { tab: 'register', emailFilled: true, layout: await checkLayout(state, 'register') }
    await finished(state)

    assert.ok(writes.every(entry => entry === 'POST /api/auth/local' || entry === 'POST /api/favorites'), 'unexpected Strapi writes ' + JSON.stringify(writes))
    fs.writeFileSync(path.join(out, `auth-host-${width}.json`), JSON.stringify({ width, ...report, strapiWrites: writes }, null, 2))
    console.log(width, 'PASS auth host: menu, focus round and return, heart + login, heart cancelled, ask, login errors 401/503/offline, sign-up form, layout')
  } catch (error) {
    for (const open of sessions) await shot(open, 'FAIL').catch(() => {})
    console.error('auth-host', width, report)
    throw error
  } finally {
    for (const open of sessions) await open.context.close().catch(() => {})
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
      for (const width of process.env.PROBE_WIDTH ? [Number(process.env.PROBE_WIDTH)] : [390, 1366]) await module.exports(browser, origin, width)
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
