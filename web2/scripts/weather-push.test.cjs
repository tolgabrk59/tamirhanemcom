// A23: the backend's weather:updated socket push (api/weather/services/weather.js:297, io.emit to every connected socket; the
// weather is one single-type row, "Çorlu hava durumu") replaces the shown weather the way the mobile WeatherSection does
// (components/home/WeatherSection.tsx:170-186). Run: node --test scripts/weather-push.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const React = require('react')
const ts = require('typescript')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const transpile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

// The pushed row: every column of the weather single type plus the Strapi bookkeeping the card must not receive.
const row = (o = {}) => ({
  id: 3, city: 'Çorlu', temperature: 18.4, feelsLike: 17.9, humidity: 40, windSpeed: 10.4, weatherCode: 61, weatherDescription: 'Yağmurlu',
  weatherIcon: 'rain', isGoodForWash: false, washRecommendation: 'İç temizlik', washMessageTitle: 'Yıkama Günü', washMessageSubtitle: 'Hava açık',
  washButtonText: 'Randevu Al', precipitationProbability: 80, uvIndex: 1.2, lastUpdated: '2026-12-25T09:00:00.000Z',
  recommendedServices: ['ic_temizlik'],
  forecast: [
    { date: '2026-12-26', weatherCode: 0, weatherDescription: 'Açık', weatherIcon: 'sun', tempMax: 9, tempMin: 2, precipitationProbability: 5, isGoodForWash: true },
    { date: '2026-12-27', weatherCode: 63, weatherDescription: 'Yağmur', weatherIcon: 'rain', tempMax: 7, tempMin: 1, precipitationProbability: 70, isGoodForWash: false },
  ],
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-25T09:00:00.000Z', createdBy: 7, updatedBy: 7,
  ...o,
})

/** useAppointmentEvents outside React: useEffect captured, the socket client and the page globals mocked. */
function hook(token) {
  let effect, disconnected = false
  const handlers = {}, target = new EventTarget(), doc = new EventTarget(), seen = [], timers = new Set()
  for (const name of ['th-weather-updated', 'th-appointment-refresh', 'th-inbox-push', 'th-inbox-updated'])
    target.addEventListener(name, e => seen.push([name, e.detail]))
  const client = { on: (name, fn) => { handlers[name] = fn }, connect() {}, removeAllListeners() { removed = true }, disconnect() { disconnected = true } }
  let removed = false
  const imports = { react: { useEffect: fn => { effect = fn } }, './mobil': { token }, 'socket.io-client': { io: () => client } }
  const sockets = []
  const mod = {}
  new Function('exports', 'require', 'window', 'document', 'setTimeout', 'clearTimeout', transpile(srcPath('src/lib/appointmentEvents.ts')))(
    mod, k => k === 'socket.io-client' ? { io: url => { sockets.push(url); return client } } : imports[k], target, doc,
    fn => { timers.add(fn); return fn }, fn => timers.delete(fn))
  mod.useAppointmentEvents({ id: 14 })
  const stop = effect()
  const settle = () => new Promise(resolve => setImmediate(resolve))
  const flush = () => { for (const fn of timers) fn(); timers.clear() }
  return { handlers, seen, stop, settle, flush, sockets, timers, disconnected: () => disconnected, removed: () => removed }
}

test('weather:updated reaches the page with its row and is not an appointment change', async () => {
  let session = 'one'
  const app = hook(() => session)
  try {
    await app.settle()
    const payload = row()
    app.handlers['weather:updated'](payload)
    assert.deepEqual(app.seen, [['th-weather-updated', payload]])
    // the push schedules nothing: a booking change is what refreshes, not the weather
    assert.equal(app.timers.size, 0)
    // a push under another session is dropped, like every other socket message here
    session = 'two'
    app.handlers['weather:updated'](payload)
    assert.equal(app.seen.length, 1)
    session = 'one'
    app.handlers.appointmentUpdated()
    app.flush()
    assert.deepEqual(app.seen.slice(-2), [['th-appointment-refresh', undefined], ['th-inbox-push', undefined]])
  } finally {
    app.stop()
  }
  assert.deepEqual(app.sockets, ['https://api.tamirhanem.net'], 'the shell opens the one backend socket')
  assert.ok(app.disconnected() && app.removed(), 'stop closes the socket and drops its listeners')
})

