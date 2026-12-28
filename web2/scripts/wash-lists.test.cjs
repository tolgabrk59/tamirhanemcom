// P11-B: wash lists of /servis-ara (CarWashServiceList, nearbyservices, TopRated) and the shared service data.
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer, read } = require('./_render.cjs')
const { appPath, srcFile } = require('./_paths.cjs')

const discovery = createRenderer().load(srcFile('src/lib/discovery'))
const params = query => new URLSearchParams(query)
const plain = value => JSON.parse(JSON.stringify(value))

test('view of a link: wash lists only for a plain wash link, everything else is the search', () => {
  const cases = {
    // The bare page is the nearby list (mobile CarWashHome.tsx:2222 "Yakındaki Oto Yıkamalar" → nearbyservices).
    '': 'near', 'sirala=yakinlik': 'search', 'sirala=puan': 'search',
    'tip=car_wash': 'wash', 'hizmet=dis_yikama': 'wash', 'tip=car_wash&hizmet=dis_yikama&sirala=indirim': 'wash',
    'tip=car_wash&sirala=yakinlik': 'near', 'tip=car_wash&sirala=puan': 'top', 'hizmet=dis_yikama&sirala=puan': 'top',
    'tip=car_wash&q=park': 'search', 'tip=car_wash&konum=Çorlu': 'search', 'tip=car_wash&kategori=3142': 'search', 'tip=car_wash&sirala=puan&q=x': 'search',
    'tip=industrial': 'search', 'tip=all': 'search', 'tip=industrial&hizmet=dis_yikama': 'search', 'tip=roadside&sirala=yakinlik': 'search',
  }
  for (const [query, view] of Object.entries(cases)) assert.equal(discovery.listView(params(query)), view, query)
})

test('bare page: the nearby list loads by itself like mobile; the map, chips and list come first, the filters open in a window', async () => {
  const view = await open('')
  assert.equal(view.title(), 'Yakındaki Oto Yıkamalar')
  // nearbyservices.tsx:296-364 — the mount asks for the location and loads the list without waiting for it.
  assert.ok(view.requests.some(url => url.includes('catalog=nearby')), 'the nearby catalog is requested on mount')
  assert.ok(view.state.position, 'the location is asked on mount')
  assert.match(view.text(), /13 oto yıkama bulundu/)
  assert.equal(view.names().length, 13, 'the list is there without a search button')
  assert.equal(view.page.find(n => n.type === 'map-stub').length, 1, 'the map is on the page')
  assert.match(view.text(), /En yakınEn yüksek puanEn uygun fiyat/, 'the sort chips')
  assert.equal(view.page.find(n => n.type === 'form').length, 0, 'no inline filter form on the landing')
  assert.equal(view.page.find(n => n.type === 'dialog').length, 0, 'the filter window is closed')
  await view.click('Filtreler')
  const dialog = view.page.find(n => n.type === 'dialog')[0]
  assert.equal(view.page.find(n => n.type === 'form').length, 1, 'the filters are in the window')
  assert.equal(dialog.props['aria-labelledby'], view.page.find(n => n.type === 'h2' && view.page.text(n) === 'Filtreler')[0].props.id)
  const searchInput = () => view.page.find(n => n.type === 'input' && n.props.placeholder === 'Servis adı veya hizmet ara...')[0]
  assert.ok(dialog.place.length < searchInput().place.length && searchInput().place.startsWith(dialog.place), 'the search field is inside the window')
  view.page.find(n => n.type === 'button' && n.props['aria-label'] === 'Kapat')[0].props.onClick()
  await view.page.settle()
  assert.equal(view.page.find(n => n.type === 'dialog').length, 0, 'closed')
  // "Ara" in the window applies the filters on the search page with the same state, no reload.
  await view.click('Filtreler')
  searchInput().props.onChange({ target: { value: 'motor' } })
  await view.page.settle()
  const before = view.requests.length
  await view.page.submit(view.page.find(n => n.type === 'form')[0])
  await view.page.settle()
  assert.equal(view.page.find(n => n.type === 'dialog').length, 0, 'the window closes on "Ara"')
  assert.match(view.title(), /Servis Ara/, 'the filter search page')
  const sent = view.requests.slice(before).find(url => url.startsWith('/api/services/search'))
  assert.ok(sent && sent.includes('q=motor'), 'the typed text is what was searched: ' + sent)
  assert.ok(!sent.includes('catalog='), 'a filtered search is not the nearby catalog: ' + sent)
  assert.equal(view.page.find(n => n.type === 'form').length, 1, 'the search page keeps its form')
  assert.equal(view.page.find(n => n.type === 'dialog').length, 0)
})

test('one location button: the filter form asks for the precise location only (nearbyservices.tsx konumuAc); no IP city detection', async () => {
  const view = await open('q=motor')
  assert.equal(view.page.find(n => n.type === 'button' && /^Konum/.test(view.page.text(n))).length, 1, 'a single location button')
  assert.match(view.text(), /Konumumu kullan/)
  assert.doesNotMatch(view.text(), /otomatik tespit/i)
  assert.ok(!view.requests.some(url => url.includes('api/geolocation')), 'no IP geolocation call')
  await view.click('Konumumu kullan')
  assert.ok(view.state.position, 'the browser is asked for the position')
  view.state.position.no()
  await view.page.settle()
  assert.match(view.text(), /Konum izni yok/, 'a refusal keeps the list and says so; the button can be pressed again')
  const again = view.page.find(n => n.type === 'button' && /^Konum/.test(view.page.text(n)))[0]
  assert.equal(again.props.disabled, false)
})

test('top list: fair score with m=3, rank independent of the filter, unrated only under Tümü and last', () => {
  const services = [
    { id: 1, rating: 5, rating_count: 1, distance: 9 }, { id: 2, rating: 4.8, rating_count: 40 },
    { id: 3, rating: 3.9, rating_count: 50, distance: 1 }, { id: 4, rating: null, rating_count: null }, { id: 5, rating: 4, rating_count: null },
  ]
  const review = (serviceId, value, comment = '') => ({ serviceId, value, comment, createdAt: '2026-12-20T10:00:00Z', person: 'Ad S.', verified: false })
  const ranking = discovery.topRated(services, [review(2, 5), review(2, 4, 'yeni'), review(2, 1, 'eski'), review(5, 4), review(5, 4)])
  const mean = (5 + 4.8 * 40 + 3.9 * 50 + 4 * 2) / 93
  const fair = (r, n) => (n * r + 3 * mean) / (n + 3)
  const expected = [[1, 5, 1], [2, 4.8, 40], [3, 3.9, 50], [5, 4, 2]].sort((a, b) => fair(b[1], b[2]) - fair(a[1], a[2])).map(row => row[0])
  assert.equal(expected[0], 2, 'forty 4.8 reviews beat a single 5')
  assert.deepEqual(ranking.rated.map(s => s.id), expected)
  assert.deepEqual(ranking.rated.map(s => s.rank), [1, 2, 3, 4])
  assert.equal(ranking.rated.find(s => s.id === 5).rating_count, 2, 'the count falls back to the loaded ratings')
  const second = ranking.rated.find(s => s.id === 2)
  assert.deepEqual(second.bars, [1, 0, 0, 1, 1])
  assert.equal(second.latest.comment, 'yeni', 'newest written review')
  const ids = filter => discovery.topFilter(ranking, filter).map(s => s.id)
  assert.deepEqual(ids('all'), [...expected, 4])
  assert.deepEqual(ids('four').sort(), [1, 2, 5])
  assert.deepEqual(ids('reviews'), [3, 2, 5, 1])
  assert.deepEqual(ids('near').slice(0, 2), [3, 1])
  assert.equal(discovery.topFilter(ranking, 'near')[0].rank, ranking.rated.find(s => s.id === 3).rank)
})

