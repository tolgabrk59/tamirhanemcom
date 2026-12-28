// P08: /profilim/randevular/gecmis, /profilim/yasal and the old hash addresses that lead to them.
// Run: node --test scripts/panel-subroutes.test.cjs
const { appPath, srcFile } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const jsxRuntime = require('react/jsx-runtime')
const { renderToStaticMarkup } = require('react-dom/server')

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const blank = () => null
/** Loads a module of src: stubs first, then real packages, then src files (all with the same stubs and globals). */
function load(file, stubs, globals = {}, cache = new Map()) {
  if (cache.has(file)) return cache.get(file)
  const out = {}
  cache.set(file, out)
  const code = ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const req = name => {
    if (name in stubs) return stubs[name]
    if (!/^(\.|@\/)/.test(name)) return require(name)
    const base = name.startsWith('@/') ? 'src/' + name.slice(2) : null
    return load(base ? srcFile(base) : ['.ts', '.tsx'].map(ext => path.resolve(path.dirname(file), name) + ext).find(fs.existsSync), stubs, globals, cache)
  }
  new Function('exports', 'require', ...Object.keys(globals), code)(out, req, ...Object.values(globals))
  return out
}

/** Fake address bar: runs an effect on mount, then on a later hash. */
function visit(effect, hash, search = '') {
  const moved = [], listeners = new Map()
  const window = {
    location: { hash, search, replace: url => moved.push(url) },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type),
  }
  const stop = effect(window, moved)
  return { moved, window, go(next) { window.location.hash = next; listeners.get('hashchange')?.() }, stop: () => { stop(); return listeners.size } }
}

test('#gecmis leads to the history with its query, on mount and on hashchange; other hashes stay', () => {
  const effect = (window, moved) => {
    let run
    const page = load(appPath('profilim/randevular/page.tsx'), {
      react: { ...React, useEffect: fn => { run = fn } },
      'next/navigation': { useRouter: () => ({ replace: url => moved.push(url) }) },
      '@/components/panel/RequireAccount': { default: blank, LoginRequired: blank },
      '@/lib/mobil': {}, './AppointmentList': { default: blank },
    }, { window })
    page.default() // the redirect belongs to the page itself, so it also runs for guests
    return run()
  }
  assert.deepEqual(visit(effect, '#gecmis', '?appointmentId=5&openAt=1').moved, ['/profilim/randevular/gecmis?appointmentId=5&openAt=1'])
  for (const hash of ['', '#teklifler']) assert.deepEqual(visit(effect, hash, '?appointmentId=5').moved, [], hash)
  const later = visit(effect, '')
  later.go('#gecmis')
  assert.deepEqual(later.moved, ['/profilim/randevular/gecmis'])
  assert.equal(later.stop(), 0, 'the listener is removed')
})

test('/profilim#yasal leads to the legal list, on mount and on hashchange', () => {
  const body = /useEffect\(\(\) => \{\n(    const move = [^]*?)\n  \}, \[\]\)/.exec(read(appPath('profilim/page.tsx')))
  assert.ok(body, 'the redirect effect')
  const effect = window => new Function('window', body[1])(window)
  assert.deepEqual(visit(effect, '#yasal').moved, ['/profilim/yasal'])
  const later = visit(effect, '')
  assert.deepEqual(later.moved, [])
  later.go('#yasal')
  assert.deepEqual(later.moved, ['/profilim/yasal'])
  assert.equal(later.stop(), 0)
})

test('no link in src uses the old addresses', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const uses = walk(path.resolve('src')).filter(file => /\.tsx?$/.test(file)).flatMap(file => {
    return read(file).split('\n').filter(line => /#(gecmis|yasal)\b/.test(line)).map(line => path.basename(path.dirname(file)) + ': ' + line.trim().split(')')[0])
  })
  assert.deepEqual(uses.sort(), ["profilim: if (window.location.hash === '#yasal'", "randevular: if (window.location.hash === '#gecmis'"])
})

