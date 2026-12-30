'use strict'
// Loopback-only probe of the card payment on the real /randevu page (production build, real Next API routes, a mock
// Strapi). www.nomupay.com.tr and api.tamirhanem.net are answered by Playwright; nothing leaves 127.0.0.1.
// `PROBE_WIDTH=390 node scripts/card-payment.browser.cjs` runs one width; without it 390, 820 and 1366.
//
// BOOKING : wizard -> one initialize-card -> form with the summary; forged messages ignored; leave dialog; reload before
//           the second load shows the form again; failed -> "Tekrar Dene" -> wizard -> a second initialize-card.
// A       : bank 303 -> our page in the frame posts {odeme:id}; the server still says pending: no success, the frame stays;
//           then consumed -> ONAYLANDI. B: the same with the provider's own page and message.
// C       : no message at all: the status poll finds the result.
// RELOAD  : after the second load the form is not offered again; the status is asked.
// NEW TAB : the frame is removed; the return asks the server; still pending -> neutral screen without a new payment.
// REFUND, UNPAID (?appointment= 404), FOREIGN (?id= 404), OUTAGE (?id= 500), GUEST FRAME (no session inside the frame).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'card-payment')
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const USER = { id: 72, username: 'musteri', name: 'Test Müşteri', phone: '5550100', services: [] }
// api/payment/status reads the user id from the token body.
const JWT = ['fixture', Buffer.from(JSON.stringify({ id: USER.id })).toString('base64url'), 'fixture'].join('.')
const BANK = 'https://www.nomupay.com.tr'
const PROVIDER = 'https://api.tamirhanem.net'
const TICKET = BANK + '/pgate/tr/creditcard/pay?ticket=fixture'
const APPOINTMENT = 7
const price = (value, duration) => ({ otomobil: { active: true, price: value, duration } })
const SHOP = { id: 990, attributes: { name: 'Işıltı Oto Yıkama', location: 'Şeyhsinan Mah., Çorlu', district: 'Çorlu', city: 'Tekirdağ', service_type: 'car_wash', latitude: '41.16', longitude: '27.8',
  rating: 4.1, ratingCount: 12, is_open_24_7: true, is_insured: true, available: true, supports_all_vehicles: true, categories: { data: [{ id: 1, attributes: { name: 'Dış Yıkama' } }] },
  car_wash_pricing: { dis_yikama: price(300, 30), motor_yikama: price(250, 20) } } }
