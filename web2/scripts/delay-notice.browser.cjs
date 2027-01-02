// Loopback-only probe for the delay box of the customer appointment card (AppointmentList.tsx CustomerStatusBox with
// delayNotice of appointmentRules.ts): a confirmed visit whose customer reported a delay reads "Gecikmeli" once its
// time has come and draws the box of the mobile card in three phases — "Gecikme bildiriminiz aktif" until the delay
// ends, "Gecikme süreniz doldu" during the 15 minute grace, "Ek süreniz doldu" after it — with the badge "MM:SS" at
// second steps while a phase has time left (AppointmentCountdowns.tsx 436-460, 555-575) and "+<delay> dk" on the date
// line (3561-3562). The page clock is frozen per browser context (addInitScript), so nothing depends on the real
// time: the visit is two days ahead and the clock is 31, 45 and 60 minutes past its start. A visit of the same slot
// without a delay report and the business account (the same row) draw no box. Every API call is answered locally and
// no request leaves the loopback.
// `node scripts/delay-notice.browser.cjs` runs 390 and 1366; `PROBE_WIDTH=390 node scripts/delay-notice.browser.cjs` one.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'delay-notice')
const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash' }
const customer = { id: 71, username: 'musteri', name: 'Test Müşteri', phone: '5550100', jwt: 'fixture-musteri', services: [] }
const business = { id: 73, username: 'isletme', name: 'Test Sahip', phone: '5550102', jwt: 'fixture-isletme', services: [shop] }
const DAY = 86400000, MINUTE = 60000
// Two days ahead; the frozen clock is what makes it a visit that has started.
const date = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10)
// visitStart (appointmentRules.ts 122-127): the first hour of the slot, at the fixed +03:00 of the API.
const start = Date.parse(date + 'T10:00:00+03:00')
// The customer reported a 30 minute delay 10 minutes after the start (canReportDelay allows 30): the delay ends at
// +40 and the 15 minute grace at +55 (earliestNoShow: max(start, delayReportedAt) + delay + 15 min).
const DELAY = 30
const reported = new Date(start + 10 * MINUTE).toISOString()
const visit = (id, patch = {}) => ({
  id, status: 'Onaylandı', appointmentDate: date, timeSlot: '10:00-11:00', panelSlot: { date, timeSlot: '10:00-11:00' },
  serviceId: 11, serviceName: 'Motor Merkezi', vehicleBrand: 'Fiat', vehicleModel: 'Egea', vehiclePlate: '34 ABC ' + id,
  services: ['Dış Yıkama'], serviceKeys: ['dis_yikama'], price: 350, paid: 'paid', refund: '', paymentMethod: 'card',
  mine: 71, customerName: 'Müşteri ' + id, noShowMarked: false, archivedByUser: false, archivedByService: false,
  hiddenByUser: false, hiddenByService: false, estimated: 30, reported: false, review: false, rebookUntil: '', percent: 0,
  createdAt: new Date(Date.now() - DAY).toISOString(), ...patch,
})
const rows = [
  visit(1, { delay: DELAY, delayReportedAt: reported }), // "Gecikmeli": the box of this probe
  visit(2), // the same slot without a delay report: started, "İşlem Bekliyor", no box
]
// delayNotice (appointmentRules.ts 148-158) and delayRemainingLabel with the numbers above; the last phase draws no badge.
const phases = [
  { name: 'aktif', after: 31, title: 'Gecikme bildiriminiz aktif', time: '09:00' },
  { name: 'sure-doldu', after: 45, title: 'Gecikme süreniz doldu', time: '10:00' },
  { name: 'ek-sure-doldu', after: 60, title: 'Ek süreniz doldu', time: '' },
]
const payment = rol => ({
  rol, odemeAraci: 'kart', kanal: null, asama: 'tamamlandi', baslik: 'Ödendi', aciklama: '',
  adimlar: [{ key: 'odeme', label: 'Ödeme', durum: 'tamam', zaman: null, not: null }],
  tutarlar: null, geriSayim: null, iade: null, iptalOnizleme: null, durduruldu: null,
})

