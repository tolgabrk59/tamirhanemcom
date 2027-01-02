// p24-c: the region card's district is a list of the chosen city's districts (src/lib/ilceler.ts), drawn from the start
// and closed until a city is chosen; no free text. Run: node --test --test-timeout=60000 scripts/p24-region-district.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')

const h = React.createElement
const link = { default: ({ children, prefetch, ...props }) => h('a', props, children) }
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
const source = read(appPath('oto-yikama/MobileExtras.tsx'))
const order = (a, b) => a.localeCompare(b, 'tr')
const textOf = node => typeof node === 'string' ? node : node.children.map(textOf).join('')

/** A signed-in reader of the card: `saved` is the stored area, `closed` a city whose list is closed. */
async function region({ saved = null, closed = '' } = {}) {
  const store = new Map(saved ? [['th-region-wait-7', JSON.stringify(saved)]] : [])
  const posts = []
  const body = {}
  const r = createRenderer({
    stubs: {
      'next/link': link, '@/components/icons': icons,
      '@/lib/mobil': { api: async (path, method, payload) => { if (method === 'POST') { posts.push(payload); return { ok: true, mesaj: 'Tamam' } } return { goster: !(closed && path.includes(closed)) } }, token: () => 't', login() {}, mobileButton: '', panel: '', field: '' },
      '@/components/SessionGates': { useTutorialReady: () => true },
      // The visitor of these tests keeps the location off: the card's button opens the list at once (no question).
      '@/lib/devicePermissions': { locationEnabled: () => false, requestLocation: async () => 'denied', getStoredPoint: () => null },
    },
    globals: { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }, document: { hidden: false, body, activeElement: body, querySelector: () => null }, setTimeout: (run, ms) => setTimeout(run, ms > 1000 ? 5 : ms) },
  })
  r.set(h(r.load(appPath('oto-yikama/MobileExtras.tsx')).RegionAlert, { userId: 7 }))
  await r.settle()
  // 2026-12-30: the list is a sheet now, opened by the card's button ("Bölgeyi değiştir" with a saved region).
  r.find(n => n.type === 'button' && ['Eklendiğinde Haber Ver', 'Bölgeyi değiştir'].includes(textOf(n)))[0].props.onClick()
  await r.settle()
  return { r, posts, store }
}
const city = r => r.input('İl')
const district = r => r.input('İlçe')
/** [value, text] of a select's options. */
const options = node => node.children.filter(n => n.type === 'option').map(n => [n.props.value ?? textOf(n), textOf(n)])

test('the district is a closed list until a city is chosen, and it is drawn from the start', async () => {
  const { r } = await region()
  const d = district(r)
  assert.equal(d.type, 'select')
  assert.equal(d.props.id, 'waitlist-district', 'the id tests and focus routes rely on')
  assert.equal(d.props['aria-label'], 'İlçe')
  assert.equal(d.props.disabled, true, 'closed without a city')
  assert.deepEqual(options(d), [['', 'Önce il seçin']], 'one hint, nothing to pick')
  assert.equal(city(r).props.id, 'waitlist-city')
  assert.equal(city(r).props.disabled, false, 'the city is open')
  assert.equal(r.find(n => n.type === 'input').length, 0, 'no free-text field in the card')
})

test('choosing a city fills the list with that city\'s districts in Turkish order, the blank "İlçe seçin (isteğe bağlı)" first', async () => {
  const { r } = await region()
  const { ILCELER } = r.load(srcPath('src/lib/ilceler.ts'))
  r.type('İl', 'Tekirdağ'); await r.settle()
  const d = district(r)
  assert.equal(d.props.disabled, false)
  const expected = [...ILCELER['Tekirdağ']].sort(order)
  assert.deepEqual(options(d), [['', 'İlçe seçin (isteğe bağlı)'], ...expected.map(name => [name, name])])
  assert.ok(expected.every((name, i) => !i || order(expected[i - 1], name) < 0), 'strictly in Turkish alphabetical order')
  assert.equal(d.props.value, '', 'nothing is chosen yet')
  assert.equal(r.button('Eklendiğinde Haber Ver').props.disabled, false, 'the district stays optional')
})

test('choosing another city clears the chosen district and swaps the list', async () => {
  const { r } = await region()
  r.type('İl', 'Tekirdağ'); await r.settle()
  r.type('İlçe', 'Çorlu'); await r.settle()
  assert.equal(district(r).props.value, 'Çorlu')
  assert.match(r.text(), /çok yakında Çorlu \/ Tekirdağ\. Eklendiğinde/)
  r.type('İl', 'Ankara'); await r.settle()
  assert.equal(district(r).props.value, '', 'the old city\'s district is gone')
  const names = options(district(r)).map(([value]) => value)
  assert.ok(!names.includes('Çorlu') && names.includes('Çankaya'), 'the list is the new city\'s')
  assert.doesNotMatch(r.text(), /Çorlu/)
  assert.match(r.text(), /çok yakında Ankara\. Eklendiğinde/, 'the place falls back to the city, as before')
})

