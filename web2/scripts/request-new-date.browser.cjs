// Loopback-only integration probe for the "Başka Tarih İste" guard on the profile appointment list.
// Exported like scripts/damage-report.browser.cjs: runRequestNewDate(browser, origin, width, state)
// against an isolated production build and the fixture Strapi. `node scripts/request-new-date.browser.cjs`
// boots both itself. No real backend is contacted (STRAPI_API_URL is a 127.0.0.1 mock).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/request-new-date'
const user = { id: 71, jwt: 'fixture-a', username: 'Test A', phone: 'fixture' }
const BLOCK = 'Yeni tarih talebi gönderilemedi'
const SENT = 'Servise yeni tarih talebiniz iletildi'

module.exports = async function runRequestNewDate(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash', is_insured: false }
  const base = id => ({
    id, user: { id: 71 }, service: shop, status: 'Tarih Belirlendi', createdAt: '2026-12-10T10:00:00.000Z',
    appointmentDate: '2026-12-20', timeSlot: '10:00-11:00', matchedDate: [{ date: '2026-12-20', timeSlot: '10:00-11:00' }],
    selected_services: [], total_price: 0, payment_status: 'pending', date_proposal_count: 1,
  })
  const rows = [
    // Backend restores these two days and lifecycles.js would answer 500.
    { ...base(31), customer_preferred_slots: [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-19', timeSlot: '12:00-13:00' }] },
    // Same day, two times: valid.
    { ...base(32), customer_preferred_slots: [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-18', timeSlot: '12:00-13:00' }] },
    // No stored preference: matchedDate is restored, valid.
    { ...base(33), customer_preferred_slots: [] },
  ]
  const writes = { posts: [], dialogs: [], unexpected: [] }
  state.newDate = writes
  state.search = async (req, p, id, reply) => {
    const url = new URL(req.url, 'http://localhost')
    if (req.method !== 'GET') {
      let body = ''
      for await (const chunk of req) body += chunk
      const action = p === '/api/mobil' ? url.searchParams.get('path') : p.replace(/^\/api\//, '')
      writes.posts.push({ method: req.method, path: action, body, auth: req.headers.authorization })
      const match = /^appointments\/(\d+)\/(request-new-date|accept)$/.exec(action || '')
      if (req.method === 'POST' && match) {
        const row = rows.find(r => r.id === Number(match[1]))
        if (match[2] === 'accept') row.status = 'Onaylandı'
        return reply(match[2] === 'accept'
          ? { appointment: { ...row, status: 'Onaylandı' } }
          : { remainingProposals: 2, message: 'ok' })
      }
      writes.unexpected.push(req.method + ' ' + action)
      return reply({}, 405)
    }
    if (p === '/api/users/me') return reply({ id: 71, services: [] })
    if (p === '/api/appointments') return reply({ data: rows })
    const detail = rows.find(row => p === '/api/appointments/' + row.id)
    if (detail) return reply({ data: detail })
    const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
    if (p === '/api/ratings' || p === '/api/notifications') return reply(emptyPage)
    if (p === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
    if (p === '/api/wallets/me') return reply({ data: { balance: 0 } })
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
  // Accept every confirm so a request that *does* go out is observed as a POST, not a dismissal.
  page.on('dialog', async dialog => {
    writes.dialogs.push(dialog.message())
    await dialog.accept()
  })
  await context.addInitScript(user => localStorage.setItem('th_user', JSON.stringify(user)), user)
  // From lg the list is two columns (PD): the article is the pane of the selected row, so asking for a
  // card first selects its row; the assertions stay the same.
  const card = id => {
    const article = page.locator('#appointment-' + id)
    if (width < 1024) return article
    const row = page.locator('#appointment-row-' + id)
    const pick = () => (async () => { if (!(await article.count())) await row.click() })()
    const BUILDS = /^(getBy|locator$|filter$|first$|last$|nth$|and$|or$)/
    const wrap = target => new Proxy(target, {
      get(object, key) {
        const value = object[key]
        if (typeof value !== 'function') return value
        if (typeof key !== 'string' || key.startsWith('_') || key === 'page' || key === 'toString') return value.bind(object)
        // Building a locator touches nothing; every read, action and wait first has its row chosen.
        if (BUILDS.test(key)) return (...args) => wrap(value.apply(object, args))
        return async (...args) => {
          // A wait for a vanished record must not choose its row again.
          if (!(key === 'waitFor' && ['detached', 'hidden'].includes(args[0]?.state))) await pick()
          return value.apply(object, args)
        }
      },
    })
    return wrap(article)
  }
  const status = text => page.getByRole('status').filter({ hasText: text })
  // E11: the result is a window (title, message, Tamam); its message is not repeated in a status line,
  // and Tamam returns the focus to the button that started the action, or to the card when the button is gone.
  const result = async (id, title) => {
    const box = page.getByRole('alertdialog')
    await box.waitFor()
    assert.equal(await box.getByRole('heading').innerText(), title)
    const message = await box.locator('#app-alert-message').innerText()
    assert.equal(await status(SENT).count(), 0, 'the message is not repeated in a status line')
    assert.deepEqual(await box.getByRole('button').allInnerTexts(), ['Tamam'])
    await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    await box.getByRole('button', { name: 'Tamam' }).click()
    await box.waitFor({ state: 'detached' })
    const focus = await page.evaluate(card => {
      const active = document.activeElement, article = document.getElementById('appointment-' + card)
      return active === article ? 'card' : active && article && article.contains(active) ? 'button:' + active.textContent.trim() : 'elsewhere:' + (active && active.tagName)
    }, id)
    return { message, focus }
  }
  const newDate = id => card(id).getByRole('button', { name: 'Başka Tarih İste (iptal etmeden)' })
  const openReject = async id => {
    const details = card(id).locator('summary').filter({ hasText: 'Reddet' }).locator('xpath=ancestor::details[1]')
    if ((await details.getAttribute('open')) === null) await details.locator('summary').click()
  }
  const settle = async predicate => {
    for (let i = 0; !predicate() && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50))
    assert.ok(predicate(), 'expected request did not arrive')
    await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    await page.waitForTimeout(200)
  }
  try {
    await page.goto(origin + '/profilim/randevular')
    await card(31).waitFor()
    for (const id of [31, 32, 33]) {
      assert.equal(await card(id).getByRole('button', { name: 'Onayla' }).count(), 1)
      await openReject(id)
      assert.equal(await newDate(id).isEnabled(), true)
      assert.equal(await card(id).getByRole('button', { name: 'Evet, Reddet' }).count(), 1)
      assert.match(await card(id).innerText(), /20\.12\.2026 · 10:00-11:00/, 'current proposal stays visible')
    }
    // Multi-day: localized explanation, no confirm, no request, nothing mutated.
    // From lg only the chosen row has a pane: after the loop ended on 33, row 31 must be chosen (and its Reddet details opened) again.
    await openReject(31)
    await newDate(31).click()
    await status(BLOCK).waitFor()
    assert.equal(writes.dialogs.length, 0)
    assert.equal(writes.posts.length, 0)
    assert.ok((await status(BLOCK).innerText()).includes('Randevunuz ve mevcut öneri değişmedi'))
    // Mobile list card (CarWashMyAppointments.tsx 4165-4174): the first date carries a star (its word stays for a screen reader), each next
    // one an "Alternatif" chip without a number.
    const first = card(31).locator('p').filter({ hasText: 'Tercihiniz · 18.12.2026 · 10:00-11:00' })
    assert.equal(await first.count(), 1)
    // 5702afb: the star is the mobile app's IonStar (one-colour icon of @/components/icons/mobil, class "lucide"), not lucide-react's.
    const star = first.locator('svg.lucide')
    assert.equal(await star.count(), 1, 'one star on the first date')
    assert.equal(await card(31).locator('svg.lucide-star').count(), 0)
    // 4172-4174 with getStatusTone 3051-3052: the star takes the tone of its status, "Tarih Belirlendi" #3B82F6 (set inline on
    // the svg; the IonStar path is filled with currentColor, the svg element itself stays fill none).
    assert.deepEqual(await star.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el.querySelector('path')).fill]),
      ['rgb(59, 130, 246)', 'rgb(59, 130, 246)'], 'the star in the tone of its status')
    assert.equal(await card(31).getByText('Alternatif', { exact: true }).count(), 1)
    assert.equal(await card(31).getByText('19.12.2026 · 12:00-13:00').count(), 1)
    assert.doesNotMatch(await card(31).innerText(), /Alternatif \d/)
    // Same day with two times: the normal request goes through and reports the remaining quota.
    await openReject(32)
    await newDate(32).click()
    const sent = await result(32, 'İletildi')
    assert.match(writes.dialogs[0], /Başka Tarih İste/)
    assert.equal(writes.posts.length, 1)
    assert.equal(writes.posts[0].path, 'appointments/32/request-new-date')
    assert.equal(writes.posts[0].method, 'POST')
    assert.equal(writes.posts[0].auth, 'Bearer fixture-a')
    assert.equal(sent.message, SENT + '. Servisin kalan öneri hakkı: 2.')
    assert.equal(sent.focus, 'button:Başka Tarih İste (iptal etmeden)')
    // Fallback to the matched proposal: also valid.
    await openReject(33)
    await newDate(33).click()
    await settle(() => writes.posts.length === 2)
    await result(33, 'İletildi')
    assert.deepEqual(writes.posts.map(p => p.path), ['appointments/32/request-new-date', 'appointments/33/request-new-date'])
    // Accept stays intact on the blocked card.
    await card(31).getByRole('button', { name: 'Onayla' }).click()
    await settle(() => writes.posts.length === 3)
    assert.equal(writes.posts[2].path, 'appointments/31/accept')
    assert.equal(await status(BLOCK).count(), 0)
    assert.deepEqual(writes.unexpected, [])
    assert.deepEqual(errors, [])
    fs.writeFileSync(
      path.join(out, `request-new-date-${width}.json`),
      JSON.stringify({ width, posts: writes.posts.map(p => p.path), dialogs: writes.dialogs.length }, null, 2),
    )
    console.log(width, 'PASS request-new-date: multi-day blocked without POST, same-day and fallback requests sent, accept intact')
  } catch (error) {
    fs.writeFileSync(
      path.join(out, `request-new-date-${width}.png`),
      await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)),
    )
    console.error('request-new-date', width, { errors, writes }, (await page.locator('main').innerText().catch(() => '')).slice(0, 600))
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
    const mock = http.createServer(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost')
      const reply = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      if (state.search) return state.search(req, pathname, 71, reply)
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
