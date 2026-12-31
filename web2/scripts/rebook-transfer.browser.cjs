// Loopback-only integration probe for a customer's failed telafi appointment (replacement the service
// rejected): the remaining countdown, the same-service and alternative rebook link targets, and the rows
// that must offer no action (transfer not eligible, used, expired at the deadline, service-only failure,
// customer cancellation, already replaced, and the rows Strapi refuses: cancelledAt-only deadline, no-show
// root, late-cancel root, missing root). Same harness as damage-report.browser.cjs; the fixture Strapi
// answers GET only, every write is recorded and rejected. `node scripts/rebook-transfer.browser.cjs`
// boots both servers itself against an isolated production build.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/rebook-transfer'
const user = { id: 71, jwt: 'fixture-b', username: 'Test B', phone: 'fixture' }
const HOUR = 3600_000
const DAY = 24 * HOUR
const iso = ms => new Date(ms).toISOString()
const day = ms => new Date(ms).toISOString().slice(0, 10)
const TITLE = 'Yeni Ücretsiz Randevu Hakkınız Var'
const SAME = 'Ücretsiz Yeniden Randevu Al'
const OTHER = 'Başka Servisten Al'
const seconds = text => {
  const match = /^(\d\d):(\d\d):(\d\d)$/.exec(text.trim())
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : NaN
}