// ---- History view: the real list with its real effects, driven by hand (no DOM here). ----
const NOW = Date.parse('2026-12-21T10:00:00+03:00')
const row = (id, date, patch = {}) => ({
  id, serviceId: 12, serviceName: 'Servis ' + id, status: 'Tamamlandı', appointmentDate: date, timeSlot: '10:00-11:00',
  panelSlot: { date, timeSlot: '10:00-11:00' }, createdAt: date + 'T07:00:00Z', services: [], slots: [], issue: 'none', ...patch,
})
async function openList({ rows = [], owner = false, view = 'history', url = 'https://example.org/profilim/randevular/gecmis', fail = false, failRatings = false, wide = false, stubs = {} }) {
  const slots = [], effects = []
  let at = 0, inside = false, dirty = false
  const own = make => { const i = at++; return slots[i] ??= make() }
  const changed = (a, b) => !a || !b || a.some((value, i) => !Object.is(value, b[i]))
  const memo = (value, deps) => { const slot = own(() => ({})); if (changed(slot.deps, deps)) Object.assign(slot, { value, deps }); return slot.value }
  const react = {
    ...React,
    useState(initial) {
      if (!inside) return React.useState(initial)
      const slot = own(() => ({ value: typeof initial === 'function' ? initial() : initial }))
      slot.set ??= next => { const value = typeof next === 'function' ? next(slot.value) : next; if (!Object.is(value, slot.value)) { slot.value = value; dirty = true } }
      return [slot.value, slot.set]
    },
    useRef: value => inside ? own(() => ({ current: value })) : React.useRef(value),
    useCallback: (fn, deps) => inside ? memo(fn, deps) : React.useCallback(fn, deps),
    useEffect(fn, deps) { if (inside) { const slot = own(() => ({})); if (changed(slot.deps, deps)) effects.push([slot, fn]); slot.deps = deps } },
  }
  const buttons = new Map(), api = [], state = { fail, failRatings, rows }
  const capture = make => (type, props, key) => { if (type === 'button') buttons.set([props.children].flat(9).filter(part => typeof part !== 'object').join('').trim(), props); return make(type, props, key) }
  const location = new URL(url)
  const events = new EventTarget()
  const win = { addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events) }
  const { default: List } = load(appPath('profilim/randevular/AppointmentList.tsx'), {
    react, 'react/jsx-runtime': { ...jsxRuntime, jsx: capture(jsxRuntime.jsx), jsxs: capture(jsxRuntime.jsxs) },
    'next/link': { default: ({ href, children }) => React.createElement('a', { href }, children) },
    '@/components/account/AccountPage': { default: ({ title, subtitle, back = true, actions, children }) => React.createElement('main', { 'data-back': String(back) }, React.createElement('h1', null, title), subtitle, actions, children) },
    '@/lib/mobil': { token: () => 'mock', login() {}, mobileButton: 'btn', field: 'field', panel: 'panel', api: async url => {
      api.push(url)
      if (url.startsWith('/api/user/appointments')) { if (state.fail) throw Error('Bağlantı kurulamadı.'); return { data: state.rows } }
      if (url.startsWith('/api/user/ratings')) { if (state.failRatings) throw Error('Puanlar alınamadı.'); return { data: [] } }
      return { data: {} }
    } },
    '@/lib/review-checks': { ownerReviewChecks: async () => ({}), receivedRatings: async () => ({}) },
    '../teklifler/useOfferHistory': { useOfferHistory: () => ({ busy: false, message: '', hide() {} }) }, '../teklifler/OfferInfo': { default: blank },
    './RatingDialog': { default: blank }, './DamageReport': { default: blank }, './CustomerTrust': { default: blank },
    './TrustBadge': { loadTrust: async () => ({ profiles: {}, partial: false }) },
    './PaymentStatus': { PaymentRow: blank, PaymentStrip: blank, primePayments: async () => {} }, ...stubs,
  }, {
    window: win, location, document: { ...win, getElementById: () => null }, localStorage: { getItem: () => null },
    history: { replaceState: (_state, _title, next) => { location.href = new URL(next, location).href } },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    // wide: the (min-width: 1024px) query of the list matches; without it there is no matchMedia, as on the server.
    matchMedia: wide ? () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) : undefined,
    Date: class extends Date { constructor(...args) { args.length ? super(...args) : super(NOW) } static now() { return NOW } },
  })
  const session = { account: { id: 14, services: owner ? [{ id: 12, name: 'Oto', service_type: 'car_wash' }] : [], service: owner ? { id: 12, name: 'Oto', service_type: 'car_wash' } : null }, error: '', setSelected() {} }
  let html = ''
  const settle = async () => {
    for (let turn = 0; turn < 40; turn++) {
      dirty = false; at = 0; inside = true
      buttons.clear()
      // page.tsx hands the live address down as target (useSearchParams).
      const element = List({ session, view: view ?? undefined, target: { get: name => new URL(url).searchParams.get(name) } })
      inside = false
      html = renderToStaticMarkup(element)
      for (const [slot, fn] of effects.splice(0)) { slot.stop?.(); slot.stop = fn() }
      await new Promise(done => setImmediate(done))
      if (!dirty) return
    }
    throw Error('the list does not settle')
  }
  await settle()
  return { get html() { return html }, api, state, location, async press(label) { const found = [...buttons].find(([text]) => text.startsWith(label)); assert.ok(found, 'button ' + label); found[1].onClick(); await settle() } }
}
const order = (html, ...ids) => ids.map(id => html.indexOf('id="appointment-' + id + '"'))

