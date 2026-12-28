// P07: /isletmem/<section> pages on one provider, the old ?bolum=/#hash addresses and the saved bodies.
// The real pages run with their effects in scripts/_render.cjs. The cases of single screens are in business-settings-screens,
// business-panel-screens and business-lists-screens. Run: node --test scripts/business-routes.test.cjs
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const React = require('react')
const h = React.createElement
const W = path.dirname(appPath('isletmem/page.tsx'))
const copy = value => value === undefined ? undefined : structuredClone(value)

const DAY = { open: '09:00:00', close: '18:00:00', closed: false }
const WEEK = Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => [day, day === 'sunday' ? { open: null, close: null, closed: true } : DAY]))
const record = (id, patch = {}) => ({
  id, name: 'Oto ' + id, service_type: 'car_wash', location: 'Kadıköy', phone: '905321234567', latitude: 40.98, longitude: 29.02,
  available: true, is_open_24_7: false, working_hours: copy(WEEK), categories: [{ id: 3 }], has_wifi: true,
  car_wash_pricing: { dis_yikama: { otomobil: { price: 200, duration: 30, active: true } }, ic_yikama: { suv: { price: 300, duration: 40, active: true } } },
  ProfilePicture: { id: 70, url: '/kapak.webp' }, gallery: [{ id: 71, url: '/a.webp' }, { id: 72, url: '/b.webp' }], ...patch,
})
const campaign = (patch = {}) => ({
  id: 5, service: { id: 12 }, title: 'ESKİ KAMPANYA', is_active: true, description: 'Açıklama', terms_conditions: '', discount_type: 'percentage', discount_value: 10,
  start_date: '2026-12-01T00:00:00.000Z', end_date: '2099-12-20T00:00:00.000Z', applicable_car_wash_services: ['dis_yikama'], campaign_type: 'first_wash', story_background_key: 'bg_4', ...patch,
})

