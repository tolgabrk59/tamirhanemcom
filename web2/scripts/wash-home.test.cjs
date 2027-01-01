// P11-A: the wash home in the mobile order, its campaign and charging sections, the region texts, the near-a-point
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

test('sections follow the Pano order: the band, the search, the board (the left column, then the right one), then the older sections', () => {
  const order = ['<LiveAppointment', '<HomeSearch', '<FavoritesTrigger', 'href="/hizmet-sec"', '<GuestBanner', '<PanoServices', '<PanoTypes', '<HomeSlides slides={feed.slides}',
    '<WeatherCard', '<RegionAlert', '<DiscountedWashes', '<HomeOffers', '<FlashStories', '<Favorites services', '<ChargingStations', '<ReferralCard', '<Reviews', '<Tips']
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
    // The header's wrapper is a 40px slot now (three fixed places under a titled row), drawn as the app's bordered
    // round button on the yellow ground; the rail keeps inline-flex.
    assert.match(text, name === 'PanelHeader'
      ? /const slot = 'flex w-10 h-10 shrink-0 items-center justify-center'[\s\S]*account && !titleBell && <span data-tour="notification" className=\{cn\(slot, 'rounded-full border border-white\/30 bg-white\/25', TITLED_BELL\)\}><NotificationBell account=\{account\} compact \/><\/span>/
      : /account && !titleBell && <span data-tour="notification" className="inline-flex"><NotificationBell account=\{account\} compact \/><\/span>/, name)
    assert.match(text, /<button type="button" data-tour="login"[^>]*onClick=\{login\}/, name)
  }
})