test('relative review dates', () => {
  const now = Date.parse('2026-12-23T12:00:00Z'), ago = days => new Date(now - days * 86400000).toISOString()
  assert.deepEqual([0, 3, 15, 65, 800].map(days => discovery.relativeDate(ago(days), now)), ['bugün', '3 gün önce', '2 hafta önce', '2 ay önce', '2 yıl önce'])
  assert.equal(discovery.relativeDate('', now), '')
})

// ---- API ----
function route(file, fetch, env = {}) {
  const stubs = {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/cache/cache-manager': { cachedFetch: (_key, load) => load() },
    '@/lib/cache/keys': { CACHE_KEYS: { services: {} }, buildKey: () => 'k' },
    '@/lib/auth': { getJwtFromRequest: () => '' },
  }
  return createRenderer({ stubs, globals: { fetch, process: { env: { STRAPI_API_URL: 'https://mock.invalid/api', STRAPI_API_TOKEN: 'server-fixture', ...env } } } }).load(appPath(file))
}
async function ratings(fetch, headers = {}) {
  const request = new Request('https://web.invalid/api/mobil?path=ratings/car-wash', { headers })
  Object.defineProperty(request, 'nextUrl', { value: new URL(request.url) })
  const response = await route('api/mobil/route.ts', fetch).GET(request)
  return { status: response.status, body: await response.json() }
}
const rating = (id, user, extra = {}) => ({ id, attributes: {
  value: 5, comment: ' Temiz ', createdAt: '2026-12-01T00:00:00Z', service: { data: { id: 7 } }, appointment: { data: { id: 3 } },
  user: { data: user && { id: 90, attributes: user } }, ...extra,
} })

test('ratings/car-wash: guest access, shape, name rule, no username and no server token', async () => {
  const calls = []
  const upstream = async (url, options) => { calls.push([new URL(url), options]); return Response.json({ data: [
    rating(1, { name: 'Ayşe', surname: 'ışık', username: 'gizli1' }), rating(2, { name: 'Can', username: 'gizli2' }),
    rating(3, { name: 'gizli3', username: 'gizli3' }), rating(4, null, { appointment: { data: null }, comment: null }),
    rating(5, { name: 'X' }, { value: 9 }), rating(6, { name: 'X' }, { service: { data: null } }),
  ] }) }
  const { status, body } = await ratings(upstream)
  assert.equal(status, 200)
  assert.deepEqual(body.data.map(r => r.person), ['Ayşe I.', 'Can', 'Müşteri', 'Müşteri'])
  assert.deepEqual(body.data[0], { serviceId: 7, value: 5, comment: 'Temiz', createdAt: '2026-12-01T00:00:00Z', person: 'Ayşe I.', verified: true })
  assert.deepEqual([body.data[3].verified, body.data[3].comment], [false, ''])
  assert.doesNotMatch(JSON.stringify(body), /gizli|username/)
  const [url, options] = calls[0]
  assert.equal(url.pathname, '/api/ratings')
  assert.equal(url.searchParams.get('filters[service][service_type][$eq]'), 'car_wash')
  assert.equal(url.searchParams.get('sort'), 'createdAt:desc')
  assert.equal(url.searchParams.get('pagination[pageSize]'), '100')
  assert.equal(new Headers(options.headers).get('authorization'), null, 'a guest request carries no token at all')
  await ratings(upstream, { Authorization: 'Bearer visitor' })
  assert.equal(new Headers(calls[1][1].headers).get('authorization'), 'Bearer visitor')
})

test('ratings/car-wash: every upstream failure is an empty list', async () => {
  for (const upstream of [async () => { throw Error('down') }, async () => new Response('{}', { status: 403 }), async () => Response.json({ data: null }), async () => new Response('<html>')])
    assert.deepEqual(await ratings(upstream), { status: 200, body: { data: [] } })
})

const ROW = { id: 7, attributes: {
  name: 'Park', location: 'Merkez', district: 'Çorlu', neighborhood: 'Reşadiye', city: 'Tekirdağ', phone: 5551112233, service_type: 'car_wash', categories: { data: [] },
  supported_vehicles: { brands: [{ brand: 'Toyota' }, { brand: 'Toyota' }, { brand: 'Fiat' }] }, success_rate: 0, avg_response_time_minutes: 12, unique_customer_count: 4, experience_years: 9,
} }

test('wash catalog: a guest gets more than the 20 rows the endpoint returns by default', async () => {
  let called
  const { GET } = route('api/services/search/route.ts', async (url, options) => { called = [String(url), new Headers(options.headers)]; return Response.json({ data: [ROW] }) })
  assert.equal((await (await GET(new Request('https://web.invalid/?categoryType=car_wash&catalog=wash'))).json()).count, 1)
  assert.equal(called[0], 'https://mock.invalid/api/services/car-wash?limit=100')
  assert.equal(called[1].get('authorization'), null)
})

test('search and [id]: new fields are returned, the phone is not', async () => {
  const search = await (await route('api/services/search/route.ts', async () => Response.json({ data: [ROW] })).GET(new Request('https://web.invalid/?categoryType=car_wash'))).json()
  const row = search.data[0]
  assert.deepEqual([row.location, row.district, row.neighborhood, row.city, row.supported_vehicles], ['Merkez', 'Çorlu', 'Reşadiye', 'Tekirdağ', ['Toyota', 'Fiat']])
  assert.doesNotMatch(JSON.stringify(search), /phone|5551112233/)

  const detail = async attributes => (await (await route('api/services/[id]/route.ts', async () => Response.json({ data: { id: 7, attributes } }))
    .GET(new Request('https://web.invalid/'), { params: Promise.resolve({ id: '7' }) })).json()).data.attributes
  const full = await detail(ROW.attributes)
  const { supported_vehicles, service_type, neighborhood, success_rate, avg_response_time_minutes, unique_customer_count, experience_years } = full
  assert.deepEqual({ supported_vehicles, service_type, neighborhood, success_rate, avg_response_time_minutes, unique_customer_count, experience_years }, {
    supported_vehicles: ['Toyota', 'Fiat'], service_type: 'car_wash', neighborhood: 'Reşadiye', success_rate: 0, avg_response_time_minutes: 12, unique_customer_count: 4, experience_years: 9,
  })
  assert.doesNotMatch(JSON.stringify(full), /phone|5551112233/)
  assert.equal(full.accepts_walk_in, false, 'absent is not a promise')
  const bare = await detail({ name: 'Boş', accepts_walk_in: true })
  assert.equal(bare.accepts_walk_in, true)
  assert.deepEqual(bare.supported_vehicles, [])
  for (const key of ['service_type', 'neighborhood', 'success_rate', 'avg_response_time_minutes', 'unique_customer_count', 'experience_years']) assert.equal(bare[key], null, key)
})

