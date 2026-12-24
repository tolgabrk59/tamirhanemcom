// P11-A: the wash home in the mobile order, its sponsor and charging sections, the region texts, the near-a-point
// charging request, the happy-hours state and the focus return of the discount sheet.
// Run: node --test scripts/wash-home.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const React = require('react')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')

const page = read(appPath('oto-yikama/page.tsx'))
const h = React.createElement
const link = { default: ({ children, prefetch, ...props }) => h('a', props, children) }
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
const wait = ms => new Promise(done => setTimeout(done, ms))

test('sections follow the mobile order', () => {
  const order = ['<HomeSearch', '<FavoritesTrigger', 'href="/hizmet-sec"', '<GuestBanner', '<LiveAppointment', '<WeatherCard', '<SponsorBanner', '<RegionAlert', '<FlashStories', '<Categories', '<DiscountedWashes',
    'title="En Beğenilenler"', 'title="En Yakın Servisler"', '<Favorites services', '<ChargingStations', '<ReferralCard', '<Reviews', '<Tips']
  const at = order.map(text => page.indexOf(text))
  assert.ok(at.every(i => i > 0), JSON.stringify(order.filter((_, i) => at[i] < 0)))
  assert.deepEqual(at, [...at].sort((a, b) => a - b))
})

test('no city select, search button, marketing block or waitlist; one hidden h1', () => {
  for (const text of ['wash-city', 'Yıkama Bul', 'popularCities', 'Nasıl', 'Neden', 'Tertemiz', 'MobileExtras key', 'Randevu Al', 'data-tour'])
    assert.ok(!page.includes(text), text)
  assert.deepEqual(page.match(/<h1[^>]*>[^<]*<\/h1>/g), ['<h1 className="sr-only">Profesyonel Oto Yıkama</h1>'])
  const cards = read(appPath('oto-yikama/HomeCards.tsx'))
  assert.match(cards, /<input id="wash-search"/)
  assert.match(cards, /placeholder="Servis, hizmet ya da kategori ara\.\.\."/)
  assert.doesNotMatch(read(appPath('oto-yikama/MobileExtras.tsx')), /service-flags|ServiceWaitlist|export default/)
})

test('the tour targets moved to the shell: bell and login in the header and in the rail', () => {
  for (const name of ['PanelHeader', 'PanelRail']) {
    const text = read(srcPath('src/components/panel/' + name + '.tsx'))
    assert.match(text, /<span data-tour="notification" className="inline-flex"><NotificationBell account=\{account\} compact \/><\/span>/, name)
    assert.match(text, /<button type="button" data-tour="login"[^>]*onClick=\{login\}/, name)
  }
})

function homeCards(extra = {}) {
  const storage = { getItem: () => null, setItem() {} }
  const r = createRenderer({
    stubs: { 'next/link': link, 'lucide-react': icons, ...extra },
    globals: { localStorage: storage, window: { addEventListener() {}, removeEventListener() {} }, document: { addEventListener() {}, removeEventListener() {} } },
  })
  return r
}
test('GuestBanner takes a className and keeps its old one by default', async () => {
  for (const [props, expected] of [[{}, 'section-container mb-6'], [{ className: 'mb-2' }, 'mb-2']]) {
    const r = homeCards()
    r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).GuestBanner, props))
    await r.settle()
    assert.equal(r.find(n => n.props['aria-label'] === 'Misafir')[0].props.className, expected)
  }
})

test('the weather link sends every recommended service the booking page knows', async () => {
  const weather = { temperature: 2, humidity: 40, windSpeed: 3, weatherCode: 0, precipitationProbability: 0, isGoodForWash: true, recommendedServices: ['dis_yikama', 'jant_temizlik', 'bilinmeyen'] }
  const r = homeCards({ '@/lib/mobil': { api: async () => ({ data: weather }), token: () => 't', login() {} } })
  r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).WeatherCard))
  await r.settle()
  assert.equal(r.find(n => n.type === 'a')[0].props.href, '/randevu?hizmet=dis_yikama,jant_temizligi')
  assert.deepEqual(r.load(srcPath('src/lib/homeRules.ts')).bookingKeys(['yok']), ['dis_yikama'])
  r.set(null); await r.settle()
})

