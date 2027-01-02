// Browser check of the result window (AppAlert) on the profile appointment list at phone width:
//   Escape closes the window alone while the appointment detail dialog under it stays open;
//   Tab moves the focus to "Tamam", a list read while the window is open does not pull it back, Enter closes;
//   after "Arşivle" and "Tamam" the focus does not fall to the page (next card, or the status line of an empty list);
//   a long error text without spaces wraps inside the window (no sideways scroll).
// Exported like scripts/request-new-date.browser.cjs: run(browser, origin, width, state) against an isolated production
// build and the fixture Strapi. `node scripts/result-window.browser.cjs` boots both itself. No real backend is contacted.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/result-window'
const user = { id: 71, jwt: 'fixture-a', username: 'Test A', phone: 'fixture' }
const LONG = 'SunucuHatasi'.repeat(60)

module.exports = async function runResultWindow(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash', is_insured: false }
  const base = id => ({
    id, user: { id: 71 }, service: shop, status: 'Tarih Belirlendi', createdAt: '2026-12-01T10:00:00.000Z',
    appointmentDate: '2026-12-20', timeSlot: '10:00-11:00', matchedDate: [{ date: '2026-12-20', timeSlot: '10:00-11:00' }],
    selected_services: [], total_price: 0, payment_status: 'pending', date_proposal_count: 1,
  })
  const finished = id => ({
    ...base(id), status: 'Tamamlandı', appointmentDate: '2026-12-10', matchedDate: [{ date: '2026-12-10', timeSlot: '10:00-11:00' }],
    total_price: 250, payment_status: 'paid', payment_method: 'cash', CompletedDate: '2026-12-10T08:00:00.000Z',
  })
  const rows = [
    { ...base(32), customer_preferred_slots: [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-18', timeSlot: '12:00-13:00' }] },
    { ...base(33), customer_preferred_slots: [] },
    finished(41), finished(42),
  ]
  const writes = { posts: [], dialogs: [], unexpected: [] }
  const reads = { list: 0 }
  // A page that lists one finished visit only (the empty-list case after it was archived).
  state.resultWindow = writes
  state.resultOnly = null
  state.search = async (req, p, id, reply) => {
    const url = new URL(req.url, 'http://localhost')
    if (req.method !== 'GET') {
      const action = p === '/api/mobil' ? url.searchParams.get('path') : p.replace(/^\/api\//, '')
      writes.posts.push({ method: req.method, path: action, auth: req.headers.authorization })
      const match = /^appointments\/(\d+)\/(request-new-date|reject|archive)$/.exec(action || '')
      if (req.method === 'POST' && match) {
        const row = rows.find(r => r.id === Number(match[1]))
        if (match[2] === 'archive') {
          row.archived_by_user = true
          return reply({ success: true, data: row })
        }
        if (match[2] === 'reject') return reply({ message: LONG }, 500)
        return reply({ remainingProposals: 2, message: 'ok' })
      }
      writes.unexpected.push(req.method + ' ' + action)
      return reply({}, 405)
    }
    if (p === '/api/users/me') return reply({ id: 71, services: [] })
    const shown = state.resultOnly ? rows.filter(r => r.id === state.resultOnly) : rows
    if (p === '/api/appointments') { reads.list++; return reply({ data: shown }) }
    const detail = rows.find(row => p === '/api/appointments/' + row.id)
    if (detail) return reply({ data: detail })
    const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
    if (p === '/api/ratings' || p === '/api/notifications') return reply(emptyPage)
    if (p === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
    if (p === '/api/wallets/me') return reply({ data: { balance: 0 } })
    return reply({})
  }

  const errors = state.errors
  const page = state.page
  page.setDefaultTimeout(9000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', async dialog => {
    writes.dialogs.push(dialog.message())
    await dialog.accept()
  })
  await page.context().addInitScript(user => {
    localStorage.setItem('th_user', JSON.stringify(user))
    // The intro and the home guide are not under test.
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('th-home-tour-71', 'done')
  }, user)

  const alert = () => page.getByRole('alertdialog')
  const detail = id => page.locator(`dialog[aria-label="Randevu detayı #${id}"][open]`)
  const card = id => page.locator('#appointment-' + id)
  const openReject = async target => {
    const details = target.locator('summary').filter({ hasText: 'Reddet' }).locator('xpath=ancestor::details[1]')
    if ((await details.getAttribute('open')) === null) await details.locator('summary').click()
  }
  /** Where the focus is, in words: body, box, alert:<button>, article#id, in#id:<control>, status, other:<tag>. */
  const focusIs = () => page.evaluate(() => {
    const a = document.activeElement
    if (!a || a === document.body) return 'body'
    const box = a.closest('[role="alertdialog"]')
    if (box) return a === box ? 'box' : 'alert:' + a.textContent.trim()
    const article = a.closest('article[id^="appointment-"]')
    if (article) return a === article ? 'article#' + article.id : 'in#' + article.id + ':' + a.textContent.trim().slice(0, 40)
    if (a.getAttribute('role') === 'status') return 'status'
    return 'other:' + a.tagName + (a.id ? '#' + a.id : '')
  })
  const settled = async () => {
    await page.waitForFunction(() => !document.body.innerText.includes('Güncelleniyor'))
    await page.waitForTimeout(150)
  }
  /** Runs the trigger, then waits for one more list read (a socket message, a refresh event) and its redraw.
   *  The count is taken before the trigger: a read that is already answered when the wait begins
   *  (copy8 package, 2026-12-25: the list was down to one card and the focus on #33, "the list was read again") is not missed. */
  const reread = async trigger => {
    const before = reads.list
    await trigger()
    for (let i = 0; reads.list === before && i < 100; i++) await page.waitForTimeout(50)
    assert.ok(reads.list > before, 'the list was read again')
    await settled()
  }
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
  const newDate = target => target.getByRole('button', { name: 'Başka Tarih İste (iptal etmeden)' })
  const result = async title => {
    await alert().waitFor()
    assert.equal(await alert().getByRole('heading').innerText(), title)
    await settled()
  }
  const tamam = async () => {
    await alert().getByRole('button', { name: 'Tamam' }).click()
    await alert().waitFor({ state: 'detached' })
  }
  try {
    // ---- A. Escape is the window's alone; the detail dialog under it stays open ----
    await page.goto(origin + '/profilim/randevular?appointmentId=32')
    await detail(32).waitFor()
    await openReject(detail(32))
    await newDate(detail(32)).click()
    await result('İletildi')
    assert.equal(await detail(32).evaluate(d => d.contains(document.querySelector('[role="alertdialog"]'))), true, 'the window is drawn inside the detail')
    assert.equal(await focusIs(), 'box')
    await page.keyboard.press('Escape')
    await alert().waitFor({ state: 'detached' })
    assert.equal(await detail(32).count(), 1, 'A: the detail dialog stays open after Escape closed the window')
    assert.equal(await detail(32).evaluate(d => d.open), true)
    // The next Escape belongs to the detail again.
    await page.keyboard.press('Escape')
    await detail(32).waitFor({ state: 'detached' })
    assert.equal(await page.locator('dialog[aria-label="Randevu detayı #32"]').evaluate(d => d.open), false, 'A: the second Escape closed the detail')
    console.log(width, 'A: Escape closed the window, the detail stayed open; the next Escape closed the detail')

    // ---- B. Tab to "Tamam", a list read redraws the parent, the focus stays, Enter closes ----
    await page.goto(origin + '/profilim/randevular')
    await card(32).waitFor()
    await openReject(card(32))
    await newDate(card(32)).click()
    await result('İletildi')
    assert.equal(await focusIs(), 'box')
    await page.keyboard.press('Tab')
    assert.equal(await focusIs(), 'alert:Tamam', 'B: Tab moves the focus to Tamam')
    await reread(refresh)
    assert.equal(await alert().count(), 1, 'B: the window stays open through the list read')
    assert.equal(await focusIs(), 'alert:Tamam', 'B: the focus stays on Tamam after the parent drew again')
    await page.keyboard.press('Enter')
    await alert().waitFor({ state: 'detached' })
    assert.equal(await focusIs(), 'in#appointment-32:Başka Tarih İste (iptal etmeden)', 'B: Enter closed the window and the focus is back on its button')
    console.log(width, 'B: Tab, a list read, Enter: the focus stayed on Tamam and Enter closed the window')

    // ---- C. "Arşivle", then "Tamam": the focus goes to the next card, not to the page ----
    await card(41).getByRole('button', { name: 'Arşivle' }).click()
    await result('Arşivlendi')
    assert.equal(await card(41).count(), 0, 'C: the archived card left the list')
    await tamam()
    const afterArchive = await focusIs()
    assert.match(afterArchive, /^article#appointment-\d+$/, 'C: after Tamam the focus is on a card, not the page: ' + afterArchive)
    // The card that holds the focus leaves on a later read: the focus follows the list.
    const held = Number(/article#appointment-(\d+)/.exec(afterArchive)[1])
    state.resultOnly = 33
    await reread(refresh)
    const followed = await focusIs()
    assert.match(followed, /^(article#appointment-\d+|status)$/, 'C: the focus followed the list when its card left: ' + followed)
    assert.notEqual(followed, 'article#appointment-' + held)
    console.log(width, 'C: archive, Tamam: focus ' + afterArchive + '; its card left on a later read: ' + followed)

    // ---- C2. The last card archived: the status line takes the focus ----
    state.resultOnly = 42
    await page.goto(origin + '/profilim/randevular')
    await card(42).waitFor()
    await card(42).getByRole('button', { name: 'Arşivle' }).click()
    await result('Arşivlendi')
    assert.equal(await page.locator('article[id^="appointment-"]').count(), 0, 'C2: the list is empty')
    await tamam()
    const empty = await focusIs()
    assert.equal(empty, 'status', 'C2: with no card left the status line takes the focus: ' + empty)
    console.log(width, 'C2: the last card archived, Tamam: focus on the status line')

    // ---- D. A long error text without spaces wraps inside the window ----
    state.resultOnly = null
    await page.goto(origin + '/profilim/randevular')
    await card(33).waitFor()
    await openReject(card(33))
    await card(33).getByRole('button', { name: 'Evet, Reddet' }).click()
    await result('Hata')
    assert.equal(await alert().locator('#app-alert-message').innerText(), LONG)
    const fits = await alert().evaluate(box => ({
      box: box.scrollWidth <= box.clientWidth,
      page: document.documentElement.scrollWidth <= window.innerWidth,
      wrap: getComputedStyle(box).overflowWrap,
    }))
    assert.deepEqual(fits, { box: true, page: true, wrap: 'anywhere' }, 'D: the long word wraps, nothing scrolls sideways')
    fs.mkdirSync(out, { recursive: true })
    fs.writeFileSync(path.join(out, `result-window-${width}.png`), await page.screenshot({ fullPage: false }))
    await page.keyboard.press('Escape')
    await alert().waitFor({ state: 'detached' })
    console.log(width, 'D: a 720-letter error text wrapped inside the window')

    assert.deepEqual(writes.posts.map(p => p.method + ' ' + p.path), [
      'POST appointments/32/request-new-date', 'POST appointments/32/request-new-date',
      'POST appointments/41/archive', 'POST appointments/42/archive', 'POST appointments/33/reject',
    ])
    for (const post of writes.posts) assert.equal(post.auth, 'Bearer fixture-a')
    assert.deepEqual(writes.unexpected, [])
    assert.deepEqual(errors, [])
    fs.writeFileSync(path.join(out, `result-window-${width}.json`), JSON.stringify({ width, posts: writes.posts.map(p => p.path), afterArchive, followed, empty, fits }, null, 2))
    console.log(width, 'PASS result-window: Escape, Tab/read/Enter, archive focus, long error text')
  } catch (error) {
    fs.writeFileSync(path.join(out, `result-window-${width}-fail.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('result-window', width, { errors, writes, reads, focus: await focusIs().catch(() => '?') }, (await page.locator('main').innerText().catch(() => '')).slice(0, 600))
    throw error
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
      for (const width of [390]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
        state.page = await context.newPage()
        await module.exports(browser, origin, width, state)
        await context.close()
      }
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
