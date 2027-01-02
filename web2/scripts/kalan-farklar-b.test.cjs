// The four differences left to the app (2.3.0): the campaign pictures of the wash home, the /yol-yardim page, a saved
// "0 km" last-maintenance value on the garage card, and the narrow (under 380) favourites header and sort chips.
// Run: node --test scripts/kalan-farklar-b.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { appPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')

const h = React.createElement
const link = { default: ({ children, prefetch, ...props }) => h('a', props, children) }
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
const SLIDES = appPath('oto-yikama/HomeSlides.tsx')

function slides(rows, timers = [], desktop = false) {
  const r = createRenderer({
    stubs: { 'next/link': link },
    globals: { window: { matchMedia: query => ({ matches: desktop && query.includes("min-width") }) }, document: { hidden: false }, setTimeout: (run, ms) => { timers.push([run, ms]); return timers.length }, clearTimeout() {} },
  })
  r.set(h(r.load(SLIDES).default, { slides: rows, fallback: h("div", {}, "Tanıtımlar") }))
  return r
}

test('slides: only rows with a positive id and a picture are kept, once; an unsafe link is dropped', () => {
  const { slideList } = createRenderer({ stubs: { 'next/link': link } }).load(SLIDES)
  assert.deepEqual(slideList(null), [])
  assert.deepEqual(slideList({ data: [] }), [])
  assert.deepEqual(slideList([
    { id: 1, title: ' Yaz ', image: 'https://fixture.invalid/a.png', url: '/firsatlar' },
    { id: 1, title: 'again', image: 'https://fixture.invalid/b.png' },
    { id: 2, title: 'no picture', image: null },
    { id: 0, image: 'https://fixture.invalid/c.png' },
    { id: '4', image: 'https://fixture.invalid/c.png' },
    { id: 5, image: 'javascript:alert(1)' },
    { id: 6, image: '/uploads/d.png', url: 'javascript:alert(1)' },
    { id: 7, image: 'https://fixture.invalid/e.png', link: 'https://fixture.invalid/kampanya' },
    { id: 8, image: 'https://fixture.invalid/f.png', url: '//fixture.invalid/x' },
    { id: 9, image: 'https://fixture.invalid/g.png', url: 'http://fixture.invalid/x' },
    'text', null,
  ]), [
    { id: 1, title: 'Yaz', image: 'https://fixture.invalid/a.png', url: '/firsatlar' },
    { id: 6, title: '', image: '/uploads/d.png', url: '' },
    { id: 7, title: '', image: 'https://fixture.invalid/e.png', url: 'https://fixture.invalid/kampanya' },
    { id: 8, title: '', image: 'https://fixture.invalid/f.png', url: '' },
    { id: 9, title: '', image: 'https://fixture.invalid/g.png', url: '' },
  ])
})

test('desktop: only overflowing slides rotate, one card per step', async () => {
  for (const count of [0, 1, 2, 3, 4, 5]) {
    const timers = []
    const r = slides(Array.from({ length: count }, (_, i) => ({ id: i + 1, image: '/a.jpg' })), timers, true)
    await r.settle()
    if (!count) assert.equal(r.text(), 'Tanıtımlar')
    const cards = r.find(n => n.props['aria-roledescription'] === 'slide')
    assert.equal(cards.length, count)
    for (const card of cards) assert.ok(card.props.className.includes(count >= 3 ? 'lg:w-1/3' : count === 2 ? 'lg:w-1/2' : 'w-full'))
    assert.equal(r.find(n => n.type === 'button').length, count > 3 ? count - 2 : 0)
    assert.equal(timers.length, count > 3 ? 1 : 0)
  }
})

test('slides: nothing is drawn without a usable row, so the page keeps its look', async () => {
  for (const rows of [[], undefined, [{ id: 2, title: 'x', image: null }]]) {
    const timers = []
    const r = slides(rows, timers)
    await r.settle()
    assert.deepEqual(r.tree.children, [], JSON.stringify(rows))
    assert.deepEqual(timers, [], 'no timer without pictures')
  }
})

