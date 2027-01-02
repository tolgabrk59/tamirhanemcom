// Loopback-only integration probe for the auth lifecycle of LoginModal/SocialLogin (web2), Chrome at 390 and 1366.
// Harness of social-registration.browser.cjs: real Next build (require('next'), dev:false), real web2 proxies,
// mock Strapi on 127.0.0.1, official SDK scripts served from route stubs, every other non-loopback request aborted.
// One child process per (scenario group, width) keeps rate-limit memory isolated (otp: 5 / 300 s, auth: N / window).
//
//   S1 apple  : Apple popup answer delayed → user closes the modal → another tab changes th_user → the old popup
//               is resolved (valid state, token)  ⇒ no POST to /api/auth/social, th_user stays the other tab's.
//   S2 facebook: FB.login callback delayed → close modal → other tab changes th_user → callback fires with a token
//               ⇒ no POST to /api/auth/social, th_user stays the other tab's.
//   S3 signup : standard (non-social) owner signup → OTP → /api/auth/register answers 429
//               {success:false,error:{code:'RATE_LIMIT_EXCEEDED',message}} ⇒ the message is shown as text, no React crash.
//
//   cp scripts/auth-lifecycle.browser.cjs /tmp/web2-<build>/scripts/ && cd /tmp/web2-<build> && \
//   NEXT_PUBLIC_APPLE_CLIENT_ID=org.example.web NEXT_PUBLIC_APPLE_REDIRECT_URI=https://example.org/auth/apple \
//   NODE_PATH=$(cygpath -w ~/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules) node scripts/auth-lifecycle.browser.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/auth-lifecycle'
const CLIENT_ID = (process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '').trim()
const REDIRECT_URI = (process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI || '').trim()
// Apple sign-in is off for now: without the Apple env (build and probe) its scenarios are skipped and its button must be absent.
const APPLE = !!CLIENT_ID
const GROUPS = ['social', 'signup', 'stale', 'edits', 'reopen', 'phone']
// `phone` group: the real register route runs against the mock Strapi. REGISTERED_PHONE is the only number the
// mock's public check-phone endpoint reports as taken; SIGNUP is the account the mock's register creates.
const REGISTERED_PHONE = '5559998877'
const PHONE_TAKEN = 'Bu telefon numarası zaten kayıtlı'
// The form's and the route's fail-closed text, read from the shared rules.
const CHECK_UNREACHABLE = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'lib', 'authRules.ts'), 'utf8').match(/CHECK_UNREACHABLE = '([^']+)'/)[1]
const SIGNUP = { id: 30, jwt: 'jwt-new-account', username: 'ayse_y' }
const NEWER = { id: 77, jwt: 'jwt-newer', username: 'diger' }
// Google existing account (S6 second half): the proxy answers a session, resolveLogin verifies it through
// api('account') → /api/mobil?path=account → users/me, which echoes this id for this JWT.
const GOOGLE_USER = { id: 50, jwt: 'jwt-google-new', username: 'google_user', name: 'Ayşe' }
// Second Google account of the `reopen` group (a distinct session, so a stale write of the first is visible).
const GOOGLE_USER_2 = { id: 51, jwt: 'jwt-google-second', username: 'google_user_2', name: 'Ayşe' }
const RATE_LIMIT_BODY = { success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Çok fazla istek gönderildi. Lütfen bekleyip tekrar deneyin.' } }
// Counts every th_user write (session writes) and th-auth events of the page, independent of the final value.
// Kept in sessionStorage so a navigation triggered right after the login (finishLogin → /hizmet-sec) does not
// reset the counter of the document that performed the write.
const STORAGE_TRACKER = `
  var read = function (k) { return Number(sessionStorage.getItem('__writes_' + k) || 0) }
  var bump = function (k) { sessionStorage.setItem('__writes_' + k, String(read(k) + 1)) }
  window.__writes = {
    get th_user() { return read('th_user') },
    get th_auth() { return read('th_auth') },
    reset: function () { sessionStorage.removeItem('__writes_th_user'); sessionStorage.removeItem('__writes_th_auth') },
  }
  const setItem = Storage.prototype.setItem
  Storage.prototype.setItem = function (k, v) { if (k === 'th_user') bump('th_user'); return setItem.call(this, k, v) }
  const dispatch = EventTarget.prototype.dispatchEvent
  EventTarget.prototype.dispatchEvent = function (e) { if (e instanceof Event && e.type === 'th-auth') bump('th_auth'); return dispatch.call(this, e) }
`
// SDK stubs expose exactly the surface SocialLogin.tsx uses; Apple signIn / FB.login are resolved BY HAND by the
// probe, so the answer can be delayed past a modal close and a session change in another tab.
const SDK = {
  'https://accounts.google.com/gsi/client': { key: 'google', body: `
  window.__google = { inits: [], rendered: [], pending: [] }
  window.google = { accounts: { id: {
    initialize: function (o) { window.__google.inits.push(o) },
    renderButton: function (el, o) {
      window.__google.rendered.push(o)
      var b = document.createElement('button')
      b.type = 'button'; b.id = 'google-stub'; b.textContent = 'Google ile devam et'
      // Like the real Google button: the click starts the account flow, whose credential arrives later via the
      // callback registered at initialize time. The probe delivers it by hand (pending[0]).
      b.onclick = function () {
        var g = window.__google
        g.pending.push(g.inits[g.inits.length - 1].callback)
      }
      el.appendChild(b)
    },
  } } }` },
  'https://connect.facebook.net/tr_TR/sdk.js': { key: 'facebook', body: `
  window.__fb = { inits: [], logins: [], pending: [] }
  window.FB = {
    init: function (o) { window.__fb.inits.push(o) },
    login: function (cb, o) { window.__fb.logins.push(o); window.__fb.pending.push(cb) },
  }` },
  'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js': { key: 'apple', body: `
  window.__apple = { inits: [], signIns: [], pending: [] }
  window.AppleID = { auth: {
    init: function (o) { window.__apple.inits.push(o) },
    signIn: function () {
      window.__apple.signIns.push(true)
      return new Promise(function (resolve, reject) { window.__apple.pending.push({ resolve: resolve, reject: reject }) })
    },
  } }` },
}

// Mock Strapi: session echo for users/me, OTP send OK, availability OK, signed-in page calls with valid empty shapes.
function mockStrapi(log, groups = [], flags = {}) {
  const phoneGroup = groups.includes('phone')
  return (req, p, reply) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const body = safeJson(Buffer.concat(chunks).toString())
      log.strapi.push({ method: req.method, path: p, body, auth: req.headers.authorization || '' })
      if (p.startsWith('/api/users/me')) {
        const auth = req.headers.authorization || ''
        const id = auth === 'Bearer ' + NEWER.jwt ? NEWER.id : auth === 'Bearer ' + GOOGLE_USER.jwt ? GOOGLE_USER.id : auth === 'Bearer ' + GOOGLE_USER_2.jwt ? GOOGLE_USER_2.id : auth === 'Bearer ' + SIGNUP.jwt ? SIGNUP.id : 0
        return reply({ id, services: [] })
      }
      if (p.startsWith('/api/otp/send')) return reply({ success: true })
      if (phoneGroup) {
        // P3: the public check-phone endpoint itself is down at Strapi.
        if (p === '/api/auth/check-phone' && flags.checkPhoneDown) return reply({ error: 'bad gateway' }, 502)
        const query = new URL(req.url, 'http://localhost').searchParams
        // Strapi's public check-phone answer for a registered number (auth-availability controller).
        if (p === '/api/auth/check-phone' && query.get('value') === REGISTERED_PHONE) return reply({ available: false, reason: PHONE_TAKEN, format_valid: true, normalized: REGISTERED_PHONE })
        if (p === '/api/otp/verify') return reply({ success: true, message: 'Telefon numarası doğrulandı', verification_token: 'makbuz-1' })
        if (p === '/api/auth/local/register') return reply({ jwt: SIGNUP.jwt, user: { id: SIGNUP.id, username: body?.username, email: body?.email } })
        if (p === '/api/users/' + SIGNUP.id) return reply({ id: SIGNUP.id })
        const slug = query.get('filters[slug][$eq]')
        if (p === '/api/legal-documents' && slug) return reply({ data: [{ id: 1, attributes: { slug, version: 'v1.0', title: 'Belge ' + slug, effective_date: '2026-12-01', content_md: '# Belge' } }] })
      }
      if (p.startsWith('/api/auth/check-')) return reply({ available: true })
      if (p.startsWith('/api/notifications/preferences')) return reply({ data: { masterEnabled: true, categorySettings: {} } })
      if (p.startsWith('/api/notifications')) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
      if (p.startsWith('/api/wallets/me')) return reply({ data: { balance: 0 } })
      if (p.startsWith('/api/appointments')) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
      // Any social/provider call reaching Strapi is a leak of a stale attempt; answer 500 so it is visible.
      if (/^\/api\/(google|facebook|apple)-auth\//.test(p)) return reply({ success: false, message: 'STALE ATTEMPT REACHED STRAPI' }, 500)
      return reply({})
    })
  }
}
const safeJson = text => { try { return JSON.parse(text) } catch { return null } }

