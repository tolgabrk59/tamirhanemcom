// Loopback-only integration probe for the Apple sign-in button (web2 parity with the app's Apple flow).
// Two isolated builds, one run each:
//   node scripts/apple-login.browser.cjs                  → build WITHOUT NEXT_PUBLIC_APPLE_* (unconfigured)
//   node scripts/apple-login.browser.cjs --configured     → build WITH NEXT_PUBLIC_APPLE_CLIENT_ID and
//                                                           NEXT_PUBLIC_APPLE_REDIRECT_URI (https)
// NEXT_PUBLIC_* values are inlined at build time, so the mode is decided per run: --configured or the
// presence of process.env.NEXT_PUBLIC_APPLE_CLIENT_ID in the probe's own environment.
// No real Apple, Google or Facebook call happens: the Apple JS SDK is served from a route stub that the
// probe resolves/rejects by hand, and /api/auth/social is answered by a route stub.
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/apple-login'
const sha256 = text => crypto.createHash('sha256').update(text).digest('hex')
const CONFIGURED = process.argv.includes('--configured') || !!process.env.NEXT_PUBLIC_APPLE_CLIENT_ID
const CLIENT_ID = (process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '').trim()
const REDIRECT_URI = (process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI || '').trim()
// Official SDK surface used by SocialLogin: init({clientId, scope, redirectURI, nonce, state, usePopup})
// and signIn() without arguments; the probe drives the popup result.
const APPLE_STUB = `
  window.__apple = { inits: [], signIns: [] }
  window.AppleID = { auth: {
    init: function (o) { window.__apple.inits.push(o) },
    signIn: function () {
      window.__apple.signIns.push(true)
      return new Promise(function (resolve, reject) { window.__apple.resolve = resolve; window.__apple.reject = reject })
    },
  } }
`

