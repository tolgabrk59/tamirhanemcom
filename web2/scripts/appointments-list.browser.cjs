// Loopback-only probe for P13 PD: /profilim/randevular has one chip row in the mobile order (customer and
// business), Tümü by default, no Aktif/Geçmiş tabs; from lg the list is two columns (rows + the selected
// visit, keyboard, filter change, live refresh, one detail in the DOM). Every API call is answered locally.
// `PROBE_WIDTH=390 node scripts/appointments-list.browser.cjs`
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'appointments-list')
const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash' }
const customer = { id: 71, username: 'musteri', name: 'Test Müşteri', phone: '5550100', jwt: 'fixture-musteri', services: [] }
const business = { id: 73, username: 'isletme', name: 'Test Sahip', phone: '5550102', jwt: 'fixture-isletme', services: [shop] }
const DAY = 86400000
const day = offset => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10)
const visit = (id, status, offset, patch = {}) => ({
  id, status, appointmentDate: day(offset), timeSlot: '10:00-11:00', panelSlot: { date: day(offset), timeSlot: '10:00-11:00' },
  serviceId: 11, serviceName: 'Motor Merkezi', vehicleBrand: 'Fiat', vehicleModel: 'Egea', vehiclePlate: '34 ABC ' + id,
  services: ['Dış Yıkama'], serviceKeys: ['dis_yikama'], price: 350, paid: 'paid', refund: '', paymentMethod: 'card',
  mine: 71, noShowMarked: false, archivedByUser: false, archivedByService: false, hiddenByUser: false, hiddenByService: false,
  estimated: 30, reported: false, review: false, rebookUntil: '', percent: 0, createdAt: new Date(Date.now() + (offset - 1) * DAY).toISOString(),
  ...patch,
})
const customerRows = [
  visit(1, 'Onaylandı', 2),
  visit(2, 'Tamamlandı', -5),
  visit(3, 'Tamamlandı', -6, { noShowMarked: true }),
  visit(4, 'İptal', -7),
  visit(5, 'Reddedildi', -8),
  visit(6, 'Tamamlandı', -9, { archivedByUser: true }),
  // A sanayi visit of the same customer: listed on /profilim/teklifler, never on the wash list.
  visit(15, 'Onaylandı', 1, { carWash: false }),
]
const businessRows = [
  visit(7, 'Beklemede', 3, { customerName: 'Müşteri Yedi', mine: 907 }),
  visit(8, 'Tarih Belirlendi', 3, { customerName: 'Müşteri Sekiz', mine: 908 }),
  visit(9, 'Onaylandı', 1, { customerName: 'Müşteri Dokuz', mine: 909 }),
  visit(10, 'Onaylandı', 3, { customerName: 'Müşteri On', mine: 910 }),
  visit(11, 'İptal', -2, { customerName: 'Müşteri Onbir', mine: 911 }),
  visit(12, 'Tamamlandı', -4, { customerName: 'Müşteri Oniki', mine: 912 }),
  visit(13, 'Ödeme Bekliyor', -3, { customerName: 'Müşteri Onüç', mine: 913, noShowMarked: true, rebookActionUntil: Date.now() + 2 * DAY }),
  visit(14, 'Tamamlandı', -10, { customerName: 'Müşteri Ondört', mine: 914, archivedByService: true }),
  visit(16, 'Onaylandı', 2, { customerName: 'Müşteri Onaltı', mine: 916, carWash: false }),
]
const OWNER_CHIPS = ['Tümü', 'Aksiyon Bekleyen', 'Yanıt Bekleyen', 'Yaklaşanlar', 'Onaylanan', 'İşlemde', 'Tamamlama/Telafi', 'Tamamlanan', 'İptal/Red']
// A sanayi business: every row belongs to it and none is a wash visit.
const industrialShop = { id: 21, name: 'Usta Sanayi', service_type: 'industrial' }
const industrial = { id: 75, username: 'sanayi', name: 'Test Usta', phone: '5550104', jwt: 'fixture-sanayi', services: [industrialShop] }
const repair = (id, status, offset, patch = {}) => visit(id, status, offset, {
  serviceId: 21, serviceName: 'Usta Sanayi', services: ['Fren bakımı'], serviceKeys: [], carWash: false, mine: 900 + id, ...patch,
})
const pastOffer = (id, offset, patch) => repair(id, 'Onaylandı', offset, { primary: { date: day(offset), timeSlot: '10:00-11:00' }, ...patch })
const industrialRows = [
  repair(21, 'Beklemede', 3, { customerName: 'Sanayi Yirmibir' }),
  repair(22, 'Tamamlandı', -4, { customerName: 'Sanayi Yirmiiki' }),
  pastOffer(23, -5, { customerName: 'Sanayi Yirmiüç', offerPrice: 1500, note: 'Yeni teklifin notu' }),
  pastOffer(24, -9, { customerName: 'Sanayi Yirmidört', offerPrice: 2400, note: 'Eski teklifin notu' }),
]
// One owner, two wash businesses: the API answers one business at a time.
const twoShops = { id: 77, username: 'ikili', name: 'Test İkili', phone: '5550106', jwt: 'fixture-ikili', services: [shop, { id: 12, name: 'İkinci Şube', service_type: 'car_wash' }] }
const twoShopRows = [
  visit(31, 'Onaylandı', 2, { customerName: 'Birinci Müşteri', mine: 931 }),
  visit(41, 'Onaylandı', 2, { customerName: 'İkinci Müşteri', mine: 941, serviceId: 12, serviceName: 'İkinci Şube' }),
]
const longRows = Array.from({ length: 30 }, (_, index) => visit(101 + index, 'Tamamlandı', -2 - index))
const payment = rol => ({
  rol, odemeAraci: 'kart', kanal: null, asama: 'tamamlandi', baslik: 'Ödendi', aciklama: '',
  adimlar: [{ key: 'odeme', label: 'Ödeme', durum: 'tamam', zaman: null, not: null }],
  tutarlar: null, geriSayim: null, iade: null, iptalOnizleme: null, durduruldu: null,
})