/**
  One browser tab: address, session, server and the business layout around the page of the address.
  For a screen test: stubs adds modules, null loads the real one; answer(call) and fetch(target, options) reply first, undefined
  leaves it to the server here; pages(renderer) gives components for addresses below /isletmem.
*/
async function open(url, { services = [12], records = {}, campaigns = [], confirm = () => true, strict = false, stubs: extra = {}, answer, fetch: reply, pages } = {}) {
  const calls = [], moves = [], asked = [], locks = [], signals = []
  const db = { services: Object.fromEntries(services.map(id => [id, record(id, records[id])])), campaigns: copy(campaigns), blocks: [], staff: [{ id: 8, name: 'Ali' }], fail: null, uploads: 500 }
  const tab = { pages: [new URL(url, 'https://example.org')], at: 0 }
  const nav = { get url() { return tab.pages[tab.at] } }
  const list = services.map(id => ({ id, name: 'Oto ' + id, service_type: db.services[id].service_type }))
  let account = { id: 14, services: list, service: list[0] }
  async function api(target, method = 'GET', body, jwt, signal) {
    calls.push({ target, method, body: copy(body) })
    signals.push([target, signal])
    const call = method + ' ' + target
    // Like fetch: a held request ends with the signal's reason when the signal aborts.
    const aborted = new Promise((_, fail) => signal?.addEventListener('abort', () => fail(signal.reason)))
    aborted.catch(() => {})
    for (const lock of locks) if (lock.test.test(call)) await Promise.race([lock.wait, aborted])
    if (db.fail?.test(call)) throw Error('Sunucu hatası')
    const given = await answer?.({ target, method, body, db })
    if (given !== undefined) return copy(given)
    const [name, query] = target.split('?')
    const id = Number(name.split('/')[1])
    if (name.startsWith('services/')) {
      // Like Strapi: relations and media are sent as ids and read back as objects.
      const filled = value => Array.isArray(value) ? value.map(filled) : typeof value === 'number' ? { id: value, url: '/' + value + '.webp' } : value
      if (method === 'PUT') for (const [key, value] of Object.entries(copy(body.data))) db.services[id][key] = /^(categories|gallery|ProfilePicture)$/.test(key) ? filled(value) : value
      return copy({ data: { id, attributes: db.services[id] } })
    }
    if (name.startsWith('business-campaigns/')) return copy({ data: db.campaigns })
    if (name.startsWith('saat-kapatmalari') && method === 'GET') return { data: copy(db.blocks), query }
    if (name === 'technicians') return { data: copy(db.staff) }
    if (name.startsWith('business-')) return { data: [] }
    return { data: method === 'GET' ? [] : {} }
  }
  const router = {
    push(next) { moves.push(['push', next]); tab.pages.splice(tab.at + 1, Infinity, new URL(next, nav.url)); tab.at++; draw() },
    replace(next) { moves.push(['replace', next]); tab.pages[tab.at] = new URL(next, nav.url); draw() },
    back() { moves.push(['back']); if (tab.at) { tab.at--; draw() } },
  }
  const session = { get account() { return account }, setSelected(id) { account = { ...account, service: list.find(s => s.id === id) }; r.touch() } }
  const box = name => props => h('x-' + name, props)
  // The pages' icons are the mobile set; the real index compiles 500+ icon files on every tab. A stand-in changes no behaviour.
  const icons = new Proxy({}, { get: (_, key) => 'svg-' + String(key) })
  const stubs = {
    'next/navigation': { usePathname: () => nav.url.pathname, useRouter: () => router, useSearchParams: () => nav.url.searchParams },
    'next/image': { default: ({ src, alt }) => h('img', { src, alt }) },
    'next/link': { default: ({ href, children, className }) => h('a', { href, className }, children) },
    '@/components/icons': icons, '@/components/icons/mobil': icons,
    '@/lib/mobil': { api, token: () => 'mock', field: 'field', panel: 'panel', mobileButton: 'btn', login() {}, useAccount: () => ({ account, error: '', checking: false, setSelected: session.setSelected, retryAccount() {} }), useRole: () => ({ role: 'owner', serviceId: account.service.id, checking: false }) },
    // The bell of the panel title reads the unread count; the real store keeps a 60 s interval (E39-01b replaces it).
    '@/lib/notification-badge': { useUnreadCount: () => 0, refreshBadge() {} },
    // The bell opens the home page's notification panel; its CSS module is not loaded here (E39-01b checks the hand-off).
    '@/components/layout/NotificationPanel': { default: box('notifications') },
    './PanelDashboard': { default: box('dashboard') }, './PanelSetup': { default: box('setup') }, './PanelExtras': { PanelExtras: box('extras'), SetupComplete: box('complete') },
    '../ServiceDiscounts': { default: box('service-discounts') }, '../EarningsPending': { default: box('pending') }, '../BusinessRecords': { default: box('records') },
  }
  for (const [name, module] of Object.entries(extra)) if (module) stubs[name] = module; else delete stubs[name]
  // Only what the focus code asks for.
  const blank = { focus() {} }
  const document = { body: blank, activeElement: blank, addEventListener() {}, removeEventListener() {}, querySelector: () => null }
  class FakeFile { constructor(name, size = 1) { this.name = name; this.size = size } }
  const r = createRenderer({
    stubs, strict,
    globals: {
      history: { get length() { return tab.pages.length } },
      get FormData() { return r.FormData }, File: FakeFile, structuredClone,
      // AbortSignal.timeout on the test's clock, so a test can let a time limit pass.
      AbortSignal: { any: list => AbortSignal.any(list), timeout: ms => { const stop = new AbortController(); setTimeout(() => stop.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms)?.unref?.(); return stop.signal } },
      requestAnimationFrame: run => { run(); return 0 },
      window: { get location() { return nav.url }, addEventListener() {}, removeEventListener() {} }, document, navigator: { geolocation: { getCurrentPosition: done => done({ coords: { latitude: 41.5, longitude: 28.5 } }) } },
      confirm: question => { asked.push(question); return confirm(question) },
      fetch: async (target, options) => {
        const given = await reply?.(target, options)
        if (given !== undefined) return given
        if (target === '/api/categories') return { ok: true, json: async () => ({ data: [{ id: 3, name: 'Oto Yıkama', category_type: 'car_wash' }, { id: 4, name: 'Detay', category_type: 'car_wash' }] }) }
        if (target.startsWith('/api/geocode')) return { ok: true, json: async () => ({ latitude: 39.9, longitude: 32.8 }) }
        calls.push({ target, method: options.method })
        for (const lock of locks) if (lock.test.test('POST ' + target)) await lock.wait
        return { ok: true, json: async () => [{ id: ++db.uploads }] }
      },
    },
  })
  const Layout = r.load(path.join(W, 'layout.tsx')).default
  const own = pages?.(r) ?? {}
  function draw() {
    const rel = nav.url.pathname.replace(/^\/isletmem\/?/, '')
    const edit = /^indirimler\/(\d+)$/.exec(rel)
    let element = null
    if (own[rel]) element = h(own[rel])
    else if (edit) element = h(r.load(path.join(W, 'indirimler/CampaignEditor.tsx')).default, { campaignId: Number(edit[1]) })
    else if (nav.url.pathname.startsWith('/isletmem') && fs.existsSync(path.join(W, rel, 'page.tsx'))) element = h(r.load(path.join(W, rel, 'page.tsx')).default)
    // The layout is unmounted outside /isletmem.
    r.set(!nav.url.pathname.startsWith('/isletmem') ? null : h(Layout, null, h(React.Fragment, { key: nav.url.pathname }, element)))
  }
  draw()
  await r.settle()
  return {
    r, db, calls, moves, asked, document, File: FakeFile, session, api,
    get address() { return nav.url.pathname + nav.url.search },
    get writes() { return calls.filter(call => call.method !== 'GET' && !call.target.includes('story-upload')).map(({ target, method, body }) => [method, target, body]) },
    reads: name => calls.filter(call => call.method === 'GET' && call.target.startsWith(name)).length,
    /** The signal the last request to name was sent with. */
    signal: name => signals.filter(([target]) => target.startsWith(name)).at(-1)?.[1],
    status: () => r.text(r.find(node => node.props.role === 'status')[0]),
    hold(test) { let free; locks.push({ test, wait: new Promise(done => { free = done }) }); return async () => { locks.length = 0; free(); await r.settle() } },
    async back() { r.find(node => node.props['aria-label'] === 'Geri')[0].props.onClick(); await r.settle() },
    async go(next) { router.push(next); await r.settle() },
    async do(...steps) { for (const step of steps) { await step(); await r.settle() } },
  }
}
const body = (id, data) => ['PUT', 'services/' + id, { data }]
const SECTIONS = ['kazanc', 'servis-bilgileri', 'fiyatlar', 'imkanlar', 'calisma-saatleri', 'kapali-saatler', 'personel', 'yorumlar', 'indirimler', 'indirimler/yeni', 'indirimler/5']