module.exports = async function run(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  if (APPLE) assert.ok(/^https:\/\/\S+$/.test(REDIRECT_URI), 'NEXT_PUBLIC_APPLE_REDIRECT_URI must be the https value of the build')
  fs.mkdirSync(out, { recursive: true })
  const log = { strapi: [], sdk: { google: 0, facebook: 0, apple: 0 }, blocked: [], polling: [], social: [], register: [], authHttp: [], authRequests: [] }
  state.lifecycle = log
  state.http.strapi = mockStrapi(log, state.groups, state.http)
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors = state.errors
  const consoleErrors = []
  const networkConsole = []
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => errors.push(e.message + ' @ ' + String(e.stack || '').split('\n').slice(0, 3).join(' | ')))
  page.on('console', message => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (/^Failed to load resource:/.test(text) || /^WebSocket connection to 'wss:\/\/api\.tamirhanem\.net\//.test(text)) networkConsole.push(text.slice(0, 160))
    else consoleErrors.push(text.slice(0, 600))
  })
  // Every /api/auth/* request the browser starts (answered or not): the proof that no SMS request was made.
  page.on('request', request => {
    const url = request.url()
    if (url.includes('/api/auth/')) log.authRequests.push({ method: request.method(), path: url.slice(url.indexOf('/api/auth/')) })
  })
  // /api/auth/* answers tracked on the wire, independent of console filtering.
  page.on('response', response => {
    const url = response.url()
    if (!url.includes('/api/auth/')) return
    log.authHttp.push({ path: url.slice(url.indexOf('/api/auth/')).split('?')[0], method: response.request().method(), status: response.status() })
  })
  // Account gate (S6): the browser's api('account') call (/api/mobil?path=account) carrying the NEW session JWT is
  // fetched from the real proxy but its answer is HELD until the probe releases it. While it is held the page
  // cannot have verified the account, so th_user must still be the other tab's session and nothing may be written.
  const accountGate = { hold: null, held: [], released: 0 }
  state.accountGate = accountGate
  await page.route('**/api/mobil?path=account*', async route => {
    const auth = route.request().headers().authorization || ''
    if (!accountGate.hold || auth !== 'Bearer ' + accountGate.hold) return route.continue()
    const response = await route.fetch()
    accountGate.held.push({ auth, status: response.status() })
    await new Promise(resolve => { accountGate.release = resolve })
    accountGate.released++
    return route.fulfill({ response })
  })
  // Generic request gate for the `stale` group: one URL pattern can be HELD (answer fetched from the real proxy,
  // delivered only when the probe releases it) or ABORTED (network failure). Stale-flow scenarios change the
  // session from another tab while the page is waiting here, then release.
  const gates = new Map()
  // `reply` is the mock answer delivered on release ({status, body}); the request never reaches the proxy.
  const hold = (pattern, { abort = false, reply = null } = {}) => {
    // A new gate for the same pattern retires the previous one and releases anything it still holds, so a
    // failed scenario can never leave a later scenario's request stuck at an old gate.
    for (const g of gates.values()) if (g.pattern === pattern && !g.done) { g.done = true; try { g.release && g.release() } catch {} }
    const gate = { pattern, abort, reply, held: [], released: 0, release: null, onRelease: null, done: false }
    gates.set(pattern, gate)
    return gate
  }
  const retire = gate => { if (!gate) return; gate.done = true; try { gate.release && gate.release() } catch {} }
  await page.route(url => [...gates.values()].some(g => !g.done && url.href.includes(g.pattern)), async route => {
    const gate = [...gates.values()].find(g => !g.done && route.request().url().includes(g.pattern))
    if (!gate) return route.continue()
    const body = safeJson(route.request().postData() || '{}')
    gate.held.push({ aborted: gate.abort, status: gate.reply?.status ?? 200, body, auth: route.request().headers().authorization || '' })
    // Both kinds wait for the probe's release: the answer (or the network failure) arrives AFTER the other tab
    // changed the session, which is exactly the stale window being tested.
    await new Promise(resolve => { gate.release = resolve })
    gate.released++
    if (gate.abort) return route.abort('failed')
    return route.fulfill({ status: gate.reply?.status ?? 200, contentType: 'application/json', body: JSON.stringify(gate.reply?.body ?? {}) })
  })
  // Loopback only: the three SDK URLs are answered by stubs; every other non-app request is aborted and recorded.
  await context.route(url => !url.href.startsWith(origin + '/') && !/^(data|blob|about):/.test(url.href), async route => {
    const url = route.request().url()
    const stub = SDK[url]
    if (!stub) {
      if (/^https:\/\/api\.tamirhanem\.net\/socket\.io\//.test(url)) log.polling.push(url)
      else log.blocked.push(url)
      return route.abort()
    }
    log.sdk[stub.key]++
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: stub.body })
  })
  // The proxy itself is answered here: a stale social attempt must never reach it (any hit is recorded and answered
  // 200 with a session so that an overwrite would be visible if it happened); the register route answers the 429 body.
  // Social POST stub. `reopen` group: while socialGate.hold is set, each reply is queued and delivered one by
  // one on releaseSocial(), so the probe can hold the FIRST login's reply, close/reopen the modal and let the
  // SECOND login reach this stub before the first reply leaves.
  const socialGate = { hold: false, pending: [], released: 0 }
  const releaseSocial = () => { const next = socialGate.pending.shift(); if (next) { socialGate.released++; next() } }
  await page.route('**/api/auth/social', async route => {
    const request = route.request()
    const body = safeJson(request.postData() || '{}')
    log.social.push({ method: request.method(), body })
    // A stale attempt gets a session too, so an overwrite could never hide; a fresh Google credential gets the
    // account session that users/me verifies.
    const fresh = body.provider === 'google' && typeof body.idToken === 'string' && !/^g-stale/.test(body.idToken)
    const session = body.idToken === 'g-second' ? GOOGLE_USER_2 : fresh ? GOOGLE_USER : { id: 99, jwt: 'jwt-stale-reply', username: 'eski', name: 'Eski' }
    if (socialGate.hold) await new Promise(resolve => { socialGate.pending.push(resolve) })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, jwt: session.jwt, user: { id: session.id, username: session.username, name: session.name } }) })
  })
  let registerAnswer = { status: 200, body: { success: true, jwt: 'jwt-signup', user: { id: 30, username: 'yeni', name: 'Yeni', firstName: 'Yeni' } } }
  // Only the signup group stubs the register route this way; the stale group gates it (T3) instead, so the two
  // handlers never compete for the same request.
  if (state.groups.includes('signup')) {
    await page.route('**/api/auth/register', route => {
      const request = route.request()
      log.register.push({ method: request.method(), body: safeJson(request.postData() || '{}') })
      return route.fulfill({ status: registerAnswer.status, contentType: 'application/json', body: JSON.stringify(registerAnswer.body) })
    })
  }
  // Same seeds as social-registration.browser.cjs: the intro overlay and the guest home tour would block the header.
  await context.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    for (const id of ['guest', 71, 72]) localStorage.setItem('th-home-tour-' + id, 'done')
  })
  await context.addInitScript(STORAGE_TRACKER)
  const dialog = () => page.locator('[data-modal-card]').first()
  const evaluate = async (fn, arg) => {
    for (let attempt = 0; attempt < 15; attempt++) {
      try { return await page.evaluate(fn, arg) } catch (error) {
        if (!/Execution context was destroyed|navigation/i.test(String(error))) throw error
        await page.waitForTimeout(300)
      }
    }
    throw Error('page kept navigating')
  }
  const storedUser = () => evaluate(() => JSON.parse(localStorage.getItem('th_user') || 'null'))
  const openLogin = async () => {
    // Desktop header: a direct "Giriş" button. Mobile header: a "Menü" toggle whose panel holds "Giriş Yap".
    // The panel may ALREADY be open (e.g. the login modal was just closed above it): never toggle blindly.
    const direct = page.getByRole('button', { name: 'Giriş', exact: true }).first()
    const menu = page.getByRole('button', { name: 'Menü', exact: true }).first()
    const inMenu = page.getByRole('button', { name: 'Giriş Yap', exact: true }).first()
    // A panel item can be in the DOM and "visible" while OFF-SCREEN (closed panel): decide by viewport
    // intersection of its bounding box, not by isVisible(). Let the header settle after a modal close first.
    await page.waitForTimeout(400)
    const inViewport = async locator => {
      const box = await locator.boundingBox().catch(() => null)
      if (!box) return false
      const viewport = page.viewportSize()
      return box.x + box.width > 0 && box.y + box.height > 0 && box.x < viewport.width && box.y < viewport.height
    }
    // Wait for hydration only as long as it takes for either entry point to appear (no desktop-only 15 s wait).
    await Promise.race([direct.waitFor({ state: 'visible', timeout: 8000 }).catch(() => null), menu.waitFor({ state: 'visible', timeout: 8000 }).catch(() => null)])
    if (await direct.isVisible().catch(() => false)) return direct.click()
    if (!(await inViewport(inMenu))) {
      await menu.click()
      for (let i = 0; i < 50 && !(await inViewport(inMenu)); i++) await page.waitForTimeout(100)
      assert.equal(await inViewport(inMenu), true, 'openLogin: the mobile menu panel opened and "Giriş Yap" is inside the viewport')
    }
    await inMenu.click()
  }
  const freshGuest = async () => {
    await evaluate(() => localStorage.removeItem('th_user'))
    await page.goto(origin + '/')
    await openLogin()
    await dialog().waitFor()
    // Every scenario starts with zeroed write counters (sessionStorage survives the reload, so reset explicitly).
    await page.evaluate(() => window.__writes.reset())
    assert.deepEqual(await page.evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth })), { th_user: 0, th_auth: 0 }, 'write counters start at zero for the scenario')
  }
  // The tab opens the sign-up form directly: no role question in between. Tab and submit share the name "Kayıt Ol".
  const openSignup = async () => {
    await dialog().getByRole('button', { name: 'Kayıt Ol' }).first().click()
    await dialog().getByRole('heading', { name: 'Yeni Hesap Oluşturun' }).waitFor()
    await dialog().locator('input[autocomplete="given-name"]').waitFor()
    assert.equal(await dialog().getByText('Nasıl kayıt olmak istiyorsunuz?').count() + await dialog().getByRole('button', { name: /Araç sahibiyim/ }).count(), 0, 'no role question before the sign-up form')
    assert.equal((await dialog().locator('form button[type="submit"]').innerText()).trim(), 'Kayıt Ol', 'the sign-up form is sent with "Kayıt Ol"')
  }
  // A customer who signs in on the landing page leaves it for the service hub.
  const landsOnHub = () => page.waitForURL(origin + '/hizmet-sec')
  const closeModal = async () => {
    await dialog().getByRole('button', { name: 'Kapat' }).click()
    await page.waitForFunction(() => document.querySelector('[data-modal-card]') === null)
  }
  const otherTabSignIn = async () => {
    const other = await context.newPage()
    await other.goto(origin + '/')
    await other.evaluate(user => localStorage.setItem('th_user', JSON.stringify(user)), NEWER)
    await other.close()
  }
  const crash = () => page.getByText('Kritik Hata').count()
  const write = (name, data) => fs.writeFileSync(path.join(out, `auth-lifecycle-${width}-${name}.json`), JSON.stringify(data, null, 2))
  try {
    await page.goto(origin + '/')
    await openLogin()
    await dialog().waitFor()
    await page.getByRole('button', { name: 'Facebook ile devam et' }).waitFor()
    if (APPLE) await page.getByRole('button', { name: 'Apple ile devam et' }).waitFor()
    else assert.equal(await page.getByRole('button', { name: 'Apple ile devam et' }).count(), 0)
    assert.deepEqual(log.sdk, { google: 1, facebook: 1, apple: APPLE ? 1 : 0 }, 'each official SDK script requested once (served by stubs)')
    const results = []
    const failures = []
    const scenario = async (name, fn) => {
      try {
        await fn()
        results.push(name + ' PASS')
        console.log(width, 'PASS', name)
      } catch (error) {
        const message = String(error && error.message).split('\n')[0]
        failures.push({ name, message, stored: await storedUser().catch(() => null) })
        results.push(name + ' FAIL: ' + message)
        console.error(width, 'FAIL', name, String(error && error.message).split('\n').slice(0, 12).join('\n'))
        fs.writeFileSync(path.join(out, `auth-lifecycle-${width}-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
      }
      // Cleanup between scenarios: retire every gate this scenario may have left open (release held requests).
      finally { for (const g of gates.values()) retire(g) }
    }
    if (state.groups.includes('social')) {
      // ── S1 Apple: popup answer delayed past a modal close and a session change in another tab ───────────────
      if (APPLE) await scenario('S1 apple: delayed popup answer after close+other-tab login sends no social POST, keeps other session', async () => {
        await freshGuest()
        const socialBefore = log.social.length
        const strapiBefore = log.strapi.length
        await page.getByRole('button', { name: 'Apple ile devam et' }).click()
        await page.waitForFunction(() => window.__apple?.pending?.length === 1)
        const init = await page.evaluate(() => window.__apple.inits.at(-1))
        assert.equal(init.clientId, CLIENT_ID)
        assert.equal(init.redirectURI, REDIRECT_URI)
        await closeModal()
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        // The old popup now answers with a VALID state and token (what a late Apple popup would deliver).
        await page.evaluate(state => window.__apple.pending[0].resolve({ authorization: { code: 'auth-code-late', id_token: 'idt-late', state }, user: { name: { firstName: 'Ayşe', lastName: 'Yılmaz' } } }), init.state)
        await page.waitForTimeout(1500)
        const evidence = { socialPosts: log.social.length - socialBefore, strapiProviderCalls: log.strapi.slice(strapiBefore).filter(c => /-auth\//.test(c.path)).length, stored: await storedUser(), modalOpen: await dialog().count() }
        write('S1-apple', evidence)
        assert.equal(evidence.socialPosts, 0, 'S1: the stale Apple answer must not POST /api/auth/social (evidence ' + JSON.stringify(evidence) + ')')
        assert.equal(evidence.strapiProviderCalls, 0, 'S1: nothing reaches the provider endpoints')
        assert.equal(evidence.stored?.jwt, NEWER.jwt, 'S1: the other tab\'s session stays stored')
        assert.equal(evidence.stored?.id, NEWER.id)
        assert.equal(evidence.modalOpen, 0, 'S1: the modal stays closed')
        assert.equal(await page.getByText('Hoş Geldin').count(), 0)
      })
      // ── S2 Facebook: FB.login callback delayed past a modal close and a session change in another tab ─────────
      await scenario('S2 facebook: delayed FB callback after close+other-tab login sends no social POST, keeps other session', async () => {
        await freshGuest()
        const socialBefore = log.social.length
        const strapiBefore = log.strapi.length
        await page.getByRole('button', { name: 'Facebook ile devam et' }).click()
        await page.waitForFunction(() => window.__fb?.pending?.length === 1)
        const loginOpts = await page.evaluate(() => window.__fb.logins.at(-1))
        assert.equal(loginOpts.scope, 'public_profile,email')
        await closeModal()
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        // The old FB callback now fires with a valid access token.
        await page.evaluate(() => window.__fb.pending[0]({ authResponse: { accessToken: 'fb-late' } }))
        await page.waitForTimeout(1500)
        const evidence = { socialPosts: log.social.length - socialBefore, strapiProviderCalls: log.strapi.slice(strapiBefore).filter(c => /-auth\//.test(c.path)).length, stored: await storedUser(), modalOpen: await dialog().count() }
        write('S2-facebook', evidence)
        assert.equal(evidence.socialPosts, 0, 'S2: the stale Facebook callback must not POST /api/auth/social (evidence ' + JSON.stringify(evidence) + ')')
        assert.equal(evidence.strapiProviderCalls, 0, 'S2: nothing reaches the provider endpoints')
        assert.equal(evidence.stored?.jwt, NEWER.jwt, 'S2: the other tab\'s session stays stored')
        assert.equal(evidence.stored?.id, NEWER.id)
        assert.equal(evidence.modalOpen, 0, 'S2: the modal stays closed')
        assert.equal(await page.getByText('Hoş Geldin').count(), 0)
      })
      // ── S4/S5: close + callback in ONE task while the card is still mounted (AnimatePresence exit keeps the tree
      // alive and SocialLogin's `active` prop stays true until unmount, so its live/active guard is still open).
      // No other tab, no storage change: the only event is the user closing the modal before the SDK answers.
      const closeAndDeliver = async (provider) => {
        await freshGuest()
        const socialBefore = log.social.length
        const strapiBefore = log.strapi.length
        const button = page.getByRole('button', { name: provider === 'apple' ? 'Apple ile devam et' : 'Facebook ile devam et' })
        await button.click()
        await page.waitForFunction(p => (p === 'apple' ? window.__apple?.pending?.length : window.__fb?.pending?.length) === 1, provider)
        const init = provider === 'apple' ? await page.evaluate(() => window.__apple.inits.at(-1)) : null
        // Same task: click Kapat, then (card still connected) deliver the SDK answer.
        const delivered = await page.evaluate(p => {
          const card = document.querySelector('[data-modal-card]')
          const close = card && card.querySelector('button[aria-label="Kapat"]')
          if (!close) return { error: 'Kapat button not found' }
          close.click()
          const connectedAfterClick = card.isConnected
          const writesBefore = { th_user: window.__writes.th_user, th_auth: window.__writes.th_auth }
          if (p === 'apple') {
            const state = window.__apple.inits.at(-1).state
            window.__apple.pending[0].resolve({ authorization: { code: 'auth-code-exit', id_token: 'idt-exit', state }, user: { name: { firstName: 'Ayşe', lastName: 'Yılmaz' } } })
          } else {
            window.__fb.pending[0]({ authResponse: { accessToken: 'fb-exit' } })
          }
          return { connectedAfterClick, cardOpen: card.isConnected && getComputedStyle(card).display !== 'none', writesBefore }
        }, provider)
        return { socialBefore, strapiBefore, init, delivered }
      }
      if (APPLE) await scenario('S4 apple: close modal + deliver popup in same task while card mounted → no social POST, no session write, no login', async () => {
        const { socialBefore, strapiBefore, init, delivered } = await closeAndDeliver('apple')
        assert.equal(delivered.error, undefined, delivered.error)
        assert.equal(delivered.connectedAfterClick, true, 'S4 precondition: the card was still connected when the answer was delivered')
        await page.waitForTimeout(1500)
        const evidence = { connectedAfterClick: delivered.connectedAfterClick, socialPosts: log.social.length - socialBefore, strapiProviderCalls: log.strapi.slice(strapiBefore).filter(c => /-auth\//.test(c.path)).length, writes: await page.evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth })), stored: await storedUser(), modalOpen: await dialog().count(), welcome: await page.getByText('Hoş Geldin').count(), headerGuest: await page.getByRole('button', { name: /^Giriş( Yap)?$/ }).count() }
        write('S4-apple-exit-window', { ...evidence, initClientId: init?.clientId })
        assert.equal(evidence.socialPosts, 0, 'S4: the popup answer delivered during the exit window must not POST /api/auth/social (evidence ' + JSON.stringify(evidence) + ')')
        assert.equal(evidence.strapiProviderCalls, 0, 'S4: nothing reaches the provider endpoints')
        assert.equal(evidence.writes.th_user, 0, 'S4: th_user is never written (no session write)')
        assert.equal(evidence.writes.th_auth, 0, 'S4: no th-auth event (no login)')
        assert.equal(evidence.stored, null, 'S4: no session stored')
        assert.equal(evidence.welcome, 0, 'S4: no welcome screen')
        assert.ok(evidence.headerGuest > 0, 'S4: the header still offers the guest login (not logged in)')
      })
      await scenario('S5 facebook: close modal + deliver FB callback in same task while card mounted → no social POST, no session write, no login', async () => {
        const { socialBefore, strapiBefore, delivered } = await closeAndDeliver('facebook')
        assert.equal(delivered.error, undefined, delivered.error)
        assert.equal(delivered.connectedAfterClick, true, 'S5 precondition: the card was still connected when the callback fired')
        await page.waitForTimeout(1500)
        const evidence = { connectedAfterClick: delivered.connectedAfterClick, socialPosts: log.social.length - socialBefore, strapiProviderCalls: log.strapi.slice(strapiBefore).filter(c => /-auth\//.test(c.path)).length, writes: await page.evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth })), stored: await storedUser(), modalOpen: await dialog().count(), welcome: await page.getByText('Hoş Geldin').count(), headerGuest: await page.getByRole('button', { name: /^Giriş( Yap)?$/ }).count() }
        write('S5-facebook-exit-window', evidence)
        assert.equal(evidence.socialPosts, 0, 'S5: the FB callback delivered during the exit window must not POST /api/auth/social (evidence ' + JSON.stringify(evidence) + ')')
        assert.equal(evidence.strapiProviderCalls, 0, 'S5: nothing reaches the provider endpoints')
        assert.equal(evidence.writes.th_user, 0, 'S5: th_user is never written (no session write)')
        assert.equal(evidence.writes.th_auth, 0, 'S5: no th-auth event (no login)')
        assert.equal(evidence.stored, null, 'S5: no session stored')
        assert.equal(evidence.welcome, 0, 'S5: no welcome screen')
        assert.ok(evidence.headerGuest > 0, 'S5: the header still offers the guest login (not logged in)')
      })
      // ── S6 Google: the GIS callback registered at initialize() captures the generation at setup time
    // (SocialLogin.tsx:45). The modal stays open; a real second tab changes th_user (storage event →
    // LoginModal socialGen++). The old callback delivered afterwards must not POST; a fresh Google click
    // (current initialize → current callback) must succeed through ONE social POST + account verification.
      await scenario('S6 google: session change in another tab while modal open → old GIS callback no POST, session stays; fresh Google click logs in via one POST + account check', async () => {
        await freshGuest()
        const socialBefore = log.social.length
        const strapiBefore = log.strapi.length
        const googleButton = page.locator('#google-stub')
        await googleButton.waitFor()
        await page.waitForFunction(() => Array.isArray(window.__google?.inits) && window.__google.inits.length >= 1 && typeof window.__google.inits.at(-1).callback === 'function', null, { timeout: 9000 })
        await googleButton.click()
        await page.waitForFunction(() => window.__google?.pending?.length === 1)
        const initAtSetup = await page.evaluate(() => window.__google.inits.length)
        // Real second tab: th_user changes while THIS modal stays open (no close, no navigation).
        const other = await context.newPage()
        await other.goto(origin + '/')
        await other.evaluate(user => localStorage.setItem('th_user', JSON.stringify(user)), NEWER)
        await other.close()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        assert.equal(await dialog().count(), 1, 'S6 precondition: the modal is still open after the session change')
        // The old callback (generation captured before the storage event) now delivers a credential.
        await page.evaluate(() => window.__google.pending[0]({ credential: 'g-stale-1' }))
        await page.waitForTimeout(1500)
        const staleEvidence = { initAtSetup, initsNow: await page.evaluate(() => window.__google.inits.length), socialPosts: log.social.length - socialBefore, stalePosts: log.social.filter(c => c.body?.idToken === 'g-stale-1').length, stored: await storedUser(), modalOpen: await dialog().count(), welcome: await page.getByText('Hoş Geldin').count() }
        write('S6-google-stale-callback', staleEvidence)
        assert.equal(staleEvidence.stalePosts, 0, 'S6: the old GIS callback must not POST /api/auth/social (evidence ' + JSON.stringify(staleEvidence) + ')')
        assert.equal(staleEvidence.socialPosts, 0, 'S6: no social POST at all from the stale callback')
        assert.equal(staleEvidence.stored?.jwt, NEWER.jwt, 'S6: the other tab\'s session stays stored')
        assert.equal(staleEvidence.stored?.id, NEWER.id)
        assert.equal(staleEvidence.welcome, 0)
        // Fresh attempt: the current initialize()'s callback with a valid credential → exactly one POST, the
        // proxy session is verified through users/me (api('account')) and the stored session switches to it.
        const socialBeforeFresh = log.social.length
        const strapiBeforeFresh = log.strapi.length
        const writesBeforeFresh = await page.evaluate(() => window.__writes.th_user)
        // Hold the account verification answer for the NEW session JWT until the probe releases it.
        accountGate.hold = GOOGLE_USER.jwt
        await googleButton.click()
        await page.waitForFunction(n => window.__google?.pending?.length === n, 2)
        const currentInit = await page.evaluate(() => window.__google.inits.at(-1))
        assert.match(currentInit.client_id, /\.apps\.googleusercontent\.com$/, 'a Google initialize() is in place for the fresh attempt')
        await page.evaluate(() => window.__google.pending[1]({ credential: 'g-fresh-1' }))
        // The account answer is now held at the gate: the page cannot have verified the account yet.
        for (let i = 0; i < 60 && accountGate.held.length === 0; i++) await page.waitForTimeout(100)
        assert.equal(accountGate.held.length, 1, 'S6: the account check (/api/mobil?path=account) with the NEW JWT was requested and is held')
        assert.equal(accountGate.held[0].auth, 'Bearer ' + GOOGLE_USER.jwt)
        assert.equal(accountGate.held[0].status, 200, 'the real proxy answered the account check (mock users/me echoes the id for this JWT)')
        await page.waitForTimeout(600)
        const whileHeld = { stored: await storedUser(), writes: await page.evaluate(() => window.__writes.th_user), welcome: await page.getByText('Hoş Geldin').count() }
        assert.equal(whileHeld.stored?.jwt, NEWER.jwt, 'S6: while the account answer is held, th_user is still the other tab\'s session')
        assert.equal(whileHeld.writes, writesBeforeFresh, 'S6: no session write while the account answer is held')
        // Release: resolveLogin completes, finishLogin writes exactly one session and it is the verified one.
        accountGate.release()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, GOOGLE_USER.jwt)
        await landsOnHub()
        await page.waitForTimeout(600)
        accountGate.hold = null
        const freshPosts = log.social.slice(socialBeforeFresh)
        const meChecks = log.strapi.slice(strapiBeforeFresh).filter(c => c.path.startsWith('/api/users/me') && c.auth === 'Bearer ' + GOOGLE_USER.jwt)
        const writes = await evaluate(() => window.__writes.th_user)
        const freshEvidence = { socialPosts: freshPosts.length, freshBodies: freshPosts.map(c => c.body), held: accountGate.held, released: accountGate.released, whileHeld, meChecksWithJwt: meChecks.length, writesBefore: writesBeforeFresh, writesAfter: writes, stored: await storedUser() }
        write('S6-google-fresh-login', freshEvidence)
        assert.equal(freshEvidence.socialPosts, 1, 'S6: the fresh Google credential is sent exactly once')
        assert.deepEqual(freshPosts[0]?.body, { provider: 'google', idToken: 'g-fresh-1' })
        assert.equal(accountGate.released, 1)
        assert.ok(meChecks.length >= 1, 'S6: the returned session is verified through account → users/me with its own JWT (signed-in widgets may add more calls)')
        assert.equal(writes - writesBeforeFresh, 1, 'S6: exactly one session write after the account answer was released (evidence ' + JSON.stringify(freshEvidence) + ')')
        assert.deepEqual(freshEvidence.stored, { id: GOOGLE_USER.id, jwt: GOOGLE_USER.jwt, username: GOOGLE_USER.username, name: GOOGLE_USER.name }, 'S6: the stored user is exactly the proxy answer (user fields + jwt)')
      })
    }
    if (state.groups.includes('signup')) {
      // ── S3 standard signup: OTP → /api/auth/register 429 {error:{code,message}} shown as text, no React crash ────
      await scenario('S3 signup: register 429 object error is shown as text without React crash', async () => {
        await freshGuest()
        await openSignup()
        const form = dialog()
        await form.locator('input[autocomplete="given-name"]').fill('Ayşe')
        await form.locator('input[autocomplete="family-name"]').fill('Yılmaz')
        await form.locator('input[autocomplete="username"]').fill('ayse_y')
        await form.locator('input[autocomplete="tel-national"]').fill('5321234567')
        await form.locator('input[type="date"]').fill('1990-05-15')
        await form.locator('input[autocomplete="new-password"]').nth(0).fill('GizliSifre123')
        await form.locator('input[autocomplete="new-password"]').nth(1).fill('GizliSifre123')
        await form.getByRole('checkbox').nth(0).check()
        await form.getByRole('checkbox').nth(1).check()
        const otp = page.waitForResponse(r => r.url().includes('/api/auth/otp/send'), { timeout: 9000 })
        await form.locator('form button[type="submit"]').click()
        assert.equal((await otp).status(), 200, 'the SMS code request succeeds')
        await form.getByLabel('Doğrulama kodu').waitFor()
        await form.getByLabel('Doğrulama kodu').fill('123456')
        registerAnswer = { status: 429, body: RATE_LIMIT_BODY }
        const register = page.waitForResponse(r => r.url().includes('/api/auth/register'), { timeout: 9000 })
        await form.getByRole('button', { name: 'Doğrula', exact: true }).click()
        const response = await register
        const body = await response.json().catch(() => null)
        await page.waitForTimeout(1500)
        const alert = form.getByRole('alert').first()
        const alertText = (await alert.count()) ? await alert.innerText().catch(() => '') : null
        const reactErrors = consoleErrors.filter(t => /React error/.test(t))
        const evidence = { status: response.status(), body, registerCalls: log.register.length, alertText, crashed: await crash(), reactErrors, stored: await storedUser() }
        write('S3-signup', evidence)
        assert.equal(response.status(), 429)
        assert.deepEqual(body, RATE_LIMIT_BODY)
        assert.equal(log.register.length, 1, 'one register request')
        assert.equal(evidence.crashed, 0, 'S3: the 429 object error must not crash the page; evidence ' + JSON.stringify(evidence))
        assert.deepEqual(reactErrors, [], 'S3: no React render error; evidence ' + JSON.stringify(evidence))
        assert.ok(alertText && alertText.includes(RATE_LIMIT_BODY.error.message), 'S3: the rate-limit message is shown as text; evidence ' + JSON.stringify(evidence))
        assert.equal(evidence.stored, null, 'S3: no session stored for a refused registration')
      })
    }
    if (state.groups.includes('phone')) {
      const smsFromBrowser = from => log.authRequests.slice(from).filter(r => r.path.startsWith('/api/auth/otp/send')).length
      const smsAtStrapi = from => log.strapi.slice(from).filter(c => c.path.startsWith('/api/otp/send')).length
      const phoneInput = () => dialog().locator('input[autocomplete="tel-national"]')
      const fillRest = async form => {
        await form.locator('input[autocomplete="given-name"]').fill('Ayşe')
        await form.locator('input[autocomplete="family-name"]').fill('Yılmaz')
        await form.locator('input[autocomplete="username"]').fill(SIGNUP.username)
        await form.locator('input[type="date"]').fill('1990-05-15')
        await form.locator('input[autocomplete="new-password"]').nth(0).fill('GizliSifre123')
        await form.locator('input[autocomplete="new-password"]').nth(1).fill('GizliSifre123')
        await form.getByRole('checkbox').nth(0).check()
        await form.getByRole('checkbox').nth(1).check()
      }
      // ── P1 registered number: warned while typing and again on submit; the SMS endpoint is never requested ─────
      await scenario('P1 signup: a registered number is reported while typing and on submit, with no SMS request', async () => {
        await freshGuest()
        await openSignup()
        const form = dialog()
        const from = log.authRequests.length, strapiFrom = log.strapi.length
        await phoneInput().fill(REGISTERED_PHONE)
        const hint = form.getByText(PHONE_TAKEN, { exact: true }).first()
        await hint.waitFor()
        // The warning is tied to the input: the field is invalid and described by the warning's own id, with the error border.
        const describedText = await phoneInput().evaluate(el => { const id = el.getAttribute('aria-describedby'); return id ? (document.getElementById(id)?.textContent ?? '').trim() : null })
        const typed = {
          shown: (await hint.innerText()).trim(), ariaInvalid: await phoneInput().getAttribute('aria-invalid'), describedBy: await phoneInput().getAttribute('aria-describedby'), describedText,
          errorBorder: await phoneInput().evaluate(el => el.classList.contains('border-red-500/60')), alertRole: await hint.getAttribute('role'),
          requests: log.authRequests.slice(from), smsFromBrowser: smsFromBrowser(from), smsAtStrapi: smsAtStrapi(strapiFrom),
        }
        assert.equal(typed.smsFromBrowser + typed.smsAtStrapi, 0, 'P1: typing the number sends no SMS')
        assert.ok(typed.requests.some(r => r.path === '/api/auth/availability?type=phone&value=' + REGISTERED_PHONE), 'P1: the number is asked through the availability proxy; evidence ' + JSON.stringify(typed))
        assert.equal(typed.ariaInvalid, 'true', 'P1: the phone field is aria-invalid while the warning is shown')
        assert.ok(typed.describedBy && typed.describedBy.startsWith('register-phone-error'), 'P1: the phone field is aria-describedby the warning; evidence ' + JSON.stringify(typed))
        assert.equal(typed.describedText, PHONE_TAKEN, 'P1: the described element is the warning text itself')
        assert.equal(typed.errorBorder, true, 'P1: the phone field carries the error border class')
        assert.equal(typed.alertRole, 'alert', 'P1: the warning under the field is announced (role=alert)')
        await fillRest(form)
        await form.locator('form button[type="submit"]').click()
        await form.getByRole('alert').filter({ hasText: PHONE_TAKEN }).first().waitFor()
        // Long enough for a late SMS request to show up (the availability answer is already in).
        await page.waitForTimeout(1500)
        fs.writeFileSync(path.join(out, `auth-lifecycle-${width}-P1-registered-phone.png`), await page.screenshot({ fullPage: true }))
        const submit = form.locator('form button[type="submit"]')
        const evidence = {
          typed, alert: (await form.getByRole('alert').filter({ hasText: PHONE_TAKEN }).first().innerText()).trim(),
          requests: log.authRequests.slice(from), strapi: log.strapi.slice(strapiFrom).filter(c => /^\/api\/(auth\/check-|otp\/)/.test(c.path)).map(c => c.method + ' ' + c.path),
          smsFromBrowser: smsFromBrowser(from), smsAtStrapi: smsAtStrapi(strapiFrom), otpInput: await form.getByLabel('Doğrulama kodu').count(),
          submitEnabled: await submit.isEnabled(), stored: await storedUser(), crashed: await crash(),
        }
        write('P1-registered-phone', evidence)
        assert.equal(evidence.smsFromBrowser, 0, 'P1: the browser never requests /api/auth/otp/send for a registered number; evidence ' + JSON.stringify(evidence))
        assert.equal(evidence.smsAtStrapi, 0, 'P1: no SMS request reaches Strapi')
        assert.equal(evidence.alert, PHONE_TAKEN, 'P1: the Turkish warning is shown on submit')
        assert.equal(evidence.otpInput, 0, 'P1: the OTP step does not open')
        assert.equal(evidence.submitEnabled, true, 'P1: the form stays usable (the number can be corrected)')
        assert.equal(evidence.stored, null, 'P1: no session')
        assert.equal(evidence.crashed, 0, 'P1: no crash')
        // Correcting the number clears the warning under the field (the form-level alert of the refused submit stays, as after any refused submit).
        await phoneInput().fill('5321234567')
        await page.waitForTimeout(1200)
        assert.equal(await phoneInput().locator('xpath=../..').getByText(PHONE_TAKEN, { exact: true }).count(), 0, 'P1: the warning under the field is gone for another number')
        assert.equal(await phoneInput().getAttribute('aria-invalid'), null, 'P1: aria-invalid is gone for another number')
        assert.equal(await phoneInput().getAttribute('aria-describedby'), null, 'P1: aria-describedby is gone for another number')
        assert.equal(await phoneInput().evaluate(el => el.classList.contains('border-red-500/60')), false, 'P1: the error border is gone for another number')
      })
      // ── P2 unregistered number: the flow completes through the real register route, with no server key ─────────
      await scenario('P2 signup: an unregistered number gets one SMS and the registration completes', async () => {
        await freshGuest()
        await openSignup()
        const form = dialog()
        const from = log.authRequests.length, strapiFrom = log.strapi.length
        await phoneInput().fill('5321234567')
        await fillRest(form)
        const otp = page.waitForResponse(r => r.url().includes('/api/auth/otp/send'), { timeout: 9000 })
        await form.locator('form button[type="submit"]').click()
        assert.equal((await otp).status(), 200, 'P2: the SMS code request succeeds')
        await form.getByLabel('Doğrulama kodu').waitFor()
        await form.getByLabel('Doğrulama kodu').fill('123456')
        const register = page.waitForResponse(r => r.url().includes('/api/auth/register'), { timeout: 9000 })
        await form.getByRole('button', { name: 'Doğrula', exact: true }).click()
        const response = await register
        const body = await response.json().catch(() => null)
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, SIGNUP.jwt)
        const flow = log.strapi.slice(strapiFrom).filter(c => /^\/api\/(auth\/(check-|local\/register)|otp\/|users\/30$)/.test(c.path))
        const evidence = {
          status: response.status(), success: body?.success, smsFromBrowser: smsFromBrowser(from), smsAtStrapi: smsAtStrapi(strapiFrom),
          browser: log.authRequests.slice(from).map(r => r.method + ' ' + r.path),
          strapi: flow.map(c => c.method + ' ' + c.path + (c.auth ? ' [own JWT: ' + (c.auth === 'Bearer ' + SIGNUP.jwt) + ']' : '')),
          registerBody: { phone: flow.find(c => c.path === '/api/auth/local/register')?.body?.phone, receipt: flow.find(c => c.path === '/api/auth/local/register')?.body?.phone_verification_token },
          stored: await storedUser(), crashed: await crash(),
        }
        write('P2-unregistered-phone', evidence)
        assert.equal(evidence.status, 200, 'P2: the register route answers 200; evidence ' + JSON.stringify(evidence))
        assert.equal(evidence.success, true)
        assert.equal(evidence.smsFromBrowser, 1, 'P2: exactly one SMS request from the browser')
        assert.equal(evidence.smsAtStrapi, 1, 'P2: exactly one SMS request at Strapi')
        const order = flow.map(c => c.path)
        assert.ok(order.indexOf('/api/otp/send') > order.indexOf('/api/auth/check-phone'), 'P2: the number is checked before the SMS')
        // Up to the profile write, which is the last call of the registration; later calls belong to the signed-in page.
        assert.deepEqual(order.slice(order.indexOf('/api/otp/verify'), order.indexOf('/api/users/30') + 1), ['/api/otp/verify', '/api/auth/local/register', '/api/users/30'], 'P2: code, then register, then the profile')
        assert.deepEqual(flow.filter(c => c.auth).map(c => [c.path, c.auth]), [['/api/users/30', 'Bearer ' + SIGNUP.jwt]], 'P2: no server key; the only bearer is the new user\'s own JWT')
        assert.deepEqual(evidence.registerBody, { phone: '5321234567', receipt: 'makbuz-1' })
        assert.equal(evidence.stored?.id, SIGNUP.id, 'P2: the new session is stored')
        assert.equal(evidence.crashed, 0, 'P2: no crash')
      })
      // ── P3 fail-closed: the public check cannot answer (Strapi 502): no SMS, a clear message; the route itself 503 before the code ──
      await scenario('P3 signup: the phone check cannot answer: no SMS, a clear message, and /api/auth/register answers 503 without spending a code', async () => {
        await freshGuest()
        state.http.checkPhoneDown = true
        try {
          await openSignup()
          const form = dialog()
          const from = log.authRequests.length, strapiFrom = log.strapi.length, httpFrom = log.authHttp.length
          await phoneInput().fill('5321234567')
          await fillRest(form)
          const alert = form.getByRole('alert').filter({ hasText: CHECK_UNREACHABLE }).first()
          await form.locator('form button[type="submit"]').click()
          await alert.waitFor()
          await page.waitForTimeout(1500)
          // The route alone, with a valid form and a code: refused before the code is verified.
          const direct = await evaluate(async phone => {
            const r = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
              firstName: 'Ayşe', lastName: 'Yılmaz', username: 'ayse_y', email: '', phone, password: 'gizli-parola', passwordRepeat: 'gizli-parola', birthDate: '1990-05-15', code: '123456', consents: { terms: true, kvkk: true } }) })
            return { status: r.status, body: await r.json().catch(() => null) }
          }, '5321234567')
          fs.writeFileSync(path.join(out, `auth-lifecycle-${width}-P3-check-unreachable.png`), await page.screenshot({ fullPage: true }))
          const strapi = log.strapi.slice(strapiFrom).map(c => c.method + ' ' + c.path)
          const evidence = {
            alert: (await alert.innerText()).trim(), direct, browser: log.authRequests.slice(from).map(r => r.method + ' ' + r.path), strapi,
            sms: strapi.filter(x => x.endsWith('/api/otp/send')).length, verifies: strapi.filter(x => x.endsWith('/api/otp/verify')).length,
            registers: strapi.filter(x => x.endsWith('/api/auth/local/register')).length,
            otpInput: await form.getByLabel('Doğrulama kodu').count(), submitEnabled: await form.locator('form button[type="submit"]').isEnabled(),
            stored: await storedUser(), crashed: await crash(),
          }
          write('P3-check-unreachable', evidence)
          // The two answers this scenario causes on purpose (availability 502, register 503) are not leaks.
          log.authHttp.slice(httpFrom).forEach(r => { if ((r.path === '/api/auth/availability' && r.status === 502) || (r.path === '/api/auth/register' && r.status === 503)) r.expected = true })
          assert.equal(evidence.sms, 0, 'P3: no SMS request reaches Strapi; evidence ' + JSON.stringify(evidence))
          assert.ok(strapi.some(x => x.endsWith('/api/auth/check-phone')), 'P3: the number was asked')
          assert.equal(evidence.alert, CHECK_UNREACHABLE, 'P3: the form says the registration cannot be verified now')
          assert.equal(evidence.otpInput, 0, 'P3: the OTP step does not open')
          assert.equal(evidence.submitEnabled, true, 'P3: the form stays usable for a retry')
          assert.equal(evidence.stored, null, 'P3: no session')
          assert.equal(evidence.crashed, 0, 'P3: no crash')
          assert.deepEqual([evidence.direct.status, evidence.direct.body], [503, { success: false, error: CHECK_UNREACHABLE }], 'P3: the route answers 503')
          assert.equal(evidence.verifies, 0, 'P3: no code is verified at Strapi')
          assert.equal(evidence.registers, 0, 'P3: no account is asked for')
        } finally { state.http.checkPhoneDown = false }
      })
    }
    if (state.groups.includes('stale') || state.groups.includes('edits') || state.groups.includes('reopen')) {
      const waitHeld = async gate => {
        for (let i = 0; i < 60 && gate.held.length === 0; i++) await page.waitForTimeout(100)
        assert.equal(gate.held.length, 1, 'request reached the gate and is held (' + gate.pattern + '); last /api/auth traffic: ' + JSON.stringify(log.authHttp.slice(-6)))
      }
      const otpSends = () => log.strapi.filter(c => c.path.startsWith('/api/otp/send')).length
      const writes = () => page.evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth }))
      // The real controls: the login form's submit button and the owner signup form's submit button.
      // The modal holds one form at a time; its submit button is the real control (login: "Giriş Yap", owner
      // signup: "Kayıt Ol", OTP step: type=button "Doğrula"). Clicking it runs React's onSubmit.
      const submitButton = () => dialog().locator('form button[type="submit"]')
      const loginSubmit = submitButton
      const submitOwnerForm = () => submitButton().click()
      const ownerForm = async () => {
        await openSignup()
        const form = dialog()
        await form.locator('input[autocomplete="given-name"]').fill('Ayşe')
        await form.locator('input[autocomplete="family-name"]').fill('Yılmaz')
        await form.locator('input[autocomplete="username"]').fill('ayse_y')
        await form.locator('input[autocomplete="tel-national"]').fill('5321234567')
        await form.locator('input[type="date"]').fill('1990-05-15')
        await form.locator('input[autocomplete="new-password"]').nth(0).fill('GizliSifre123')
        await form.locator('input[autocomplete="new-password"]').nth(1).fill('GizliSifre123')
        await form.getByRole('checkbox').nth(0).check()
        await form.getByRole('checkbox').nth(1).check()
        return form
      }
      const afterRelease = async (tag, gate, { expectOtpStep = false } = {}) => {
        // While the answer is held the page is still waiting: nothing written, other tab's session intact.
        const whileHeld = { stored: await storedUser(), writes: await writes() }
        assert.equal(whileHeld.stored?.jwt, NEWER.jwt, tag + ': while held, th_user is the other tab\'s session')
        assert.equal(whileHeld.writes.th_user, 0, tag + ': no session write while held')
        gate.release()
        await page.waitForTimeout(1500)
        gate.done = true
        const action = submitButton()
        const unlocked = { actionEnabled: await action.isEnabled().catch(() => null), actionCount: await action.count(), otpButton: await dialog().getByRole('button', { name: 'Doğrula', exact: true }).count(), otpInput: await dialog().getByLabel('Doğrulama kodu').count(), modalOpen: await dialog().count() }
        const evidence = { whileHeld, held: gate.held, released: gate.released, after: { stored: await storedUser(), writes: await writes(), ...unlocked }, otpSends: otpSends(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)), authHttp: log.authHttp.slice(-8) }
        write(tag, evidence)
        assert.equal(evidence.after.stored?.jwt, NEWER.jwt, tag + ': after release th_user is still the other tab\'s session (no stale write); evidence ' + JSON.stringify(evidence))
        assert.equal(evidence.after.writes.th_user, 0, tag + ': no th_user write after release')
        assert.equal(evidence.after.writes.th_auth, 0, tag + ': no th-auth event after release')
        assert.equal(evidence.crashed, 0, tag + ': no crash after release')
        assert.deepEqual(evidence.reactErrors, [], tag + ': no React render error after release')
        // Unlocked form or reset: either the modal closed (reset) or the form's own action button is enabled
        // again (never stuck disabled): login submit for T1, "Kayıt Ol" for the signup flows.
        assert.ok(unlocked.modalOpen === 0 || (unlocked.actionCount >= 1 && unlocked.actionEnabled === true), tag + ': after the stale answer the form must be unlocked (its submit button enabled) or the modal reset (closed); evidence ' + JSON.stringify(evidence))
        if (expectOtpStep) {
          assert.equal(unlocked.otpButton, 0, tag + ': the stale username check must not open the OTP step (no Doğrula button)')
          assert.equal(unlocked.otpInput, 0, tag + ': the stale username check must not render the OTP input')
        }
        return evidence
      }
      // OTP-step indicators shared by the edit scenarios (exact button, labelled input, shown phone).
      const otpState = async () => {
        const input = dialog().getByLabel('Doğrulama kodu')
        const shown = await dialog().getByText(/numarasına gönderilen/).innerText().catch(() => '')
        return { input: await input.count(), verify: await dialog().getByRole('button', { name: 'Doğrula', exact: true }).count(), shownPhone: shown.replace(/\s+/g, ' ').slice(0, 80) }
      }
      if (state.groups.includes('stale')) {
      // T1 password login: /api/auth/login held → other tab signs in → release ⇒ no stale session write, form unlocked.
      await scenario('T1 login: /api/auth/login answer arrives after another tab changed th_user → no stale session write, form unlocked, no crash', async () => {
        await freshGuest()
        const gate = hold('/api/auth/login', { reply: { status: 200, body: { success: true, jwt: 'jwt-password', user: { id: 60, username: 'ayse', name: 'Ayşe' } } } })
        const dialog_ = dialog()
        await dialog_.locator('input[autocomplete="username"]').fill('ayse')
        await dialog_.locator('input[autocomplete="current-password"]').fill('GizliSifre123')
        await loginSubmit().click()
        await waitHeld(gate)
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        const evidence = await afterRelease('T1-login-stale', gate)
        assert.equal(evidence.otpSends, 0)
      })
      // T2a username availability OK: held → other tab signs in → release ⇒ no SMS, no OTP step, no write, unlocked.
      await scenario('T2a signup: username availability (success) arrives after another tab changed th_user → no SMS, no OTP step, no write, unlocked', async () => {
        await freshGuest()
        const gate = hold('/api/auth/availability?type=username', { reply: { status: 200, body: { available: true, format_valid: true } } })
        const form = await ownerForm()
        const sendsBefore = otpSends()
        // The signup form's own submission (no debounce: the username check is fetched inside the submit handler).
        await submitOwnerForm()
        await waitHeld(gate)
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        const evidence = await afterRelease('T2a-signup-availability-ok-stale', gate, { expectOtpStep: true })
        assert.equal(evidence.otpSends, sendsBefore, 'T2a: no SMS is sent after a stale availability answer')
      })
      // T2b username availability NETWORK FAILURE + session change meanwhile ⇒ the SMS must not be sent either
      // (LoginModal.tsx:378-388: a failed check falls through to sendOtp() without a stale check).
      await scenario('T2b signup: username availability network failure, another tab changed th_user meanwhile → no SMS after the stale availability, no write, unlocked', async () => {
        await freshGuest()
        const gate = hold('/api/auth/availability?type=username', { abort: true })
        const form = await ownerForm()
        const sendsBefore = otpSends()
        await submitOwnerForm()
        await waitHeld(gate)
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        // Release the network failure only now: it arrives after the session change (the stale window).
        gate.release()
        await page.waitForTimeout(1500)
        gate.done = true
        const action = submitButton()
        const unlocked = { actionEnabled: await action.isEnabled().catch(() => null), actionCount: await action.count(), otpButton: await dialog().getByRole('button', { name: 'Doğrula', exact: true }).count(), otpInput: await dialog().getByLabel('Doğrulama kodu').count(), modalOpen: await dialog().count() }
        const evidence = { held: gate.held, released: gate.released, after: { stored: await storedUser(), writes: await writes(), ...unlocked }, otpSends: otpSends(), otpSendsBefore: sendsBefore, crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)), authHttp: log.authHttp.slice(-8) }
        write('T2b-signup-availability-network-failure-stale', evidence)
        assert.equal(evidence.otpSends, sendsBefore, 'T2b: no SMS is sent after a stale (failed) availability check; evidence ' + JSON.stringify(evidence))
        assert.equal(unlocked.otpInput, 0, 'T2b: the stale (failed) availability check must not render the OTP input')
        assert.equal(unlocked.otpButton, 0, 'T2b: no Doğrula button for the stale flow')
        assert.equal(evidence.after.stored?.jwt, NEWER.jwt, 'T2b: th_user is still the other tab\'s session')
        assert.equal(evidence.after.writes.th_user, 0, 'T2b: no th_user write')
        assert.equal(evidence.crashed, 0, 'T2b: no crash')
        assert.deepEqual(evidence.reactErrors, [], 'T2b: no React render error')
        assert.ok(unlocked.modalOpen === 0 || (unlocked.actionCount >= 1 && unlocked.actionEnabled === true), 'T2b: the form must be unlocked or the modal reset; evidence ' + JSON.stringify(evidence))
      })
      // T4 pending OTP send: the SMS request is held → other tab signs in → release ⇒ the OTP step must not open,
      // nothing written, no further SMS, form unlocked (LoginModal.tsx:388-391 stale() after sendOtp()).
      await scenario('T4 signup: pending /api/auth/otp/send across another tab changing th_user → no OTP step, no write, no extra SMS, unlocked', async () => {
        await freshGuest()
        const gate = hold('/api/auth/otp/send', { reply: { status: 200, body: { success: true, message: 'Doğrulama kodu SMS ile gönderildi.' } } })
        const form = await ownerForm()
        const sendsBefore = otpSends()
        await submitOwnerForm()
        await waitHeld(gate)
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        const whileHeld = { stored: await storedUser(), writes: await writes() }
        assert.equal(whileHeld.stored?.jwt, NEWER.jwt, 'T4: while held, th_user is the other tab\'s session')
        assert.equal(whileHeld.writes.th_user, 0, 'T4: no session write while held')
        gate.release()
        await page.waitForTimeout(1500)
        gate.done = true
        const action = submitButton()
        const unlocked = { actionEnabled: await action.isEnabled().catch(() => null), actionCount: await action.count(), otpButton: await dialog().getByRole('button', { name: 'Doğrula', exact: true }).count(), otpInput: await dialog().getByLabel('Doğrulama kodu').count(), otpInput: await dialog().getByLabel('Doğrulama kodu').count(), modalOpen: await dialog().count() }
        const evidence = { whileHeld, held: gate.held, released: gate.released, after: { stored: await storedUser(), writes: await writes(), ...unlocked }, otpSendsBefore: sendsBefore, otpSendsAfter: otpSends(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)), authHttp: log.authHttp.slice(-8) }
        write('T4-signup-pending-otp-send-stale', evidence)
        assert.equal(unlocked.otpInput, 0, 'T4: the stale SMS answer must not open the OTP step; evidence ' + JSON.stringify(evidence))
        assert.equal(unlocked.otpButton, 0, 'T4: no verify button for the stale flow')
        assert.ok(evidence.otpSendsAfter <= sendsBefore + 1, 'T4: no extra SMS after the stale answer (only the held one reached the mock)')
        assert.equal(evidence.after.stored?.jwt, NEWER.jwt, 'T4: th_user is still the other tab\'s session')
        assert.equal(evidence.after.writes.th_user, 0, 'T4: no th_user write')
        assert.equal(evidence.crashed, 0, 'T4: no crash')
        assert.deepEqual(evidence.reactErrors, [], 'T4: no React render error')
        assert.ok(unlocked.modalOpen === 0 || (unlocked.actionCount >= 1 && unlocked.actionEnabled === true), 'T4: the form must be unlocked or the modal reset; evidence ' + JSON.stringify(evidence))
      })
      // T3 register verify: OTP step, /api/auth/register held → other tab signs in → release ⇒ no stale write, unlocked.
      await scenario('T3 signup: /api/auth/register answer arrives after another tab changed th_user → no stale session write, unlocked, no crash', async () => {
        await freshGuest()
        registerAnswer = { status: 200, body: { success: true, jwt: 'jwt-signup', user: { id: 30, username: 'yeni', name: 'Yeni', firstName: 'Yeni' } } }
        const form = await ownerForm()
        const otp = page.waitForResponse(r => r.url().includes('/api/auth/otp/send'), { timeout: 9000 })
        await submitOwnerForm()
        await otp
        await form.getByLabel('Doğrulama kodu').waitFor()
        await form.getByLabel('Doğrulama kodu').fill('123456')
        const gate = hold('/api/auth/register', { reply: { status: 200, body: { success: true, jwt: 'jwt-signup', user: { id: 30, username: 'yeni', name: 'Yeni', firstName: 'Yeni' } } } })
        const verify = dialog().getByRole('button', { name: 'Doğrula', exact: true })
        assert.equal(await verify.count(), 1, 'T3 precondition: the OTP step with its Doğrula button is shown')
        await verify.click()
        await waitHeld(gate)
        await otherTabSignIn()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, NEWER.jwt)
        await page.waitForTimeout(600)
        const whileHeld = { stored: await storedUser(), writes: await writes(), verifyEnabled: await verify.isEnabled().catch(() => null) }
        assert.equal(whileHeld.stored?.jwt, NEWER.jwt, 'T3: while held, th_user is the other tab\'s session')
        assert.equal(whileHeld.writes.th_user, 0, 'T3: no session write while held')
        gate.release()
        await page.waitForTimeout(1500)
        gate.done = true
        const unlocked = { verifyEnabled: await verify.isEnabled().catch(() => null), verifyCount: await verify.count(), modalOpen: await dialog().count(), welcome: await page.getByText('Hoş Geldin').count() }
        const evidence = { whileHeld, held: gate.held, released: gate.released, after: { stored: await storedUser(), writes: await writes(), ...unlocked }, crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)), authHttp: log.authHttp.slice(-8) }
        write('T3-signup-register-stale', evidence)
        assert.equal(evidence.after.stored?.jwt, NEWER.jwt, 'T3: after release th_user is still the other tab\'s session; evidence ' + JSON.stringify(evidence))
        assert.equal(evidence.after.writes.th_user, 0, 'T3: no th_user write after release')
        assert.equal(evidence.after.welcome, 0, 'T3: no welcome screen for the stale registration')
        assert.equal(evidence.crashed, 0, 'T3: no crash')
        assert.deepEqual(evidence.reactErrors, [], 'T3: no React render error')
        assert.ok(unlocked.modalOpen === 0 || unlocked.verifyCount === 0 || unlocked.verifyEnabled === true, 'T3: the OTP form must be unlocked, reset or closed; evidence ' + JSON.stringify(evidence))
      })
      }
      if (state.groups.includes('edits')) {
        // E1 phone edited while the username check is held: the user changed the number after pressing submit.
        // Expected: on release no SMS for the OLD number reaches Strapi, and the OTP step (if any) is not for the
        // old number; nothing written; no crash.
        await scenario('E1 signup: phone edited during held username check → no SMS for the old number on release, OTP never shows the old number', async () => {
          await freshGuest()
          const gate = hold('/api/auth/availability?type=username', { reply: { status: 200, body: { available: true, format_valid: true } } })
          const form = await ownerForm()
          const sendsBefore = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).length
          await submitOwnerForm()
          await waitHeld(gate)
          const phoneInput = dialog().locator('input[autocomplete="tel-national"]')
          const editableWhileLoading = await phoneInput.isEnabled()
          await phoneInput.fill('5421112233').catch(() => null)
          const editedTo = await phoneInput.inputValue().catch(() => null)
          gate.release()
          await page.waitForTimeout(1500)
          gate.done = true
          const smsBodies = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).slice(sendsBefore).map(c => c.body)
          const otp = await otpState()
          const evidence = { editableWhileLoading, editedTo, smsBodies, otp, stored: await storedUser(), writes: await writes(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)) }
          write('E1-phone-edit-during-held-username-check', evidence)
          assert.equal(evidence.crashed, 0, 'E1: no crash')
          assert.deepEqual(evidence.reactErrors, [], 'E1: no React render error')
          assert.equal(evidence.writes.th_user, 0, 'E1: no session write')
          assert.equal(smsBodies.length, 0, 'E1: no SMS is sent from the stale submit after the phone changed (evidence ' + JSON.stringify(evidence) + ')')
          assert.equal(otp.input, 0, 'E1: the OTP step must not open from the stale submit')
          assert.equal(otp.verify, 0, 'E1: no Doğrula button')
        })
        // E2 switched to the login tab while the username check is held (switchTab resets loading but bumps no
        // attempt): on release no SMS, no OTP step, login form stays, nothing written.
        await scenario('E2 signup: switch to login during held username check → no SMS / no OTP on release, login tab stays', async () => {
          await freshGuest()
          const gate = hold('/api/auth/availability?type=username', { reply: { status: 200, body: { available: true, format_valid: true } } })
          await ownerForm()
          const sendsBefore = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).length
          await submitOwnerForm()
          await waitHeld(gate)
        // Two "Giriş Yap" buttons exist on the register tab (the tab and the grey button under the form).
        await dialog().getByRole('button', { name: 'Giriş Yap', exact: true }).first().click()
          await dialog().locator('input[autocomplete="current-password"]').waitFor()
          gate.release()
          await page.waitForTimeout(1500)
          gate.done = true
          const smsBodies = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).slice(sendsBefore).map(c => c.body)
          const otp = await otpState()
          const onLogin = await dialog().locator('input[autocomplete="current-password"]').count()
          const submitEnabled = await submitButton().isEnabled().catch(() => null)
          const evidence = { smsBodies, otp, onLogin, submitEnabled, stored: await storedUser(), writes: await writes(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)) }
          write('E2-switch-to-login-during-held-username-check', evidence)
          assert.equal(evidence.crashed, 0, 'E2: no crash')
          assert.deepEqual(evidence.reactErrors, [], 'E2: no React render error')
          assert.equal(evidence.writes.th_user, 0, 'E2: no session write')
          assert.equal(smsBodies.length, 0, 'E2: no SMS is sent after switching to login (evidence ' + JSON.stringify(evidence) + ')')
          assert.equal(otp.input, 0, 'E2: the OTP step must not open on the login tab')
          assert.equal(otp.verify, 0, 'E2: no Doğrula button')
          assert.equal(onLogin, 1, 'E2: the login form is shown')
          assert.equal(submitEnabled, true, 'E2: the login submit is enabled (no stuck loading)')
        })
        // E3 phone edited while the SMS request is in flight: the OTP step must not display the number the code
        // was NOT sent to. Either the step does not open, or it shows the number the SMS actually went to.
        await scenario('E3 signup: phone edited during SMS request → OTP step never shows a number the code was not sent to', async () => {
          await freshGuest()
          const gate = hold('/api/auth/otp/send', { reply: { status: 200, body: { success: true, message: 'Doğrulama kodu SMS ile gönderildi.' } } })
          const form = await ownerForm()
          const sendsBefore = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).length
          await submitOwnerForm()
          await waitHeld(gate)
          const sentPhone = gate.held[0].body?.phone
          const phoneInput = dialog().locator('input[autocomplete="tel-national"]')
          await phoneInput.fill('5421112233').catch(() => null)
          const editedTo = await phoneInput.inputValue().catch(() => null)
          gate.release()
          await page.waitForTimeout(1500)
          gate.done = true
          const extraSms = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).slice(sendsBefore).map(c => c.body)
          const otp = await otpState()
          const evidence = { sentPhone, editedTo, extraSms, otp, stored: await storedUser(), writes: await writes(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)) }
          write('E3-phone-edit-during-sms-request', evidence)
          assert.equal(evidence.crashed, 0, 'E3: no crash')
          assert.deepEqual(evidence.reactErrors, [], 'E3: no React render error')
          assert.equal(evidence.writes.th_user, 0, 'E3: no session write')
          assert.equal(extraSms.length, 0, 'E3: no second SMS for the edited number')
          // The shown number must be the one the code went to (formatted), or the step must not open at all.
          const digits = s => String(s || '').replace(/\D/g, '')
          const shownOk = otp.input === 0 || (otp.shownPhone && digits(otp.shownPhone) === digits(sentPhone))
          assert.equal(shownOk, true, 'E3: the OTP step must show the number the code was sent to (' + sentPhone + '), not the edited one; evidence ' + JSON.stringify(evidence))
        })
        // E4 legitimate retry after an aborted SMS request: the user presses submit again → SMS sent, OTP step opens
        // for the current number, verify button present, nothing stored yet.
        await scenario('E4 signup: legitimate retry after a failed SMS request → SMS sent once, OTP step for the current number, verify enabled', async () => {
          await freshGuest()
          // src/lib/rate-limit.ts keys the otp preset (5 requests / 300 s) by client IP. The E1–E3 scenarios
          // already spent the 127.0.0.1 budget on this server process, so the legitimate retry would be
          // answered 429. E4 runs as a fresh client: a distinct IP gives it a clean counter; the rate-limit
          // behaviour itself is not touched.
          await context.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.' + ((Date.now() % 250) + 1) })
          const gate = hold('/api/auth/otp/send', { abort: true })
          const form = await ownerForm()
          const sendsBefore = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).length
          await submitOwnerForm()
          await waitHeld(gate)
          gate.release()
          await page.waitForTimeout(800)
          gate.done = true
          const afterFailure = { submitEnabled: await submitButton().isEnabled().catch(() => null), alert: await dialog().getByRole('alert').first().innerText().catch(() => ''), otp: await otpState() }
          assert.equal(afterFailure.submitEnabled, true, 'E4: after the failed SMS the submit is enabled again (retry allowed)')
          assert.equal(afterFailure.otp.input, 0, 'E4: no OTP step after the failed SMS')
          const retry = page.waitForResponse(r => r.url().includes('/api/auth/otp/send'), { timeout: 9000 })
          await submitOwnerForm()
          assert.equal((await retry).status(), 200, 'E4: the retry SMS request succeeds')
          await dialog().getByLabel('Doğrulama kodu').waitFor()
          const smsBodies = log.strapi.filter(c => c.path.startsWith('/api/otp/send')).slice(sendsBefore).map(c => c.body)
          const otp = await otpState()
          const verify = dialog().getByRole('button', { name: 'Doğrula', exact: true })
          await dialog().getByLabel('Doğrulama kodu').fill('123456')
          const evidence = { afterFailure, smsBodies, otp, verifyEnabledAfterCode: await verify.isEnabled(), stored: await storedUser(), writes: await writes(), crashed: await crash() }
          write('E4-retry-after-failed-sms', evidence)
          assert.deepEqual(smsBodies, [{ phone: '5321234567' }], 'E4: exactly one SMS for the current number on retry (evidence ' + JSON.stringify(evidence) + ')')
          assert.equal(otp.input, 1, 'E4: the OTP step opens on retry')
          assert.equal(otp.verify, 1, 'E4: the Doğrula button is present')
          assert.equal(evidence.verifyEnabledAfterCode, true, 'E4: Doğrula is enabled with a 6-digit code')
          assert.equal(evidence.writes.th_user, 0, 'E4: no session write before verification')
          assert.equal(evidence.crashed, 0, 'E4: no crash')
        })
      }
      if (state.groups.includes('reopen')) {
        // R1: the first Google login's reply is held; the user closes and reopens the modal in the same tab (no
        // storage change); the second Google login must reach the proxy BEFORE the first reply is released. The
        // first reply is then released while the second is still held (no stale mutation), then the second
        // (valid login: one account check with its own JWT, session switched, no crash).
        const googleButton = page.locator('#google-stub')
        const deliverGoogle = async (credential, n) => {
          await page.waitForFunction(k => window.__google?.pending?.length >= k, n)
          await page.evaluate(c => window.__google.pending.shift()({ credential: c }), credential)
        }
        await scenario('R1 google: close+reopen during held first login reply → second login reaches proxy before first release; first release = no stale mutation; second release = valid login', async () => {
          await freshGuest()
          await googleButton.waitFor()
          const socialBefore = log.social.length
          const strapiBefore = log.strapi.length
          socialGate.hold = true
          // 1) first login, reply held
          await googleButton.click()
          await deliverGoogle('g-first', 1)
          for (let i = 0; i < 60 && socialGate.pending.length === 0; i++) await page.waitForTimeout(100)
          assert.equal(socialGate.pending.length, 1, 'R1: the first login POST reached the stub and its reply is held')
          assert.equal(log.social.length, socialBefore + 1)
          assert.deepEqual(log.social.at(-1).body, { provider: 'google', idToken: 'g-first' })
          // 2) close and reopen in the same tab, th_user untouched
          await closeModal()
          assert.equal(await storedUser(), null, 'R1: no session after the first (held) login')
          await openLogin()
          await dialog().waitFor()
          await googleButton.waitFor()
          assert.equal(await dialog().count(), 1, 'R1: the modal is open again in the same tab')
          // 3) second login must reach the stub before the first reply is released
          await googleButton.click()
          await page.waitForFunction(() => window.__google?.pending?.length >= 1, null, { timeout: 5000 }).catch(() => null)
          await page.evaluate(() => { const cb = window.__google.pending.shift(); if (cb) cb({ credential: 'g-second' }) }).catch(() => null)
          let secondReached = false
          for (let i = 0; i < 100 && !secondReached; i++) { secondReached = log.social.slice(socialBefore).some(c => c.body?.idToken === 'g-second'); if (!secondReached) await page.waitForTimeout(100) }
          const atSecond = { secondReached, posts: log.social.slice(socialBefore).map(c => c.body), pending: socialGate.pending.length, released: socialGate.released, stored: await storedUser() }
          write('R1-reopen-second-reaches-proxy', atSecond)
          assert.equal(secondReached, true, 'R1: after close+reopen the second login must reach the proxy before the first reply is released (evidence ' + JSON.stringify(atSecond) + ')')
          assert.equal(socialGate.released, 0, 'R1: nothing released yet')
          assert.equal(atSecond.pending, 2, 'R1: both replies are held')
          assert.equal(atSecond.stored, null, 'R1: no session so far')
          // 4) release the FIRST reply while the second is still held → no stale mutation
          releaseSocial()
          await page.waitForTimeout(1200)
          const afterFirst = { stored: await storedUser(), writes: await page.evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth })), firstMeChecks: log.strapi.slice(strapiBefore).filter(c => c.path.startsWith('/api/users/me') && c.auth === 'Bearer ' + GOOGLE_USER.jwt).length, crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)) }
          write('R1-reopen-after-first-release', afterFirst)
          assert.equal(afterFirst.stored, null, 'R1: the stale first reply must not create a session (evidence ' + JSON.stringify(afterFirst) + ')')
          assert.equal(afterFirst.writes.th_user, 0, 'R1: no th_user write from the first reply')
          assert.equal(afterFirst.writes.th_auth, 0, 'R1: no th-auth event from the first reply')
          assert.equal(afterFirst.firstMeChecks, 0, 'R1: the stale first session is never verified through account/users/me')
          assert.equal(afterFirst.crashed, 0, 'R1: no crash after the first release')
          assert.deepEqual(afterFirst.reactErrors, [], 'R1: no React render error after the first release')
          // 5) release the second → valid login: one account check with its own JWT, session switched
          socialGate.hold = false
          releaseSocial()
          await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, GOOGLE_USER_2.jwt)
          await landsOnHub()
          await page.waitForTimeout(600)
          const meChecks = log.strapi.slice(strapiBefore).filter(c => c.path.startsWith('/api/users/me') && c.auth === 'Bearer ' + GOOGLE_USER_2.jwt)
          const final = { posts: log.social.slice(socialBefore).map(c => c.body), meChecksSecond: meChecks.length, writes: await evaluate(() => ({ th_user: window.__writes.th_user, th_auth: window.__writes.th_auth })), stored: await storedUser(), modalOpen: await dialog().count(), crashed: await crash(), reactErrors: consoleErrors.filter(t => /React error/.test(t)) }
          write('R1-reopen-after-second-release', final)
          assert.equal(final.posts.length, 2, 'R1: exactly two social POSTs in total')
          assert.deepEqual(final.posts[1], { provider: 'google', idToken: 'g-second' })
          assert.ok(final.meChecksSecond >= 1, 'R1: the second session is verified through account → users/me with its own JWT')
          assert.equal(final.writes.th_user, 1, 'R1: exactly one session write (the valid second login)')
          assert.deepEqual(final.stored, { id: GOOGLE_USER_2.id, jwt: GOOGLE_USER_2.jwt, username: GOOGLE_USER_2.username, name: GOOGLE_USER_2.name }, 'R1: the stored user is exactly the second account')
          assert.equal(final.crashed, 0, 'R1: no crash after the second release')
          assert.deepEqual(final.reactErrors, [], 'R1: no React render error after the second release')
        })
        socialGate.hold = false
        while (socialGate.pending.length) releaseSocial()
      }
    }
    const authProblems = log.authHttp.filter(r => r.status >= 300 && r.status !== 429 && !r.expected)
    const allowed429 = state.groups.includes('signup') ? 1 : 0
    const four29 = log.authHttp.filter(r => r.status === 429).length
    const leaked = errors.length || log.blocked.length || consoleErrors.length || authProblems.length || four29 !== allowed429
    if (leaked) { failures.push({ name: 'pageerrors/console/blocked/auth-http', message: JSON.stringify({ errors, consoleErrors, blocked: log.blocked, authProblems, four29 }).slice(0, 900) }); console.error(width, 'FAIL pageerrors/console/blocked/auth-http', { errors, consoleErrors, blocked: log.blocked, authProblems, four29 }) }
    write('summary', { width, group: state.groups, results, failures, sdk: log.sdk, social: log.social, register: log.register, authHttp: log.authHttp, errors, consoleErrors, networkConsole: networkConsole.length, blocked: log.blocked, polling: log.polling.length })
    if (failures.length) throw Error(width + ' ' + state.groups.join('+') + ': ' + failures.length + ' failed scenario(s): ' + failures.map(f => f.name).join('; '))
    console.log(width, 'PASS auth lifecycle', state.groups.join('+'), ': all scenarios')
  } catch (error) {
    fs.writeFileSync(path.join(out, `auth-lifecycle-${width}.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('auth-lifecycle', width, state.groups, { errors, consoleErrors, blocked: log.blocked, lastStrapi: log.strapi.slice(-5).map(c => c.method + ' ' + c.path) }, (await page.locator('body').innerText().catch(() => '')).slice(0, 400))
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module && process.argv[2] === '--child') {
  // One child = one (group, width): own Next process, own mock Strapi, own rate-limit counters.
  ;(async () => {
    const http = require('node:http')
    const { chromium } = require('playwright')
    const group = process.argv[3], width = Number(process.argv[4])
    if (!GROUPS.includes(group) || !Number.isInteger(width)) throw Error('--child <group> <width>')
    const listen = server =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
      })
    const state = { errors: [], http: { strapi: null }, groups: [group] }
    const mock = http.createServer((req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost')
      const reply = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      if (state.http.strapi) return state.http.strapi(req, pathname, reply)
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
      browser = await chromium.launch({
        channel: 'chrome',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
      })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
      await module.exports(browser, origin, width, state)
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

if (require.main === module && process.argv[2] !== '--child') {
  // Parent: a fresh child process per (group, width). Output is streamed per child; exit 1 if any child fails.
  const { spawnSync } = require('node:child_process')
  const started = Date.now()
  const summary = []
  // Optional group names after the script name run only those groups. 820 is probed for the `phone` group only.
  const wanted = process.argv.slice(2).filter(name => GROUPS.includes(name))
  for (const width of [390, 820, 1366]) {
    for (const group of wanted.length ? wanted : GROUPS) {
      if (width === 820 && group !== 'phone') continue
      const t = Date.now()
      const run = spawnSync(process.execPath, [__filename, '--child', group, String(width)], { stdio: 'inherit', env: process.env })
      summary.push({ width, group, code: run.status, seconds: ((Date.now() - t) / 1000).toFixed(1) })
      console.log(`[parent] ${width} ${group} exit=${run.status} ${summary.at(-1).seconds}s`)
    }
  }
  const failed = summary.filter(s => s.code !== 0)
  console.log('[parent] summary', JSON.stringify(summary), 'total', ((Date.now() - started) / 1000).toFixed(1) + 's')
  process.exit(failed.length ? 1 : 0)
}
