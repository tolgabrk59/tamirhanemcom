// Loopback-only browser probe for P13 PC (E26 12, 13, 15, 16) on /profilim/teklifler?gecmis=1: the card in the mobile
// PastOffers order, the actions on the card, the in-card details, the plain rating window (a refused 403 on an
// approved offer; saved only when the backend allows a completed one), the note PUT (a refused 400 on an approved
// offer, 200 on a completed one), the completion date and paid amount PUTs on the same path (mobile PastOffers
// 728-885, 1441-1511: one field each, the shown value changed only after the backend's 200), the dialogs, light and
// dark, 390/820/1366. Every /api call is
// answered here; nothing leaves 127.0.0.1. `node scripts/past-offers.browser.cjs` boots the existing production build.
// Since 5702afb (2026-12-28) the card carries the mobile palette below lg (PastOfferCard's max-lg classes): the
// avatar badge is the app's MciCheckDecagram (the mobile icons carry only "lucide", no icon-name class) and "Not Ekle"
// is blue there; from lg on, and for "Yeniden Al", the inks are as before. The page title takes the phone bar's #4A4A4A.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()

const out = path.join('output', 'playwright', 'past-offers')
const user = { id: 71, jwt: 'fixture-pc', username: 'Test', name: 'Test', phone: '5550100', services: [] }
const details = (patch) => ({
  serviceAddress: 'Adres', categoryId: 9, fault: '', technician: '', vehicle: null,
  created: '2026-11-01', preferred: '', preferredAllDay: false, offered: '2026-11-02',
  matched: '2026-11-03', slot: '10:00-11:00', completed: '', completedAt: '2026-11-03T10:00:00.000Z',
  total: 500, payment: 500, urgent: false, condition: [], attachments: [], ...patch,
})
const car = (patch) => ({ brand: 'Fiat', model: 'Egea', year: '2019', plate: '34ABC1', fuel: '', mileage: '', maintenance: '', inspection: '', ...patch })
const row = (id, patch) => ({
  id, city: 'İstanbul', district: 'Kadıköy', scope: 'single', status: 'approved', notes: 'Randevu notu',
  createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-03T10:00:00.000Z', serviceName: 'Motor Merkezi',
  serviceLocation: 'Kadıköy', serviceId: 11, categoryName: 'Kaporta', vehicleInfo: 'Fiat Egea', vehiclePlate: '34ABC1',
  offerPrice: 150, serviceImage: '', serviceRating: null, ...patch,
})
const REFUSED = 'Yorum yazmak için randevunun tamamlanmış olması gerekiyor.'
const ORDER = ['Motor Merkezi', 'Fiat Egea', 'Teklif Fiyatı', 'Randevu', 'Tutar', 'Puan', 'Kaporta sol on', 'Düzenle', 'Yeniden Al', 'Detayları Göster']

