'use strict'
// Loopback-only probe of the garage, the wallet, the payment history and the favourites (P15-B). Run it in a built copy:
// `PROBE_WIDTH=390 node scripts/vehicles-wallet.browser.cjs` runs one width; without it 390, 820 and 1366.
// The server, its free ports and the loopback guard are those of card-payment.browser.cjs; every /api call of the page is answered here.
//
// GARAGE     : columns per width, card and Sil clicks, no service-flags request.
// ADD CAR    : photo source (Escape, camera file, remove), brand search and focus, preference, registration source.
// WALLET     : balance beside or above the list, columns, one request, full-page error and retry.
// HISTORY    : columns per width, one request.
// FAVOURITES : nothing stored and the flags at 503: every kind is listed, on the page and in the /oto-yikama window.
// Not here: the form over the panel bars and the closed payment screens (panel-guards), stored types (inbox --favorites).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { runLocal } = require('./card-payment.browser.cjs')

const out = path.join('output', 'playwright', 'vehicles-wallet')
const USER = { id: 71, username: 'musteri', name: 'Test Müşteri', jwt: 'fixture', services: [] }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const LONG = 'Uzun İsimli Oto Yıkama ve Detaylı Temizlik Merkezi'
const car = id => ({ id, brand: 'Fiat', model: 'Egea', year: 2020, plate: '34ABC12' + id, mileage: 5000, fuelType: 'Dizel', package: 'Lounge', inspectionDate: '2027-01-02', lastMaintenanceMileage: 4000, chassisNumber: '', countryCode: 'TR', isVerified: false, image: '' })
const payment = (id, extra) => ({ id, kind: 'CAR_WASH_PAYMENT', amount: 1234.5, type: 'cikis', description: '', status: 'SETTLED', createdAt: '2026-12-19T10:00:00Z', appointmentId: 70 + id, historyId: 70 + id, provider: 'CARD', guarantee: false, reason: '', storeName: LONG, ...extra })
const PAYMENTS = [payment(1), payment(2, { kind: 'DEPOSIT_PAYMENT', status: 'HELD' }), payment(3, { kind: 'REFUND', type: 'giris', reason: 'Kısmi iade notu' }), payment(4, { kind: 'NO_SHOW_FORFEIT', status: 'FORFEITED' })]
const favourite = (id, serviceName, serviceType) => ({ id, serviceId: id + 40, serviceName, serviceType, rating: 4.5, reviewCount: 3, photo: '', categoryIds: [], category: '', amenities: [], point: null, startingPrice: 350, sample: false, address: 'Merkez', location: '', neighborhood: '', district: '', city: '' })
const FAVOURITES = [favourite(11, 'Yıkama A', 'car_wash'), favourite(12, 'Sanayi B', 'industrial'), favourite(13, 'Genel C', 'all')]
const BRANDS = ['Audi', 'Fiat', 'Ford', 'Opel', 'Renault', 'Tofaş', 'Toyota', 'Volkswagen']