async function open(browser, origin, width, name, user, rows, scenario, theme = 'light') {
  fs.mkdirSync(out, { recursive: true })
  // Each probe gets its own copy: a write in one scenario must not leak into the next.
  const list = rows.map(row => ({ ...row }))
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = [], bad = [], gets = [], writes = [], hold = { promise: null }, fail = {}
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
    const target = url.searchParams.get('path') || url.pathname.slice(5)
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + target)
      // A refused write: the list shows its message in the error window.
      if (fail[target]) return json({ success: false, message: fail[target] })
      if (target.endsWith('/hide-history')) {
        const id = Number(target.split('/')[1])
        const row = list.find(row => row.id === id)
        const owner = (user.services?.length || 0) > 0
        if (row) { if (owner) row.hiddenByService = true; else row.archivedByUser = true }
        return json({ success: true, hiddenField: owner ? 'hidden_by_service' : 'hidden_by_user', data: { id } })
      }
      if (/^appointments\/\d+\/archive$/.test(target)) {
        const row = list.find(row => 'appointments/' + row.id + '/archive' === target)
        if (row) row.archivedByUser = true
        return json({ success: true, data: { id: row?.id } })
      }
      return json({ success: true, data: {} })
    }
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
      // A held answer lets the probe act while a background refresh is in flight.
      if (hold.promise) await hold.promise
      const service = Number(url.searchParams.get('serviceId'))
      return json({ success: true, data: service ? list.filter(row => row.serviceId === service) : list })
    }
    return json({ success: true, data: [], disabled: [], features: { paymentMode: 'lead_gen' } })
  })
  const helpers = { gets, errors, bad, writes, hold, fail }
  try {
    await scenario(page, helpers)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
    assert.deepEqual(errors, [])
    assert.deepEqual(bad, [])
    console.log(width, 'PASS', name)
  } catch (error) {
    console.error('appointments-list', width, name, 'FAIL', { url: page.url(), errors, bad, writes })
    await page.screenshot({ path: path.join(out, `${width}-FAIL-${name}.png`) }).catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

const group = page => page.getByRole('group', { name: 'Randevu durumu' })
const chip = (page, label) => group(page).getByRole('button', { name: new RegExp('^' + label.replace(/[/?]/g, '\\$&') + ' \\(') })
const wide = width => width >= 1024
const rowsOf = (page, width) => page.locator(wide(width) ? '[id^="appointment-row-"]' : 'article[id^="appointment-"]')
// Görsel 3: from lg "Arşivle" and "Geçmişten kaldır" of a finished visit are in the "⋯" menu; below it they are buttons of the card.
const moreOf = (scope, width, name) => scope.getByRole('button', { name: wide(width) ? 'Diğer işlemler' : name, exact: true })
const pickAction = async (scope, width, name) => {
  await moreOf(scope, width, name).click()
  if (wide(width)) await scope.getByRole('menuitem', { name, exact: true }).click()
}
const rowButton = (page, id) => page.locator('#appointment-row-' + id)
const articles = page => page.locator('article[id^="appointment-"]')
const domOrder = page => page.locator('[id^="appointment-row-"]').evaluateAll(nodes => nodes.map(node => Number(node.dataset.appointment)))
const listedIds = async (page, width) => (await rowsOf(page, width).evaluateAll(nodes =>
  nodes.map(node => Number(node.dataset.appointment ?? node.id.split('-').pop())))).sort((a, b) => a - b)
async function settles(page, width, ids) {
  const selector = wide(width) ? '[id^="appointment-row-"]' : 'article[id^="appointment-"]'
  await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count, { selector, count: ids.length })
  assert.deepEqual(await listedIds(page, width), ids)
}
const noOverflow = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
const paneIs = async (page, id) => {
  await page.waitForFunction(id => document.querySelector('article[id^="appointment-"]')?.id === 'appointment-' + id, id)
  assert.equal(await articles(page).count(), 1, 'one detail in the DOM')
  assert.equal(await rowButton(page, id).getAttribute('aria-current'), 'true')
  assert.equal(await page.locator('[aria-current="true"]').count(), 1, 'one selected row')
}

async function chipsAndFilters(page, width, labels) {
  await group(page).waitFor()
  assert.deepEqual(await group(page).getByRole('button').allInnerTexts(), labels)
  assert.equal(await group(page).locator('button[aria-pressed="true"]').innerText(), labels[0], 'Tümü is the default')
  for (const tab of ['Aktif', 'Geçmiş', 'Tamamlanan']) {
    if (labels.some(label => label.startsWith(tab))) continue
    assert.equal(await page.getByRole('button', { name: tab, exact: true }).count(), 0, 'no ' + tab + ' tab')
  }
  assert.equal(await page.getByRole('group', { name: 'Geçmiş filtresi' }).count(), 0)
  assert.equal(await page.getByRole('region', { name: 'Geçmiş özeti' }).count(), 0, 'the summary belongs to /gecmis')
  // One row like the mobile ScrollView: every chip shares a top edge.
  const boxes = await group(page).getByRole('button').evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect()
    return { top: Math.round(rect.top), left: rect.left, right: rect.right }
  }))
  if (width >= 1024) {
    // lg: the bar wraps, so every chip is visible without scrolling.
    assert.ok(boxes.every(box => box.left >= -0.5 && box.right <= width + 0.5), 'every chip is visible at lg: ' + JSON.stringify(boxes))
    const barScrolls = await group(page).evaluate(node => node.scrollWidth > node.clientWidth + 1)
    assert.equal(barScrolls, false, 'no horizontal chip scroll at lg')
  } else {
    assert.equal(new Set(boxes.map(box => box.top)).size, 1, 'chips share one row: ' + boxes.map(box => box.top).join(','))
  }
  await noOverflow(page)
  // Each chip lists exactly the rows its count announces.
  for (const label of labels) {
    const name = label.replace(/ \(\d+\)$/, '')
    const count = Number(/\((\d+)\)$/.exec(label)[1])
    await chip(page, name).click()
    await page.waitForTimeout(120)
    const ids = await listedIds(page, width)
    assert.equal(ids.length, count, name + ' lists ' + count)
    assert.equal(await chip(page, name).getAttribute('aria-pressed'), 'true')
  }
}

