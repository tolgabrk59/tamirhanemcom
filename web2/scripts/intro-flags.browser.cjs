// Loopback-only probe for the first-visit intro (components/shared/IntroModal) against the shared service flags.
// Same harness as hero-flags.browser.cjs: exported runIntroFlags(browser, origin, width, state) runs against an
// existing isolated production build and the fixture Strapi; `node scripts/intro-flags.browser.cjs` boots both on
// 127.0.0.1 only and never builds, installs or touches a remote system. Flags come from state.flags exactly like
// hero-flags (state.flags = { service_types: { car_wash: { enabled: true }, ... } } or 'fail' → service-flags 503).
//
// Slide 1 ("Yolculuğumuz") lists five services, each with an Aktif/Yakında badge. The probe opens the intro as a
// genuine first visitor (fresh context: no session, no seen key) under four flag sets, waits for the flags read,
// and takes every badge from the row that carries the service label. It refuses any copy that calls the car wash
// active while the flags have it closed, and walks every exit: backdrop, "Geç", last-slide CTA, "Giriş yap", Escape.
// F–H hold the intro's own flags read (page.route): nothing is promised and no wash slide is reachable while
// pending (arrow keys, dots, CTA), a saved wash step resumes only once the flags confirm the wash, and with
// everything closed the start slide never promises an immediate appointment.
// J: /sifremi-unuttum never opens the intro; a touch swipe on the last slide opens the registration.
// K: legal pages never open the intro and mark nothing seen; /iletisim does open; leaving a legal page in-app opens it.
// A and L: the card is inset on every side with rounded corners on every width (since 2026-12-29 the phone too, which
// drew it over the whole screen before), so the dimmed backdrop shows around it; a tap on the backdrop closes the intro
// and leaves the page, a tap on the card does not, and only a press that goes down and up on the backdrop counts (a
// drag across the card's edge is no tap) — with the mouse (A) and with a real finger over CDP (L).
// On the phone the card leaves 64 px above and below itself (44 px on a short screen), so the tap aims at the middle
// of the strip above the card. `--frame` runs only the frame measurement: 390x844, 390x664, 360x640 and 1366x900,
// where on every slide "Geç", the dots, the slide's button and "Giriş yap" must lie on the card and be hit at their
// centre, and a slide taller than the card scrolls inside it instead of being cut off.
// The journey list has six rows: the five services and "Tüm Hizmetler" (flag `all`); I enables only that one.
// The footer is the mobile deck's (Onboarding.tsx:4015-4042): "Geç" in the header, the dots, each slide its own button
// (Keşfet / Devam Et / Anladım / Devam Et, then "Haydi Başlayalım" + arrow, which hands over to registration) and no
// "Geri"; the dots and the arrow keys move back, the step follows.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/intro-flags'

const SEEN = 'tamirhanem-intro-seen'
const STEP = 'tamirhanem-intro-step'
const DIALOG = 'dialog[aria-label="TamirHanem tanıtımı"]'
const FLAGS_PATH = '/api/mobil?path=service-flags'
const MODES = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all']
// Slide-1 rows by flag key; lib/serviceMode labels ("Yol Yardım", "Sigorta / Kasko") are accepted too.
const ROWS = {
  car_wash: ['Oto Yıkama'],
  industrial: ['Oto Sanayi'],
  roadside: ['Çekici', 'Yol Yardım'],
  car_rental: ['Araç Kiralama'],
  insurance: ['Sigorta/Kasko', 'Sigorta / Kasko'],
  all: ['Tüm Hizmetler'],
}
// Each slide's button as the app labels it (mobile Onboarding.tsx:4024, 4036: roadmap "Keşfet", howto "Anladım", features
// and discounts "Devam Et", cta "Haydi Başlayalım" + arrow-forward). Both decks in order; the wash-less one keeps journey and start.
const CTAS = { journey: 'Keşfet', wash: 'Devam Et', how: 'Anladım', campaigns: 'Devam Et', start: 'Haydi Başlayalım' }
const DECKS = { 5: ['journey', 'wash', 'how', 'campaigns', 'start'], 2: ['journey', 'start'] }
const CTA_OF = (count, index) => CTAS[DECKS[count][index]]
const ALL_ON = { service_types: Object.fromEntries(MODES.map(k => [k, { enabled: true }])) }
const ALL_OFF = { service_types: Object.fromEntries(MODES.map(k => [k, { enabled: false }])) }
const baseModes = Object.keys(ROWS).filter(mode => mode !== 'all')
const off = Object.fromEntries(baseModes.map(k => [k, 'Yakında']))
const on = Object.fromEntries(Object.keys(ROWS).map(k => [k, 'Aktif']))
// Expected badges follow api/mobil service-flags: disabled = every key whose flag is not enabled, so "mixed" with
// only industrial on leaves exactly industrial; an outage (503) falls back to enabledModes(null) = car wash only.
const SCENARIOS = {
  A: { name: 'mixed', flags: { service_types: { car_wash: { enabled: false }, industrial: { enabled: true } } }, expect: { ...off, industrial: 'Aktif' } },
  B: { name: 'all-off', flags: ALL_OFF, expect: off },
  C: { name: 'all-on', flags: ALL_ON, expect: on },
  D: { name: 'outage', flags: 'fail', expect: { ...off, car_wash: 'Aktif' } },
  I: { name: 'all-only', flags: { service_types: { all: { enabled: true } } }, expect: { ...off, all: 'Aktif' } },
}
const USER = { id: 71, jwt: 'fixture-a', username: 'Test A', phone: 'fixture' }
// The card's box on screen and the computed corner radius: on every width the card keeps a margin on each side
// (12 px) with rounded corners, so the dimmed backdrop shows around it. Until 2026-12-29 the phone (< lg) drew the
// card over the whole screen (m-0, h-dvh, w-full, no radius): nothing of the backdrop was left to tap there. On the
// phone the card leaves a tappable strip above and below itself (64 px = 8rem; 44 px on a short screen under
// 700 px) instead of 12 px, so a finger reaches the backdrop without hitting the card's edge.
const frame = async page => page.locator(DIALOG).evaluate(d => {
  const r = d.getBoundingClientRect()
  const round = v => Math.round(v * 100) / 100
  return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height), radius: getComputedStyle(d).borderRadius, viewport: [innerWidth, innerHeight] }
})
// The strip the card must leave above and below itself on a phone: 56 px, relaxed to 44 px on a short screen.
const verticalMargin = height => (height < 700 ? 44 : 56)
const assertInsetCard = (box, label) => {
  const margins = { left: box.x, top: box.y, right: box.viewport[0] - box.x - box.width, bottom: box.viewport[1] - box.y - box.height }
  const vertical = verticalMargin(box.viewport[1])
  assert.ok(margins.left >= 8 && margins.right >= 8, label + ': the card keeps a margin beside itself on both sides, the backdrop shows around it ' + JSON.stringify(box))
  if (box.viewport[0] < 1024) {
    assert.ok(margins.top >= vertical && margins.bottom >= vertical, label + ': on a phone the card leaves a tappable strip above and below itself (' + vertical + ' px), got ' + JSON.stringify(margins))
  }
  assert.ok(box.width < box.viewport[0] && box.height < box.viewport[1], label + ': the card does not cover the whole screen ' + JSON.stringify(box))
  assert.notEqual(box.radius, '0px', label + ': the card keeps its rounded corners ' + JSON.stringify(box))
  return { ...Object.fromEntries(Object.entries(margins).map(([side, v]) => [side, Math.round(v * 100) / 100])), minVertical: vertical }
}
// The middle of the strip above the card: a finger's aim for the backdrop.
const topStrip = box => ({ x: Math.round(box.x + box.width / 2), y: Math.round(box.y / 2) })
// A control is "on the card and pressable" when its whole box lies inside the card and the element at its centre is
// the control itself (nothing painted over it).
const pressable = (page, selector) => page.locator(DIALOG).evaluate((d, sel) => {
  const card = d.getBoundingClientRect()
  return [...d.querySelectorAll(sel)].map(control => {
    const r = control.getBoundingClientRect()
    const x = r.x + r.width / 2, y = r.y + r.height / 2
    const at = document.elementFromPoint(x, y)
    return { label: control.getAttribute('aria-label') || control.textContent.trim(), x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height),
      inside: r.x >= card.left && r.right <= card.right && r.y >= card.top && r.bottom <= card.bottom, hit: !!at && control.contains(at) }
  })
}, selector)