module.exports = async function runRebookTransfer(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  let build = ''
  try {
    build = fs.readFileSync(path.join('.next', 'BUILD_ID'), 'utf8').trim()
  } catch {}
  const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash', is_insured: false }
  const items = [{ serviceKey: 'dis_yikama', serviceName: 'Dış Yıkama', price: 350 }]
  const started = Date.now()
  // Rows 25/33 run out while the page is open. Their deadline is stamped by the mock each time the list is
  // read, and the probe loads the page again right before watching them, so the time the earlier checks
  // take (and a loaded machine) cannot use up the window. (A live refresh is coalesced by the list while
  // another read is in flight and did not re-read here; a load always does.)
  let expiring = started + 12000
  const past = iso(started - HOUR)
  const stamped = iso(started + 22 * HOUR)
  const pastSlot = [{ date: day(started - DAY), timeSlot: '10:00-11:00' }]
  // Roots are loaded rows of the same user; lib/telafi telafiRoot resolves createdFromAppointment among
  // them and fails closed (missing or foreign parent, chain mismatch).
  const root = (id, patch) => ({
    id,
    user: { id: 71 },
    service: shop,
    vehicle: { id: 4 },
    selected_services: items,
    matchedDate: pastSlot,
    createdAt: iso(started - 4 * DAY),
    isNoShowReplacement: false,
    createdFromAppointment: null,
    payment_status: 'paid',
    paymentMethod: 'card',
    total_price: 500,
    refund_status: 'eligible',
    ...patch,
  })
  const from = row => ({
    data: { id: row.id, attributes: { status: row.status, paymentMethod: row.paymentMethod, total_price: row.total_price, free_rebook_deadline: row.free_rebook_deadline } },
  })
  // appointment.js 1251-1265: a rejected replacement (telafi_red in lib/telafi.ts: isNoShowReplacement +
  // Reddedildi + cancelledBy service) only has the root's stamped free_rebook_deadline / noShowPaymentDeadline
  // or noShowMarkedAt + 24h; cancelledAt alone never reopens it.
  const rejected = (id, patch) => ({
    id,
    user: { id: 71 },
    status: 'Reddedildi',
    isNoShowReplacement: true,
    cancelledBy: 'service',
    cancelledAt: iso(started - 2 * HOUR),
    free_rebook_deadline: stamped,
    noshow_transfer_eligible: true,
    noshow_transfer_credit: 350,
    total_price: 0,
    payment_status: 'paid',
    paymentMethod: 'wallet',
    service: shop,
    vehicle: { id: 4 },
    selected_services: items,
    matchedDate: pastSlot,
    createdAt: iso(started - 3 * DAY),
    free_rebook_used: false,
    replacedByAppointment: null,
    createdFromAppointment: from(paid),
    ...patch,
  })
  // Ordinary paid root the service cancelled; its right was consumed by the replacement 21.
  const paid = root(20, {
    status: 'İptal', cancelledBy: 'service', cancelledAt: iso(started - 3 * DAY),
    free_rebook_deadline: iso(started + 10 * DAY), free_rebook_used: true, replacedByAppointment: { id: 21 },
  })
  // appointment.js 1271-1275: a no-show marked / "Kullanıcı Gelmedi" / no_show_pending root and a late
  // customer cancellation that chose free rebooking never underpin a child transfer.
  const noShowRoot = root(36, {
    status: 'Kullanıcı Gelmedi', cancelledBy: 'service', cancelledAt: iso(started - 3 * DAY),
    noShowMarkedAt: iso(started - 2 * DAY), payment_status: 'no_show_pending', free_rebook_deadline: iso(started - DAY),
  })
  const lateRoot = root(38, {
    status: 'İptal', cancelledBy: 'user', cancelChoice: 'free_rebooking', refundPercentage: 0,
    cancelledAt: iso(started - 3 * DAY), free_rebook_deadline: iso(started + 5 * DAY), free_rebook_used: true, refund_status: null,
  })
  // appointment.js 1277-1285: an active free replacement of the same customer (isNoShowReplacement with
  // status Beklemede / Tarih Belirlendi / Onaylandı / İşlem Başladı / Araç Hazır) closes every earlier
  // rejected child; another actor's active replacement never counts. Future slot: never a history row.
  const activeReplacement = (id, patch) => ({
    id,
    user: { id: 71 },
    status: 'Onaylandı',
    isNoShowReplacement: true,
    cancelledBy: null,
    total_price: 0,
    payment_status: 'paid',
    paymentMethod: 'wallet',
    service: shop,
    vehicle: { id: 4 },
    selected_services: items,
    matchedDate: [{ date: day(started + 2 * DAY), timeSlot: '10:00-11:00' }],
    createdAt: iso(started - HOUR),
    createdFromAppointment: from(paid),
    history: false,
    ...patch,
  })
  const otherActive = activeReplacement(45, { user: { id: 72 }, createdFromAppointment: null })
  const rows = [
    paid,
    rejected(21), // credit may move to any service
    rejected(22, { noshow_transfer_eligible: false }), // transfer closed: same service only
    rejected(23, { free_rebook_used: true }), // right already used
    rejected(24, { free_rebook_deadline: past }), // deadline passed an hour ago
    rejected(25), // runs out while the page is open: the mock stamps its deadline
    rejected(26, { noshow_service_only: true, noshow_service_failure: true }), // no right on web
    rejected(27, { cancelledBy: 'user' }), // customer cancelled: no right, no note
    rejected(28, { replacedByAppointment: { id: 29 } }), // already replaced
    // Same-service restored notice (service-only failure): valid only while unused, not replaced and the
    // deadline is ahead; refund notes are unconditional.
    rejected(29, { noshow_service_only: true, noshow_service_failure: true, free_rebook_used: true }),
    rejected(30, { noshow_service_only: true, noshow_service_failure: true, free_rebook_deadline: past }),
    rejected(31, { noshow_service_only: true, noshow_service_failure: true, replacedByAppointment: { id: 29 } }),
    rejected(32, {
      noshow_service_only: true, noshow_service_failure: true, free_rebook_used: true,
      free_rebook_deadline: past, noshow_refund_status: 'processing',
    }),
    rejected(33, { noshow_service_only: true, noshow_service_failure: true }), // same deadline as 25
    // Stamped eligibility and a future deadline are not enough: Strapi refuses without a usable root
    // (appointment.js 1271-1275) or an effective deadline (1251-1265).
    rejected(34, { free_rebook_deadline: null, noShowPaymentDeadline: null, noShowMarkedAt: null }), // cancelledAt only
    rejected(35, { createdFromAppointment: from(noShowRoot) }),
    noShowRoot,
    rejected(37, { createdFromAppointment: from(lateRoot) }),
    lateRoot,
    rejected(39, { createdFromAppointment: null }), // no root at all
    // appointment.js 1244: a refund request closes the right in every scenario, even on an otherwise
    // eligible child (valid paid root, stamped future deadline, transfer eligibility).
    rejected(40, { refund_status: 'requested' }),
    rejected(41, { refund_status: 'completed' }),
    // Another actor's (72) active replacement must not affect the eligible children.
    otherActive,
    // Same-service restored notice: closed by a refund request (1244) or the customer's own active
    // replacement (1277-1285); a genuine noshow_refund_status notice stays unconditional.
    rejected(42, { noshow_service_only: true, noshow_service_failure: true, refund_status: 'requested' }),
    rejected(43, { noshow_service_only: true, noshow_service_failure: true }),
    rejected(46, { noshow_service_only: true, noshow_service_failure: true, refund_status: 'completed', noshow_refund_status: 'processing' }),
  ]
  const listed = rows.filter(row => row.history !== false)
  const seen = { paths: [], writes: [], bad: [] }
  const withDeadline = row => (row.id === 25 || row.id === 33 ? { ...row, free_rebook_deadline: iso(expiring) } : row)
  state.rebook = seen
  state.search = async (req, p, id, reply) => {
    if (req.method !== 'GET') {
      seen.writes.push(req.method + ' ' + p)
      return reply({}, 405)
    }
    if (!seen.paths.includes(p)) seen.paths.push(p)
    if (p === '/api/users/me') return reply({ id: 71, services: [] })
    if (p === '/api/appointments') return reply({ data: rows.map(withDeadline) })
    const detail = rows.find(row => p === '/api/appointments/' + row.id)
    if (detail) return reply({ data: withDeadline(detail) })
    // Unrelated widgets the profile page mounts need a minimal valid shape, otherwise their Next routes
    // answer 500/502 and surface as page errors. Writes to them still hit the 405 guard above.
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
  page.on('response', res => {
    const url = new URL(res.url())
    if (url.origin === origin && res.status() >= 400) seen.bad.push(res.status() + ' ' + url.pathname)
  })
  await context.addInitScript(user => localStorage.setItem('th_user', JSON.stringify(user)), user)
  // Every check runs; a failure is reported with its own message instead of aborting the remaining checks.
  const results = []
  const observations = {}
  const check = async (name, fn) => {
    try {
      const detail = await fn()
      results.push({ name, status: 'passed', detail: detail == null ? '' : String(detail) })
    } catch (error) {
      results.push({ name, status: 'failed', detail: String(error.message).split('\n')[0] })
    }
  }
  // Below lg the card is in the list. From lg the list is two columns (PD): the article is the pane of the
  // selected row, so asking for a card first selects its row; the assertions stay the same.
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
  const timer = id => card(id).getByRole('timer')
  const timerText = async id => seconds(await timer(id).locator('b').innerText())
  const link = (id, name) => card(id).getByRole('link', { name, exact: true })
  const telafiLinks = id => card(id).locator('a[href*="telafi=' + id + '"]')
  // The note box (lib/telafi telafiNote); the row carries no kind flag, so the title is compared by text.
  const note = id => card(id).locator('.border-amber-400\\/40')
  const noteTitle = async id => ((await note(id).count()) ? await note(id).locator('strong').innerText() : '')
  const noticeGone = (id, timeout) =>
    page.waitForFunction(
      id => {
        const box = document.querySelector('#appointment-' + id + ' .border-amber-400\\/40')
        return !box || !box.querySelector('strong')?.textContent?.includes('Yeni Ücretsiz Randevu Hakkınız Var')
      },
      id,
      { timeout },
    )
  const gone = (id, selector, timeout) =>
    page.waitForFunction(
      ({ id, selector }) => !document.querySelector('#appointment-' + id + ' ' + selector),
      { id, selector },
      { timeout },
    )
  const noAction = async (id, label) => {
    assert.equal(await timer(id).count(), 0, label + ': countdown shown')
    assert.equal(await telafiLinks(id).count(), 0, label + ': telafi link offered')
    assert.equal(await link(id, SAME).count(), 0, label + ': same-service link offered')
    assert.equal(await link(id, OTHER).count(), 0, label + ': alternative link offered')
  }
  // A reload of /profilim/randevular starts on the default chip Tümü (PD: one chip row, no history tab).
  const t0 = Date.now()
  try {
    // The list, not #gecmis (the history page has its own filter; damage-report covers it).
    await page.goto(origin + '/profilim/randevular')
    for (const row of listed) await card(row.id).waitFor()
    const loaded = Date.now()
    // Tümü is every unarchived row of the list, like the mobile "all" filter (CarWashMyAppointments 438-440,
    // counted at 6578-6580): the other actor's active replacement (history: false) is part of it.
    const total = rows.length
    await check('the default chip Tümü lists every fixture row (children and roots)', async () => {
      const group = page.getByRole('group', { name: 'Randevu durumu' })
      const all = await group.getByRole('button', { name: /^Tümü/ }).innerText()
      assert.match(all, new RegExp('^Tümü\\s*\\(' + total + '\\)$'), 'chip text ' + JSON.stringify(all))
      assert.equal(await page.getByRole('button', { name: 'Geçmiş', exact: true }).count(), 0, 'no history tab')
      assert.equal(await page.getByRole('group', { name: 'Geçmiş filtresi' }).count(), 0)
      assert.equal(await page.locator(width >= 1024 ? '[id^="appointment-row-"]' : 'article[id^="appointment-"]').count(), total)
      assert.equal(await page.getByRole('region', { name: 'Geçmiş özeti' }).count(), 0, 'the summary card belongs to /profilim/randevular/gecmis only')
      return 'loaded in ' + (loaded - t0) + 'ms'
    })
    await check('eligible: countdown shows the time left until the stamped free_rebook_deadline', async () => {
      assert.match(await timer(21).innerText(), /Ücretsiz yenileme hakkı/)
      const shown = await timerText(21)
      const expected = Math.floor((Date.parse(stamped) - Date.now()) / 1000)
      assert.ok(Number.isFinite(shown) && Math.abs(shown - expected) <= 2, 'shown ' + shown + 's, expected ' + expected + 's')
      return shown + 's left'
    })
    await check('eligible: countdown text offers any service', async () => {
      const text = await timer(21).innerText()
      assert.match(text, /kredinizi dilediğiniz serviste kullanabilirsiniz/)
      assert.doesNotMatch(text, /aynı servisten/)
    })
    await check('eligible: countdown ticks down every second', async () => {
      const first = await timerText(21)
      await page.waitForTimeout(1300)
      const second = await timerText(21)
      assert.ok(second < first && first - second <= 2, first + ' -> ' + second)
      return first + ' -> ' + second
    })
    await check('eligible: note announces the right with the transfer wording', async () => {
      const text = await card(21).innerText()
      assert.match(text, /Yeni Ücretsiz Randevu Hakkınız Var/)
      assert.match(text, /reddetti\. Ödediğiniz tutar krediniz olarak duruyor/)
    })
    await check('eligible: same-service and alternative link targets', async () => {
      assert.equal(await link(21, SAME).getAttribute('href'), '/randevu?serviceId=11&telafi=21')
      assert.equal(await link(21, OTHER).getAttribute('href'), '/randevu?telafi=21')
      assert.equal(await telafiLinks(21).count(), 2)
    })
    // Görsel 3: from lg the card has one filled button (the gold same-service link; the alternative is outlined).
    // Below lg the two links are the phone's state buttons (RandevuKarti DUGME, 5702afb): the same-service link is
    // the filled green one (#047857, white text, no border), the alternative the blue tinted one with its blue text.
    await check('eligible: the filled links', async () => {
      const style = name => link(21, name).evaluate(node => {
        const cs = getComputedStyle(node)
        return { bg: cs.backgroundColor, color: cs.color, border: cs.borderTopColor, borderWidth: cs.borderTopWidth }
      })
      const [same, other] = [await style(SAME), await style(OTHER)]
      if (width < 1024) {
        assert.deepEqual([same.bg, same.color, same.borderWidth], ['rgb(4, 120, 87)', 'rgb(255, 255, 255)', '0px'], SAME + ': the filled green phone button')
        assert.deepEqual([other.bg, other.color, other.border], ['rgb(239, 246, 255)', 'rgb(37, 99, 235)', 'rgb(191, 219, 254)'], OTHER + ': the blue tinted phone button')
        return SAME + ' ' + same.bg + ' / ' + OTHER + ' ' + other.bg
      }
      assert.deepEqual([same.bg, other.bg], ['rgb(255, 197, 7)', 'rgba(0, 0, 0, 0)'], 'from lg one filled gold button, the alternative outlined')
      return SAME + ' ' + same.bg + ' / ' + OTHER + ' transparent'
    })
    await check('eligible: both links render inside the viewport', async () => {
      for (const name of [SAME, OTHER]) {
        const target = link(21, name)
        assert.ok(await target.isVisible(), name + ' not visible')
        const box = await target.boundingBox()
        assert.ok(box.x >= 0 && box.x + box.width <= width + 0.5, name + ' spans ' + box.x + '..' + (box.x + box.width))
      }
    })
    await check('not eligible: countdown limits the right to the same service', async () => {
      const text = await timer(22).innerText()
      assert.match(text, /aynı servisten ücretsiz randevu alabilirsiniz/)
      assert.doesNotMatch(text, /dilediğiniz serviste/)
    })
    await check('not eligible: same-service link only, no transfer', async () => {
      assert.equal(await link(22, SAME).getAttribute('href'), '/randevu?serviceId=11&telafi=22')
      assert.equal(await link(22, OTHER).count(), 0)
      assert.equal(await telafiLinks(22).count(), 1)
      assert.match(await card(22).innerText(), /Hakkınız iade edildi/)
    })
    await check('used right offers no countdown, link or active notice', async () => {
      await noAction(23, 'used')
      assert.doesNotMatch(await card(23).innerText(), /Yeni Ücretsiz Randevu Hakkınız Var/)
    })
    await check('expired right offers no countdown, link or active notice', async () => {
      await noAction(24, 'expired')
      assert.doesNotMatch(await card(24).innerText(), /Yeni Ücretsiz Randevu Hakkınız Var/)
    })
    await check('service-only failure offers no countdown or link, keeps the reopened notice', async () => {
      await noAction(26, 'service-only')
      assert.equal(await noteTitle(26), 'Telafi Hakkınız Geri Açıldı')
      assert.doesNotMatch(await card(26).innerText(), /Yeni Ücretsiz Randevu Hakkınız Var/)
    })
    await check('customer cancellation offers no countdown, link or note', async () => {
      await noAction(27, 'user-cancelled')
      assert.doesNotMatch(await card(27).innerText(), /Ücretsiz Randevu Hakkınız|Geri Açıldı|İadeniz/)
    })
    await check('replaced right offers no countdown, link or active notice', async () => {
      await noAction(28, 'replaced')
      assert.doesNotMatch(await card(28).innerText(), /Yeni Ücretsiz Randevu Hakkınız Var/)
    })
    // The same-service restored notice needs a valid, unused, unreplaced, future right; sameServiceOnly alone is not enough.
    for (const [id, key] of [[29, 'used'], [30, 'expired'], [31, 'replaced']]) {
      await check('same-service + ' + key + ' hides the restored notice', async () => {
        await noAction(id, 'same-service ' + key)
        assert.equal(await note(id).count(), 0)
        assert.doesNotMatch(await card(id).innerText(), /Geri Açıldı|Yeni Ücretsiz Randevu Hakkınız Var/)
      })
    }
    await check('same-service + refund keeps the unconditional refund note even when used and expired', async () => {
      await noAction(32, 'same-service refund')
      assert.equal(await noteTitle(32), 'Telafi İadeniz Kontrol Ediliyor')
      assert.doesNotMatch(await card(32).innerText(), /Geri Açıldı|Yeni Ücretsiz Randevu Hakkınız Var/)
    })
    await check('roots offer no countdown or telafi link of their own', async () => {
      for (const id of [20, 36, 38]) await noAction(id, 'root ' + id)
    })
    await check('same-service + refund requested/completed hides the restored notice', async () => {
      await noAction(42, 'same-service refund requested')
      assert.equal(await note(42).count(), 0)
      await noAction(46, 'same-service refund completed')
      assert.equal(await noteTitle(46), 'Telafi İadeniz Kontrol Ediliyor')
      assert.doesNotMatch(await card(46).innerText(), /Geri Açıldı/)
    })
    // appointment.js: stamped eligibility and a future deadline give nothing without a usable root or deadline.
    for (const [id, key] of [[34, 'cancelledAt only'], [35, 'no-show root'], [37, 'late-cancel root'], [39, 'missing root']]) {
      await check('blocked (' + key + '): no countdown, link or active notice despite stamped eligibility', async () => {
        await noAction(id, key)
        assert.equal(await note(id).count(), 0, key + ': notice shown')
        assert.doesNotMatch(await card(id).innerText(), /Ücretsiz Randevu Hakkınız|Geri Açıldı|İadeniz/)
      })
    }
    // appointment.js 1244: a refund request or a completed refund closes the right in every scenario.
    for (const [id, key] of [[40, 'refund requested'], [41, 'refund completed']]) {
      await check('blocked (' + key + '): no countdown, link or active notice on an otherwise eligible child', async () => {
        await noAction(id, key)
        assert.equal(await note(id).count(), 0, key + ': notice shown')
        assert.doesNotMatch(await card(id).innerText(), /Ücretsiz Randevu Hakkınız|Geri Açıldı|İadeniz/)
      })
    }
    await check('other actor active replacement does not block the eligible child', async () => {
      assert.equal(await timer(21).count(), 1)
      assert.equal(await telafiLinks(21).count(), 2)
      assert.equal(await noteTitle(21), TITLE)
    })
    // The window starts here: a fresh deadline, then the page is loaded again before the rows are watched.
    expiring = Date.now() + 12000
    await page.goto(origin + '/profilim/randevular')
    for (const id of [25, 33]) await card(id).waitFor()
    const armed = Date.now()
    const expiry = { deadline: expiring, loadedAfterDeadline: armed >= expiring }
    observations.expiry = expiry
    if (expiry.loadedAfterDeadline) {
      results.push({
        name: 'expiry: countdown runs out and both links disappear at the deadline',
        status: 'unverified',
        detail: 'page loaded ' + (armed - expiring) + 'ms after the fixture deadline',
      })
    } else {
      await check('expiry: countdown and both links shown before the deadline', async () => {
        await timer(25).waitFor()
        assert.equal(await timer(25).count(), 1)
        assert.equal(await telafiLinks(25).count(), 2)
        assert.equal(await noteTitle(25), TITLE)
        // Same fixture deadline as row 25: the same-service notice must still be visible now.
        assert.equal(await noteTitle(33), 'Telafi Hakkınız Geri Açıldı')
        return (await timerText(25)) + 's left, ' + (expiring - Date.now()) + 'ms to the deadline'
      })
      await check('expiry: countdown disappears at the deadline', async () => {
        await gone(25, '[role="timer"]', Math.max(0, expiring - Date.now()) + 6000)
        expiry.timerGoneMs = Date.now() - expiring
        // RebookCountdown counts whole seconds (left = floor((until - now) / 1000), left <= 0 → null), so the
        // display may end up to one second early; it must not end earlier than that.
        assert.ok(
          expiry.timerGoneMs >= -1050,
          'countdown gone ' + expiry.timerGoneMs + 'ms: more than a second before the deadline',
        )
        return '+' + expiry.timerGoneMs + 'ms'
      })
      await check('expiry: both links disappear at the deadline', async () => {
        await gone(25, 'a[href*="telafi=25"]', 5000)
        expiry.linksGoneMs = Date.now() - expiring
        assert.ok(expiry.linksGoneMs >= -50, 'links gone ' + expiry.linksGoneMs + 'ms: before the deadline')
        return '+' + expiry.linksGoneMs + 'ms'
      })
      await check('expiry: stale active notice disappears at the deadline', async () => {
        await noticeGone(25, 5000)
        expiry.noteGoneMs = Date.now() - expiring
        assert.ok(expiry.noteGoneMs >= -50, 'notice gone ' + expiry.noteGoneMs + 'ms: before the deadline')
        assert.equal(await note(25).count(), 0, 'another notice replaced the active one')
        return '+' + expiry.noteGoneMs + 'ms'
      })
      await check('expiry: same-service restored notice shown before the deadline and gone after it', async () => {
        await gone(33, '.border-amber-400\\/40', Math.max(0, expiring - Date.now()) + 6000)
        expiry.sameServiceGoneMs = Date.now() - expiring
        assert.ok(expiry.sameServiceGoneMs >= -1050, 'notice gone ' + expiry.sameServiceGoneMs + 'ms: before the deadline')
        return '+' + expiry.sameServiceGoneMs + 'ms'
      })
    }
    if (expiry.loadedAfterDeadline) assert.equal(await note(33).count(), 0, 'same-service notice outlived its deadline')
    // Reload scenarios run after the expiry checks so they cannot consume the fixture deadline. The same
    // customer's active replacement (appointment.js 1277-1285) also hides the restored same-service notice.
    await check("the customer's own active replacement hides the restored notice, then it returns", async () => {
      assert.equal(await noteTitle(43), 'Telafi Hakkınız Geri Açıldı')
      rows.push(activeReplacement(47, { createdFromAppointment: null }))
      try {
        await page.reload()
        for (const row of listed) await card(row.id).waitFor()
        assert.equal(await note(43).count(), 0, 'notice survived an active replacement of the same customer')
      } finally {
        // Also on a failed assertion: drop the active row and reload, otherwise the stale page keeps
        // blocking every later check (build11 transfer11.log).
        rows.pop()
        await page.reload()
        for (const row of listed) await card(row.id).waitFor()
      }
      assert.equal(await noteTitle(43), 'Telafi Hakkınız Geri Açıldı')
    })
    // The note box (lib/telafi telafiNote) must not outlive telafiRight.
    for (const [id, key] of [[21, 'eligible'], [23, 'used'], [24, 'expired'], [25, 'expiring'], [26, 'serviceOnly'], [28, 'replaced']])
      observations[key + 'Note'] = await noteTitle(id)
    // appointment.js 1277-1285 (separate page load so the main scenario keeps its eligible children): while
    // the same customer has an active free replacement, every earlier rejected child is closed.
    rows.push(activeReplacement(48))
    await page.reload()
    for (const row of listed) await card(row.id).waitFor()
    await check('same actor active replacement: the active row is listed in Tümü but is not a Geçmiş row', async () => {
      const group = page.getByRole('group', { name: 'Randevu durumu' })
      const listRows = page.locator(width >= 1024 ? '[id^="appointment-row-"]' : 'article[id^="appointment-"]')
      assert.match(await group.getByRole('button', { name: /^Tümü/ }).innerText(), new RegExp('^Tümü\\s*\\(' + rows.length + '\\)$'))
      await group.getByRole('button', { name: /^Geçmiş/ }).click()
      assert.equal(await listRows.count(), 0, 'the cancelled fixtures are not Geçmiş rows either')
      await group.getByRole('button', { name: /^Tümü/ }).click()
      assert.equal(await listRows.count(), rows.length)
    })
    for (const [id, key] of [[21, 'eligible'], [22, 'same-service']]) {
      await check('same actor active replacement closes the previously ' + key + ' child: no countdown, link or active notice', async () => {
        await noAction(id, key)
        assert.equal(await note(id).count(), 0, key + ': notice shown')
        assert.doesNotMatch(await card(id).innerText(), /Ücretsiz Randevu Hakkınız|Geri Açıldı|İadeniz/)
      })
    }
    await check('no page error', async () => assert.deepEqual(errors, []))
    await check('no write reached the fixture Strapi', async () => assert.deepEqual(seen.writes, []))
    await check('no 4xx/5xx response from the app', async () => assert.deepEqual(seen.bad, []))
    const failed = results.filter(result => result.status === 'failed')
    fs.writeFileSync(
      path.join(out, `rebook-transfer-${width}.json`),
      JSON.stringify(
        { width, build, ms: Date.now() - t0, results, observations, errors, fixturePaths: seen.paths, writes: seen.writes, bad: seen.bad },
        null,
        2,
      ),
    )
    for (const result of results)
      console.log(width, result.status.toUpperCase().padEnd(9), result.name, result.detail ? '— ' + result.detail : '')
    console.log(width, 'observations', JSON.stringify(observations))
    assert.equal(failed.length, 0, failed.map(result => result.name + ': ' + result.detail).join('\n'))
    console.log(width, 'PASS rebook transfer:', results.filter(result => result.status === 'passed').length, 'checks')
  } catch (error) {
    fs.writeFileSync(
      path.join(out, `rebook-transfer-${width}.png`),
      await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)),
    )
    console.error('rebook-transfer', width, { errors, writes: seen.writes, bad: seen.bad, results }, (await page.locator('main').innerText().catch(() => '')).slice(0, 600))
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
      // AppointmentList reads the service flags (useServiceMode) to gate "Yeniden Al": Oto Yıkama is open, as live.
      if (pathname === '/api/remote-configs') return reply({ data: [{ id: 1, attributes: { feature_flags: { service_types: { car_wash: { enabled: true } } } } }] })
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
      for (const width of [390, 820, 1366]) await module.exports(browser, origin, width, state)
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