test('nearest card: the distance replaces the rating; without a distance, and in other lists, the rating stays', async () => {
  const service = { id: 1, name: 'Deniz', district: 'Çorlu', rating: 4.5, reviewCount: 8, image: null }
  const show = async (row, nearby) => {
    const r = homeCards({ '@/components/DiscountPanel': { default: () => null } })
    r.set(h(r.load(appPath('oto-yikama/HomeFeed.tsx')).ServiceRow, { title: 'x', icon: null, href: '/x', services: [row], nearby }))
    await r.settle()
    return r.text()
  }
  const near = await show({ ...service, distance: 2 }, true)
  assert.ok(near.includes('2,0 km') && !near.includes('4,5'), near)
  assert.match(await show(service, true), /4,5/)
  const other = await show({ ...service, distance: 2 }, false)
  assert.ok(other.includes('4,5'), other)
})

const sponsorFile = appPath('oto-yikama/SponsorBanner.tsx')
function sponsorBanner({ reduced = false, width = 390 } = {}) {
  let tick, cleared = 0
  const moves = []
  const r = createRenderer({
    stubs: { 'next/link': link, 'next/image': { default: ({ fill, ...props }) => h('img', props) } },
    globals: {
      matchMedia: query => ({ matches: query.split(',').some(part => {
        if (part.trim() === '(prefers-reduced-motion: reduce)') return reduced
        const min = /^\(min-width: (\d+)px\)$/.exec(part.trim())
        assert.ok(min, 'unknown media query ' + part)
        return width >= Number(min[1])
      }) }), document: { hidden: false },
      setInterval: (run, ms) => { assert.equal(ms, 5000); tick = run; return 1 }, clearInterval: () => { cleared++; tick = undefined },
    },
  })
  r.set(h(r.load(sponsorFile).default))
  const node = { scrollLeft: 0, clientWidth: 326, scrollTo: ({ left }) => { moves.push(left); node.scrollLeft = left } }
  const row = () => r.find(n => n.props.onScroll)[0]
  return { r, node, moves, row, tick: () => tick?.(), running: () => !!tick, cleared: () => cleared, async start() { await r.settle(); row().props.ref.current = node } }
}
test('sponsors: three files with their names, each leading to the campaigns', async () => {
  const s = sponsorBanner()
  await s.start()
  const images = s.r.find(n => n.type === 'img').map(n => [n.props.src, n.props.alt])
  assert.deepEqual(images, [['/sponsors/albaraka.jpg', 'Albaraka Türk'], ['/sponsors/filtrebakim.jpg', 'Filtre Bakım'], ['/sponsors/maxima.jpg', 'Maxima']])
  assert.deepEqual(images.map(([src]) => fs.statSync('public' + src).size), [54732, 61440, 29810])
  assert.deepEqual(s.r.find(n => n.type === 'a').map(n => n.props.href), ['/firsatlar', '/firsatlar', '/firsatlar'])
})
test('sponsors: advance every 5 s and wrap; still under reduced motion or from md; a swipe stops them; the timer is cleared', async () => {
  const s = sponsorBanner()
  await s.start()
  s.tick(); s.tick(); s.tick()
  assert.deepEqual(s.moves, [326, 652, 0])
  s.row().props.onScroll({ currentTarget: s.node })
  await s.r.settle()
  assert.ok(s.running(), 'its own scroll does not stop it')
  s.row().props.onTouchStart()
  s.node.scrollLeft = 326
  s.row().props.onScroll({ currentTarget: s.node })
  await s.r.settle()
  assert.ok(!s.running(), 'a swipe stops it')
  assert.equal(s.r.find(n => n.type === 'span').findIndex(n => n.props.className.includes('#FFC507')), 1, 'the dot follows')

  for (const options of [{ reduced: true }, { width: 768 }]) {
    const quiet = sponsorBanner(options)
    await quiet.start()
    quiet.tick()
    assert.deepEqual(quiet.moves, [], JSON.stringify(options))
    quiet.r.set(null)
    await quiet.r.settle()
    assert.equal(quiet.cleared(), 1)
  }
})

