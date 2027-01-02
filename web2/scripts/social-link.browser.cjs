// Loopback-only probe: an e-mail account signs in with Google/Facebook, gets 409 ACCOUNT_LINK_REQUIRED and links the
// two inside the sign-in window. The REAL proxy (/api/auth/social) runs against a mock Strapi; the provider SDKs are
// stubs; every other host is aborted. Needs a production build (npx next build) and Chrome.
//   NODE_PATH=<npx playwright>/node_modules node scripts/social-link.browser.cjs [390 1366]
// Screenshots: output/playwright/social-link/
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/social-link'
const PASSWORD = 'Dogru-Sifre-1'
const SDK = {
  'https://accounts.google.com/gsi/client': `(function () { var cb, n = 0
    window.google = { accounts: { id: {
      initialize: function (o) { cb = o.callback },
      renderButton: function (el) { var b = document.createElement('button'); b.type = 'button'; b.id = 'google-stub'; b.textContent = 'Google'; b.onclick = function () { cb({ credential: 'g-tok-' + ++n }) }; el.appendChild(b) },
    } } } })()`,
  'https://connect.facebook.net/tr_TR/sdk.js': `window.FB = { init: function () {}, login: function (cb) { cb({ authResponse: { accessToken: 'fb-tok' } }) } }`,
}
const REFUSALS = {
  yok: [409, 'PASSWORD_NOT_SET'], bayat: [401, 'TOKEN_INVALID'], cok: [429, 'TOO_MANY_ATTEMPTS'],
}

