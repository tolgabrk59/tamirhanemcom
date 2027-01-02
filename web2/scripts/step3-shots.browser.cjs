// Screenshots of the step-3 visual work at 390, 820 and 1366 (E25 history receipt, E38 typeback, E42 airound frame, E53 notification
// card), with the contrast of the status pill and the date block measured in the browser in both themes.
// Every API call is answered locally; no external request is allowed. `node scripts/step3-shots.browser.cjs` boots the built copy itself.
// Files: output/playwright/step3/<E>-<name>-<width>.png
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'step3')
const customer = { id: 71, username: 'musteri', name: 'Test Müşteri', phone: '5550100', jwt: 'fixture-musteri', services: [] }
const slot = (date, timeSlot) => ({ date, timeSlot })
const done = (id, patch = {}) => ({
  id, status: 'Tamamlandı', appointmentDate: '2026-12-10', timeSlot: '10:00-11:00', panelSlot: slot('2026-12-10', '10:00-11:00'),
  serviceId: 11, serviceName: 'Motor Merkezi', vehicleBrand: 'Volkswagen', vehicleModel: 'Golf', vehiclePlate: '34abc123',
  services: ['Dış Yıkama', 'İç Temizlik', 'Pasta Cila', 'Kuru'], serviceKeys: ['dis_yikama'], duration: 60,
  price: 450, paid: 'paid', refund: '', paymentMethod: 'card', mine: 71, noShowMarked: false,
  archivedByUser: false, archivedByService: false, hiddenByUser: false, hiddenByService: false,
  estimated: 30, reported: false, review: false, rebookUntil: '', percent: 0,
  createdAt: '2026-12-01T00:00:00.000Z', ...patch,
})
// A finished visit with four services, a plate and a service address; a cancelled one that was refunded; a no-show paid in cash;
// a visit awaiting its make-good (Ödeme Bekliyor) and one whose work has started (İşlem Başladı): two more tones of the status pill.
const rows = [
  done(51, { serviceAddress: 'Özgür Sk. No:12, Kazımiye Mah., Çorlu/Tekirdağ' }),
  done(52, { status: 'İptal', appointmentDate: '2026-11-28', timeSlot: '14:00-15:00', panelSlot: slot('2026-11-28', '14:00-15:00'), vehicleBrand: 'Fiat', vehicleModel: 'Egea', vehiclePlate: '06abc789', services: ['İç Temizlik'], duration: 45, price: 200, paid: 'refunded', refund: 'refunded' }),
  done(53, { status: 'Kullanıcı Gelmedi', appointmentDate: '2026-11-20', timeSlot: '09:00-10:00', panelSlot: slot('2026-11-20', '09:00-10:00'), vehicleBrand: 'Renault', vehicleModel: 'Clio', vehiclePlate: '35xyz321', services: ['Dış Yıkama', 'Jant Temizliği'], duration: 30, price: 150, paid: 'pending', paymentMethod: 'cash' }),
  done(54, { status: 'Ödeme Bekliyor', appointmentDate: '2026-11-14', timeSlot: '12:00-13:00', panelSlot: slot('2026-11-14', '12:00-13:00'), vehicleBrand: 'Peugeot', vehicleModel: '308', vehiclePlate: '16aaa333', services: ['Dış Yıkama'], duration: 30, price: 150, paid: 'pending', paymentMethod: 'card' }),
  done(55, { status: 'İşlem Başladı', appointmentDate: '2026-11-07', timeSlot: '15:00-16:00', panelSlot: slot('2026-11-07', '15:00-16:00'), vehicleBrand: 'Toyota', vehicleModel: 'Corolla', vehiclePlate: '34bbb444', services: ['İç Temizlik'], duration: 60, price: 300, paid: 'pending', paymentMethod: 'card' }),
]