module.exports = async function run(browser, origin, width) {
  fs.mkdirSync(out, { recursive: true })
  // 501: no picture (initial), no vehicle, unrated → the backend refuses (approved). 502: picture, car without a
  // year, note, rated. 503: completed (status tamamlandi) — the real past-offers route never returns a completed
  // row (route.ts:28,42-43) and the backend rejects its pastnote too (appointment.js:3383). This row simulates a
  // backend change that has not shipped yet: the rating and the note succeed only when the backend allows them.
  const rows = [
    row(501, { details: details({}), serviceRating: 4.6 }),
    row(502, { details: details({ vehicle: car({ year: '' }) }), serviceRating: 3.25, serviceImage: '/fixture-service.svg', pastnote: 'Kaporta sol on' }),
    row(503, { details: details({ vehicle: car({ plate: '' }) }), serviceName: 'Diğer Servis', status: 'tamamlandi' }),
  ]
  const writes = []
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  // The rebooking link opens /randevu, whose own calls are not this probe's subject.
  page.on('pageerror', error => { if (page.url().includes('/profilim/teklifler')) errors.push(error.message) })
  await context.addInitScript(user => localStorage.setItem('th_user', JSON.stringify(user)), user)
  const json = (route, body, status = 200) => route.fulfill({ status, json: body })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/fixture-service.svg')
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46"><rect width="46" height="46" fill="#c93"/></svg>' })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === '/api/user/offers') return json(route, { success: true, data: rows.filter(row => !row.hidden) })
    // The one list request: the ratings of this customer, with their appointment ids.
    if (url.pathname === '/api/user/ratings') return json(route, { success: true, data: [{ appointmentId: 502, rating: 4 }] })
    const target = url.searchParams.get('path') || ''
    if (request.method() !== 'GET') {
      writes.push({ method: request.method(), target, body: request.postDataJSON() })
      // rating.js 169: an approved (not completed) offer cannot be rated; appointment.js 3383: its pastnote
      // is not allowed either. The completed 503 is what the backend allows.
      const completed = target === 'ratings' ? request.postDataJSON().data.appointment === 503 : target === 'appointment-note/503'
      if (target === 'ratings') return completed ? json(route, { ok: true, success: true }) : json(route, { error: { message: REFUSED } }, 403)
      if (target.startsWith('appointment-note/')) return completed ? json(route, { ok: true, success: true })
        : json(route, { message: 'FIELDS_NOT_ALLOWED' }, 400)
      if (target.endsWith('/hide-history')) {
        const id = Number(target.split('/')[1])
        rows.find(row => row.id === id).hidden = true
        return json(route, { success: true, hiddenField: 'hidden_by_user', data: { id } })
      }
      return json(route, { success: true, data: {} })
    }
    if (target === 'account') return json(route, { id: user.id, services: [], service: null })
    return json(route, { data: [], success: true })
  })
  const results = []
  const check = async (name, fn) => {
    try { const detail = await fn(); results.push({ name, status: 'passed', detail: detail == null ? '' : String(detail) }) }
    catch (error) { results.push({ name, status: 'failed', detail: String(error.message).split('\n')[0] }) }
  }
  const main = page.locator('main')
  const card = id => main.locator('[data-offer-card="' + id + '"]')
  const ask = name => page.getByRole('dialog', { name, exact: true })
    // The picker's selects sit inside their own labels (<label>Gün<select>…), so a label's text also carries the selected
    // option ("Gün20"): the day, month and year are told apart by the start of the label text.
    const pickerSelect = (picker, label) => picker.getByLabel(new RegExp('^' + label))
  const button = (scope, name) => scope.getByRole('button', { name, exact: true })
  const text = async scope => (await scope.innerText()).replace(/\s+/g, ' ')
  // The buttons carry a color transition and keep the previous theme's color until it starts, so poll for this
  // theme's color only. The last color read is returned and asserted, so a wrong color still fails.
  const settledColor = async (scope, name, want) => {
    let color = ''
    for (const end = Date.now() + 10000; color !== want && Date.now() < end;) {
      color = await button(scope, name).evaluate(el => getComputedStyle(el).color)
      if (color !== want) await page.waitForTimeout(100)
    }
    return color
  }