// ---- P18 §4.6: Strapi is called the way the mobile app calls it: the visitor's own JWT or nothing, never the server token ----
const SERVER = 'server-fixture'
const realAuth = createRenderer().load(srcFile('src/lib/auth'))
// Like route(), but with the real session reader, a chosen cache and a captured console.
function mobileRoute(file, fetch, { env = {}, cachedFetch = (_key, load) => load(), logs = [] } = {}) {
  const stubs = {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/cache/cache-manager': { cachedFetch },
    '@/lib/cache/keys': { CACHE_KEYS: { services: {} }, buildKey: (...parts) => parts.join(':') },
    '@/lib/auth': realAuth,
  }
  const log = (...args) => logs.push(args.map(String).join(' '))
  return createRenderer({ stubs, globals: { fetch, console: { log, warn: log, error: log }, process: { env: { STRAPI_API_URL: 'https://mock.invalid/api', STRAPI_API_TOKEN: SERVER, ...env } } } }).load(appPath(file))
}
// Answers in order (the last one repeats); every call is recorded with its Authorization header.
function upstream(...answers) {
  const calls = []
  const fetch = async (url, options = {}) => {
    const headers = options.headers || {}
    calls.push({ url: String(url), options, sent: Object.keys(headers), authorization: new Headers(headers).get('authorization') })
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (answer instanceof Error) throw answer
    return typeof answer === 'number' ? new Response('{}', { status: answer }) : Response.json(answer)
  }
  return { calls, fetch }
}
const noCredential = call => { assert.equal(call.authorization, null); assert.ok(!call.sent.some(name => name.toLowerCase() === 'authorization'), 'no Authorization header at all') }
const visitor = (jwt, url = 'https://web.invalid/') => new Request(url, { headers: jwt ? { Authorization: 'Bearer ' + jwt } : {} })
const detailOf = (GET, jwt, id = '7') => GET(visitor(jwt), { params: Promise.resolve({ id }) })
const SHOP = { data: { id: 7, attributes: { name: 'Park' } } }
const DETAIL_URL = 'https://mock.invalid/api/services/7?populate[working_hours][populate]=*&populate[ProfilePicture]=*&populate[gallery]=*&populate[categories]=*&populate[discounts]=*'

test('[id] mobile parity: a signed-in visitor is asked with their own JWT, a guest with no credential, the server token never', async () => {
  for (const env of [{}, { STRAPI_API_TOKEN: undefined }]) {
    const { calls, fetch } = upstream(SHOP)
    const { GET } = mobileRoute('api/services/[id]/route.ts', fetch, { env })
    const signed = await detailOf(GET, 'visitor-jwt')
    assert.equal(signed.status, 200, 'works with and without a server token in the environment')
    assert.equal(signed.headers.get('cache-control'), 'private, no-store', 'an answer read with a session is never stored')
    assert.deepEqual([calls[0].url, calls[0].authorization], [DETAIL_URL, 'Bearer visitor-jwt'])
    const guest = await detailOf(GET, null)
    assert.equal(guest.status, 200, 'the guest page of the web works without any token')
    assert.deepEqual((await guest.json()).data.attributes.name, 'Park')
    assert.equal(calls[1].url, DETAIL_URL)
    noCredential(calls[1])
    assert.equal(calls.length, 2)
    for (const call of calls) {
      assert.deepEqual([call.options.cache, call.options.redirect], ['no-store', 'error'])
      assert.doesNotMatch(JSON.stringify(call.options.headers || {}), new RegExp(SERVER))
    }
  }
})

test('[id] mobile parity: an expired session is retried once as a guest; a refusal is a clean error, never a 500', async () => {
  const run = async (jwt, ...answers) => {
    const { calls, fetch } = upstream(...answers)
    const response = await detailOf(mobileRoute('api/services/[id]/route.ts', fetch).GET, jwt)
    return { calls, status: response.status, body: await response.json() }
  }
  const refused = { success: false, error: 'Servis yüklenemedi' }
  const expired = await run('expired-jwt', 401, SHOP)
  assert.deepEqual([expired.status, expired.body.success, expired.body.data.attributes.name], [200, true, 'Park'])
  assert.equal(expired.calls.length, 2, 'exactly one retry')
  assert.equal(expired.calls[0].authorization, 'Bearer expired-jwt')
  noCredential(expired.calls[1])
  assert.deepEqual([expired.calls[1].url, expired.calls[1].options.redirect, expired.calls[1].options.cache], [DETAIL_URL, 'error', 'no-store'])

  const closed = await run('expired-jwt', 401, 401, SHOP)
  assert.deepEqual([closed.status, closed.body, closed.calls.length], [403, refused, 2], 'the guest retry is the last one')
  for (const status of [401, 403]) {
    const guest = await run(null, status, SHOP)
    assert.deepEqual([guest.status, guest.body, guest.calls.length], [403, refused, 1], 'guest ' + status)
    noCredential(guest.calls[0])
  }
  const forbidden = await run('visitor-jwt', 403, SHOP)
  assert.deepEqual([forbidden.status, forbidden.body, forbidden.calls.length], [403, refused, 1], 'only a 401 means the session is gone')
  // The answers that already existed keep their status and text.
  assert.deepEqual([await run(null, 404), await run('visitor-jwt', 404)].map(r => [r.status, r.body, r.calls.length]), Array(2).fill([404, { success: false, error: 'Servis bulunamadı' }, 1]))
  assert.deepEqual([await run(null, 500), await run('visitor-jwt', 502)].map(r => [r.status, r.body, r.calls.length]), Array(2).fill([500, { success: false, error: 'Sunucu hatası' }, 1]))
  const empty = await run(null, { data: null })
  assert.deepEqual([empty.status, empty.body], [404, { success: false, error: 'Servis bulunamadı' }])
})

test('[id] mobile parity: discounts stay asked for and default to an empty list; the session never reaches a log', async () => {
  const { calls, fetch } = upstream(SHOP)
  const attrs = (await (await detailOf(mobileRoute('api/services/[id]/route.ts', fetch).GET, null)).json()).data.attributes
  assert.match(calls[0].url, /&populate\[discounts\]=\*$/, 'the web keeps asking for discounts')
  assert.deepEqual([attrs.discounts, attrs.campaigns], [[], []], 'Strapi leaving them out is an empty list')
  const withDiscounts = upstream({ data: { id: 7, attributes: { discounts: [{ id: 1 }] } } })
  assert.deepEqual((await (await detailOf(mobileRoute('api/services/[id]/route.ts', withDiscounts.fetch).GET, null)).json()).data.attributes.discounts, [{ id: 1 }])

  const logs = []
  const failing = upstream(Object.assign(Error('Bearer secret-jwt refused'), { name: 'TypeError' }))
  const failed = await detailOf(mobileRoute('api/services/[id]/route.ts', failing.fetch, { logs }).GET, 'secret-jwt')
  assert.deepEqual([failed.status, await failed.json()], [500, { success: false, error: 'Servis yüklenemedi' }])
  assert.equal(logs.length, 1)
  assert.doesNotMatch(logs.join('\n'), /secret-jwt|Bearer/)
  assert.equal(new URL(failing.calls[0].url).origin, 'https://mock.invalid', 'the JWT only ever goes to Strapi')
})

