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
  // A button's text with the text of its elements (a chip keeps its "(n)" in a span); an icon and a missing part add none.
  const words = part => [part].flat(9).map(piece => piece?.props ? words(piece.props.children) : typeof piece === 'string' || typeof piece === 'number' ? piece : '').join('')
  const capture = make => (type, props, key) => { if (type === 'button') buttons.set(words(props.children).trim(), props); return make(type, props, key) }
  const location = new URL(url)
  const events = new EventTarget()
  const win = { addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events) }
  const { default: List } = load(appPath('profilim/randevular/AppointmentList.tsx'), {
    react, 'react/jsx-runtime': { ...jsxRuntime, jsx: capture(jsxRuntime.jsx), jsxs: capture(jsxRuntime.jsxs) },
    'next/link': { default: ({ href, children, ...props }) => React.createElement('a', { href, ...(props.title && props) }, children) },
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

// A chip carries the icon of the mobile filter (CarWashMyAppointments.tsx 6575) before its word: the svg is skipped.
// Its text is the word and "(n)"; the phone badge is drawn from data-n and adds no text.
const chips = html => [...html.match(/role="group" aria-label="Randevu durumu"[\s\S]*?<\/div>/)[0].matchAll(/aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)]
  .map(match => [match[1], match[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, '')])

test('the normal list: one chip row in the mobile order, default Tümü, no tabs, title and empty state', async () => {
  const { html } = await openList({ view: null, url: 'https://example.org/profilim/randevular' })
  // P19: mobile CarWashMyAppointments.tsx:8021-8023 — customer "Randevularım" / "Oto Yıkama" whatever the stored type (was "Randevular" / "Randevularınızı buradan yönetin").
  assert.match(html, /data-back="false"><h1>Randevularım<\/h1>Oto Yıkama/)
  assert.deepEqual(chips(html), [['true', 'Tümü (0)'], ['false', 'Yaklaşan (0)'], ['false', 'Onaylı (0)'], ['false', 'Red/İptal (0)'], ['false', 'Geçmiş (0)']])
  // B24 (UI-NOTLARI): mobile CarWashMyAppointments.tsx:7942-7967 — an empty list is the icon state, not a plain line.
  assert.match(html, /Henüz Randevunuz Yok/)
  assert.doesNotMatch(html, /Geçmiş Randevu Yok|Geçmiş filtresi|>Aktif<|>Geçmiş<\/|Tamamlanan \(/)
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
  assert.match(customer.html.slice(yenile), /^aria-label="Yenile" title="Yenile" class="hidden lg:inline-flex[^"]*"[^>]*><svg[^>]*>[\s\S]*?<\/svg><\/button><a href="\/randevu">Randevu Al<\/a><a href="\/randevu" aria-label="Randevu Oluştur" title="Randevu Oluştur" class="[^"]*lg:hidden"><span[^>]*><svg[\s\S]*?<\/svg><\/span><span[^>]*>Randevu Oluştur<\/span><\/a>/)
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
  // Below lg the card is the phone card (RandevuKarti): its badge is the tinted pill of the status tone, with the same words.
  assert.equal((phone.html.match(/<b class="ml-auto inline-flex items-center gap-\[7px\] rounded-\[10px\] border px-2\.5 py-\[5px\] text-\[10\.5px\] font-extrabold [^"]*"><i aria-hidden="true" class="size-1\.5 shrink-0 rounded-full bg-\[color:var\(--ton\)\]"><\/i>[^<]+<\/b>/g) || []).length, 4, 'below lg the card keeps its word')
  assert.doesNotMatch(phone.html, /<b class="shrink-0 text-brand-900/, 'no desktop status word below lg')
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
    '@/lib/utils': { cn: (...parts) => parts.flat().filter(Boolean).join(' ') },
    // The page draws the app's icons; the links and their texts are what this test reads. A Proxy stub is not enough
    // here: a string stand-in is rendered as a host tag and its props become attributes.
    '@/components/icons/mobil': new Proxy({}, { get: (_, name) => (props) => React.createElement('svg', { 'data-icon': String(name) }, props.children) }),
  })
  const html = renderToStaticMarkup(React.createElement(list.default))
  assert.match(html, /^<main>Yasal Dokümanlar\|Sözleşme ve politika metinleri/)
  // IconCredit names the three icon sets the page draws (CC BY 4.0, Apache 2.0, MIT): three more links after the documents.
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]), [
    ...LEGAL_DOCUMENTS.map(({ slug }) => '/profilim/yasal/' + slug),
    'https://creativecommons.org/licenses/by/4.0/',
    'https://www.apache.org/licenses/LICENSE-2.0',
    'https://github.com/ionic-team/ionicons/blob/main/LICENSE',
  ])
  assert.ok(html.indexOf('Yasal Dokümanlar Merkezi') < html.indexOf('<ul') && html.indexOf('</ul>') < html.indexOf('İletişim ve Hak Kullanımı'), 'phone order: info, list, contact')
  // E20: before the API answers each row shows the bundled version and date, as on mobile.
  assert.equal([...html.matchAll(/Sürüm v\d\.\d • \d{4}-\d{2}-\d{2}/g)].length, LEGAL_DOCUMENTS.length)
})

// Görsel 3: from lg a finished visit has its rating first, outlined secondary buttons, and "Arşivle" / "Geçmişten kaldır" in the "⋯" menu.
test('görsel 3: the actions of a finished visit from lg, and the same buttons as before below lg', async () => {
  const url = 'https://example.org/profilim/randevular'
  const at = (html, ...parts) => parts.map(part => html.indexOf(part))
  const inOrder = list => list.every((value, i) => value >= 0 && (!i || value > list[i - 1]))
  const seen = { './RatingDialog': { default: ({ kutu }) => React.createElement('i', null, 'PUAN ' + kutu) } }
  const actionsOf = html => html.slice(html.indexOf('id="appointment-1"'))
  for (const [view, address] of [[null, url], ['history', url + '/gecmis']]) {
    const rows = [row(1, '2026-12-05', { status: view ? 'İptal' : 'Tamamlandı' })]
    const phone = actionsOf((await openList({ rows, view, url: address, stubs: seen })).html)
    assert.ok(inOrder(at(phone, ...(view ? [] : ['>Sorun Bildir<']), '>Arşivle</button>', ...(view ? ['>Geçmişten kaldır</button>'] : []), '>Not Ekle<', ...(view ? [] : ['PUAN undefined']), 'Yeniden Al</a>')), 'below lg the old order: ' + view)
    assert.doesNotMatch(phone, /Diğer işlemler/)
    const desk = actionsOf((await openList({ rows, view, url: address, wide: true, stubs: seen })).html)
    assert.ok(inOrder(at(desk, ...(view ? [] : ['PUAN undefined']), 'Yeniden Al</a>', '>Not Ekle<', ...(view ? [] : ['>Sorun Bildir<']), 'aria-label="Diğer işlemler"')), 'from lg the new order: ' + view)
    assert.doesNotMatch(desk, /Arşivle|Geçmişten kaldır/, 'the closed menu keeps nothing hidden in the page')
    assert.match(desk, /<button type="button" aria-label="Diğer işlemler" title="Diğer işlemler" aria-haspopup="menu" aria-expanded="false"/)
    // The form buttons only gained lg classes; below lg the summary is a card button (OZET, blue tone) with the app's document icon.
    for (const html of [phone, desk]) assert.match(html, /<details class="group lg:min-w-0 lg:open:basis-full max-lg:[^"]*"><summary class="simge cursor-pointer p-3 lg:flex lg:min-h-11 [^"]*">(?:<svg[\s\S]*?<\/svg>)(?:Not Ekle|Notu Düzenle)<\/summary>/)
  }
  // The business: rating, then the menu beside it. An unfinished visit keeps its buttons and has no menu.
  const owner = actionsOf((await openList({ rows: [row(1, '2026-12-05')], owner: true, url: url + '/gecmis', wide: true, stubs: seen })).html)
  assert.ok(inOrder(at(owner, 'PUAN min-w-0 flex-1 basis-56', 'aria-label="Diğer işlemler"')))
  const pending = { rows: [row(1, '2026-12-28', { status: 'Beklemede' })], owner: true, view: null, url }
  // The two buttons carry the app's action icon before their word below lg (aksiyonGorunumu); the classes are compared.
  const buttons = html => [...actionsOf(html).matchAll(/<button[^>]*class="([^"]*)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?(Onayla|Reddet)</g)].map(found => found.slice(1))
  const [small, large] = [buttons((await openList(pending)).html), buttons((await openList({ ...pending, wide: true })).html)]
  assert.equal(small.length, 2)
  assert.deepEqual(large, small, 'Onayla and Reddet: same order, same colours')
  assert.doesNotMatch((await openList({ ...pending, wide: true })).html, /Diğer işlemler/)
})