const CATEGORIES = [{ id: 1, name: 'Dış Yıkama', slug: 'dis-yikama' }, { id: 2, name: 'Motor Yıkama', slug: 'motor-yikama' }]
const VEHICLE = { id: 4, attributes: { brand: 'SEAT', model: 'Arona', plate: 'TEST', year: 2022, fuelType: 'Benzin', vehicle_type: 'otomobil' } }
const DATE = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
const FLAGS = { service_types: Object.fromEntries(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'].map(key => [key, { enabled: true }])) }

// The server's side of the payment. Every scenario starts with reset().
const server = {}
const reset = () => Object.assign(server, { nextId: 45, records: {}, started: [], writes: [], asked: [], appointment: { status: 200, payment_status: 'paid' } })
const record = (id, patch) => { server.records[id] = { status: 'pending', amount: 550, redirectUrl: TICKET, appointmentId: null, error: null, ...server.records[id], ...patch } }
reset()

const mock = http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1')
  const reply = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) }
  let body = ''
  for await (const chunk of req) body += chunk
  if (req.method === 'POST' && pathname === '/api/payment/initialize-card') {
    const id = server.nextId++
    server.started.push(JSON.parse(body))
    record(id, {})
    return reply({ success: true, pendingPaymentId: id, paymentData: { redirectUrl: TICKET } })
  }
  if (req.method !== 'GET') { server.writes.push(req.method + ' ' + pathname); return reply({}, 405) }
  const pending = pathname.match(/^\/api\/payment\/pending\/(\d+)$/)?.[1]
  if (pending) {
    server.asked.push(Number(pending))
    const found = server.records[pending]
    return found ? reply(found, found.http || 200) : reply({ error: { message: 'Ödeme kaydı bulunamadı' } }, 404)
  }
  if (pathname === '/api/appointments/' + APPOINTMENT) return reply({ id: APPOINTMENT, user: { id: USER.id }, payment_status: server.appointment.payment_status }, server.appointment.status)
  if (pathname === '/api/users/me') return req.headers.authorization === 'Bearer ' + JWT ? reply(USER) : reply({}, 401)
  if (pathname === '/api/vehicles') return reply({ data: [VEHICLE] })
  if (pathname === '/api/services' || pathname === '/api/services/car-wash') return reply({ data: [SHOP] })
  if (pathname === '/api/services/' + SHOP.id) return reply({ data: SHOP })
  if (pathname === '/api/categories') {
    const wanted = searchParams.get('filters[name][$eq]')
    return reply({ data: CATEGORIES.filter(c => !wanted || c.name === wanted).map(c => ({ id: c.id, attributes: { name: c.name, slug: c.slug, category_type: 'car_wash', services: { data: [] } } })) })
  }
  if (pathname === '/api/app-config') return reply({ features: { paymentMode: 'enabled' } })
  if (pathname === '/api/remote-configs') return reply({ data: [{ id: 1, attributes: { feature_flags: FLAGS } }] })
  if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
  if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
  return reply({ data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } })
})

