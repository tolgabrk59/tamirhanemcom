// Loopback-only integration probe for the damage report card (web2 parity with HasarBildirimModal).
// Exported like selection.browser.cjs: runDamageReport(browser, origin, width, state) against an isolated
// production build and the fixture Strapi. `node scripts/damage-report.browser.cjs` boots both itself.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/damage-report'
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const user = { id: 71, jwt: 'fixture-a', username: 'Test A', phone: 'fixture' }
const HOUR = 3600_000
const iso = ms => new Date(ms).toISOString()
const LONG_TEXT =
  'Sol ön çamurlukta yıkama sonrası yaklaşık 10 cm çizik oluştu, teslim alırken fark ettim ve işletmeye söyledim.'

module.exports = async function runDamageReport(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash', is_insured: false }
  const base = id => ({
    id,
    user: { id: 71 },
    status: 'Tamamlandı',
    createdAt: '2026-12-01T10:00:00.000Z',
    matchedDate: [{ date: '2026-12-01', timeSlot: '10:00-11:00' }],
    service: shop,
    free_rebook_used: false,
    replacedByAppointment: null,
    fault_records: [],
  })
  const rows = [
    { ...base(5), CompletedDate: iso(Date.now() - HOUR), updatedAt: iso(Date.now() - HOUR) },
    { ...base(6), CompletedDate: iso(Date.now() - 72 * HOUR), updatedAt: iso(Date.now() - 72 * HOUR) },
    { ...base(7), CompletedDate: iso(Date.now() - HOUR), updatedAt: iso(Date.now() - HOUR), free_rebook_used: true, replacedByAppointment: { id: 8 } },
    // Server-side status (appointments GET damageStatusOf): fault record, alias fields, dispute, expiry.
    {
      ...base(8), CompletedDate: iso(Date.now() - 3 * HOUR), updatedAt: iso(Date.now() - 3 * HOUR),
      fault_records: [{ id: 61, datetime: iso(Date.now() - 2 * HOUR), is_complate: false, faultinfo: JSON.stringify({ type: 'arac_hasar' }) }],
    },
    { ...base(9), CompletedDate: iso(Date.now() - 30 * HOUR), updatedAt: iso(Date.now() - 30 * HOUR), damageReportedAt: iso(Date.now() - 20 * HOUR), damageReportResponseDeadline: iso(Date.now() - 2 * HOUR), damageReportStatus: 'resolved' },
    { ...base(10), CompletedDate: iso(Date.now() - 5 * 24 * HOUR), updatedAt: iso(Date.now() - 5 * 24 * HOUR), damageReportedAt: iso(Date.now() - 4 * 24 * HOUR), damageReportStatus: 'rejected' },
    { ...base(11), CompletedDate: iso(Date.now() - 10 * 24 * HOUR), updatedAt: iso(Date.now() - 10 * 24 * HOUR), damageReportedAt: iso(Date.now() - 8 * 24 * HOUR), damageReportResponseDeadline: iso(Date.now() - HOUR), damageReportStatus: 'pending' },
  ]
  // The second account owns one clean completed appointment and nothing of account 71 (session-switch races).
  const rowsB = [{ ...base(75), user: { id: 72 }, CompletedDate: iso(Date.now() - 2 * HOUR), updatedAt: iso(Date.now() - 2 * HOUR) }]
  const damage = {
    posts: [], uploads: 0, duplicate: false, unexpected: [],
    // Live status source: the owner-only fault-record read (fault-record.js findOne → transformResponse).
    resolved: false, recordStatus: 200, recordGets: 0, recordAuth: [],
    // Owner-scoped appointment list reads (proxy -> Strapi) with the bearer they carried.
    listReads: [],
  }
  state.damage = damage
  state.search = async (req, p, id, reply) => {
    const raw = async () => {
      let body = ''
      for await (const chunk of req) body += chunk
      return body
    }
    if (req.method === 'POST' && p === '/api/upload') {
      const count = ((await raw()).match(/name="files"/g) || []).length
      damage.uploads++
      return reply(Array.from({ length: count }, (_, i) => ({ id: 100 + i })))
    }
    if (req.method === 'POST' && p === '/api/fault-records') {
      const body = JSON.parse(await raw())
      damage.posts.push({ body, auth: req.headers.authorization })
      if (damage.duplicate)
        return reply({ error: { message: 'Bu randevu için hasar bildirimi zaten oluşturulmuş.' } }, 400)
      return reply({ data: { id: 501, ...body.data } })
    }
    if (req.method === 'GET' && p === '/api/fault-records/501') {
      damage.recordGets++
      damage.recordAuth.push(req.headers.authorization)
      if (damage.recordStatus !== 200) return reply({ error: { message: 'Kayıt bulunamadı.' } }, damage.recordStatus)
      // Real transformResponse shape; no appointment status is invented on the appointments rows.
      return reply({
        data: {
          id: 501,
          attributes: {
            fault: 'gizli metin',
            faultinfo: JSON.stringify({ type: 'arac_hasar', reported_via: 'hasar_bildirim_web_v1' }),
            datetime: damage.posts[0]?.body.data.datetime,
            is_complate: damage.resolved,
            createdAt: damage.posts[0]?.body.data.datetime,
          },
        },
      })
    }
    if (req.method !== 'GET') {
      damage.unexpected.push(req.method + ' ' + p)
      return reply({}, 405)
    }
    // Owner-scoped answers: fixture-b (user 72) sees appointment 75 only; user 71 keeps rows 5-11.
    const bearer = req.headers.authorization || ''
    const viewer = bearer === 'Bearer fixture-b' ? 72 : 71
    const own = viewer === 72 ? rowsB : rows
    if (p === '/api/users/me') return reply({ id: viewer, services: [] })
    if (p === '/api/appointments') {
      damage.listReads.push(bearer)
      return reply({ data: own })
    }
    const detail = own.find(row => p === '/api/appointments/' + row.id)
    if (detail) return reply({ data: detail })
    // Unrelated widgets the profile page mounts need a minimal valid shape, otherwise their Next routes
    // answer 500/502 and surface as page errors. Writes to them still hit the 405 guard above.
    const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
    if (p === '/api/ratings' || p === '/api/notifications') return reply(emptyPage)
    if (p === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
    if (p === '/api/wallets/me') return reply({ data: { balance: 0 } })
    // Anything else gets an empty object; only damage paths are asserted.
    return reply({})
  }

  const context = await browser.newContext({
    viewport: { width, height: 900 },
    timezoneId: 'Europe/Istanbul',
    serviceWorkers: 'block',
    geolocation: { latitude: 41.015, longitude: 28.979 },
  })
  await context.grantPermissions(['geolocation'], { origin })
  await context.addInitScript(() => {
    // With __geoHold the position callback is parked until the probe releases it, which keeps the submit inside
    // its "await currentLocation()" window. Everything the card could do afterwards is logged: appointment
    // fetches with their bearer, th_user / th_damage_reports writes, and the success notice wherever it renders.
    window.__geoHold = false
    window.__geoPending = []
    window.__damageLog = { fetches: [], writes: [], notices: [] }
    if (navigator.geolocation) {
      const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
      navigator.geolocation.getCurrentPosition = (ok, fail, opts) => {
        if (!window.__geoHold) return real(ok, fail, opts)
        window.__geoPending.push(() => real(ok, fail, opts))
      }
    }
    const realFetch = window.fetch
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || ''
      if (url.includes('/api/user/appointments')) {
        const headers = (init && init.headers) || {}
        window.__damageLog.fetches.push({ method: (init && init.method) || 'GET', url, auth: headers.Authorization || '' })
      }
      return realFetch.apply(this, arguments)
    }
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'th_user' || key === 'th_damage_reports') window.__damageLog.writes.push({ key, value: String(value) })
      return setItem.call(this, key, value)
    }
    document.addEventListener('DOMContentLoaded', () => {
      const seen = text => window.__damageLog.notices.push(String(text).slice(0, 80))
      new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            const text = node.nodeType === 1 ? node.innerText || node.textContent : node.textContent
            if (text && text.includes('Hasar bildiriminiz alındı')) seen(text)
          }
          if (record.type === 'characterData' && (record.target.textContent || '').includes('Hasar bildiriminiz alındı'))
            seen(record.target.textContent)
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    })
  })
  const page = await context.newPage()
  const errors = state.errors
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => errors.push(e.message))
  // Seed the fixture session only when absent, so a session switch performed by the race scenarios sticks.
  await context.addInitScript(user => { if (!localStorage.getItem('th_user')) localStorage.setItem('th_user', JSON.stringify(user)) }, user)
  const status = card => card.getByRole('status').filter({ hasText: 'Hasar bildirimi alındı' })
  const alert = (card, text) => card.getByRole('alert').filter({ hasText: text })
  const submit = card => card.getByRole('button', { name: 'Hasar Bildirimini Gönder' })
  // The card also hosts the general issue report (textarea[name=description]); scope to the damage details.
  const damageForm = card =>
    card.locator('summary').filter({ hasText: /^Araçta Hasar Bildir$/ }).locator('xpath=ancestor::details[1]')
  const notes = () => page.evaluate(() => JSON.parse(localStorage.getItem('th_damage_reports') || '{}'))
  const label = (card, text) => card.getByRole('status').filter({ hasText: 'Hasar bildirimi alındı · ' + text })
  const inceleme = card => card.getByRole('button', { name: /^İnceleme/ })
  const rebook = card => card.getByRole('link', { name: 'Yeniden Al' })
  try {
    await page.goto(origin + '/profilim/randevular#gecmis')
    await page.waitForURL(url => url.pathname === '/profilim/randevular/gecmis' && !url.hash) // P08: the old hash address
    const card = page.locator('#appointment-5')
    await card.waitFor()
    const damageDetails = damageForm(card)
    // Rows that already carry a server-side report: status card only, never a second form.
    for (const [id, text] of [[8, 'Servis yanıtı bekleniyor'], [9, 'Sonuçlandı'], [10, 'İtiraz incelemede'], [11, 'Yanıt süresi doldu']]) {
      const row = page.locator('#appointment-' + id)
      await label(row, text).waitFor()
      assert.equal(await row.getByText('Araçta Hasar Bildir', { exact: true }).count(), 0)
      // Scoped to the damage details: the card also hosts the general issue report's textarea[name=description].
      assert.equal(await damageForm(row).locator('textarea[name=description]').count(), 0)
      assert.equal(await row.getByRole('button', { name: 'Hasar Bildirimini Gönder' }).count(), 0)
    }
    assert.match(await page.locator('#appointment-8').innerText(), /\d+ (gün|saat) kaldı/)
    // Unresolved reports replace Yeniden Al with İnceleme (mobile 5099-5130); resolved restores Yeniden Al.
    for (const id of [8, 10, 11]) {
      assert.equal(await inceleme(page.locator('#appointment-' + id)).count(), 1)
      assert.equal(await rebook(page.locator('#appointment-' + id)).count(), 0)
    }
    assert.equal(await rebook(page.locator('#appointment-9')).count(), 1)
    assert.equal(await inceleme(page.locator('#appointment-9')).count(), 0)
    // İnceleme opens the remaining time, the dispute state and the expiry explanation, one panel each.
    await inceleme(page.locator('#appointment-8')).click()
    await page.locator('#appointment-8').locator('p[role=status]').filter({ hasText: 'İnceleme Süreci' }).waitFor()
    assert.match(await page.locator('#appointment-8').innerText(), /Kalan süre: \d+ (gün|saat) kaldı/)
    assert.equal(await inceleme(page.locator('#appointment-8')).getAttribute('aria-expanded'), 'true')
    await inceleme(page.locator('#appointment-10')).click()
    await page.locator('#appointment-10').locator('p[role=status]').filter({ hasText: 'İtiraz İncelemede' }).waitFor()
    await inceleme(page.locator('#appointment-11')).click()
    // The status card (div[role=status]) repeats the expiry sentence; the opened panel is the only p[role=status].
    await page.locator('#appointment-11').locator('p[role=status]').filter({ hasText: 'Servisin maksimum yanıt süresi doldu' }).waitFor()
    assert.match(await page.locator('#appointment-11').innerText(), /Servisin maksimum yanıt süresi doldu\./)
    await inceleme(page.locator('#appointment-8')).click()
    assert.equal(await page.locator('#appointment-8').locator('p[role=status]').filter({ hasText: 'İnceleme Süreci' }).count(), 0)
    // No report yet: the rebook action is offered.
    assert.equal(await rebook(card).count(), 1)
    // Expired and transferred appointments never offer the form (app: remainingMs <= 0 / udmIsTransferred → null).
    assert.equal(await page.locator('#appointment-6').getByText('Araçta Hasar Bildir', { exact: true }).count(), 0)
    assert.equal(await page.locator('#appointment-7').getByText('Araçta Hasar Bildir', { exact: true }).count(), 0)
    await card.getByText('Araçta Hasar Bildir', { exact: true }).click()
    // Client validation mirrors the app's feedback before any request is sent (the form is noValidate).
    await damageDetails.locator('input[type=file][multiple]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }])
    await damageDetails.locator('textarea[name=description]').fill('kısa')
    await submit(damageDetails).click()
    await alert(damageDetails, 'Eksik Fotoğraf').waitFor()
    await damageDetails.locator('input[type=file][multiple]').setInputFiles([{ name: 'b.png', mimeType: 'image/png', buffer: PNG }])
    await submit(damageDetails).click()
    await alert(damageDetails, 'Açıklama Biraz Kısa').waitFor()
    assert.equal(damage.uploads, 0)
    assert.equal(damage.posts.length, 0)
    await damageDetails.locator('textarea[name=description]').fill(LONG_TEXT)
    await damageDetails.locator('input[name=requestedAmount]').fill('1500')
    await submit(damageDetails).click()
    await status(card).waitFor()
    // Pending at once (app markDamageReportSubmitted): İnceleme replaces Yeniden Al without waiting for a reload.
    await label(card, 'Servis yanıtı bekleniyor').waitFor()
    await inceleme(card).waitFor()
    assert.equal(await rebook(card).count(), 0)
    await inceleme(card).click()
    await card.locator('p[role=status]').filter({ hasText: 'İnceleme Süreci' }).waitFor()
    assert.match(await card.innerText(), /Kalan süre: \d+ (gün|saat) kaldı/)
    // Upload first, then fault-record, both with the session token (app: POST /upload → POST /fault-records).
    assert.equal(damage.uploads, 1)
    assert.equal(damage.posts.length, 1)
    const data = damage.posts[0].body.data
    assert.equal(damage.posts[0].auth, 'Bearer fixture-a')
    assert.equal(data.fault, LONG_TEXT)
    assert.equal(data.appointments[0], 5)
    assert.deepEqual(data.media, [100, 101])
    assert.equal(data.is_complate, false)
    const info = JSON.parse(data.faultinfo)
    assert.equal(info.type, 'arac_hasar')
    assert.equal(info.requested_amount, 1500)
    assert.equal(info.business_name, 'Motor Merkezi')
    assert.equal(info.service_is_insured_snapshot, false)
    // Device-local mirror: actor scoped, timestamps only, no token or content.
    const stored = await notes()
    assert.deepEqual(Object.keys(stored), ['71'])
    assert.deepEqual(Object.keys(stored['71']), ['5'])
    assert.deepEqual(Object.keys(stored['71']['5']).sort(), ['recordId', 'reportedAt', 'responseDeadline'])
    assert.equal(stored['71']['5'].recordId, 501)
    assert.equal(JSON.stringify(stored).includes('fixture-a'), false)
    assert.equal(JSON.stringify(stored).includes(LONG_TEXT), false)
    await page.reload()
    await status(page.locator('#appointment-5')).waitFor()
    await label(page.locator('#appointment-5'), 'Servis yanıtı bekleniyor').waitFor()
    assert.equal(await page.locator('#appointment-5').getByText('Araçta Hasar Bildir', { exact: true }).count(), 0)
    // Stored note survives the reload: still İnceleme, no Yeniden Al.
    await inceleme(page.locator('#appointment-5')).waitFor()
    assert.equal(await rebook(page.locator('#appointment-5')).count(), 0)
    // The live status is read from the record with the session token; nothing came from the appointment row.
    assert.equal(rows[0].damageReportStatus, undefined)
    assert.equal(rows[0].fault_records.length, 0)
    const getsAfterLoad = damage.recordGets
    assert.ok(getsAfterLoad >= 1)
    assert.ok(damage.recordAuth.every(auth => auth === 'Bearer fixture-a'))
    // The shop completes the review: a focus refresh turns the same card resolved and Yeniden Al returns.
    damage.resolved = true
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await label(page.locator('#appointment-5'), 'Sonuçlandı').waitFor()
    assert.ok(damage.recordGets > getsAfterLoad)
    await rebook(page.locator('#appointment-5')).waitFor()
    assert.equal(await inceleme(page.locator('#appointment-5')).count(), 0)
    // Reload with the record resolved: same answer, read again from the record.
    await page.reload()
    await label(page.locator('#appointment-5'), 'Sonuçlandı').waitFor()
    await rebook(page.locator('#appointment-5')).waitFor()
    assert.equal(await inceleme(page.locator('#appointment-5')).count(), 0)
    // Record pending again, then unreadable (503) or missing (404): the card stays pending with İnceleme,
    // never a false resolution.
    damage.resolved = false
    await page.reload()
    await label(page.locator('#appointment-5'), 'Servis yanıtı bekleniyor').waitFor()
    await inceleme(page.locator('#appointment-5')).waitFor()
    assert.equal(await rebook(page.locator('#appointment-5')).count(), 0)
    for (const status of [503, 404]) {
      damage.recordStatus = status
      await page.reload()
      await label(page.locator('#appointment-5'), 'Servis yanıtı bekleniyor').waitFor()
      assert.equal(await inceleme(page.locator('#appointment-5')).count(), 1)
      assert.equal(await rebook(page.locator('#appointment-5')).count(), 0)
    }
    damage.recordStatus = 200
    // Legacy note without recordId: still pending from the stored timestamps, no record read at all.
    await page.evaluate(() => localStorage.setItem('th_damage_reports', JSON.stringify({ 71: { 5: { reportedAt: new Date(Date.now() - 3600e3).toISOString(), responseDeadline: new Date(Date.now() + 6 * 864e5).toISOString() } } })))
    const getsBeforeLegacy = damage.recordGets
    await page.reload()
    await label(page.locator('#appointment-5'), 'Servis yanıtı bekleniyor').waitFor()
    assert.equal(await inceleme(page.locator('#appointment-5')).count(), 1)
    assert.equal(await rebook(page.locator('#appointment-5')).count(), 0)
    await page.locator('#appointment-5').waitFor()
    await page.waitForTimeout(500)
    assert.equal(damage.recordGets, getsBeforeLegacy)
    // A note stored under another account never shows on this account's card; Yeniden Al is back.
    await page.evaluate(() => localStorage.setItem('th_damage_reports', JSON.stringify({ 72: { 5: { reportedAt: new Date().toISOString(), responseDeadline: new Date(Date.now() + 864e5).toISOString() } } })))
    await page.reload()
    await page.locator('#appointment-5').getByText('Araçta Hasar Bildir', { exact: true }).waitFor()
    assert.equal(await status(page.locator('#appointment-5')).count(), 0)
    assert.equal(await inceleme(page.locator('#appointment-5')).count(), 0)
    assert.equal(await rebook(page.locator('#appointment-5')).count(), 1)
    // Another device already reported: the backend duplicate becomes a localized 409 and nothing is persisted.
    await page.evaluate(() => localStorage.removeItem('th_damage_reports'))
    await page.reload()
    const again = page.locator('#appointment-5')
    const againDamage = damageForm(again)
    await again.getByText('Araçta Hasar Bildir', { exact: true }).click()
    await againDamage.locator('input[type=file][multiple]').setInputFiles([
      { name: 'c.png', mimeType: 'image/png', buffer: PNG },
      { name: 'd.png', mimeType: 'image/png', buffer: PNG },
    ])
    await againDamage.locator('textarea[name=description]').fill(LONG_TEXT)
    damage.duplicate = true
    await submit(againDamage).click()
    await alert(againDamage, 'zaten oluşturulmuş').waitFor()
    // Exactly one warning, and this card cannot submit again (strict locator + disabled submit).
    assert.equal(await againDamage.getByRole('alert').count(), 1)
    assert.equal(await submit(againDamage).isDisabled(), true)
    assert.equal(damage.posts.length, 2)
    assert.deepEqual(await notes(), {})
    assert.deepEqual(damage.unexpected, [])
    assert.equal(JSON.stringify(damage.recordAuth).includes('fixture-b'), false)

    // ── Race G1: real session switch (other tab) while geolocation is held ⇒ zero POST ─────────────────────
    // DamageReport.tsx:264 captures the token, :280 awaits currentLocation(); the account changes in between.
    const userB = { id: 72, jwt: 'fixture-b', username: 'Test B', phone: 'fixture' }
    const storedUser = () => page.evaluate(() => JSON.parse(localStorage.getItem('th_user') || 'null'))
    const damageLog = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__damageLog)))
    const bCard = () => page.locator('#appointment-75')
    const waitFor = async (condition, label, attempts = 60) => {
      for (let i = 0; i < attempts && !(await condition()); i++) await page.waitForTimeout(100)
      assert.ok(await condition(), label)
    }
    // Second tab of the same context: the switch is one synchronous localStorage write there (a real storage
    // event in the probe tab). Opened before anything is held so the switch itself takes milliseconds.
    const other = await context.newPage()
    await other.goto(origin + '/favicon.ico')
    assert.equal(await other.evaluate(() => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt), 'fixture-a', 'second tab shares the origin storage')
    const switchSession = user => other.evaluate(u => localStorage.setItem('th_user', JSON.stringify(u)), user)
    const fillDamageForm = async details => {
      await details.locator('input[type=file][multiple]').setInputFiles([
        { name: 'g.png', mimeType: 'image/png', buffer: PNG },
        { name: 'h.png', mimeType: 'image/png', buffer: PNG },
      ])
      await details.locator('textarea[name=description]').fill(LONG_TEXT)
    }
    // Clean fixture-a state: record readable, no stored note, fresh page with the reportable card 5.
    const resetToA = async () => {
      damage.duplicate = false
      damage.recordStatus = 200
      damage.resolved = false
      await page.evaluate(u => localStorage.setItem('th_user', JSON.stringify(u)), user)
      await page.evaluate(() => localStorage.removeItem('th_damage_reports'))
      await page.reload()
      const card = page.locator('#appointment-5')
      await card.getByText('Araçta Hasar Bildir', { exact: true }).waitFor()
      return card
    }
    // fixture-b active in the probe tab: its own card 75 (no report) is rendered, the old card 5 is gone.
    const bListActive = async () => {
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('th_user') || 'null')?.jwt === 'fixture-b')
      await bCard().getByText('Araçta Hasar Bildir', { exact: true }).waitFor()
      assert.equal(await page.locator('#appointment-5').count(), 0, 'the old account\'s card is not rendered for fixture-b')
    }
    let gCard = await resetToA()
    await gCard.getByText('Araçta Hasar Bildir', { exact: true }).click()
    const g1Details = damageForm(gCard)
    await fillDamageForm(g1Details)
    const postsBeforeG1 = damage.posts.length
    const uploadsBeforeG1 = damage.uploads
    const logBeforeG1 = await damageLog()
    await page.evaluate(() => { window.__geoHold = true; window.__geoPending = [] })
    await submit(g1Details).click()
    await waitFor(async () => (await page.evaluate(() => window.__geoPending.length)) === 1, 'G1: the submit waits inside currentLocation() (position callback held)', 30)
    assert.equal(damage.posts.length, postsBeforeG1, 'G1: nothing sent while the position is pending')
    assert.equal(damage.uploads, uploadsBeforeG1, 'G1: no upload while the position is pending')
    // The other account signs in from the second tab while the position is still held.
    await switchSession(userB)
    await bListActive()
    assert.equal(damage.posts.length, postsBeforeG1, 'G1: still no POST after the account switch')
    // Release the position: the submit continues after "await currentLocation()" with the token captured before.
    await page.evaluate(() => { window.__geoHold = false; const go = window.__geoPending.shift(); if (go) go() })
    await page.waitForTimeout(1500)
    const logAfterG1 = await damageLog()
    const g1Fetches = logAfterG1.fetches.slice(logBeforeG1.fetches.length)
    const g1 = {
      posts: damage.posts.length - postsBeforeG1,
      uploads: damage.uploads - uploadsBeforeG1,
      postFetches: g1Fetches.filter(f => f.method === 'POST').length,
      oldAccountFetches: g1Fetches.filter(f => f.auth === 'Bearer fixture-a').length,
      newAccountFetches: g1Fetches.filter(f => f.auth === 'Bearer fixture-b').length,
      writes: logAfterG1.writes.slice(logBeforeG1.writes.length),
      notices: logAfterG1.notices.slice(logBeforeG1.notices.length),
      notes: await notes(),
      storedId: (await storedUser())?.id,
      aCards: await page.locator('#appointment-5').count(),
      bCardVisible: await bCard().getByText('Araçta Hasar Bildir', { exact: true }).count(),
      bStatus: await status(bCard()).count(),
      bInceleme: await inceleme(bCard()).count(),
      statusAnywhere: await page.locator('[role=status]').filter({ hasText: 'Hasar bildirimi alındı' }).count(),
      toastAnywhere: await page.getByText('Hasar bildiriminiz alındı').count(),
    }
    fs.writeFileSync(path.join(out, `damage-report-${width}-G1-geolocation-held.json`), JSON.stringify(g1, null, 2))
    assert.equal(g1.posts, 0, 'G1: session changed while the position was pending ⇒ zero damage POST ' + JSON.stringify(g1))
    assert.equal(g1.uploads, 0, 'G1: zero upload')
    assert.equal(g1.postFetches, 0, 'G1: the page never issued the damage POST')
    assert.equal(g1.oldAccountFetches, 0, 'G1: no appointment request with the old token after the switch')
    assert.ok(g1.newAccountFetches >= 1, 'G1: the new account loaded its own list')
    assert.deepEqual(g1.writes, [], 'G1: no th_user / th_damage_reports write in the probe tab')
    assert.deepEqual(g1.notices, [], 'G1: no success notification')
    assert.deepEqual(g1.notes, {}, 'G1: no damage mirror written for either account')
    assert.equal(g1.storedId, 72, 'G1: the other account stays signed in')
    assert.equal(g1.aCards, 0, 'G1: no card of the old account')
    assert.equal(g1.bCardVisible, 1, 'G1: the new account\'s card is on screen')
    assert.equal(g1.bStatus, 0, 'G1: no damage status on the new account\'s card')
    assert.equal(g1.bInceleme, 0, 'G1: no İnceleme on the new account\'s card')
    assert.equal(g1.statusAnywhere, 0, 'G1: no "Hasar bildirimi alındı" status anywhere')
    assert.equal(g1.toastAnywhere, 0, 'G1: no success text anywhere')

    // ── Race G2: successful POST answer held; other account becomes active; release ⇒ no stale effect ──────
    // The damage POST is forwarded to the real proxy (mock Strapi: upload + fault-record), but its 201 answer is
    // held here until release. GET status reads pass through.
    const gate = { armed: false, held: null, release: null }
    const gateRoute = async route => {
      const request = route.request()
      if (request.method() !== 'POST' || !gate.armed) return route.continue()
      gate.armed = false
      const response = await route.fetch()
      gate.held = { status: response.status(), auth: request.headers().authorization || '' }
      await new Promise(resolve => { gate.release = resolve })
      return route.fulfill({ response })
    }
    await page.route('**/api/user/appointments/damage', gateRoute)
    gCard = await resetToA()
    const postsBeforeG2 = damage.posts.length
    const uploadsBeforeG2 = damage.uploads
    const logBeforeG2 = await damageLog()
    await gCard.getByText('Araçta Hasar Bildir', { exact: true }).click()
    const g2Details = damageForm(gCard)
    await fillDamageForm(g2Details)
    gate.armed = true
    await submit(g2Details).click()
    await waitFor(() => gate.held !== null, 'G2: the damage POST reached the proxy and its answer is held', 150)
    const g2Held = gate.held
    assert.equal(g2Held.status, 201)
    assert.equal(g2Held.auth, 'Bearer fixture-a')
    assert.equal(damage.posts.length, postsBeforeG2 + 1, 'G2: exactly one POST, sent by fixture-a')
    assert.equal(damage.posts.at(-1).auth, 'Bearer fixture-a')
    assert.equal(damage.uploads, uploadsBeforeG2 + 1, 'G2: one upload before the create')
    assert.deepEqual(await notes(), {}, 'G2: nothing stored before the answer reaches the page')
    assert.equal(await submit(g2Details).isDisabled(), true, 'G2: the card stays busy while its answer is held')
    assert.equal(await status(gCard).count(), 0, 'G2: no damage UI before the answer')
    // Old-account reads are counted from this point (the switch below), never from the earlier navigation.
    const listReadsAtSwitch = damage.listReads.length
    const recordGetsAtSwitch = damage.recordGets
    await switchSession(userB)
    await bListActive()
    await waitFor(() => damage.listReads.slice(listReadsAtSwitch).includes('Bearer fixture-b'), 'G2: the new account reloaded its own list')
    // Before the release: fixture-b's list is on screen (card 75, no report), the old card is gone, nothing stored.
    assert.equal(await bCard().getByText('Araçta Hasar Bildir', { exact: true }).count(), 1, 'G2: B card visible before the release')
    assert.equal(await page.locator('#appointment-5').count(), 0, 'G2: no A card before the release')
    assert.equal(await inceleme(bCard()).count(), 0, 'G2: no İnceleme before the release')
    assert.deepEqual(await notes(), {}, 'G2: nothing stored while the answer is held')
    const logAtRelease = await damageLog()
    // Release fixture-a's successful answer now; it must not reach state, storage, notify or the list.
    gate.release()
    await page.waitForTimeout(1500)
    const logAfterG2 = await damageLog()
    const g2 = {
      notes: await notes(),
      storedId: (await storedUser())?.id,
      storedJwt: (await storedUser())?.jwt,
      notices: logAfterG2.notices.slice(logAtRelease.notices.length),
      writes: logAfterG2.writes.slice(logAtRelease.writes.length),
      oldAccountFetches: logAfterG2.fetches.slice(logAtRelease.fetches.length).filter(f => f.auth === 'Bearer fixture-a'),
      oldAccountListReads: damage.listReads.slice(listReadsAtSwitch).filter(a => a === 'Bearer fixture-a').length,
      oldAccountRecordGets: damage.recordAuth.slice(recordGetsAtSwitch).filter(a => a === 'Bearer fixture-a').length,
      aCards: await page.locator('#appointment-5').count(),
      bCardVisible: await bCard().getByText('Araçta Hasar Bildir', { exact: true }).count(),
      bStatus: await status(bCard()).count(),
      bInceleme: await inceleme(bCard()).count(),
      statusAnywhere: await page.locator('[role=status]').filter({ hasText: 'Hasar bildirimi alındı' }).count(),
      toastAnywhere: await page.getByText('Hasar bildiriminiz alındı').count(),
    }
    fs.writeFileSync(path.join(out, `damage-report-${width}-G2-post-held.json`), JSON.stringify(g2, null, 2))
    assert.deepEqual(g2.notes, {}, 'G2: no damage mirror for the old account after its late answer ' + JSON.stringify(g2))
    assert.equal(g2.storedId, 72, 'G2: the new account stays signed in')
    assert.equal(g2.storedJwt, 'fixture-b')
    assert.deepEqual(g2.notices, [], 'G2: no success notification from the stale answer')
    assert.deepEqual(g2.writes, [], 'G2: no th_user / th_damage_reports write after the release')
    assert.deepEqual(g2.oldAccountFetches, [], 'G2: no status GET and no list GET with the old token after the release')
    assert.equal(g2.oldAccountListReads, 0, 'G2: no old-account list reload after the switch')
    assert.equal(g2.oldAccountRecordGets, 0, 'G2: no old-account status GET after the switch')
    assert.equal(g2.bCardVisible, 1, 'G2: B card visible after the release')
    assert.equal(g2.aCards, 0, 'G2: no A card after the release')
    assert.equal(g2.bStatus, 0, 'G2: no damage status on the new account\'s card')
    assert.equal(g2.bInceleme, 0, 'G2: no İnceleme on the new account\'s card')
    assert.equal(g2.statusAnywhere, 0, 'G2: no "Hasar bildirimi alındı" status anywhere')
    assert.equal(g2.toastAnywhere, 0, 'G2: no success text anywhere')

    // ── Race G3: unrelated storage event (another tab changes the service preference) while the 201 is held ──
    // Not a session change: the account stays 71, so the in-flight report must complete normally (status card,
    // mirror, notice, status GET, list reload) and the form must not stay locked (lib/business-selection key).
    const PREF = 'th-business-71'
    gCard = await resetToA()
    const postsBeforeG3 = damage.posts.length
    const getsBeforeG3 = damage.recordGets
    const listsBeforeG3 = damage.listReads.length
    const logBeforeG3 = await damageLog()
    // Every storage event the probe tab actually receives from here on.
    await page.evaluate(() => {
      window.__g3Storage = []
      window.addEventListener('storage', event => window.__g3Storage.push(event.key))
    })
    await gCard.getByText('Araçta Hasar Bildir', { exact: true }).click()
    const g3Details = damageForm(gCard)
    await fillDamageForm(g3Details)
    gate.held = null
    gate.armed = true
    await submit(g3Details).click()
    await waitFor(() => gate.held !== null, 'G3: the damage POST reached the proxy and its answer is held', 150)
    const g3Held = gate.held
    assert.equal(g3Held.status, 201)
    assert.equal(g3Held.auth, 'Bearer fixture-a')
    assert.equal(damage.posts.length, postsBeforeG3 + 1, 'G3: exactly one POST, sent by fixture-a')
    assert.equal(await submit(g3Details).isDisabled(), true, 'G3: busy while the answer is held')
    assert.deepEqual(await notes(), {}, 'G3: nothing stored before the release')
    // The second tab writes this account's service preference: a real storage event, not a session change.
    await other.evaluate(([key, value]) => localStorage.setItem(key, value), [PREF, '11'])
    await page.waitForFunction(key => (window.__g3Storage || []).includes(key), PREF)
    assert.equal((await storedUser())?.id, 71, 'G3: the account did not change')
    assert.equal(await submit(g3Details).isDisabled(), true, 'G3: still busy before the release')
    gate.release()
    await waitFor(async () => (await status(gCard).count()) === 1, 'G3: the status card appears after the release (completion not dropped)', 80)
    await label(gCard, 'Servis yanıtı bekleniyor').waitFor()
    await inceleme(gCard).waitFor()
    // Let the parent's list reload and the record status GET land before reading the evidence.
    await waitFor(() => damage.recordGets > getsBeforeG3, 'G3: the record status GET ran for the new report', 50)
    await waitFor(() => damage.listReads.slice(listsBeforeG3).includes('Bearer fixture-a'), 'G3: the list reloaded with the same account', 50)
    const logAfterG3 = await damageLog()
    const g3 = {
      held: g3Held,
      storedId: (await storedUser())?.id,
      pref: await page.evaluate(key => localStorage.getItem(key), PREF),
      storageEvents: await page.evaluate(() => window.__g3Storage),
      notes: await notes(),
      statusCard: await status(gCard).count(),
      submitButtons: await gCard.getByRole('button', { name: 'Hasar Bildirimini Gönder' }).count(),
      inceleme: await inceleme(gCard).count(),
      rebook: await rebook(gCard).count(),
      notices: logAfterG3.notices.slice(logBeforeG3.notices.length),
      writes: logAfterG3.writes.slice(logBeforeG3.writes.length).map(write => write.key),
      recordGets: damage.recordGets - getsBeforeG3,
      listReloads: damage.listReads.slice(listsBeforeG3).filter(a => a === 'Bearer fixture-a').length,
    }
    fs.writeFileSync(path.join(out, `damage-report-${width}-G3-unrelated-storage.json`), JSON.stringify(g3, null, 2))
    assert.deepEqual(g3.storageEvents, [PREF], 'G3: exactly the unrelated storage event reached the probe tab')
    assert.equal(g3.pref, '11', 'G3: the preference change itself is kept')
    assert.equal(g3.storedId, 71, 'G3: same account after the unrelated change')
    assert.equal(g3.statusCard, 1, 'G3: the report completed with its status card ' + JSON.stringify(g3))
    assert.equal(g3.submitButtons, 0, 'G3: no locked form left behind (the status card replaced it)')
    assert.equal(g3.inceleme, 1, 'G3: İnceleme is offered')
    assert.equal(g3.rebook, 0, 'G3: Yeniden Al is gone while the report is pending')
    assert.deepEqual(Object.keys(g3.notes), ['71'], 'G3: mirror written for the same account')
    assert.deepEqual(Object.keys(g3.notes['71']), ['5'])
    assert.equal(g3.notes['71']['5'].recordId, 501, 'G3: reported state not lost')
    assert.ok(g3.notices.length >= 1, 'G3: the success notification was shown ' + JSON.stringify(g3.notices))
    assert.equal(g3.writes.includes('th_damage_reports'), true, 'G3: the damage mirror was written')
    assert.equal(g3.writes.includes('th_user'), false, 'G3: no session write')
    assert.ok(g3.recordGets >= 1, 'G3: the record status GET ran after the submit ' + JSON.stringify(g3))
    assert.ok(g3.listReloads >= 1, 'G3: the list reloaded once for the same account')
    assert.equal(await page.locator('#appointment-5').count(), 1, 'G3: the same account\'s card is still there')
    // The reported state survives a reload with the preference present.
    await page.reload()
    await label(page.locator('#appointment-5'), 'Servis yanıtı bekleniyor').waitFor()
    assert.equal(await inceleme(page.locator('#appointment-5')).count(), 1, 'G3: still pending after the reload')
    assert.equal(await page.locator('#appointment-5').getByText('Araçta Hasar Bildir', { exact: true }).count(), 0, 'G3: no second form after the reload')
    await page.evaluate(key => localStorage.removeItem(key), PREF)
    await page.unroute('**/api/user/appointments/damage', gateRoute)
    await other.close()
    assert.deepEqual(errors, [])
    fs.writeFileSync(
      path.join(out, `damage-report-${width}.json`),
      JSON.stringify(
        {
          width, uploads: damage.uploads, posts: damage.posts.length, recordGets: damage.recordGets,
          race: { g1: { posts: g1.posts, uploads: g1.uploads, postFetches: g1.postFetches, writes: g1.writes.length, notices: g1.notices.length },
                  g2: { held: g2Held, listReadsAfterSwitch: damage.listReads.slice(listReadsAtSwitch), oldAccountFetches: g2.oldAccountFetches.length, writes: g2.writes.length, notices: g2.notices.length },
                  g3: { held: g3Held, storageEvents: g3.storageEvents, statusCard: g3.statusCard, submitButtons: g3.submitButtons, notices: g3.notices.length, writes: g3.writes, recordGets: g3.recordGets, listReloads: g3.listReloads } },
        },
        null,
        2,
      ),
    )
    console.log(width, 'PASS damage report: validation, upload→create order, payload, local mirror with recordId, pending→resolved via owner-only GET /fault-records/:id (load + focus), pending kept on 503/404, legacy note, alias rows (pending/resolved/dispute/expired), İnceleme replaces Yeniden Al while unresolved, cross-account isolation; races: other tab signs in while geolocation held ⇒ zero POST, held 201 released after the switch ⇒ no stale storage/UI/notice/status GET/list reload, fixture-b card stays, unrelated service-preference storage event during a held 201 ⇒ completes, not locked, reported state kept')
  } catch (error) {
    fs.writeFileSync(
      path.join(out, `damage-report-${width}.png`),
      await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)),
    )
    console.error('damage-report', width, { errors, damage }, (await page.locator('main').innerText().catch(() => '')).slice(0, 600))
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
      // STRAPI_API_URL already ends in /api, so the mock receives /api/<collection> paths as-is.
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
      // Same shutdown as inbox.browser.cjs: drop keep-alive sockets, stop Next, then exit explicitly.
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
