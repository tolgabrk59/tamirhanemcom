// Loopback-only integration probe: first social sign-in → profile completion → phone OTP → registration →
// stored session, for Google, Facebook and Apple (web2 parity with the app's CompleteGoogleProfile flow).
// The REAL web2 proxy is exercised (/api/auth/social is not stubbed): the mock Strapi answers
// /<provider>-auth/login, /<provider>-auth/register, /otp/send, /auth/check-* and /users/me with the body
// shapes of scripts/apple-social.test.cjs. The official Google/Facebook/Apple SDK scripts are served from
// route stubs exposing exactly the surface SocialLogin.tsx uses; nothing leaves 127.0.0.1 (other hosts abort).
// Per provider and per width:
//   A. first login → "Profili Tamamla" (profile card, +90 and formatted phone) → OTP → register → th_user +
//      welcome screen → "Daha sonra ekleyeceğim" (P19: the app's vehicle step) leaves the landing page for /hizmet-sec; credentials never stored
//   B. delayed register answer: another tab changes th_user before the reply → the late reply must not
//      overwrite that newer session (LoginModal.tsx socialLogin stale()/previous check)
//
//   cp scripts/social-registration.browser.cjs /tmp/web2-apple-on-lj5FcU/scripts/ && cd /tmp/web2-apple-on-lj5FcU && \
//   NEXT_PUBLIC_APPLE_CLIENT_ID=org.example.web NEXT_PUBLIC_APPLE_REDIRECT_URI=https://example.org/auth/apple \
//   NODE_PATH=$(cygpath -w ~/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules) node scripts/social-registration.browser.cjs
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/social-registration'
const CLIENT_ID = (process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '').trim()
const REDIRECT_URI = (process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI || '').trim()
// Apple sign-in is off for now: without the Apple env (build and probe) its scenarios are skipped and its button must be absent.
const APPLE = !!CLIENT_ID
const sha256 = text => crypto.createHash('sha256').update(text).digest('hex')
const PROVIDERS = APPLE ? ['google', 'facebook', 'apple'] : ['google', 'facebook']
const LABEL = { google: 'Google', facebook: 'Facebook', apple: 'Apple' }
const USER_ID = { google: 10, facebook: 11, apple: 12 }
const JWT = { google: 'jwt-google-new', facebook: 'jwt-facebook-new', apple: 'jwt-apple-new' }
// The form's four checkboxes: service terms, KVKK, explicit consent (optional) and marketing (optional).
const DETAILS = { username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true, explicit: true, marketing: true } }
// Profile the backend sends with a first login (google-auth.js / facebook-auth.js). Google: a photo of an allowed
// host. Facebook: a host outside the allow list, so the proxy drops it and the card shows the icon. Apple: no profile.
const PHOTO = 'https://lh3.googleusercontent.com/a/fixture-photo'
const PROFILE = {
  google: { sub: 'sub-1', email: 'a@b.com', fullName: 'Ayşe Yılmaz', picture: PHOTO },
  facebook: { sub: 'sub-1', email: 'a@b.com', fullName: 'Ayşe Yılmaz', picture: 'https://img.example/photo.png' },
}
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const SHOWN_PHONE = '532 123 45 67'
const SDK = {
  'https://accounts.google.com/gsi/client': { key: 'google', body: `
  window.__google = { inits: [], rendered: [] }
  window.google = { accounts: { id: {
    initialize: function (o) { window.__google.inits.push(o) },
    renderButton: function (el, o) {
      window.__google.rendered.push(o)
      var b = document.createElement('button')
      b.type = 'button'; b.id = 'google-stub'; b.textContent = 'Google ile devam et'
      b.onclick = function () { window.__google.inits[window.__google.inits.length - 1].callback({ credential: 'g-tok-' + window.__stubCount('g') }) }
      el.appendChild(b)
    },
  } } }` },
  'https://connect.facebook.net/tr_TR/sdk.js': { key: 'facebook', body: `
  window.__fb = { inits: [], logins: [] }
  window.FB = {
    init: function (o) { window.__fb.inits.push(o) },
    login: function (cb, o) { window.__fb.logins.push(o); cb({ authResponse: { accessToken: 'fb-tok-' + window.__stubCount('f') } }) },
  }` },
  'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js': { key: 'apple', body: `
  window.__apple = { inits: [], signIns: [] }
  window.AppleID = { auth: {
    init: function (o) { window.__apple.inits.push(o) },
    signIn: function () {
      window.__apple.signIns.push(true)
      return new Promise(function (resolve) { window.__apple.resolve = resolve })
    },
  } }` },
}

// The stubs issue a new credential per click; the counter lives in sessionStorage so a reload (sign-out) does
// not reset it and the mock answers isNewUser again for the delayed-answer scenario.
const STUB_COUNTER = `
  window.__stubCount = function (k) {
    var n = Number(sessionStorage.getItem('__stubCount_' + k) || 0) + 1
    sessionStorage.setItem('__stubCount_' + k, String(n))
    return n
  }
`