test('slides: one page a whole picture in a fixed 800:419 room, its own link or Fırsatlar, a dot for each, moving on every 5 s', async () => {
  const timers = []
  const r = slides([
    { id: 1, title: 'Yaz', image: 'https://fixture.invalid/a.png', url: '/firsatlar' },
    { id: 2, title: '', image: 'https://fixture.invalid/b.png' },
    { id: 3, title: 'Dış', image: 'https://fixture.invalid/c.png', url: 'https://fixture.invalid/k' },
  ], timers)
  await r.settle()
  const section = r.find(n => n.type === 'section')[0]
  assert.equal(section.props['aria-label'], 'Kampanyalar')
  assert.equal(section.props['aria-roledescription'], 'carousel')
  const pages = r.find(n => n.props['aria-roledescription'] === 'slide')
  assert.deepEqual(pages.map(n => n.props['aria-label']), ['1 / 3', '2 / 3', '3 / 3'])
  // Every page has the same room before and after its picture arrives (nothing below moves) and its own round
  // corners; the picture is never cropped (the app shows all of it).
  for (const page of pages) {
    assert.equal(page.children[0].props.style.aspectRatio, '800 / 419')
    assert.match(page.children[0].props.className, /\boverflow-hidden rounded-2xl\b/)
  }
  for (const img of r.find(n => n.type === 'img')) assert.match(img.props.className, /\bh-full w-full object-contain\b/)
  const scroller = r.find(n => n.props['data-slides'] !== undefined)[0]
  assert.match(scroller.props.className, /\bsnap-x\b[\s\S]*\boverflow-x-auto\b/)
  assert.doesNotMatch(scroller.props.className, /rounded/)
  const anchors = r.find(n => n.type === 'a')
  assert.deepEqual(anchors.map(a => [a.props.href, a.props['aria-label'], a.props.target, a.props.rel]),
    [['/firsatlar', 'Yaz', undefined, undefined], ['/firsatlar', 'Kampanya 2', undefined, undefined], ['https://fixture.invalid/k', 'Dış (yeni sekmede açılır)', '_blank', 'noopener noreferrer']])
  // Every picture stands in a named link (a row without one opens Fırsatlar, as in the app), so it is decorative.
  assert.deepEqual(r.find(n => n.type === 'img').map(n => [n.props.src, n.props.alt, n.props.loading]),
    [['https://fixture.invalid/a.png', '', 'eager'], ['https://fixture.invalid/b.png', '', 'eager'], ['https://fixture.invalid/c.png', '', 'eager']])
  const dots = r.find(n => n.type === 'button')
  assert.deepEqual(dots.map(n => [n.props['aria-label'], n.props['aria-current']]), [['1. kampanya', 'true'], ['2. kampanya', undefined], ['3. kampanya', undefined]])
  for (const dot of dots) assert.match(dot.props.className, /\bh-6 min-w-6\b/, 'a 24px target')
  assert.deepEqual(timers.map(([, ms]) => ms), [5000])

  // The row's own scroll event names the page, whoever moved it (a swipe, a dot, the timer).
  r.find(n => n.props['data-slides'] !== undefined)[0].props.onScroll({ currentTarget: { clientWidth: 300, scrollLeft: 590 } })
  await r.settle()
  assert.deepEqual(r.find(n => n.type === 'button').map(n => n.props['aria-current']), [undefined, undefined, 'true'])
  // A pointer on the pictures and the keyboard focus hold it only while they last; as in the app nothing ends it.
  const box = () => r.find(n => n.type === 'section')[0].props
  let before = timers.length
  box().onMouseEnter()
  await r.settle()
  assert.equal(timers.length, before, 'no new timer while the pointer is on the pictures')
  box().onMouseLeave()
  await r.settle()
  assert.equal(timers.length, before + 1, 'it goes on when the pointer leaves')
  assert.equal(box().onTouchStart, undefined, 'a touch stops nothing')
  before = timers.length
  box().onFocus({ target: { matches: () => true } })
  await r.settle()
  assert.equal(timers.length, before, 'held while the keyboard focus is inside')
  box().onBlur()
  await r.settle()
  assert.equal(timers.length, before + 1)
  before = timers.length
  box().onFocus({ target: { matches: () => false } })
  await r.settle()
  assert.equal(timers.length, before, 'a focus left by a tap or a click holds nothing (no change, the timer runs)')
  // A dot starts the 5 seconds again, also on the page already shown.
  r.find(n => n.type === 'button')[2].props.onClick()
  await r.settle()
  assert.equal(timers.length, before + 1)
  assert.deepEqual([...new Set(timers.map(([, ms]) => ms))], [5000])
  assert.equal(r.find(n => n.type === 'img')[0].props.onLoad, undefined, 'a loaded picture changes no size')
})