test('history: mobile titles, no list tabs, newest first in month groups with their counts', async () => {
  const rows = [row(1, '2026-11-03'), row(2, '2026-12-05'), row(3, '2026-12-10', { status: 'İptal' }), row(4, '2027-01-09', { status: 'Onaylandı' })]
  const customer = await openList({ rows })
  assert.match(customer.html, /data-back="true"><h1>Geçmiş Randevular<\/h1>Tamamlanan işlemleriniz/)
  assert.doesNotMatch(customer.html, /Randevu durumu|>Aktif<|Randevu Al</)
  const [third, second, first, future] = order(customer.html, 3, 2, 1, 4)
  assert.ok(third > 0 && third < second && second < first, 'newest first')
  assert.equal(future, -1, 'a future visit is not history')
  assert.match(customer.html, /<h2 class="[^"]*md:col-span-full">Aralık 2026 · 2 randevu<\/h2>/)
  assert.match(customer.html, /<h2 class="[^"]*md:col-span-full">Kasım 2026 · 1 randevu<\/h2>/)
  assert.match(customer.html, /<div class="grid gap-4 md:grid-cols-2/)
  assert.match((await openList({ rows, owner: true })).html, /<h1>Servis Geçmişi<\/h1>Tamamlanan müşteri işlemleri/)
})

test('history: every service type is listed (no hidden records)', async () => {
  const { html } = await openList({ rows: [row(1, '2026-12-05', { categoryName: 'Sanayi' }), row(2, '2026-12-04')] })
  assert.ok(order(html, 1, 2).every(index => index > 0))
})

test('history: the empty state needs a successful read; a failed one shows its error and Yenile', async () => {
  const empty = /Geçmiş Randevu Yok|Servis Geçmişi Boş|Bu filtrede randevu yok|Bu bölümde randevu yok/
  const customer = await openList({})
  assert.match(customer.html, /Geçmiş Randevu Yok.*Tamamlanmış randevularınız burada görünecek\..*<a href="\/oto-yikama">Randevu Oluştur<\/a>/)
  assert.doesNotMatch(customer.html, /Bu bölümde randevu yok/)
  const owner = await openList({ owner: true })
  assert.match(owner.html, /Servis Geçmişi Boş.*Tamamlanan veya arşivlenen müşteri randevuları burada görünecek\..*Yeni kayıtlar müşterilerden/)
  assert.doesNotMatch(owner.html, /Randevu Oluştur/)
  const failed = await openList({ fail: true })
  assert.match(failed.html, /Bağlantı kurulamadı\./)
  assert.doesNotMatch(failed.html, empty)
  // The first read worked and was empty; the next one fails, then works again.
  customer.state.fail = true
  await customer.press('Yenile')
  assert.match(customer.html, /Bağlantı kurulamadı\./)
  assert.doesNotMatch(customer.html, empty)
  customer.state.fail = false
  await customer.press('Yenile')
  assert.match(customer.html, /Geçmiş Randevu Yok/)
})

test('history: an empty filter has its own text, unless the scores behind it could not be read', async () => {
  const view = await openList({ rows: [row(1, '2026-12-05')] })
  await view.press('İptal')
  assert.match(view.html, /Bu filtrede randevu yok\./)
  assert.doesNotMatch(view.html, /Geçmiş Randevu Yok/)
  const broken = await openList({ rows: [row(1, '2026-12-05')], failRatings: true })
  await broken.press('Puan bekleyen')
  assert.match(broken.html, /Puanlar alınamadı\./)
  assert.doesNotMatch(broken.html, /Bu filtrede randevu yok/)
})

test('history: ?appointmentId= of a visit outside the history only loses the query; the normal list still shows it', async () => {
  const rows = [row(1, '2026-12-05'), row(4, '2027-01-09', { status: 'Onaylandı' })]
  const past = await openList({ rows, url: 'https://example.org/profilim/randevular/gecmis?appointmentId=4&openAt=1' })
  assert.equal(past.location.search, '')
  assert.equal(order(past.html, 4)[0], -1)
  assert.ok(order(past.html, 1)[0] > 0, 'still the history')
  const list = await openList({ rows, view: null, url: 'https://example.org/profilim/randevular?appointmentId=1' })
  assert.ok(order(list.html, 1)[0] > 0, 'the normal list switches to Tümü')
})

const chips = html => [...html.match(/role="group" aria-label="Randevu durumu"[\s\S]*?<\/div>/)[0].matchAll(/aria-pressed="(true|false)"[^>]*>([^<]+)</g)]
  .map(match => [match[1], match[2]])

test('the normal list: one chip row in the mobile order, default Tümü, no tabs, title and empty state', async () => {
  const { html } = await openList({ view: null, url: 'https://example.org/profilim/randevular' })
  // P19: mobile CarWashMyAppointments.tsx:8021-8023 — customer "Randevularım" / "Oto Yıkama" whatever the stored type (was "Randevular" / "Randevularınızı buradan yönetin").
  assert.match(html, /data-back="false"><h1>Randevularım<\/h1>Oto Yıkama/)
  assert.deepEqual(chips(html), [['true', 'Tümü (0)'], ['false', 'Yaklaşan (0)'], ['false', 'Onaylı (0)'], ['false', 'Red/İptal (0)'], ['false', 'Geçmiş (0)']])
  // B24 (UI-NOTLARI): mobile CarWashMyAppointments.tsx:7942-7967 — an empty list is the icon state, not a plain line.
  assert.match(html, /Henüz Randevunuz Yok/)
  assert.doesNotMatch(html, /Geçmiş Randevu Yok|Geçmiş filtresi|>Aktif<|>Geçmiş<|Tamamlanan \(/)
  // Business: Tümü first, then the eight mobile chips; no history tab (that is the /gecmis page).
  const owner = await openList({ view: null, owner: true, url: 'https://example.org/profilim/randevular' })
  assert.match(owner.html, /data-back="false"><h1>Randevular<\/h1>İşletmenizin randevuları/)
  assert.deepEqual(chips(owner.html).map(([, label]) => label.replace(/ \(\d+\)$/, '')),
    ['Tümü', 'Aksiyon Bekleyen', 'Yanıt Bekleyen', 'Yaklaşanlar', 'Onaylanan', 'İşlemde', 'Tamamlama/Telafi', 'Tamamlanan', 'İptal/Red'])
  assert.equal(chips(owner.html)[0][0], 'true')
  assert.match(owner.html, /İşletmenizin randevuları/)
})

test('B24/B25 the normal list: the mobile empty state only after a good read; a filter without rows keeps its line; Yenile is an icon in the title row', async () => {
  const customer = await openList({ view: null, url: 'https://example.org/profilim/randevular' })
  assert.match(customer.html, /Henüz Randevunuz Yok.*Aracınızın bakımı için ilk adımı atın ve parlak bir başlangıç yapın!.*<a href="\/randevu">.*Randevu Oluştur<\/a>/)
  assert.doesNotMatch(customer.html, /Bu bölümde randevu yok/)
  const owner = await openList({ view: null, owner: true, url: 'https://example.org/profilim/randevular' })
  assert.match(owner.html, /Henüz randevu yok.*Müşterileriniz randevu aldığında burada görünür\. Fiyatlarınız ve çalışma saatleriniz tam olursa sizi daha kolay bulurlar\./)
  assert.doesNotMatch(owner.html, /Randevu Oluştur/)
  const failed = await openList({ view: null, url: 'https://example.org/profilim/randevular', fail: true })
  assert.match(failed.html, /Bağlantı kurulamadı\./)
  assert.doesNotMatch(failed.html, /Henüz Randevunuz Yok|Boş randevular/)
  const list = await openList({ rows: [row(4, '2026-12-03', { status: 'Onaylandı' })], view: null, url: 'https://example.org/profilim/randevular' })
  assert.doesNotMatch(list.html, /Henüz Randevunuz Yok/)
  await list.press('Red/İptal (0)')
  assert.match(list.html, /Bu bölümde randevu yok\./)
  // B25: Wallet.tsx:168 — the refresh is an icon beside "Randevu Al", above the chips; it is not a row of its own any more.
  const yenile = customer.html.indexOf('aria-label="Yenile"')
  assert.ok(yenile > 0 && yenile < customer.html.indexOf('aria-label="Randevu durumu"'), 'Yenile sits in the title row')
  assert.match(customer.html.slice(yenile), /^aria-label="Yenile" title="Yenile"[^>]*><svg[^>]*>[\s\S]*?<\/svg><\/button><a href="\/randevu"(?: class="[^"]*")?>Randevu Al<\/a>/)
})

test('the normal list: Tümü is every unarchived, unhidden visit; Geçmiş is completed and not a no-show', async () => {
  const rows = [
    row(1, '2026-12-05'),
    row(2, '2026-12-04', { noShowMarked: true }),
    row(3, '2026-12-03', { status: 'İptal' }),
    row(4, '2026-12-03', { status: 'Onaylandı' }),
    row(5, '2026-12-03', { archivedByUser: true }),
    row(6, '2026-12-03', { hiddenByUser: true }),
  ]
  const list = await openList({ rows, view: null, url: 'https://example.org/profilim/randevular' })
  assert.deepEqual(chips(list.html).map(([, label]) => label), ['Tümü (4)', 'Yaklaşan (1)', 'Onaylı (1)', 'Red/İptal (2)', 'Geçmiş (1)'])
  assert.deepEqual(order(list.html, 1, 2, 3, 4).every(index => index > 0), true, 'default Tümü lists 1-4')
  assert.equal(order(list.html, 5)[0], -1, 'an archived visit is not in Tümü')
  assert.equal(order(list.html, 6)[0], -1, 'a hidden visit is not in Tümü')
  for (const [label, shown] of [['Geçmiş', [1]], ['Red/İptal', [2, 3]], ['Onaylı', [4]], ['Yaklaşan', [4]]]) {
    await list.press(label)
    assert.equal(chips(list.html).find(([, text]) => text.startsWith(label))[0], 'true', label + ' is pressed')
    for (const id of [1, 2, 3, 4]) assert.equal(order(list.html, id)[0] > 0, shown.includes(id), label + ' shows ' + id)
  }
  // The old Geçmiş-tab actions stay on the card in any filter.
  await list.press('Tümü (4)')
  assert.match(list.html, /Not Ekle/, 'a finished visit keeps its note')
  assert.match(list.html, /Arşivle/, 'and its archive button')
  assert.doesNotMatch(list.html, /Geçmişten kaldır/, 'hiding belongs to the history page only')
})

// Görsel 2: from lg the list row and the chosen visit show the status as the coloured pill of the history page (lib/fisKarti.ts); below lg the
// card keeps its plain word.
test('görsel 2: the desktop list and the chosen visit draw the status as a pill in the tone of the status; below lg nothing changes', async () => {
  const lib = load(srcFile('src/lib/fisKarti.ts'), {})
  const rows = [row(1, '2026-12-05'), row(2, '2026-12-04', { status: 'İptal' }), row(3, '2026-12-28', { status: 'Onaylandı' }), row(4, '2026-12-03', { status: 'Reddedildi' })]
  const url = 'https://example.org/profilim/randevular'
  const { html } = await openList({ rows, view: null, url, wide: true })
  const pill = (status, label) => {
    const tone = lib.durumRengi(status)
    return new RegExp('<span title="' + label + '" class="inline-flex shrink-0 items-center rounded-full px-2\\.5 py-1 text-xs font-semibold '
      + lib.DURUM_YAZI[tone].join(' ').replace(/[[\]]/g, '\\$&') + '" style="background-color:' + tone + '17"><span>' + label + '</span></span>', 'g')
  }
  const list = html.slice(html.indexOf('aria-label="Randevu listesi"'), html.indexOf('aria-label="Seçili randevu"'))
  for (const [status, label] of [['Tamamlandı', 'TAMAMLANDI'], ['İptal', 'İPTAL EDİLDİ'], ['Onaylandı', 'ONAYLANDI'], ['Reddedildi', 'REDDEDİLDİ']])
    assert.equal((list.match(pill(status, label)) || []).length, 1, label + ' in its own tone')
  assert.notEqual(lib.durumRengi('Onaylandı'), lib.durumRengi('İptal'))
  const detail = html.slice(html.indexOf('aria-label="Seçili randevu"'))
  assert.equal((detail.match(/<span title="[^"]+" class="inline-flex shrink-0/g) || []).length, 1, 'one pill on the chosen visit')
  assert.doesNotMatch(html, /<b class="shrink-0 text-brand/, 'no yellow status word from lg')
  // A delivery sentence is no status: the fallback tone, in capitals.
  const review = await openList({ rows: [row(5, '2026-12-28', { status: 'Onaylandı', review: true })], view: null, url, wide: true })
  assert.match(review.html, new RegExp('class="[^"]*font-semibold uppercase [^"]*" style="background-color:' + lib.DURUM_RENK_YEDEK + '17"><span>Teslim durumu inceleniyor</span>'))
  // A request nobody answered yet must not look approved: no icon, for the business and for the customer.
  for (const [owner, label] of [[true, 'YENİ TALEP'], [false, 'TALEP ALINDI']]) {
    const waiting = await openList({ rows: [row(6, '2026-12-28', { status: 'Beklemede' })], owner, view: null, url, wide: true })
    assert.equal((waiting.html.match(pill('Beklemede', label)) || []).length, 2, label + ': on the row and on the chosen visit, words only')
  }
  const phone = await openList({ rows, view: null, url })
  assert.equal((phone.html.match(/<b class="shrink-0 text-brand-900 dark:text-brand-400">/g) || []).length, 4, 'below lg the card keeps its word')
  assert.doesNotMatch(phone.html, /<span title="/)
})

test('legal routes: the seven slugs, public canonical, links stay in the panel', async () => {
  const file = appPath('profilim/yasal/[slug]/page.tsx')
  const page = load(file, { '@/components/legal/LegalDocument': { default: blank }, 'next/navigation': { notFound: () => { throw Error('404') } } })
  const { LEGAL_DOCUMENTS } = load(srcFile('src/lib/profileMenu'), {})
  assert.deepEqual(page.generateStaticParams(), LEGAL_DOCUMENTS.map(({ slug }) => ({ slug })))
  assert.equal(page.dynamicParams, false)
  assert.equal(page.revalidate, 300)
  for (const doc of LEGAL_DOCUMENTS) {
    const params = Promise.resolve({ slug: doc.slug })
    assert.deepEqual(await page.generateMetadata({ params }), { title: doc.title, alternates: { canonical: 'https://tamirhanem.com' + doc.href } })
    const { props } = await page.default({ params })
    assert.equal(props.slug, doc.slug)
    assert.equal(props.panel, true)
  }
  await assert.rejects(page.default({ params: Promise.resolve({ slug: 'cerez-politikasi' }) }), /404/)
  const list = load(appPath('profilim/yasal/page.tsx'), {
    'next/link': { default: ({ href, children }) => React.createElement('a', { href }, children) },
    '@/components/account/AccountPage': { default: ({ title, subtitle, children }) => React.createElement('main', null, title, '|', subtitle, children) },
    '@/lib/mobil': { panel: 'panel' },
  })
  const html = renderToStaticMarkup(React.createElement(list.default))
  assert.match(html, /^<main>Yasal Dokümanlar\|Sözleşme ve politika metinleri/)
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]), LEGAL_DOCUMENTS.map(({ slug }) => '/profilim/yasal/' + slug))
  assert.ok(html.indexOf('Yasal Dokümanlar Merkezi') < html.indexOf('<ul') && html.indexOf('</ul>') < html.indexOf('İletişim ve Hak Kullanımı'), 'phone order: info, list, contact')
  // E20: before the API answers each row shows the bundled version and date, as on mobile.
  assert.equal([...html.matchAll(/Sürüm v\d\.\d • \d{4}-\d{2}-\d{2}/g)].length, LEGAL_DOCUMENTS.length)
})