async function run(browser, origin, width, mock) {
  const calls = [], blocked = [], errors = []
  let gate = null
  mock.handler = async (p, body, auth, reply) => {
    const m = /^\/api\/(google|facebook)-auth\/(login|link)$/.exec(p)
    if (m) {
      calls.push({ provider: m[1], action: m[2], body })
      if (m[2] === 'login') return reply({ success: false, code: 'ACCOUNT_LINK_REQUIRED', message: 'Bu e-posta adresi ile kayıtlı bir hesap zaten var.' }, 409)
      if (gate) await gate.promise
      if (body.password === PASSWORD) return reply({ success: true, isNewUser: false, jwt: 'jwt-linked', user: { id: 21, username: 'ayse_y', name: 'Ayşe', surname: 'Yılmaz' } })
      const [status, code] = REFUSALS[body.password] ?? [401, 'WRONG_PASSWORD']
      return reply({ success: false, code, message: 'sunucu' }, status)
    }
    if (p.startsWith('/api/users/me')) return reply(auth === 'Bearer jwt-linked' ? { id: 21, services: [] } : { id: 0, services: [] })
    if (p.startsWith('/api/notifications/preferences')) return reply({ data: { masterEnabled: true, categorySettings: {} } })
    if (p.startsWith('/api/wallets/me')) return reply({ data: { balance: 0 } })
    if (/^\/api\/(notifications|appointments)/.test(p)) return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
    return reply({})
  }
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  await context.route(url => !url.href.startsWith(origin + '/') && !/^(data|blob|about):/.test(url.href), route => {
    const url = route.request().url()
    if (SDK[url]) return route.fulfill({ status: 200, contentType: 'application/javascript', body: SDK[url] })
    // The notification socket of a signed-in page is expected; it is aborted like everything else.
    if (!/^https:\/\/api\.tamirhanem\.net\/socket\.io\//.test(url)) blocked.push(url)
    return route.abort()
  })
  await context.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    for (const id of ['guest', 21]) localStorage.setItem('th-home-tour-' + id, 'done')
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource:|^WebSocket connection/.test(m.text())) errors.push(m.text().slice(0, 300)) })
  const card = page.locator('[data-modal-card]')
  const step = card.locator('#social-link-password')
  const title = card.getByRole('heading', { name: 'Bu e-postayla bir hesabınız var' })
  const button = name => card.getByRole('button', { name, exact: true })
  // The sign-in form's intro line. 5702afb draws the window's phone header and its desktop header both (LoginModal.tsx
  // 924 and 940, each hidden at the other breakpoint), so the words are in the DOM twice: the visible copy is the form's.
  const formIntro = () => card.getByText('Hesabınıza güvenle erişin').filter({ visible: true })
  const shot = name => page.screenshot({ path: path.join(out, `${width}-${name}.png`) })
  const open = async (tab = 'login') => {
    await page.evaluate(tab => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab } })), tab)
    await card.waitFor()
  }
  const google = async () => { await card.locator('#google-stub').click(); await step.waitFor() }
  const focused = () => page.waitForFunction(() => document.activeElement?.id === 'social-link-password')
  const send = async password => { await step.fill(password); await button('Bağla ve giriş yap').click() }
  const clean = async () => {
    const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))
    for (const secret of ['g-tok', 'fb-tok', PASSWORD, 'yanlis']) assert.equal(stored.includes(secret), false, 'stored: ' + secret)
  }
  // 5702afb: on a phone the card is the whole viewport and scrolls (LoginModal.tsx:844 max-md:h-full + overflow-y-auto); the
  // app's yellow header and the logo take the room. The step still has to fit the window sideways, the card itself stays inside
  // the viewport, its field and every button up to "Şifremi unuttum" are in view without scrolling, and a "Vazgeç" pushed
  // below the fold is reachable by scrolling the card (never clipped).
  const fits = async () => {
    const box = await card.evaluate(el => {
      const rect = el.getBoundingClientRect(), cs = getComputedStyle(el)
      const inView = node => { const b = node.getBoundingClientRect(); return b.top >= -0.5 && b.bottom <= innerHeight + 0.5 }
      return {
        over: el.scrollWidth - el.clientWidth, tall: el.scrollHeight - el.clientHeight,
        left: rect.left, right: innerWidth - rect.right, top: rect.top, bottom: innerHeight - rect.bottom,
        scrolls: /auto|scroll/.test(cs.overflowY),
        field: inView(document.getElementById('social-link-password')),
        buttons: [...el.querySelectorAll('button')].map(b => [b.getAttribute('aria-label') || b.textContent.trim(), inView(b)]),
      }
    })
    assert.ok(box.over <= 0 && box.left >= 0 && box.right >= 0 && box.top >= -0.5 && box.bottom >= -0.5, 'the card fits the window ' + JSON.stringify(box))
    assert.ok(box.tall <= 0 || box.scrolls, 'content taller than the card only when the card scrolls ' + JSON.stringify(box))
    assert.ok(box.field, 'the password field is in view ' + JSON.stringify(box))
    const outOfView = box.buttons.filter(([, inView]) => !inView).map(([name]) => name)
    assert.deepEqual(outOfView, box.tall > 0 ? ['Vazgeç'] : [], 'every button but a scrolled Vazgeç is in view ' + JSON.stringify(box))
    if (box.tall > 0) {
      await button('Vazgeç').scrollIntoViewIfNeeded()
      assert.ok(await button('Vazgeç').evaluate(node => { const b = node.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight }), 'Vazgeç is reachable by scrolling')
      await card.evaluate(el => el.scrollTo(0, 0))
    }
    return box
  }
  /** WCAG contrast of the plain "Şifremi unuttum" text against the window. */
  const forgotContrast = async () => {
    const [fg, bg] = await Promise.all([button('Şifremi unuttum').evaluate(el => getComputedStyle(el).color), card.evaluate(el => getComputedStyle(el).backgroundColor)])
    const light = color => { const [r, g, b] = color.match(/[\d.]+/g).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const [a, b] = [light(fg), light(bg)].sort((x, y) => y - x)
    return (a + 0.05) / (b + 0.05)
  }
  const scenario = async (name, fn) => {
    try { await fn(); console.log(width, 'PASS', name) } catch (error) { await shot('HATA').catch(() => {}); throw Error(width + ' ' + name + ': ' + error.message, { cause: error }) }
  }
  try {
    await page.goto(origin + '/')
    await page.waitForLoadState('load')
    await page.waitForTimeout(800)

    await scenario('Google: step opens, field focused, focus stays inside, Vazgeç returns to the form', async () => {
      await open(); await google(); await focused()
      await title.waitFor()
      await card.getByText('Google ile girebilmek için şifrenizi bir kez girin, hesaplarınızı bağlayalım.').waitFor()
      assert.equal(await card.getByRole('alert').count(), 0)
      assert.match(await page.getByRole('dialog').getAttribute('aria-labelledby').then(id => page.locator('#' + id).innerText()), /Bu e-postayla bir hesabınız var/)
      await page.waitForTimeout(300); await fits(); await shot('1-adim')
      const contrast = [await forgotContrast()]
      await page.evaluate(() => document.documentElement.classList.replace('light', 'dark')); await page.waitForTimeout(400)
      contrast.push(await forgotContrast()); await shot('1-adim-koyu')
      await page.evaluate(() => document.documentElement.classList.replace('dark', 'light'))
      console.log(width, 'contrast light/dark', contrast.map(c => c.toFixed(2)).join(' / '))
      assert.ok(contrast.every(c => c >= 4.5), 'contrast ' + contrast)
      for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert.ok(await card.evaluate(el => el.contains(document.activeElement)), 'Tab ' + i) }
      await button('Vazgeç').click()
      await formIntro().waitFor()
      await step.waitFor({ state: 'detached' })
      assert.ok(await card.evaluate(el => el.contains(document.activeElement)), 'the focus is still in the window')
      await clean()
    })

    await scenario('Facebook from the sign-up tab: empty, wrong, no password, dead token', async () => {
      await card.getByRole('button', { name: 'Kayıt Ol', exact: true }).first().click()
      await card.getByText('Yeni Hesap Oluşturun').waitFor()
      await button('Facebook ile devam et').click(); await step.waitFor(); await focused()
      await card.getByText('Facebook ile girebilmek için').waitFor()
      const before = calls.length
      await button('Bağla ve giriş yap').click()
      await card.getByText('Lütfen şifrenizi girin').waitFor()
      assert.equal(calls.length, before, 'nothing is sent without a password')
      await send('yanlis')
      await card.getByRole('alert').filter({ hasText: 'Şifre hatalı.' }).waitFor(); await focused()
      assert.equal(await step.getAttribute('aria-invalid'), 'true')
      await page.waitForTimeout(400)
      const [r, g, b] = await step.evaluate(el => getComputedStyle(el).borderColor.match(/[\d.]+/g).map(Number))
      assert.ok(r > 200 && g < 100 && b < 100, 'red border ' + [r, g, b])
      await shot('2-yanlis-sifre')
      await button('Şifreyi göster').click()
      assert.equal(await step.getAttribute('type'), 'text')
      await button('Şifreyi gizle').click()
      // Dark theme and the narrowest phone, with the longest text of the step.
      await send('yok')
      await card.getByText('Hesabınızda henüz bir şifre yok.').waitFor()
      await page.evaluate(() => document.documentElement.classList.replace('light', 'dark'))
      if (width < 768) await page.setViewportSize({ width: 360, height: 640 })
      await page.waitForTimeout(300); await fits()
      assert.equal(await card.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(10, 10, 18)', 'dark theme')
      await shot('3-sifre-yok-koyu' + (width < 768 ? '-360' : ''))
      await page.evaluate(() => document.documentElement.classList.replace('dark', 'light'))
      await page.setViewportSize({ width, height: 900 })
      await send('bayat')
      await card.getByText('“Facebook ile devam et” düğmesine yeniden basın').waitFor()
      await card.locator('input[autocomplete="username"]').waitFor()
      await step.waitFor({ state: 'detached' })
      await page.waitForTimeout(300); await shot('4-oturum-bitti')
      await clean()
    })

    await scenario('closing while the link request is in flight signs nobody in', async () => {
      await google()
      gate = {}; gate.promise = new Promise(resolve => { gate.release = resolve })
      const answered = page.waitForResponse(r => r.url().endsWith('/api/auth/social') && r.request().postDataJSON().action === 'link')
      await send(PASSWORD)
      await button('Bağlanıyor...').waitFor()
      await page.keyboard.press('Escape')
      await card.waitFor({ state: 'detached' })
      gate.release(); await answered; gate = null
      await page.waitForTimeout(400)
      assert.equal(await page.evaluate(() => localStorage.getItem('th_user')), null)
      await open()
      await formIntro().waitFor()
      assert.equal(await step.count(), 0, 'the step is not back')
    })

    await scenario('Şifremi unuttum opens the reset page', async () => {
      await google(); await button('Şifremi unuttum').click()
      await page.waitForURL('**/sifremi-unuttum')
      await clean()
      await page.goto(origin + '/'); await page.waitForTimeout(800)
    })

    await scenario('wrong password, then the right one: signed in', async () => {
      await open(); await google()
      await send('yanlis'); await card.getByText('Şifre hatalı.').waitFor(); await focused()
      await step.fill(PASSWORD); await page.keyboard.press('Enter')
      await page.waitForURL('**/hizmet-sec')
      const user = await page.evaluate(() => JSON.parse(localStorage.getItem('th_user')))
      assert.deepEqual([user.id, user.jwt, user.name], [21, 'jwt-linked', 'Ayşe Yılmaz'])
      const last = calls.at(-1)
      assert.deepEqual([last.provider, last.action, Object.keys(last.body).sort(), last.body.password], ['google', 'link', ['idToken', 'password'], PASSWORD])
      await clean(); await page.waitForTimeout(500); await shot('5-giris-yapildi')
    })
    assert.deepEqual({ errors, blocked }, { errors: [], blocked: [] })
    console.log(width, 'PASS social link: all scenarios')
  } finally { await context.close() }
}