test('görsel 3: the "⋯" menu: focus, arrows, Escape, Tab, a press elsewhere, and the action starts with the focus on the button', async () => {
  const { createRenderer } = require('./_render.cjs')
  const doc = Object.assign(new EventTarget(), { activeElement: null })
  const r = createRenderer({ globals: { document: doc } })
  const { default: CardMenu } = r.load(appPath('profilim/randevular/CardMenu.tsx'))
  const log = []
  const picks = ['Arşivle', 'Geçmişten kaldır'].map(text => ({ text, onPick: () => log.push(text + ' @' + doc.activeElement.name) }))
  const node = name => ({ name, focus() { doc.activeElement = this } })
  const trigger = node('⋯'), entries = [node('0'), node('1')]
  const box = { querySelectorAll: () => entries, contains: target => target === trigger || entries.includes(target) }
  const menu = () => r.find(item => item.props.role === 'menu').length
  const button = () => r.find(item => item.props['aria-haspopup'] === 'menu')[0]
  const wire = () => { button().props.ref.current = trigger; r.find(item => item.type === 'div' && item.props.onKeyDown)[0].props.ref.current = box }
  const key = async name => {
    const event = { key: name, prevented: false, stopped: false, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true } }
    r.find(item => item.type === 'div' && item.props.onKeyDown)[0].props.onKeyDown(event); await r.settle(); return event
  }
  const open = async () => { button().props.onClick(); await r.settle(); assert.equal(menu(), 1) }
  r.set(React.createElement(CardMenu, { items: picks, disabled: false })); await r.settle(); wire()
  assert.equal(button().props['aria-expanded'], false)
  await open()
  assert.equal(button().props['aria-expanded'], true)
  assert.equal(doc.activeElement.name, '0', 'the first entry takes the focus')
  for (const [name, want] of [['ArrowDown', '1'], ['ArrowDown', '0'], ['ArrowUp', '1'], ['Home', '0'], ['End', '1']]) { await key(name); assert.equal(doc.activeElement.name, want, name) }
  const escape = await key('Escape')
  assert.deepEqual([escape.prevented, escape.stopped, menu(), doc.activeElement.name], [true, true, 0, '⋯'])
  assert.equal((await key('Escape')).prevented, false, 'closed: Escape is not its key')
  await open()
  const tab = await key('Tab')
  assert.deepEqual([tab.prevented, menu(), doc.activeElement.name], [false, 0, '⋯'])
  await open()
  doc.dispatchEvent(new Event('pointerdown')); await r.settle()
  assert.equal(menu(), 0, 'a press elsewhere closes it')
  await open()
  r.press('Geçmişten kaldır'); await r.settle()
  assert.deepEqual([log, menu()], [['Geçmişten kaldır @⋯'], 0])
  r.set(React.createElement(CardMenu, { items: picks, disabled: true, pending: true })); await r.settle()
  assert.deepEqual([button().props.disabled, button().props['aria-busy']], [true, true])
  r.set(React.createElement(CardMenu, { items: [], disabled: false })); await r.settle()
  assert.equal(r.text(), ''); assert.equal(r.find(item => item.type === 'button').length, 0, 'no empty menu')
})