// Mock Strapi of one run. First login of a credential → isNewUser (Apple adds the 30-minute kayitBileti);
// register → session; later logins of the same credential → the existing account.
function mockStrapi(log, hooks) {
  const registered = new Set()
  return (req, p, reply) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', async () => {
      const body = safeJson(Buffer.concat(chunks).toString())
      const auth = req.headers.authorization || ''
      log.strapi.push({ method: req.method, path: p, body, auth })
      const m = /^\/api\/(google|facebook|apple)-auth\/(login|register)$/.exec(p)
      if (m) {
        const [, provider, action] = m
        const credential = provider === 'apple' ? body?.identityToken : body?.idToken || body?.accessToken
        // Delayed-answer scenario: the gated provider's register call is held until the probe releases it.
        if (action === 'register' && hooks.gate && hooks.gate.provider === provider) await hooks.gate.promise
        if (action === 'login' && !registered.has(credential)) {
          registered.add(credential)
          const first = { success: true, isNewUser: true, ...(PROFILE[provider] && { [provider + 'Profile']: PROFILE[provider] }) }
          if (provider === 'apple') first.kayitBileti = 'bilet-30dk'
          return reply(first)
        }
        const id = USER_ID[provider]
        return reply({ success: true, jwt: JWT[provider], user: { id, username: body?.username || DETAILS.username, name: 'Ayşe' } })
      }
      if (p.startsWith('/api/users/me')) {
        const id = Object.keys(JWT).find(k => auth === 'Bearer ' + JWT[k])
        if (auth === 'Bearer jwt-newer') return reply({ id: 77, services: [] })
        return reply(id ? { id: USER_ID[id], services: [] } : { id: 0, services: [] })
      }
      if (p.startsWith('/api/otp/send')) return reply({ success: true })
      if (p.startsWith('/api/auth/check-')) return reply({ available: true })
      // Signed-in page calls (other tab's session): empty but valid shapes, so the proxies answer 200.
      if (p.startsWith('/api/notifications/preferences')) return reply({ data: { masterEnabled: true, categorySettings: {} } })
      if (p.startsWith('/api/notifications')) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
      if (p.startsWith('/api/wallets/me')) return reply({ data: { balance: 0 } })
      if (p.startsWith('/api/appointments')) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
      if (hooks && hooks.rest) return hooks.rest(p, body, reply)
      return reply({})
    })
  }
}
const safeJson = text => { try { return JSON.parse(text) } catch { return null } }