// One browser context per scenario: its own session, its own frozen clock and its own copy of the rows.
async function open(browser, origin, width, state, name, user, list, now, scenario) {
  fs.mkdirSync(out, { recursive: true })
  const served = list.map(row => ({ ...row }))
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = [], bad = [], gets = [], writes = [], outside = [], consoleErrors = []
  page.on('pageerror', error => {
    const line = page.url() + ' ' + error.message
    errors.push(line)
    if (Array.isArray(state.errors)) state.errors.push(line)
  })
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin === origin && response.status() >= 400) bad.push(response.status() + ' ' + url.pathname)
  })
  await context.addInitScript(([value, fixed]) => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('tamirhanem-theme', 'light')
    localStorage.setItem('th_user', JSON.stringify(value))
    // The page clock stops at `fixed` (plus window.__clockOffset, which a probe may set to let it move): Date.now() and
    // new Date() always answer it; timers run on.
    const RealDate = Date
    window.Date = class extends RealDate {
      constructor(...args) { if (args.length === 0) super(fixed + (window.__clockOffset || 0)); else super(...args) }
      static now() { return fixed + (window.__clockOffset || 0) }
    }
  }, [user, now])
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) { outside.push(url.hostname); return route.abort() }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const json = (body, status = 200) => route.fulfill({ status, json: body })
    const target = url.searchParams.get('path') || url.pathname.slice(5)
    // A write is answered like the API; the list of this probe only writes by itself for the business (see below).
    if (request.method() !== 'GET') { writes.push(request.method() + ' ' + target); return json({ success: true, data: {} }) }
    gets.push(target)
    if (target === 'account') return json({ id: user.id, services: user.services, service: user.services[0] || null })
    // The list primes payment data in one batch; a per-visit read answers the same shape.
    if (target === 'appointments-odeme-durumu') {
      const rol = url.searchParams.get('rol') === 'musteri' ? 'musteri' : 'servis'
      const data = {}
      for (const id of (url.searchParams.get('ids') || '').split(',').filter(Boolean)) data[id] = payment(rol)
      return json({ success: true, data })
    }
    if (/^appointments\/\d+\/odeme-durumu/.test(target)) return json({ success: true, data: payment('servis') })
    if (url.pathname === '/api/user/appointments') {
      const service = Number(url.searchParams.get('serviceId'))
      return json({ success: true, data: service ? served.filter(row => row.serviceId === service) : served })
    }
    return json({ success: true, data: [], disabled: [], features: { paymentMode: 'lead_gen' } })
  })
  try {
    await scenario(page)
    // (f) the page keeps its width, raises no error and gets no 4xx/5xx from its own origin.
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
    assert.deepEqual(errors, [], 'no page error')
    assert.deepEqual(bad, [], 'no 4xx/5xx answer')
    console.log(width, 'PASS', name, writes.length ? 'writes: ' + writes.join(', ') : 'no writes')
  } catch (error) {
    console.error('delay-notice', width, name, 'FAIL', { url: page.url(), errors, bad, writes, outside, gets, consoleErrors })
    await page.screenshot({ path: path.join(out, `${width}-FAIL-${name}.png`) }).catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

const wide = width => width >= 1024
const card = (page, id) => page.locator('#appointment-' + id)
// The box of a card (CustomerStatusBox `box`): its title, how the title is drawn, its time line and its note; null
// when the card has no box (a card's only strong.uppercase is that title).
const boxOf = (page, id) => card(page, id).evaluate(node => {
  const title = node.querySelector('strong.uppercase')
  if (!title) return null
  const box = title.parentElement
  return {
    title: title.textContent, drawn: getComputedStyle(title).textTransform,
    time: [...box.querySelectorAll(':scope > span')].map(span => span.textContent).join(' '),
    note: box.querySelector('p')?.textContent || '',
  }
})
// From lg the list is two columns and only the chosen row's card is in the DOM: choose it like a reader would.
async function showCard(page, width, id) {
  if (!wide(width)) { await card(page, id).waitFor(); return }
  const row = page.locator('#appointment-row-' + id)
  await row.waitFor()
  await row.click()
  await page.waitForFunction(id => document.querySelector('article[id^="appointment-"]')?.id === 'appointment-' + id, id)
  assert.equal(await page.locator('article[id^="appointment-"]').count(), 1, 'one detail in the DOM')
  assert.equal(await row.getAttribute('aria-current'), 'true')
}

// (a)-(d) one phase of the delay: the box on the delayed card, none on the card without a delay report.
async function phase(page, origin, width, { name, title, time }) {
  await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
  await showCard(page, width, 1)
  await card(page, 1).locator('strong.uppercase').waitFor()
  // The badge reads the words of the mobile card (carwashStatus.ts 158-159): "GECİKMELİ".
  await card(page, 1).getByText('GECİKMELİ', { exact: true }).waitFor()
  // The capitals of the title are Turkish (i -> İ) only under lang="tr".
  const lang = await page.evaluate(() => document.documentElement.lang)
  assert.ok(/^tr/i.test(lang), 'html lang="tr": ' + lang)
  const box = await boxOf(page, 1)
  assert.ok(box, 'the delay box is drawn')
  assert.equal(box.title, title, 'title of the phase')
  assert.equal(box.drawn, 'uppercase', 'the title is drawn in capitals')
  assert.equal(box.time, time, 'time line of the phase')
  assert.doesNotMatch(box.time, /(^|\s)0dk(\s|$)/, 'no 0dk')
  assert.ok(box.note.length >= 20, 'the note of the phase')
  // (b) Mobile 3561-3562 (4178-4188): "+30 dk" follows the time of the date line of the customer card.
  assert.equal(await card(page, 1).locator('strong', { hasText: /^\+30 dk$/ }).count(), 1, 'the date line carries "+30 dk"')
  await page.screenshot({ path: path.join(out, `${width}-${name}.png`), fullPage: true })
  // (c) The badge counts in seconds through the list clock (nextVisitChange wakes it at the next whole second, no timer of
  // its own): one second later the first phase reads one second less.
  if (name === 'aktif') {
    await page.evaluate(() => { window.__clockOffset = 1000 })
    await card(page, 1).locator('span.tabular-nums', { hasText: /^08:5\d$/ }).waitFor()
  }
  await showCard(page, width, 2)
  assert.equal(await boxOf(page, 2), null, 'no box on the card without a delay report')
  assert.equal(await card(page, 2).locator('strong.uppercase').count(), 0)
}

// (e) the business account: the same row has no box; its delay is a line of the card.
async function businessCard(page, origin, width) {
  await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
  await showCard(page, width, 1)
  await card(page, 1).getByText(DELAY + ' dk gecikme bildirildi', { exact: true }).waitFor()
  assert.equal(await boxOf(page, 1), null, 'no box on the business card')
  assert.equal(await card(page, 1).getByText('GECİKMELİ', { exact: true }).count(), 0, 'the business card does not read GECİKMELİ')
  await page.screenshot({ path: path.join(out, `${width}-isletme.png`), fullPage: true })
}

// scripts/inbox.browser.cjs drives its option modules with (browser, origin, width, state); run-probes.sh runs this
// one alone (390 and 1366 in one process), PROBE_WIDTH picks a single width.
module.exports = async function testDelayNotice(browser, origin, width, state = { errors: [] }) {
  for (const step of phases) {
    await open(browser, origin, width, state, step.name, customer, rows, start + step.after * MINUTE,
      page => phase(page, origin, width, step))
  }
  // Thirty minutes past the start the business list reports a late service start by itself (AppointmentList.tsx
  // 821-880); the POST is answered locally and shows in the PASS line as "writes".
  await open(browser, origin, width, state, 'isletme', business, rows, start + 31 * MINUTE, page => businessCard(page, origin, width))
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
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
    process.env.STRAPI_API_TOKEN = 'fixture'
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