test('a city whose list is closed: the district list is still drawn with that city\'s districts, nothing to join', async () => {
  const { r } = await region({ closed: 'Ankara' })
  r.type('İl', 'Ankara'); await r.settle()
  assert.match(r.text(), /Bu il için bekleme listesi kapalı\./)
  const d = district(r)
  assert.equal(d.props.disabled, false)
  assert.ok(options(d).map(([value]) => value).includes('Çankaya'))
  assert.equal(r.find(n => n.type === 'button' && textOf(n) === 'Eklendiğinde Haber Ver').length, 0)
})

test('no free text: a select under the kept id, every listed district passes the gateway check, the payload keeps its shape', async () => {
  assert.doesNotMatch(source, /<input id="waitlist-district"/)
  assert.match(source, /<select id="waitlist-district" aria-label="İlçe"/)
  const { r, posts } = await region()
  const { ILLER } = r.load(srcPath('src/lib/iller.ts'))
  const { ILCELER } = r.load(srcPath('src/lib/ilceler.ts'))
  const { regionInput } = r.load(srcPath('src/lib/serviceMode.ts'))
  assert.deepEqual(Object.keys(ILCELER).sort(order), [...ILLER].sort(order), 'every city has a list and no list is without a city')
  assert.ok(ILLER.every(il => regionInput(il, '')), 'every city passes the gateway check on its own')
  // The gateway's check (src/lib/serviceMode.ts regionInput) admits a district opening with a number since it has a letter
  // (Samsun's 19 Mayıs); the list offers exactly the city's districts that pass it, so nothing offered can be refused.
  const refused = Object.entries(ILCELER).flatMap(([il, ilceler]) => ilceler.filter(ilce => !regionInput(il, ilce)).map(ilce => il + '/' + ilce))
  assert.deepEqual(refused, [], 'every listed district passes the gateway check')
  const samsun = await region()
  samsun.r.type('İl', 'Samsun'); await samsun.r.settle()
  const offered = options(district(samsun.r)).slice(1).map(([value]) => value)
  assert.deepEqual(offered, [...ILCELER['Samsun']].sort(order), 'the offered list is the city\'s whole list in Turkish order')
  assert.ok(offered.includes('19 Mayıs'), 'the district opening with a number is offered')
  assert.deepEqual(regionInput('Samsun', '19 Mayıs'), { il: 'Samsun', ilce: '19 Mayıs' })
  assert.equal(regionInput('Samsun', '19'), null, 'a bare number is still refused')
  r.type('İl', 'Tekirdağ'); await r.settle()
  r.type('İlçe', 'Çorlu'); await r.settle()
  r.press('Eklendiğinde Haber Ver'); await r.settle()
  assert.deepEqual(posts, [{ il: 'Tekirdağ', ilce: 'Çorlu' }], 'the district is sent by name, as before')
  const blank = await region()
  blank.r.type('İl', 'Ankara'); await blank.r.settle()
  blank.r.press('Eklendiğinde Haber Ver'); await blank.r.settle()
  assert.deepEqual(blank.posts, [{ il: 'Ankara', ilce: '' }], 'the blank option sends an empty district, as before')
})

test('a stored district of another city is not chosen again and the reader is told; the same district in another case is', async () => {
  const other = await region({ saved: { il: 'Tekirdağ', ilce: 'Konak' } })
  assert.equal(city(other.r).props.value, 'Tekirdağ')
  assert.equal(district(other.r).props.value, '')
  assert.match(other.r.text(), /Kayıtlı ilçeniz \(Konak\) bu ile ait değil; ilçeyi listeden yeniden seçin\./)
  assert.match(other.r.text(), /Yeni seçim önceki bölge kaydınızın yerini alır\./)
  assert.doesNotMatch(other.r.text(), /Listedesiniz ✓/)
  other.r.type('İlçe', 'Çorlu'); await other.r.settle()
  assert.doesNotMatch(other.r.text(), /Kayıtlı ilçeniz/, 'the warning goes once a district is picked')
  other.r.press('Eklendiğinde Haber Ver'); await other.r.settle()
  assert.deepEqual(other.posts, [{ il: 'Tekirdağ', ilce: 'Çorlu' }])
  assert.deepEqual(JSON.parse(other.store.get('th-region-wait-7')), { il: 'Tekirdağ', ilce: 'Çorlu' })
  const same = await region({ saved: { il: 'Tekirdağ', ilce: 'çorlu' } })
  assert.equal(district(same.r).props.value, 'Çorlu', 'the list\'s own spelling')
  assert.match(same.r.text(), /Listedesiniz ✓/)
  assert.doesNotMatch(same.r.text(), /Kayıtlı ilçeniz/)
  assert.match(same.r.text(), /Çorlu \/ Tekirdağ için listedesiniz\./)
})