test('görsel 3: a cancelled visit with a free rebooking keeps one filled button from lg: the refund and the other business are outlined', async () => {
  const url = 'https://example.org/profilim/randevular'
  const deadline = Date.parse('2099-01-01T00:00:00Z')
  const base = row(1, '2026-12-05', { status: 'Reddedildi', refund: 'eligible', refundOption: { method: 'wallet', until: null } })
  const stubs = { 'next/link': { default: ({ href, className, children }) => React.createElement('a', { href, className }, children) } }
  const outlined = async (patch, wide) => {
    const { html } = await openList({ rows: [{ ...base, ...patch }], view: null, url, wide, stubs })
    const card = html.slice(html.indexOf('id="appointment-1"'))
    // A card button carries the app's icon before its word below lg; the class, not the icon, tells the filled button from the outlined one.
    return Object.fromEntries([...card.matchAll(/<(?:a|button)\b[^>]*class="([^"]*)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?(Cüzdana iade talebi|Ücretsiz Yeniden Randevu Al|Başka Servisten Al)</g)]
      .map(([, look, text]) => [text, look.includes('lg:!bg-transparent')]))
  }
  for (const wide of [false, true]) {
    assert.deepEqual(await outlined({ telafi: { deadline, all: true, amount: 350, source: 'telafi_red' } }, wide),
      { 'Cüzdana iade talebi': true, 'Ücretsiz Yeniden Randevu Al': false, 'Başka Servisten Al': true })
    assert.deepEqual(await outlined({ telafi: { deadline, all: true, amount: 350, source: 'servis_iptal' } }, wide),
      { 'Cüzdana iade talebi': true, 'Ücretsiz Yeniden Randevu Al': false })
    // Without the right (none, or its time is over) the refund is the filled button.
    for (const telafi of [null, { deadline: 1, all: true, amount: 350, source: 'servis_iptal' }])
      assert.deepEqual(await outlined({ telafi }, wide), { 'Cüzdana iade talebi': false })
  }
})
