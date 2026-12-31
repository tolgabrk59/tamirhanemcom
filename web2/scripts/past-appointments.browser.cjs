// Loopback-only probe for P13 PB: the history summary, rating badge and the exact mobile removal dialog,
// for a customer (light and dark theme) and for a business.
// Every API call is answered locally; no external request is allowed. `PROBE_WIDTH=390 node ...`
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'past-appointments')
const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash' }
const customer = { id: 71, username: 'musteri', name: 'Test Müşteri', phone: '5550100', jwt: 'fixture-musteri', services: [] }
const business = { id: 73, username: 'isletme', name: 'Test Sahip', phone: '5550102', jwt: 'fixture-isletme', services: [shop] }
const slot = { date: '2026-11-12', timeSlot: '10:00-11:00' }
const done = (id, patch = {}) => ({
  id, status: 'Tamamlandı', appointmentDate: slot.date, timeSlot: slot.timeSlot, panelSlot: slot,
  serviceId: 11, serviceName: 'Motor Merkezi', vehicleBrand: 'Fiat',
  vehicleModel: 'Egea', vehiclePlate: '34 ABC ' + id, services: ['Dış Yıkama'], serviceKeys: ['dis_yikama'],
  price: 350, paid: 'paid', refund: '', paymentMethod: 'card', mine: 71, noShowMarked: false,
  archivedByUser: false, archivedByService: false, hiddenByUser: false, hiddenByService: false,
  estimated: 30, reported: false, review: false, rebookUntil: '', percent: 0,
  createdAt: '2026-11-10T00:00:00.000Z', ...patch,
})
const customerRows = [done(51), done(52), done(53, { status: 'İptal', price: 120 }), done(54)]
const businessRows = [done(61, { customerName: 'Örnek Müşteri' }), done(62, { customerName: 'Örnek Müşteri' })]