const chargers = [
  { id: 3, name: 'Uzak', source: 'strapi', distance: 40, latitude: '41.5', longitude: '27.8', connectors: [] },
  { id: 2, name: 'İkinci', source: 'strapi', distance: 6, latitude: '41.2', longitude: '27.8', maxPowerKw: 22, connectors: [{ type: 'TYPE2', typeName: 'Type 2 (AC)', powerKw: 22, quantity: 2, currentType: 'AC' }] },
  { id: 1, name: 'Birinci', source: 'strapi', distance: 3, latitude: '41.15', longitude: '27.82', maxPowerKw: 50, connectors: '[{"type":"TYPE2","typeName":"Type 2 (AC)","powerKw":22,"quantity":1,"currentType":"AC"},{"type":"CCS2","typeName":"CCS (DC)","powerKw":50,"quantity":1,"currentType":"DC"}]' },
  { id: 9, name: 'Uydurma', distance: 1, latitude: 41, longitude: 27 },
]
async function charging({ location = null, reply }) {
  const asked = []
  const r = createRenderer({ stubs: { 'next/link': link, 'lucide-react': icons, '@/lib/mobil': { api: async path => { asked.push(path); return reply() } } } })
  r.set(h(r.load(appPath('oto-yikama/ChargingStations.tsx')).default, { location }))
  await r.settle()
  return { r, asked, links: r.find(n => n.type === 'a').map(n => n.props.href) }
}
test('charging stations: saved ones within 15 km, nearest first, with the map card and directions', async () => {
  const { r, asked, links } = await charging({ location: { latitude: 41.1, longitude: 27.9 }, reply: () => ({ data: { stations: chargers } }) })
  assert.deepEqual(asked, ['/api/ev-chargers?lat=41.1&lng=27.9'])
  assert.deepEqual(r.find(n => n.type === 'h3').map(n => r.text(n)), ['Birinci', 'İkinci'])
  assert.deepEqual(links, ['/sarj-istasyonlari', '/sarj-istasyonlari', 'https://www.google.com/maps/dir/?api=1&destination=41.15,27.82', 'https://www.google.com/maps/dir/?api=1&destination=41.2,27.8'])
  const text = r.text()
  for (const part of ['Şarj İstasyonları2', 'Tümünü Gör', 'Haritada Keşfet', 'Tüm şarj noktaları tek ekranda', '2istasyon', '1hızlı DC', '≈ 3,0 kmen yakın', '2 priz', '50 kW', 'Type 2', 'CCS', '≈ 6,0 km uzaklıkta']) assert.ok(text.includes(part), part + ' in ' + text)
})
test('charging stations: Çorlu without a location; empty and failed replies show the mobile text and no "Tümünü Gör"', async () => {
  for (const reply of [() => ({ data: { stations: [] } }), () => { throw Error('down') }]) {
    const { r, asked, links } = await charging({ reply })
    assert.deepEqual(asked, ['/api/ev-chargers?lat=41.1591&lng=27.8003'])
    assert.equal(r.text(), 'Şarj İstasyonlarıYakında şarj istasyonu bulunamadı')
    assert.deepEqual(links, [])
  }
})

