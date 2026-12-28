// /sarj-istasyonlari: province and district go to the route apart; empty, failed and slow answers. Also the sync script's keys.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRenderer, read } = require('./_render.cjs')
const { srcPath, appPath } = require('./_paths.cjs')

const station = id => ({ id, name: 'İstasyon ' + id, address: 'Çorlu / TEKİRDAĞ', latitude: 41, longitude: 27, connectors: [{ type: 'CCS2', powerKw: 50 }], maxPowerKw: 50, rating: null, reviewCount: 0 })
const ok = stations => ({ status: 200, body: { success: true, data: { stations } } })
async function page(reply) {
  const asked = []
  const icons = new Proxy({}, { get: () => () => null })
  const r = createRenderer({
    stubs: { 'next/link': { default: () => null }, '@/components/icons': icons, '@/components/shared/AnimatedSection': { default: ({ children }) => children } },
    globals: {
      window: { scrollTo() {} },
      localStorage: { getItem: () => null, setItem() {} },
      fetch: async url => { const query = Object.fromEntries(new URL(url, 'http://x').searchParams); asked.push(query); const { status, body } = await reply(query); return { ok: status === 200, status, json: async () => body } },
    },
  })
  r.set(r.react.createElement(r.load(appPath('sarj-istasyonlari/page.tsx')).default))
  await r.settle()
  const choose = async (index, value) => { r.find(n => n.type === 'select')[index].props.onChange({ target: { value } }); await r.settle() }
  return { r, asked, city: value => choose(0, value), district: value => choose(1, value), names: () => r.find(n => n.type === 'h3').map(n => r.text(n)).filter(name => name.startsWith('İstasyon ')) }
}

test('the province and the district are sent apart', async () => {
  const p = await page(() => ok([station(1)]))
  await p.city('Tekirdağ')
  await p.district('Çorlu')
  assert.deepEqual(p.asked, [{ city: 'İstanbul' }, { city: 'Tekirdağ' }, { city: 'Tekirdağ', district: 'Çorlu' }])
  assert.deepEqual(p.names(), ['İstasyon 1'])
})
test('no saved station: a clear empty text and no sample; no province: asks for one without a request', async () => {
  const p = await page(() => ok([]))
  assert.match(p.r.text(), /İstanbul için kayıtlı şarj istasyonu yok\. Farklı bir il deneyin\./)
  assert.deepEqual(p.names(), [])
  await p.city('')
  assert.match(p.r.text(), /görmek için bir il seçin/)
  assert.equal(p.asked.length, 1)
})
test('a failure clears the old list, is not shown as empty, and "Tekrar dene" asks again', async () => {
  let down = false
  const p = await page(() => { if (down === 'network') throw Error('down'); return down ? { status: 500, body: { success: false, error: 'Şarj istasyonları yüklenemedi' } } : ok([station(1)]) })
  for (const [kind, text] of [['server', 'Şarj istasyonları yüklenemedi'], ['network', 'Bağlantı hatası']]) {
    down = kind
    await p.city(kind === 'server' ? 'Bursa' : 'Konya')
    assert.ok(p.r.text(p.r.find(n => n.props.role === 'alert')[0]).includes(text))
    assert.deepEqual(p.names(), [])
    assert.doesNotMatch(p.r.text(), /kayıtlı şarj istasyonu yok|Sonuç Bulunamadı/)
    down = false
    p.r.press('Tekrar dene'); await p.r.settle()
    assert.deepEqual(p.names(), ['İstasyon 1'])
    assert.equal(p.r.find(n => n.props.role === 'alert').length, 0)
  }
})
test('a slow answer for the previous province does not replace the current one', async () => {
  let release
  const p = await page(({ city }) => city === 'İstanbul' ? new Promise(done => { release = () => done(ok([station(1)])) }) : ok([station(2)]))
  await p.city('Bursa')
  release(); await p.r.settle()
  assert.deepEqual(p.names(), ['İstasyon 2'])
})
test('the Tesla card finds stations by their operator, the CCS filter by their connector', async () => {
  const p = await page(() => ok([station(1), { ...station(2), operatorName: 'TESLA' }, { ...station(3), connectors: [{ type: 'TYPE2' }] }]))
  p.r.find(n => n.type === 'button' && p.r.text(n).startsWith('Tesla Supercharger'))[0].props.onClick()
  await p.r.settle()
  assert.deepEqual(p.names(), ['İstasyon 2'])
  p.r.press('CCS'); await p.r.settle()
  assert.deepEqual(p.names(), ['İstasyon 1', 'İstasyon 2'])
})
test('a large province shows only the ends and the neighbours as page buttons', async () => {
  const p = await page(() => ok(Array.from({ length: 2700 }, (_, i) => station(i + 1))))
  const numbers = () => p.r.find(n => n.type === 'button' && /^\d+$/.test(p.r.text(n))).map(n => p.r.text(n))
  assert.deepEqual(numbers(), ['1', '2', '180'])
  p.r.press('180'); await p.r.settle()
  assert.deepEqual(numbers(), ['1', '179', '180'])
  assert.equal(p.names()[0], 'İstasyon 2686')
})
// The script writes to Strapi, so it is only read here, never run.
test('the sync script takes both keys from the environment and stops before any request without them', () => {
  const source = read(srcPath('scripts/sync-charging-stations.js'))
  const guard = source.indexOf('if (!STRAPI_API_TOKEN || !SERPER_API_KEY) {')
  assert.ok(guard > source.indexOf('const { STRAPI_API_TOKEN, SERPER_API_KEY } = process.env'))
  assert.match(source.slice(guard, guard + 250), /console\.error\('[^']*ortam değişkenleri[^']*'\)\n\s*process\.exit\(1\)/)
  assert.ok(guard < source.indexOf('function postRequest'))
  assert.doesNotMatch(source, /(TOKEN|KEY)\s*=\s*['"`]|['"`][A-Za-z0-9]{32,}['"`]/, 'no key in the file')
})