// Görsel 3, a finished visit from lg: one filled button, the menu with its keys, and an open form that leaves its neighbours alone.
async function desktopActions(page, card) {
  const more = card.getByRole('button', { name: 'Diğer işlemler', exact: true })
  const menu = card.getByRole('menu', { name: 'Diğer işlemler' })
  await card.getByRole('button', { name: 'Değerlendir', exact: true }).waitFor()
  const filled = await card.locator('button, a, summary').evaluateAll(nodes => nodes
    .filter(node => node.checkVisibility() && getComputedStyle(node).backgroundColor === 'rgb(255, 197, 7)').map(node => node.textContent.trim()))
  assert.deepEqual(filled, ['Değerlendir'], 'one filled yellow button')
  const focus = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent.trim())
  await more.focus()
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key)
    await menu.waitFor()
    assert.equal(await more.getAttribute('aria-expanded'), 'true')
    assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Arşivle'])
    assert.equal(await focus(), 'Arşivle', key + ': the first entry takes the focus')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached' })
    assert.equal(await focus(), 'Diğer işlemler', 'Escape: back on the button')
  }
  await more.click()
  await menu.waitFor()
  await card.locator('strong').first().click()
  await menu.waitFor({ state: 'detached' })
  assert.equal(await more.getAttribute('aria-expanded'), 'false', 'a press elsewhere closes it')
  const rebook = card.getByText('Yeniden Al', { exact: true })
  const height = async locator => Math.round((await locator.boundingBox()).height)
  const before = [await height(rebook), await height(more)]
  const summary = card.locator('summary').filter({ hasText: 'Not Ekle' })
  await summary.click()
  await card.locator('textarea[name=note]').waitFor()
  const after = [await height(rebook), await height(more)]
  assert.ok(after.every((value, i) => value <= before[i]) && Math.max(...after) <= 52, 'the open form does not stretch its neighbours: ' + before + ' -> ' + after)
  const [form, row] = await summary.evaluate(node => [node.parentElement, node.parentElement.parentElement].map(item => Math.round(item.getBoundingClientRect().width)))
  assert.ok(row - form <= 1, 'the open form takes the whole row: ' + form + ' of ' + row)
  await summary.click()
}

async function customerChips(page, width) {
  await chipsAndFilters(page, width, ['Tümü (5)', 'Yaklaşan (1)', 'Onaylı (1)', 'Red/İptal (3)', 'Geçmiş (1)'])
  for (const [name, ids] of [['Tümü', [1, 2, 3, 4, 5]], ['Yaklaşan', [1]], ['Onaylı', [1]], ['Red/İptal', [3, 4, 5]], ['Geçmiş', [2]]]) {
    await chip(page, name).click()
    await settles(page, width, ids)
  }
  // The old Geçmiş-tab actions stay on the completed card in any filter.
  await chip(page, 'Geçmiş').click()
  const card = page.locator('#appointment-2')
  await card.getByText('Yeniden Al', { exact: true }).waitFor()
  for (const text of wide(width) ? ['Not Ekle'] : ['Not Ekle', 'Arşivle']) assert.equal(await card.getByText(text, { exact: true }).count(), 1, text)
  if (wide(width)) await desktopActions(page, card)
  assert.equal(await card.getByText('Geçmişten kaldır', { exact: true }).count(), 0, 'hiding is a history-page action')
  await chip(page, 'Tümü').click()
  await settles(page, width, [1, 2, 3, 4, 5])
}

async function businessChips(page, width) {
  const labels = await (async () => {
    await group(page).waitFor()
    await group(page).getByRole('button', { name: /^Tümü \(7\)$/ }).waitFor()
    await settles(page, width, [7, 8, 9, 10, 11, 12, 13])
    return group(page).getByRole('button').allInnerTexts()
  })()
  assert.deepEqual(labels.map(label => label.replace(/ \(\d+\)$/, '')), OWNER_CHIPS)
  assert.equal(labels[0], 'Tümü (7)')
  await chipsAndFilters(page, width, labels)
  await chip(page, 'Tümü').click()
  await settles(page, width, [7, 8, 9, 10, 11, 12, 13])
}