const LIST_URL = /^https:\/\/mock\.invalid\/api\/services\?populate\[0\]=ProfilePicture&.*&pagination\[pageSize\]=100&sort=rating:desc$/
test('search mobile parity: the general list is always asked without a credential, with or without a session or a server token', async () => {
  for (const env of [{}, { STRAPI_API_TOKEN: undefined }]) for (const jwt of ['visitor-jwt', null]) {
    const { calls, fetch } = upstream({ data: [ROW] })
    const response = await mobileRoute('api/services/search/route.ts', fetch, { env }).GET(visitor(jwt, 'https://web.invalid/?categoryType=car_wash'))
    assert.deepEqual([response.status, (await response.json()).count], [200, 1])
    assert.equal(calls.length, 1)
    assert.match(calls[0].url, LIST_URL)
    noCredential(calls[0])
    assert.doesNotMatch(JSON.stringify(calls[0].options.headers), new RegExp(SERVER + '|visitor-jwt'))
    assert.deepEqual([calls[0].options.cache, calls[0].options.redirect, calls[0].options.signal instanceof AbortSignal], ['no-store', 'error', true])
  }
})

test('search mobile parity: the shared cache is only ever filled by a request without a credential', async () => {
  const store = new Map(), inside = []
  const { calls, fetch } = upstream({ data: [ROW] })
  const cachedFetch = async (key, load) => {
    if (!store.has(key)) { const from = calls.length; store.set(key, await load()); inside.push(...calls.slice(from)) }
    return store.get(key)
  }
  const { GET } = mobileRoute('api/services/search/route.ts', fetch, { cachedFetch })
  const names = async (jwt, query) => (await (await GET(visitor(jwt, 'https://web.invalid/?' + query))).json()).data.map(row => row.name)
  assert.deepEqual(await names('first-visitor', 'categoryType=car_wash'), ['Park'], 'a signed-in visitor fills the cache')
  assert.deepEqual(await names('second-visitor', 'categoryType=car_wash'), ['Park'])
  assert.deepEqual(await names(null, 'q=Park'), ['Park'])
  assert.deepEqual([store.size, inside.length, calls.length], [1, 1, 1], 'one key, one upstream request, shared by everyone')
  noCredential(inside[0])
  // The lists that carry the visitor's JWT never pass through the cache.
  for (const query of ['categoryType=car_wash&catalog=wash', 'categoryType=car_wash&catalog=nearby', 'wash=1&vehicleType=suv']) {
    await names('first-visitor', query)
    assert.equal(calls.at(-1).authorization, 'Bearer first-visitor', query)
  }
  assert.deepEqual([store.size, inside.length, calls.length], [1, 1, 4])
})

test('search mobile parity: an expired session on the wash and nearby lists is retried once as a guest', async () => {
  const failed = { success: false, error: 'Servisler yüklenemedi' }
  for (const query of ['categoryType=car_wash&catalog=wash', 'categoryType=car_wash&catalog=nearby', 'wash=1&vehicleType=suv']) {
    const run = async (jwt, ...answers) => {
      const { calls, fetch } = upstream(...answers)
      const response = await mobileRoute('api/services/search/route.ts', fetch).GET(visitor(jwt, 'https://web.invalid/?' + query))
      return { calls, status: response.status, body: await response.json(), cache: response.headers.get('cache-control') }
    }
    const rows = { data: [{ id: 7, attributes: { name: 'Park', service_type: 'car_wash', car_wash_pricing: {} } }] }
    const expired = await run('expired-jwt', 401, rows)
    assert.deepEqual([expired.status, expired.body.count, expired.cache, expired.calls.length], [200, 1, 'private, no-store', 2], query)
    assert.equal(expired.calls[0].authorization, 'Bearer expired-jwt')
    noCredential(expired.calls[1])
    assert.equal(expired.calls[1].url, expired.calls[0].url, 'the same list')
    assert.deepEqual([expired.calls[1].options.redirect, expired.calls[1].options.signal instanceof AbortSignal], ['error', true])
    const closed = await run('expired-jwt', 401, 401, rows)
    assert.deepEqual([closed.status, closed.body, closed.calls.length], [500, failed, 2], 'the guest retry is the last one')
    const guest = await run(null, 401, rows)
    assert.deepEqual([guest.status, guest.body, guest.calls.length], [500, failed, 1], 'a guest has nothing to retry')
    const forbidden = await run('visitor-jwt', 403, rows)
    assert.deepEqual([forbidden.status, forbidden.body, forbidden.calls.length], [500, failed, 1], 'only a 401 means the session is gone')
  }
  const general = upstream(401, { data: [ROW] })
  const response = await mobileRoute('api/services/search/route.ts', general.fetch).GET(visitor('expired-jwt', 'https://web.invalid/?categoryType=car_wash'))
  assert.deepEqual([response.status, await response.json(), general.calls.length], [500, failed, 1], 'the general list was already asked as a guest')
})

// A public role without the relation permission makes Strapi drop `categories` silently; every untyped
// business would then be classified as Oto Servis and that wrong list would be cached for everyone.
test('search: a general list whose rows all lack the categories field is refused and never cached', async () => {
  const failed = { success: false, error: 'Servisler yüklenemedi' }
  const bare = id => ({ id, attributes: { name: 'Park ' + id } })
  const withField = (id, categories) => ({ id, attributes: { name: 'Park ' + id, categories } })
  const setup = (...answers) => {
    const store = new Map(), logs = [], up = upstream(...answers)
    // Like the real cachedFetch: a loader that throws stores nothing.
    const cachedFetch = async (key, load) => { if (!store.has(key)) store.set(key, await load()); return store.get(key) }
    const { GET } = mobileRoute('api/services/search/route.ts', up.fetch, { cachedFetch, logs })
    const ask = async (query = '') => { const response = await GET(visitor(null, 'https://web.invalid/?' + query)); return { status: response.status, body: await response.json() } }
    return { store, logs, calls: up.calls, ask }
  }
  const stripped = setup({ data: [bare(1), { id: 2, name: 'Düz' }] }, { data: [withField(1, { data: [{ id: 3142, attributes: { name: 'Oto Yıkama' } }] })] })
  assert.deepEqual(await stripped.ask('categoryType=industrial'), { status: 500, body: failed }, 'a visible error, not a silently wrong list')
  assert.equal(stripped.store.size, 0, 'nothing was cached')
  assert.equal(stripped.logs.length, 1, 'one log line')
  assert.match(stripped.logs[0], /categories/i)
  assert.doesNotMatch(stripped.logs[0], /Bearer|mock\.invalid|server-fixture/)
  const healthy = await stripped.ask()
  assert.deepEqual([healthy.status, healthy.body.data.map(row => row.categories)], [200, [['Oto Yıkama']]], 'the next healthy answer is served')
  assert.deepEqual([stripped.store.size, stripped.calls.length, stripped.logs.length], [1, 2, 1], 'and cached')
  await stripped.ask()
  assert.equal(stripped.calls.length, 2, 'from the cache')

  // The field is present but empty: a business without categories, a valid answer.
  for (const empty of [{ data: [] }, [], null]) {
    const valid = setup({ data: [withField(1, empty), withField(2, empty)] })
    const answer = await valid.ask('categoryType=industrial')
    assert.deepEqual([answer.status, answer.body.count, valid.store.size, valid.logs.length], [200, 2, 1, 0], JSON.stringify(empty))
  }
  const mixed = setup({ data: [bare(1), withField(2, { data: [] }), { id: 3, name: 'Düz', categories: [] }] })
  assert.deepEqual([(await mixed.ask()).body.count, mixed.store.size, mixed.logs.length], [3, 1, 0], 'some rows with the field: as before')
  const none = setup({ data: [] })
  assert.deepEqual([(await none.ask()).body.count, none.store.size, none.logs.length], [0, 1, 0], 'an empty list is not a stripped one')
})