/** One page of the frame: owner styling, one title, open sections, Geri except on the two tab roots. */
async function checkFrame(rel, title, subtitle) {
  const { r } = await open('/isletmem/' + rel, { campaigns: [campaign()] })
  const heads = r.find(node => node.type === 'h1')
  assert.deepEqual(heads.map(node => r.text(node)), [title], rel)
  assert.ok(heads[0].parents.some(node => 'data-owner-panel' in node.props), rel)
  if (subtitle) assert.ok(r.find(node => node.type === 'p' && r.text(node) === subtitle).length, rel + ' ' + subtitle)
  assert.equal(r.find(node => node.type === 'details').length, 0, rel)
  // A titled page draws the app's bar Geri on the phone (PanelPage PHONE_BAR), so a tab root has one too; a sub page
  // adds its page arrow from lg: two. The home ('' , its own header) has none.
  assert.equal(r.find(node => node.props['aria-label'] === 'Geri').length, rel === '' ? 0 : rel === 'kazanc' ? 1 : 2, rel)
  assert.equal(r.find(node => node.type === 'h2').some(node => r.text(node) === title), false, rel + ': the title is not repeated')
}
module.exports = { open, checkFrame, record, campaign, body, W, WEEK }
// The screen tests of the packages load this file for the helpers above only.
if (require.main !== module) return

// ---- Old addresses ----
for (const [old, next] of [
  ['/isletmem?bolum=panel', '/isletmem'],
  ['/isletmem?bolum=bilinmeyen', '/isletmem'],
  ['/isletmem?bolum=', '/isletmem'],
  ['/isletmem?bolum=kazanc', '/isletmem/kazanc'],
  ['/isletmem?bolum=ayarlar#bilgiler', '/isletmem/servis-bilgileri'],
  ['/isletmem?bolum=ayarlar#fiyatlar', '/isletmem/fiyatlar'],
  ['/isletmem?bolum=ayarlar#imkanlar', '/isletmem/imkanlar'],
  ['/isletmem?bolum=ayarlar#saatler', '/isletmem/calisma-saatleri'],
  ['/isletmem?bolum=ayarlar#kapali', '/isletmem/kapali-saatler'],
  ['/isletmem?bolum=ayarlar#personel', '/isletmem/personel'],
  ['/isletmem?bolum=ayarlar#indirimler', '/isletmem/indirimler'],
  ['/isletmem?bolum=ayarlar#yorumlar', '/isletmem/yorumlar'],
  ['/isletmem?bolum=ayarlar', '/profilim'],
  ['/isletmem?bolum=ayarlar#baska', '/profilim'],
  ['/isletmem?bolum=ayarlar#constructor', '/profilim'],
  ['/isletmem?appointmentId=9&bolum=ayarlar&x=1#fiyatlar', '/isletmem/fiyatlar?appointmentId=9&x=1'],
  ['/isletmem?bolum=kazanc&appointmentId=9', '/isletmem/kazanc?appointmentId=9'],
]) test('old address ' + old + ' → ' + next, async () => {
  const w = await open(old)
  assert.deepEqual(w.moves, [['replace', next]], 'one replace, so Geri does not come back here')
})