module.exports = async function run(browser, origin, width) {
  fs.mkdirSync(out, { recursive: true })
  const passed = []
  let current = '', live
  // mode: how the bank flow ends. 'a': 303 to our page, 'b': the provider's result page, 'c': nothing is ever posted.
  async function open({ mode = 'c', signedIn = true, theme = 'light', reducedMotion = 'no-preference' } = {}) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', reducedMotion })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    const state = { context, page, errors: [], dialogs: [], remote: [], bankLoads: [] }
    live = state
    page.on('pageerror', error => state.errors.push(error.message))
    page.on('console', message => { if (/Minified React error|hydration failed/i.test(message.text())) state.errors.push(message.text()) })
    page.on('dialog', dialog => { state.dialogs.push(dialog.type()); return dialog.accept() })
    await context.addInitScript(([user, mode]) => {
      localStorage.setItem('tamirhanem-intro-seen', '1')
      localStorage.setItem('th-home-tour-guest', 'done')
      localStorage.setItem('tamirhanem-theme', mode)
      if (user) localStorage.setItem('th_user', JSON.stringify(user))
      if (window !== window.top) return
      window.posts = []
      window.addEventListener('message', event => { if (event.data?.kaynak) window.posts.push({ origin: event.origin, data: event.data, frame: event.source === document.querySelector('iframe[title="NomuPay ödeme formu"]')?.contentWindow }) })
    }, [signedIn ? { ...USER, jwt: JWT } : null, theme])
    const html = body => ({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:sans-serif;margin:16px">' + body })
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin) return route.continue()
      if (url.origin === BANK) {
        state.bankLoads.push(url.pathname)
        // The first page also forges both messages from the bank's origin: right frame, wrong origin.
        if (url.pathname.startsWith('/pgate')) return route.fulfill(html(`<div style="height:174px;background:#eee">İşyeri / Ürün Adı / Ürün Fiyatı</div><p>Kart Numarası</p><input aria-label="Kart Numarası"><p><a id=pay href="/3d">Ödeme Yap</a></p>
          <script>parent.postMessage({kaynak:'tamirhanem-odeme',durum:'basarili',randevuId:${APPOINTMENT}},'*');parent.postMessage({kaynak:'tamirhanem-web-odeme',odeme:45},'*')</script>`))
        if (url.pathname === '/3d') return route.fulfill(html(`<h1>3D Secure</h1><a id=sms href="${mode === 'c' ? '/bitti' : PROVIDER + '/api/payment/callback/success'}">Onayla</a>`))
        return route.fulfill(html('İşlem alındı'))
      }
      if (url.origin === PROVIDER && url.pathname.startsWith('/api/payment/callback')) {
        if (mode === 'a') return route.fulfill({ status: 303, headers: { location: origin + '/randevu?odeme=45' } })
        return route.fulfill(html(`Ödeme sonucu<script>parent.postMessage({kaynak:'tamirhanem-odeme',durum:'basarili',randevuId:${APPOINTMENT},mesaj:null},'*')</script>`))
      }
      state.remote.push(route.request().method() + ' ' + url.origin + url.pathname)
      return route.abort()
    })
    return Object.assign(state, {
      form: page.locator('iframe[title="NomuPay ödeme formu"]'),
      bank: page.frameLocator('iframe[title="NomuPay ödeme formu"]'),
      processing: page.getByRole('dialog', { name: 'Ödemeniz işleniyor' }),
      heading: name => page.getByRole('heading', { level: 1, name, exact: true }),
      button: name => page.getByRole('button', { name, exact: true }),
      stored: key => page.evaluate(name => sessionStorage.getItem(name), key),
    })
  }
  const shot = (state, name) => state.page.screenshot({ path: path.join(out, `${width}-${name}.png`), fullPage: false })
  // No sideways scroll, one main and one h1; at the end of the page nothing lies under the tab bar or its raised button.
  async function layout(state, name) {
    const { page } = state
    await pause(300)
    const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth, mains: document.querySelectorAll('main').length, titles: document.querySelectorAll('main h1').length }))
    assert.ok(size.scroll <= size.width, name + ': no sideways scroll ' + JSON.stringify(size))
    assert.deepEqual([size.mains, size.titles], [1, 1], name + ': one main, one h1')
    await page.screenshot({ path: path.join(out, `${width}-${name}-full.png`), fullPage: true })
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await pause(200)
    const covered = await page.evaluate(() => {
      const bar = [...document.querySelectorAll('nav[aria-label="Uygulama"]')].find(node => node.getClientRects().length && getComputedStyle(node).position === 'fixed' && getComputedStyle(node).bottom === '0px' && node.getBoundingClientRect().height < 150)
      // /randevu and /profilim/destek are sub pages: below lg they draw no tab bar (panelTabs.ts isTabBarPath), so nothing can be covered.
      if (!bar) return []
      const top = Math.min(...[bar, ...bar.querySelectorAll('a, a > span')].map(node => node.getBoundingClientRect().top))
      return [...document.querySelectorAll('main a, main button, main p, main h1, main h2, main iframe')].filter(node => node.getClientRects().length && node.getBoundingClientRect().bottom > top).map(node => node.textContent.slice(0, 40))
    })
    if (width < 1024) assert.deepEqual(covered, [], name + ': the tab bar covers no content')
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  }
  async function done(state) {
    assert.deepEqual(state.errors, [], current + ': page errors')
    // The app's own live-appointment socket (lib/appointmentEvents.ts) is refused like everything else.
    assert.deepEqual(state.remote.filter(call => (call.includes(BANK) || call.includes(PROVIDER)) && call !== `GET ${PROVIDER}/socket.io/`), [], current)
    assert.deepEqual(server.writes, [], current + ': no other write')
    await state.context.close()
    passed.push(current)
    console.log(width, 'ok', current)
  }
  /** The state a finished booking leaves behind, without walking the wizard again. */
  async function resume(state, { id = 45, query = '', seed = true } = {}) {
    if (seed) {
      await state.page.goto(origin + '/profilim/destek', { waitUntil: 'domcontentloaded' })
      await state.page.evaluate(([user, id, summary]) => {
        sessionStorage.setItem('th-wash-pending-' + user, String(id))
        sessionStorage.setItem(`th-wash-payment-summary-${user}-${id}`, JSON.stringify(summary))
      }, [USER.id, id, { business: 'Işıltı Oto Yıkama', businessNote: 'Şeyhsinan Mah., Çorlu', businessRating: 4.1, date: DATE, time: '11:00', vehicle: 'SEAT Arona', services: [{ label: 'Dış Yıkama', amount: 300 }, { label: 'Motor Yıkama', amount: 250 }] }])
    }
    await state.page.goto(origin + '/randevu' + query, { waitUntil: 'domcontentloaded' })
  }
  const pay = async state => {
    // globals.css scrolls smoothly and the cards enter with an animation: a click on a moving frame misses its target.
    await state.bank.locator('#pay').waitFor()
    await state.form.evaluate(async node => {
      window.scrollTo({ top: scrollY + node.getBoundingClientRect().top - 120, behavior: 'instant' })
      const limit = Date.now() + 5000
      let last = '', still = 0
      while (still < 5) {
        if (Date.now() > limit) throw new Error('the payment form keeps moving')
        await new Promise(resolve => setTimeout(resolve, 100))
        const area = node.getBoundingClientRect()
        const now = [area.top, area.left, area.height].join()
        still = now === last ? still + 1 : 0
        last = now
      }
    })
    await state.bank.locator('#pay').click()
    await state.bank.locator('#sms').waitFor()
    // The second load removes the crop with a .35s transition; a click on the moving frame would miss.
    await state.page.waitForFunction(() => {
      const form = document.querySelector('iframe[title="NomuPay ödeme formu"]')
      return getComputedStyle(form).marginTop === '0px' && form.parentElement.getBoundingClientRect().height >= form.getBoundingClientRect().height
    }, null, { timeout: 3000 })
  }
  const submit = async state => {
    const contract = state.page.getByRole('checkbox', { name: /mesafeli hizmet sözleşmesini kabul ediyorum/ })
    if (!await contract.isChecked()) await contract.check()
    await state.button('Randevu Oluştur').click()
    await state.form.waitFor()
  }

  try {
    current = 'BOOKING'
    reset()
    let state = await open()
    let { page } = state
    await page.goto(`${origin}/randevu?serviceId=${SHOP.id}&tip=car_wash&hizmet=dis_yikama,motor_yikama&date=${DATE}&time=11:00`)
    for (const title of ['Tarih ve Saat', 'Randevu Onayı']) {
      await state.button('Devam Et').click()
      await page.getByRole('heading', { name: title }).waitFor()
    }
    await submit(state)
    await state.bank.locator('#pay').waitFor()
    assert.equal(server.started.length, 1, 'one payment was started')
    assert.equal(server.started[0].client, 'web')
    const summary = page.getByRole('complementary', { name: 'Sipariş özeti' })
    for (const text of ['Işıltı Oto Yıkama', 'SEAT Arona', 'Dış Yıkama', '300,00 ₺', 'Motor Yıkama', '250,00 ₺', '550,00 ₺', '· 11:00', 'Güvenli Ödeme', '3D Secure ile korunur']) assert.ok((await summary.innerText()).includes(text), 'the summary shows ' + text)
    assert.equal(await page.locator('main input').count(), 0, 'no card field of our own')
    const box = await state.form.evaluate(node => ({ allow: node.allow, sandbox: node.hasAttribute('sandbox'), margin: getComputedStyle(node).marginTop, src: node.src }))
    assert.deepEqual(box, { allow: 'payment', sandbox: false, margin: width >= 1024 ? '-190px' : '0px', src: TICKET })
    await pause(1500)
    assert.equal(await page.evaluate(() => window.posts.length), 2, 'both forged bank messages arrived')
    await page.evaluate(async provider => {
      const other = document.createElement('iframe')
      document.body.append(other)
      const send = other.contentWindow.Function('data', 'parent.postMessage(data, "*")')
      send({ kaynak: 'tamirhanem-web-odeme', odeme: 45 })
      window.postMessage({ kaynak: 'tamirhanem-web-odeme', odeme: 45 }, '*')
      window.dispatchEvent(new MessageEvent('message', { data: { kaynak: 'tamirhanem-odeme', durum: 'basarili' }, origin: provider, source: null }))
      await new Promise(resolve => setTimeout(resolve, 500))
      other.remove()
    }, PROVIDER)
    assert.ok(await page.evaluate(() => window.posts.length) >= 4)
    assert.equal(await state.processing.count(), 0, 'a wrong origin, another frame, the page itself and a missing source are ignored')
    await layout(state, '1-odeme')
    await shot(state, '1-odeme')

    await page.locator('main').getByRole('button', { name: 'Geri', exact: true }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Ödeme Ekranından Çık' })
    assert.match(await dialog.innerText(), /Bu sayfadan çıkmak tamamlanmış bir ödemeyi iptal etmez/)
    assert.equal(await dialog.getByRole('button', { name: 'Sayfadan Çık' }).count(), 1)
    await dialog.getByRole('button', { name: 'Ödemeye Devam Et' }).click()
    assert.equal(await dialog.count(), 0)
    assert.equal(state.bankLoads.length, 1, 'the dialog does not reload the form')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await state.bank.locator('#pay').waitFor()
    assert.deepEqual(state.dialogs, ['beforeunload'], 'leaving the open form warns')
    assert.equal(server.started.length, 1, 'the reload starts no payment')

    current = 'FAILED + RETRY'
    record(45, { status: 'failed', error: 'Ödeme banka tarafından onaylanmadı. https://bank.example/x' })
    await state.heading('Ödeme tamamlanamadı').waitFor()
    const failure = await page.locator('main').innerText()
    assert.ok(failure.includes('Ödeme banka tarafından onaylanmadı.') && !failure.includes('bank.example'), 'the cleaned server message')
    assert.ok(!failure.includes('para çekilmedi'), 'no claim about the charge beyond the server message')
    assert.equal(await page.getByRole('link', { name: 'Sorun mu yaşıyorsunuz? Destek Alın' }).getAttribute('href'), '/profilim/destek')
    assert.equal(await state.stored('th-wash-pending-72'), null)
    assert.equal(await state.stored('th-wash-payment-summary-72-45'), null, 'the summary is removed with the payment')
    await layout(state, '4-tamamlanamadi')
    await shot(state, '4-tamamlanamadi')
    await state.button('Tekrar Dene').click()
    await page.getByRole('button', { name: 'Devam Et', exact: true }).waitFor()
    assert.equal(await state.form.count(), 0)
    assert.equal(state.dialogs.length, 1, 'no warning after the result')
    for (const title of ['Tarih ve Saat', 'Randevu Onayı']) {
      await state.button('Devam Et').click()
      await page.getByRole('heading', { name: title }).waitFor()
    }
    await submit(state)
    assert.equal(server.started.length, 2, 'the retry is a new initialize-card')
    assert.equal(await state.stored('th-wash-pending-72'), '46')
    await done(state)

    for (const mode of ['a', 'b']) {
      current = 'CHANNEL ' + mode.toUpperCase()
      reset()
      record(45, {})
      state = await open({ mode })
      page = state.page
      await resume(state)
      await pay(state)
      assert.equal(await state.stored('th-wash-opened-72'), '45', 'the second load marks the bank as opened')
      const sent = await page.evaluate(() => window.posts.length)
      await state.bank.locator('#sms').click()
      await state.processing.waitFor() // Only a valid message opens it while the form is up.
      const posts = (await page.evaluate(() => window.posts)).slice(sent)
      assert.deepEqual(posts, [mode === 'a'
        ? { origin, data: { kaynak: 'tamirhanem-web-odeme', odeme: 45 }, frame: true }
        : { origin: PROVIDER, data: { kaynak: 'tamirhanem-odeme', durum: 'basarili', randevuId: APPOINTMENT, mesaj: null }, frame: true }], 'one message from our frame')
      if (mode === 'a') {
        await state.bank.getByText('Ödemeniz doğrulanıyor…', { exact: true }).waitFor()
        assert.equal(await state.bank.getByRole('heading').count(), 0, 'no booking step in the frame')
        assert.equal(await state.bank.locator('iframe').count(), 0, 'no payment form in the frame')
        assert.equal(await state.bank.getByRole('button', { name: 'Devam Et' }).count(), 0)
      }
      const before = server.asked.length
      await pause(3300)
      const asked = server.asked.length - before
      assert.ok(asked >= 2 && asked <= 5, 'a message starts the fast poll: ' + asked + ' in 3.3 s')
      assert.equal(await page.getByText('ONAYLANDI', { exact: true }).count(), 0, 'the message says success, the server pending: nothing is shown as paid')
      assert.equal(await state.form.count(), 1, 'the frame stays in the page')
      assert.equal(await state.stored('th-wash-pending-72'), '45', 'the frame does not touch the stored payment')
      await page.keyboard.press('Tab')
      assert.equal(await state.processing.evaluate(node => node === document.activeElement), true, 'the focus stays in the window')
      await shot(state, '2-isleniyor')
      const pane = await state.processing.evaluate(node => {
        const area = node.getBoundingClientRect()
        return { inside: area.left >= 0 && area.right <= innerWidth && area.top >= 0 && area.bottom <= innerHeight, font: getComputedStyle(node).fontFamily === getComputedStyle(document.querySelector('main')).fontFamily }
      })
      assert.deepEqual(pane, { inside: true, font: true }, 'the processing window fits the screen and uses the panel typeface')
      record(45, { status: 'consumed', appointmentId: APPOINTMENT })
      await state.heading('Ödemeniz onaylandı').waitFor()
      await pause(3800)
      const result = await page.locator('main').innerText()
      for (const text of ['ONAYLANDI', '550,00 ₺', 'Şimdi işletmenin onayı bekleniyor', '#' + APPOINTMENT, 'BANKA KARTI', '•••• •••• •••• ••••', 'TOPLAM']) assert.ok(result.includes(text), 'the result shows ' + text)
      assert.equal(await state.stored('th-wash-pending-72'), null)
      assert.equal(server.started.length, 0)
      await layout(state, '3-onaylandi')
      await shot(state, '3-onaylandi')
      const warned = state.dialogs.length
      await page.goto(origin + '/profilim/destek', { waitUntil: 'domcontentloaded' })
      assert.equal(state.dialogs.length, warned, 'no warning after the result')
      await done(state)
    }

    current = 'CHANNEL C'
    reset()
    record(45, {})
    state = await open({ mode: 'c', theme: 'dark' })
    await resume(state)
    await state.bank.locator('#pay').waitFor()
    await pause(900)
    await shot(state, 'koyu-1-odeme')
    await pay(state)
    await state.bank.locator('#sms').click()
    await state.bank.getByText('İşlem alındı').waitFor()
    assert.equal(await state.page.evaluate(() => window.posts.filter(post => post.origin !== 'https://www.nomupay.com.tr').length), 0, 'no valid message in this scenario')
    record(45, { status: 'consumed', appointmentId: APPOINTMENT })
    await state.heading('Ödemeniz onaylandı').waitFor()
    await pause(3800)
    await shot(state, 'koyu-3-onaylandi')
    await done(state)

    current = 'RELOAD after the second load'
    reset()
    record(45, {})
    state = await open({ theme: 'dark', reducedMotion: 'reduce' })
    await resume(state)
    await pay(state)
    await state.page.reload({ waitUntil: 'domcontentloaded' })
    await state.processing.waitFor()
    assert.equal(await state.form.count(), 0, 'the form is not offered again')
    assert.equal(await state.processing.evaluate(node => [...node.querySelectorAll('*')].every(item => getComputedStyle(item).animationName === 'none')), true, 'reduced motion')
    await shot(state, 'koyu-2-isleniyor')
    record(45, { status: 'failed', error: 'Ödeme banka tarafından onaylanmadı.' })
    await state.heading('Ödeme tamamlanamadı').waitFor()
    await shot(state, 'koyu-4-tamamlanamadi')
    await done(state)

    current = 'REFUND'
    reset()
    record(45, {})
    state = await open()
    await resume(state)
    await state.bank.locator('#pay').waitFor()
    record(45, { status: 'refund_submitted', error: 'Ödemenizin tamamı için karta iade talebi alındı.' })
    await state.heading('İade Talebi Alındı').waitFor()
    assert.equal(await state.button('Tekrar Dene').count(), 0)
    assert.equal(await state.stored('th-wash-pending-72'), '45')
    await layout(state, '5-iade')
    await done(state)

    current = 'UNPAID (?appointment= 404 is not final)'
    reset()
    record(45, { status: 'consumed', appointmentId: APPOINTMENT })
    server.appointment.status = 404
    state = await open()
    await resume(state)
    await state.heading('Ödeme Doğrulanamadı').waitFor()
    assert.equal(await state.stored('th-wash-pending-72'), '45', 'the reference is kept')
    server.appointment.status = 200
    await state.button('Durumu Tekrar Kontrol Et').click()
    await state.heading('Ödemeniz onaylandı').waitFor()
    await done(state)

    current = 'NEW TAB + UNCERTAIN'
    reset()
    record(45, {})
    state = await open()
    page = state.page
    await resume(state)
    await state.bank.locator('#pay').waitFor()
    const [popup] = await Promise.all([state.context.waitForEvent('page'), page.getByRole('link', { name: 'Form açılmıyorsa yeni sekmede aç' }).click()])
    await popup.waitForLoadState('domcontentloaded')
    assert.equal(popup.url(), TICKET)
    assert.equal(await state.form.count(), 0, 'never two open forms')
    assert.equal(await page.getByRole('link', { name: 'Form açılmıyorsa yeni sekmede aç' }).count(), 0, 'the link is offered once')
    assert.equal(await state.stored('th-wash-opened-72'), '45')
    await shot(state, '6-yeni-sekme')
    await popup.close()
    await page.bringToFront()
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await state.processing.waitFor()
    await state.heading('Ödeme Kontrol Ediliyor').waitFor({ timeout: 45000 })
    for (const name of ['Tekrar Dene', 'Randevu Oluştur', 'Devam Et']) assert.equal(await state.button(name).count(), 0, 'uncertain: no way to a new payment (' + name + ')')
    for (const href of ['/profilim/randevular', '/profilim/odeme/gecmis', '/profilim/destek']) assert.ok(await page.locator(`main a[href="${href}"]`).count() > 0, href)
    assert.equal(server.started.length, 0)
    await layout(state, '5-belirsiz')
    record(45, { status: 'consumed', appointmentId: APPOINTMENT })
    await state.button('Durumu Tekrar Kontrol Et').click()
    await state.heading('Ödemeniz onaylandı').waitFor()
    await done(state)

    current = 'FOREIGN (?id= 404)'
    reset()
    state = await open()
    page = state.page
    await resume(state, { query: '?tip=car_wash&odeme=999', seed: false })
    await state.button('Devam Et').waitFor()
    assert.equal(new URL(page.url()).search, '?tip=car_wash', 'only the payment parameter is removed')
    for (const text of ['ONAYLANDI', 'Ödeme tamamlanamadı', 'Ödeme Kontrol Ediliyor']) assert.equal(await page.getByText(text, { exact: true }).count(), 0)
    assert.deepEqual(server.asked, [999], 'asked once')
    await done(state)

    current = 'OUTAGE (?id= 500 is not final)'
    reset()
    record(45, { http: 500 })
    state = await open()
    await resume(state, { query: '?odeme=45' })
    await state.processing.waitFor()
    await pause(2500)
    assert.equal(await state.processing.count(), 1)
    assert.equal(await state.stored('th-wash-pending-72'), '45')
    assert.equal(new URL(state.page.url()).search, '?odeme=45')
    record(45, { http: 200, status: 'consumed', appointmentId: APPOINTMENT })
    await state.heading('Ödemeniz onaylandı').waitFor()
    await done(state)

    current = 'GUEST FRAME'
    reset()
    state = await open({ signedIn: false })
    page = state.page
    await page.route(origin + '/fixture-parent', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><iframe title="NomuPay ödeme formu" src="/randevu?odeme=45" width=380 height=700></iframe>' }))
    await page.goto(origin + '/fixture-parent')
    await state.bank.getByText('Ödemeniz doğrulanıyor…', { exact: true }).waitFor()
    await pause(1500)
    assert.deepEqual(await page.evaluate(() => window.posts), [{ origin, data: { kaynak: 'tamirhanem-web-odeme', odeme: 45 }, frame: true }], 'posted once, without a session')
    assert.equal(await state.bank.locator('input').count(), 0, 'no booking step in the frame')
    assert.deepEqual(server.asked, [], 'the frame asks nothing about the payment')
    await shot(state, '7-cerceve')
    await done(state)

    console.log(width, 'PASS', passed.join(' | '))
  } catch (error) {
    console.error('card-payment', width, 'FAIL at', current, { passed, url: live?.page.url(), errors: live?.errors, remote: live?.remote, bankLoads: live?.bankLoads, asked: server.asked, started: server.started.length, writes: server.writes, posts: await live?.page.evaluate(() => window.posts).catch(() => null) })
    await live?.page.screenshot({ path: path.join(out, width + '-FAIL.png') }).catch(() => {})
    throw error
  } finally {
    await live?.context.close().catch(() => {})
  }
}

module.exports.runLocal = async function runLocal(probe) {
    const { chromium } = require('playwright')
    const listen = server => new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
    })
    const remote = []
    const loopbackFetch = global.fetch
    global.fetch = async (input, init) => {
      const target = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
      if (target.hostname !== '127.0.0.1') {
        remote.push(target.origin + target.pathname)
        throw new Error('loopback-only harness refused ' + target.origin)
      }
      return loopbackFetch(input, init)
    }
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
    process.env.STRAPI_API_TOKEN = ['loopback', 'fixture'].join('-')
    process.env.NODE_ENV = 'production'
    const app = require('next')({ dev: false, hostname: '127.0.0.1' })
    const web = http.createServer(app.getRequestHandler())
    let browser
    try {
      await app.prepare()
      const origin = await listen(web)
      // The bank's 303 leads an https frame to the loopback: Chrome's local network check is off for the fixture only.
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] })
      // The first-visit "Bildirim ve konum izinleri" window (PermissionModal, lib/devicePermissions promptKey) covers the
      // page and takes the clicks; no probe of this driver measures it, so every context starts with it already seen.
      const newContext = browser.newContext.bind(browser)
      browser.newContext = async options => {
        const context = await newContext(options)
        await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
        return context
      }
      for (const width of process.env.PROBE_WIDTH ? [Number(process.env.PROBE_WIDTH)] : [390, 820, 1366]) await probe(browser, origin, width, {USER,JWT,SHOP,DATE,CATEGORIES})
      assert.deepEqual(remote, [], 'no server request left the loopback')
    } finally {
      if (browser) await browser.close()
      web.close()
      web.closeAllConnections()
      mock.close()
      mock.closeAllConnections()
      await app.close().catch(() => {})
    }
}
if (require.main === module) module.exports.runLocal(module.exports).then(() => process.exit(0), error => { console.error(error); process.exit(1) })