// From lg: the first row is chosen, the pane is sticky with its own scroll, keyboard moves the choice.
async function twoColumns(page) {
  const ids = await domOrder(page)
  assert.ok(ids.length >= 3, 'rows to choose from')
  const [first, second, third, last] = [ids[0], ids[1], ids[2], ids[ids.length - 1]]
  await paneIs(page, first)
  const duplicates = await page.evaluate(() => {
    const seen = new Set()
    return [...document.querySelectorAll('[id]')].map(node => node.id).filter(id => (seen.has(id) || !seen.add(id)) && id)
  })
  assert.deepEqual(duplicates, [], 'no id twice')
  const pane = await page.locator('[aria-label="Seçili randevu"]').evaluate(node => ({
    position: getComputedStyle(node).position, overflow: getComputedStyle(node).overflowY,
  }))
  assert.deepEqual(pane, { position: 'sticky', overflow: 'auto' }, 'the detail is sticky and scrolls on its own')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  // Görsel 2: every row and the chosen visit show the status as a pill; one word has one tone, on every row.
  const pills = await page.locator('[id^="appointment-row-"] span[title], [aria-label="Seçili randevu"] article span.rounded-full[title]')
    .evaluateAll(nodes => nodes.map(node => ({ text: node.textContent, box: getComputedStyle(node).backgroundColor, radius: getComputedStyle(node).borderRadius })))
  assert.equal(pills.length, ids.length + 1, 'a pill per row and one on the chosen visit: ' + JSON.stringify(pills))
  const tones = new Map(pills.map(pill => [pill.text, pill.box]))
  assert.ok(pills.every(pill => pill.box === tones.get(pill.text) && !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(pill.box)), 'one tone per status: ' + JSON.stringify(pills))
  await rowButton(page, second).click()
  await paneIs(page, second)
  assert.equal(await rowButton(page, first).getAttribute('aria-current'), null)
  // The chosen row is visibly styled (pressed-chip yellow), the others are not.
  const look = await page.evaluate(id => {
    const chosen = document.querySelector('#appointment-row-' + id)
    const other = [...document.querySelectorAll('[id^="appointment-row-"]')].find(node => node !== chosen)
    const style = node => { const s = getComputedStyle(node); return { border: s.borderColor, background: s.backgroundColor, ring: s.boxShadow } }
    return { chosen: style(chosen), other: style(other) }
  }, second)
  assert.notDeepEqual(look.chosen.border, look.other.border, 'selected row border differs: ' + JSON.stringify(look))
  assert.notEqual(look.chosen.background, look.other.background, 'selected row background differs')
  assert.notEqual(look.chosen.ring, look.other.ring, 'selected row ring differs')
  const focused = () => page.evaluate(() => document.activeElement?.id)
  await rowButton(page, first).focus()
  await page.keyboard.press('ArrowDown')
  assert.equal(await focused(), 'appointment-row-' + second)
  await paneIs(page, second)
  await page.keyboard.press('ArrowUp')
  assert.equal(await focused(), 'appointment-row-' + first)
  await paneIs(page, first)
  await page.keyboard.press('End')
  assert.equal(await focused(), 'appointment-row-' + last)
  await paneIs(page, last)
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert.equal(await focused(), 'appointment-row-' + third)
  await page.keyboard.press('Enter')
  await paneIs(page, third)
  // A live refresh keeps the page where the reader left it: only a new choice (or a width change)
  // brings the chosen row into view. Short viewport so the list scrolls; the chosen row is scrolled out (five rows of about 100 px).
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height: 360 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const outOfView = await page.evaluate(id => {
    const box = document.getElementById('appointment-row-' + id).getBoundingClientRect()
    return box.top < 0 || box.bottom > innerHeight
  }, third)
  assert.equal(outOfView, true, 'the chosen row is scrolled out of view')
  const before = await page.evaluate(() => window.scrollY)
  assert.ok(before > 0, 'the page is scrolled: ' + before)
  const reread = page.waitForResponse(res => /appointments/.test(res.url()))
  await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
  await reread
  await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
  // The list is re-rendered shorter for a moment, so the browser may clamp scrollY; what must not
  // happen is the chosen row being brought back into view.
  const after = await page.evaluate(id => {
    const box = document.getElementById('appointment-row-' + id).getBoundingClientRect()
    return { y: window.scrollY, out: box.top < 0 || box.bottom > innerHeight }
  }, third)
  await page.setViewportSize(size)
  assert.equal(after.out, true, 'a refresh does not scroll the page to the chosen row: ' + before + ' -> ' + after.y)
  return 'chosen row stays out of view across a refresh (scrollY ' + before + ' -> ' + after.y + ')'
}