test('an old address starts no panel request; the plain address opens the panel and is not moved', async () => {
  const old = await open('/isletmem?bolum=ayarlar#fiyatlar')
  assert.equal(old.address, '/isletmem/fiyatlar')
  assert.equal(old.reads('/api/user/appointments') + old.reads('business-settlements') + old.reads('questions'), 0, 'the panel body never mounted')
  const plain = await open('/isletmem?appointmentId=9')
  assert.deepEqual(plain.moves, [])
  assert.equal(plain.r.find(node => node.type === 'x-dashboard').length, 1)
})

test('src has no old section address; only the table reads the parameter', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const files = walk(path.resolve('src')).filter(file => /\.(tsx?|css)$/.test(file))
  assert.deepEqual(files.filter(file => /[?&]bolum\b/.test(read(file))), [])
  assert.deepEqual(files.filter(file => /get\('bolum'\)/.test(read(file))), [path.join(W, 'page.tsx')])
  assert.equal(fs.existsSync(path.join(W, 'Settings.tsx')), false)
  assert.doesNotMatch(read(path.resolve('next.config.js')), /isletmem/)
})

// ---- Pages ----
test('business selector: on every page with more than one business, never with one', async () => {
  for (const rel of ['', ...SECTIONS]) {
    const seen = async services => (await open('/isletmem/' + rel, { services, campaigns: [campaign()] })).r.find(node => node.props['aria-label'] === 'İşletme seç').length
    assert.deepEqual([await seen([12, 13]), await seen([12])], [1, 0], rel)
  }
})

// ---- Result windows, for every screen that asks for one ----
const DONE = { title: 'Durduruldu', message: 'İndirim durduruldu.', tone: 'warning' }
/** A screen with one button: it saves with the given options. */
async function screen(options, more) {
  const w = await open('/isletmem/imkanlar', { ...more, pages: r => {
    const { BusinessPage, useBusiness, useRouteData } = r.load(path.join(W, 'BusinessProvider.tsx'))
    const lists = (id, live, service) => [service.then(() => r.read?.())]
    const Screen = () => {
      const { save, say, busy, notice } = useBusiness()
      useRouteData(lists)
      return h(BusinessPage, { title: 'Deneme' },
        h('button', { disabled: busy, onClick: () => save('services/12', 'PUT', { data: { has_tv: true } }, options) }, 'Gönder'),
        h('button', { onClick: () => say({ title: 'Uyarı', message: 'Eksik alan' }) }, 'Uyar'), h('output', null, notice))
    }
    return { imkanlar: Screen }
  } })
  w.alert = () => w.r.find(node => node.props.role === 'alertdialog').map(node => {
    const part = type => w.r.text(node.children.find(child => child.type === type))
    return [part('h2'), part('p'), w.r.find(n => 'data-tone' in n.props)[0]?.props['data-tone']]
  })[0]
  return w
}

test('done as an object opens a window after the lists are read; Tamam closes it and the status line stays empty', async () => {
  for (const done of [DONE, () => DONE]) {
    const w = await screen({ done })
    const free = w.hold(/^GET services/)
    await w.do(() => w.r.press('Gönder'))
    assert.deepEqual([w.alert(), w.status()], [undefined, 'Kaydediliyor…'])
    await free()
    assert.deepEqual([w.alert(), w.status()], [['Durduruldu', 'İndirim durduruldu.', 'warning'], ''])
    await w.do(() => w.r.press('Tamam'))
    assert.deepEqual([w.alert(), w.status(), w.writes.length], [undefined, '', 1])
  }
  const plain = await screen({ done: 'Durduruldu.' })
  await plain.do(() => plain.r.press('Gönder'))
  assert.deepEqual([plain.alert(), plain.status()], [undefined, 'Durduruldu.'], 'a text stays a status line')
})