module.exports = async function runIntroFlags(browser, origin, width, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const flags = { value: undefined }
  state.flags = flags
  const serverErrors = []
  const errors = []
  const consoleErrors = []
  const contexts = []
  const pages = []
  const flagReads = new Map()
  // A first visitor per scenario: a fresh context (no th_user, no seen key, nothing left by an earlier open).
  const visitor = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', ...options })
    contexts.push(context)
    const page = await context.newPage()
    pages.push(page)
    flagReads.set(page, 0)
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
    // Every 5xx the browser receives from the production server; only the service-flags 503 of the intentional
    // outage (D) is expected, everything else is a fixture gap or an app defect.
    page.on('response', response => {
      const url = new URL(response.url())
      if (url.pathname + url.search === FLAGS_PATH) flagReads.set(page, flagReads.get(page) + 1)
      if (response.status() < 500) return
      serverErrors.push({ path: url.pathname + url.search, status: response.status(), outage: flags.value === 'fail' })
    })
    return page
  }
  const dialog = page => page.locator(DIALOG)
  const cta = (page, label) => dialog(page).getByRole('button', { name: label, exact: true })
  const button = (page, name) => dialog(page).getByRole('button', { name, exact: true })
  const stored = (page, key) => page.evaluate(k => localStorage.getItem(k), key)
  const here = page => new URL(page.url()).pathname + new URL(page.url()).search
  // Per row: the text node naming the service, then the nearest ancestor that carries a status word.
  const readRows = ([selector, rows]) => {
    const intro = document.querySelector(selector)
    if (!intro) return null
    const wordsOf = node => [...new Set((node.innerText.match(/\b(Aktif|Yakında|Kontrol ediliyor)\b/g) || []))]
    const found = {}
    const walker = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent.trim()
      const mode = Object.keys(rows).find(key => rows[key].includes(text))
      if (!mode || found[mode]) continue
      const labelled = node.parentElement
      let row = labelled
      while (row && row !== intro && !wordsOf(row).length) row = row.parentElement
      found[mode] = {
        label: text,
        words: row && row !== intro ? wordsOf(row) : [],
        rowText: row && row !== intro ? row.innerText : null,
        rowAria: row && row !== intro ? (row.querySelector('[aria-label]')?.getAttribute('aria-label') ?? null) : null,
      }
    }
    return found
  }
  const statusOf = entry => entry && entry.words.length === 1 && entry.words[0] !== 'Kontrol ediliyor' ? entry.words[0] : null
  const badges = found => Object.fromEntries(Object.keys(found || {}).map(mode => [mode, statusOf(found?.[mode]) ?? (found?.[mode]?.words.join('+') || 'missing')]))
  const readTexts = selector => {
    const intro = document.querySelector(selector)
    if (!intro) return null
    const texts = []
    const walker = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent.trim()
      if (text) texts.push(text)
    }
    return texts
  }
  // Copy that presents the car wash as active or as the service we are "starting with".
  const washClaims = texts => texts.filter(t => /yıkama[\s\S]*aktif|aktif[\s\S]*yıkama|oto yıkama ile başlıyorum/i.test(t))
  // Wash-only slide copy; the journey list's own label "Oto Yıkama" is a service name, not a promise.
  const washCopy = texts => texts.filter(t => /yıkama|yıkat/i.test(t) && t !== 'Oto Yıkama')
  // Copy that tells the visitor to book right now (start slide "hemen randevu almaya başla!"), wrong with nothing open.
  const appointmentPromise = texts => texts.filter(t => /hemen randevu|randevu almaya başla/i.test(t))
  // Copy that says nothing is open; wrong whenever any flag (including `all`) is enabled.
  const closedClaims = texts => texts.filter(t => /henüz açık hizmet yok|yakında burada olacağız/i.test(t))
  const waitRows = async (page, expected) => {
    const deadline = Date.now() + 30000
    let found = null
    while (Date.now() < deadline) {
      found = await page.evaluate(readRows, [DIALOG, ROWS]).catch(() => null)
      if (found && Object.keys(expected).every(mode => statusOf(found[mode]))) return found
      await page.waitForTimeout(100)
    }
    return found
  }
  // The badges are read only after the page's service-flags answer, and must not change afterwards: a default
  // badge painted before the flags load would flip within the second read.
  const expectStatuses = async (page, expected, label, readsBefore) => {
    for (let i = 0; i < 300 && flagReads.get(page) <= readsBefore; i++) await page.waitForTimeout(100)
    assert.ok(flagReads.get(page) > readsBefore, label + ': the page read the service flags')
    const found = await waitRows(page, expected)
    await page.waitForTimeout(500)
    const again = await waitRows(page, expected)
    assert.deepEqual(badges(again), badges(found), label + ': badges settle once the flags are read ' + JSON.stringify(again))
    assert.deepEqual(badges(found), expected, label + ': slide-1 badges ' + JSON.stringify(found))
    // readRows walks the document, so its keys carry the on-screen order: the same order as the picker's modes.
    assert.deepEqual(Object.keys(found), Object.keys(ROWS).filter(mode => mode in expected), label + ': slide-1 row order')
    // A badge that names itself for assistive tech must agree with its visible text.
    for (const [mode, entry] of Object.entries(found)) {
      assert.equal(entry.rowAria, entry.label + ' · ' + statusOf(entry), label + ': ' + mode + ' badge aria-label agrees with its text ' + JSON.stringify(entry))
    }
    return found
  }
  const open = async (page, label) => {
    await dialog(page).waitFor({ state: 'visible', timeout: 20000 })
    const snapshot = await dialog(page).evaluate(d => ({
      open: d.open,
      modal: d.matches(':modal'),
      openDialogs: document.querySelectorAll('dialog[open]').length,
      overflow: document.documentElement.style.overflow,
      seen: localStorage.getItem('tamirhanem-intro-seen'),
      user: localStorage.getItem('th_user'),
    }))
    assert.equal(snapshot.open, true, label + ': the intro is open')
    assert.equal(snapshot.modal, true, label + ': shown as a modal dialog')
    assert.equal(snapshot.openDialogs, 1, label + ': the only open dialog')
    assert.equal(snapshot.overflow, 'hidden', label + ': the page scroll is locked while open')
    assert.equal(snapshot.seen, null, label + ': a first visit (no seen key yet)')
    assert.equal(snapshot.user, null, label + ': a guest')
    return snapshot
  }
  const banner = async page => (await dialog(page).locator('[role="status"]').allInnerTexts()).join(' | ')
  // The deck follows introPlan: a closed wash keeps "journey" and "start" only (2), otherwise all five. Every slide
  // offers its own button (Keşfet / Devam Et / Anladım / Devam Et / Haydi Başlayalım); none offers "Geri" or "İlerle"
  // (the dots and the arrow keys go back).
  const slide = async (page, index, label, count) => {
    const expected = CTA_OF(count, index)
    await cta(page, expected).waitFor({ timeout: 10000 })
    const snapshot = await dialog(page).evaluate(d => ({
      dots: d.querySelectorAll('button[aria-label$=". slayt"]').length,
      current: [...d.querySelectorAll('button[aria-label$=". slayt"]')].findIndex(b => b.getAttribute('aria-current') === 'true'),
      step: localStorage.getItem('tamirhanem-intro-step'),
      back: !!d.querySelector('button[aria-label="Geri"]'),
      ilerle: [...d.querySelectorAll('button')].filter(b => b.textContent.trim() === 'İlerle').length,
      cta: [...d.querySelectorAll('button')].map(b => b.textContent.trim()).find(t => /^(Keşfet|Devam Et|Anladım|Haydi Başlayalım)$/.test(t)) ?? null,
      heading: d.querySelector('h3')?.innerText ?? null,
    }))
    assert.equal(snapshot.dots, count, label + ': the deck has ' + count + ' slides')
    assert.equal(snapshot.current, index, label + ': dot ' + (index + 1) + ' is current')
    assert.equal(snapshot.back, false, label + ': no "Geri" on slide ' + (index + 1) + ' (the dots and the arrow keys go back)')
    assert.equal(snapshot.ilerle, 0, label + ': no "İlerle" on slide ' + (index + 1) + ' (the info variant is drawn by no slide)')
    assert.equal(snapshot.cta, expected, label + ': slide ' + (index + 1) + ' offers its own button')
    return snapshot
  }
  const closed = async (page, label) => {
    await page.waitForFunction(selector => !document.querySelector(selector), DIALOG, { timeout: 10000 })
    const snapshot = await page.evaluate(([seen, step]) => ({
      seen: localStorage.getItem(seen),
      step: localStorage.getItem(step),
      overflow: document.documentElement.style.overflow,
      openDialogs: document.querySelectorAll('dialog[open]').length,
    }), [SEEN, STEP])
    assert.equal(snapshot.seen, '1', label + ': the seen key is written')
    assert.equal(snapshot.step, null, label + ': the step key is removed')
    assert.notEqual(snapshot.overflow, 'hidden', label + ': the page scroll is restored')
    assert.equal(snapshot.openDialogs, 0, label + ': no dialog left open')
    return snapshot
  }
  // The intro opens 800 ms after hydration; waiting well past that proves it stays closed.
  const staysClosed = async (page, label) => {
    await page.waitForTimeout(3000)
    assert.equal(await dialog(page).count(), 0, label + ': no intro for this visit')
  }
  // A spot on the slide area of the card that is no button or link: a tap there must close nothing.
  const cardSpot = async page => {
    const spot = await dialog(page).evaluate(d => {
      const area = d.querySelector('[aria-live="polite"]')
      const r = area.getBoundingClientRect()
      for (const share of [0.3, 0.5, 0.7, 0.2, 0.8, 0.4, 0.6]) {
        const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height * share)
        const at = document.elementFromPoint(x, y)
        if (at && !at.closest('button, a, input, [role="button"]')) return { x, y, tag: at.tagName }
      }
      return null
    })
    assert.ok(spot, 'a neutral spot on the card')
    return spot
  }
  // After something that must not count as a backdrop tap: the intro is still the one open modal dialog, on the same
  // slide, and nothing was marked seen.
  const stillOpen = async (page, label, index, count) => {
    await page.waitForTimeout(300)
    assert.equal(await dialog(page).count(), 1, label + ': the intro stays open')
    assert.equal(await dialog(page).evaluate(d => d.open && d.matches(':modal')), true, label + ': still the modal dialog')
    assert.equal(await stored(page, SEEN), null, label + ': nothing marked seen')
    assert.equal(await page.locator('[data-modal-card]').count(), 0, label + ': no login modal opened')
    assert.equal((await slide(page, index, label, count)).current, index, label + ': still on the same slide')
  }
  // The login modal's tab bar (its active tab carries the brand background class); read after the form has settled, never
  // from computed colors, which are transient during the open animation.
  const activeTabs = page => page.locator('[data-modal-card]').first().evaluate(card => {
    const tabs = [...card.querySelectorAll('button')].filter(b => /^(Giriş Yap|Kayıt Ol)$/.test(b.textContent.trim()))
    const pair = tabs.find(b => b !== tabs[0] && b.parentElement === tabs[0].parentElement)
    const group = pair ? [...pair.parentElement.querySelectorAll('button')] : tabs
    return group.filter(b => b.classList.contains('bg-brand-500')).map(b => b.textContent.trim())
  })
  const closeLogin = async page => {
    await page.locator('[data-modal-card] button[aria-label="Kapat"]').first().click()
    await page.waitForFunction(() => !document.querySelector('[data-modal-card]'), null, { timeout: 10000 })
  }
  // Holds the intro's own service-flags read (issued once the dialog is open) until released; the page's earlier
  // read (Hero) passes through. The held request never reaches the server, so no upstream timeout can turn the
  // pending state into an outage.
  const holdFlags = async page => {
    const gate = { held: 0, release: () => {} }
    const promise = new Promise(resolve => { gate.release = resolve })
    await page.route(url => url.pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags', async route => {
      const introOpen = await page.evaluate(selector => !!document.querySelector(selector), DIALOG).catch(() => false)
      if (!introOpen) return route.continue()
      gate.held++
      await promise
      await route.continue().catch(() => {})
    })
    return gate
  }
  const dialogCta = page => dialog(page).evaluate(d => {
    const button = [...d.querySelectorAll('button')].find(b => /^(Keşfet|Devam Et|Anladım|Haydi Başlayalım)$/.test(b.textContent.trim()))
    return button ? { label: button.textContent.trim(), disabled: button.disabled } : null
  })
  // Fast navigation while the flags are pending: arrow keys, every dot, then the CTA (never the finishing one,
  // which would hand over to registration). Every slide reached is read for wash copy.
  const attemptFastNavigation = async page => {
    const seen = []
    const visit = async how => seen.push({ how, cta: await dialogCta(page), wash: washCopy(await page.evaluate(readTexts, DIALOG)) })
    for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await visit('ArrowRight') }
    for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowLeft'); await visit('ArrowLeft') }
    const dots = dialog(page).locator('button[aria-label$=". slayt"]')
    for (let i = 0, count = await dots.count(); i < count; i++) { await dots.nth(i).click({ force: true }).catch(() => {}); await visit('dot ' + (i + 1)) }
    for (let i = 0; i < 6; i++) {
      // The finishing "Haydi Başlayalım" is never pressed: the last slide is the one offering "Giriş yap".
      if ((await button(page, 'Giriş yap').count()) > 0) break
      const current = await dialogCta(page)
      if (!current) break
      await cta(page, current.label).click({ force: true }).catch(() => {})
      await visit('CTA ' + current.label)
    }
    return seen
  }
  // While the intro's flags read is held: the slide it opened on carries no wash copy, nothing is promised (no
  // "Aktif", the banner waits), and no key, dot or CTA reaches a wash slide.
  const pendingChecks = async (page, gate, label) => {
    for (let i = 0; i < 100 && gate.held < 1; i++) await page.waitForTimeout(100)
    assert.ok(gate.held >= 1, label + ': the intro\'s flags read is held')
    const opened = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washCopy(opened), [], label + ': no wash content on the slide opened while pending ' + JSON.stringify(opened))
    await button(page, '1. slayt').click({ force: true }).catch(() => {})
    const rows = await page.evaluate(readRows, [DIALOG, ROWS])
    assert.deepEqual(Object.keys(rows || {}).sort(), [...baseModes].sort(), label + ': slide 1 is reachable while pending ' + JSON.stringify(rows))
    assert.ok(Object.values(rows).every(entry => !entry.words.includes('Aktif')), label + ': no service is promised before the flags are read ' + JSON.stringify(rows))
    const waiting = await banner(page)
    assert.ok(waiting.includes('Hizmetler yükleniyor'), label + ': the banner waits for the flags — ' + waiting)
    const attempts = await attemptFastNavigation(page)
    const trail = attempts.map(entry => entry.how + '→' + (entry.cta?.label ?? 'none') + (entry.cta?.disabled ? ' (disabled)' : '') + (entry.wash.length ? ' WASH' : ''))
    assert.deepEqual(attempts.filter(entry => entry.wash.length), [], label + ': no wash slide reachable while pending ' + JSON.stringify(trail))
    return { opened, banner: waiting, attempts: trail }
  }
  // Releases the held read and waits for its answer; returns the response count before it, for expectStatuses.
  const releaseFlags = async (page, gate, label) => {
    const before = flagReads.get(page)
    gate.release()
    for (let i = 0; i < 300 && flagReads.get(page) <= before; i++) await page.waitForTimeout(100)
    assert.ok(flagReads.get(page) > before, label + ': the held flags answer arrived')
    await page.waitForTimeout(500)
    return before
  }

  const report = {}
  try {
    // ──── A: mixed flags (wash off, industrial on) → badges follow the flags, no "wash is active" copy ────
    flags.value = SCENARIOS.A.flags
    let page = await visitor()
    let readsBefore = flagReads.get(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'A')
    const rowsA = await expectStatuses(page, SCENARIOS.A.expect, 'A mixed', readsBefore)
    const textsA = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washClaims(textsA), [], 'A: no copy calls the closed car wash active ' + JSON.stringify(textsA))
    const firstA = await slide(page, 0, 'A', 2)
    const bannerA = await banner(page)
    assert.ok(bannerA.includes('Açık hizmetler burada'), 'A: the banner names the open services, not the closed wash — ' + bannerA)
    // A closed wash drops its three slides: two dots, and "Keşfet" leads straight to the last one.
    assert.equal(await button(page, '3. slayt').count(), 0, 'A: no third dot in the two-slide deck')
    await cta(page, 'Keşfet').click()
    await slide(page, 1, 'A', 2)
    assert.equal(await button(page, 'Giriş yap').count(), 1, 'A: "Keşfet" from the first slide reaches the last one, which offers "Giriş yap"')
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-A-mixed.png`) })
    // The frame: the card is inset on every side with rounded corners (on the phone too), the backdrop shows around it.
    const frameA = await frame(page)
    const marginsA = assertInsetCard(frameA, 'A')
    // The card is not the backdrop: a tap on the slide area closes nothing. Neither does a press that goes down on
    // the backdrop and comes up on the card, nor one that goes down on the card and comes up on the backdrop: only a
    // tap that goes down and up on the backdrop counts (a swipe that leaves the card is not a tap).
    const spotA = await cardSpot(page)
    await page.mouse.click(spotA.x, spotA.y)
    await stillOpen(page, 'A: a tap on the card', 1, 2)
    await page.mouse.move(2, 2)
    await page.mouse.down()
    await page.mouse.move(spotA.x, spotA.y, { steps: 6 })
    await page.mouse.up()
    await stillOpen(page, 'A: pressed on the backdrop, released on the card', 1, 2)
    await page.mouse.move(spotA.x, spotA.y)
    await page.mouse.down()
    await page.mouse.move(spotA.x, spotA.y - 40, { steps: 3 })
    await page.mouse.move(spotA.x, 2, { steps: 6 })
    await page.mouse.up()
    await stillOpen(page, 'A: pressed on the card, released on the backdrop', 1, 2)
    // Exit 1: a click in the middle of the strip above the card closes the intro and marks it seen for this visitor,
    // and the page stays where it was.
    const stripA = topStrip(frameA)
    await page.mouse.click(stripA.x, stripA.y)
    await closed(page, 'A backdrop')
    assert.equal(here(page), '/', 'A: the backdrop exit does not navigate')
    assert.equal(await stored(page, SEEN), '1', 'A: the backdrop exit marks the visit seen')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await staysClosed(page, 'A after the exit')
    report.A = { deck: firstA.dots, statuses: badges(rowsA), rows: rowsA, texts: textsA, washClaims: washClaims(textsA), banner: bannerA, frame: frameA, margins: marginsA, cardTap: 'stays open', drags: 'stay open', exit: 'backdrop (top strip ' + stripA.x + ',' + stripA.y + ')', urlAfter: here(page) }

    // ──── B: all off → every badge "Yakında"; step through, resume, the last CTA opens registration ────
    flags.value = SCENARIOS.B.flags
    page = await visitor()
    readsBefore = flagReads.get(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'B')
    const rowsB = await expectStatuses(page, SCENARIOS.B.expect, 'B all off', readsBefore)
    const textsB = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washClaims(textsB), [], 'B: no copy calls the closed car wash active ' + JSON.stringify(textsB))
    const bannerB = await banner(page)
    assert.ok(bannerB.includes('Henüz açık hizmet yok'), 'B: the banner promises no open service — ' + bannerB)
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-B-all-off.png`) })
    const headingsB = { 1: (await slide(page, 0, 'B', 2)).heading }
    // Two slides only: "Keşfet" goes straight to the last one; the three wash slides are gone.
    assert.equal(await button(page, '3. slayt').count(), 0, 'B: no third dot in the two-slide deck')
    await cta(page, 'Keşfet').click()
    headingsB[2] = (await slide(page, 1, 'B', 2)).heading
    const startB = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(appointmentPromise(startB), [], 'B: the final slide promises no immediate appointment with everything off ' + JSON.stringify(startB))
    assert.equal(await stored(page, STEP), '1', 'B: the step is remembered')
    await button(page, 'Giriş yap').waitFor({ timeout: 10000 })
    // No "Geri" in the footer: the left arrow goes back a slide and the remembered step follows.
    await page.keyboard.press('ArrowLeft')
    await slide(page, 0, 'B', 2)
    assert.equal(await stored(page, STEP), '0', 'B: the left arrow moves the step back')
    await button(page, '2. slayt').click()
    await slide(page, 1, 'B', 2)
    assert.equal(await stored(page, STEP), '1', 'B: the dot jumps to the last slide')
    assert.equal(await stored(page, SEEN), null, 'B: stepping does not mark the intro seen')
    // Leaving mid-way and coming back resumes at the remembered slide.
    await page.reload({ waitUntil: 'domcontentloaded' })
    await open(page, 'B resumed')
    await slide(page, 1, 'B resumed', 2)
    // Exit 2: the last slide's "Haydi Başlayalım" hands over to registration (intro:true preselects the owner form).
    await cta(page, 'Haydi Başlayalım').click()
    await page.locator('[data-modal-card]').first().waitFor({ timeout: 10000 })
    await closed(page, 'B last CTA')
    // The referral code sits in the closed optional section of the form.
    await page.locator('[data-modal-card]').getByRole('button', { name: 'Opsiyonel bilgiler ekle', exact: true }).click()
    await page.locator('#reg-referral').waitFor({ timeout: 10000 })
    const tabsB = await activeTabs(page)
    assert.deepEqual(tabsB, ['Kayıt Ol'], 'B: the last CTA opens the registration tab')
    assert.equal(await page.locator('[data-modal-card]').getByText('Nasıl kayıt olmak istiyorsunuz?').count(), 0, 'B: the intro skips the role question')
    assert.equal(here(page), '/', 'B: the CTA exit does not navigate')
    await closeLogin(page)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await staysClosed(page, 'B after the exit')
    report.B = { deck: 2, statuses: badges(rowsB), rows: rowsB, texts: textsB, washClaims: washClaims(textsB), banner: bannerB, headings: headingsB, exit: 'last CTA → registration', activeTabs: tabsB, urlAfter: here(page) }

    // ──── C: all on → every badge "Aktif"; "Geç" on the home page continues to /hizmet-sec ────
    flags.value = SCENARIOS.C.flags
    page = await visitor()
    readsBefore = flagReads.get(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'C')
    const rowsC = await expectStatuses(page, SCENARIOS.C.expect, 'C all on', readsBefore)
    const textsC = await page.evaluate(readTexts, DIALOG)
    const bannerC = await banner(page)
    assert.ok(bannerC.includes('Oto Yıkama şimdi aktif!'), 'C: the banner names the open car wash — ' + bannerC)
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-C-all-on.png`) })
    // The wash is on: the full five-slide deck, stepped through with a resume in the middle.
    const headingsC = { 1: (await slide(page, 0, 'C', 5)).heading }
    await cta(page, 'Keşfet').click()
    headingsC[2] = (await slide(page, 1, 'C', 5)).heading
    assert.equal(await stored(page, STEP), '1', 'C: the step is remembered')
    await cta(page, 'Devam Et').click()
    headingsC[3] = (await slide(page, 2, 'C', 5)).heading
    assert.equal(await stored(page, STEP), '2', 'C: the step is remembered')
    assert.equal(await stored(page, SEEN), null, 'C: stepping does not mark the intro seen')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await open(page, 'C resumed')
    await slide(page, 2, 'C resumed', 5)
    await cta(page, 'Anladım').click()
    headingsC[4] = (await slide(page, 3, 'C', 5)).heading
    await cta(page, 'Devam Et').click()
    headingsC[5] = (await slide(page, 4, 'C', 5)).heading
    assert.equal(await stored(page, STEP), '4', 'C: the step is remembered')
    // Exit 3: "Geç" (guest) on the home page continues to the service picker.
    await button(page, 'Geç').click()
    await page.waitForURL(u => new URL(u).pathname === '/hizmet-sec', { timeout: 60000 })
    await closed(page, 'C Geç')
    await page.getByRole('heading', { level: 1, name: 'Hangi hizmeti arıyorsunuz?', exact: true }).waitFor({ timeout: 30000 })
    await staysClosed(page, 'C after the exit')
    report.C = { deck: 5, statuses: badges(rowsC), rows: rowsC, texts: textsC, washClaims: washClaims(textsC), banner: bannerC, headings: headingsC, exit: 'Geç → /hizmet-sec', urlAfter: here(page) }

    // ──── D: outage (503) → safe default, only wash "Aktif"; "Giriş yap" opens login; Escape exits ────
    flags.value = SCENARIOS.D.flags
    const outageBefore = serverErrors.length
    page = await visitor()
    readsBefore = flagReads.get(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'D')
    const rowsD = await expectStatuses(page, SCENARIOS.D.expect, 'D outage', readsBefore)
    const textsD = await page.evaluate(readTexts, DIALOG)
    const bannerD = await banner(page)
    assert.ok(bannerD.includes('Oto Yıkama şimdi aktif!'), 'D: the wash-only default is what the banner offers — ' + bannerD)
    // The outage default keeps the wash on, so the full deck stays.
    await slide(page, 0, 'D', 5)
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-D-outage.png`) })
    const outage503 = serverErrors.slice(outageBefore).filter(entry => entry.path === FLAGS_PATH && entry.status === 503 && entry.outage)
    assert.ok(outage503.length >= 1, 'D: the flags outage reached the browser as the service-flags 503 ' + JSON.stringify(serverErrors.slice(outageBefore)))
    await button(page, '5. slayt').click()
    await slide(page, 4, 'D', 5)
    // Exit 4: "Giriş yap" hands over to the login tab.
    await button(page, 'Giriş yap').click()
    await page.locator('[data-modal-card]').first().waitFor({ timeout: 10000 })
    await closed(page, 'D Giriş yap')
    await page.getByPlaceholder('Kullanıcı adınızı girin').waitFor({ timeout: 10000 })
    const tabsD = await activeTabs(page)
    assert.deepEqual(tabsD, ['Giriş Yap'], 'D: "Giriş yap" opens the login tab')
    assert.equal(here(page), '/', 'D: the "Giriş yap" exit does not navigate')
    await closeLogin(page)
    // A visitor who leaves without finishing meets the intro again, at slide 1; Escape closes it.
    await page.evaluate(k => localStorage.removeItem(k), SEEN)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await open(page, 'D again')
    await slide(page, 0, 'D again', 5)
    await page.keyboard.press('Escape')
    await closed(page, 'D Escape')
    assert.equal(here(page), '/', 'D: Escape does not navigate')
    report.D = { deck: 5, statuses: badges(rowsD), rows: rowsD, texts: textsD, washClaims: washClaims(textsD), banner: bannerD, outage503: outage503.length, exits: ['Giriş yap → login', 'Escape'], activeTabs: tabsD, urlAfter: here(page) }

    // ──── E: signed in → sent to /hizmet-sec, no intro; it counts as seen, so a later logout does not open it ────
    flags.value = ALL_ON
    page = await visitor()
    await page.context().addInitScript(user => { localStorage.setItem('th_user', JSON.stringify(user)) }, USER)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(u => new URL(u).pathname === '/hizmet-sec', { timeout: 60000 })
    await staysClosed(page, 'E signed in')
    assert.equal(await stored(page, SEEN), '1', 'E: a signed-in visitor has passed the intro')
    await page.evaluate(() => { localStorage.removeItem('th_user'); window.dispatchEvent(new Event('th-auth')) })
    await staysClosed(page, 'E after the logout')
    report.E = { intro: false, seen: '1', redirectedTo: here(page), afterLogout: false }

    // ──── J: a first visit on the password reset page is not interrupted; the landing still shows the intro ────
    page = await visitor()
    await page.goto(origin + '/sifremi-unuttum', { waitUntil: 'domcontentloaded' })
    await staysClosed(page, 'J password reset')
    assert.equal(await stored(page, SEEN), null, 'J: nothing is marked as seen')
    // E50: the code step shows the remaining time as a badge with a clock icon; it stays a timer, the step dots stay.
    await page.route('**/api/auth/recovery', route => route.fulfill({ json: { success: true } }))
    await page.getByPlaceholder('Kullanıcı adınızı girin').fill('fixture')
    await page.getByPlaceholder('5XX XXX XX XX').fill('5551112233')
    await page.getByRole('button', { name: 'Doğrulama Kodu Gönder', exact: true }).click()
    const timer = page.getByRole('timer', { name: 'Kalan süre' })
    await timer.waitFor()
    const resetTimer = await timer.evaluate(item => ({ text: item.innerText.trim(), icon: !!item.querySelector('svg[aria-hidden]'), fill: getComputedStyle(item).backgroundColor, radius: getComputedStyle(item).borderRadius }))
    assert.match(resetTimer.text, /^\d{1,2}:\d{2}$/, 'J: the timer text')
    assert.deepEqual([resetTimer.icon, resetTimer.fill, resetTimer.radius], [true, 'rgba(255, 193, 7, 0.1)', '8px'], 'J: the timer is a badge with an icon')
    assert.equal(await page.getByLabel('Adım 2 / 4').count(), 1, 'J: the step dots stay')
    assert.equal(await page.getByRole('heading', { name: 'Doğrulama Kodu' }).count(), 1)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'J landing')
    // Last slide: a mouse drag to the left does nothing, a touch swipe opens the registration.
    await button(page, '5. slayt').click()
    await slide(page, 4, 'J', 5)
    const swipe = pointerType => dialog(page).locator('[aria-live="polite"]').first().evaluate((area, type) => {
      const box = area.getBoundingClientRect()
      const y = box.top + box.height / 2
      const fire = (name, x) => area.dispatchEvent(new PointerEvent(name, { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: type, clientX: x, clientY: y }))
      area.setPointerCapture = () => {} // a synthetic pointer cannot be captured
      fire('pointerdown', box.right - 40)
      fire('pointerup', box.right - 140)
    }, pointerType)
    await swipe('mouse')
    await page.waitForTimeout(500)
    await slide(page, 4, 'J after the mouse drag', 5)
    await swipe('touch')
    await page.locator('[data-modal-card]').first().waitFor({ timeout: 10000 })
    await closed(page, 'J swipe')
    await page.locator('[data-modal-card]').getByRole('button', { name: 'Opsiyonel bilgiler ekle', exact: true }).waitFor()
    assert.deepEqual(await activeTabs(page), ['Kayıt Ol'], 'J: the swipe opens the registration tab')
    report.J = { passwordReset: 'no intro', timer: resetTimer, exit: 'touch swipe → registration' }

    // ──── K: legal pages never open the intro; /iletisim does; leaving a legal page by an in-app link opens it ────
    flags.value = ALL_ON
    page = await visitor()
    for (const legal of ['/gizlilik/', '/profilim/yasal/kvkk']) {
      await page.goto(origin + legal, { waitUntil: 'domcontentloaded' })
      await staysClosed(page, 'K ' + legal)
    }
    assert.equal(await stored(page, SEEN), null, 'K: nothing is marked as seen on a legal page')
    await page.locator('a[href="/"]:visible').first().click()
    await page.waitForURL(u => new URL(u).pathname === '/', { timeout: 60000 })
    await open(page, 'K after leaving the legal page in-app')
    assert.equal(here(page), '/', 'K: the intro opens on the page the link led to')
    await page.keyboard.press('Escape')
    await closed(page, 'K Escape')
    page = await visitor()
    await page.goto(origin + '/iletisim', { waitUntil: 'domcontentloaded' })
    await open(page, 'K /iletisim')
    report.K = { legal: 'no intro, nothing seen', afterLeavingInApp: 'opens', contact: 'opens' }

    // ──── L: a finger → a tap on the backdrop closes the intro, a tap on the card does not; a drag across the card's edge is no tap ────
    // Real touch input (a context with touch, driven over CDP). The browser keeps the dialog as the target of a touch
    // that started on the backdrop while the finger moves (implicit capture), so where the finger is over the card's
    // box is what tells a tap beside the card from a drag that ends on it, not the event's target.
    flags.value = ALL_ON
    const touchVisitor = async () => {
      const page = await visitor({ hasTouch: true })
      await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
      await open(page, 'L touch')
      const cdp = await page.context().newCDPSession(page)
      // One finger: down at the first point, through the others, up at the last.
      const stroke = async points => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] })
        for (const point of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      const box = await frame(page)
      await page.screenshot({ path: path.join(out, `intro-flags-${width}-L-touch.png`) })
      return { page, stroke, box }
    }
    // L1: a tap in the middle of the strip above the card closes the intro; the page stays and the visit counts as seen.
    let finger = await touchVisitor()
    const marginsL = assertInsetCard(finger.box, 'L')
    const stripL = topStrip(finger.box)
    await finger.stroke([stripL])
    await closed(finger.page, 'L1 a tap in the strip above the card')
    assert.equal(here(finger.page), '/', 'L1: the backdrop tap does not navigate')
    assert.equal(await stored(finger.page, SEEN), '1', 'L1: the backdrop tap marks the visit seen')
    // L2: a tap on the slide area closes nothing; a drag from the backdrop onto the card does not either; nor one from
    // the card onto the backdrop (straight up, so the slide's own swipe is not involved); then a tap on the backdrop
    // still closes it.
    finger = await touchVisitor()
    await slide(finger.page, 0, 'L2', 5)
    const spotL = await cardSpot(finger.page)
    await finger.stroke([spotL])
    await stillOpen(finger.page, 'L2 a tap on the card', 0, 5)
    const cornerL = { x: 2, y: 2 }
    const insideL = { x: finger.box.x + finger.box.width / 2, y: finger.box.y + 8 }
    await finger.stroke([cornerL, { x: 20, y: 20 }, insideL, spotL])
    await stillOpen(finger.page, 'L2 a drag from the backdrop onto the card', 0, 5)
    await finger.stroke([spotL, { x: spotL.x, y: spotL.y - 40 }, { x: spotL.x, y: 2 }])
    await stillOpen(finger.page, 'L2 a drag from the card onto the backdrop', 0, 5)
    await finger.stroke([stripL])
    await closed(finger.page, 'L2 the tap in the strip above the card after all that')
    assert.equal(here(finger.page), '/', 'L2: no navigation')
    report.L = { frame: finger.box, margins: marginsL, topStrip: stripL, backdropTap: 'closes, stays on /, seen=1', cardTap: 'stays open', drags: 'stay open' }

    // ──── F: first visit, flags held → nothing promised, no wash slide reachable; released with the wash closed ────
    flags.value = SCENARIOS.A.flags
    page = await visitor()
    const gateF = await holdFlags(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'F')
    const pendingF = await pendingChecks(page, gateF, 'F')
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-F-pending.png`) })
    const readsF = await releaseFlags(page, gateF, 'F')
    await button(page, '1. slayt').click({ force: true }).catch(() => {})
    const deckF = await slide(page, 0, 'F released', 2)
    const rowsF = await expectStatuses(page, SCENARIOS.A.expect, 'F released', readsF)
    const textsF = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washCopy(textsF), [], 'F: no wash content after the disabled result ' + JSON.stringify(textsF))
    assert.deepEqual(washClaims(textsF), [], 'F: no copy calls the closed car wash active ' + JSON.stringify(textsF))
    await page.keyboard.press('Escape')
    await closed(page, 'F Escape')
    report.F = { pending: pendingF, deck: deckF.dots, statuses: badges(rowsF), exit: 'Escape' }

    // ──── G: saved wash step, flags held → not shown before the wash is confirmed, then resumed ────
    flags.value = ALL_ON
    page = await visitor()
    await page.context().addInitScript(([step, value]) => { localStorage.setItem(step, value) }, [STEP, '1'])
    const gateG = await holdFlags(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'G')
    const pendingG = await pendingChecks(page, gateG, 'G')
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-G-pending.png`) })
    const readsG = await releaseFlags(page, gateG, 'G')
    // The saved step is valid once the flags confirm the wash: the intro resumes on it.
    const resumedG = await slide(page, 1, 'G resumed', 5)
    assert.equal(resumedG.step, '1', 'G: the saved step is kept')
    await button(page, '1. slayt').click()
    const rowsG = await expectStatuses(page, on, 'G released', readsG)
    await page.keyboard.press('Escape')
    await closed(page, 'G Escape')
    report.G = { pending: pendingG, deck: resumedG.dots, resumedStep: resumedG.step, statuses: badges(rowsG), exit: 'Escape' }

    // ──── H: saved wash step released with everything off → wash slide gone, no booking promise on the way out ────
    flags.value = ALL_OFF
    page = await visitor()
    await page.context().addInitScript(([step, value]) => { localStorage.setItem(step, value) }, [STEP, '1'])
    const gateH = await holdFlags(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'H')
    const pendingH = await pendingChecks(page, gateH, 'H')
    const readsH = await releaseFlags(page, gateH, 'H')
    await button(page, '1. slayt').click({ force: true }).catch(() => {})
    await slide(page, 0, 'H released', 2)
    const rowsH = await expectStatuses(page, off, 'H released', readsH)
    assert.deepEqual(washCopy(await page.evaluate(readTexts, DIALOG)), [], 'H: no wash content on slide 1 after the disabled result')
    await button(page, '2. slayt').click()
    await slide(page, 1, 'H released', 2)
    const textsH = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washCopy(textsH), [], 'H: no wash content on the final slide after the disabled result ' + JSON.stringify(textsH))
    assert.deepEqual(appointmentPromise(textsH), [], 'H: the final slide promises no immediate appointment with everything off ' + JSON.stringify(textsH))
    await page.keyboard.press('Escape')
    await closed(page, 'H Escape')
    report.H = { pending: pendingH, deck: 2, statuses: badges(rowsH), finalSlide: textsH, exit: 'Escape' }

    // ──── I: only "Tüm Hizmetler" on → five inactive rows plus a sixth active one, open banner, two slides ────
    flags.value = SCENARIOS.I.flags
    page = await visitor()
    readsBefore = flagReads.get(page)
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await open(page, 'I')
    const rowsI = await expectStatuses(page, SCENARIOS.I.expect, 'I all-only', readsBefore)
    assert.equal(rowsI.all.rowAria, 'Tüm Hizmetler · Aktif', 'I: the sixth row reads "Tüm Hizmetler · Aktif" ' + JSON.stringify(rowsI.all))
    const textsI = await page.evaluate(readTexts, DIALOG)
    const bannerI = await banner(page)
    assert.ok(bannerI.includes('Açık hizmetler burada'), 'I: the banner names the open service — ' + bannerI)
    assert.deepEqual(closedClaims(textsI), [], 'I: no closed claim while "Tüm Hizmetler" is on ' + JSON.stringify(textsI))
    assert.deepEqual(washClaims(textsI), [], 'I: no copy calls the closed car wash active ' + JSON.stringify(textsI))
    await slide(page, 0, 'I', 2)
    await page.screenshot({ path: path.join(out, `intro-flags-${width}-I-all-only.png`) })
    await cta(page, 'Keşfet').click()
    const finalI = await slide(page, 1, 'I', 2)
    const finalTexts = await page.evaluate(readTexts, DIALOG)
    assert.deepEqual(washCopy(finalTexts), [], 'I: the final slide has no wash copy ' + JSON.stringify(finalTexts))
    assert.deepEqual(closedClaims(finalTexts), [], 'I: the final slide makes no closed claim ' + JSON.stringify(finalTexts))
    await page.keyboard.press('Escape')
    await closed(page, 'I Escape')
    report.I = { deck: finalI.dots, statuses: badges(rowsI), banner: bannerI, finalSlide: finalTexts, appointmentPromise: appointmentPromise(finalTexts), exit: 'Escape' }

    assert.deepEqual(errors, [], 'page errors')
    const unexpected = serverErrors.filter(entry => !(entry.path === FLAGS_PATH && entry.outage && entry.status === 503))
    report.serverErrors = { intentional503: serverErrors.length - unexpected.length, unexpected }
    assert.deepEqual(unexpected, [], 'no unexpected 5xx (only the service-flags 503 of the intentional outage)')
    fs.writeFileSync(path.join(out, `intro-flags-${width}.json`), JSON.stringify({ width, ...report, consoleErrors: consoleErrors.length, consoleMessages: [...new Set(consoleErrors)].slice(0, 12) }, null, 2))
    console.log(width, 'PASS intro flags:', Object.keys(report).filter(k => k !== 'serverErrors').map(k => k + '(' + (['A', 'B', 'C', 'D'].includes(k) ? Object.values(report[k].statuses).join('/') : report[k].exit ?? report[k].intro) + ')').join(', '), '| 5xx:', serverErrors.length, '(intentional 503:', serverErrors.length - unexpected.length, ') | console errors:', consoleErrors.length)
  } catch (error) {
    const page = pages[pages.length - 1]
    if (page) {
      fs.writeFileSync(path.join(out, `intro-flags-${width}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
      console.error('intro-flags', width, { url: page.url(), rows: await page.evaluate(readRows, [DIALOG, ROWS]).catch(() => null), texts: await page.evaluate(readTexts, DIALOG).catch(() => null) })
    }
    throw error
  } finally {
    for (const context of contexts) await context.close()
  }
}

// The card on one viewport: its frame and the strips around it, and on every slide of the five-slide deck that
// the skip button, the dots, the slide's own button and the login link lie on the card and are hit at their
// centre. On a short screen (360x640, 390x664) the deck is taller than the card, so the slide area scrolls inside
// it; nothing is cut off inside the slide itself and every line of it is on the area at one end of the scroll. One
// screenshot per slide, for the record.
module.exports.frame = async function runIntroFrame(browser, origin, width, height, state) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  state.flags = { value: ALL_ON }
  const errors = []
  const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', hasTouch: width < 1024 })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  const report = { width, height }
  const label = 'frame ' + width + 'x' + height
  try {
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
    await page.locator(DIALOG).waitFor({ state: 'visible', timeout: 20000 })
    await page.locator(DIALOG).locator('button[aria-label="5. slayt"]').waitFor({ timeout: 15000 })
    report.frame = await frame(page)
    report.margins = assertInsetCard(report.frame, label)
    report.slides = []
    for (let index = 0; index < 5; index++) {
      if (index) await page.locator(DIALOG).locator(`button[aria-label="${index + 1}. slayt"]`).click()
      await page.waitForTimeout(400)
      const layout = await page.locator(DIALOG).evaluate(d => {
        const area = d.querySelector('[aria-live="polite"]')
        const slide = area.firstElementChild
        const inside = (inner, outer) => { const a = inner.getBoundingClientRect(), b = outer.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 }
        const nodes = [...slide.querySelectorAll('h3, p, li')]
        const measure = () => nodes.map(node => { const r = node.getBoundingClientRect(); return { text: node.innerText.trim().replace(/\s+/g, ' ').slice(0, 48), top: Math.round(r.top), bottom: Math.round(r.bottom), shown: inside(node, area) } })
        const lines = measure()
        const result = {
          cta: [...d.querySelectorAll('button')].find(b => /^(Keşfet|Devam Et|Anladım|Haydi Başlayalım)$/.test(b.textContent.trim()))?.textContent.trim() ?? null,
          area: { client: area.clientHeight, scroll: area.scrollHeight, overflowY: getComputedStyle(area).overflowY },
          slide: { client: slide.clientHeight, scroll: slide.scrollHeight },
          lines,
        }
        // Every line is on the slide area at the top of the scroll or at its bottom (the scroll range is shorter
        // than the area, so no line can hide between the two); a line shown at the top only needs scrolling to
        // be read again, one shown at the bottom only needs scrolling to be reached the first time.
        area.scrollTop = area.scrollHeight
        const scrolled = measure()
        for (let i = 0; i < lines.length; i++) lines[i].reached = lines[i].shown || scrolled[i].shown
        area.scrollTop = 0
        return result
      })
      const controls = await pressable(page, 'button')
      const dots = controls.filter(control => /^\d+\. slayt$/.test(control.label))
      const login = controls.filter(control => control.label === 'Giriş yap')
      const onCard = controls.filter(control => !dots.includes(control) && !login.includes(control))
      assert.deepEqual(onCard.map(control => control.label), ['Geç', layout.cta], label + ': slide ' + (index + 1) + ' offers the skip button and its own button')
      assert.equal(dots.length, 5, label + ': five dots on slide ' + (index + 1))
      assert.equal(login.length, index === 4 ? 1 : 0, label + ': the login link only on the last slide')
      for (const control of [...onCard, ...dots, ...login]) {
        assert.ok(control.inside, label + ': slide ' + (index + 1) + ' "' + control.label + '" lies on the card ' + JSON.stringify(control))
        assert.ok(control.hit, label + ': slide ' + (index + 1) + ' "' + control.label + '" is hit at its centre ' + JSON.stringify(control))
      }
      assert.ok(layout.slide.scroll <= layout.slide.client + 1, label + ': slide ' + (index + 1) + ' is not cut off inside itself ' + JSON.stringify(layout.slide))
      assert.equal(layout.area.overflowY, 'auto', label + ': slide ' + (index + 1) + ' the slide area scrolls inside the card when the deck is taller than the card')
      assert.ok(layout.lines.every(line => line.reached), label + ': slide ' + (index + 1) + ' every line is on the slide area at the top or the bottom of its scroll ' + JSON.stringify(layout.lines))
      const shot = `intro-frame-${width}x${height}-slide${index + 1}.png`
      await page.screenshot({ path: path.join(out, shot) })
      report.slides.push({ slide: index + 1, cta: layout.cta, area: layout.area, box: layout.slide, scrolls: layout.area.scroll > layout.area.client, shownLines: layout.lines.filter(line => line.shown).length + '/' + layout.lines.length, lines: layout.lines, controls: [...onCard, ...dots, ...login].map(control => [control.label, control.x, control.y, control.width, control.height]), screenshot: shot })
    }
    assert.deepEqual(errors, [], label + ': page errors')
    fs.writeFileSync(path.join(out, `intro-frame-${width}x${height}.json`), JSON.stringify(report, null, 2))
    console.log(width + 'x' + height, 'PASS intro frame:', JSON.stringify(report.frame), 'margins', JSON.stringify(report.margins), '| slides', report.slides.map(slide => slide.slide + ':' + slide.cta + (slide.scrolls ? ' (scrolls ' + slide.area.scroll + '>' + slide.area.client + ', shown ' + slide.shownLines + ')' : '')).join(', '))
    return report
  } catch (error) {
    fs.writeFileSync(path.join(out, `intro-frame-${width}x${height}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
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
    state.account = { hold: null, held: [] }
    const mock = http.createServer(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost')
      const reply = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      // The panel's one guest session on a guest's first click (lib/mobil.ts ensureGuest); scenario K clicks a link on a panel page.
      if (pathname === '/api/guest-auth/login') return reply(require('./_guest-session.cjs').GUEST)
      if (pathname === '/api/remote-configs') {
        if (state.flags.value === 'fail') return reply({ error: { message: 'down' } }, 500)
        return reply({ data: [{ id: 1, attributes: { feature_flags: state.flags.value || {} } }] })
      }
      const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
      // Lists read by the home, the service picker (api/home route.ts targets: slides, directory, rounds, search,
      // services, favorites, appointments) and the inbox (/api/user/notifications reads users/me + appointments);
      // each proxy needs a `data` array or it answers 502.
      if (['/api/services', '/api/services/car-wash', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped',
        '/api/service-discounts/active', '/api/appointments', '/api/favorites'].includes(pathname)) return reply(emptyPage)
      // Region waitlist visibility (api/mobil path=bolge-bekleme/durum): a boolean `goster` is required.
      if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: false })
      if (pathname === '/api/categories') return reply({ data: [] })
      if (pathname === '/api/users/me') {
        if (req.headers.authorization !== 'Bearer fixture-a') return reply({ message: 'Unauthorized' }, 401)
        if (state.account.hold) {
          state.account.held.push(req.headers.authorization)
          await state.account.hold
        }
        return reply({ id: 71, services: [] })
      }
      // Signed-in widgets mounted by the home layout need a minimal valid shape (damage-report.browser.cjs).
      if (pathname === '/api/ratings' || pathname === '/api/notifications') return reply(emptyPage)
      if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
      if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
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
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
      if (!process.argv.includes('--frame')) for (const width of [390, 1366]) await module.exports(browser, origin, width, state)
      for (const [width, height] of [[390, 844], [390, 664], [360, 640], [1366, 900]]) await module.exports.frame(browser, origin, width, height, state)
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