async function open(browser, origin, width, name, user, rows, scenario, theme = 'light') {
  fs.mkdirSync(out, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  const writes = []
  const bad = []
  const removed = new Set()
  const state = { writes, wrongField: false }
  page.on('pageerror', error => errors.push(page.url() + ' ' + error.message))
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin === origin && response.status() >= 400) bad.push(response.status() + ' ' + url.pathname)
  })
  await context.addInitScript(([value, mode]) => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('tamirhanem-theme', mode)
    localStorage.setItem('th_user', JSON.stringify(value))
  }, [user, theme])
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const json = (body, status = 200) => route.fulfill({ status, json: body })
    const target = url.searchParams.get('path')
    if (request.method() !== 'GET') {
      const body = request.postDataJSON()
      writes.push([request.method() + ' ' + (target || url.pathname), body])
      const id = Number(/^appointments\/(\d+)\/hide-history$/.exec(target || '')?.[1])
      if (!id) return json({ success: true, data: {} })
      if (state.wrongField) return json({ success: true, hiddenField: 'hidden_by_other', data: { id } })
      removed.add(id)
      return json({ success: true, hiddenField: 'hidden_by_' + body.scope, data: { id } })
    }
    if (target === 'account') return json({ id: user.id, services: user.services, service: user.services[0] || null })
    if (url.pathname === '/api/user/appointments') return json({ success: true, data: rows.filter(row => !removed.has(row.id)) })
    if (url.pathname === '/api/user/ratings') {
      return json({ success: true, data: [{ appointmentId: 51, rating: 4 }, { appointmentId: 54, rating: 0 }] })
    }
    if (target === 'support-conversations/my') return json({ success: true, categoryStats: {}, totalUnread: 0 })
    if (target === 'notifications/preferences') return json({ data: { masterEnabled: true, categorySettings: {} } })
    if (target === 'legal-consent/status') return json({ success: true, data: { documents: [] } })
    return json({ success: true, data: [], disabled: [], features: { paymentMode: 'lead_gen' } })
  })
  try {
    await page.goto(origin + '/profilim/randevular/gecmis', { waitUntil: 'domcontentloaded' })
    await scenario(page, state)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
    assert.deepEqual(errors, [])
    assert.deepEqual(bad, [])
    console.log(width, 'PASS', name)
  } catch (error) {
    console.error('past-appointments', width, name, 'FAIL', { url: page.url(), errors, writes, bad })
    await page.screenshot({ path: path.join(out, `${width}-FAIL-${name}.png`) }).catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

const summaryOf = page => page.getByRole('region', { name: 'Geçmiş özeti' })
const filter = (page, name) => page.getByRole('group', { name: 'Geçmiş filtresi' }).getByRole('button', { name })
const cards = page => page.locator('[id^="appointment-"]')
// Tiles read "value, label"; the text is compared whole, so a changed number cannot hide.
const text = async locator => (await locator.innerText()).replace(/\s+/g, ' ').trim()

async function removal(page, state, width, name, id, scope) {
  const card = page.locator('#appointment-' + id)
  // Görsel 3: from lg the removal is in the "⋯" menu of the card.
  const press = async () => {
    if (width < 1024) return card.getByRole('button', { name: 'Geçmişten kaldır', exact: true }).click()
    assert.equal(await card.getByRole('button', { name: 'Geçmişten kaldır', exact: true }).count(), 0)
    await card.getByRole('button', { name: 'Diğer işlemler', exact: true }).click()
    await card.getByRole('menuitem', { name: 'Geçmişten kaldır', exact: true }).click()
  }
  const dialog = page.getByRole('alertdialog')
  await press()
  await dialog.getByRole('heading', { name: 'Randevuyu Kaldır', exact: true }).waitFor()
  assert.equal(await dialog.getByText('Bu randevu listenizden kaldırılacaktır.', { exact: true }).count(), 1)
  await page.screenshot({ path: path.join(out, `${width}-${name}-pencere.png`) })
  await dialog.getByRole('button', { name: 'İptal', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.waitForTimeout(300)
  assert.deepEqual(state.writes, [], 'İptal sends nothing')
  assert.equal(await card.count(), 1)
  // An answer for another field is no confirmation: the row stays.
  state.wrongField = true
  await press()
  await dialog.getByRole('button', { name: 'Kaldır', exact: true }).click()
  await page.getByText('Randevu kaldırılamadı. Listeyi yenileyin.').waitFor()
  assert.equal(await card.count(), 1, 'an unconfirmed removal keeps the row')
  state.wrongField = false
  await press()
  await dialog.getByRole('button', { name: 'Kaldır', exact: true }).click()
  await card.waitFor({ state: 'detached' })
  const write = ['POST appointments/' + id + '/hide-history', { scope }]
  assert.deepEqual(state.writes, [write, write])
  await page.getByText('Randevu geçmişten kaldırıldı.').waitFor()
}

module.exports = async function run(browser, origin, width) {
  await open(browser, origin, width, 'musteri', customer, customerRows, async (page, state) => {
    await page.locator('#appointment-51').getByText('4/5', { exact: true }).waitFor()
    const all = await text(summaryOf(page))
    assert.equal(all, 'Yıkama karnen İlk randevu: Kasım 2026 3 yıkama 1.050,00 ₺ harcama 1 puan bekliyor En sık: Motor Merkezi 3 kez')
    const rated = page.locator('#appointment-51')
    assert.equal((await text(rated)).split('4/5').length - 1, 1, 'the rating is shown once')
    assert.equal(await rated.getByText('Değerlendirildi', { exact: true }).count(), 1)
    assert.equal(await rated.getByText('Puanlandı', { exact: true }).count(), 0)
    assert.equal(await page.locator('#appointment-54').getByText('Puanlandı', { exact: true }).count(), 1, 'rated without a known value')
    assert.equal(await page.locator('#appointment-52').getByText('Puanlandı', { exact: true }).count(), 0)
    await page.screenshot({ path: path.join(out, `${width}-musteri.png`), fullPage: true })
    for (const [name, count] of [[/^Tamamlanan/, 3], [/^Puan bekleyen/, 1], [/^İptal/, 1], [/^Tümü/, 4]]) {
      await filter(page, name).click()
      assert.equal(await cards(page).count(), count, 'cards of ' + name)
      assert.equal(await text(summaryOf(page)), all, 'the summary does not follow ' + name)
    }
    await removal(page, state, width, 'musteri', 51, 'user')
  })

  await open(browser, origin, width, 'isletme', business, businessRows, async (page, state) => {
    await page.locator('#appointment-61').waitFor()
    const all = await text(summaryOf(page))
    assert.equal(all, 'Servis karnesi İlk randevu: Kasım 2026 2 işlem 700,00 ₺ ciro 0 iptal / gelmedi')
    await page.screenshot({ path: path.join(out, `${width}-isletme.png`), fullPage: true })
    await filter(page, /^İptal/).click()
    await page.getByText('Bu filtrede randevu yok.').waitFor()
    assert.equal(await cards(page).count(), 0)
    assert.equal(await text(summaryOf(page)), all, 'the summary stays over an empty filter')
    await filter(page, /^Tümü/).click()
    await removal(page, state, width, 'isletme', 61, 'service')
  })

  await open(browser, origin, width, 'koyu', customer, customerRows, async page => {
    const value = page.locator('#appointment-51').getByText('4/5', { exact: true })
    await value.waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'dark theme')
    const look = await value.evaluate(node => ({
      text: getComputedStyle(node).color,
      box: getComputedStyle(node.parentElement).backgroundColor,
      star: getComputedStyle(node.parentElement.querySelector('svg')).color,
    }))
    const light = color => {
      const [r, g, b] = color.match(/[\d.]+/g).map(Number).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const pair = [light(look.text), light(look.box)].sort((a, b) => b - a)
    const ratio = (pair[0] + 0.05) / (pair[1] + 0.05)
    console.log(width, 'dark rating row', JSON.stringify(look), 'contrast', ratio.toFixed(2))
    assert.ok(ratio >= 4.5, 'readable rating text')
    assert.equal(look.star, 'rgb(229, 176, 0)', 'yellow stars')
    await value.scrollIntoViewIfNeeded()
    await page.screenshot({ path: path.join(out, `${width}-koyu.png`), fullPage: true })
  }, 'dark')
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
    process.env.STRAPI_API_TOKEN = 'loopback-fixture'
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