module.exports = async function runAppleLogin(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  if (CONFIGURED) {
    assert.ok(CLIENT_ID, '--configured needs NEXT_PUBLIC_APPLE_CLIENT_ID in the probe environment')
    assert.match(REDIRECT_URI, /^https:\/\/\S+$/, 'NEXT_PUBLIC_APPLE_REDIRECT_URI must be the https return URL')
  }
  fs.mkdirSync(out, { recursive: true })
  const log = { social: [], appleSdk: 0, otp: 0, strapi: [] }
  state.apple = log
  state.http.strapi = (req, p, reply) => {
    log.strapi.push(p)
    // resolveLogin verifies the session through api('account') → /api/mobil?path=account →
    // GET users/me (services populated) with the session JWT: the fixture echoes the signed-in id.
    if (p.startsWith('/api/users/me')) {
      const auth = req.headers.authorization
      return reply({ id: auth === 'Bearer jwt-new' ? 10 : 9, services: [] })
    }
    return reply({})
  }
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    timezoneId: 'Europe/Istanbul',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const errors = state.errors
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => errors.push(e.message))
  let social = 'login'
  const socialReplies = {
    login: { status: 200, body: { success: true, jwt: 'jwt-existing', user: { id: 9, username: 'ayse', name: 'Ayşe' } } },
    new: { status: 200, body: { success: true, isNewUser: true, kayitBileti: 'bilet-30dk' } },
    register: { status: 200, body: { success: true, jwt: 'jwt-new', user: { id: 10, username: 'ayse_y', name: 'Ayşe' } } },
    disabled: { status: 503, body: { message: 'Social login not configured' } },
    broken: { status: 200, body: { success: true, isNewUser: true } },
  }
  // The web2 proxies talk to STRAPI_API_URL (fixture above); this probe answers the proxy itself.
  await page.route('**/api/auth/social', async route => {
    const request = route.request()
    const body = JSON.parse(request.postData() || '{}')
    log.social.push({ method: request.method(), body, auth: request.headers().authorization || null })
    const reply = socialReplies[social] || socialReplies.login
    await route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body) })
  })
  await page.route('https://appleid.cdn-apple.com/**', async route => {
    log.appleSdk++
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: APPLE_STUB })
  })
  // Registration helpers of the existing form: username/phone availability and the SMS code.
  await page.route('**/api/auth/availability?*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: true }) }))
  await page.route('**/api/auth/otp/send', route => {
    log.otp++
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
  })
  // Same seeds as selection.browser.cjs: the intro overlay and the guest home tour would block the header.
  await context.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    for (const id of ['guest', 71, 72]) localStorage.setItem('th-home-tour-' + id, 'done')
  })
  const appleButton = () => page.getByRole('button', { name: /^Apple ile devam et$|^Apple bekleniyor/ })
  const status = text => page.getByRole('status').filter({ hasText: text })
  const alert = text => page.locator('[data-modal-card]').first().getByRole('alert').filter({ hasText: text })
  const openLogin = async () => {
    // The header's auth buttons render after hydration; wait for them before deciding desktop vs mobile nav.
    const direct = page.getByRole('button', { name: 'Giriş', exact: true }).first()
    await direct.waitFor({ state: 'visible', timeout: 15000 }).catch(() => null)
    if (await direct.isVisible().catch(() => false)) return direct.click()
    await page.getByRole('button', { name: 'Menü' }).click()
    await page.getByRole('button', { name: 'Giriş Yap' }).click()
  }
  const storedUser = () => page.evaluate(() => JSON.parse(localStorage.getItem('th_user') || 'null'))
  // finishLogin may navigate right after th_user is written; retry across the destroyed context.
  const evaluate = async (fn, arg) => {
    for (let attempt = 0; attempt < 15; attempt++) {
      try { return await page.evaluate(fn, arg) } catch (error) {
        if (!/Execution context was destroyed|navigation/i.test(String(error))) throw error
        await page.waitForTimeout(300)
      }
    }
    throw Error('page kept navigating')
  }
  const storageText = () => evaluate(() => JSON.stringify({ ...localStorage }))

  const signIns = n => page.waitForFunction(n => window.__apple?.signIns.length === n, n)
  // The probe answers the popup: Apple echoes the state given to init; the identity token is single use.
  const answer = (kind, wrongState) =>
    page.evaluate(
      ({ kind, wrongState }) => {
        const init = window.__apple.inits[window.__apple.inits.length - 1]
        if (kind === 'cancel') return window.__apple.reject(Object.assign(new Error('cancel'), { errorCode: 'user canceled' }))
        if (kind === 'fail') return window.__apple.reject(Object.assign(new Error('popup'), { errorCode: 'popup_blocked' }))
        return window.__apple.resolve({
          authorization: { code: 'auth-code-1', id_token: 'idt-single-use', state: kind === 'state' ? wrongState : init.state },
          user: kind === 'state' ? undefined : { name: { firstName: 'Ayşe', lastName: 'Yılmaz' } } ,
        })
      },
      { kind, wrongState },
    )
  try {
    await page.goto(origin + '/')
    await openLogin()
    const dialog = page.locator('[data-modal-card]').first()
    await dialog.waitFor()
    await page.getByRole('button', { name: 'Facebook ile devam et' }).waitFor()
    if (!CONFIGURED) {
      // Unconfigured build: no button and the Apple SDK is never requested; Google/Facebook stay as before.
      assert.equal(await appleButton().count(), 0)
      await page.waitForTimeout(500)
      assert.equal(log.appleSdk, 0)
      assert.equal(await page.locator('script[src^="https://appleid.cdn-apple.com/"]').count(), 0)
      assert.equal(log.social.length, 0)
      assert.deepEqual(errors, [])
      fs.writeFileSync(path.join(out, `apple-login-${width}.json`), JSON.stringify({ width, mode: 'unconfigured', appleSdk: 0 }, null, 2))
      console.log(width, 'PASS apple login (unconfigured): no button, no SDK request, Google/Facebook unchanged')
      return
    }
    await appleButton().waitFor()
    assert.equal(log.appleSdk, 1)
    assert.equal(await page.locator('script[src^="https://appleid.cdn-apple.com/"]').count(), 1)
    // Existing Apple account: fresh state + nonce per attempt, SHA-256 hex to Apple, raw nonce to the proxy.
    await appleButton().click()
    await signIns(1)
    const init = await page.evaluate(() => window.__apple.inits.at(-1))
    assert.equal(init.clientId, CLIENT_ID)
    assert.equal(init.redirectURI, REDIRECT_URI)
    assert.equal(init.usePopup, true)
    assert.equal(init.scope, 'name email')
    assert.match(init.nonce, /^[0-9a-f]{64}$/)
    assert.match(init.state, /^[0-9a-f]{32}$/)
    assert.notEqual(init.state, init.nonce)
    await answer('ok')
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === 'jwt-existing')
    await page.waitForURL(origin + '/hizmet-sec')
    await page.waitForTimeout(800)
    assert.equal(log.social.length, 1)
    const login = log.social[0]
    assert.equal(login.method, 'POST')
    assert.equal(login.body.provider, 'apple')
    assert.equal(login.body.identityToken, 'idt-single-use')
    assert.equal(login.body.authorizationCode, 'auth-code-1')
    assert.equal(login.body.givenName, 'Ayşe')
    assert.equal(login.body.familyName, 'Yılmaz')
    assert.equal(login.auth, null, 'the proxy is called with the Apple credential only, never a session token')
    assert.match(login.body.nonce, /^[0-9a-f]{64}$/, 'raw nonce: 32 random bytes in hex')
    assert.equal(sha256(login.body.nonce), init.nonce, 'Apple received the SHA-256 hex of the raw nonce')
    assert.notEqual(login.body.nonce, init.nonce)
    assert.equal('state' in login.body, false, 'the state never leaves the browser')
    assert.equal((await storageText()).includes('idt-single-use'), false)
    assert.equal((await evaluate(() => document.documentElement.innerHTML)).includes('idt-single-use'), false)
    // Second attempt: new state and nonce; a state that does not match is refused before any proxy call.
    // The signed-in customer left '/' for /hizmet-sec: sign out and open the landing page again.
    await evaluate(() => localStorage.removeItem('th_user'))
    await page.goto(origin + '/')
    await openLogin()
    await appleButton().waitFor()
    await appleButton().click()
    await signIns(1)
    const second = await page.evaluate(() => ({ state: window.__apple.inits.at(-1).state, nonce: window.__apple.inits.at(-1).nonce }))
    assert.notEqual(second.state, init.state)
    assert.notEqual(second.nonce, init.nonce)
    const before = log.social.length
    await answer('state', 'not-the-state')
    await status('Apple oturumu doğrulanamadı').waitFor()
    assert.equal(log.social.length, before)
    assert.equal(await appleButton().isEnabled(), true)
    // Cancellation is silent, as in the app (SignIn.tsx:230, SignUp.tsx:795): once the button is free again there is no
    // status line and no window. Nothing is sent.
    await appleButton().click()
    await signIns(2)
    await answer('cancel')
    await page.getByRole('button', { name: 'Apple ile devam et', exact: true }).waitFor()
    assert.equal(await page.getByRole('status').filter({ hasText: 'Apple' }).count(), 0, 'a cancelled popup shows no status line')
    assert.equal(await dialog.getByRole('alert').count(), 0, 'a cancelled popup opens no window')
    // A popup failure is the app's catch text in the sign-in window (useAppleAuth.ts:109; SignIn.tsx:231-233,942-962):
    // "Giriş Başarısız" over it and "Tekrar Dene" under it, not repeated on the social buttons' status line; nothing is sent.
    await appleButton().click()
    await signIns(3)
    await answer('fail')
    const failed = alert('Apple ile giriş yapılamadı. Lütfen tekrar deneyin.')
    await failed.waitFor()
    assert.match(await failed.innerText(), /Giriş Başarısız[\s\S]*Apple ile giriş yapılamadı\. Lütfen tekrar deneyin\.[\s\S]*Tekrar Dene/)
    assert.equal(await status('Apple').count(), 0, 'the failure is shown once, in the window')
    assert.equal(log.social.length, before)
    // Server-side disable (WEB_SOCIAL_AUTH_ENABLED=false → proxy 503): the proxy's message is shown.
    social = 'disabled'
    await appleButton().click()
    await signIns(4)
    await answer('ok')
    await alert('Social login not configured').waitFor()
    assert.equal(log.social.length, before + 1)
    // The app's sign-in window for a social error too (SignIn.tsx:231-233,942-962): "Giriş Başarısız" over the text and
    // "Tekrar Dene" under it; the button only closes the window and nothing is sent again.
    assert.match(await alert('Social login not configured').innerText(), /Giriş Başarısız[\s\S]*Social login not configured[\s\S]*Tekrar Dene/)
    assert.equal(await dialog.getByRole('button', { name: 'Tekrar Dene' }).count(), 1)
    await dialog.getByRole('button', { name: 'Tekrar Dene' }).click()
    assert.equal(await dialog.getByRole('alert').count(), 0, '"Tekrar Dene" closes the window')
    assert.equal(log.social.length, before + 1, 'nothing is re-sent')
    // New Apple account: kayitBileti (memory only) drives the registration; the identity token is not re-sent.
    social = 'new'
    await appleButton().click()
    await signIns(5)
    await answer('ok')
    await dialog.getByText('Apple hesabınızla devam edin').waitFor()
    await dialog.getByText('30 dakika').waitFor()
    await dialog.getByText('Apple Kullanıcısı', { exact: true }).waitFor()
    await dialog.getByText('+90', { exact: true }).waitFor()
    assert.equal(await appleButton().count(), 0, 'no second social form while the profile is completed')
    await dialog.locator('input[autocomplete="username"]').fill('ayse_y')
    await dialog.locator('input[type="tel"]').fill('5321234567')
    assert.equal(await dialog.locator('input[type="tel"]').inputValue(), '532 123 45 67')
    await dialog.getByRole('checkbox').nth(0).check()
    await dialog.getByRole('checkbox').nth(1).check()
    await dialog.getByRole('button', { name: 'Devam Et' }).click()
    await dialog.getByLabel('Doğrulama kodu').waitFor()
    assert.equal(log.otp, 1)
    await dialog.getByLabel('Doğrulama kodu').fill('123456')
    social = 'register'
    await dialog.getByRole('button', { name: 'Doğrula ve Kayıt Ol' }).click()
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === 'jwt-new')
    const register = log.social.at(-1)
    assert.equal(register.body.provider, 'apple')
    assert.equal(register.body.action, 'register')
    assert.equal(register.body.kayitBileti, 'bilet-30dk')
    assert.equal(register.body.username, 'ayse_y')
    assert.equal(register.body.phone, '5321234567')
    assert.equal(register.body.otpCode, '123456')
    assert.equal(register.body.agreements.service, true)
    assert.equal('identityToken' in register.body, false)
    assert.equal('nonce' in register.body, false)
    assert.equal((await storageText()).includes('idt-single-use'), false)
    assert.equal((await storageText()).includes('bilet-30dk'), false)
    // A new-account answer without a ticket cannot start registration; the user is told to sign in again.
    await evaluate(() => localStorage.removeItem('th_user'))
    await page.goto(origin + '/')
    await openLogin()
    await appleButton().waitFor()
    social = 'broken'
    await appleButton().click()
    await signIns(1)
    await answer('ok')
    await alert('Apple kaydı başlatılamadı').waitFor()
    assert.equal(await dialog.getByText('Profili Tamamla').count(), 0)
    assert.equal(await appleButton().count(), 1)
    assert.deepEqual(errors, [])
    fs.writeFileSync(path.join(out, `apple-login-${width}.json`), JSON.stringify({ width, mode: 'configured', social: log.social.length, appleSdk: log.appleSdk }, null, 2))
    console.log(width, 'PASS apple login (configured): fresh state+nonce per attempt, SHA-256 to Apple / raw nonce to proxy, existing login, state mismatch, silent cancel, popup failure window, server disabled, kayitBileti registration, no token retention')
  } catch (error) {
    fs.writeFileSync(
      path.join(out, `apple-login-${width}.png`),
      await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)),
    )
    console.error('apple-login', width, { mode: CONFIGURED ? 'configured' : 'unconfigured', errors }, (await page.locator('body').innerText().catch(() => '')).slice(0, 800))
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
    const state = { errors: [], http: { strapi: null } }
    const mock = http.createServer(async (req, res) => {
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