// The ink of "Not Ekle" for this width and theme: the panel's (--th-fg) from lg on, the mobile blue below.
const noteInk = dark => width >= 1024 ? (dark ? 'rgb(248, 250, 252)' : 'rgb(90, 90, 90)') : (dark ? 'rgb(147, 197, 253)' : 'rgb(29, 78, 216)')
const themeColors = async dark => {
  for (const [name, want] of [['Yeniden Al', 'rgb(53, 53, 53)'], ['Not Ekle', noteInk(dark)]])
      assert.equal(await settledColor(card(501), name, want), want, name + ' color')
  }
  const t0 = Date.now()
  try {
    await page.goto(origin + '/profilim/teklifler?gecmis=1')
    await main.getByRole('heading', { level: 1, name: 'Geçmiş Teklifler' }).waitFor()
    await card(503).waitFor()
    await button(card(501), 'Değerlendir').waitFor()
    await check('history texts and the three cards render (16)', async () => {
      assert.equal(await main.getByText('Aldığınız ve verdiğiniz teklifler').count(), 1)
      assert.equal(await main.locator('[data-offer-card]').count(), 3)
      assert.equal(await button(main, 'Tümünü geçmişten kaldır').count(), 1)
    })
    await check('card order follows mobile PastOffers 989-1236', async () => {
      let at = -1
      const shown = await text(card(502))
      for (const label of ORDER) {
        const next = shown.indexOf(label)
        assert.ok(next > at, label + ' out of order in: ' + shown)
        at = next
      }
    })
    await check('status chip and location are gone; the card is no button and opens no window', async () => {
      assert.doesNotMatch(await text(card(501)), /Onaylandı|Kadıköy|İstanbul/)
      assert.equal(await main.getByRole('button', { name: /Teklif Fiyatı/ }).count(), 0)
      assert.equal(await main.locator('[data-offer-card][role="button"]').count(), 0)
      assert.equal(await page.getByRole('dialog').count(), 0)
      assert.equal(await card(501).getByText('M', { exact: true }).count(), 1, 'service initial')
  assert.equal(await card(501).locator('span.rounded-full.bg-th-bg > svg.lucide').count(), 1, 'badge on the avatar')
      assert.equal(await card(501).getByText('Model Yılı Belirtilmemiş').count(), 0, 'no car, no car section')
    })
    await check('picture, model year fallback, plate, service rating and the rated badge (1)', async () => {
      assert.equal(await card(502).locator('img[src="/fixture-service.svg"]').count(), 1)
      assert.equal(await card(502).getByText('Model Yılı Belirtilmemiş').count(), 1)
      assert.equal(await card(502).getByText('34ABC1').count(), 1)
      assert.equal(await card(502).getByText('3.3', { exact: true }).count(), 1, 'one decimal')
      assert.equal(await card(502).getByText('Değerlendirildi').count(), 1)
      assert.equal(await button(card(502), 'Değerlendir').count(), 0)
      assert.equal(await card(502).getByText('34ABC1').count(), 1)
      assert.equal(await card(503).getByText('34ABC1').count(), 0, 'no plate badge without a plate')
      assert.equal(await card(503).getByText('Puan', { exact: true }).count(), 0, 'no Puan card without a service rating')
      assert.equal(await button(card(501), 'Değerlendir').count(), 1)
    })
    await check('one column at 390, two from md', async () => {
      const first = await card(501).boundingBox(), second = await card(502).boundingBox()
      if (width >= 768) assert.equal(Math.round(first.y), Math.round(second.y), 'second card starts on the same row')
      else assert.ok(second.y > first.y, 'second card starts below')
    })
    await check('page and cards do not overflow', async () => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(overflow <= 1, 'overflow ' + overflow)
      for (const id of [501, 502, 503]) assert.ok(await card(id).evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'card ' + id)
      for (const [id, labels] of [[501, ['Randevu', 'Tutar', 'Puan']], [502, ['Randevu', 'Tutar', 'Puan']], [503, ['Randevu', 'Tutar']]])
        for (const label of labels) {
          const box = await card(id).getByText(label, { exact: true }).locator('xpath=../..').evaluate(el => [el.scrollWidth, el.clientWidth])
          assert.ok(box[0] <= box[1] + 1, 'box ' + id + ' ' + label + ' ' + box.join('/'))
        }
    })
    const colors = () => page.evaluate(() => {
      const parse = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
      const luminance = rgb => rgb.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
      const article = document.querySelector('[data-offer-card="501"]')
      const style = getComputedStyle(article)
  return { fg: parse(style.color), bg: parse(style.backgroundColor), theme: document.documentElement.className }
    })
    await check('koyu tema (varsayılan, açıkça seçili) okunur', async () => {
      await page.evaluate(() => { document.documentElement.classList.remove('light'); document.documentElement.classList.add('dark') })
      assert.equal(await card(501).count(), 1, 'the cards are listed while the theme is checked')
  await themeColors(true)
      const c = await colors()
      assert.match(c.theme, /(^| )dark( |$)/, 'the dark theme is chosen explicitly')
      const ratio = (() => { const L = rgb => rgb.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0); const [hi, lo] = [L(c.fg), L(c.bg)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) })()
      assert.ok(ratio >= 4.5, 'contrast ' + ratio.toFixed(2))
      await page.screenshot({ path: path.join(out, `past-offers-${width}-dark.png`), fullPage: true })
      return 'contrast ' + ratio.toFixed(2) + ' fg ' + c.fg.join(',')
    })
    await check('açık tema okunur', async () => {
      await page.evaluate(() => { document.documentElement.classList.remove('dark'); document.documentElement.classList.add('light') })
  // The title's ink once the light theme has settled: the panel's --th-fg from lg on, the phone bar's #4A4A4A below.
  const titleInk = width >= 1024 ? 'rgb(90, 90, 90)' : 'rgb(74, 74, 74)'
  await page.waitForFunction(ink => getComputedStyle(document.querySelector('main h1')).color === ink, titleInk)
      assert.equal(await card(501).count(), 1, 'the cards are listed while the theme is checked')
  await themeColors(false)
      const after = await colors()
      assert.match(after.theme, /(^| )light( |$)/)
      const L = rgb => rgb.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const ratio = (Math.max(L(after.fg), L(after.bg)) + 0.05) / (Math.min(L(after.fg), L(after.bg)) + 0.05)
      assert.ok(ratio >= 4.5, 'contrast ' + ratio.toFixed(2))
      await page.screenshot({ path: path.join(out, `past-offers-${width}.png`), fullPage: true })
      await page.evaluate(() => { document.documentElement.classList.remove('light') })
      return 'contrast ' + ratio.toFixed(2) + ' fg ' + after.fg.join(',') + ' bg ' + after.bg.join(',')
    })
    await check('details open inside the card, one card at a time', async () => {
      await button(card(501), 'Detayları Göster').click()
      await button(card(501), 'Detayları Gizle').waitFor()
      assert.equal(await ask('Teklif Talebi Detayı').count(), 0)
      await card(501).getByRole('button', { name: 'Tarih Bilgileri' }).click()
      assert.match(await text(card(501)), /Tamamlanma/)
      await button(card(502), 'Detayları Göster').click()
      await button(card(502), 'Detayları Gizle').waitFor()
      assert.equal(await button(card(501), 'Detayları Göster').count(), 1, 'the first card closed')
      await button(card(502), 'Detayları Gizle').click()
    })
    await check('plain rating window matches mobile 1590-1700', async () => {
      await button(card(501), 'Değerlendir').click()
      const rating = ask('Servisi Değerlendir')
      await rating.waitFor()
      assert.equal(await rating.getByText('Deneyiminizi değerlendirin').count(), 1)
      assert.equal(await rating.getByText('Yorumunuz (Opsiyonel)').count(), 1)
      for (const gone of ['Zamanında', 'Fiyat uygun', 'uygulama dışı', 'Vazgeç', 'Gönder']) assert.equal(await rating.getByText(gone).count(), 0, gone)
      assert.equal(await button(rating, 'İptal').count(), 1)
      assert.equal(await button(rating, 'Değerlendir').count(), 1)
      assert.equal(await rating.getByLabel('Yorum').getAttribute('placeholder'), 'Deneyiminizi paylaşın...')
    })
    await check('a refused 403 shows the server text and keeps the stars and the comment; nothing is "saved"', async () => {
      const rating = ask('Servisi Değerlendir')
      await button(rating, '5 yıldız').click()
      await rating.getByLabel('Yorum').fill('İyi iş')
      await button(rating, 'Değerlendir').click()
      await rating.getByRole('alert').waitFor()
      assert.equal(await rating.getByRole('alert').innerText(), REFUSED)
      assert.equal(await rating.getByLabel('Yorum').inputValue(), 'İyi iş')
      assert.equal(await rating.getByRole('button', { name: '5 yıldız' }).getAttribute('aria-pressed'), 'true')
      assert.equal(await ask('Değerlendirme Kaydedildi!').count(), 0)
      assert.equal(await card(501).getByText('Değerlendirildi').count(), 0)
    })
    await check('backend değişikliği bekleyen (tamamlandı teklif 503): the rating is saved and the mobile saved window shows (12)', async () => {
      const refusedDialog = ask('Servisi Değerlendir')
      await button(refusedDialog, 'İptal').click()
      await refusedDialog.waitFor({ state: 'detached' })
      const rating = ask('Servisi Değerlendir')
      await button(card(503), 'Değerlendir').click()
      await rating.waitFor()
      await button(rating, '5 yıldız').click()
      await button(rating, 'Değerlendir').click()
      const saved = ask('Değerlendirme Kaydedildi!')
      await saved.waitFor()
      assert.match(await text(saved), /5 yıldızlık değerlendirmeniz başarıyla kaydedildi\./)
      const sent = writes.filter(write => write.target === 'ratings')
      assert.equal(sent.length, 2)
      const refused = sent[0], allowed = sent[1]
      for (const write of [refused, allowed]) {
        assert.equal(write.method, 'POST')
        assert.equal(write.body.data.value, 5)
        assert.equal(write.body.data.service, 11)
        assert.equal(write.body.data.user, 71)
        assert.equal(write.body.data.off_platform_payment_suggested, false)
      }
      assert.equal(refused.body.data.appointment, 501, 'the refused one was the approved offer')
      assert.equal(allowed.body.data.appointment, 503, 'the saved one is the completed offer')
      await button(saved, 'Tamam').click()
      await saved.waitFor({ state: 'detached' })
      assert.equal(await button(card(503), 'Değerlendir').count(), 0)
      assert.equal(await button(card(501), 'Değerlendir').count(), 1, 'the refused offer can be tried again')
    })
    await check('backend değişikliği bekleyen (tamamlandı teklif 503): note PUT sends appointment-note/:id with the trimmed text (13)', async () => {
      await button(card(503), 'Not Ekle').click()
      const note = ask('Not Ekle')
      await note.getByRole('textbox').fill('  Sol kaporta  ')
      await button(note, 'Kaydet').click()
      await note.waitFor({ state: 'detached' })
      const sent = writes.find(write => write.target === 'appointment-note/503')
      assert.deepEqual(sent, { method: 'PUT', target: 'appointment-note/503', body: { data: { pastnote: 'Sol kaporta' } } })
      await card(503).getByText('Sol kaporta').waitFor()
      assert.equal(await button(card(503), 'Düzenle').count(), 1)
    })
    await check('the backend refuses the pastnote of an approved offer (400 FIELDS_NOT_ALLOWED): the server text shows, the saved note and the draft stay', async () => {
      await button(card(502), 'Düzenle').click()
      const edit = ask('Notu Düzenle')
      const input = edit.getByRole('textbox')
      assert.equal(await input.inputValue(), 'Kaporta sol on')
      await input.fill('   ')
      assert.ok(await button(edit, 'Kaydet').isDisabled())
      await input.fill('Taslak')
      await button(edit, 'Kaydet').click()
      assert.equal(await edit.getByRole('alert').innerText(), 'FIELDS_NOT_ALLOWED')
      assert.equal(await input.inputValue(), 'Taslak')
      await button(edit, 'İptal').click()
      await card(502).getByText('Kaporta sol on').waitFor()
      assert.equal(await card(502).getByText('Taslak').count(), 0)
      assert.equal(writes.filter(write => write.target === 'appointment-note/502').length, 1, 'one refused write')
    })
    await check('completion date and paid amount show in the details with their edit buttons (PastOffers 1441-1511)', async () => {
      await button(card(501), 'Detayları Göster').click()
      await button(card(501), 'Tamamlanma Tarihi').waitFor()
      assert.match(await text(card(501)), /Tamamlanma 03\.11\.2026 12:00-15:00/, 'the completion time stands in for the missing date')
      assert.match(await text(card(501)), /Ödenecek Tutar 500,00 ₺/)
      assert.equal(await button(card(501), 'Tamamlanma Tarihi').count(), 1)
      assert.equal(await button(card(501), 'Ödenecek Tutar').count(), 1)
    })
    await check('backend değişikliği bekleyen (tamamlandı teklif 503): the date window is the mobile picker and one PUT carries CompletedDate alone (728-788, 1935-2065)', async () => {
      await button(card(503), 'Detayları Göster').click()
      await button(card(503), 'Tamamlanma Tarihi').click()
      const picker = ask('Tamamlanma Tarihi')
      await picker.waitFor()
      assert.equal(await button(picker, 'İptal').count(), 1)
      assert.equal(await button(picker, 'Kaydet').count(), 1)
      const year = String(new Date().getFullYear())
      await pickerSelect(picker, 'Gün').selectOption('20')
      await pickerSelect(picker, 'Ay').selectOption('11')
      assert.equal(await pickerSelect(picker, 'Yıl').inputValue(), year)
      assert.match(await text(picker), /20 Aralık/)
      await button(picker, 'Kaydet').click()
      await picker.waitFor({ state: 'detached' })
      const sent = writes.find(write => write.target === 'appointment-note/503' && 'CompletedDate' in write.body.data)
      assert.deepEqual(sent, { method: 'PUT', target: 'appointment-note/503', body: { data: { CompletedDate: year + '-12-20' } } })
      assert.equal(await main.getByRole('status').innerText(), 'Tamamlanma tarihi güncellendi')
      await card(503).getByText('20.12.' + year).waitFor()
    })
    await check('the backend refuses the date of an approved offer (400): the mobile error text shows in the window, the shown date stays', async () => {
      await button(card(501), 'Detayları Göster').click()
      await button(card(501), 'Tamamlanma Tarihi').click()
      const picker = ask('Tamamlanma Tarihi')
      await picker.waitFor()
      await pickerSelect(picker, 'Gün').selectOption('20')
      await button(picker, 'Kaydet').click()
      await picker.getByRole('alert').waitFor()
      assert.equal(await picker.getByRole('alert').innerText(), 'Güncelleme başarısız: FIELDS_NOT_ALLOWED')
      assert.equal(await picker.count(), 1, 'the window stays open')
      await button(picker, 'İptal').click()
      await picker.waitFor({ state: 'detached' })
      assert.match(await text(card(501)), /Tamamlanma 03\.11\.2026 12:00-15:00/)
      assert.doesNotMatch(await text(card(501)), /20\.12\./)
    })
    await check('paid amount: an empty input is refused with the mobile text and sends nothing; a number goes as PaymentHistory alone (826-885)', async () => {
      await button(card(503), 'Detayları Göster').click()
      await button(card(503), 'Ödenecek Tutar').click()
      const amount = ask('Ödenecek Tutar')
      await amount.waitFor()
      const input = amount.getByLabel('Ödenecek Tutar')
      assert.equal(await input.getAttribute('placeholder'), '0.00')
      assert.equal(await input.inputValue(), '500')
      const before = writes.length
      await input.fill('')
      await button(amount, 'Kaydet').click()
      assert.equal(await amount.getByRole('alert').innerText(), 'Lütfen bir tutar girin.')
      assert.equal(writes.length, before, 'nothing is sent for an empty amount')
      await input.fill('375,5')
      await button(amount, 'Kaydet').click()
      await amount.waitFor({ state: 'detached' })
      assert.deepEqual(writes[before], { method: 'PUT', target: 'appointment-note/503', body: { data: { PaymentHistory: 375.5 } } })
      assert.equal(await main.getByRole('status').innerText(), 'Ödenecek tutar güncellendi')
      await card(503).getByText('375,50 ₺').waitFor()
    })
    await check('the backend refuses the amount of an approved offer (400): the mobile error text shows, the shown amount stays', async () => {
      await button(card(501), 'Detayları Göster').click()
      await button(card(501), 'Ödenecek Tutar').click()
      const amount = ask('Ödenecek Tutar')
      await amount.waitFor()
      await amount.getByLabel('Ödenecek Tutar').fill('1')
      await button(amount, 'Kaydet').click()
      await amount.getByRole('alert').waitFor()
      assert.equal(await amount.getByRole('alert').innerText(), 'Güncelleme başarısız: FIELDS_NOT_ALLOWED')
      await button(amount, 'İptal').click()
      await amount.waitFor({ state: 'detached' })
      assert.match(await text(card(501)), /Ödenecek Tutar 500,00 ₺/)
    })
    await check('rebook dialog carries the service and category rows, then the booking link (15)', async () => {
      await button(card(501), 'Yeniden Al').click()
      const rebook = ask('Yeniden Randevu Al')
      await rebook.getByText('Motor Merkezi', { exact: true }).waitFor()
      await rebook.getByText('Kaporta', { exact: true }).waitFor()
      assert.match(await text(rebook), /ile yeniden randevu almak ister misiniz/)
      await button(rebook, 'Randevu Al').click()
      await page.waitForURL('**/randevu?serviceId=11&categoryId=9&fromPastOffers=true')
      await page.goto(origin + '/profilim/teklifler?gecmis=1')
      await card(501).waitFor()
    })
    await check('the trash icon opens the mobile warning and cancel keeps the card (15)', async () => {
      await button(card(502), 'Randevuyu Sil').click()
      const remove = ask('Randevuyu Sil')
      assert.match(await text(remove), /Bu randevuyu geçmişinizden silmek istediğinizden emin misiniz\? Bu işlem geri alınamaz\./)
      await button(remove, 'İptal').click()
      await remove.waitFor({ state: 'detached' })
      assert.equal(await card(502).count(), 1)
      assert.equal(await writes.filter(write => write.target.endsWith('/hide-history')).length, 0)
    })
    await check('delete-all counts the rows, cancels once, then empties the list (15, 16)', async () => {
      await button(main, 'Tümünü geçmişten kaldır').click()
      const all = ask('Tüm Geçmişi Sil')
      assert.match(await text(all), /\(3 randevu\)/)
      await button(all, 'İptal').click()
      await all.waitFor({ state: 'detached' })
      assert.equal(await writes.filter(write => write.target.endsWith('/hide-history')).length, 0)
      await button(main, 'Tümünü geçmişten kaldır').click()
      await button(ask('Tüm Geçmişi Sil'), 'Hepsini Sil').click()
      await main.getByText('Geçmiş Teklif Yok').waitFor()
      await button(main, 'Yeni Randevu Oluştur').waitFor()
      assert.deepEqual(writes.filter(write => write.target.endsWith('/hide-history')).map(write => write.target).sort(),
        ['appointments/501/hide-history', 'appointments/502/hide-history', 'appointments/503/hide-history'])
    })
    await check('no page error and nothing else was written', async () => {
      assert.deepEqual(errors, [])
      assert.deepEqual(writes.filter(write => !/^(ratings|appointment-note\/\d+|appointments\/\d+\/hide-history)$/.test(write.target)), [])
    })
    const failed = results.filter(result => result.status === 'failed')
    fs.writeFileSync(path.join(out, `past-offers-${width}.json`), JSON.stringify({ width, ms: Date.now() - t0, results, writes, errors }, null, 2))
    for (const result of results) console.log(width, result.status.toUpperCase().padEnd(7), result.name, result.detail ? '— ' + result.detail : '')
    assert.equal(failed.length, 0, failed.map(result => result.name + ': ' + result.detail).join('\n'))
    console.log(width, 'PASS past offers:', results.length, 'checks')
  } catch (error) {
    fs.writeFileSync(path.join(out, `past-offers-${width}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('past-offers', width, { errors, writes, results }, (await main.innerText().catch(() => '')).slice(0, 600))
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module) {
  ;(async () => {
    const { chromium } = require('playwright')
    const listen = server => new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
    })
    process.env.NODE_ENV = 'production'
    process.env.STRAPI_API_URL = 'http://127.0.0.1:1/api'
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
      for (const width of [360, 390, 820, 1366]) await module.exports(browser, origin, width)
    } finally {
      if (browser) await browser.close()
      server.close()
      server.closeAllConnections()
      await app.close().catch(() => {})
    }
  })().then(() => process.exit(0), error => { console.error(error); process.exit(1) })
}