module.exports = async function run(browser, origin, width) {
  const split = wide(width)
  await open(browser, origin, width, 'musteri', customer, customerRows, async (page, { gets, writes, hold }) => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await customerChips(page, width)
    // A non-wash visit of the customer is not on the wash list (CarWashMyAppointments 1271); its link warns.
    assert.equal(await page.locator('#appointment-15').count(), 0, 'the sanayi visit is not listed')
    await page.goto(origin + '/profilim/randevular?appointmentId=15', { waitUntil: 'domcontentloaded' })
    await page.getByRole('status').filter({ hasText: 'yıkama dışı' }).waitFor()
    assert.equal(new URL(page.url()).search, '', 'a filtered target cleans the address too')
    await page.screenshot({ path: path.join(out, `${width}-musteri.png`), fullPage: true })
    // A deep link opens its record: the dialog below lg, the selected row from lg; the address is cleaned.
    await page.goto(origin + '/profilim/randevular?appointmentId=2&openAt=1', { waitUntil: 'domcontentloaded' })
    if (split) {
      await paneIs(page, 2)
      assert.equal(await page.locator('dialog[open]').count(), 0)
    } else {
      const dialog = page.getByRole('dialog', { name: 'Randevu detayı #2' })
      await dialog.waitFor()
      await dialog.getByRole('button', { name: 'Kapat' }).click()
      await dialog.waitFor({ state: 'detached' })
    }
    assert.equal(new URL(page.url()).search, '')
    // An in-page notification link (?appointmentId=, same document) opens its record without a reload —
    // a dialog below lg, the selected row from lg — and clicking the same record again works, within 2s.
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).waitFor()
    const openLink = async id => {
      const started = Date.now()
      await page.evaluate(value => { history.pushState({}, '', '?appointmentId=' + value) }, id)
      if (split) {
        await paneIs(page, id)
      } else {
        const dialog = page.getByRole('dialog', { name: 'Randevu detayı #' + id })
        await dialog.waitFor()
        await dialog.getByRole('button', { name: 'Kapat' }).click()
        await dialog.waitFor({ state: 'detached' })
      }
      assert.ok(Date.now() - started < 2000, 'the record opens within 2s')
    }
    await openLink(4)
    await openLink(4)
    assert.equal(new URL(page.url()).search, '', 'the address is cleaned after the record opens')
    if (!split) {
      // The detail window moves the card; a draft typed before it opened is still there after it closes.
      await page.locator('#appointment-2 summary').filter({ hasText: 'Not Ekle' }).click()
      const draft = page.locator('#appointment-2 textarea[name=note]')
      await draft.fill('Kalan taslak')
      await page.evaluate(() => { history.pushState({}, '', '?appointmentId=2') })
      const draftDialog = page.getByRole('dialog', { name: 'Randevu detayı #2' })
      await draftDialog.waitFor()
      assert.equal(await draftDialog.locator('textarea[name=note]').inputValue(), 'Kalan taslak', 'the card keeps its state inside the window')
      await draftDialog.getByRole('button', { name: 'Kapat' }).click()
      await draftDialog.waitFor({ state: 'detached' })
      assert.equal(await draft.inputValue(), 'Kalan taslak', 'the card keeps its state after the window closes')
      assert.equal(await draftDialog.count(), 0)
    }
    // An archived visit lives on the history page only: the link continues there.
    // The page itself redirects mid-load, so the navigation may report as aborted.
    const listenToCardFocus = () => page.addInitScript(() => {
      if (window.__focusedIds) return
      window.__focusedIds = []
      document.addEventListener('focusin', event => {
        if (String(event.target.id).startsWith('appointment-')) window.__focusedIds.push(event.target.id)
      }, true)
    })
    await listenToCardFocus()
    await page.goto(origin + '/profilim/randevular?appointmentId=6', { waitUntil: 'domcontentloaded' })
      .catch(error => { if (!String(error).includes('ERR_ABORTED')) throw error })
    await page.waitForURL(url => url.pathname === '/profilim/randevular/gecmis')
    const historyTargetOpened = async () => {
      await listenToCardFocus()
      const card = page.locator('#appointment-6')
      await card.waitFor()
      assert.equal(new URL(page.url()).search, '', 'the history address is cleaned after the record opens')
      await page.waitForFunction(() => {
        const card = document.getElementById('appointment-6')
        if (!card) return false
        const area = card.getBoundingClientRect()
        return area.top >= 0 && area.bottom <= window.innerHeight
      }, undefined, { timeout: 2000 })
      assert.ok(await page.evaluate(() => window.__focusedIds.includes('appointment-6')),
        'the target card was focused before its detail opened')
      const dialog = page.getByRole('dialog', { name: 'Randevu detayı #6' })
      await dialog.waitFor()
      await dialog.getByRole('button', { name: 'Kapat' }).click()
      await dialog.waitFor({ state: 'detached' })
    }
    await historyTargetOpened()
    // The same in-page link keeps the history page and Back in charge.
    await page.goBack({ waitUntil: 'domcontentloaded' })
    await page.waitForURL(url => url.pathname === '/profilim/randevular')
    await group(page).waitFor()
    await page.evaluate(() => { history.pushState({}, '', '?appointmentId=6') })
    // The redirect effect may run twice under load; the second run aborts the first, both go to the same page.
    await page.waitForURL(url => url.pathname === '/profilim/randevular/gecmis')
      .catch(error => { if (!String(error).includes('ERR_ABORTED')) throw error })
    await page.waitForFunction(() => location.pathname === '/profilim/randevular/gecmis')
    await historyTargetOpened()
    // A fresh link to the same history page keeps the redirect behavior working.
    await listenToCardFocus()
    await page.goto(origin + '/profilim/randevular/gecmis?appointmentId=6', { waitUntil: 'domcontentloaded' })
    await historyTargetOpened()
    if (split) {
      await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
      await rowsOf(page, width).first().waitFor()
      await twoColumns(page)
      // Another chip: the choice falls to a row of that chip; back on Tümü to its first row.
      await rowButton(page, 4).click()
      await chip(page, 'Geçmiş').click()
      await paneIs(page, 2)
      await chip(page, 'Tümü').click()
      await paneIs(page, (await domOrder(page))[0])
      // A live refresh keeps the chosen row and the note being typed.
      await rowButton(page, 2).click()
      await page.locator('#appointment-2 summary').filter({ hasText: 'Not Ekle' }).click()
      const note = page.locator('#appointment-2 textarea[name=note]')
      await note.fill('Devam eden not')
      const before = gets.filter(target => target.startsWith('user/appointments')).length
      const reread = page.waitForResponse(res => new URL(res.url()).pathname === '/api/user/appointments')
      await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
      await reread
      await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
      assert.ok(gets.filter(target => target.startsWith('user/appointments')).length > before, 'the list was read again')
      await paneIs(page, 2)
      assert.equal(await note.inputValue(), 'Devam eden not')
      await page.screenshot({ path: path.join(out, `${width}-iki-kolon.png`), fullPage: true })
    }
    // A background refresh locks nothing: an action started meanwhile sends its request, and the old
    // refresh answer does not bring the archived visit back.
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).waitFor()
    if (split) await rowButton(page, 3).click()
    await page.locator('#appointment-3').waitFor()
    let release = () => {}
    hold.promise = new Promise(resolve => { release = resolve })
    const sentBefore = writes.length
    await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
    await page.getByRole('status').filter({ hasText: 'Güncelleniyor' }).first().waitFor()
    const archive = page.locator('#appointment-3')
    assert.equal(await moreOf(archive, width, 'Arşivle').isEnabled(), true, 'the action button stays enabled during a refresh')
    page.once('dialog', dialog => dialog.accept())
    await pickAction(archive, width, 'Arşivle')
    for (const end = Date.now() + 10000; !writes.slice(sentBefore).includes('POST appointments/3/archive') && Date.now() < end;)
      await page.waitForTimeout(50)
    assert.ok(writes.slice(sentBefore).includes('POST appointments/3/archive'), 'the action request left while the refresh waited')
    release()
    hold.promise = null
    await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    assert.equal(await page.locator('#appointment-3').count(), 0, 'the stale refresh answer does not restore the archived visit')
    // E11: the result is a window with the mobile texts and one button; no status line repeats it.
    // The card left the list with its button, so Tamam moves the focus to the first card that is left.
    const result = page.getByRole('alertdialog')
    await result.waitFor()
    assert.equal(await result.getByRole('heading').innerText(), 'Arşivlendi')
    assert.equal(await result.locator('#app-alert-message').innerText(),
      'Randevu aktif listenizden kaldırıldı. Geçmiş Randevularım bölümünden görüntüleyebilirsiniz.')
    assert.deepEqual(await result.getByRole('button').allInnerTexts(), ['Tamam'])
    assert.equal(await page.getByRole('status').filter({ hasText: 'Randevu aktif listenizden' }).count(), 0)
    await result.getByRole('button', { name: 'Tamam' }).click()
    await result.waitFor({ state: 'detached' })
    const focused = await page.evaluate(() => {
      const active = document.activeElement
      return { card: !!active?.matches('article[id^="appointment-"]'), first: active === document.querySelector('article[id^="appointment-"]'), id: active?.id }
    })
    assert.deepEqual([focused.card, focused.first, focused.id === 'appointment-3'], [true, true, false], 'focus lands on the first remaining card')
    // A cancelled confirm does not invalidate the pending refresh: the badges and the rating button survive.
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).waitFor()
    if (split) await rowButton(page, 2).click()
    const rated = page.locator('#appointment-2')
    await rated.getByRole('button', { name: /Puanla|Değerlendir/ }).waitFor()
    let releaseCancel = () => {}
    hold.promise = new Promise(resolve => { releaseCancel = resolve })
    await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
    await page.getByRole('status').filter({ hasText: 'Güncelleniyor' }).first().waitFor()
    page.once('dialog', dialog => dialog.dismiss())
    await pickAction(rated, width, 'Arşivle')
    await page.waitForTimeout(100)
    releaseCancel()
    hold.promise = null
    await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    await rated.getByRole('button', { name: /Puanla|Değerlendir/ }).waitFor()
    // Escape closes the detail dialog and focus returns to the card (below lg).
    if (!split) {
      await rated.locator('summary').filter({ hasText: 'Not Ekle' }).click()
      await page.evaluate(() => { history.pushState({}, '', '?appointmentId=2') })
      const escDialog = page.getByRole('dialog', { name: 'Randevu detayı #2' })
      await escDialog.waitFor()
      await escDialog.getByRole('button', { name: 'Kapat' }).focus()
      await page.keyboard.press('Escape')
      await escDialog.waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'appointment-2', 'focus returns to the card after Escape')
    }
  })

  await open(browser, origin, width, 'isletme', business, businessRows, async (page, { gets, writes }) => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await businessChips(page, width)
    assert.equal(await page.locator('[data-appointment="16"], #appointment-16').count(), 0, 'a non-wash visit is not listed for a wash business')
    await page.screenshot({ path: path.join(out, `${width}-isletme.png`), fullPage: true })
    const reads = mine => gets.filter(target => target === 'customer-profile/detail/11/' + mine).length
    if (split) {
      await twoColumns(page)
      // One detail in the DOM: each selected row is read once, the others not at all.
      gets.splice(0, gets.length) // count only what this selection itself asks for
      await rowButton(page, 10).click()
      await paneIs(page, 10)
      assert.ok(reads(910) <= 1, 'the newly selected row is read at most once: ' + reads(910))
      // Selecting a row must not read the other rows' payment data again (the list primed them in one batch).
      const others = gets.filter(target => /^appointments\/(\d+)\//.test(target) && target.split('/')[1] !== '10')
      assert.deepEqual(others, [], 'the selection reads no other row: ' + others.join(','))
      assert.ok(gets.filter(target => target.startsWith('appointments/10/')).length <= 1,
        'the selected row is read at most once: ' + gets.join(','))
      assert.equal(await page.locator('#appointment-7').count(), 0)
      // One detail in the DOM: the payment row of the selected visit is rendered once.
      assert.equal(await page.locator('#appointment-10').getByText('Ödeme durumu', { exact: true }).count(), 1, 'the payment row renders once')
      const selectedText = await page.locator('#appointment-10').innerText()
      assert.equal((selectedText.match(/34 ABC 10/g) || []).length, 1, 'the selected visit appears once: ' + (selectedText.match(/34 ABC 10/g) || []).length)
      // The customer name is the card title; the trust row keeps only the badge.
      assert.equal((selectedText.match(/Müşteri On/g) || []).length, 1, 'the customer name appears once: ' + (selectedText.match(/Müşteri On/g) || []).length)
    } else {
      assert.equal(await articles(page).count(), 7)
      assert.equal(await page.locator('[id^="appointment-row-"]').count(), 0)
    }
    assert.equal(await page.getByText('Geçmişten kaldır', { exact: true }).count(), 0)
    assert.equal(await page.getByText('Yeniden Al', { exact: true }).count(), 0, 'rebooking is a customer action')
    await page.screenshot({ path: path.join(out, `${width}-isletme-son.png`), fullPage: true })
    await page.goto(origin + '/profilim/randevular?appointmentId=14', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(url => url.pathname === '/profilim/randevular/gecmis')
    await page.locator('#appointment-14').waitFor()
    // The linked visit opens in its detail window: the confirmation of "Geçmişten kaldır" is drawn in it, not behind it.
    const detail = page.getByRole('dialog', { name: 'Randevu detayı #14' })
    await detail.waitFor()
    const remove = () => pickAction(detail, width, 'Geçmişten kaldır')
    if (split) {
      // Escape closes the menu alone; the detail window under it stays.
      await moreOf(detail, width, '').click()
      await detail.getByRole('menu').waitFor()
      await page.keyboard.press('Escape')
      await detail.getByRole('menu').waitFor({ state: 'detached' })
      assert.ok(await detail.evaluate(node => node.open), 'the detail stays open after Escape in the menu')
    }
    const confirmBox = page.getByRole('alertdialog')
    await remove()
    await confirmBox.waitFor()
    assert.equal(await detail.locator('[role=alertdialog]').count(), 1, 'the confirmation is inside the open detail')
    assert.equal(await confirmBox.getByRole('heading').innerText(), 'Randevuyu Kaldır')
    // Escape answers the confirmation alone: the detail stays, nothing is sent.
    await page.keyboard.press('Escape')
    await confirmBox.waitFor({ state: 'detached' })
    await page.waitForTimeout(200)
    assert.ok(await detail.evaluate(node => node.open), 'the detail stays open after Escape in the confirmation')
    assert.ok(!writes.includes('POST appointments/14/hide-history'))
    await remove()
    await confirmBox.getByRole('button', { name: 'Kaldır', exact: true }).click()
    await page.locator('#appointment-14').waitFor({ state: 'detached' })
    assert.ok(writes.includes('POST appointments/14/hide-history'), 'the confirmed removal is sent')
  })

  // E11 behaviour of the result window: focus and keys, in the list and inside the detail window.
  await open(browser, origin, width, 'sonuc-penceresi', customer, customerRows, async (page, { hold, fail }) => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).waitFor()
    const box = page.getByRole('alertdialog')
    const archiveOf = (id, scope = page) => pickAction(scope.locator('#appointment-' + id), width, 'Arşivle')
    const starter = 'button:' + (split ? 'Diğer işlemler' : 'Arşivle')
    const active = () => page.evaluate(() => {
      const node = document.activeElement
      return node?.getAttribute('role') === 'alertdialog' ? 'window' : node?.tagName === 'BUTTON' ? 'button:' + (node.textContent.trim() || node.getAttribute('aria-label')) : node?.id || node?.tagName
    })
    const idle = () => page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    const archive = async (id, title) => {
      if (split && !(await page.locator('#appointment-' + id).count())) await rowButton(page, id).click()
      page.once('dialog', dialog => dialog.accept())
      await archiveOf(id)
      await box.waitFor()
      assert.equal(await box.getByRole('heading').innerText(), title)
    }
    // A refused write: the server text is one long word.
    fail['appointments/2/archive'] = 'X'.repeat(400)
    await archive(2, 'Arşivlenemedi')
    assert.equal(await active(), 'window', 'the window takes the focus when it opens')
    assert.ok(await box.evaluate(node => node.scrollWidth <= node.clientWidth), 'a long word wraps: no sideways scroll in the window')
    // Tab, then the list draws again under the window (a read): the focus stays on Tamam and Enter closes.
    await page.keyboard.press('Tab')
    assert.equal(await active(), 'button:Tamam')
    await idle()
    const reread = page.waitForResponse(response => new URL(response.url()).pathname === '/api/user/appointments')
    await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
    await reread
    await idle()
    await page.waitForTimeout(300)
    assert.equal(await active(), 'button:Tamam', 'a redraw of the list leaves the focus on Tamam')
    await page.keyboard.press('Enter')
    await box.waitFor({ state: 'detached' })
    assert.equal(await active(), starter, 'Enter on Tamam: back on the button that started the action')
    // Escape in the list.
    await archive(2, 'Arşivlenemedi')
    await page.keyboard.press('Escape')
    await box.waitFor({ state: 'detached' })
    assert.equal(await active(), starter, 'Escape: back on the button that started the action')
    if (!split) {
      // Inside the detail window: Escape and Tamam close the result alone, the detail stays and keeps the focus.
      await idle()
      await page.evaluate(() => { history.pushState({}, '', '?appointmentId=2') })
      const detail = page.getByRole('dialog', { name: 'Randevu detayı #2' })
      await detail.waitFor()
      for (const how of ['Escape', 'Tamam']) {
        await idle()
        page.once('dialog', dialog => dialog.accept())
        await archiveOf(2, detail)
        await box.waitFor()
        assert.equal(await detail.locator('[role=alertdialog]').count(), 1, 'the result is drawn inside the open detail')
        if (how === 'Escape') await page.keyboard.press('Escape')
        else await box.getByRole('button', { name: 'Tamam' }).click()
        await box.waitFor({ state: 'detached' })
        await page.waitForTimeout(200)
        assert.equal(await detail.count() && await detail.evaluate(node => node.open), true, 'the detail stays open after ' + how)
        assert.equal(await active(), starter, how + ': back on the button inside the detail')
        assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog[open]')), 'the focus is inside the detail')
      }
      await detail.getByRole('button', { name: 'Kapat' }).click()
      await detail.waitFor({ state: 'detached' })
    }
    // Tamam before the read after an archive has ended: the card takes the focus, then leaves the list.
    // The focus follows to the first card that is left; focus the reader moved elsewhere is not touched.
    delete fail['appointments/2/archive']
    for (const [id, moved] of [[3, false], [2, true]]) {
      await idle()
      let release = () => {}
      hold.promise = new Promise(resolve => { release = resolve })
      await archive(id, 'Arşivlendi')
      await box.getByRole('button', { name: 'Tamam' }).click()
      await box.waitFor({ state: 'detached' })
      assert.equal(await active(), 'appointment-' + id, 'the read is not over: the card is still there and takes the focus')
      if (moved) await chip(page, 'Tümü').focus()
      release()
      hold.promise = null
      await page.locator('#appointment-' + id).waitFor({ state: 'detached' })
      await idle()
      await page.waitForTimeout(200)
      const at = await page.evaluate(() => ({ body: document.activeElement === document.body, first: document.activeElement === document.querySelector('article[id^="appointment-"]') }))
      if (moved) assert.match(await active(), /^button:Tümü/, 'focus the reader moved stays where it is')
      else assert.deepEqual(at, { body: false, first: true }, 'the focus moves to the first card that is left')
    }
    // Another account: the window of the old one closes.
    fail['appointments/4/archive'] = 'Olmadı'
    await idle()
    await archive(4, 'Arşivlenemedi')
    await page.evaluate(next => {
      localStorage.setItem('th_user', JSON.stringify(next))
      window.dispatchEvent(new Event('th-auth'))
    }, { ...customer, id: 72, jwt: 'fixture-musteri-2' })
    await box.waitFor({ state: 'detached' })
    await group(page).waitFor()
    await idle()
    await page.waitForTimeout(300)
    assert.equal(await box.count(), 0, 'no result window of the previous account')
  })

  await open(browser, origin, width, 'sanayi', industrial, industrialRows, async page => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).getByRole('button', { name: 'Tümü (4)', exact: true }).waitFor()
    // Non-wash visits stay on the list of a business that is not a wash.
    await settles(page, width, [21, 22, 23, 24])
    await page.getByRole('button', { name: 'Geçmiş Servis Teklifleri', exact: true }).click()
    await group(page).waitFor({ state: 'detached' })
    const list = page.getByRole('list', { name: 'Teklif listesi' })
    const detail = page.locator('[aria-label="Seçili teklif"]')
    if (split) {
      await list.waitFor()
      assert.deepEqual(await domOrder(page), [23, 24], 'the latest offer comes first')
      await paneIs(page, 23)
      const [left, right] = [await list.boundingBox(), await detail.boundingBox()]
      assert.ok(left.x + left.width <= right.x, 'the list is left of the detail: ' + JSON.stringify({ left, right }))
      assert.ok(Math.abs(left.y - right.y) <= 1, 'list and detail start on one line: ' + JSON.stringify({ left, right }))
      assert.ok(right.width > left.width, 'the detail is the wider column')
      await detail.getByText('Yeni teklifin notu', { exact: true }).waitFor()
      await rowButton(page, 24).click()
      await paneIs(page, 24)
      await detail.getByText('Eski teklifin notu', { exact: true }).waitFor()
      assert.equal(await detail.getByText('Yeni teklifin notu', { exact: true }).count(), 0)
      assert.equal(await page.locator('dialog[open]').count(), 0)
    } else {
      await settles(page, width, [23, 24])
      assert.equal(await list.count(), 0, 'no offer list column below lg')
      assert.equal(await detail.count(), 0, 'no offer detail column below lg')
      const [first, second] = [await page.locator('#appointment-23').boundingBox(), await page.locator('#appointment-24').boundingBox()]
      if (width >= 768) { assert.ok(Math.abs(first.y - second.y) <= 2, 'offer cards start on one row at md'); assert.ok(first.x + first.width <= second.x, 'offer columns do not overlap') } else { assert.ok(second.y >= first.y + first.height, 'the offer cards are stacked on a phone') }
      assert.equal(await page.getByText('Eski teklifin notu', { exact: true }).count(), 0, 'the note waits for the detail')
      await page.locator('#appointment-24').getByRole('button', { name: 'Randevu detayı', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Randevu detayı #24' })
      await dialog.getByText('Eski teklifin notu', { exact: true }).waitFor()
      await dialog.getByRole('button', { name: 'Kapat' }).click()
      await dialog.waitFor({ state: 'detached' })
    }
    await page.screenshot({ path: path.join(out, `${width}-sanayi-teklifler.png`), fullPage: true })
    if (split) {
      // The single (expanded) offer on desktop has a remove button.
      const expanded = page.locator('#appointment-24')
      await expanded.getByRole('button', { name: 'Geçmişten kaldır', exact: true }).waitFor()
      page.once('dialog', dialog => dialog.accept())
      await expanded.getByRole('button', { name: 'Geçmişten kaldır', exact: true }).click()
      await expanded.waitFor({ state: 'detached' })
      assert.equal(await page.locator('#appointment-24').count(), 0, 'the offer is gone from the desktop detail')
    } else {
      // Opening the detail at 820 and resizing to 1366 must not crash (NotFoundError).
      await page.locator('#appointment-23').getByRole('button', { name: 'Randevu detayı', exact: true }).click()
      const detailDialog = page.getByRole('dialog', { name: 'Randevu detayı #23' })
      await detailDialog.waitFor()
      await page.setViewportSize({ width: 1366, height: 900 })
      await page.waitForTimeout(300)
      const dialogCount = await page.locator('dialog[open]').count()
      if (dialogCount > 0) {
        await page.getByRole('dialog', { name: 'Randevu detayı #23' }).getByRole('button', { name: 'Kapat' }).click()
      }
      assert.equal(await page.locator('dialog[open]').count(), 0, 'the dialog is closed after the resize')
      await page.setViewportSize({ width, height: 900 })
      await page.waitForTimeout(100)
    }
    await page.evaluate(() => document.querySelector('dialog[open]')?.close())
    await page.getByRole('button', { name: 'Randevular', exact: true }).click()
    await settles(page, width, split ? [21, 22, 23] : [21, 22, 23, 24])
  })

  await open(browser, origin, width, 'iki-isletme', twoShops, twoShopRows, async page => {
    await page.goto(origin + '/profilim/randevular?appointmentId=41', { waitUntil: 'domcontentloaded' })
    await page.getByRole('status').filter({ hasText: 'Bu randevu bu işletmede bulunamadı. Başka bir işletmenize ait olabilir.' }).waitFor()
    assert.equal(new URL(page.url()).search, '', 'the address is cleaned after the warning')
    const business = page.getByRole('combobox', { name: 'İşletme seç' })
    assert.equal(await business.inputValue(), '11', 'the chosen business does not change on its own')
    await settles(page, width, [31])
    assert.equal(await page.locator('dialog[open]').count(), 0, 'no other record opens')
    await page.screenshot({ path: path.join(out, `${width}-iki-isletme.png`), fullPage: true })
    // The warning is right: the visit is on the other business, and the same link opens it there.
    await business.selectOption('12')
    await settles(page, width, [41])
    await page.evaluate(() => { history.pushState({}, '', '?appointmentId=41') })
    if (split) await paneIs(page, 41)
    else await page.getByRole('dialog', { name: 'Randevu detayı #41' }).waitFor()
  })

  if (split) await open(browser, origin, width, 'uzun-liste', customer, longRows, async page => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await settles(page, width, longRows.map(row => row.id))
    const ids = await domOrder(page)
    const [first, last] = [ids[0], ids[ids.length - 1]]
    const place = id => rowButton(page, id).evaluate(node => {
      const { top, bottom, left, width } = node.getBoundingClientRect()
      // The row itself must be on top at its upper edge, middle and lower edge: a fixed bar over it is not "visible".
      const seen = [top + 4, (top + bottom) / 2, bottom - 4].every(y => node.contains(document.elementFromPoint(left + width / 2, y)))
      return { top: Math.round(top), bottom: Math.round(bottom), height: innerHeight, seen }
    })
    const inView = async (id, label) => {
      await paneIs(page, id)
      let at
      for (const end = Date.now() + 3000; Date.now() < end; await page.waitForTimeout(50)) {
        at = await place(id)
        if (at.top >= 0 && at.bottom <= at.height && at.seen) break
      }
      assert.ok(at.top >= 0 && at.bottom <= at.height && at.seen, label + ': ' + JSON.stringify(at))
      console.log(width, label, JSON.stringify(at))
    }
    const before = await place(last)
    assert.ok(before.top > before.height, 'the last row needs scrolling: ' + JSON.stringify(before))
    await page.goto(origin + '/profilim/randevular?appointmentId=' + last, { waitUntil: 'domcontentloaded' })
    await inView(last, 'the target below the fold is in view')
    assert.equal(new URL(page.url()).search, '')
    await page.screenshot({ path: path.join(out, `${width}-uzun-liste.png`) })
    const above = await place(first)
    assert.ok(above.bottom < 0, 'the first row is above the view: ' + JSON.stringify(above))
    await page.evaluate(id => { history.pushState({}, '', '?appointmentId=' + id) }, first)
    await inView(first, 'the target above the view is in view')
  })

  await open(browser, origin, width, 'koyu', customer, customerRows, async page => {
    await page.goto(origin + '/profilim/randevular', { waitUntil: 'domcontentloaded' })
    await group(page).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'dark theme')
    await customerChips(page, width)
    const look = await group(page).locator('button[aria-pressed="true"]').evaluate(node => ({
      text: getComputedStyle(node).color, box: getComputedStyle(node).backgroundColor,
    }))
    const light = color => {
      const [r, g, b] = color.match(/[\d.]+/g).map(Number).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const pair = [light(look.text), light(look.box)].sort((a, b) => b - a)
    console.log(width, 'dark pressed chip', JSON.stringify(look), 'contrast', ((pair[0] + 0.05) / (pair[1] + 0.05)).toFixed(2))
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