// The contrast of an element's text over its own (maybe translucent) background, blended over the nearest opaque ancestor.
const CONTRAST = ({ selector, all }) => {
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const parse = s => (s.match(/[\d.]+/g) || []).map(Number)
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return +((hi + 0.05) / (lo + 0.05)).toFixed(2) }
  const measure = el => {
    const style = getComputedStyle(el)
    const fg = parse(style.color)
    let base = [255, 255, 255], node = el.parentElement
    while (node) { const c = parse(getComputedStyle(node).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) === 1) { base = c; break } node = node.parentElement }
    const bg = parse(style.backgroundColor), alpha = bg[3] ?? 1
    const solid = bg.slice(0, 3).map((v, i) => v * alpha + base[i] * (1 - alpha))
    const stops = [...style.backgroundImage.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].map(m => [+m[1], +m[2], +m[3]])
    // A gradient paints its opaque stops over the ancestor; a plain colour is blended by its own alpha.
    const over = stops.length ? stops : [solid]
    return { text: style.color, box: style.backgroundColor, base: 'rgb(' + base.join(', ') + ')', min: Math.min(...over.map(stop => ratio(fg, stop))) }
  }
  return (all ? [...document.querySelectorAll(selector)] : [document.querySelector(selector)].filter(Boolean)).map(measure)
}

async function open(browser, origin, width, user, theme, address, { reducedMotion = 'no-preference', masterEnabled = true } = {}) {
  fs.mkdirSync(out, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', reducedMotion })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const state = { errors: [], bad: [], files: [] }
  page.on('pageerror', error => state.errors.push(page.url() + ' ' + error.message))
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin === origin && response.status() >= 400) state.bad.push(response.status() + ' ' + url.pathname)
    if (/\/(typeback|airound|airound-still|testbott)\.webp$/.test(url.pathname)) state.files.push(url.pathname + ' ' + response.status())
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
    const json = body => route.fulfill({ status: 200, json: body })
    const target = url.searchParams.get('path')
    if (request.method() !== 'GET') return json({ success: true, data: {} })
    if (target === 'account') return json({ id: user.id, services: user.services, service: user.services[0] || null })
    if (url.pathname === '/api/user/appointments') return json({ success: true, data: rows })
    if (url.pathname === '/api/user/ratings') return json({ success: true, data: [{ appointmentId: 51, rating: 4 }] })
    if (target === 'support-conversations/my') return json({ success: true, categoryStats: {}, totalUnread: 0 })
    if (target === 'notifications/preferences') return json({ success: true, data: { masterEnabled, categorySettings: {} } })
    if (target === 'legal-consent/status') return json({ success: true, data: { documents: [] } })
    return json({ success: true, data: [], disabled: [], features: { paymentMode: 'lead_gen' } })
  })
  await page.goto(origin + address, { waitUntil: 'domcontentloaded' })
  return { context, page, state }
}

const shot = async (page, name, width, fullPage = true) => {
  const file = path.join(out, `${name}-${width}.png`)
  await page.screenshot({ path: file, fullPage })
  return file
}
const finish = async (state, what) => {
  assert.deepEqual(state.errors, [], what + ': no page error')
  assert.deepEqual(state.bad, [], what + ': no failed response')
}
const fits = async (page, what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), what + ': no sideways scroll')