test('search: the wash and nearby lists are not held to the categories rule', async () => {
  const rows = { data: [{ id: 7, attributes: { name: 'Park', service_type: 'car_wash', car_wash_pricing: {} } }] }
  for (const query of ['categoryType=car_wash&catalog=wash', 'categoryType=car_wash&catalog=nearby', 'wash=1&vehicleType=suv', 'wash=1']) {
    const logs = [], up = upstream(rows)
    const response = await mobileRoute('api/services/search/route.ts', up.fetch, { logs }).GET(visitor(null, 'https://web.invalid/?' + query))
    assert.deepEqual([response.status, (await response.json()).count, logs.length], [200, 1, 0], query)
  }
})

test('[id]: only a plain number reaches the Strapi request, and a redirect is refused', async () => {
  const calls = []
  const { GET } = route('api/services/[id]/route.ts', async (url, options) => { calls.push([String(url), options]); return Response.json({ data: { id: 7, attributes: {} } }) })
  const status = async id => (await GET(new Request('https://web.invalid/'), { params: Promise.resolve({ id }) })).status
  for (const id of ['../baska-uc', '..%2Fbaska-uc', '7/../../users', '7?populate=*', '0', '07', '-1', '1e3', '7 ', '7\n', '', '1'.repeat(16)]) assert.equal(await status(id), 404, JSON.stringify(id))
  assert.equal(calls.length, 0, 'nothing was requested')
  assert.equal(await status('7'), 200)
  assert.match(calls[0][0], /^https:\/\/mock\.invalid\/api\/services\/7\?/)
  assert.equal(calls[0][1].redirect, 'error')
})