async function run(browser, origin, width) {
  fs.mkdirSync(out, { recursive: true })
  const passed = []
  let current = '', live
  async function open(stored) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    const state = { context, page, errors: [], calls: [], writes: [], wallet: 200, cars: [car(1), car(2), car(3)] }
    live = state
    page.on('pageerror', error => state.errors.push(error.message))
    page.on('console', message => { if (/Minified React error|hydration failed/i.test(message.text())) state.errors.push(message.text()) })
    await page.addInitScript(([user, type]) => {
      localStorage.setItem('tamirhanem-intro-seen', '1')
      localStorage.setItem('th-home-tour-' + user.id, 'done')
      localStorage.setItem('th_user', JSON.stringify(user))
      if (type) localStorage.setItem('th-service-type-' + user.id, type)
    }, [USER, stored])
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (!url.pathname.startsWith('/api/')) return route.continue()
      const target = url.searchParams.get('path')
      const json = (body, status = 200) => route.fulfill({ status, json: body })
      if (request.method() !== 'GET') {
        state.writes.push(request.method() + ' ' + (target || url.pathname))
        return json({ success: true, id: 9, data: {} })
      }
      state.calls.push(target || url.pathname + url.search)
      if (target === 'account') return json({ id: USER.id, service: null, services: [] })
      if (target === 'service-flags') return json({}, 503)
      if (target === 'app-config') return json({ features: { paymentMode: 'enabled' } })
      if (url.pathname === '/api/user/vehicles/catalog') return json({ success: true, data: url.searchParams.has('model') ? ['Easy', 'Lounge'] : url.searchParams.has('brand') ? ['Egea', 'Doblo'] : BRANDS })
      if (url.pathname === '/api/user/vehicles') return json(url.searchParams.has('check') ? { valid: true } : { success: true, data: state.cars })
      if (url.pathname === '/api/user/wallet') return state.wallet === 200 ? json({ success: true, data: { balance: 1000, held: 234.56, total: 1234.56, currency: 'TRY', expiry: null } }) : json({ success: false }, state.wallet)
      if (url.pathname === '/api/user/transactions') return json({ success: true, data: PAYMENTS, hasMore: true })
      if (url.pathname === '/api/user/telafi') return json({ success: true, data: { id: 9, service: LONG, all: false, deadline: Date.now() + 86400000, credit: 350, amount: 0 } })
      if (url.pathname === '/api/user/favorites') return json({ success: true, data: FAVOURITES })
      return json({ success: true, data: [], features: { paymentMode: 'enabled' } })
    })
    return Object.assign(state, {
      main: page.locator('main'),
      dialog: name => page.getByRole('dialog', { name, exact: true }),
      alert: name => page.getByRole('alertdialog', { name, exact: true }),
      go: address => page.goto(origin + address, { waitUntil: 'domcontentloaded' }),
    })
  }
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  const shot = (state, name, fullPage = false) => state.page.screenshot({ path: path.join(out, `${width}-${name}.png`), fullPage })
  const fits = async state => assert.ok(await state.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), current + ': no sideways scroll')
  const columns = async locator => new Set(await locator.evaluateAll(list => list.map(node => Math.round(node.getBoundingClientRect().left)))).size
  const step = (state, writes = []) => {
    assert.deepEqual(state.errors, [], current + ': page errors')
    assert.deepEqual(state.writes, writes, current + ': writes')
    passed.push(current)
    console.log(width, 'ok', current)
  }
  const three = width < 768 ? 1 : width < 1280 ? 2 : 3
  // P16-2, P16-3: a control is at least 44 x 44; an open window holds the focus (Tab stays inside) and gives it back.
  const atLeast44 = async (locator, what) => {
    const box = await locator.boundingBox()
    assert.ok(box && box.width >= 44 && box.height >= 44, what + ' is at least 44 x 44 (' + JSON.stringify(box) + ')')
  }
  const focusIn = (locator, what) => locator.evaluate(node => node.contains(document.activeElement)).then(ok => assert.ok(ok, what))
  const focusName = locator => locator.page().evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.getAttribute('title') || document.activeElement?.textContent.trim())

  try {
    current = 'GARAGE'
    let state = await open('industrial')
    let { page, main, dialog, alert } = state
    await state.go('/profilim/araclar')
    const cards = main.locator('.glass-card')
    await cards.nth(2).waitFor()
    assert.equal(await columns(cards), three)
    assert.equal(await main.getByText('Bekliyor', { exact: true }).count(), 3)
    assert.ok(!state.calls.includes('service-flags'), 'the garage does not read the service flags')
    await fits(state)
    await shot(state, 'araclar')
    await main.getByTitle('Sil').first().click()
    await alert('Aracı Sil?').waitFor()
    assert.equal(await dialog('Aracı Düzenle').count(), 0, 'Sil does not open the form of the card')
    await focusIn(alert('Aracı Sil?'), 'P16-3: the window takes the focus')
    await page.keyboard.press('Tab'); await focusIn(alert('Aracı Sil?'), 'P16-3: Tab stays inside')
    await page.keyboard.press('Tab'); assert.equal(await focusName(alert('Aracı Sil?')), 'Sil', 'P16-3: the second control')
    await page.keyboard.press('Tab'); assert.equal(await focusName(alert('Aracı Sil?')), 'Vazgeç', 'P16-3: Tab after the last control wraps to the first')
    await page.keyboard.press('Shift+Tab'); assert.equal(await focusName(alert('Aracı Sil?')), 'Sil', 'P16-3: Shift+Tab before the first wraps to the last')
    await page.keyboard.press('Shift+Tab'); await focusIn(alert('Aracı Sil?'), 'P16-3: Shift+Tab stays inside')
    await shot(state, 'sil-penceresi')
    await page.keyboard.press('Escape')
    await alert('Aracı Sil?').waitFor({ state: 'detached' })
    assert.ok(await main.getByTitle('Sil').first().evaluate(el => el === document.activeElement), 'P16-3: the focus returns to the button that opened the window')
    await main.getByTitle('Sil').first().click()
    await alert('Aracı Sil?').waitFor()
    await page.mouse.click(2, 2)
    await alert('Aracı Sil?').waitFor({ state: 'detached' })
    assert.ok(await main.getByTitle('Sil').first().evaluate(el => el === document.activeElement), 'P16-3: a press on the backdrop closes it and the focus returns')
    await main.getByTitle('Sil').first().click()
    await alert('Aracı Sil?').waitFor()
    await button(page, 'Vazgeç').click()
    await main.getByRole('heading', { name: 'Fiat Egea' }).first().click()
    await button(dialog('Aracı Düzenle'), 'Kapat').click()
    step(state)

    current = 'ADD CAR'
    await button(main, 'Araç Ekle').click()
    const form = dialog('Yeni Araç Ekle')
    const source = dialog('Araç Fotoğrafı')
    const photo = form.getByRole('button', { name: /Fotoğraf eklemek/ })
    await photo.click()
    await source.waitFor()
    await shot(state, 'foto-penceresi')
    await page.keyboard.press('Escape')
    await source.waitFor({ state: 'detached' })
    assert.equal(await form.count(), 1, 'Escape closes the inner window only')
    await photo.click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), source.getByRole('button', { name: /^Fotoğraf Çek/ }).click()])
    await chooser.setFiles({ name: 'arac.png', mimeType: 'image/png', buffer: PNG })
    await form.locator('[data-photo-badge]').waitFor()
    await form.getByRole('button', { name: 'Araç fotoğrafı' }).click()
    await button(source, 'Fotoğrafı Kaldır').click()
    await photo.waitFor()
    await button(form, 'Marka Seçiniz').click()
    const brands = dialog('Marka Seçin')
    await brands.getByPlaceholder('Ara...').fill('fia')
    assert.deepEqual(await brands.locator('li').allInnerTexts(), ['Fiat'])
    await atLeast44(button(brands, 'Seçimi kapat'), 'P16-2: Seçimi kapat')
    await shot(state, 'marka-secimi')
    // P16-3: the sheet holds the focus too: Tab wraps around its controls.
    const ends = () => brands.evaluate(node => {
      const items = [...node.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el => el.getClientRects().length)
      items[items.length - 1].focus()
      return items.map(el => el.getAttribute('aria-label') || el.textContent.trim())
    })
    const controls = await ends()
    await page.keyboard.press('Tab'); assert.equal(await focusName(brands), controls[0], 'P16-3: Tab after the last control of the sheet wraps to its first')
    await page.keyboard.press('Shift+Tab'); assert.equal(await focusName(brands), controls[controls.length - 1], 'P16-3: Shift+Tab before the first wraps to the last')
    await focusIn(brands, 'P16-3: the focus is in the sheet')
    await button(brands, 'Fiat').click()
    await brands.waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'arac-marka', 'the focus returns to the button')
    await button(form, 'Model Seçiniz').click()
    await button(dialog('Model Seçin'), 'Egea').click()
    await button(form, 'Yıl Seçiniz').click()
    await button(dialog('Yıl Seçin'), '2020').click()
    await form.locator('#arac-plaka').fill('34 XYZ 99')
    await form.locator('#arac-kilometre').fill('5000')
    await form.getByRole('radio', { name: 'Dizel', exact: true }).click()
    state.cars = [car(9)]
    await button(form, 'Ekle').click()
    await alert('Kişiselleştirilmiş Deneyim').waitFor()
    await shot(state, 'tercih')
    await alert('Kişiselleştirilmiş Deneyim').getByRole('button', { name: /^Tüm İçerikler/ }).click()
    await button(alert('Araç Eklendi'), 'Doğrula').click()
    await dialog('Ruhsat Yükle').getByRole('button', { name: /^Ruhsat Fotoğrafı Ekle/ }).click()
    await dialog('Ruhsat Belgesi').waitFor()
    await shot(state, 'ruhsat')
    await button(dialog('Ruhsat Belgesi'), 'İptal').click()
    await dialog('Ruhsat Belgesi').waitFor({ state: 'detached' })
    assert.equal(await dialog('Ruhsat Yükle').count(), 1, 'İptal keeps the upload window')
    step(state, ['POST /api/user/vehicles', 'PUT user-preference'])
    await state.context.close()

    current = 'WALLET'
    state = await open('car_wash')
    ;({ page, main } = state)
    const rows = page.locator('[data-transactions] article')
    const balance = page.locator('[data-balance]')
    const heading = main.getByRole('heading', { name: 'İşlem Geçmişi', exact: true })
    const reads = () => state.calls.filter(call => call.startsWith('/api/user/transactions'))
    await state.go('/profilim/cuzdanim')
    await balance.waitFor()
    await rows.last().waitFor()
    await atLeast44(main.getByRole('button', { name: 'Yenile', exact: true }), 'P16-2: Yenile')
    if (width >= 1024) await atLeast44(main.getByRole('button', { name: 'Geri', exact: true }), 'P16-2: Geri')
    const [card, title] = [await balance.boundingBox(), await heading.boundingBox()]
    if (width >= 1024) assert.ok(card.x + card.width < title.x && Math.abs(card.y - title.y) < 12, 'side by side ' + JSON.stringify([card, title]))
    else assert.ok(card.y + card.height < title.y, 'the balance is above the list ' + JSON.stringify([card, title]))
    assert.equal(await columns(rows), width >= 768 && width < 1024 ? 2 : 1)
    assert.match(await balance.innerText(), /1\.234,56 ₺/)
    assert.deepEqual([...new Set(reads())], ['/api/user/transactions?page=1&pageSize=50'])
    await fits(state)
    await shot(state, 'cuzdan', true)
    state.wallet = 500
    await state.go('/profilim/cuzdanim')
    await main.getByRole('heading', { name: 'Bir Hata Oluştu', exact: true }).waitFor()
    assert.equal(await heading.count(), 0, 'no list under the error')
    await shot(state, 'cuzdan-hata')
    state.wallet = 200
    await button(main, 'Tekrar Dene').click()
    await balance.waitFor()
    step(state)

    current = 'HISTORY'
    state.calls.length = 0
    await state.go('/profilim/odeme/gecmis')
    await rows.last().waitFor()
    assert.equal(await columns(rows), three)
    assert.deepEqual([...new Set(reads())], ['/api/user/transactions?page=1&pageSize=100'])
    await fits(state)
    await shot(state, 'odeme-gecmisi', true)
    step(state)
    await state.context.close()

    current = 'FAVOURITES'
    state = await open(null)
    ;({ page, main } = state)
    const names = async root => {
      await button(root, 'Genel C detayları').waitFor()
      return root.getByRole('button', { name: / detayları$/ }).evaluateAll(list => list.map(node => node.ariaLabel.replace(' detayları', '')).sort())
    }
    await state.go('/profilim/favoriler')
    assert.deepEqual(await names(main), ['Genel C', 'Sanayi B', 'Yıkama A'])
    await fits(state)
    await shot(state, 'favoriler')
    await state.go('/oto-yikama')
    await button(page, 'Favorilerim').click()
    assert.deepEqual(await names(page.locator('[data-favorites-panel]')), ['Genel C', 'Sanayi B', 'Yıkama A'])
    await shot(state, 'favori-paneli')
    step(state)
    await state.context.close()

    console.log(width, 'PASS', passed.join(' | '))
  } catch (error) {
    console.error('vehicles-wallet', width, 'FAIL at', current, { passed, url: live?.page.url(), errors: live?.errors, writes: live?.writes })
    await live?.page.screenshot({ path: path.join(out, width + '-FAIL.png') }).catch(() => {})
    throw error
  } finally {
    await live?.context.close().catch(() => {})
  }
}

module.exports = run
if (require.main === module) runLocal(run).then(() => process.exit(0), error => { console.error(error); process.exit(1) })