test('errorTitle opens the server message in a window; without it the message stays in the status line', async () => {
  const w = await screen({ done: DONE, errorTitle: 'Hata' })
  w.db.fail = /^PUT/
  await w.do(() => w.r.press('Gönder'))
  assert.deepEqual([w.alert(), w.status()], [['Hata', 'Sunucu hatası', 'error'], ''])
  const plain = await screen({ done: DONE })
  plain.db.fail = /^PUT/
  await plain.do(() => plain.r.press('Gönder'))
  assert.deepEqual([plain.alert(), plain.status()], [undefined, 'Sunucu hatası'])
})

test('a failed read after the save is added to the text of the window', async () => {
  const record = await screen({ done: DONE })
  record.db.fail = /^GET services/
  await record.do(() => record.r.press('Gönder'))
  assert.deepEqual(record.alert(), ['Durduruldu', 'İndirim durduruldu. Güncel bilgiler alınamadı, sayfayı yenileyin.', 'warning'])
  const list = await screen({ done: DONE })
  list.r.read = () => { throw Error('Liste alınamadı') }
  await list.do(() => list.r.press('Gönder'))
  assert.deepEqual(list.alert(), ['Durduruldu', 'İndirim durduruldu. Liste alınamadı', 'warning'])
})

test('with leave the window is shown on the next page only, also when its list fails', async () => {
  // StrictMode reads twice in development, and only the first read knows the save: no failing list there.
  for (const [strict, fails] of [[false, false], [false, true], [true, false]]) {
    const w = await screen({ done: DONE, leave: '/isletmem/indirimler' }, { strict })
    if (fails) w.db.fail = /^GET business-campaigns/
    await w.do(() => w.r.press('Gönder'))
    assert.equal(w.address, '/isletmem/indirimler')
    assert.deepEqual(w.alert(), ['Durduruldu', 'İndirim durduruldu.' + (fails ? ' Sunucu hatası' : ''), 'warning'])
    await w.go('/isletmem/fiyatlar')
    assert.equal(w.alert(), undefined)
  }
})

test('the button that was disabled during the save has the focus after the window; say() takes a window too', async () => {
  const w = await screen({ done: DONE })
  const button = { isConnected: true, focus() { w.document.activeElement = this } }
  button.focus()
  w.r.press('Gönder')
  w.document.activeElement = w.document.body // the browser drops the focus of a disabled button
  await w.r.settle()
  assert.equal(w.document.activeElement, w.document.body)
  await w.do(() => w.r.press('Tamam'))
  assert.equal(w.document.activeElement, button)
  await w.do(() => w.r.press('Uyar'))
  assert.deepEqual(w.alert(), ['Uyarı', 'Eksik alan', undefined])
})

test('ServiceGate: own texts and the profile link; the defaults stay', async () => {
  const show = async props => {
    const w = await open('/isletmem/kazanc', { pages: r => {
      const { BusinessPage, ServiceGate, useRouteData } = r.load(path.join(W, 'BusinessProvider.tsx'))
      return { imkanlar: function Gate() { useRouteData(); return h(BusinessPage, { title: 'Deneme' }, h(ServiceGate, props, () => 'FORM')) } }
    } })
    w.db.fail = /^GET services/
    const free = w.hold(/^GET services/)
    await w.go('/isletmem/imkanlar')
    const loading = w.r.text()
    await free()
    const error = w.r.find(node => node.props.role === 'alert')[0]
    const seen = [loading, w.r.text(error).trim(), w.r.find((node, parents) => node.type === 'a' && parents.some(parent => parent.props.role === 'alert')).map(node => node.props.href)]
    w.db.fail = null
    await w.do(() => w.r.press(props.retryText ?? 'Tekrar dene'))
    assert.match(w.r.text(), /FORM/)
    return seen
  }
  const [loading, error, links] = await show({})
  assert.match(loading, /İşletme yükleniyor…/)
  assert.deepEqual([error, links], ['İşletme bilgileri alınamadı. Tekrar dene', []])
  const own = await show({ loadingText: 'Servis bilgileri yükleniyor...', errorText: 'Alınamadı.', retryText: 'Tekrar Dene', profileLink: true })
  assert.match(own[0], /Servis bilgileri yükleniyor\.\.\./)
  assert.doesNotMatch(own[0], /İşletme yükleniyor/)
  assert.deepEqual(own.slice(1), ['Alınamadı. Tekrar Dene Profil Sayfası', ['/profilim']])
})