async function main() {
  const { chromium } = require('playwright')
  fs.mkdirSync(out, { recursive: true })
  const listen = server => new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
  })
  const mock = { handler: null }
  const strapi = http.createServer((req, res) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      let body = null
      try { body = JSON.parse(Buffer.concat(chunks).toString()) } catch {}
      const reply = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) }
      if (!mock.handler) return reply({})
      void mock.handler(new URL(req.url, 'http://localhost').pathname, body, req.headers.authorization || '', reply)
    })
  })
  process.env.STRAPI_API_URL = await listen(strapi) + '/api'
  process.env.NODE_ENV = 'production'
  const app = require('next')({ dev: false, hostname: '127.0.0.1' })
  const server = http.createServer(app.getRequestHandler())
  await app.prepare()
  const origin = await listen(server)
  const browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
  try { await run(browser, origin, Number(process.argv[3]), mock) } finally { await browser.close() }
}

if (require.main === module) {
  // One child per width: its own Next process, so its own rate-limit counters (10 link requests a minute).
  if (process.argv[2] === '--child') main().then(() => process.exit(0), error => { console.error(error); process.exit(1) })
  else {
    const { spawnSync } = require('node:child_process')
    const widths = process.argv.slice(2).length ? process.argv.slice(2) : ['390', '1366']
    const codes = widths.map(width => spawnSync(process.execPath, [__filename, '--child', width], { stdio: 'inherit', env: process.env }).status)
    console.log('[parent]', JSON.stringify(Object.fromEntries(widths.map((w, i) => [w, codes[i]]))))
    process.exit(codes.some(code => code !== 0) ? 1 : 0)
  }
}