function route({ key, strapi }) {
  const calls = []
  const env = { STRAPI_API_TOKEN: 'test-token', SERPER_API_KEY: key }
  const r = createRenderer({
    stubs: { 'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } } },
    globals: {
      process: { env }, console: { log() {}, warn() {}, error() {} },
      fetch: async (url, init = {}) => {
        calls.push((init.method || 'GET') + ' ' + url)
        if (url.includes('serper.dev')) return { ok: true, json: async () => ({ places: [{ id: 'p', title: 'Aranan', latitude: 41, longitude: 27 }] }) }
        const reply = init.method === 'POST' ? { data: { id: 5 } } : strapi(new URL(url))
        return { ok: !!reply, status: reply ? 200 : 500, json: async () => reply }
      },
    },
  })
  const { GET } = r.load(srcPath('src/app/api/ev-chargers/route.ts'))
  return { calls, get: async query => GET(new Request('http://x/api/ev-chargers?' + query)) }
}
const row = (id, lat, lng) => ({ id, attributes: { name: 'S' + id, latitude: String(lat), longitude: String(lng), connectors: '[]', maxPowerKw: 22, source: 'SERPER' } })
test('ev-chargers near a point: only Strapi reads; no search, save, log or made-up station', async () => {
  const api = route({ key: 'k', strapi: () => ({ data: [row(2, 41.2, 27.8), row(1, 41.16, 27.8), row(3, 41.29, 27.98)], meta: { pagination: { pageCount: 1 } } }) })
  const { body } = await api.get('lat=41.1591&lng=27.8003')
  assert.deepEqual(body.data.stations.map(s => [s.id, s.name, s.source]), [[1, 'S1', 'strapi'], [2, 'S2', 'strapi']], 'nearest first, the corner of the square is outside 15 km')
  assert.ok(api.calls.length && api.calls.every(call => call.startsWith('GET https://api.tamirhanem.net/api/sarj-istasyonlaris?')), api.calls.join('\n'))

  for (const [strapi, status] of [[() => ({ data: [] }), 200], [() => null, 500]]) {
    const empty = route({ key: 'k', strapi })
    const answer = await empty.get('lat=41.1591&lng=27.8003&refresh=true')
    assert.deepEqual([answer.status, answer.body.success], [status, status === 200], 'an outage is not reported as an empty area')
    assert.deepEqual(answer.body.data?.stations ?? [], [])
    assert.ok(empty.calls.every(call => call.startsWith('GET https://api.tamirhanem.net/')), 'no fallback search')
  }
})
test('ev-chargers near a point: a dense city stops at the small square and reads all of its pages', async () => {
  const api = route({ strapi: url => {
    const n = Number(url.searchParams.get('pagination[page]'))
    const wide = Number(url.searchParams.get('filters[latitude][$lte]')) - 41.05 > 0.02
    if (!wide) return { data: [row(1, 41.0501, 29)], meta: { pagination: { pageCount: 1 } } }
    return { data: Array.from({ length: 20 }, (_, i) => row(n * 100 + i, 41.05 + (n === 2 ? 0.0002 : 0.01), 29)), meta: { pagination: { pageCount: 2 } } }
  } })
  const { body } = await api.get('lat=41.05&lng=29')
  assert.equal(api.calls.length, 3, '1 km, then both pages of 3 km; never 15 km')
  assert.equal(body.data.stations.length, 30)
  assert.equal(body.data.stations[0].id, 200, 'the nearest row came from the second page')
})
test('ev-chargers near a point: a sparse centre next to a dense area keeps the nearest rows, whatever page they are on', async () => {
  for (const [from, pages] of [[7, 3], [15, 18]]) {
    const api = route({ strapi: url => {
      const n = Number(url.searchParams.get('pagination[page]'))
      const km = Math.round((Number(url.searchParams.get('filters[latitude][$lte]')) - 41) * 110)
      if (km < from) return { data: [], meta: { pagination: { pageCount: 1 } } }
      return { data: Array.from({ length: 20 }, (_, i) => row(n * 100 + i, n === pages && i === 0 ? 41.03 : 41.05, 29)), meta: { pagination: { pageCount: pages } } }
    } })
    const { body } = await api.get('lat=41&lng=29')
    assert.equal(body.data.stations[0].id, pages * 100, from + ' km')
    assert.equal(body.data.stations.length, 30)
  }
})
const orOf = url => {
  const groups = []
  for (const [key, value] of new URL(url.slice(4)).searchParams) {
    const m = /^filters\[\$or\]\[(\d+)\](.+)$/.exec(key)
    if (m) (groups[m[1]] ??= []).push(m[2] + ' ' + value)
  }
  return groups.map(group => group.join(' + '))
}
test('ev-chargers with a province: every page of the readable collection, connectors parsed, nothing written or searched', async () => {
  const connectors = '[{"type":"CCS2","powerKw":50}]'
  const api = route({ key: 'k', strapi: url => {
    const n = Number(url.searchParams.get('pagination[page]'))
    return { data: [{ id: n, attributes: { ...row(n, 41, 27).attributes, connectors: n === 2 ? 'bozuk' : connectors } }], meta: { pagination: { pageCount: 27 } } }
  } })
  const { status, body } = await api.get('city=' + encodeURIComponent('Aydın') + '&refresh=true')
  assert.deepEqual([status, body.data.count, body.data.stations.length], [200, 27, 27])
  assert.deepEqual(body.data.stations.slice(0, 2).map(s => s.connectors), [[{ type: 'CCS2', powerKw: 50 }], []])
  assert.ok(api.calls.every(call => call.startsWith('GET https://api.tamirhanem.net/api/sarj-istasyonlaris?')), api.calls[0])
  const or = orOf(api.calls[0])
  // The database keeps ı apart from I, so both spellings are asked.
  for (const part of ['[city][$eqi] Aydın', '[city][$eqi] Aydin', '[district][$eqi] Aydin', '[address][$endsWithi] / Aydin', '[address][$endsWithi] /Aydın, Türkiye']) assert.ok(or.includes(part), part + ' in ' + or.join(' | '))
})
test('ev-chargers with a district: found at the end of the address, never by its name alone', async () => {
  const api = route({ strapi: () => ({ data: [] }) })
  const { status, body } = await api.get(new URLSearchParams({ city: 'Tekirdağ', district: 'Çorlu' }))
  assert.deepEqual([status, body.data.stations], [200, []], 'no made-up station')
  assert.equal(api.calls.length, 1)
  assert.deepEqual(orOf(api.calls[0]), [
    '[address][$endsWithi]  Çorlu / Tekirdağ', '[address][$endsWithi]  Çorlu/Tekirdağ', '[address][$endsWithi]  Çorlu/Tekirdağ, Türkiye',
    '[city][$eqi] Tekirdağ + [address][$endsWithi] , Çorlu',
  ])
})
test('ev-chargers: an outage is an error; an unknown place or no place asks nothing', async () => {
  const down = route({ strapi: () => null })
  const failed = await down.get('city=Bursa')
  assert.deepEqual([failed.status, failed.body.success, failed.body.data], [500, false, undefined])
  for (const query of ['', 'lat=41', 'city=Atlantis', 'city=toString', new URLSearchParams({ city: 'Bursa', district: 'Çorlu' }), new URLSearchParams({ city: 'Çorlu, Tekirdağ' })]) {
    const api = route({ strapi: () => ({ data: [] }) })
    const answer = await api.get(query)
    assert.deepEqual([answer.status, answer.body.success, api.calls.length], [400, false, 0], String(query))
  }
  assert.doesNotMatch(read(srcPath('src/app/api/ev-chargers/route.ts')), /serper|MOCK|'POST'|process\.env/i, 'no paid search, write, sample row or secret left')
})

async function region({ saved = null, post, welcome = false } = {}) {
  const store = new Map(saved ? [['th-region-wait-7', JSON.stringify(saved)]] : [])
  if (welcome) store.set('th-home-tour-7', 'done')
  const body = {}
  const r = createRenderer({
    stubs: {
      'next/link': link, 'lucide-react': icons,
      '@/lib/mobil': { api: async (path, method) => method === 'POST' ? post() : { goster: true }, token: () => 't', login() {}, mobileButton: '', panel: '', field: '' },
      '@/components/SessionGates': { TutorialReady: { value: true } },
    },
    globals: { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }, document: { hidden: false, body, activeElement: body, querySelector: () => null }, setTimeout: (run, ms) => setTimeout(run, ms > 1000 ? 5 : ms) },
  })
  r.set(h(r.load(appPath('oto-yikama/MobileExtras.tsx')).RegionAlert, { userId: 7 }))
  await r.settle()
  return r
}
test('region card: the mobile texts before and after joining, and on a failure', async () => {
  let fail = true
  const r = await region({ post: () => { if (fail) throw Error('Sunucu ayrıntısı'); return { ok: true, mesaj: 'Tamam' } } })
  assert.match(r.text(), /Bölgenizdeki işletmeler ekleniyorÖzenle seçtiğimiz oto yıkamalar çok yakında bölgenizde\. Eklendiğinde ilk siz haberdar olun\./)
  r.type('İl', 'Tekirdağ'); await r.settle()
  r.type('İlçe', 'Çorlu'); await r.settle()
  assert.match(r.text(), /çok yakında Çorlu \/ Tekirdağ\. Eklendiğinde/)
  r.press('Eklendiğinde Haber Ver'); await r.settle()
  assert.equal(r.text(r.find(n => n.props.role === 'alert')[0]), 'KaydedilemediLütfen daha sonra tekrar deneyin.')
  assert.doesNotMatch(r.text(), /Sunucu ayrıntısı/)
  fail = false
  r.press('Eklendiğinde Haber Ver'); await r.settle()
  assert.equal(r.find(n => n.props.role === 'alert').length, 0)
  assert.match(r.text(), /Çorlu \/ Tekirdağ için listedesiniz\. İlk işletme eklendiğinde size haber vereceğiz\./)
  assert.match(r.text(), /Listedesiniz ✓/)
  assert.match(r.text(), /Haber verilecek/)
})
test('region welcome window: the mobile text, the three points and both ways out', async () => {
  const r = await region({ welcome: true })
  // The window's own ref is empty without a DOM; only its content is checked.
  await wait(20)
  await r.settle()
  const dialog = r.find(n => n.type === 'dialog')[0]
  assert.ok(dialog, 'opens after the tour')
  const text = r.text(dialog)
  assert.match(text, /TamirHanem'in harika deneyim sunan oto yıkamaları çok yakında burada\. Bölgenizde ilk işletme eklendiğinde size bildirim gönderelim\./)
  for (const part of ['Özenle seçilmiş, onaylı işletmeler', 'Birkaç adımda randevu', 'Açılışa özel fırsatlar', 'Bölgemi seç', 'Şimdi değil, uygulamayı gezeyim']) assert.ok(text.includes(part), part)
})

test('happy hours on the Turkish clock: soon before, active inside, nothing after or on another day', () => {
  const { happyState } = createRenderer().load(srcPath('src/lib/homeRules.ts'))
  const c = { id: 1, campaignType: 'happy_hours', happyHoursDays: ['wednesday'], happyHoursStart: '01:00:00.000', happyHoursEnd: '03:00:00.000' }
  // 2026-12-23 is a Wednesday; 00:30 in Türkiye is still Tuesday in UTC.
  const at = time => Date.parse(time + ':00+03:00')
  assert.equal(happyState(c, at('2026-12-23T00:30')), 'soon')
  assert.equal(happyState(c, at('2026-12-23T01:00')), 'active')
  assert.equal(happyState(c, at('2026-12-23T02:59')), 'active')
  assert.equal(happyState(c, at('2026-12-23T03:01')), null)
  assert.equal(happyState(c, at('2026-12-24T01:30')), null)
  assert.equal(happyState({ ...c, happyHoursDays: [], happyHoursStart: '22:00', happyHoursEnd: '02:00' }, at('2026-12-23T23:30')), 'active')
  assert.equal(happyState({ ...c, campaignType: 'loyalty' }, at('2026-12-23T01:30')), null)
})

async function sheet({ campaigns, rights = {}, now = '2026-12-23T12:00:00+03:00', signedIn = true, ctx = null }) {
  const log = []
  const clock = { now: Date.parse(now), run: null, delay: null }
  const opener = { isConnected: true, focus: () => log.push('focus') }
  const body = {}
  const r = createRenderer({
    stubs: {
      'lucide-react': icons,
      '@/components/layout/useHomePanel': { useHomePanel: () => ({ ref: { current: { scrollTo() {}, querySelector: () => null, close: () => log.push('close') } }, leaving: false, dismiss() { log.push('dismiss') } }) },
      '@/lib/useWashRewards': { useDiscountRights: () => ({ loading: false, failed: false, retry() {}, ...rights }) },
      '@/lib/mobil': { api: async () => ({}), login() {}, token: () => 't', mobileButton: '' },
    },
    globals: { document: { activeElement: opener, body, addEventListener() {}, removeEventListener() {} }, Date: class extends Date { static now() { return clock.now } }, setTimeout: (run, ms) => { clock.run = run; clock.delay = ms; return 1 }, clearTimeout() {} },
  })
  r.set(h(r.load(srcPath('src/components/DiscountPanel.tsx')).default, { id: 4, name: 'Deniz', subtitle: '', campaigns, signedIn, ctx, close() {} }))
  await r.settle()
  return { r, log, async pass() { clock.now += clock.delay; clock.run(); await r.settle(); return clock.delay } }
}
const happy = { id: 1, title: 'Öğle', campaignType: 'happy_hours', discountType: 'percentage', discountValue: 20, happyHoursDays: [], happyHoursStart: '11:00', happyHoursEnd: '14:00' }
const first = { id: 2, title: 'İlk', campaignType: 'first_wash', discountType: 'percentage', discountValue: 20 }
test('discount sheet: the live suffix with its colour', async () => {
  for (const [now, text, color] of [['12:00', ' · Şu an aktif', '#10B981'], ['09:00', ' · Yakında', '#FFB800'], ['15:00', null]]) {
    const { r } = await sheet({ campaigns: [happy], now: '2026-12-23T' + now + ':00+03:00' })
    const marks = r.find(n => n.type === 'span' && n.props.style?.color)
    assert.deepEqual(marks.map(n => [r.text(n), n.props.style.color]), text ? [[text, color]] : [], now)
  }
})
test('discount sheet: an open sheet follows the clock and drops the suffix when the campaign ends', async () => {
  const start = await sheet({ campaigns: [happy], now: '2026-12-23T10:59:30+03:00' })
  assert.match(start.r.text(), / · Yakında/)
  await start.pass()
  assert.match(start.r.text(), / · Şu an aktif/)
  const end = await sheet({ campaigns: [{ ...happy, endDate: '2026-12-23T12:00:30+03:00' }] })
  assert.match(end.r.text(), / · Şu an aktif/)
  await end.pass()
  assert.match(end.r.text(), /Kampanyanın süresi doldu/)
  assert.doesNotMatch(end.r.text(), /Şu an aktif|Yakında/)
})
test('discount sheet: "used" is said only when the first wash was used; other empties are neutral; the button closes', async () => {
  const used = await sheet({ campaigns: [first], ctx: { firstWashUsed: new Set([4]), washCounts: new Map(), rewards: new Map() } })
  assert.match(used.r.text(), /Kampanyayı daha önce kullandınBu servisin ilk yıkama fırsatı artık geçerli değil\. Yeni bir kampanya yayınlandığında burada görünecek\./)
  const none = await sheet({ campaigns: [] })
  assert.match(none.r.text(), /Aktif kampanya bulunmuyor\.Yeni bir kampanya yayınlandığında burada görünecek\./)
  assert.doesNotMatch(none.r.text(), /ilk yıkama|daha önce/)
  none.r.press('Diğer Kampanyaları Gör')
  assert.deepEqual(none.log, ['dismiss'])
})
test('discount sheet: the not-eligible title, but not while the right is only being checked', async () => {
  const sure = await sheet({ campaigns: [first], rights: { status: { total_washes: 0, firstWashCampaigns: [] }, pending: true } })
  assert.match(sure.r.text(), /Bu fırsattan yararlanamıyorsunBu serviste bekleyen/)
  const asking = await sheet({ campaigns: [first], rights: { loading: true } })
  assert.match(asking.r.text(), /kontrol ediliyor/)
  assert.doesNotMatch(asking.r.text(), /yararlanamıyorsun/)
})
test('discount sheet: going away closes the dialog first, then focuses the button that opened it', async () => {
  const { r, log } = await sheet({ campaigns: [happy] })
  assert.deepEqual(log, [])
  r.set(null)
  await r.settle()
  assert.deepEqual(log, ['close', 'focus'])
})