const rules = createRenderer().load(srcPath('src/lib/homeRules.ts'))
test('the pushed row is projected to the GET /api/home?kind=weather shape and nothing else', () => {
  assert.deepEqual(rules.weatherFromPush(row()), {
    temperature: 18.4, humidity: 40, windSpeed: 10.4, weatherCode: 61, isGoodForWash: false, precipitationProbability: 80,
    washMessageTitle: 'Yıkama Günü', washMessageSubtitle: 'Hava açık', washButtonText: 'Randevu Al',
    recommendedServices: ['ic_temizlik'], lastUpdated: '2026-12-25T09:00:00.000Z',
    forecast: [{ date: '2026-12-26', isGoodForWash: true }, { date: '2026-12-27', isGoodForWash: false }],
  })
  assert.deepEqual(rules.weatherFromPush(row({ recommendedServices: 'ic_temizlik' })).recommendedServices, [])
  assert.deepEqual(rules.weatherFromPush(row({ forecast: null })).forecast, [])
  assert.deepEqual(rules.weatherFromPush(row({ forecast: { data: row().forecast } })).forecast, [{ date: '2026-12-26', isGoodForWash: true }, { date: '2026-12-27', isGoodForWash: false }])
  // mobile WeatherSection.tsx:173 accepts a row only with a temperature; anything else is not weather
  for (const bad of [null, undefined, 'x', 3, 7, [], {}, { humidity: 60 }, { temperature: undefined }])
    assert.equal(rules.weatherFromPush(bad), null, JSON.stringify(bad))
  // a forecast day without a row is still a day: no date, not good for a wash
  assert.deepEqual(rules.weatherFromPush(row({ forecast: [{ date: '2026-12-26', isGoodForWash: true, tempMax: 9 }, null] })).forecast,
    [{ date: '2026-12-26', isGoodForWash: true }, { date: '', isGoodForWash: false }])
})

const h = React.createElement
const link = { default: ({ children, prefetch, ...props }) => h('a', props, children) }
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name }) })
function card(weather) {
  const listeners = new Map()
  const on = (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn])
  const off = (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn))
  const window = { addEventListener: on, removeEventListener: off }
  const document = { addEventListener: on, removeEventListener: off, visibilityState: 'visible' }
  const r = createRenderer({
    stubs: { 'next/link': link, '@/components/icons': icons, '@/lib/mobil': { api: async () => ({ data: weather }), token: () => 't', login() {} } },
    globals: { window, document },
  })
  const emit = (type, detail) => { for (const fn of [...(listeners.get(type) ?? [])]) fn(new CustomEvent(type, { detail })) }
  return { r, emit, listening: type => (listeners.get(type) ?? []).length }
}
test('WeatherCard shows the pushed row at once, ignores a row without weather and stops listening on unmount', async () => {
  const first = { temperature: 2, humidity: 40, windSpeed: 3, weatherCode: 0, isGoodForWash: true, precipitationProbability: 0, washMessageTitle: 'İlk', recommendedServices: ['dis_yikama'] }
  const c = card(first)
  // no good forecast day: the advice is the date-independent "İç Temizlik Zamanı!"
  const pushed = row({ forecast: [] })
  try {
    c.r.set(h(c.r.load(appPath('oto-yikama/HomeCards.tsx')).WeatherCard))
    await c.r.settle()
    const before = c.r.text()
    assert.ok(before.includes('2°') && before.includes('İlk'), before)
    assert.equal(c.listening('th-weather-updated'), 1)
    c.emit('th-weather-updated', pushed)
    await c.r.settle()
    const after = c.r.text()
    assert.ok(after.includes('18°') && after.includes('İç Temizlik Zamanı!') && after.includes('%80 yağış') && !after.includes('İlk'), after)
    assert.equal(c.r.find(n => n.type === 'a')[0].props.href, '/randevu?hizmet=ic_temizlik')
    c.emit('th-weather-updated', { id: 4 })
    c.emit('th-weather-updated', null)
    await c.r.settle()
    assert.equal(c.r.text(), after)
  } finally {
    // the card's own 30-minute timer must not outlive the test
    c.r.set(null)
    await c.r.settle()
  }
  assert.equal(c.listening('th-weather-updated'), 0)
})