test('slides: a picture that fails to load takes its page and its dot with it', async () => {
  const r = slides([{ id: 1, title: 'a', image: 'https://fixture.invalid/a.png' }, { id: 2, title: 'b', image: 'https://fixture.invalid/b.png' }])
  await r.settle()
  r.find(n => n.type === 'img')[0].props.onError()
  await r.settle()
  assert.deepEqual(r.find(n => n.type === 'a').map(n => n.props['aria-label']), ['b'])
  assert.equal(r.find(n => n.type === 'button').length, 0, 'one picture: no dots')
  r.find(n => n.type === 'img')[0].props.onError()
  await r.settle()
  assert.deepEqual(r.tree.children, [])
})

test('slides answer: the link of a record is passed on, a record without one keeps its old shape', async () => {
  const { NextRequest } = require('next/server')
  const asked = []
  const r = createRenderer({ globals: {
    process: { env: { STRAPI_API_URL: 'https://mock.invalid/api' } },
    fetch: async url => (asked.push(String(url)), Response.json({ data: [
      { id: 1, attributes: { Title: 'Yaz', SubTitle: 'Hazırlık', SlideImage: { data: { attributes: { url: '/uploads/a.png' } } } } },
      { id: 2, attributes: { Title: 'Kış', url: ' /firsatlar ', SlideImage: { url: '/uploads/b.png' } } },
      { id: 3, attributes: { Title: 'Dış', link: 'https://fixture.invalid/k', url: 7 } },
    ] })),
  } })
  const { GET } = r.load(appPath('api/home/route.ts'))
  const data = (await (await GET(new NextRequest('https://web.invalid/api/home?kind=slides'))).json()).data
  assert.deepEqual(data[0], { id: 1, title: 'Yaz', subtitle: 'Hazırlık', description: 'Hazırlık', badge: 'Özel Kampanya', image: 'https://mock.invalid/uploads/a.png' })
  assert.deepEqual(data.map(row => row.url), [undefined, '/firsatlar', 'https://fixture.invalid/k'])
  assert.equal('url' in data[0], false)
  // The records carry no order field: they are asked for in the order they were made (the app's order).
  assert.deepEqual(asked, ['https://mock.invalid/api/home-page-sliders?populate=*&sort=id:asc'])
})

test('wash home: the pictures are read with the feed and stand in the left column of the board, before the region card and the older sections', () => {
  const page = read(appPath('oto-yikama/page.tsx'))
  assert.match(page, /soft<unknown\[\]>\('\/api\/home\?kind=slides', \[\]\)/, 'a failed read is an empty list')
  const at = ['<PanoTypes', '<HomeSlides slides={feed.slides}', '<WeatherCard', '<RegionAlert', '<HomeOffers', '<FlashStories'].map(text => page.indexOf(text))
  assert.ok(at.every(i => i > 0), JSON.stringify(at))
  assert.deepEqual(at, [...at].sort((a, b) => a - b))
})