function homeCards(extra = {}) {
  const storage = { getItem: () => null, setItem() {} }
  const r = createRenderer({
    stubs: { 'next/link': link, '@/components/icons': icons, ...extra },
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
  // Phone sizes of mobile WeatherSection: card, button and stacked mini info. 2027-01-01, the user's colour rule (sarılar #FBC300,
  // koyular #5A5A5A; "gradyanı kaldır"): the card is the Pano's flat card, its button the brand yellow.
  const classes = r.find(n => n.props.className).map(n => String(n.props.className))
  for (const names of [['min-h-[88px]', 'rounded-2xl', 'p-3', 'bg-white', 'text-th-fg'], ['rounded-[10px]', 'bg-[#FBC300]', 'text-[#5A5A5A]', 'px-2.5', 'py-[7px]', 'text-xs'], ['flex-col', 'items-end', 'text-[10px]', 'md:flex-row']])
    assert.ok(classes.some(value => names.every(name => value.split(' ').includes(name))), names.join(' '))
  assert.ok(classes.every(value => !/bg-gradient|text-white|bg-white\/25/.test(value)), 'the weather card: no orange gradient, no white text')
  assert.deepEqual(r.load(srcPath('src/lib/homeRules.ts')).bookingKeys(['yok']), ['dis_yikama'])
  r.set(null); await r.settle()
})

test('nearest card with a distance: on the phone the rating stays at the left of the distance; from sm the distance replaces it; without a distance, and in other lists, the rating stays', async () => {
  const service = { id: 1, name: 'Deniz', district: 'Çorlu', rating: 4.5, reviewCount: 8, image: null }
  const show = async (row, nearby) => {
    const r = homeCards({ '@/components/DiscountPanel': { default: () => null } })
    r.set(h(r.load(appPath('oto-yikama/HomeFeed.tsx')).ServiceRow, { title: 'x', icon: null, href: '/x', services: [row], nearby }))
    await r.settle()
    const gone = r.find(n => n.type === 'span' && /text-th-fg sm:hidden$/.test(String(n.props.className))).length
    return r.text() + '| ratingHiddenFromSm=' + gone
  }
  const near = await show({ ...service, distance: 2 }, true)
  assert.ok(near.includes('2,0 km') && near.includes('4,5') && near.endsWith('ratingHiddenFromSm=1'), near)
  assert.match(await show(service, true), /4,5/)
  assert.match(await show(service, true), /ratingHiddenFromSm=0$/)
  const other = await show({ ...service, distance: 2 }, false)
  assert.ok(other.includes('4,5'), other)
  assert.match(other, /ratingHiddenFromSm=0$/)
})

// The real hook and rules run; only the network and the clock timers are replaced.
const day = n => new Date(Date.now() + n * 86400000).toISOString()
const offer = (id, extra = {}) => ({ id, title: 'Kampanya ' + id, discount_percentage: 20, end_date: day(id + 0.5), campaign_image: null, ...extra })
async function offers(reply) {
  const asked = []
  const r = createRenderer({
    stubs: { 'next/link': link, '@/components/icons': icons, '@/lib/mobil': { api: async path => { asked.push(path); return reply() }, token: () => '', panel: '' } },
    globals: { setTimeout: () => 1, clearTimeout() {}, document: { addEventListener() {}, removeEventListener() {} } },
  })
  r.set(h(r.load(appPath('oto-yikama/HomeOffers.tsx')).default))
  await r.settle()
  assert.deepEqual(asked, ['/api/campaigns?tip=car_wash'])
  return { r, links: () => r.find(n => n.type === 'a').map(n => n.props.href), name: () => r.find(n => n.type === 'section')[0].props['aria-label'] }
}
const shortcuts = ['/profilim/araclar', '/asistan', '/servis-ara?tip=car_wash']
const failed = () => { throw Error('down') }
test('home offers: no campaign, only an expired one or a failed read shows the three shortcuts without a promise', async () => {
  for (const reply of [() => ({ data: [] }), () => ({ data: [offer(1, { end_date: day(-1) })] }), failed]) {
    const { r, links, name } = await offers(reply)
    assert.deepEqual(links(), shortcuts)
    assert.equal(name(), 'Kısayollar')
    assert.doesNotMatch(r.text(), /kampanya|indirim|fırsat|%/i)
  }
})
test('home offers: campaigns lead to their own page and shortcuts fill the row; an expired one stays out', async () => {
  const one = await offers(() => ({ data: [offer(1), offer(2, { end_date: day(-1) })] }))
  assert.deepEqual(one.links(), ['/firsatlar/kampanya/1', ...shortcuts.slice(0, 2)])
  assert.equal(one.name(), 'Kampanyalar')
  for (const part of ['Kampanya 1', '%20', '2 gün kaldı']) assert.ok(one.r.text().includes(part), part + ' in ' + one.r.text())
  const three = await offers(() => ({ data: [offer(3), offer(1), offer(2)] }))
  assert.deepEqual(three.links(), [1, 2, 3].map(id => '/firsatlar/kampanya/' + id), 'the first to end comes first')
  const four = await offers(() => ({ data: [4, 3, 2, 1].map(id => offer(id)) }))
  assert.deepEqual(four.links(), ['/firsatlar', ...[1, 2, 3].map(id => '/firsatlar/kampanya/' + id)])
})
test('home offers: a picture that does not load leaves the plain card', async () => {
  const { r, links } = await offers(() => ({ data: [offer(1, { campaign_image: { url: '/uploads/a.jpg' } })] }))
  const [image] = r.find(n => n.type === 'img')
  assert.equal(image.props.src, 'https://api.tamirhanem.net/uploads/a.jpg')
  image.props.onError()
  await r.settle()
  assert.equal(r.find(n => n.type === 'img').length, 0)
  assert.equal(links()[0], '/firsatlar/kampanya/1')
  assert.ok(r.text().includes('Kampanya 1'))
})
test('home offers: the skeleton has the three places of the loaded row', async () => {
  const { r, links } = await offers(() => new Promise(() => {}))
  assert.deepEqual(links(), [])
  assert.equal(r.find(n => n.type === 'div' && /\bmin-h-24\b/.test(n.props.className)).length, 3)
  // Madde 10: on the phone each place is an 88px card; three of them share one row.
  assert.equal(r.find(n => n.type === 'div' && /\bh-\[88px\] w-full/.test(n.props.className)).length, 3)
  assert.equal(r.find(n => n.type === 'div' && String(n.props.className).startsWith('grid auto-rows-fr'))[0].props.className, 'grid auto-rows-fr grid-cols-3 gap-2 md:grid-cols-3 md:gap-3')
  assert.equal(r.find(n => n.type === 'section')[0].props['aria-busy'], true)
})
test('home offers, madde 10: the shortcuts are small equal cards on the phone (icon above the title, the text for the screen reader) and the row slides with campaigns', async () => {
  const { r } = await offers(() => ({ data: [] }))
  const cards = r.find(n => n.type === 'a')
  const picked = className => className.split(' ').filter(token => /min-h-\[88px\]|flex-col|!px-1|!py-2|md:min-h-24|md:flex-row|md:!p-0/.test(token))
  assert.deepEqual(cards.map(n => picked(n.props.className)), Array(3).fill(['min-h-[88px]', 'flex-col', '!px-1', '!py-2', 'md:min-h-24', 'md:flex-row', 'md:!p-0']))
  assert.equal(r.find(n => n.type === 'div' && String(n.props.className).startsWith('grid auto-rows-fr'))[0].props.className, 'grid auto-rows-fr grid-cols-3 gap-2 md:grid-cols-3 md:gap-3', 'three in one row on the phone, the old grid from md')
  for (const card of cards) {
    const [, text] = card.props.children
    assert.equal(text.props.children[0].props.className, 'block text-xs leading-tight text-th-fg md:text-sm md:leading-5')
    assert.equal(text.props.children[1].props.className, 'sr-only md:not-sr-only md:mt-0.5 md:line-clamp-2 md:text-xs md:text-th-fg-sub')
  }
  const withOffers = await offers(() => ({ data: [offer(1), offer(2)] }))
  const row = withOffers.r.find(n => n.type === 'div' && String(n.props.className).startsWith('flex h-[88px] gap-3 overflow-x-auto'))[0]
  assert.equal(row.props.className, 'flex h-[88px] gap-3 overflow-x-auto snap-x -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:h-auto md:grid-cols-3 md:auto-rows-fr md:mx-0 md:px-0 md:snap-none md:overflow-visible')
  const width = className => className.split(' ').filter(token => /^(h-\[88px\]|w-64|w-40|md:h-auto|md:w-auto)$/.test(token))
  assert.deepEqual(withOffers.r.find(n => n.type === 'a').map(n => width(n.props.className)), [['h-[88px]', 'w-64', 'md:h-auto', 'md:w-auto'], ['h-[88px]', 'w-64', 'md:h-auto', 'md:w-auto'], ['h-[88px]', 'w-40', 'md:h-auto', 'md:w-auto']])
})
test('the made-up sponsors do not come back', () => {
  assert.ok(!fs.existsSync('public/sponsors'))
  assert.doesNotMatch(page + read(appPath('oto-yikama/HomeOffers.tsx')), /sponsor/i)
})
const chargers = [
  { id: 3, name: 'Uzak', source: 'strapi', distance: 40, latitude: '41.5', longitude: '27.8', connectors: [] },
  { id: 2, name: 'İkinci', source: 'strapi', distance: 6, latitude: '41.2', longitude: '27.8', maxPowerKw: 22, connectors: [{ type: 'TYPE2', typeName: 'Type 2 (AC)', powerKw: 22, quantity: 2, currentType: 'AC' }] },
  { id: 1, name: 'Birinci', source: 'strapi', distance: 3, latitude: '41.15', longitude: '27.82', maxPowerKw: 50, connectors: '[{"type":"TYPE2","typeName":"Type 2 (AC)","powerKw":22,"quantity":1,"currentType":"AC"},{"type":"CCS2","typeName":"CCS (DC)","powerKw":50,"quantity":1,"currentType":"DC"}]' },
  { id: 9, name: 'Uydurma', distance: 1, latitude: 41, longitude: 27 },
]
async function charging({ location = null, reply }) {
  const asked = []
  const r = createRenderer({ stubs: { 'next/link': link, '@/components/icons': icons, '@/lib/mobil': { api: async path => { asked.push(path); return reply() } } } })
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
  // The map card looks like mobile EVChargingSection haritaKarti.
  const has = (n, ...names) => names.every(name => String(n.props.className).split(' ').includes(name))
  const [card] = r.find(n => n.type === 'a' && r.text(n).includes('Haritada Keşfet'))
  assert.ok(has(card, 'relative', 'overflow-hidden', 'rounded-2xl', 'bg-[linear-gradient(106deg,#064E3B,#047857,#10B981)]', 'shadow-[0_8px_16px_rgba(4,120,87,0.25)]'), card.props.className)
  const one = (...names) => assert.equal(r.find(n => n.type === 'span' && has(n, ...names)).length, 1, names.join(' '))
  one('size-[30px]', 'rounded-[10px]', 'bg-white/[0.18]', 'border-white/[0.28]')
  one('size-6', 'rounded-full', 'bg-white', 'text-[#047857]')
  one('rounded-xl', 'bg-white/[0.14]', 'border-white/20')
  const dividers = r.find(n => n.type === 'span' && has(n, 'h-5', 'w-px', 'bg-white/25'))
  assert.deepEqual(dividers.map(n => n.props['aria-hidden']), [true, true])
  const [decor] = r.find(n => n.type === 'span' && n.props['aria-hidden'] && has(n, 'absolute', 'inset-0', 'pointer-events-none'))
  assert.equal(r.text(decor), '')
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

// 2026-12-30: the city and district list is a sheet. Without `place` the visitor keeps the location off and the card's
// button opens that sheet at once (opened here, so the older tests read the list as before); with `place`
// ({ result, point, address }) the location is on and the button asks for it, as on the app.
async function region({ saved = null, post, welcome = false, ready = true, place = null, asked = [] } = {}) {
  const gate = { ready }
  const store = new Map(saved ? [['th-region-wait-7', JSON.stringify(saved)]] : [])
  if (welcome) store.set('th-home-tour-7', 'done')
  const body = {}
  const r = createRenderer({
    stubs: {
      'next/link': link, '@/components/icons': icons,
      '@/lib/mobil': { api: async (path, method, payload) => { asked.push([method, path, payload]); if (path.startsWith('/api/geocode')) { if (place.address === null) throw Error('no address'); return { address: place.address } } return method === 'POST' ? post() : { goster: !(place && place.closed && path.includes(place.closed)) } }, token: () => 't', login() {}, mobileButton: '', panel: '', field: '' },
      '@/components/SessionGates': { useTutorialReady: () => gate.ready },
      '@/lib/devicePermissions': { locationEnabled: () => !!place, requestLocation: async () => place.result, getStoredPoint: () => place.point },
    },
    globals: { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }, document: { hidden: false, body, activeElement: body, querySelector: () => null }, setTimeout: (run, ms) => setTimeout(run, ms > 1000 ? 5 : ms) },
  })
  r.set(h(r.load(appPath('oto-yikama/MobileExtras.tsx')).RegionAlert, { userId: 7 }))
  await r.settle()
  if (!place && !welcome) { r.press('Eklendiğinde Haber Ver'); await r.settle() }
  r.gate = gate
  return r
}
test('region card (store app 2.3.0): one button and no list; the place gives the region and the record is made', async () => {
  const asked = []
  const r = await region({ asked, post: () => ({ ok: true }), place: { result: 'granted', point: { latitude: 41.16, longitude: 27.8 }, address: 'Kazımiye, Çorlu, Tekirdağ' } })
  assert.equal(r.find(n => n.type === 'select').length, 0, 'no city or district on the card')
  assert.equal(r.find(n => n.type === 'dialog').length, 0)
  r.press('Eklendiğinde Haber Ver'); await r.settle()
  assert.deepEqual(asked.filter(([method]) => method === 'POST'), [['POST', 'bolge-bekleme', { il: 'Tekirdağ', ilce: 'Çorlu' }]], 'the same request as the list')
  assert.ok(asked.some(([, path]) => path === '/api/geocode?lat=41.16&lon=27.8&format=short'), 'the address route the page already has')
  assert.match(r.text(), /Çorlu \/ Tekirdağ için listedesiniz\./)
  assert.match(r.text(), /Bölgeniz kaydedildi\./)
  assert.match(r.text(), /Listedesiniz ✓/)
  assert.equal(r.find(n => n.type === 'dialog').length, 0, 'no window on the way')
  // The saved region can be changed: its button opens the list with the stored place.
  r.press('Bölgeyi değiştir'); await r.settle()
  assert.equal(r.input('İl').props.value, 'Tekirdağ')
  assert.equal(r.input('İlçe').props.value, 'Çorlu')
  r.type('İlçe', 'Çerkezköy'); await r.settle()
  assert.match(r.text(), /Yeni seçim önceki bölge kaydınızın yerini alır\./)
})
test('region card: a refused or missing place opens the app\'s "Konum gerekli" window; "İl/ilçe seç" opens the list', async () => {
  for (const result of ['denied', 'failed', 'unsupported']) {
    const asked = []
    const r = await region({ asked, post: () => ({ ok: true }), place: { result, point: null, address: '' } })
    r.press('Eklendiğinde Haber Ver'); await r.settle()
    const dialog = r.find(n => n.type === 'dialog')
    assert.equal(dialog.length, 1, result)
    assert.equal(r.text(dialog[0]), 'Konum gerekliBölgenizi belirleyebilmemiz için konum izni vermeniz gerekir. Konum iznini açtıktan sonra tekrar deneyin.Tamamİl/ilçe seç')
    assert.equal(dialog[0].props['aria-labelledby'], 'region-need-title')
    assert.equal(typeof dialog[0].props.onCancel, 'function', 'Escape closes it')
    assert.deepEqual(asked.filter(([method]) => method === 'POST'), [], 'nothing is recorded')
    r.press('Tamam'); await r.settle()
    assert.equal(r.find(n => n.type === 'dialog').length, 0)
    r.press('Eklendiğinde Haber Ver'); await r.settle()
    r.press('İl/ilçe seç'); await r.settle()
    const sheet = r.find(n => n.type === 'dialog')
    assert.equal(sheet.length, 1)
    assert.equal(sheet[0].props['aria-labelledby'], 'region-form-title')
    r.type('İl', 'Ankara'); await r.settle()
    r.type('İlçe', 'Çankaya'); await r.settle()
    r.press('Eklendiğinde Haber Ver'); await r.settle()
    assert.deepEqual(asked.filter(([method]) => method === 'POST').map(([, , payload]) => payload), [{ il: 'Ankara', ilce: 'Çankaya' }])
    assert.equal(r.find(n => n.type === 'dialog').length, 0, 'the sheet closes once the region is saved')
  }
})
test('region card: an address without a known city opens the list; a closed city is said and nothing is sent; closing the list restores the card', async () => {
  for (const address of ['Somewhere, Elsewhere', null]) {
    const asked = []
    const r = await region({ asked, post: () => ({ ok: true }), place: { result: 'granted', point: { latitude: 1, longitude: 2 }, address } })
    r.press('Eklendiğinde Haber Ver'); await r.settle()
    assert.match(r.text(r.find(n => n.type === 'dialog')[0]), /Bölgenizi seçin[\s\S]*Konumunuzdan il belirlenemedi; il ve ilçeyi listeden seçin\./)
    assert.deepEqual(asked.filter(([method]) => method === 'POST'), [])
    r.type('İl', 'Ankara'); await r.settle()
    r.find(n => n.type === 'button' && n.props['aria-label'] === 'Kapat')[0].props.onClick(); await r.settle()
    assert.equal(r.find(n => n.type === 'dialog').length, 0)
    assert.equal(r.button('Eklendiğinde Haber Ver').props.disabled, false, 'the unsaved choice is dropped and the button is back')
    assert.match(r.text(), /çok yakında bölgenizde\./)
  }
  const asked = []
  const closed = await region({ asked, post: () => ({ ok: true }), place: { result: 'granted', point: { latitude: 1, longitude: 2 }, address: 'Kızılay, Çankaya, Ankara', closed: 'Ankara' } })
  closed.press('Eklendiğinde Haber Ver'); await closed.settle()
  assert.match(closed.text(), /Bu il için bekleme listesi kapalı\./)
  assert.deepEqual(asked.filter(([method]) => method === 'POST'), [])
  const { areaOfAddress } = closed.load(appPath('oto-yikama/MobileExtras.tsx'))
  assert.deepEqual(areaOfAddress('Atatürk Cd. 5, Kazımiye, çorlu, TEKİRDAĞ'), { il: 'Tekirdağ', ilce: 'Çorlu' })
  assert.deepEqual(areaOfAddress('Bir Sokak, İstanbul'), { il: 'İstanbul', ilce: '' })
  assert.equal(areaOfAddress(''), null)
  // Only the last part is the city and only the part before it the district: a neighbourhood's name decides nothing.
  assert.deepEqual(areaOfAddress('Merkez, Pazar, Rize'), { il: 'Rize', ilce: 'Pazar' })
  assert.equal(areaOfAddress('Aksaray, Fatih'), null)
  assert.equal(areaOfAddress('Karaman, Yüksekova, Hakkâri')?.il, 'Hakkari')
})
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
  assert.match(r.text(), /Çorlu \/ Tekirdağ için listedesiniz\. İlk oto yıkama eklendiğinde bildirim alacaksınız\./)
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
  assert.match(text, /Bölgenize ilk oto yıkama eklendiğinde bildirim alın\./)
  for (const part of ['Özenle seçilmiş, onaylı işletmeler', 'Birkaç adımda randevu', 'Açılışa özel fırsatlar', 'Bölgemi seç', 'Şimdi değil, uygulamayı gezeyim']) assert.ok(text.includes(part), part)
})
test('region welcome window: closed until the session gates are ready (a consent may still wait)', async () => {
  const r = await region({ welcome: true, ready: false })
  await wait(20)
  await r.settle()
  assert.equal(r.find(n => n.type === 'dialog').length, 0, 'not over an unknown consent state')
  assert.match(r.text(), /Bölgenizdeki işletmeler ekleniyor/, 'the inline card is there')
  r.gate.ready = true; r.touch()
  await r.settle(); await wait(20); await r.settle()
  assert.equal(r.find(n => n.type === 'dialog').length, 1, 'it opens once they are')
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

async function sheet({ campaigns, rights = {}, now = '2026-12-23T12:00:00+03:00', signedIn = true, session = 't', ctx = null, answers = {}, api = async () => ({}) }) {
  const log = []
  const calls = []
  const clock = { now: Date.parse(now), run: null, delay: null }
  const opener = { isConnected: true, focus: () => log.push('focus') }
  const body = {}
  const r = createRenderer({
    stubs: {
      '@/components/icons': icons,
      '@/components/layout/useHomePanel': { useHomePanel: () => ({ ref: { current: { scrollTo() {}, querySelector: () => null, close: () => log.push('close') } }, leaving: false, dismiss(url) { log.push(url ? 'dismiss ' + url : 'dismiss') } }) },
      '@/lib/useWashRewards': { useDiscountRights: () => ({ loading: false, failed: false, retry() {}, ...rights }) },
      '@/lib/mobil': { api, login() {}, token: () => session, mobileButton: '' },
    },
    globals: {
      document: { activeElement: opener, body, addEventListener() {}, removeEventListener() {} }, window: { addEventListener() {}, removeEventListener() {} },
      Date: class extends Date { static now() { return clock.now } },
      setTimeout: (run, ms) => { clock.run = run; clock.delay = ms; return 1 }, clearTimeout() {}, AbortSignal,
      // The gateway the real helper (src/lib/campaignEligibility.ts → src/lib/mobil.ts api) talks to.
      fetch: async (url, init) => {
        calls.push({ url, init })
        const found = await (typeof answers[url] === 'function' ? answers[url]() : answers[url] ?? { body: { eligible: true, reason: null, discount: null } })
        const status = found.status ?? 200
        return { status, ok: status < 400, headers: { get: () => null }, json: async () => found.body }
      },
    },
  })
  r.set(h(r.load(srcPath('src/components/DiscountPanel.tsx')).default, { id: 4, name: 'Deniz', subtitle: '', campaigns, signedIn, ctx, close() {} }))
  await r.settle()
  return { r, log, calls, signOut() { session = '' }, signIn(next) { session = next }, async pass() { clock.now += clock.delay; clock.run(); await r.settle(); return clock.delay } }
}
const happy = { id: 1, title: 'Öğle', campaignType: 'happy_hours', discountType: 'percentage', discountValue: 20, happyHoursDays: [], happyHoursStart: '11:00', happyHoursEnd: '14:00' }
const first = { id: 2, title: 'İlk', campaignType: 'first_wash', discountType: 'percentage', discountValue: 20 }
test('discount sheet: the live suffix with its colour', async () => {
  for (const [now, text, color] of [['12:00', ' · Şu an aktif', '#10B981'], ['09:00', ' · Yakında', '#FBC300'], ['15:00', null]]) {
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
test('discount sheet: the card says how to open its terms, and a tap on the card opens them', async () => {
  // Mobile: CarWashHome.tsx 3894-3900 (the card is pressable) and 4039 (the hint).
  const { r } = await sheet({ campaigns: [happy] })
  const card = () => r.find(n => n.type === 'li')[0]
  const title = () => r.text(r.find(n => n.type === 'h2')[0])
  assert.match(r.text(card()), /Detaylar için karta dokun/)
  assert.equal(r.find(n => n.type === 'button' && r.text(n) === 'Kullanım Koşulları').length, 1, 'the button stays')
  card().props.onClick({ target: { closest: selector => selector === 'button,a' ? {} : null } })
  await r.settle()
  assert.equal(title(), 'Deniz', 'a tap on a button of the card is that button\'s')
  card().props.onClick({ target: { closest: () => null } })
  await r.settle()
  assert.equal(title(), 'Kullanım Koşulları')
  assert.doesNotMatch(r.text(), /Detaylar için karta dokun/)
  assert.equal(card().props.onClick, undefined, 'the open terms are not a card to tap')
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

// ---- the server's decision (campaign eligibility): asked once when a signed-in customer moves from a campaign to booking ----
const ELIG = id => '/api/mobil?path=' + encodeURIComponent(`wash-home-campaigns/${id}/eligibility`)
const mine = { status: { total_washes: 0, is_first_wash_used: false, firstWashCampaigns: [{ id: 2 }] }, pending: false }
const bookButton = r => r.find(n => n.type === 'button' && /^(Randevu Al|Kontrol ediliyor…)$/.test(r.text(n).trim()))
// The sheet's close button is named by aria-label (an icon inside), so it is not found by its text.
const closeButton = r => r.find(n => n.type === 'button' && n.props['aria-label'] === 'Kapat')[0]
test('discount sheet → booking, signed in: asked once per click (a double click is one); allowed and unknown go on', async () => {
  const allowed = await sheet({ campaigns: [first], rights: mine })
  assert.equal(bookButton(allowed.r).length, 1)
  bookButton(allowed.r)[0].props.onClick(); bookButton(allowed.r)[0].props.onClick()
  await allowed.r.settle()
  assert.deepEqual(allowed.calls.map(c => c.url), [ELIG(2)], 'one query')
  assert.equal(allowed.calls[0].init.headers.Authorization, 'Bearer t')
  assert.deepEqual(allowed.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=4&campaign=2'])
  assert.equal(allowed.r.find(n => n.props.role === 'alert').length, 0)
  for (const [name, make] of [
    ['502', () => ({ status: 502, body: { message: 'Kampanya uygunluğu doğrulanamadı.' } })],
    ['network', () => Promise.reject(Error('ağ'))],
    ['another shape', () => ({ body: { eligible: 'yes' } })],
  ]) {
    const unknown = await sheet({ campaigns: [first], rights: mine, answers: { [ELIG(2)]: make } })
    bookButton(unknown.r)[0].props.onClick()
    await unknown.r.settle()
    assert.deepEqual(unknown.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=4&campaign=2'], name)
    assert.equal(unknown.r.find(n => n.props.role === 'alert').length, 0, name)
  }
})
test('discount sheet → booking, signed in: while the answer is out the button is busy; denied stays and shows the server\'s reason as an alert', async () => {
  let answer
  const pending = await sheet({ campaigns: [first], rights: mine, answers: { [ELIG(2)]: new Promise(done => { answer = done }) } })
  bookButton(pending.r)[0].props.onClick(); bookButton(pending.r)[0].props.onClick()
  await pending.r.settle()
  assert.deepEqual(pending.calls.map(c => c.url), [ELIG(2)], 'the double click made one query')
  assert.equal(bookButton(pending.r)[0].props.disabled, true)
  assert.equal(bookButton(pending.r)[0].props['aria-busy'], true)
  assert.equal(pending.r.text(bookButton(pending.r)[0]), 'Kontrol ediliyor…')
  assert.equal(closeButton(pending.r).props.disabled, undefined, 'the sheet can still be closed')
  answer({ body: { eligible: false, reason: 'Bu serviste ilk yıkama hakkını kullandın' } })
  await pending.r.settle()
  assert.equal(pending.log.some(l => l.startsWith('dismiss')), false, 'not gone on')
  const alerts = pending.r.find(n => n.props.role === 'alert')
  assert.equal(alerts.length, 1)
  assert.equal(pending.r.text(alerts[0]), 'Bu serviste ilk yıkama hakkını kullandın', 'the server\'s text, as mobile shows it')
  assert.equal(bookButton(pending.r)[0].props.disabled, true, 'the refused campaign cannot be asked again from this sheet')
  assert.equal(pending.r.text(bookButton(pending.r)[0]), 'Randevu Al')
})
test('discount sheet → booking: a guest is never asked; a session change while the answer is out drops it', async () => {
  const guest = await sheet({ campaigns: [first], signedIn: false, session: '' })
  bookButton(guest.r)[0].props.onClick()
  await guest.r.settle()
  assert.deepEqual(guest.calls, [], 'no query for a guest')
  assert.deepEqual(guest.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=4&campaign=2'])
  let answer
  const changed = await sheet({ campaigns: [first], rights: mine, answers: { [ELIG(2)]: new Promise(done => { answer = done }) } })
  bookButton(changed.r)[0].props.onClick()
  await changed.r.settle()
  assert.deepEqual(changed.calls.map(c => c.url), [ELIG(2)])
  changed.signOut()
  answer({ body: { eligible: false, reason: 'Başka hesabın cevabı' } })
  await changed.r.settle()
  assert.equal(changed.log.some(l => l.startsWith('dismiss')), false, 'not gone on')
  assert.equal(changed.r.find(n => n.props.role === 'alert').length, 0, 'nothing of the old account is shown')
  assert.equal(bookButton(changed.r)[0].props.disabled, false, 'busy is over')
})
test('discount sheet → booking: another tab\'s login is asked for its session; another tab\'s logout goes on as a guest', async () => {
  const clicks = []
  const changed = await sheet({ campaigns: [first], signedIn: false, session: '', rights: mine, api: async (path, method, data, jwt) => { clicks.push([path, jwt]); return {} } })
  changed.signIn('u')
  await changed.r.settle()
  assert.equal(bookButton(changed.r)[0].props.disabled, false, 'the button is not shown as unavailable')
  bookButton(changed.r)[0].props.onClick()
  await changed.r.settle()
  assert.deepEqual(changed.calls.map(c => [c.url, c.init.headers.Authorization]), [[ELIG(2), 'Bearer u']], 'the server decides for the account signed in now')
  assert.deepEqual(clicks, [['/api/home?kind=click&id=2', 'u']], 'the click is counted for that account')
  assert.deepEqual(changed.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=4&campaign=2'], 'not a silent no-op: gone on to booking')
  const out = await sheet({ campaigns: [first], rights: mine, api: async (path, method, data, jwt) => { clicks.push([path, jwt]); return {} } })
  out.signOut()
  await out.r.settle()
  bookButton(out.r)[0].props.onClick()
  await out.r.settle()
  assert.deepEqual(out.calls, [], 'signed out meanwhile: a guest, nothing is asked')
  assert.deepEqual(clicks.at(-1), ['/api/home?kind=click&id=2', ''], 'the click carries no old session')
  assert.deepEqual(out.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=4&campaign=2'])
})

// ---- the same decision on a flash story (src/app/(panel)/oto-yikama/FlashStories.tsx) ----
async function stories({ signedIn = true, answers = {} } = {}) {
  const log = [], calls = []
  let session = signedIn ? 't' : ''
  const story = { id: 42, title: 'Kış', campaignType: 'happy_hours', applicableServices: ['dis_yikama'], discountType: 'fixed_amount', discountValue: 50,
    service: { id: 7, name: 'Servis', image: null, location: '', sample: false }, background: null, image: null, gradient: ['#11998e', '#38ef7d'], prices: null, createdAt: new Date().toISOString() }
  const r = createRenderer({
    stubs: {
      '@/components/icons': icons,
      './FlashStories.module.css': { default: new Proxy({}, { get: (_, key) => String(key) }) },
      '@/components/layout/useHomePanel': { useHomePanel: () => ({ ref: { current: null }, leaving: false, dismiss(url) { log.push(url ? 'dismiss ' + url : 'dismiss') } }) },
      '@/lib/mobil': { api: async (path, method, data, jwt) => { calls.push({ path, jwt }); return path.startsWith('/api/home?kind=round') ? { data: [story] } : {} }, token: () => session },
    },
    globals: {
      AbortSignal, Date, setInterval: () => 1, clearInterval() {}, clearTimeout() {}, performance,
      window: { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout },
      document: { addEventListener() {}, removeEventListener() {}, hidden: false },
      fetch: async (url, init) => {
        calls.push({ url, init })
        const found = await (typeof answers[url] === 'function' ? answers[url]() : answers[url] ?? { body: { eligible: true, reason: null, discount: null } })
        const status = found.status ?? 200
        return { status, ok: status < 400, headers: { get: () => null }, json: async () => found.body }
      },
    },
  })
  r.set(h(r.load(srcPath('src/app/oto-yikama/FlashStories.tsx')).default, { rounds: [{ id: 'happy_hours', type: 'happy_hours', campaignCount: 1 }], ctx: null }))
  await r.settle()
  r.find(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog')[0].props.onClick()
  await r.settle()
  return { r, log, calls, book: () => bookButton(r), signOut() { session = '' }, paused: () => r.find(n => n.props['data-paused'] !== undefined)[0].props['data-paused'] }
}
test('flash story → booking, signed in: asked once per click; allowed and unknown go on; the story waits for the answer', async () => {
  let answer
  const pending = await stories({ answers: { [ELIG(42)]: new Promise(done => { answer = done }) } })
  assert.equal(pending.book().length, 1)
  pending.book()[0].props.onClick(); pending.book()[0].props.onClick()
  await pending.r.settle()
  assert.deepEqual(pending.calls.filter(c => c.url).map(c => c.url), [ELIG(42)], 'the double click made one query')
  assert.equal(pending.calls.find(c => c.url === ELIG(42)).init.headers.Authorization, 'Bearer t')
  assert.equal(pending.book()[0].props.disabled, true)
  assert.equal(pending.book()[0].props['aria-busy'], true)
  assert.equal(pending.r.text(pending.book()[0]), 'Kontrol ediliyor…')
  assert.equal(pending.paused(), true, 'the story does not move on while the answer is out')
  assert.equal(closeButton(pending.r).props.disabled, undefined)
  assert.deepEqual(pending.log, [])
  answer({ body: { eligible: true, reason: null, discount: null } })
  await pending.r.settle()
  assert.deepEqual(pending.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=7&campaign=42'])
  assert.ok(pending.calls.some(c => c.path === '/api/home?kind=click&id=42'), 'the click is still counted')
  assert.equal(pending.r.find(n => n.props.role === 'alert').length, 0)
  for (const [name, make] of [
    ['502', () => ({ status: 502, body: { message: 'Kampanya uygunluğu doğrulanamadı.' } })],
    ['network', () => Promise.reject(Error('ağ'))],
  ]) {
    const unknown = await stories({ answers: { [ELIG(42)]: make } })
    unknown.book()[0].props.onClick()
    await unknown.r.settle()
    assert.deepEqual(unknown.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=7&campaign=42'], name)
    assert.equal(unknown.r.find(n => n.props.role === 'alert').length, 0, name)
  }
})
test('flash story → booking, signed in: denied stays on the story and shows the server\'s reason as an alert', async () => {
  const denied = await stories({ answers: { [ELIG(42)]: { body: { eligible: false, reason: 'Bu kampanyayı daha önce kullandınız' } } } })
  denied.book()[0].props.onClick()
  await denied.r.settle()
  assert.deepEqual(denied.log, [], 'not gone on')
  assert.equal(denied.calls.some(c => c.path === '/api/home?kind=click&id=42'), false, 'no click for a refused campaign')
  const alerts = denied.r.find(n => n.props.role === 'alert')
  assert.equal(alerts.length, 1)
  assert.equal(denied.r.text(alerts[0]), 'Bu kampanyayı daha önce kullandınız', 'the server\'s text, as mobile shows it')
  assert.equal(denied.book()[0].props.disabled, true, 'the refused story cannot be asked again')
  assert.equal(denied.r.text(denied.book()[0]).trim(), 'Randevu Al')
  assert.equal(denied.paused(), false, 'the story goes on')
})
test('flash story → booking: a guest is never asked; a session change while the answer is out drops it', async () => {
  const guest = await stories({ signedIn: false })
  guest.book()[0].props.onClick()
  await guest.r.settle()
  assert.deepEqual(guest.calls.filter(c => c.url), [], 'no query for a guest')
  assert.deepEqual(guest.log.filter(l => l.startsWith('dismiss')), ['dismiss /randevu?serviceId=7&campaign=42'])
  let answer
  const changed = await stories({ answers: { [ELIG(42)]: new Promise(done => { answer = done }) } })
  changed.book()[0].props.onClick()
  await changed.r.settle()
  assert.deepEqual(changed.calls.filter(c => c.url).map(c => c.url), [ELIG(42)])
  changed.signOut()
  answer({ body: { eligible: false, reason: 'Başka hesabın cevabı' } })
  await changed.r.settle()
  assert.deepEqual(changed.log, [], 'not gone on')
  assert.equal(changed.r.find(n => n.props.role === 'alert').length, 0, 'nothing of the old account is shown')
  assert.equal(changed.book()[0].props.disabled, false, 'busy is over')
})

test('the region card: one brand-yellow border at every width on the flat panel card (2027-01-01, the user\'s colour rule); the 44px icon seat stands beside the text, top edges level, radius 20, no coloured icon box', () => {
  const extra = read(appPath('oto-yikama/MobileExtras.tsx'))
  // 2026-12-28 (p23): the phone card carried the app's BolgeHaberKarti colours under lg; the icon is the app's own (Mci).
  // 2027-01-01: the pale gradient and the amber border went ("gradyanı kaldır", sarılar #FBC300): the panel card, a brand-yellow border at every width.
  assert.match(extra, /className=\{panel\+' !border-\[#FBC300\]\/50 !rounded-\[20px\] lg:!rounded-2xl'\}/)
  assert.doesNotMatch(extra, /border-amber-400\/50|FFE9A6|FFFBEA|bg-gradient/, 'no amber border, no gradient left on the region card')
  assert.match(extra, /<MciMapMarkerPlus size=\{28\} className="text-\[#FBC300\]" aria-hidden\/>/, 'the icon takes the brand yellow')
  assert.match(extra, /<div className="flex items-start gap-3">\s*<span className="grid size-11 shrink-0 place-items-center lg:self-center"><MciMapMarkerPlus size=\{28\} className="[^"]*" aria-hidden\/><\/span>/)
  assert.match(extra, /<h2 className="text-\[15\.5px\] leading-snug font-extrabold lg:text-base lg:leading-normal lg:font-bold">Bölgenizdeki işletmeler ekleniyor<\/h2>/)
  assert.match(extra, /<p className="mt-1 text-\[12\.5px\] leading-\[18px\] text-th-fg-sub lg:mt-0 lg:text-sm lg:leading-5">\{joined && visibility==='open'/)
})

test('madde 6: below lg the four flash rounds take the sizes of the app and fit a 360px window; the "+N" seat is grey, not purple', () => {
  const css = read(appPath('oto-yikama/FlashStories.module.css'))
  const phone = css.match(/@media \(max-width: 1023px\) \{([^}]*(?:\}[^}]*)*)\}/)[1]
  assert.match(phone, /\.rounds \{ gap: 12px \}/)
  const ring = Number(phone.match(/\.ring \{ width: (\d+)px \}/)[1]), step = Number(phone.match(/flex: 0 0 (\d+)px/)[1]), gap = Number(phone.match(/\.rounds \{ gap: (\d+)px \}/)[1])
  assert.ok(ring === 68 && step === 72, 'storyTouchable 68 of CarWashHome, the button a little wider for the label')
  assert.ok(4 * step + 3 * gap <= 360 - 32, 'all four in one row at 360px: ' + (4 * step + 3 * gap))
  assert.match(phone, /\.avatar,\.extra \{ width: 28px; height: 28px/, 'flowerPhoto 28')
  assert.match(phone, /\.extra \{ top: calc\(50% - 14px\); right: 1px; background: #5a5a5ab3/, 'flowerCounter: dark grey seat at 3 o\'clock')
  assert.doesNotMatch(css.slice(css.indexOf('@media (max-width: 1023px)')), /472f81/, 'no purple left on the phone')
  assert.match(phone, /\.count \{[^}]*min-width: 18px; height: 18px/, 'campaignCountBadge 18')
  assert.ok(css.indexOf('.extra { right: 0;display:grid;place-items:center;background:#472f81') < css.indexOf('@media (max-width: 1023px)'), 'from lg the sizes and colours are unchanged')
})