module.exports = async function run(browser, origin, width) {
  // ---- E25: the receipt in the history tab, light ----
  {
    const { context, page, state } = await open(browser, origin, width, customer, 'light', '/profilim/randevular/gecmis')
    try {
      await page.locator('#appointment-51 .tarih-blok').waitFor()
      await page.locator('#appointment-53').waitFor()
      await page.locator('#appointment-55').waitFor()
      assert.equal(await page.locator('.tarih-blok').count(), 5)
      const read = await page.locator('#appointment-51 .sr-only').allInnerTexts()
      assert.deepEqual(read, ['10 Aralık 2026, 10:00-11:00', 'Diğer hizmetler: Pasta Cila, Kuru'])
      assert.match(await page.locator('#appointment-52').innerText(), /İptal edildi · İade edildi/)
      assert.equal(await page.locator('#appointment-52 strong.line-through').count(), 1, 'the cancelled price is struck')
      // 325-332: the short address of the service under its name, with the location mark; the mobile kisaAdres ("Kazımiye Mah., Çorlu/Tekirdağ").
      assert.equal(await page.locator('#appointment-51 .adres-satir').innerText(), 'Kazımiye, Çorlu')
      assert.equal(await page.locator('#appointment-51 .adres-satir svg').count(), 1, 'the location mark')
      // 286-288 with carwashStatus.ts 142-148, 109-116: the words and the tone of two more statuses.
      const more = await page.locator('#appointment-54 [class*="text-[9.5px]"], #appointment-55 [class*="text-[9.5px]"]').evaluateAll(nodes => nodes.map(node => ({ text: node.textContent, title: node.title, box: getComputedStyle(node).backgroundColor })))
      assert.deepEqual(more, [
        { text: 'TELAFİ BEKLİYOR', title: 'TELAFİ BEKLİYOR', box: 'rgba(5, 150, 105, 0.09)' },
        { text: 'İŞLEM BAŞLADI', title: 'İŞLEM BAŞLADI', box: 'rgba(14, 165, 165, 0.09)' },
      ], 'the make-good tone #059669 and the started tone #0EA5A5 as the tint')
      console.log(width, 'E25 more pills', JSON.stringify(more))
      // 317-319, 547: the stand-in of the photo is the app's one-colour car-wash icon (5702afb: MciCarWash of
      // @/components/icons/mobil, FisKarti.tsx:68) without a disc: no accent layer, the mobile blue on the svg.
      const disc = await page.locator('#appointment-51 [aria-hidden].grid').first().evaluate(node => {
        const svg = node.querySelector('svg')
        return { bg: getComputedStyle(node).backgroundColor, accent: svg.querySelector('.icon-accent') !== null, layers: svg.querySelectorAll('path').length, color: getComputedStyle(svg).color }
      })
      assert.deepEqual(disc, { bg: 'rgba(0, 0, 0, 0)', accent: false, layers: 1, color: 'rgb(59, 143, 217)' }, 'no disc, one tone')
      // One left edge for the date block, the price and the payment line (the panel's p-4).
      const lefts = await page.locator('#appointment-51').evaluate(card => ['.tarih-blok', 'strong.tabular-nums', '[data-payment-detail]']
        .map(selector => Math.round(card.querySelector(selector).getBoundingClientRect().left)))
      assert.equal(new Set(lefts).size, 1, 'the date block, the price and the payment line start at one left edge: ' + lefts)
      // A long status: the whole text stays in the DOM and the title, only the drawing is cut (mobile 598-599 does the same with this very label).
      const noShow = await page.locator('#appointment-53 [class*="text-[9.5px]"]').evaluate(node => ({
        text: node.textContent, title: node.title, cut: node.querySelector('.truncate').scrollWidth > node.querySelector('.truncate').clientWidth,
      }))
      assert.deepEqual([noShow.text, noShow.title, noShow.cut], ['KATILIM SAĞLANAMADI', 'KATILIM SAĞLANAMADI', true], 'the no-show pill: whole text, cut drawing')
      console.log(width, 'E25 left edges', lefts.join('/'), 'no-show pill', JSON.stringify(noShow))
      await fits(page, 'E25')
      const pill = await page.evaluate(CONTRAST, { selector: '[class*="text-[9.5px]"]', all: true })
      const block = await page.evaluate(CONTRAST, { selector: '.tarih-blok', all: true })
      const min = list => Math.min(...list.map(item => item.min))
      console.log(width, 'E25 light: pill', JSON.stringify(pill), 'block', JSON.stringify(block))
      assert.ok(min(pill) >= 4.5 && min(block) >= 4.5, 'E25 light: every text reads 4.5:1 or more')
      await finish(state, 'E25 light')
      console.log(width, 'E25', await shot(page, 'E25-gecmis', width))
      // ---- E25 forms: "Not Ekle" and "Sorun Bildir" of the first card open at this width: each form stays inside its card, nothing scrolls sideways
      await page.locator('#appointment-51 summary').filter({ hasText: 'Not Ekle' }).click()
      await page.locator('#appointment-51 summary').filter({ hasText: 'Sorun Bildir' }).click()
      await page.locator('#appointment-51 textarea').first().waitFor()
      const forms = await page.locator('#appointment-51 form').evaluateAll(nodes => nodes.map(form => {
        const card = form.closest('article').getBoundingClientRect(), box = form.getBoundingClientRect()
        return { open: !!form.closest('details')?.open, scroll: form.scrollWidth, client: form.clientWidth, left: Math.round(box.left), right: Math.round(box.right), cardRight: Math.round(card.right), inputs: form.querySelectorAll('input, textarea, select').length }
      }))
      assert.ok(forms.length >= 2 && forms.every(form => form.open), 'both forms are open: ' + JSON.stringify(forms))
      assert.ok(forms.every(form => form.scroll <= form.client && form.right <= form.cardRight && form.inputs > 0), 'every open form fits its card: ' + JSON.stringify(forms))
      await fits(page, 'E25 forms')
      console.log(width, 'E25 forms', JSON.stringify(forms))
      console.log(width, 'E25 forms', await shot(page, 'E25-forms', width))
    } catch (error) {
      await shot(page, 'E25-gecmis-FAIL', width).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  // ---- E25 in the dark theme: the same card with the dark text colours ----
  if (width === 390) {
    const { context, page, state } = await open(browser, origin, width, customer, 'dark', '/profilim/randevular/gecmis')
    try {
      await page.locator('#appointment-53').waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'dark theme')
      const pill = await page.evaluate(CONTRAST, { selector: '[class*="text-[9.5px]"]', all: true })
      const block = await page.evaluate(CONTRAST, { selector: '.tarih-blok', all: true })
      console.log(width, 'E25 dark: pill', JSON.stringify(pill), 'block', JSON.stringify(block))
      assert.ok(Math.min(...pill.map(item => item.min)) >= 4.5 && Math.min(...block.map(item => item.min)) >= 4.5, 'E25 dark: every text reads 4.5:1 or more')
      await finish(state, 'E25 dark')
      console.log(width, 'E25 dark', await shot(page, 'E25-gecmis-dark', width))
    } catch (error) {
      await shot(page, 'E25-gecmis-dark-FAIL', width).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  // ---- E38: the typeback pattern behind "Hizmetlerimiz" only ----
  {
    const { context, page, state } = await open(browser, origin, width, customer, 'light', '/hizmet-sec')
    try {
      const section = page.locator('section[aria-label="Hizmetlerimiz"]')
      await section.waitFor()
      const pattern = await section.locator('span[aria-hidden]').first().evaluate(node => getComputedStyle(node).backgroundImage)
      assert.match(pattern, /typeback\.webp/)
      assert.ok(state.files.includes('/typeback.webp 200'), 'the pattern file is served: ' + state.files.join(', '))
      await fits(page, 'E38')
      await finish(state, 'E38')
      console.log(width, 'E38', await shot(page, 'E38-hizmet-sec', width))
    } catch (error) {
      await shot(page, 'E38-hizmet-sec-FAIL', width).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  // ---- E53: the golden master card and the category icons; the card text measured in the browser in both states and themes ----
  for (const [theme, masterEnabled, name] of [['light', true, 'E53-tercihler'], ['light', false, 'E53-tercihler-kapali'], ['dark', true, 'E53-tercihler-dark']]) {
    if (width !== 390 && masterEnabled !== true) continue
    const { context, page, state } = await open(browser, origin, width, customer, theme, '/profilim/tercihler', { masterEnabled })
    try {
      const master = page.locator('section.bg-gradient-to-br').first()
      await master.waitFor()
      assert.equal(await page.locator('section.bg-gradient-to-br').count(), 1, 'one master card')
      assert.ok(await page.locator('[class*="size-[38px]"]').count() >= 3, 'the category icons')
      // The computed colour of the title and of the line under it, over both ends of the card gradient.
      const card = await master.evaluate(section => {
        const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
        const parse = s => (s.match(/[\d.]+/g) || []).map(Number).slice(0, 3)
        const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return +((hi + 0.05) / (lo + 0.05)).toFixed(2) }
        const stops = [...getComputedStyle(section).backgroundImage.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].map(m => [+m[1], +m[2], +m[3]])
        // The line under the title is the span right after it (text-xs on the phone, text-sm from lg since 5702afb).
        const title = getComputedStyle(section.querySelector('.font-bold')).color
        const line = getComputedStyle(section.querySelector('.font-bold').nextElementSibling).color
        const expected = section.className.includes('text-white') ? 'rgb(255, 255, 255)' : 'rgb(26, 26, 26)'
        return { stops: stops.map(s => 'rgb(' + s.join(', ') + ')'), title, line, expected, titleMin: Math.min(...stops.map(s => ratio(parse(title), s))), lineMin: Math.min(...stops.map(s => ratio(parse(line), s))) }
      })
      console.log(width, 'E53 card', theme, masterEnabled ? 'enabled' : 'disabled', JSON.stringify(card))
      assert.ok(card.stops.length === 2 && card.title === card.expected && card.line === card.expected, 'E53: the computed colour is the card colour (dark on gold, white on grey)')
      assert.ok(card.titleMin >= 4.5 && card.lineMin >= 4.5, 'E53: the card text reads 4.5:1 or more at both ends')
      await fits(page, 'E53')
      await finish(state, 'E53')
      console.log(width, 'E53', await shot(page, name, width))
    } catch (error) {
      await shot(page, name + '-FAIL', width).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  // ---- E42: the rotating frame in the centre button. The bar is drawn on the tab roots only (panelTabs.ts isTabBarPath) and hidden
  // from lg: this history page is a sub page and shows no bar at any width; the frame itself is read on the tab root /profilim. ----
  {
    const { context, page, state } = await open(browser, origin, width, customer, 'light', '/profilim/randevular/gecmis')
    try {
      await page.locator('#appointment-51').waitFor()
      const bar = page.locator('nav').filter({ has: page.locator('picture') }).first()
      assert.equal(await bar.isVisible(), false, 'a sub page draws no tab bar at any width')
      // A page without the bar must not load its animated frame (669 KB) either.
      const asked = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname).filter(name => /airound/.test(name)))
      assert.deepEqual(asked, [], 'no airound request on a page without the bar')
      assert.ok(!state.files.some(file => /airound/.test(file)), 'airound was not served: ' + state.files.join(', '))
      if (width < 1024) {
        await page.goto(origin + '/profilim', { waitUntil: 'domcontentloaded' })
        await bar.waitFor()
        await page.waitForFunction(() => { const img = document.querySelector('nav picture img'); return img && img.complete })
        const frame = await bar.locator('picture img').first().evaluate(img => ({ src: new URL(img.currentSrc || img.src).pathname, loaded: img.complete && img.naturalWidth > 0 }))
        assert.deepEqual([frame.src, frame.loaded], ['/airound.webp', true], 'the animated frame is the chosen source')
        assert.ok(state.files.includes('/airound.webp 200'), 'the frame file is served')
        const file = path.join(out, `E42-tabs-${width}.png`)
        await bar.screenshot({ path: file })
        console.log(width, 'E42', file, JSON.stringify(frame))
      } else {
        // The bar is display:none from lg up even on a tab root: its animated frame (669 KB) must not be downloaded either.
        console.log(width, 'E42', await shot(page, 'E42-tabs', width, false), '(lg:hidden: no bar at this width; airound not requested)')
      }
      await finish(state, 'E42')
    } catch (error) {
      await shot(page, 'E42-tabs-FAIL', width, false).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  // ---- E42 under prefers-reduced-motion: the still frame, on the tab root /profilim (this history page draws no bar) ----
  if (width === 390) {
    const { context, page, state } = await open(browser, origin, width, customer, 'light', '/profilim/randevular/gecmis', { reducedMotion: 'reduce' })
    try {
      await page.locator('#appointment-51').waitFor()
      const bar = page.locator('nav').filter({ has: page.locator('picture') }).first()
      assert.equal(await bar.isVisible(), false, 'a sub page draws no tab bar at any width')
      await page.goto(origin + '/profilim', { waitUntil: 'domcontentloaded' })
      await bar.waitFor()
      await page.waitForFunction(() => { const img = document.querySelector('nav picture img'); return img && img.complete })
      const frame = await bar.locator('picture img').first().evaluate(img => ({ src: new URL(img.currentSrc || img.src).pathname, loaded: img.complete && img.naturalWidth > 0 }))
      assert.deepEqual([frame.src, frame.loaded], ['/airound-still.webp', true], 'the still frame is the chosen source')
      await finish(state, 'E42 reduced')
      const file = path.join(out, `E42-tabs-reduced-${width}.png`)
      await bar.screenshot({ path: file })
      console.log(width, 'E42 reduced-motion', file, JSON.stringify(frame))
    } catch (error) {
      await shot(page, 'E42-tabs-reduced-FAIL', width, false).catch(() => {})
      throw error
    } finally { await context.close() }
  }
  console.log(width, 'PASS step3-shots')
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