test('[id]: a day without hours stays unknown ("—"), a holiday stays a holiday, and neither can be booked', async () => {
  const week = { monday: { open: '09:00:00.000', close: '18:00:00.000', closed: false }, tuesday: { open: null, close: null, closed: true }, wednesday: null, thursday: { open: null, close: null, closed: false }, friday: { open: '', close: null }, saturday: { open: '10:00', close: null } }
  const { GET } = route('api/services/[id]/route.ts', async () => Response.json({ data: { id: 7, attributes: { working_hours: week } } }))
  const attrs = (await (await GET(new Request('https://web.invalid/'), { params: Promise.resolve({ id: '7' }) })).json()).data.attributes
  assert.deepEqual(attrs.working_hours.monday, { open: '09:00', close: '18:00', closed: false, isOpen: true })
  assert.equal(attrs.working_hours.tuesday.closed, true)
  for (const day of ['wednesday', 'thursday', 'friday', 'sunday']) assert.equal(attrs.working_hours[day], null, day)
  assert.equal(attrs.working_hours.saturday.open, '10:00', 'one entered time keeps the day')
  const rules = createRenderer().load(srcFile('src/lib/serviceAvailability'))
  assert.deepEqual(plain(rules.weekHours(attrs).slice(0, 3).map(day => day.text)), ['09:00 – 18:00', 'Tatil', '—'])
  assert.equal(rules.openStatus(attrs, new Date(2026, 11, 23, 12)), null, 'a Wednesday: nothing is invented')
  assert.equal(rules.getServiceBookingInfo(attrs).bookable, true, 'the other days are still bookable')
  class Wednesday extends Date { constructor(...args) { super(...(args.length ? args : [2026, 11, 23, 12])) } }
  assert.equal(createRenderer({ globals: { Date: Wednesday } }).load(srcFile('src/lib/service-utils')).isServiceOpen(attrs.working_hours).isOpen, false)
  // The booking calendar of the detail page.
  const closed = read(appPath('servis-ara/[id]/page.tsx')).match(/const isClosed = ([^\n]+)/)[1]
  const isClosed = day => !!new Function('attrs', 'daySchedule', 'return ' + closed)(attrs, attrs.working_hours[day])
  assert.deepEqual(['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map(isClosed), [false, true, true, true, true])

  const always = (await (await route('api/services/[id]/route.ts', async () => Response.json({ data: { id: 7, attributes: { is_open_24_7: true, working_hours: { monday: { open: null, close: null, closed: false } } } } }))
    .GET(new Request('https://web.invalid/'), { params: Promise.resolve({ id: '7' }) })).json()).data.attributes
  assert.deepEqual(always.working_hours.monday, { open: null, close: null, closed: false, isOpen: true }, 'a 24/7 business is unchanged')
  assert.deepEqual([rules.openStatus(always).text, rules.getServiceBookingInfo(always).bookable], ['7/24 açık', true])
})

// ---- Page ----
const hours = { monday: { open: '09:00', close: '18:00' } }
const priced = price => ({ dis_yikama: { otomobil: { price, active: true } } })
const shop = (id, extra = {}) => ({
  id, name: 'Yıkama ' + id, location: 'Konum ' + id, district: '', neighborhood: '', city: '', address: 'Adres ' + id, pic: null, serviceTypes: ['car_wash'], categories: [],
  rating: null, rating_count: null, latitude: null, longitude: null, working_hours: hours, available: true, car_wash_pricing: null, amenities: [], ...extra,
})
const SHOPS = [
  shop(1, { rating: 5, rating_count: 1, district: 'Çorlu', latitude: 41.2, longitude: 27.8, car_wash_pricing: priced(400) }),
  shop(2, { rating: 4.8, rating_count: 40, latitude: 41.1, longitude: 27.8, car_wash_pricing: priced(250), amenities: ['Otopark'] }),
  shop(3, { available: false }), shop(4, { ornek_isletme: true }), ...Array.from({ length: 9 }, (_, i) => shop(10 + i)),
]

async function open(query, { shops = SHOPS, flags = ['car_wash'], reviews = [], fail = false, permission = 'denied', discounts = [] } = {}) {
  const requests = [], state = { fail, position: null }, listeners = {}
  const element = type => ({ children, ...props }) => jsx.jsx(type, { ...props, children })
  const fetch = async url => {
    url = String(url)
    requests.push(url)
    if (url.startsWith('/api/services/search')) return state.fail ? Response.json({ success: false, error: 'Bağlantı yok' }, { status: 500 }) : Response.json({ success: true, data: shops })
    if (url.includes('service-discounts')) return Response.json({ data: discounts })
    return Response.json({ success: true, data: [] })
  }
  const motion = new Proxy({}, { get: (_, tag) => ({ children, className }) => jsx.jsx(tag, { className, children }) })
  const page = createRenderer({
    stubs: {
      'next/navigation': { useSearchParams: () => search, useRouter: () => ({ back() {}, push() {} }), usePathname: () => '/servis-ara' },
      'next/link': { default: element('a') }, 'next/image': { default: ({ src, alt }) => jsx.jsx('img', { src, alt }) },
      'framer-motion': { motion, useInView: () => true, AnimatePresence: ({ children }) => children },
      '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null }),
      '@/lib/mobil': { token: () => '', useAccount: () => ({ account: null }), useRole: () => ({ role: 'guest' }), api: async path => { requests.push('api:' + path); if (reviews === 'fail') throw Error('down'); return { data: reviews } } },
      '@/components/ServiceMode': { useServiceMode: () => ({ enabled: flags }) },
      '@/components/service-search/BookingAccess': { BookingLink: element('a') },
      '@/components/service-search/ServiceMap': { default: props => jsx.jsx('map-stub', props) },
      '@/components/service-search/ServiceDetailPanel': { default: () => null },
      '@/lib/useRoadDistances': { useRoadDistances: () => roads },
      '@/lib/useServiceFavorites': { useServiceFavorites: () => ({ favorites: new Map(), busy: new Set(), loaded: false, toggle() {}, message: '' }) },
    },
    globals: {
      fetch,
      window: { addEventListener: (type, fn) => { (listeners[type] ??= new Set()).add(fn) }, removeEventListener: (type, fn) => listeners[type]?.delete(fn) },
      navigator: { permissions: { query: async () => ({ state: permission }) }, geolocation: { getCurrentPosition: (ok, no) => { state.position = { ok, no } } } },
    },
  })
  const search = params(query), roads = new Map()
  page.set(jsx.jsx(page.load(appPath('servis-ara/page.tsx')).default, {}))
  await page.settle()
  const heading = article => page.text(page.find((n, up) => n.type === 'h2' && up.includes(article))[0])
  const articles = () => page.find(n => n.type === 'article')
  const names = () => articles().map(n => Number(heading(n).slice(7)))
  const locate = async coords => { state.position.ok({ coords }); await page.settle() }
  const click = async label => { page.press(label); await page.settle() }
  const card = id => articles().find(n => heading(n) === 'Yıkama ' + id)
  const title = () => page.text(page.find(n => n.type === 'h1')[0])
  return { page, requests, state, listeners, names, locate, click, card, title, text: () => page.text() }
}
const hrefs = (view, id) => view.page.find((n, parents) => n.type === 'a' && parents.some(p => p === view.card(id))).map(n => n.props.href)

test('wash view: title, count, every row without paging, links, reasons and chips', async () => {
  const view = await open('tip=car_wash', { flags: ['industrial'], discounts: [{ service: { id: 2 }, discount_value: 20 }] })
  assert.equal(view.title(), 'Oto Yıkama Servisleri')
  assert.match(view.page.find(n => n.type === 'h1')[0].props.className, /\btruncate\b/)
  assert.match(view.text(), /Toplam 13 servis bulundu/)
  assert.equal(view.names().length, 13, 'no paging')
  assert.doesNotMatch(view.text(), /Sayfa \d|Ana Kategori|Şu an açık|Mesai dışı/)
  assert.equal(view.page.find(n => n.type === 'form').length, 0, 'no filter form')
  assert.deepEqual(hrefs(view, 1), ['/servis-ara/1?tip=car_wash', '/servis-ara/1?tip=car_wash', '/servis-ara/1?tip=car_wash', '/randevu?serviceId=1&tip=car_wash'], 'a closed wash flag still books')
  assert.match(view.page.text(view.card(1)), /Çorlu/)
  assert.match(view.page.text(view.card(3)), /Kapalı/)
  assert.match(view.page.text(view.card(4)), /Örnek İşletme/)
  assert.doesNotMatch(view.page.text(view.card(4)), /Sigorta/)
  assert.deepEqual(view.names().slice(0, 2), [1, 2])
  await view.click('İndirim')
  assert.equal(view.names()[0], 2)
  await view.click('Sadece İndirimli (1)')
  assert.deepEqual(view.names(), [2])
  await view.click('Yakınlık')
  assert.ok(view.state.position, 'the distance chip asks for the location')
  view.state.position.no()
  await view.page.settle()
  assert.match(view.text(), /Konum alınamadı\./)
  assert.ok(view.requests.some(url => url.includes('catalog=wash')), 'guests read the wash catalog too')
})

test('wash view: service title, empty, only-discounted and error texts; a new session reloads the list', async () => {
  const labelled = await open('hizmet=dis_yikama')
  assert.equal(labelled.title(), 'Dış Yıkama')
  assert.match(labelled.text(), /Dış Yıkama hizmeti veren 2 servis/)
  assert.match((await open('hizmet=dis_yikama', { shops: [] })).text(), /Dış Yıkama Bulunamadı.*Dış Yıkama hizmeti sunan oto yıkama servisi henüz bulunmamaktadır\./)
  assert.match((await open('tip=car_wash', { shops: [] })).text(), /Oto Yıkama Bulunamadı.*Yakınınızda oto yıkama servisi henüz bulunmamaktadır\./)
  const failed = await open('tip=car_wash', { fail: true })
  assert.match(failed.text(), /Bir Hata Oluştu.*Bağlantı yok/)
  failed.state.fail = false
  await failed.click('Tekrar Dene')
  assert.equal(failed.names().length, 13)
  const searches = () => failed.requests.filter(url => url.startsWith('/api/services/search')).length
  const before = searches()
  failed.listeners['th-auth'].forEach(run => run())
  await failed.page.settle()
  assert.equal(searches(), before + 1)
})

test('near view: location banner, order, rank badge, map summary, shops without coordinates last', async () => {
  const view = await open('tip=car_wash&sirala=yakinlik')
  assert.ok(view.requests.some(url => url.includes('catalog=nearby')))
  assert.equal(view.title(), 'Yakındaki Oto Yıkamalar')
  // wrapTitle still lets it take a second line from lg; below lg it is the app's bar title, which is cut (PanelPage PHONE_BAR).
  const nearTitle = view.page.find(n => n.type === 'h1')[0].props.className.split(' ')
  assert.equal(nearTitle.includes('truncate'), false, 'from lg the title wraps beside the map button')
  assert.ok(nearTitle.includes('max-lg:line-clamp-2') && nearTitle.includes('max-lg:text-xl'), 'on the phone bar it is the 20px title (the app\'s, PHONE_H1) on two lines at most, not cut with dots')
  assert.match(view.text(), /13 oto yıkama bulundu/)
  assert.match(view.text(), /Konumunuz bulunuyor…Size en yakın yıkamacıları sıralayalım/)
  const map = () => view.page.find(n => n.type === 'map-stub')[0].props
  assert.equal(map().summary, '13 oto yıkama')
  view.state.position.no()
  await view.page.settle()
  assert.match(view.text(), /Konum alınamadıTarayıcınızın konum iznini kontrol edip tekrar dokunun/)
  const banner = () => view.page.find(n => n.type === 'button' && /^Konum/.test(view.page.text(n)))[0]
  assert.equal(banner().props.disabled, false, 'a refusal can be tried again')
  view.state.position = null
  banner().props.onClick()
  await view.page.settle()
  assert.ok(view.state.position, 'the location is asked again')
  assert.equal(banner().props.disabled, true, 'closed only while asking')
  await view.locate({ latitude: 41.09, longitude: 27.8 })
  assert.doesNotMatch(view.text(), /Mesafeleri görmek|Konum alınamadı/)
  assert.deepEqual(view.names().slice(0, 2), [2, 1])
  assert.equal(view.names().length, 13, 'coordinate-less shops stay in the list')
  assert.match(map().summary, /^13 oto yıkama · en yakını ≈ 1,1 km$/)
  assert.match(view.page.text(view.card(2)), /En yakın4,8 \(40\).*≈ 1,1 km · ≈ 3 dk sürüş.*40 yorum.*Otopark.*250,00 ₺/)
  assert.doesNotMatch(view.page.text(view.card(1)), /En yakın/)
  assert.match(view.page.text(view.card(3)), /Randevuya kapalı.*Kapalı/)
  await view.click('En uygun fiyat')
  assert.match(view.page.text(view.card(2)), /En uygun/)
  await view.click('En yüksek puan')
  assert.deepEqual(view.names().slice(0, 2), [1, 2], 'raw rating like the mobile list')
  assert.equal(map().services[0].id, 2, 'the pins keep the distance order')
  assert.match((await open('tip=car_wash&sirala=yakinlik', { fail: true })).text(), /Tekrar Dene/)
  assert.match((await open('tip=car_wash&sirala=yakinlik', { shops: [] })).text(), /Oto Yıkama BulunamadıYakınınızda aktif oto yıkama bulunmuyor/)
})

test('map preview button: label and summary never break inside; the summary moves to its own line', () => {
  const map = read(srcFile('src/components/service-search/ServiceMap'))
  assert.match(map, /flex-1 flex-wrap [^"]*">\s*<span className="whitespace-nowrap">Haritada görüntüle<\/span>\s*<span className="whitespace-nowrap [^"]*">\{summary \?\?/)
})

test('detail heart: the text says the state, the name says the action; an unknown state is only its text; a failure without a message reads as on mobile', async () => {
  const box = tag => ({ children, ...props }) => jsx.jsx(tag, { ...props, children })
  const none = () => null
  const calls = []
  let broken = false
  // A refusal that is not an Error has no message to show: the sentence of service-detail.tsx:655.
  let refusal = null
  const api = async (path, method = 'GET') => {
    if (!path.startsWith('/api/favorites')) return { data: [] }
    calls.push(method + ' ' + path)
    if (broken) throw new Error('Bağlantı yok.')
    if (refusal) throw refusal
    return { favoriteId: method === 'POST' ? 91 : null, message: 'Tamam' }
  }
  const service = { id: 5, attributes: { name: 'Parlak Yıkama', serviceTypes: ['car_wash'], available: true, categories: [] } }
  const page = createRenderer({
    stubs: {
      'next/link': { default: box('a') }, 'next/image': { default: none },
      'next/navigation': { useParams: () => ({ id: '5' }), useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {} }) },
      '@/components/service-search/BookingAccess': { BookingLink: box('a'), useBookingAccess: () => ({ allow: () => true }) },
      '@/components/ServiceMode': { useServiceMode: () => ({ enabled: ['car_wash'] }) },
      '@/components/service-search/ServiceMap': { default: none }, '@/components/ReportReview': { default: none },
      '@/components/panel/PanelPage': { default: box('main') }, '@/components/panel/useGoBack': { useGoBack: () => none },
      '@/components/layout/useHomePanel': { useHomePanel: () => ({ ref: {}, dismiss() {} }) },
      '@/lib/useCampaigns': { useCampaigns: () => ({ campaigns: [] }) },
      '@/lib/mobil': { panel: '', mobileButton: '', token: () => 'x', api },
    },
    globals: {
      fetch: async url => ({ ok: true, status: 200, json: async () => ({ success: true, data: url === '/api/services/5' ? service : url.endsWith('/appointments') ? {} : [], next: null }) }),
      window: new EventTarget(), document: { getElementById: none }, location: { href: 'https://example.org/' },
      localStorage: { getItem: () => JSON.stringify({ id: 1, jwt: 'x' }) }, StorageEvent: class {}, requestAnimationFrame: run => run(),
    },
  })
  page.set(jsx.jsx(page.load(appPath('servis-ara/[id]/page.tsx')).default, {}))
  await page.settle()
  const heart = () => {
    const found = page.find(n => n.type === 'button' && /^Favori/.test(page.text(n)))
    assert.equal(found.length, 1, 'one heart')
    assert.ok(!('aria-pressed' in found[0].props), 'the name already changes: no pressed state beside it')
    return found[0]
  }
  const state = () => [page.text(heart()), heart().props['aria-label']]
  const click = async () => { heart().props.onClick(); await page.settle() }
  // Mobile service-detail.tsx:625/650: the notice under the actions names the service.
  const notice = () => page.find(n => n.type === 'p' && n.props.role === 'status').map(n => page.text(n)).filter(t => /favorileriniz|favorilerden/.test(t))
  assert.deepEqual(state(), ['Favori', 'Favorilere ekle'])
  await click()
  assert.deepEqual(state(), ['Favoride', 'Favorilerden çıkar'])
  assert.deepEqual(notice(), ['Parlak Yıkama favorilerinize eklendi 🎉'])
  await click()
  assert.deepEqual(state(), ['Favori', 'Favorilere ekle'])
  assert.deepEqual(notice(), ['Parlak Yıkama favorilerden kaldırıldı'])
  broken = true
  await click()
  assert.deepEqual(state(), ['Favoriyi tekrar kontrol et', undefined])
  broken = false
  await click()
  assert.deepEqual(state(), ['Favori', 'Favorilere ekle'])
  refusal = { status: 503 }
  await click()
  assert.deepEqual(state(), ['Favoriyi tekrar kontrol et', undefined])
  assert.deepEqual(page.find(n => n.type === 'p' && n.props.role === 'status').map(n => page.text(n)).filter(t => /Favori işlemi/.test(t)), ['Favori işlemi başarısız oldu'])
  assert.deepEqual(calls, ['GET /api/favorites?serviceId=5', 'POST /api/favorites', 'DELETE /api/favorites?id=91&serviceId=5', 'POST /api/favorites', 'GET /api/favorites?serviceId=5', 'POST /api/favorites'])
})

test('top view: podium 2-1-3, badges, review quote; it survives missing reviews and coordinates', async () => {
  const reviews = [{ serviceId: 2, value: 5, comment: 'Harika', createdAt: new Date().toISOString(), person: 'Ayşe K.', verified: true }]
  const shops = [...SHOPS, shop(30, { rating: 3, rating_count: 5 }), shop(31, { rating: 2, rating_count: 5 })]
  const view = await open('tip=car_wash&sirala=puan', { shops, reviews })
  assert.equal(view.title(), 'En Beğenilenler')
  assert.match(view.text(), /Müşteri puanlarına göre/)
  assert.ok(view.requests.some(url => url.includes('catalog=nearby')) && view.requests.includes('api:ratings/car-wash'))
  const podium = view.page.find(n => n.type === 'a' && /^\d\. /.test(n.props['aria-label'] || '')).map(n => n.props['aria-label'])
  assert.deepEqual(podium, ['2. Yıkama 1, 5,0 puan, 1 değerlendirme', '1. Yıkama 2, 4,8 puan, 40 değerlendirme', '3. Yıkama 30, 3,0 puan, 5 değerlendirme'])
  assert.match(view.page.text(view.card(2)), /1\. Altın.*4,840 değerlendirme.*Harika.*Ayşe K\. · bugün.*Randevu sonrası/)
  assert.match(view.page.text(view.card(31)), /4\. sırada/)
  assert.match(view.page.text(view.card(10)), /Yeni servis.*Henüz değerlendirme yok — ilk yorumu siz yapın/)
  assert.equal(view.names().length, 15, 'shops without coordinates are listed')
  const near = () => view.page.button('Yakınımda').props
  assert.deepEqual([near().disabled, near()['aria-pressed'], view.state.position], [false, false, null], 'open, and the location is not asked by itself')
  await view.click('Yakınımda')
  assert.ok(view.state.position, 'the chip asks for the location')
  assert.deepEqual([near().disabled, near()['aria-pressed']], [true, true], 'chosen, closed while asking')
  assert.equal(view.names().length, 15, 'the list stays meanwhile')
  view.state.position.no()
  await view.page.settle()
  const refused = () => view.page.find(n => n.props.role === 'status' && /^Konum alınamadı\./.test(view.page.text(n))).length
  assert.deepEqual([near().disabled, near()['aria-pressed'], refused(), view.names().length], [false, false, 1, 15])
  await view.click('Yakınımda')
  await view.locate({ latitude: 41.09, longitude: 27.8 })
  assert.deepEqual([near()['aria-pressed'], refused()], [true, 0])
  assert.deepEqual(view.names(), [2, 1, 30, 31], 'nearest first, rated shops without coordinates last')
  view.state.position = null
  await view.click('Tümü')
  await view.click('Yakınımda')
  assert.equal(view.state.position, null, 'a known location is not asked again')
  await view.click('4★ ve üzeri')
  assert.deepEqual(view.names(), [2, 1])
  const bare = await open('tip=car_wash&sirala=puan', { shops, reviews: 'fail' })
  assert.equal(bare.names().length, 15)
  assert.match((await open('tip=car_wash&sirala=puan', { fail: true })).text(), /Servisler yüklenemedi\. İnternet bağlantınızı kontrol edin\.Tekrar dene/)
})

test('search view: the closed wash flag still blocks a wash search; form, paging and comma ratings stay', async () => {
  const closed = await open('tip=car_wash&q=park', { flags: ['industrial'] })
  assert.ok(!closed.requests.some(url => url.startsWith('/api/services/search')))
  assert.match(closed.text(), /Bu hizmet şu anda açık değil\./)
  const view = await open('tip=car_wash&q=park')
  assert.match(view.text(), /Sayfa 1 \/ 2/)
  const pager = () => view.page.find(n => n.type === 'button' && /^(Önceki sayfa|Sonraki sayfa|Sayfa \d+)$/.test(n.props['aria-label'] || ''))
  const state = () => pager().map(n => [n.props.type, n.props['aria-label'], n.props['aria-current'] ?? null, !!n.props.disabled])
  assert.deepEqual(state(), [['button', 'Önceki sayfa', null, true], ['button', 'Sayfa 1', 'page', false], ['button', 'Sayfa 2', null, false], ['button', 'Sonraki sayfa', null, false]])
  pager()[3].props.onClick()
  await view.page.settle()
  assert.deepEqual(state().map(row => row[2]), [null, null, 'page', null])
  pager()[0].props.onClick()
  await view.page.settle()
  assert.match(view.text(), /4,8/)
  assert.equal(view.page.find(n => n.type === 'form').length, 1)
  const detail = view.page.find(n => n.type === 'button' && view.page.text(n) === 'Detay')[0]
  assert.match(detail.props.className, /hidden .*lg:inline-flex/, 'below lg the card links straight to the detail page')
  assert.ok(!view.page.find(n => n.type === 'a').some(n => String(n.props.href).startsWith('tel:')))
  // The renderer's nodes carry their parents (a cycle): the offending classes are printed, not the nodes.
  // (PanelPage's own lg:[&_.section-container] rule names the class inside a selector: not a section of this page.)
  const boxed = view.page.find(n => /(^|\s)section-container(\s|$)/.test(n.props.className || '')).map(n => n.type + '.' + (n.props.className || '').split(' ').slice(0, 4).join(' '))
  assert.deepEqual(boxed, [])
})

// P19, mobile nearbyservices.tsx: siralama starts as 'yakin'; the rating box of an unrated service reads "Yeni" over "Puan".
test('bare page: starts on "En yakın" like mobile, an unrated card reads "Yeni", and the filtered search keeps its "Puan" start', async () => {
  const view = await open('')
  const pressed = () => ['En yakın', 'En yüksek puan', 'En uygun fiyat'].map(label => view.page.button(label).props['aria-pressed'])
  assert.deepEqual(pressed(), [true, false, false])
  await view.locate({ latitude: 41.09, longitude: 27.8 })
  assert.deepEqual(view.names().slice(0, 2), [2, 1], 'nearest first without a press')
  assert.match(view.page.text(view.card(10)), /Mesafe—Sürüş—PuanYeni/, 'only the rating box changes')
  assert.match(view.page.text(view.card(2)), /40 yorum4,8/, 'a rated card is unchanged')
  // A link that names the sort keeps it.
  assert.equal((await open('tip=car_wash&sirala=yakinlik')).page.button('En yakın').props['aria-pressed'], true)
  // The filters of the landing lead to the search list, which still starts on its own "Puan" order.
  const sortSelect = v => v.page.find(n => n.type === 'select' && ['rating', 'distance', 'discount', 'price'].includes(n.props.value))
  await view.click('Filtreler')
  await view.page.submit(view.page.find(n => n.type === 'form')[0])
  await view.page.settle()
  assert.deepEqual(sortSelect(view).map(n => n.props.value), ['rating'])
  // A sort the visitor chose on the landing is kept.
  const chosen = await open('')
  await chosen.click('En uygun fiyat')
  await chosen.click('En yakın')
  await chosen.click('Filtreler')
  await chosen.page.submit(chosen.page.find(n => n.type === 'form')[0])
  await chosen.page.settle()
  assert.deepEqual(sortSelect(chosen).map(n => n.props.value), ['distance'])
})

// P19, mobile service-detail.tsx:677 (location text), :1317 (name of a service without a label), :2037 (question box).
test('[id]: the location falls back to "mahalle, ilçe, il"; an unlabelled service key and the question box read like mobile', () => {
  const page = read(appPath('servis-ara/[id]/page.tsx'))
  assert.ok(page.includes("const locationText: string = attrs.location || attrs.address || [attrs.neighborhood, attrs.district, attrs.city].filter(Boolean).join(', ')"))
  assert.ok(page.includes("{SERVICE_LABELS[row.key] || row.key.replace(/_/g, ' ')}"))
  assert.ok(page.includes('placeholder="Sorunuzu buraya yazın..."'))
  assert.equal(page.includes('burada yazın'), false)
})