module.exports = async function run(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  if (APPLE) assert.ok(/^https:\/\/\S+$/.test(REDIRECT_URI), 'NEXT_PUBLIC_APPLE_REDIRECT_URI must be the https value of the build')
  fs.mkdirSync(out, { recursive: true })
  // `blocked`: unexpected non-loopback requests (any entry fails the run). `polling`: the notification socket the
  // app opens towards the production API once a session exists; it is aborted like everything else but is the
  // documented behaviour of a signed-in page, not a probe leak.
  const log = { strapi: [], sdk: { google: 0, facebook: 0, apple: 0 }, photos: [], blocked: [], polling: [] }
  state.social = log
  const hooks = { gate: null }
  state.http.strapi = mockStrapi(log, hooks)
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors = state.errors
  const consoleErrors = []
  const abortedConsole = []
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => errors.push(e.message))
  // React logs render errors through console.error before the error boundary replaces the tree.
  page.on('console', message => {
    if (message.type() !== 'error') return
    // Chrome logs every non-2xx / aborted request as "Failed to load resource …" and the blocked notification
    // socket as a WebSocket failure; those are network status lines, not page errors. React/Uncaught errors are.
    const text = message.text()
    if (/^Failed to load resource:/.test(text) || /^WebSocket connection to 'wss:\/\/api\.tamirhanem\.net\//.test(text)) abortedConsole.push(text.slice(0, 160))
    else consoleErrors.push(text.slice(0, 600))
  })
  // Every /api/auth/* answer is tracked by status here, independent of console filtering: the only non-2xx
  // allowed is the deliberate 429 of scenario C (OTP rate limit). Anything else is a failure.
  const authHttp = []
  page.on('response', response => {
    const url = response.url()
    if (!url.includes('/api/auth/')) return
    authHttp.push({ path: url.slice(url.indexOf('/api/auth/')).split('?')[0], method: response.request().method(), status: response.status() })
  })
  const crash = () => page.getByText('Kritik Hata').count()
  // Loopback only: the three SDK URLs are answered by stubs; every other non-app request is aborted and recorded.
  await context.route(url => !url.href.startsWith(origin + '/') && !/^(data|blob|about):/.test(url.href), async route => {
    const url = route.request().url()
    const stub = SDK[url]
    if (url === PHOTO) {
      log.photos.push(route.request().headers().referer || '')
      return route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL })
    }
    if (!stub) {
      if (/^https:\/\/api\.tamirhanem\.net\/socket\.io\//.test(url)) log.polling.push(url)
      else log.blocked.push(url)
      return route.abort()
    }
    log.sdk[stub.key]++
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: stub.body })
  })
  // Same seeds as apple-login.browser.cjs: the intro overlay and the guest home tour would block the header.
  await context.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    for (const id of ['guest', 71, 72]) localStorage.setItem('th-home-tour-' + id, 'done')
  })
  await context.addInitScript(STUB_COUNTER)
  const dialog = () => page.locator('[data-modal-card]').first()
  const providerButton = provider => page.getByRole('button', { name: new RegExp('^(Google|Facebook|Apple) ile devam et$|^Apple bekleniyor') }).filter({ hasText: LABEL[provider] })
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
  const storageText = () => evaluate(() => JSON.stringify({ ...localStorage }))
  const openLogin = async () => {
    const direct = page.getByRole('button', { name: 'Giriş', exact: true }).first()
    await direct.waitFor({ state: 'visible', timeout: 15000 }).catch(() => null)
    if (await direct.isVisible().catch(() => false)) return direct.click()
    await page.getByRole('button', { name: 'Menü' }).click()
    await page.getByRole('button', { name: 'Giriş Yap' }).click()
  }
  const signIns = n => page.waitForFunction(n => window.__apple?.signIns.length === n, n)
  const answerApple = () =>
    page.evaluate(() => {
      const init = window.__apple.inits[window.__apple.inits.length - 1]
      window.__apple.resolve({
        authorization: { code: 'auth-code-1', id_token: 'idt-' + window.__stubCount('a'), state: init.state },
        user: { name: { firstName: 'Ayşe', lastName: 'Yılmaz' } },
      })
    })
  const signOut = async () => {
    await evaluate(() => localStorage.removeItem('th_user'))
    await page.goto(origin + '/')
    await openLogin()
    await dialog().waitFor()
    await providerButton(APPLE ? 'apple' : 'facebook').waitFor()
  }
  // Press the provider's button and wait for the first-login answer to show the profile form.
  // 5702afb prints "… hesabınızla devam edin" twice: in the window's phone header (LoginModal.tsx:924, hidden from lg)
  // and over the profile form (SocialRegistration.tsx:116, hidden on the phone). The header line is there at once,
  // while the sign-in form is still leaving (AnimatePresence mode="wait": its exit animation runs first, then the
  // profile form mounts). So the line is awaited visible, then the leaving form is awaited gone: the provider
  // buttons detached and the profile's username field in the window.
  const startFirstLogin = async provider => {
    if (provider === 'apple') {
      const before = await page.evaluate(() => window.__apple.signIns.length)
      await providerButton('apple').click()
      await signIns(before + 1)
      await answerApple()
    } else if (provider === 'google') {
      await page.locator('#google-stub').click()
    } else {
      await providerButton('facebook').click()
    }
    await dialog().getByText(LABEL[provider] + ' hesabınızla devam edin').filter({ visible: true }).waitFor()
    await providerButton(provider).waitFor({ state: 'detached' })
    await dialog().locator('input[autocomplete="username"]').waitFor()
  }
  // Profile card: name, e-mail, provider badge and the photo (or the icon when there is no allowed photo).
  const checkProfileCard = async provider => {
    const card = dialog().getByText(PROFILE[provider]?.fullName || LABEL[provider] + ' Kullanıcısı', { exact: true }).locator('xpath=ancestor::div[2]')
    await card.waitFor()
    assert.equal(await card.getByText(LABEL[provider], { exact: true }).count(), 1, 'the card names the provider')
    assert.equal(await card.getByText('a@b.com', { exact: true }).count(), PROFILE[provider] ? 1 : 0, 'the e-mail is shown when the provider sent one')
    const photo = card.locator('img')
    if (provider === 'google') {
      assert.equal(await photo.getAttribute('src'), PHOTO)
      await page.waitForFunction(src => [...document.images].some(i => i.src === src && i.naturalWidth > 0), PHOTO)
      assert.ok(log.photos.length > 0 && log.photos.every(referer => referer === ''), 'the photo is requested without a referrer ' + JSON.stringify(log.photos))
    } else {
      assert.equal(await photo.count(), 0, 'no photo from a host outside the allow list')
      // 5702afb: the person icon stands in for the photo, and the card carries the provider's logo badge too
      // (SocialRegistration.tsx:124 and :129, the badge drawn on the phone only).
      assert.equal(await card.locator('svg').count(), 2, 'the icon stands in for the photo, plus the provider badge')
      assert.equal(await card.locator('span[aria-hidden] svg').count(), 1, 'the provider badge')
    }
    const text = await storageText()
    for (const value of ['a@b.com', 'Ayşe Yılmaz', 'fixture-photo']) assert.equal(text.includes(value), false, 'the provider profile is not stored: ' + value)
  }
  // SMS gate: when armed, the next /api/auth/otp/send request is answered by the real proxy but its reply is
  // HELD until release(); while held, the form is in its "sending" state (Kod gönderiliyor...).
  const smsGate = { armed: false, held: [], release: null }
  await page.route('**/api/auth/otp/send', async route => {
    if (!smsGate.armed) return route.continue()
    smsGate.armed = false
    const response = await route.fetch()
    smsGate.held.push({ status: response.status(), body: JSON.parse(route.request().postData() || '{}') })
    await new Promise(resolve => { smsGate.release = resolve })
    return route.fulfill({ response })
  })
  const controlState = async () => {
    const form = dialog()
    const boxes = form.getByRole('checkbox')
    return {
      username: await form.locator('input[autocomplete="username"]').isEnabled(),
      phone: await form.locator('input[type="tel"]').isEnabled(),
      terms: await boxes.nth(0).isEnabled(),
      kvkk: await boxes.nth(1).isEnabled(),
      explicit: await boxes.nth(2).isEnabled(),
      marketing: await boxes.nth(3).isEnabled(),
      proceed: await form.getByRole('button', { name: /Devam Et|Kod gönderiliyor/ }).isEnabled(),
      cancel: await form.getByRole('button', { name: 'Vazgeç' }).isEnabled(),
    }
  }
  const fillProfile = async ({ holdSms = false, whileHeld = null } = {}) => {
    const form = dialog()
    await form.locator('input[autocomplete="username"]').fill(DETAILS.username)
    await form.getByText('+90', { exact: true }).waitFor()
    await form.locator('input[type="tel"]').fill(DETAILS.phone)
    assert.equal(await form.locator('input[type="tel"]').inputValue(), SHOWN_PHONE, 'the phone is shown in groups')
    await form.getByRole('checkbox').nth(0).check()
    await form.getByRole('checkbox').nth(1).check()
    await form.getByRole('checkbox').nth(2).check()
    await form.getByRole('checkbox').nth(3).check()
    const proceed = form.getByRole('button', { name: 'Devam Et' })
    // The availability checks debounce 500ms; wait until they both answer "Kullanılabilir" before pressing
    // (SocialRegistration Hint: text-green-700 light / text-green-500 dark since 5702afb, so the word is the signal).
    await page.waitForFunction(() => {
      const card = document.querySelector('[data-modal-card]')
      return !!card && [...card.querySelectorAll('p')].filter(p => p.textContent.trim() === 'Kullanılabilir').length >= 2
    }, null, { timeout: 9000 })
    assert.equal(await proceed.isEnabled(), true, 'Devam Et enabled after both availability checks')
    if (holdSms) {
      smsGate.armed = true
      await proceed.click()
      for (let i = 0; i < 60 && smsGate.held.length === 0; i++) await page.waitForTimeout(100)
      assert.equal(smsGate.held.length, 1, 'A: the SMS request reached the gate and is held (Kod gönderiliyor...)')
      await page.waitForTimeout(300)
      if (whileHeld) await whileHeld(controlState, smsGate)
      smsGate.release()
      await form.getByLabel('Doğrulama kodu').waitFor({ timeout: 9000 })
      return
    }
    await proceed.click()
    await form.getByLabel('Doğrulama kodu').waitFor({ timeout: 9000 }).catch(async error => {
      const text = (await crash()) ? 'KRİTİK HATA boundary; console: ' + consoleErrors.filter(t => !/ERR_FAILED/.test(t)).join(' | ').slice(0, 900) : 'card text: ' + (await form.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)
      throw Error('OTP step did not open; ' + text + ' — ' + String(error.message).split('\n')[0])
    })
  }
  const submitRegistration = async () => {
    await dialog().getByLabel('Doğrulama kodu').fill(DETAILS.otpCode)
    await dialog().getByRole('button', { name: 'Doğrula ve Kayıt Ol' }).click()
  }
  // Register gate: when armed, the next social POST with action=register is forwarded to the real proxy (which
  // calls the mock Strapi register) but its reply is HELD before the UI receives it — the modal stays in its
  // "Doğrulanıyor..." (loading) state. Login POSTs are never held.
  const registerGate = { armed: false, held: [], release: null }
  await page.route('**/api/auth/social', async route => {
    if (!registerGate.armed) return route.continue()
    const body = JSON.parse(route.request().postData() || '{}')
    if (body.action !== 'register') return route.continue()
    registerGate.armed = false
    const response = await route.fetch()
    registerGate.held.push({ status: response.status(), body })
    await new Promise(resolve => { registerGate.release = resolve })
    return route.fulfill({ response })
  })
  // The modal's top tab bar: "Giriş Yap" (first exact match) and "Kayıt Ol" (first exact match) are the tabs;
  // under them the submit and the grey button carry the same names.
  const topTabs = () => ({ login: dialog().getByRole('button', { name: 'Giriş Yap', exact: true }).first(), register: dialog().getByRole('button', { name: 'Kayıt Ol', exact: true }).first() })
  // 5702afb: the window has no tab bar on a phone (LoginModal.tsx:950 max-lg:hidden); there the grey button under each
  // form changes the side, and the profile form has none. The two tab buttons are all a pointer or the keyboard can
  // reach to change the side while the profile is completed.
  const sideSwitches = () => dialog().getByRole('button', { name: /^(Giriş Yap|Kayıt Ol)$/ })
  const domClick = locator => locator.evaluate(el => el.click())
  const calls = (from, p) => log.strapi.slice(from).filter(c => c.path === p)
  const credentialOf = (provider, login) => (provider === 'google' ? { idToken: login.body.idToken } : { accessToken: login.body.accessToken })
  // Assertions on the first-login call that reached the proxy → mock Strapi.
  const checkFirstLogin = async (provider, login, appleInit) => {
    assert.ok(login, provider + ' first login reached the proxy → mock Strapi')
    assert.equal(login.method, 'POST')
    assert.equal(login.auth, '', 'the proxy forwards the provider credential only, never a session token')
    if (provider === 'apple') {
      assert.match(login.body.identityToken, /^idt-\d+$/, 'the identity token from the popup is forwarded')
      assert.match(login.body.nonce, /^[0-9a-f]{64}$/, 'raw nonce to the proxy → Strapi')
      assert.equal(sha256(login.body.nonce), appleInit.nonce, 'Apple received the SHA-256 hex of the raw nonce')
      assert.equal(login.body.authorizationCode, 'auth-code-1')
      assert.equal(login.body.givenName, 'Ayşe')
      assert.equal(login.body.familyName, 'Yılmaz')
      assert.equal('state' in login.body, false, 'the popup state never leaves the browser')
    } else if (provider === 'google') {
      assert.match(login.body.idToken, /^g-tok-\d+$/)
      assert.deepEqual(Object.keys(login.body).sort(), ['idToken'])
    } else {
      assert.match(login.body.accessToken, /^fb-tok-\d+$/)
      assert.deepEqual(Object.keys(login.body).sort(), ['accessToken'])
    }
  }
  const checkRegister = (provider, register, login) => {
    assert.ok(register, provider + ' registration reached the proxy → mock Strapi')
    assert.equal(register.auth, '')
    const expected = provider === 'apple' ? { kayitBileti: 'bilet-30dk', ...DETAILS } : { ...credentialOf(provider, login), ...DETAILS }
    assert.deepEqual(register.body, expected)
    assert.equal('kayitBileti' in register.body, provider === 'apple')
    assert.equal('identityToken' in register.body, false, 'Apple: the identity token is not re-sent')
    assert.equal('nonce' in register.body, false)
  }
  const checkNothingStored = async secrets => {
    const text = await storageText()
    const html = await evaluate(() => document.documentElement.innerHTML)
    for (const secret of secrets) {
      assert.equal(text.includes(secret), false, secret + ' is never stored')
      assert.equal(html.includes(secret), false, secret + ' is never rendered')
    }
  }
  try {
    await page.goto(origin + '/')
    await openLogin()
    await dialog().waitFor()
    await page.getByRole('button', { name: 'Facebook ile devam et' }).waitFor()
    await page.locator('#google-stub').waitFor()
    if (APPLE) await providerButton('apple').waitFor()
    else assert.equal(await providerButton('apple').count(), 0)
    assert.deepEqual(log.sdk, { google: 1, facebook: 1, apple: APPLE ? 1 : 0 }, 'each official SDK script was requested exactly once (served by stubs)')
    assert.equal(await page.locator('script[src^="https://appleid.cdn-apple.com/"]').count(), APPLE ? 1 : 0)
    const googleInit = await page.evaluate(() => window.__google.inits.at(-1))
    assert.match(googleInit.client_id, /\.apps\.googleusercontent\.com$/)
    const fbInit = await page.evaluate(() => window.__fb.inits.at(-1))
    assert.equal(fbInit.cookie, false)
    assert.equal(fbInit.xfbml, false)
    const results = []
    const failures = []
    // Each scenario records pass/fail on its own, so one defect does not hide the other providers and widths.
    const scenario = async (name, fn) => {
      try {
        await fn()
        results.push(name + ' PASS')
        console.log(width, 'PASS', name)
      } catch (error) {
        failures.push({ name, message: String(error && error.message).split('\n')[0], stored: await storedUser().catch(() => null) })
        results.push(name + ' FAIL: ' + String(error && error.message).split('\n')[0])
        console.error(width, 'FAIL', name, String(error && error.message).split('\n').slice(0, 12).join('\n'))
        fs.writeFileSync(path.join(out, `social-registration-${width}-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
      }
    }
    // Orchestrated per provider: --child <provider> <width> runs one provider; the parent starts one child
    // process per (provider, width) so each has its own Next server and rate-limit memory (otp: 5 per 300 s).
    const providers = state.providers || PROVIDERS
    for (const provider of providers) {
      let from = log.strapi.length
      // ── A. first login → profile → OTP → registration → stored session ──────────────────────────────────
      let login = null
      await scenario(provider + ' A:first-login→profile→OTP→register→session', async () => {
        await signOut()
        from = log.strapi.length
        await startFirstLogin(provider)
        assert.equal(await providerButton(provider).count(), 0, 'no social buttons while the profile is completed')
        await checkProfileCard(provider)
        await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(out, `social-registration-${width}-${provider}-profile.png`) })
        assert.equal(await dialog().getByRole('button', { name: 'Devam Et' }).isEnabled(), false, 'Devam Et waits for the agreements')
        if (provider === 'apple') await dialog().getByText('30 dakika').waitFor()
        const appleInit = provider === 'apple' ? await page.evaluate(() => window.__apple.inits.at(-1)) : null
        if (appleInit) {
          assert.equal(appleInit.clientId, CLIENT_ID)
          assert.equal(appleInit.redirectURI, REDIRECT_URI)
          assert.equal(appleInit.usePopup, true)
          assert.equal(appleInit.scope, 'name email')
          assert.match(appleInit.state, /^[0-9a-f]{32}$/)
        }
        const fbLogin = provider === 'facebook' ? await page.evaluate(() => window.__fb.logins.at(-1)) : null
        if (fbLogin) assert.equal(fbLogin.scope, 'public_profile,email')
        login = calls(from, '/api/' + provider + '-auth/login')[0]
        await checkFirstLogin(provider, login, appleInit)
        // SMS pending window: the request is held at the gate; every profile control (username, phone, the
        // required terms/KVKK and the optional explicit/marketing consents, Vazgeç, Devam Et) must be disabled,
        // and no register request may leave before the SMS answer.
        await fillProfile({ holdSms: true, whileHeld: async (controlState, gate) => {
          const registersBefore = calls(from, '/api/' + provider + '-auth/register').length
          const controls = await controlState()
          const evidence = { controls, smsHeld: gate.held, registerRequests: registersBefore }
          fs.writeFileSync(path.join(out, `social-registration-${width}-${provider}-A-sms-pending.json`), JSON.stringify(evidence, null, 2))
          for (const key of ['username', 'phone', 'terms', 'kvkk', 'explicit', 'marketing', 'proceed', 'cancel']) {
            assert.equal(controls[key], false, 'A: while the SMS is pending, ' + key + ' must be disabled (evidence ' + JSON.stringify(evidence) + ')')
          }
          assert.equal(registersBefore, 0, 'A: no register request while the SMS is pending')
        } })
        await dialog().getByText(SHOWN_PHONE + ' numarasına gönderilen 6 haneli kodu girin.').waitFor()
        assert.equal(calls(from, '/api/otp/send').length, 1, 'one SMS code request through the proxy')
        assert.deepEqual(calls(from, '/api/otp/send')[0].body, { phone: DETAILS.phone })
        assert.equal(calls(from, '/api/' + provider + '-auth/register').length, 0, 'A: no register request before the OTP is confirmed')
        // Register reply held before the UI receives it: the top tabs must be disabled while the social
        // registration is pending; DOM clicks on each tab and on the confirm button must be inert; exactly one
        // register request; the OTP step stays busy; no early session.
        registerGate.armed = true
        await submitRegistration()
        for (let i = 0; i < 60 && registerGate.held.length === 0; i++) await page.waitForTimeout(100)
        assert.equal(registerGate.held.length, 1, 'A: the register POST reached the gate and its reply is held (Doğrulanıyor...)')
        assert.equal(registerGate.held[0].status, 200, 'A: the real proxy answered the register call (mock Strapi)')
        await page.waitForTimeout(300)
        const tabs = topTabs()
        const otpButton = dialog().getByRole('button', { name: /^Doğrula ve Kayıt Ol$|^Doğrulanıyor/ })
        const pending = {
          loginTabDisabled: width >= 1024 ? await tabs.login.isDisabled() : 'no tab bar on the phone',
          registerTabDisabled: width >= 1024 ? await tabs.register.isDisabled() : 'no tab bar on the phone',
          sideSwitches: await sideSwitches().count(),
          otpBusy: await otpButton.isDisabled(),
          otpLabel: (await otpButton.innerText().catch(() => '')).trim(),
        }
        // DOM clicks (bypassing Playwright's actionability wait): disabled buttons must not react.
        if (width >= 1024) { await domClick(tabs.login); await domClick(tabs.register) }
        await domClick(otpButton)
        await page.waitForTimeout(800)
        const afterClicks = {
          registerRequests: calls(from, '/api/' + provider + '-auth/register').length,
          loginRequests: calls(from, '/api/' + provider + '-auth/login').length,
          sideSwitches: await sideSwitches().count(),
          otpInput: await dialog().getByLabel('Doğrulama kodu').count(),
          profileTitle: await dialog().getByText('Profili Tamamla').count(),
          loginForm: await dialog().locator('input[autocomplete="current-password"]').count(),
          signupForm: await dialog().locator('input[autocomplete="new-password"], input[autocomplete="given-name"]').count() + await dialog().getByText('Yeni Hesap Oluşturun').count(),
          stored: await storedUser(),
        }
        const heldEvidence = { pending, afterClicks, held: registerGate.held }
        fs.writeFileSync(path.join(out, `social-registration-${width}-${provider}-A-register-pending.json`), JSON.stringify(heldEvidence, null, 2))
        if (width >= 1024) {
          assert.equal(pending.loginTabDisabled, true, 'A: while the social registration is pending, the Giriş Yap tab must be disabled (evidence ' + JSON.stringify(heldEvidence) + ')')
          assert.equal(pending.registerTabDisabled, true, 'A: while the social registration is pending, the Kayıt Ol tab must be disabled (evidence ' + JSON.stringify(heldEvidence) + ')')
          assert.equal(pending.sideSwitches, 2, 'A: from lg the two tabs are the only controls named Giriş Yap / Kayıt Ol, both disabled')
        } else {
          // Phone: no tab bar and no grey button while the profile is completed, so nothing can change the side.
          assert.deepEqual([pending.sideSwitches, afterClicks.sideSwitches], [0, 0], 'A: on the phone no control can switch to the sign-in or sign-up side while the social registration is pending (evidence ' + JSON.stringify(heldEvidence) + ')')
        }
        assert.equal(pending.otpBusy, true, 'A: the OTP confirm button stays busy while the reply is held')
        assert.equal(afterClicks.registerRequests, 1, 'A: exactly one register request after DOM clicks (no re-submit)')
        assert.equal(afterClicks.loginRequests, 1, 'A: no extra login request after DOM clicks')
        assert.equal(afterClicks.otpInput, 1, 'A: the OTP step is still shown after DOM clicks (tab switch did not happen)')
        assert.equal(afterClicks.loginForm, 0, 'A: the login form did not replace the OTP step')
        assert.equal(afterClicks.signupForm, 0, 'A: the sign-up form did not replace the OTP step')
        assert.equal(afterClicks.stored, null, 'A: no early session while the register reply is held')
        registerGate.release()
        await page.waitForFunction(jwt => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === jwt, JWT[provider])
        await dialog().getByText('Hoş Geldin, Ayşe!').waitFor()
        await page.waitForTimeout(300)
        checkRegister(provider, calls(from, '/api/' + provider + '-auth/register')[0], login)
        assert.equal(calls(from, '/api/' + provider + '-auth/register').length, 1)
        const stored = await storedUser()
        assert.equal(stored.jwt, JWT[provider])
        assert.equal(stored.id, USER_ID[provider])
        assert.equal(stored.username, DETAILS.username)
        assert.equal('isNewUser' in stored, false)
        const secrets = provider === 'apple' ? [login.body.identityToken, login.body.nonce, 'auth-code-1'] : Object.values(credentialOf(provider, login))
        await checkNothingStored([...secrets, 'bilet-30dk'])
        assert.equal(new URL(page.url()).pathname, '/', 'A: the welcome step stays on the landing page')
        await dialog().getByRole('button', { name: 'Daha sonra ekleyeceğim' }).click()
        await page.waitForURL(origin + '/hizmet-sec')
        assert.equal((await storedUser())?.jwt, JWT[provider], 'A: leaving the welcome step keeps the session')
      })

      // ── B. delayed register answer vs. another tab changing th_user ──────────────────────────────────
      // The stubs issue a new credential per click (g-tok-2 / fb-tok-2 / idt-N), so the mock answers isNewUser again.
      let release = () => {}
      await scenario(provider + ' B1:delayed-register-reply-does-not-overwrite-newer-tab-session', async () => {
        await signOut()
        hooks.gate = { provider, promise: new Promise(resolve => { release = resolve }) }
        const fromB = log.strapi.length
        await startFirstLogin(provider)
        await fillProfile()
        await submitRegistration()
        // Wait until the register call is held at the mock (request received, answer not sent yet).
        for (let i = 0; i < 60 && !log.strapi.slice(fromB).some(c => c.path === '/api/' + provider + '-auth/register'); i++) await page.waitForTimeout(100)
        assert.equal(log.strapi.slice(fromB).some(c => c.path === '/api/' + provider + '-auth/register'), true, 'register call reached the mock and is held')
        assert.equal((await storedUser())?.jwt ?? null, null, 'no session before the register answer')
        // Another tab of the same browser profile signs in meanwhile.
        const other = await context.newPage()
        await other.goto(origin + '/')
        await other.evaluate(() => {
          localStorage.setItem('th_user', JSON.stringify({ id: 77, jwt: 'jwt-newer', username: 'diger' }))
        })
        await other.close()
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === 'jwt-newer')
        release()
        hooks.gate = null
        await page.waitForTimeout(1000)
        const after = await storedUser()
        assert.equal(after?.jwt, 'jwt-newer', provider + ': the delayed register reply must not overwrite the session written by the other tab')
        assert.equal(after?.id, 77)
        assert.equal(await page.getByText('Hoş Geldin').count(), 0, 'no welcome screen for a dropped reply')
        assert.equal(await dialog().getByRole('alert').count(), 0, 'no error is shown for a dropped reply')
        assert.deepEqual(log.blocked, [], 'no request left the loopback')
      })
      // B2: a storage change must close the stale OTP step. If it stayed open, the user could press
      // "Doğrula ve Kayıt Ol" again with the stale credential still in socialPending; that second request
      // (a fresh attempt, previous === token()) would overwrite the other tab's session — a defect.
      await scenario(provider + ' B2:stale-OTP-step-closed-after-other-tab-login,no-re-register,session-intact', async () => {
        const otpButton = page.getByRole('button', { name: 'Doğrula ve Kayıt Ol' })
        await otpButton.waitFor({ state: 'detached', timeout: 4000 }).catch(() => null)
        const stillOpen = await otpButton.count()
        const registerRequests = () => calls(0, '/api/' + provider + '-auth/register').length
        const beforeRe = registerRequests()
        if (stillOpen) {
          // Defect surface: a second press would start a fresh attempt and overwrite the other tab's session.
          await otpButton.click()
          await page.waitForTimeout(1500)
        }
        const now = await storedUser()
        const evidence = { otpButtonStillOpen: stillOpen, registerRequestsBefore: beforeRe, registerRequestsAfter: registerRequests(), storedJwt: now?.jwt ?? null, storedId: now?.id ?? null, welcome: await page.getByText('Hoş Geldin').count() }
        fs.writeFileSync(path.join(out, `social-registration-${width}-${provider}-B2.json`), JSON.stringify(evidence, null, 2))
        assert.equal(stillOpen, 0, provider + ': the stale OTP step must be closed after another tab changed th_user (evidence ' + JSON.stringify(evidence) + ')')
        assert.equal(registerRequests(), beforeRe, provider + ': no new register request after the storage change')
        assert.equal(now?.jwt, 'jwt-newer', provider + ': the newer session of the other tab stays stored')
        assert.equal(now?.id, 77)
        assert.equal(evidence.welcome, 0, 'no welcome screen: the stale registration must not complete')
        assert.equal(await page.getByText('Hoş Geldin').count(), 0)
      })
    }
    // C (Apple child only): the proxy's rate limit stays at 5 OTP sends / 300 s per process; this child has used 2
    // (A + B1). Four more reach the limit; the sixth must be 429 and the form must show an error, not crash
    // (React #31 "object with keys {code, message}" rendered as a child would be a defect).
    const limited = APPLE ? 'apple' : 'google'
    if (providers.includes(limited)) {
      await scenario(limited + ' C:otp-rate-limit-6th-429-shown-without-crash', async () => {
        await signOut()
        // This child already sent 2 (A + B1). Three more direct calls reach 5; the UI press is the sixth.
        const direct = []
        for (let i = 0; i < 3; i++) {
          direct.push(await page.evaluate(async phone => (await fetch('/api/auth/otp/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) })).status, DETAILS.phone))
        }
        assert.deepEqual(direct, [200, 200, 200], 'sends 3–5 of this process succeed')
        await startFirstLogin(limited)
        const form = dialog()
        await form.locator('input[autocomplete="username"]').fill(DETAILS.username)
        await form.locator('input[type="tel"]').fill(DETAILS.phone)
        for (const i of [0, 1, 2, 3]) await form.getByRole('checkbox').nth(i).check()
        const press = page.waitForResponse(r => r.url().includes('/api/auth/otp/send'), { timeout: 9000 })
        await form.getByRole('button', { name: 'Devam Et' }).click()
        const sixth = await press
        const sixthBody = await sixth.json().catch(() => null)
        assert.equal(sixth.status(), 429, 'the sixth OTP send of this process is rate limited')
        const strapiOtpCalls = log.strapi.filter(c => c.path === '/api/otp/send').length
        assert.equal(strapiOtpCalls, 5, 'the refused sixth never reaches Strapi')
        const otpStatuses = authHttp.filter(r => r.path === '/api/auth/otp/send').map(r => r.status)
        assert.deepEqual(otpStatuses, [200, 200, 200, 200, 200, 429], 'sends 1–5 answered 200, the sixth 429 (tracked on the responses themselves)')
        await page.waitForTimeout(1500)
        const alert = form.getByRole('alert').first()
        const alertText = (await alert.count()) ? await alert.innerText().catch(() => '') : null
        const crashed = await crash()
        const reactErrors = consoleErrors.filter(t => /React error/.test(t))
        const evidence = { direct, uiPress: sixth.status(), sixthBody, strapiOtpCalls, alertText, crashed, reactErrors }
        fs.writeFileSync(path.join(out, `social-registration-${width}-${limited}-C.json`), JSON.stringify(evidence, null, 2))
        assert.equal(crashed, 0, 'the rate-limit (429) answer must not crash the page; evidence ' + JSON.stringify(evidence))
        assert.deepEqual(reactErrors, [], 'no React render error from the rate-limit answer')
        assert.ok(alertText && alertText.length > 0, 'the rate limit is shown as a form error; evidence ' + JSON.stringify(evidence))
      })
    }
    const authProblems = authHttp.filter(r => r.status >= 300 && r.status !== 429)
    const auth429 = authHttp.filter(r => r.status === 429).length
    const leaked = errors.length || log.blocked.length || consoleErrors.length || authProblems.length
    if (leaked) { failures.push({ name: 'pageerrors/console/blocked/auth-http', message: JSON.stringify({ errors, consoleErrors, blocked: log.blocked, authProblems }).slice(0, 900) }); console.error(width, 'FAIL pageerrors/console/blocked/auth-http', { errors, consoleErrors, blocked: log.blocked, authProblems }) }
    fs.writeFileSync(path.join(out, `social-registration-${width}.json`), JSON.stringify({ width, results, failures, sdk: log.sdk, strapi: log.strapi.length, errors, consoleErrors, abortedConsole: abortedConsole.length, blocked: log.blocked, polling: log.polling.length, authHttp, auth429 }, null, 2))
    if (failures.length) throw Error(width + ': ' + failures.length + ' failed scenario(s): ' + failures.map(f => f.name).join('; '))
    console.log(width, 'PASS social registration: all scenarios')
  } catch (error) {
    fs.writeFileSync(path.join(out, `social-registration-${width}.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    fs.writeFileSync(path.join(out, `social-registration-${width}.json`), JSON.stringify({ width, error: String(error && error.message), blocked: log.blocked, strapi: log.strapi.map(c => ({ m: c.method, p: c.path })) }, null, 2))
    console.error('social-registration', width, { errors, blocked: log.blocked, lastStrapi: log.strapi.slice(-6).map(c => c.method + ' ' + c.path + ' ' + JSON.stringify(c.body).slice(0, 120)) }, (await page.locator('body').innerText().catch(() => '')).slice(0, 400))
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module && process.argv[2] === '--child') {
  // One child = one (provider, width): own Next process, own mock Strapi, own rate-limit counters.
  ;(async () => {
    const http = require('node:http')
    const { chromium } = require('playwright')
    const provider = process.argv[3], width = Number(process.argv[4])
    if (!PROVIDERS.includes(provider) || !Number.isInteger(width)) throw Error('--child <provider> <width>')
    const listen = server =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
      })
    const state = { errors: [], http: { strapi: null }, providers: [provider] }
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
  // Parent: a fresh child process per (provider, width). Output is streamed per child; exit 1 if any child fails.
  const { spawnSync } = require('node:child_process')
  const started = Date.now()
  const summary = []
  for (const width of [390, 1366]) {
    for (const provider of PROVIDERS) {
      const t = Date.now()
      const run = spawnSync(process.execPath, [__filename, '--child', provider, String(width)], { stdio: 'inherit', env: process.env })
      const seconds = ((Date.now() - t) / 1000).toFixed(1)
      summary.push({ width, provider, code: run.status, seconds })
      console.log(`[parent] ${width} ${provider} exit=${run.status} ${seconds}s`)
    }
  }
  const failed = summary.filter(s => s.code !== 0)
  console.log('[parent] summary', JSON.stringify(summary), 'total', ((Date.now() - started) / 1000).toFixed(1) + 's')
  process.exit(failed.length ? 1 : 0)
}