test('/yol-yardim: the title, "Yakında Aktif" and the waiting list of the shortcut; no number, price or promise', async () => {
  const opened = []
  const r = createRenderer({ stubs: {
    'next/link': link, '@/components/icons/mobil': icons,
    '@/components/panel/PanelPage': { default: ({ title, back, children }) => h('section', {}, back && h('h1', {}, title), children) },
    '@/components/ServiceWaitlist': { ServiceWaitlist: props => { opened.push(props); return h('div', { 'data-waitlist': props.mode }) } },
    '@/lib/mobil': { useAccount: () => ({ account: { id: 7 } }) },
  } })
  r.set(h(r.load(appPath('yol-yardim/page.tsx')).default))
  await r.settle()
  assert.deepEqual(r.find(n => n.type === 'h1').map(n => r.text(n)), ['Yol Yardım'])
  const words = r.text()
  assert.match(words, /Yakında Aktif/)
  assert.match(words, /Yol yardım açıldığında bildirim alın/)
  assert.doesNotMatch(words, /hazırlanan hizmet/)
  assert.doesNotMatch(words, /\d|₺|TL\b|7\/24|dakika|ücretsiz|garanti/i, 'no number, price, time or promise: ' + words)
  assert.equal(r.find(n => n.props['data-waitlist']).length, 0, 'the window is closed at first')
  r.press('Açılınca Bana Haber Ver')
  await r.settle()
  assert.deepEqual(opened.map(p => [p.mode, p.userId]), [['roadside', 7]])
  opened.at(-1).close()
  await r.settle()
  assert.equal(r.find(n => n.props['data-waitlist']).length, 0)
  assert.deepEqual(r.find(n => n.type === 'a').map(a => a.props.href), ['/hizmet-sec'])
  const layout = read(appPath('yol-yardim/layout.tsx'))
  assert.match(layout, /title: 'Yol Yardım \| Tamirhanem'/)
  assert.doesNotMatch(layout, /\d{3}/, 'no number in the metadata')
})

test('garage: a saved 0 km last maintenance is told from an empty field', async () => {
  const r = createRenderer({ globals: {
    process: { env: { STRAPI_API_URL: 'https://mock.invalid/api' } },
    fetch: async () => Response.json({ data: [
      { id: 1, attributes: { last_maintenance_mileage: 0 } }, { id: 2, attributes: { last_maintenance_mileage: null } },
      { id: 3, last_maintenance_mileage: '0' }, { id: 4 }, { id: 5, last_maintenance_mileage: 45000 }, { id: 6, last_maintenance_mileage: '' },
    ] }),
  } })
  const { GET } = r.load(appPath('api/user/vehicles/route.ts'))
  const result = await GET(new Request('https://local.invalid/api/user/vehicles', { headers: { Authorization: 'Bearer example' } }))
  assert.deepEqual((await result.json()).data.map(v => [v.id, v.lastMaintenanceMileage, v.lastMaintenanceKnown]),
    [[1, 0, true], [2, 0, false], [3, '0', true], [4, 0, false], [5, 45000, true], [6, 0, false]])
  const page = read(appPath('profilim/araclar/page.tsx'))
  // An answer without the new field (an older one) still shows a positive value.
  assert.match(page, /lastMaintenanceKnown: v\.lastMaintenanceKnown === true \|\| Number\(v\.lastMaintenanceMileage\) > 0,/)
  assert.match(page, /\{v\.lastMaintenanceKnown \? `\$\{v\.lastMaintenanceMileage\.toLocaleString\('tr-TR'\)\} km` : '-'\}/, 'the card: "0 km" for a saved 0, "-" for none, as in the app')
  assert.match(page, /lastMaintenanceMileage: v\.lastMaintenanceKnown \? String\(v\.lastMaintenanceMileage\) : '',/, 'the form keeps a saved 0')
})

test('favourites under 380: the title and Yenile stand apart, the three sort chips fit the row', () => {
  const panel = read(appPath('profilim/favoriler/FavoritePanel.tsx'))
  assert.match(panel, /max-lg:!text-lg max-\[379px\]:!text-\[15px\]/, 'title: 18px, 15px under 380')
  assert.match(panel, /max-lg:size-9 max-\[379px\]:size-8 /, 'Yenile: 36px, 32px under 380')
  assert.match(panel, /max-lg:before:-inset-1 max-\[379px\]:before:-inset-1\.5 /, 'its touch stays 44px (32 + 2 x 6)')
  assert.match(panel, /"flex flex-wrap gap-1\.5 max-\[379px\]:gap-1 max-lg:flex-nowrap max-lg:overflow-x-auto[^"]*" role="group" aria-label="Sıralama"/)
  assert.match(panel, /rounded-full border px-3 max-\[379px\]:px-2\.5 text-\[11\.5px\]/)
})
