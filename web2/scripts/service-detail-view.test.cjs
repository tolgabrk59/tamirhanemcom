// Service detail (E35): the rules of serviceAvailability.ts and the real page drawn with test answers.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRenderer, read } = require('./_render.cjs')
const { appPath, srcFile } = require('./_paths.cjs')
const { jsx } = require('react/jsx-runtime')

const PAGE = appPath('servis-ara/[id]/page.tsx')
const rules = createRenderer().load(srcFile('src/lib/serviceAvailability'))
const { initialDetailTab, openStatus, weekHours, serviceMetrics, popularServices, ratingBars, normalizeCampaign, detailPrices } = rules
const day = (open, close) => ({ open, close, closed: false, isOpen: true })
const wednesday = (hour, minute = 0) => new Date(2026, 11, 23, hour, minute)
const pricing = { dis_yikama: { otomobil: { active: true, price: 200, duration: 30 } }, motor_yikama: { otomobil: { active: true, price: 150, duration: 20 } } }

test('initial tab: a wash link opens the price list, everything else the overview', () => {
  assert.equal(initialDetailTab('dis_yikama'), 'services')
  for (const none of [null, undefined, '']) assert.equal(initialDetailTab(none), 'overview')
})

test('status texts; unknown hours say nothing', () => {
  const service = { working_hours: { wednesday: day('09:00:00', '18:00') } }
  assert.deepEqual(openStatus({ is_open_24_7: true }), { text: '7/24 açık', open: true })
  assert.deepEqual(openStatus(service, wednesday(9)), { text: "Şu an açık · 18:00'e kadar", open: true })
  assert.deepEqual(openStatus(service, wednesday(8, 59)), { text: "Bugün 09:00'da açılıyor", open: false })
  assert.deepEqual(openStatus(service, wednesday(18)), { text: 'Bugünkü mesai bitti', open: false })
  assert.equal(openStatus({ working_hours: { wednesday: { closed: true } } }, wednesday(10)).text, 'Bugün tatil')
  assert.equal(openStatus({ working_hours: { wednesday: day('09:00', '00:00') } }, wednesday(23)).open, true, 'closing at midnight')
  for (const none of [{}, { working_hours: null }, { working_hours: { monday: day('09:00', '18:00') } }]) assert.equal(openStatus(none, wednesday(10)), null)
})

test('weekly hours: every day, today marked, a dash for a missing day', () => {
  const rows = weekHours({ working_hours: { monday: { closed: true }, wednesday: day('09:00:00', '18:00:00') } }, wednesday(10))
  assert.deepEqual(rows.map(row => row.text), ['Tatil', '—', '09:00 – 18:00', '—', '—', '—', '—'])
  assert.deepEqual(rows.filter(row => row.today).map(row => row.label), ['Çarşamba'])
  assert.deepEqual(weekHours({}), [])
  assert.equal(weekHours({ is_open_24_7: true })[0].text, '7/24 açık')
})

test('metrics: real figures only, at most three', () => {
  const texts = service => serviceMetrics(service).map(metric => metric.value)
  assert.deepEqual(texts({ success_rate: 97.6, avg_response_time_minutes: 59, unique_customer_count: 101, experience_years: 8 }), ['%98', '59 dk', '101+'])
  assert.deepEqual(texts({ avg_response_time_minutes: 120, unique_customer_count: 100, experience_years: 8 }), ['2 sa', '100', '8 yıl'])
  assert.deepEqual(texts({ success_rate: null, unique_customer_count: 0 }), [])
})

test('popular services and rating bars', () => {
  assert.deepEqual(popularServices([{ key: 'motor_yikama', price: 10 }, { key: 'ic_temizlik', price: 90 }, { key: 'dis_yikama', price: 80 }, { key: 'pasta_cila', price: 20 }]).map(row => row.key), ['dis_yikama', 'ic_temizlik', 'motor_yikama'])
  const loaded = [{ value: 5 }, { value: 5 }, { value: '4' }, { value: 1 }]
  const { average, total, bars } = ratingBars(loaded)
  assert.equal(bars.reduce((sum, bar) => sum + bar.count, 0), loaded.length)
  assert.deepEqual([average, total, bars.map(bar => bar.count)], [3.75, 4, [2, 1, 0, 0, 1]])
  assert.equal(ratingBars([]).average, null)
})

test('removed parts stay out of the page', () => {
  const page = read(PAGE)
  for (const gone of ['services/summary', 'attrs.phone', 'tel:', 'Teklif Al', 'attrs.verified', 'AnimatedSection', 'VEHICLE_LABELS', 'sticky top-16', 'scroll-mt-20', 'scroll-mt-24']) assert.ok(!page.includes(gone), gone)
  assert.equal(page.split('aria-label="Paylaş"').length, 2, 'one share button')
})

// ---- phone view (2026-12-28, mobile app 2.3.0 app/(screens)/service-detail.tsx) ----
// The test renderer has no CSS, so the phone's rules are read from the source as whole class strings: a later edit
// cannot drop one part of a rule unnoticed. Every phone rule is a max-lg: class (or a base with its lg: counterpart),
// so from lg the page is as it was.
test('phone view: the cover is full-bleed with white badges, the sheet and the action card (hero, glassBadge, contentSheet, quickActionsContainer)', () => {
  const page = read(PAGE)
  const cover = page.match(/<div className=\{cn\(panel, '([^']*)'\)}>\s*(?:\{\/\*[^*]*\*\/\s*)?<div className="(relative flex[^"]*)">/)
  assert.ok(cover, 'the cover card')
  for (const token of ['-mx-4', 'md:-mx-6', 'lg:mx-0', 'max-lg:rounded-none', 'max-lg:border-0', 'max-lg:bg-transparent', 'max-lg:shadow-none']) assert.ok(cover[1].split(' ').includes(token), 'edge to edge below lg, the card again from lg: ' + token)
  assert.ok(cover[2].split(' ').includes('h-[242px]') && cover[2].includes('md:h-auto md:min-h-64 md:min-h-80') && !/\blg:/.test(cover[2]), '242px on the phone; from md the old minimum (256, then 320 from md) with no lg: rule')
  const glass = page.match(/const glassBadge = '([^']*)'/)
  for (const token of ['h-8', 'bg-white/95', 'text-[#5A5A5A]']) assert.ok(glass && glass[1].split(' ').includes(token), 'white badge: ' + token)
  const badges = page.match(/<div className="absolute right-3 top-3 flex gap-1.5 lg:hidden">\s*<span className=\{glassBadge\}>([^\n]*)\n\s*<span className=\{glassBadge\}>([^\n]*)\n/)
  assert.ok(badges, 'the score and "Onaylı" at the top right, below lg only')
  assert.ok(badges[1].includes("average.toFixed(1).replace('.', ',')") && badges[2].includes('Onaylı'), 'the score alone, then Onaylı')
  const share = page.match(/<button type="button" aria-label="Paylaş"[\s\S]*?className="([^"]*)"/)
  assert.ok(share[1].includes('left-3 top-3') && share[1].includes('lg:left-auto lg:right-3') && share[1].includes('size-11'), 'the share button stays: top left on the phone, 44px, its old place from lg')
  assert.match(page, /absolute left-3 top-3 flex max-w-\[70%\] flex-wrap gap-2[^"]*max-lg:top-\[68px\]/, 'the other cover badges sit under the share button on the phone')
  assert.match(page, /max-lg:px-\[18px\] max-lg:pt-12 max-lg:pb-8/, 'the cover text keeps 32px below it: the sheet takes 18px, 14px stay')
  assert.match(page, /relative !-mt-\[18px\] rounded-t-\[28px\] bg-th-bg px-4 pt-4 md:px-6 lg:contents/, 'the content sheet: 28px corners, 18px over the cover (important: the card\'s space-y-3 would otherwise win), 16px padding; from lg no box, so the actions sit on the white card as before')
  assert.match(page, /grid grid-cols-3 divide-x divide-th-border\/20 !mt-0 px-2 py-3 max-lg:mb-4 max-lg:rounded-\[20px\] max-lg:border max-lg:border-\[#EFEFF2\] max-lg:bg-white max-lg:px-0 max-lg:py-3/, 'the three actions in their own white card, radius 20')
  // Mobile draws a white heart on a red gradient; the site never puts a white icon on a gradient, so the heart is red on white.
  assert.match(page, /isFavorited \? 'border border-th-border\/20 bg-th-bg text-red-600 max-lg:bg-white max-lg:text-\[#EF4444\] dark:max-lg:bg-th-bg' : quickGold/, 'a saved business: a red heart on a white circle')
  assert.match(page, /rounded-2xl border border-mobile-line bg-white p-1 dark:border-th-border\/30 dark:bg-th-bg max-lg:rounded-xl max-lg:border-0 max-lg:bg-\[#F1F1F4\]/, 'the tab tray: grey, radius 12')
  assert.match(page, /min-h-11 lg:min-h-12 rounded-xl px-0\.25 text-\[13px\] font-semibold lg:text-base lg:font-bold max-lg:rounded-\[10px\] max-lg:whitespace-nowrap max-lg:tracking-tight min-\[380px\]:max-lg:tracking-normal/, 'the tabs: 13px, radius 10, 44px high, one line (tighter letters only under 380px)')
  // A md: rule wins over a max-lg: one (Tailwind order): where a phone rule sets a property, no md: rule may set it.
  for (const [, classes] of page.matchAll(/className="([^"]*)"/g)) {
    const tokens = classes.split(/\s+/)
    const phone = tokens.filter(token => /^(dark:)?max-lg:/.test(token)).map(token => token.slice(token.indexOf(':', 5) + 1))
    for (const tablet of tokens.filter(token => token.startsWith('md:')).map(token => token.slice(3))) assert.ok(!phone.includes(tablet), 'md: and max-lg: on one property: ' + classes)
  }
})

test('phone view: score box, status pill on one line, a grey box with an icon per figure, and the bottom bar (ozetKart, durumHap, metrikKutu, fabContainer)', () => {
  const page = read(PAGE)
  assert.match(page, /shrink-0 rounded-2xl bg-mobile-icon px-4 py-3 text-center dark:bg-brand-500\/15 max-lg:w-24 max-lg:rounded-\[18px\] max-lg:border max-lg:border-\[#F5B300\]\/25 max-lg:bg-\[#FFFBEF\]/, 'the score box: 96px, radius 18')
  assert.match(page, /max-lg:text-\[32px\] max-lg:font-black max-lg:leading-9/, 'the score: 32px')
  assert.match(page, /inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1\.5 text-xs lg:text-sm font-bold max-lg:gap-1\.5 max-lg:px-2\.5 max-lg:whitespace-nowrap/, 'the status pill never wraps')
  assert.match(page, /max-lg:bg-\[#ECFDF5\] max-lg:text-\[#047857\]/, 'open: green on pale green, as mobile')
  assert.match(page, /max-lg:bg-\[#FFF7E6\] max-lg:text-\[#B45309\]/, 'waiting: amber')
  assert.match(page, /grid grid-cols-3 gap-2 text-center max-lg:gap-1\.5/, 'three figures in a row, 6px apart')
  assert.match(page, /flex min-w-0 flex-col max-lg:items-center max-lg:gap-px max-lg:rounded-2xl max-lg:bg-\[#F8F8FA\] max-lg:px-0\.5 max-lg:py-2 dark:max-lg:bg-th-bg-alt/, 'each figure in its own grey box, radius 14')
  assert.match(page, /<Icon size=\{14\} className="hidden text-\[#B78900\] max-lg:block dark:max-lg:text-mobile-brand" aria-hidden \/>/, 'its icon, below lg only')
  assert.match(page, /max-lg:text-\[9px\] max-lg:font-semibold max-lg:text-\[#8A8A8A\] dark:max-lg:text-th-fg-sub">\{metric\.label\}/, 'the label: 9px, readable in dark mode')
  assert.match(page, /bg-white px-5 pt-3 pb-\[calc\(1\.5rem\+env\(safe-area-inset-bottom\)\)\]/, 'the bar: 20px side padding')
  assert.match(page, /: 'grid-cols-\[1fr_1\.6fr\]'\)/, 'the two buttons 1 : 1.6 at every width: two equal columns cut "Randevu Oluştur" in the 320px card')
  assert.match(page, /min-h-\[52px\] lg:min-h-12 items-center justify-center gap-1\.5 whitespace-nowrap rounded-2xl lg:rounded-xl border-\[1\.5px\] lg:border border-mobile-brand/, 'Soru Sor: 52px, radius 16, 1.5px yellow border')
  assert.match(page, /min-h-\[52px\] lg:min-h-12 items-center justify-center gap-1\.5 whitespace-nowrap btn-gold px-4 py-3 rounded-2xl lg:rounded-xl text-\[15px\] lg:text-base font-extrabold lg:font-bold/, 'Randevu Oluştur: 52px, radius 16, 15px')
  // The bar icons are the mobile set (Mci*/Ion*): 20px on the phone (the Devam Et arrow 18px), 16px from lg, never squeezed there.
  assert.deepEqual([...page.matchAll(/(MciChatQuestionOutline|IonArrowForward|MciCalendarCheck|MciCalendarRemoveOutline) className="(w-(?:5|\[18px\]) h-(?:5|\[18px\]) lg:w-4 lg:h-4 lg:shrink-0)"/g)].map(match => [match[1], match[2]]), [['MciChatQuestionOutline', 'w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0'], ['IonArrowForward', 'w-[18px] h-[18px] lg:w-4 lg:h-4 lg:shrink-0'], ['MciCalendarCheck', 'w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0'], ['MciCalendarRemoveOutline', 'w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0']], 'the four bar icons: 20px on the phone, 16px from lg, never squeezed there')
  const disabled = page.match(/<button type="button" disabled aria-disabled="true"[^\n]*className="([^"]*)"><MciCalendarRemoveOutline /)[1].split(' ')
  assert.ok(disabled.includes('lg:px-2') && !disabled.some(token => token.endsWith('whitespace-nowrap')), 'the closed button: a long reason wraps inside it')
})

test('the summary: icon, value and label in each figure box, in the mobile order', async () => {
  const r = open({ answers: { '/api/services/5': shop('A', { success_rate: 44, avg_response_time_minutes: 60, unique_customer_count: 9 }) } })
  await r.settle()
  const figures = r.find(node => node.type === 'dl')[0].props.children
  // Mobile metrikKutu: icon, value, label. From lg the icon is hidden and the value stays over the label.
  assert.deepEqual(figures.map(box => box.props.children.map(part => part.type === 'dt' || part.type === 'dd' ? part.type : 'icon')), [['icon', 'dd', 'dt'], ['icon', 'dd', 'dt'], ['icon', 'dd', 'dt']])
  for (const box of figures) {
    const classes = box.props.className.split(' ')
    assert.ok(classes.includes('flex-col') && !classes.some(token => /(^|:)(flex-(col|row)-reverse|flex-row|order-)/.test(token)), 'no width turns the value and the label around')
  }
  assert.deepEqual(figures.map(box => box.props.children[2].props.children), ['Tamamlanma', 'Yanıt süresi', 'Müşteri'])
  assert.deepEqual(figures.map(box => box.props.children[1].props.children), ['%44', '1 sa', '9'])
  assert.ok(figures.every(box => box.props.children[0].props.size === 14 && box.props.children[0].props['aria-hidden'] === true))
  assert.equal(r.find(node => node.props['aria-label'] === 'Paylaş').length, 1, 'the share button is still drawn')
})

/** The real page; answers maps a path to { status, body } or a promise of it. */
function open({ answers, id = '5', query = '', enabled = ['car_wash'], campaigns = [], user = null, allow = () => true }) {
  const nav = { id, query, pushed: [], api: [], enabled, calls: [], events: [] }
  const empty = () => null
  const box = tag => ({ children, ...props }) => jsx(tag, { ...props, children })
  const element = { closest: empty, focus() {}, scrollIntoView() {} }
  const answer = async (url, options) => {
    nav.calls.push([url, options])
    // A late answer (a promise) or a failing one (a function that rejects when asked) is given per request.
    const found = await (typeof answers[url] === 'function' ? answers[url]() : answers[url] ?? { body: { success: true, data: url.endsWith('/appointments') ? {} : [], next: null } })
    return { ok: (found.status ?? 200) < 400, status: found.status ?? 200, json: async () => found.body }
  }
  const listeners = {}
  class CustomEvent { constructor(type, opts) { this.type = type; this.detail = opts?.detail } }
  const events = {
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn) },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter(f => f !== fn) },
    dispatchEvent(event) { nav.events.push(event); return true },
  }
  // A finished login: the stored session changes and the page's th-auth listener runs.
  const signIn = next => { user = next; for (const fn of listeners['th-auth'] || []) fn(new CustomEvent('th-auth')) }
  const r = createRenderer({
    stubs: {
      'next/link': { default: box('a') }, 'next/image': { default: ({ src, alt }) => jsx('img', { src, alt }) },
      'next/navigation': { useParams: () => ({ id: nav.id }), useSearchParams: () => new URLSearchParams(nav.query), useRouter: () => ({ push: url => nav.pushed.push(url) }) },
      '@/components/service-search/BookingAccess': { BookingLink: box('a'), useBookingAccess: () => ({ allow, checking: !!nav.checking }) },
      '@/components/ServiceMode': { useServiceMode: () => ({ enabled: nav.enabled }) },
      '@/components/service-search/ServiceMap': { default: empty },
      '@/components/ReportReview': { default: ({ userName }) => jsx('i', { children: 'Bildir:' + userName }) },
      '@/components/panel/PanelPage': { default: box('main') }, '@/components/panel/useGoBack': { useGoBack: () => empty },
      '@/components/layout/useHomePanel': { useHomePanel: () => ({ ref: {}, dismiss() {} }) },
      '@/lib/useCampaigns': { useCampaigns: () => ({ campaigns: [] }) },
      '@/lib/mobil': { panel: '', mobileButton: '', token: () => user?.jwt || '', api: async path => {
        nav.api.push(path)
        const found = await (answers['/api/mobil?path=' + encodeURIComponent(path)] ?? {})
        if ((found.status ?? 200) >= 400) throw Object.assign(new Error(found.body?.message || 'hata'), { status: found.status })
        return found.body ?? (path.startsWith('wash-home') ? { data: [{ campaigns }] } : {})
      } },
    },
    globals: {
      fetch: answer, window: events, console: { ...console, error() {} }, document: { getElementById: () => element }, location: { href: 'https://example.org/' },
      localStorage: { getItem: () => user && JSON.stringify(user) }, StorageEvent: class {}, CustomEvent, requestAnimationFrame: run => run(),
    },
  })
  const Page = r.load(PAGE).default
  r.set(jsx(Page, {}))
  return Object.assign(r, { nav, signIn,
    has: text => r.text().includes(text),
    tab: () => r.find(node => node.props.role === 'tab' && node.props['aria-selected']).map(node => r.text(node)).join(),
    booking: () => r.find(node => node.type === 'a' && String(node.props.href).startsWith('/randevu?')).map(node => node.props.href + ' ' + r.text(node)),
  })
}
const shop = (name, more = {}) => ({ body: { success: true, data: { id: 5, attributes: { name, serviceTypes: ['car_wash'], available: true, working_hours: { monday: day('09:00', '18:00') }, categories: [{ name: 'Fren' }], ...more } } } })

test('overview first: three actions, four tabs, one panel, one booking link; no phone', async () => {
  const r = open({ answers: { '/api/services/5': shop('Parlak Yıkama', { car_wash_pricing: pricing, phone: 'TELEFON-1', success_rate: 96, has_wifi: true, latitude: 41, longitude: 29 }) } })
  await r.settle()
  // P19: the one h1 is the panel header "Servis Detayı" / "Hizmet bilgileri ve randevu" (mobile service-detail.tsx:934);
  // PanelPage is the `main` stub here, so its props are read. The business name stays on the cover as an h2.
  // Before: h1 = the business name, no page title.
  const shell = r.find(node => node.type === 'main')[0]
  assert.deepEqual([shell.props.title, shell.props.subtitle], ['Servis Detayı', 'Hizmet bilgileri ve randevu'])
  assert.deepEqual(r.find(node => node.type === 'h1'), [], 'the page draws no h1 of its own: the title in PanelPage is the only h1')
  assert.deepEqual(r.find(node => node.type === 'h2').map(node => r.text(node)).slice(0, 1), ['Parlak Yıkama'], 'the business name is the cover heading')
  assert.deepEqual(r.find(node => node.props.role === 'tab').map(node => r.text(node)), ['Genel Bakış', 'Hizmetler', 'Yorumlar', 'Fotoğraflar'])
  assert.equal(r.find(node => node.props.role === 'tabpanel').length, 1)
  assert.equal(r.tab(), 'Genel Bakış')
  for (const text of ['Yol Tarifi', 'Kampanyalar', 'Favori', 'Onaylı', 'Konum bilgisi yok', 'Haritada göster', 'Popüler hizmetler', 'Wi-Fi', '%96', 'Çalışma saatleri']) assert.ok(r.has(text), text)
  for (const text of ['TELEFON-1', 'Teklif Al', 'Randevusuz']) assert.ok(!r.has(text), text)
  assert.deepEqual(r.booking(), ['/randevu?servis=Parlak%20Y%C4%B1kama&serviceId=5&tip=car_wash Randevu Oluştur'])
  assert.equal(r.find(node => node.type === 'button' && r.text(node) === 'Soru Sor').length, 1)
})

test('a wash link opens the price list with the service pressed and Devam Et', async () => {
  const r = open({ query: 'hizmet=dis_yikama', answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }) } })
  await r.settle()
  assert.equal(r.tab(), 'Hizmetler')
  assert.deepEqual(r.find(node => node.props['aria-pressed'] === true).map(node => node.props['aria-label']), ['Dış Yıkama'])
  assert.ok(r.has('1 hizmet seçildi') && r.has('30 dk') && r.has('KDV Dahil'))
  assert.deepEqual(r.booking(), ['/randevu?servis=A&serviceId=5&tip=car_wash&hizmet=dis_yikama Devam Et'])
  r.find(node => node.props['aria-label'] === 'Dış Yıkama')[0].props.onClick()
  await r.settle()
  assert.ok(!r.has('hizmet seçildi') && r.has('Randevu Oluştur'), 'unpicked')
})

test('a closed type keeps its price list without buttons and names the reason', async () => {
  // industrial closed, then every flag still on its way (null: open() would replace undefined by its default)
  for (const enabled of [['car_wash'], null]) {
    const r = open({ query: 'hizmet=dis_yikama', enabled, answers: { '/api/services/5': shop('A', { serviceTypes: ['industrial'], car_wash_pricing: pricing }) } })
    await r.settle()
    const list = r.find(node => node.props['aria-label'] === 'Hizmet seçimi')
    assert.ok(r.text(list[0]).includes('Dış Yıkama'))
    assert.equal(r.find((node, parents) => node.type === 'button' && parents.some(parent => parent.props['aria-label'] === 'Hizmet seçimi')).length, 0)
    const closed = r.button('Şu anda açık değil').props
    assert.deepEqual([closed.disabled, closed.title], [true, enabled ? 'Bu hizmet şu anda açık değil.' : undefined])
    assert.deepEqual(r.booking(), [])
  }
})

test('a wash business is bookable with the wash flag off and before the flags arrive (D1)', async () => {
  for (const enabled of [['industrial'], [], null]) {
    const r = open({ query: 'hizmet=dis_yikama', enabled, answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }) } })
    await r.settle()
    assert.deepEqual(r.booking(), ['/randevu?servis=A&serviceId=5&tip=car_wash&hizmet=dis_yikama Devam Et'], JSON.stringify(enabled))
  }
})

test('?tip=industrial at a wash + industrial business waits for the flags, then books what they say', async () => {
  const multi = { '/api/services/5': shop('A', { serviceTypes: ['industrial', 'car_wash'], car_wash_pricing: pricing }) }
  const link = (tip, key = '') => '/randevu?servis=A&serviceId=5&tip=' + tip + (key && '&hizmet=' + key)
  const hrefs = r => r.booking().map(text => text.split(' ')[0])
  for (const [answer, tip] of [[['car_wash', 'industrial'], 'industrial'], [['industrial'], 'industrial'], [['car_wash'], 'car_wash'], [[], 'car_wash']]) {
    const r = open({ query: 'tip=industrial', enabled: null, answers: multi })
    await r.settle()
    assert.deepEqual(hrefs(r), [], 'pending: no booking link')
    assert.equal(r.button('Yükleniyor…').props.disabled, true)
    assert.ok(!r.has('Şu anda açık değil'))
    r.nav.enabled = answer
    r.touch()
    await r.settle()
    assert.deepEqual(hrefs(r), [link(tip)], JSON.stringify(answer))
  }
  for (const [query, key] of [['', ''], ['tip=car_wash', ''], ['hizmet=dis_yikama', 'dis_yikama'], ['tip=industrial&hizmet=dis_yikama', 'dis_yikama']]) {
    const r = open({ query, enabled: null, answers: multi })
    await r.settle()
    assert.deepEqual(hrefs(r), [link('car_wash', key)], 'pending, no wait: ' + query)
  }
})

test('the list panel follows the same rule and keeps the selection in its detail link', async () => {
  const box = tag => ({ children, href, disabled }) => jsx(tag, { href, disabled, children })
  const show = async props => {
    const r = createRenderer({
      stubs: {
        'next/link': { default: box('a') }, 'next/image': { default: () => null }, '@/components/service-search/BookingAccess': { BookingLink: box('a') },
        'framer-motion': { AnimatePresence: ({ children }) => children, motion: { div: box('div') } }, '@/components/ServiceMode': { useServiceMode: () => ({ enabled: undefined }) },
      },
      globals: { window: { addEventListener() {}, removeEventListener() {} }, document: { body: { style: {} } } },
    })
    const service = { id: 5, name: 'A', location: '', available: true, working_hours: { monday: day('09:00', '18:00') }, serviceTypes: ['industrial', 'car_wash'] }
    r.set(jsx(r.load('src/components/service-search/ServiceDetailPanel.tsx').default, { service, isOpen: true, onClose() {}, ...props }))
    await r.settle()
    const href = start => r.find(node => node.type === 'a' && String(node.props.href).startsWith(start)).map(node => node.props.href)
    return { book: href('/randevu'), detail: href('/servis-ara'), waiting: r.text().includes('Yükleniyor…') }
  }
  const booked = (tip, key = '') => ({ book: ['/randevu?servis=A&servis_id=5&tip=' + tip + key], detail: ['/servis-ara/5?tip=' + tip + key], waiting: false })
  assert.deepEqual(await show({ selectedTip: 'industrial' }), { book: [], detail: ['/servis-ara/5?tip=industrial'], waiting: true })
  for (const selectedTip of [null, 'car_wash']) assert.deepEqual(await show({ selectedTip }), booked('car_wash'))
  assert.deepEqual(await show({ selectedTip: 'industrial', washKey: 'dis_yikama' }), booked('car_wash', '&hizmet=dis_yikama'))
  assert.deepEqual(await show({ selectedTip: 'industrial', enabledModes: ['car_wash', 'industrial'] }), booked('industrial'))
  assert.deepEqual(await show({ selectedTip: 'industrial', enabledModes: ['car_wash'] }), booked('car_wash'))
})

test('not accepting bookings: the reason is written above the disabled button', async () => {
  const r = open({ answers: { '/api/services/5': shop('A', { available: false }) } })
  await r.settle()
  assert.ok(r.has('Bu servis geçici olarak yeni randevu kabul etmiyor.'))
  assert.equal(r.button('Kapalı').props.disabled, true)
})

test('without wash prices the real categories are listed; brands follow the contract, or its absence', async () => {
  const r = open({ answers: { '/api/services/5': shop('A', { supported_vehicles: ['Audi', 'BMW', 'Fiat', 'Ford', 'Opel', 'Seat', 'Volvo'] }) } })
  await r.settle()
  assert.equal(r.find(node => node.props.href === '#araclar').map(node => r.text(node)).join(), 'Audi,BMW,Fiat,Ford,Opel,+2')
  r.find(node => node.props.href === '#araclar')[5].props.onClick({ preventDefault() {} })
  await r.settle()
  assert.equal(r.tab(), 'Hizmetler')
  for (const text of ['Hizmet Alanları', 'Fren', 'Volvo']) assert.ok(r.has(text), text)
  const bare = open({ answers: { '/api/services/5': shop('A') } })
  await bare.settle()
  bare.press('Hizmetler')
  await bare.settle()
  assert.ok(bare.has('Desteklenen araç bilgisi bulunmuyor'))
})

test('404, failure and retry are told apart', async () => {
  const missing = open({ answers: { '/api/services/5': { status: 404, body: {} } } })
  await missing.settle()
  assert.ok(missing.has('Servis Bulunamadı') && !missing.has('Tekrar dene'))
  const answers = { '/api/services/5': { status: 500, body: { success: false } } }
  const failed = open({ answers })
  await failed.settle()
  assert.ok(failed.has('Servis bilgileri yüklenemedi') && !failed.has('Servis Bulunamadı'))
  answers['/api/services/5'] = shop('Geri Geldi')
  failed.press('Tekrar dene')
  await failed.settle()
  assert.ok(failed.has('Geri Geldi'))
})

// P18 §4.6: the detail is read like the mobile app reads it: with the visitor's own JWT, a guest with no credential.
const sentHeader = options => ({ authorization: new Headers(options?.headers || {}).get('authorization'), names: Object.keys(options?.headers || {}).map(name => name.toLowerCase()) })
test('detail request: a signed-in visitor sends their JWT, a guest no Authorization header; 404, failure and retry stay', async () => {
  const detailCalls = r => r.nav.calls.filter(([url]) => url === '/api/services/5').map(([, options]) => sentHeader(options))
  const answers = { '/api/services/5': { status: 500, body: { success: false } } }
  const signed = open({ user: { id: 7, jwt: 'visitor-jwt' }, answers })
  await signed.settle()
  assert.ok(signed.has('Servis bilgileri yüklenemedi'))
  answers['/api/services/5'] = shop('Geri Geldi')
  signed.press('Tekrar dene')
  await signed.settle()
  assert.ok(signed.has('Geri Geldi'))
  assert.deepEqual(detailCalls(signed), Array(2).fill({ authorization: 'Bearer visitor-jwt', names: ['authorization'] }), 'the first read and the retry both carry the session')

  for (const user of [null, { id: 7, jwt: '' }]) {
    const guest = open({ user, answers: { '/api/services/5': shop('Misafir') } })
    await guest.settle()
    assert.ok(guest.has('Misafir'))
    assert.deepEqual(detailCalls(guest), [{ authorization: null, names: [] }], 'no header at all, never an empty or "Bearer null" one')
  }
  const missing = open({ user: { id: 7, jwt: 'visitor-jwt' }, answers: { '/api/services/5': { status: 404, body: {} } } })
  await missing.settle()
  assert.ok(missing.has('Servis Bulunamadı') && !missing.has('Tekrar dene'))
  assert.equal(detailCalls(missing)[0].authorization, 'Bearer visitor-jwt')
})

test('booking link: the business of a /randevu?serviceId= link is read with the stored session, a guest with no header', async () => {
  const source = read(appPath('randevu/page.tsx'))
  const identity = source.match(/function bookingIdentity\(\)[^{]*\{\n([\s\S]*?)\n\}\n/)
  const call = source.match(/\n( *const session = bookingIdentity\(\)\?\.jwt\n *fetch\('\/api\/services\/' \+ wantedService, [^\n]+\))\n/)
  assert.ok(identity && call, 'the linked business is requested with the stored session')
  const ask = stored => {
    const calls = []
    const bookingIdentity = new Function('localStorage', identity[1]).bind(null, { getItem: () => stored })
    new Function('bookingIdentity', 'wantedService', 'fetch', call[1].replace(/\n *fetch\(/, '\nreturn fetch('))(bookingIdentity, '985', (url, options) => { calls.push([url, sentHeader(options)]) })
    return calls
  }
  assert.deepEqual(ask(JSON.stringify({ id: 7, jwt: 'visitor-jwt' })), [['/api/services/985', { authorization: 'Bearer visitor-jwt', names: ['authorization'] }]])
  for (const stored of [null, '{}', 'bozuk', JSON.stringify({ id: 7, jwt: '  ' }), JSON.stringify({ id: 7, jwt: null }), JSON.stringify({ jwt: 'kimliksiz' })])
    assert.deepEqual(ask(stored), [['/api/services/985', { authorization: null, names: [] }]], String(stored))
  // Nothing else of the effect moved: it still runs once per linked business.
  assert.ok(source.includes("  }, [wantedService, locked, campaignParam])"))
})

test('"Tekrar dene" also reads the reviews, the wash campaigns and the campaign context again', async () => {
  const answers = { '/api/services/5': { status: 500, body: {} }, '/api/services/5/reviews': { status: 500, body: {} } }
  const r = open({ user: { id: 7, jwt: 't' }, answers })
  await r.settle()
  const reads = path => r.nav.api.filter(call => call === path).length
  const before = ['wash-home-campaigns/grouped', 'service-user-wash-counts/my-all-service-stats'].map(reads)
  answers['/api/services/5'] = shop('Geri Geldi')
  answers['/api/services/5/reviews'] = { body: { success: true, next: null, data: [{ id: 1, value: 5, comment: 'Geri gelen yorum', user: { id: 8, name: 'Ayşe Y.' } }] } }
  r.press('Tekrar dene')
  await r.settle()
  assert.deepEqual(['wash-home-campaigns/grouped', 'service-user-wash-counts/my-all-service-stats'].map(reads), before.map(count => count + 1))
  r.press('Yorumlar')
  await r.settle()
  assert.ok(r.has('Geri gelen yorum') && !r.has('Yorumların tamamı yüklenemedi.'))
})

test('the fixed booking bar stays clear of the raised assistant button and the page keeps its room', async () => {
  for (const [more, room] of [[{}, '6.75rem'], [{ available: false }, '11.75rem']]) {
    const r = open({ answers: { '/api/services/5': shop('A', more) } })
    await r.settle()
    const bar = r.find(node => node.props['aria-label'] === 'Randevu')[0].props.className.split(' ')
    // Below lg the bar reaches the screen edge and fills the tab bar's notch with its own colour;
    // the bottom padding clears the 65px bar plus the raised centre button (1.5rem) — only under a drawn bar.
    // /servis-ara/5 is a sub page: without the bar the box rests on the safe area.
    assert.ok(['pt-3', 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]', 'max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]', 'lg:p-4'].every(name => bar.includes(name)) && !bar.includes('pb-6'), 'the box rests on the safe area; the 65px room only under a drawn bar')
    assert.ok(!bar.includes('pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]'), 'no unconditional 65px room on a sub page')
    assert.ok(r.text(r.find(node => node.type === 'style')[0]).includes('padding-bottom:' + room))
  }
})

test('moving to another business never shows the first one, even when its answer comes late', async () => {
  let late
  const answers = { '/api/services/5': shop('Birinci'), '/api/services/6': new Promise(done => { late = done }) }
  const r = open({ answers })
  await r.settle()
  assert.ok(r.has('Birinci'))
  r.nav.id = '6'
  r.touch()
  await r.settle()
  assert.ok(r.has('Yükleniyor...') && !r.has('Birinci'))
  late(shop('İkinci'))
  await r.settle()
  assert.ok(r.has('İkinci') && !r.has('Birinci'))
})

test('reviews: bars for the loaded set, "Yorum yok" for a bare rating, report menu for others only', async () => {
  const reviews = { body: { success: true, next: null, data: [{ id: 1, value: 5, comment: null, user: { id: 8, name: 'Ayşe Y.' } }, { id: 2, value: 3, comment: 'İyi', user: { id: 7, name: 'Can' } }] } }
  const r = open({ user: { id: 7, jwt: 't' }, answers: { '/api/services/5': shop('A', { rating: 4.5, reviewCount: 2 }), '/api/services/5/reviews': reviews } })
  await r.settle()
  assert.ok(r.has('Müşteriler ne diyor?') && r.has('2 değerlendirme') && r.has('4,5'))
  r.press('Yorumlar')
  await r.settle()
  assert.ok(r.has('Yorum yok') && r.has('Ayşe Y.') && r.has('Bildir:Ayşe Y.') && !r.has('Bildir:Can'))
  assert.deepEqual(r.find(node => /yıldız/.test(node.props['aria-label'])).map(node => node.props['aria-label']), ['5 yıldız: 1', '4 yıldız: 0', '3 yıldız: 1', '2 yıldız: 0', '1 yıldız: 0'])
  assert.ok(!r.has('puanın dağılımı'), 'everything is loaded')
  {
    const part = open({ answers: { '/api/services/5': shop('A'), '/api/services/5/reviews': { body: { ...reviews.body, next: 1 } }, '/api/services/5/reviews?before=1': { status: 500, body: {} } } })
    await part.settle()
    part.press('Yorumlar')
    await part.settle()
    assert.ok(part.has('Yüklenen 2 puanın dağılımı') && part.has('Yorumların tamamı yüklenemedi.'))
  }
})

test('discounts: badge texts, cheapest first, the sheet and its information', async () => {
  const campaigns = [
    { id: 1, serviceId: 5, campaignType: 'first_wash', title: 'Hoş geldin', discountType: 'percentage', discountValue: 10, applicableServices: ['dis_yikama'] },
    { id: 2, serviceId: 5, campaignType: 'loyalty', loyaltyWashCount: 5, title: 'Sadık', discountType: 'fixed_amount', discountValue: 50, applicableServices: ['dis_yikama', 'motor_yikama'] },
  ]
  assert.equal(detailPrices(pricing, campaigns.map(normalizeCampaign))[0].best, 150)
  const r = open({ query: 'hizmet=dis_yikama', campaigns, answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }) } })
  await r.settle()
  const badges = r.find(node => node.props['aria-haspopup'] === 'dialog' && /indirim$/.test(node.props['aria-label']))
  assert.deepEqual(badges.map(node => r.text(node)), ['2 indirim', '50,00 ₺ indirim'])
  badges[0].props.onClick()
  await r.settle()
  const cards = r.find(node => node.type === 'article').map(node => r.text(node))
  assert.ok(cards[0].includes('Sadık') && cards[0].includes('EN UYGUN') && cards[0].includes('Giriş yapmanız gerekli'))
  assert.ok(cards[1].includes('Hoş geldin') && !cards[1].includes('EN UYGUN'))
  const book = r.find(node => node.type === 'button' && r.text(node) === 'Randevu Al')
  assert.deepEqual(book.map(node => node.props.disabled), [true, false])
  r.find(node => node.props['aria-label'] === 'Sadık ayrıntıları')[0].props.onClick()
  await r.settle()
  for (const text of ['Müdavim Kampanyası', '(5 yıkamada 1 ödül)', 'Geçerli Hizmetler', 'Bu kampanya için ek detay bulunmamaktadır.', 'Tamam']) assert.ok(r.has(text), text)
  await book[1].props.onClick()
  await r.settle()
  assert.deepEqual(r.nav.pushed, ['/randevu?serviceId=5&tip=car_wash&campaign=1'])
})

test('booking from the discount sheet: the access check refusal closes it, so its window is not behind it', async () => {
  const campaigns = [{ id: 1, serviceId: 5, campaignType: 'first_wash', title: 'Hoş geldin', discountType: 'percentage', discountValue: 10, applicableServices: ['dis_yikama'] }]
  const r = open({ query: 'hizmet=dis_yikama', campaigns, allow: () => false, answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }) } })
  await r.settle()
  r.find(node => node.props['aria-haspopup'] === 'dialog' && /indirim$/.test(node.props['aria-label']))[0].props.onClick()
  await r.settle()
  assert.equal(r.find(node => node.type === 'article').length, 1)
  await r.find(node => node.type === 'button' && r.text(node) === 'Randevu Al')[0].props.onClick()
  await r.settle()
  assert.equal(r.find(node => node.type === 'article').length, 0, 'closed although the access check refused')
  assert.deepEqual(r.nav.pushed, [])
  const body = read(PAGE).match(/async function openCampaign\([^)]*\) \{\n([\s\S]*?)\n  \}/)[1]
  // P20: the sheet stays open while the server is asked (the button shows that it is busy), so the access check
  // comes first; on its refusal the sheet closes at once, before a window opens over the page.
  assert.ok(body.indexOf('bookingAccess.allow()') < body.indexOf('setDiscountKey(undefined)'), 'closed on the refusal')
})

// ---- the server's decision (campaign eligibility): asked once when a signed-in customer moves from a campaign to booking ----
const ELIG = id => '/api/mobil?path=' + encodeURIComponent(`wash-home-campaigns/${id}/eligibility`)
const asked = r => r.nav.calls.map(call => call[0]).filter(url => url.includes('eligibility'))
const firstWash = { id: 1, serviceId: 5, campaignType: 'first_wash', title: 'Hoş geldin', discountType: 'percentage', discountValue: 10, applicableServices: ['dis_yikama'] }
async function campaignSheet(options) {
  const r = open({ query: 'hizmet=dis_yikama', campaigns: [firstWash], ...options, answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }), ...options.answers } })
  await r.settle()
  r.find(node => node.props['aria-haspopup'] === 'dialog' && /indirim$/.test(node.props['aria-label']))[0].props.onClick()
  await r.settle()
  const book = () => r.find(node => node.type === 'button' && /^(Randevu Al|Kontrol ediliyor…)$/.test(r.text(node)))
  return Object.assign(r, { book, click() { book()[0].props.onClick(); book()[0].props.onClick() } })
}
const withUser = answers => ({ user: { id: 7, jwt: 't' }, answers })

test('campaign to booking, signed in: the server is asked once per click (a double click is one); allowed goes on as before', async () => {
  const r = await campaignSheet(withUser({ [ELIG(1)]: { body: { eligible: true, reason: null, discount: null } } }))
  assert.equal(r.book().length, 1)
  r.click()
  await r.settle()
  assert.deepEqual(asked(r), [ELIG(1)], 'one query')
  assert.equal(r.nav.calls.find(call => call[0] === ELIG(1))[1].headers.Authorization, 'Bearer t')
  assert.deepEqual(r.nav.pushed, ['/randevu?serviceId=5&tip=car_wash&campaign=1'])
  assert.ok(r.nav.api.includes('wash-home-campaigns/1/click'), 'the click is still counted')
  assert.equal(r.find(node => node.type === 'article').length, 0, 'the sheet closed')
  assert.equal(r.find(node => node.props.role === 'alert').length, 0)
})

test('campaign to booking, signed in: while the answer is out the button is busy, the page is not locked and the sheet stays', async () => {
  let answer
  const r = await campaignSheet(withUser({ [ELIG(1)]: new Promise(done => { answer = done }) }))
  r.click()
  await r.settle()
  assert.deepEqual(asked(r), [ELIG(1)], 'the double click made one query')
  assert.equal(r.book()[0].props.disabled, true)
  assert.equal(r.book()[0].props['aria-busy'], true)
  assert.equal(r.text(r.book()[0]), 'Kontrol ediliyor…')
  assert.equal(r.find(node => node.type === 'article').length, 1, 'the sheet stays')
  assert.equal(r.find(node => node.type === 'button' && node.props['aria-label'] === 'Kapat')[0].props.disabled, undefined, 'the sheet can still be closed')
  assert.deepEqual(r.nav.pushed, [])
  answer({ body: { eligible: true, reason: null, discount: null } })
  await r.settle()
  assert.deepEqual(r.nav.pushed, ['/randevu?serviceId=5&tip=car_wash&campaign=1'])
})

test('campaign to booking, signed in: denied does not go on, the click is not counted and the server\'s reason is an alert', async () => {
  const r = await campaignSheet(withUser({ [ELIG(1)]: { body: { eligible: false, reason: 'Bu serviste ilk yıkama hakkını kullandın' } } }))
  r.click()
  await r.settle()
  assert.deepEqual(r.nav.pushed, [])
  assert.ok(!r.nav.api.includes('wash-home-campaigns/1/click'), 'no click for a refused campaign')
  assert.equal(r.find(node => node.type === 'article').length, 1, 'the sheet stays')
  const alerts = r.find(node => node.props.role === 'alert')
  assert.equal(alerts.length, 1)
  assert.equal(r.text(alerts[0]), 'Bu serviste ilk yıkama hakkını kullandın', 'the server\'s text, as mobile shows it')
  assert.equal(r.book()[0].props.disabled, true, 'the refused campaign cannot be asked again from this sheet')
  assert.equal(r.text(r.book()[0]), 'Randevu Al')
  assert.equal(r.find(node => node.type === 'button' && node.props['aria-label'] === 'Kapat')[0].props.disabled, undefined)
})

test('campaign to booking, signed in: unknown (5xx, a network error, a reply in another shape) keeps today\'s way', async () => {
  for (const [name, make] of [
    ['502', () => ({ status: 502, body: { message: 'Kampanya uygunluğu doğrulanamadı.' } })],
    ['network', () => Promise.reject(Error('ağ'))],
    ['another shape', () => ({ body: { eligible: 'yes' } })],
    ['empty', () => ({ body: {} })],
  ]) {
    const r = await campaignSheet(withUser({ [ELIG(1)]: make }))
    r.click()
    await r.settle()
    assert.deepEqual(r.nav.pushed, ['/randevu?serviceId=5&tip=car_wash&campaign=1'], name)
    assert.equal(r.find(node => node.props.role === 'alert').length, 0, name)
  }
})

test('campaign to booking: a guest is never asked; a session change while the answer is out drops it', async () => {
  const guest = await campaignSheet({})
  guest.book()[0].props.onClick()
  await guest.settle()
  assert.deepEqual(asked(guest), [], 'no query for a guest')
  assert.deepEqual(guest.nav.pushed, ['/randevu?serviceId=5&tip=car_wash&campaign=1'])
  let answer
  const changed = await campaignSheet(withUser({ [ELIG(1)]: new Promise(done => { answer = done }) }))
  changed.click()
  await changed.settle()
  assert.deepEqual(asked(changed), [ELIG(1)])
  changed.signIn({ id: 8, jwt: 'u' })
  await changed.settle()
  answer({ body: { eligible: false, reason: 'Başka hesabın cevabı' } })
  await changed.settle()
  assert.deepEqual(changed.nav.pushed, [], 'not gone on')
  assert.equal(changed.find(node => node.props.role === 'alert').length, 0, 'nothing of the old account is shown')
  assert.equal(changed.book()[0].props.disabled, false, 'busy is over')
})

test('question dialog: named, empty text cannot be sent', async () => {
  const r = open({ user: { id: 7, jwt: 't' }, answers: { '/api/services/5': shop('A') } })
  await r.settle()
  r.press('Soru Sor')
  await r.settle()
  const dialog = r.find(node => node.type === 'dialog' && node.props['aria-label'] === 'Servise Soru Sor')
  assert.equal(dialog.length, 1)
  assert.ok(r.text(dialog[0]).includes('Konum bilgisi yok'))
  assert.equal(r.button('Gönder').props.disabled, true)
  r.type('Sorunuz', 'Açık mısınız?')
  await r.settle()
  assert.equal(r.button('Gönder').props.disabled, false)
  await r.submit()
  await r.settle()
  assert.ok(r.has('Sorunuz başarıyla gönderildi!'))
})

test('guest calendar: never hidden; a slot tap asks for login, the choice waits and books after it', async () => {
  const section = read(PAGE).match(/<section className=\{cn\(panel, '([^']*)'\)}>\s*(?:\{\/\*[^*]*\*\/\n\s*)?<div className="flex items-center justify-between mb-4">\s*<h2[^>]*>Randevu Takvimi/)
  assert.ok(section, 'the calendar section is found')
  assert.doesNotMatch(section[1], /hidden/, 'the calendar is on every width')
  const r = open({ answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing, is_open_24_7: true }) } })
  await r.settle()
  const day = () => r.find(node => node.type === 'button' && /^\d{4}-\d{2}-\d{2}$/.test(node.props['aria-label']) && !node.props.disabled)
  const slot = () => r.find(node => node.type === 'button' && /^\d{2}:\d{2}$/.test(r.text(node)) && !node.props.disabled)
  assert.equal(slot().length, 0, 'a day is chosen first')
  // At the end of a month only today is selectable: go to the next month first.
  if (day().length < 2) {
    r.find(node => node.type === 'button' && node.props['aria-label'] === 'Sonraki ay')[0].props.onClick()
    await r.settle()
  }
  day()[1].props.onClick()
  await r.settle()
  const chosen = day()[1].props['aria-label'], time = r.text(slot()[0])
  assert.ok(slot().length > 0)
  slot()[0].props.onClick()
  await r.settle()
  assert.deepEqual(r.nav.pushed, [], 'a guest books nothing')
  const asked = r.nav.events.filter(event => event.type === 'open-login-modal')
  assert.equal(asked.length, 1)
  assert.deepEqual(asked[0].detail, { tab: 'login' })
  assert.equal(day()[1].props['aria-label'], chosen, 'the day stays chosen')
  // The account check of the new session is still running: the choice waits for it.
  r.nav.checking = true
  r.signIn({ id: 1, jwt: 'jwt-1', username: 'U' })
  await r.settle()
  assert.deepEqual(r.nav.pushed, [], 'nothing books while the account is being checked')
  r.nav.checking = false
  r.press('Fotoğraflar')
  await r.settle()
  assert.deepEqual(r.nav.pushed, [`/randevu?date=${chosen}&time=${time}&serviceId=5&tip=car_wash`], 'the kept choice books after the login')
})

test('guest: a loyalty card offers login; the sheet closes first and the same row reopens after the login', async () => {
  const campaigns = [{ id: 2, serviceId: 5, campaignType: 'loyalty', loyaltyWashCount: 5, title: 'Sadık', discountType: 'fixed_amount', discountValue: 50, applicableServices: ['dis_yikama'] }]
  const r = open({ query: 'hizmet=dis_yikama', campaigns, answers: { '/api/services/5': shop('A', { car_wash_pricing: pricing }) } })
  await r.settle()
  r.find(node => node.props['aria-haspopup'] === 'dialog' && /indirim$/.test(node.props['aria-label']))[0].props.onClick()
  await r.settle()
  const cards = () => r.find(node => node.type === 'article')
  const login = () => r.find(node => node.type === 'button' && r.text(node) === 'Giriş yap')
  assert.equal(cards().length, 1)
  assert.equal(login().length, 1, 'the loyalty card of a guest has a login button')
  assert.ok(r.text(cards()[0]).includes('Giriş yapmanız gerekli'))
  login()[0].props.onClick()
  await r.settle()
  assert.equal(cards().length, 0, 'the sheet closed before the login window')
  assert.equal(r.nav.events.at(-1).type, 'open-login-modal')
  r.signIn({ id: 1, jwt: 'jwt-1', username: 'U' })
  await r.settle()
  assert.equal(cards().length, 1, 'the same row is open again')
  assert.ok(r.text(cards()[0]).includes('Sadık'))
  assert.equal(login().length, 0, 'no login button for a signed-in visitor')
})

test('non-wash discounts: drawn from the public list, in the overview and the services tab; silent when empty, failing or unknown', async () => {
  const list = '/api/mobil?path=service-discounts%2Fservice%2F5'
  const discount = { id: 3, title: 'Fren bakımı', description: 'Disk değişimi', category: 'Fren', discountType: 'percentage', discountValue: 15, originalPrice: 1000, startDate: '', endDate: '2027-01-31' }
  const headings = page => page.find(node => node.type === 'h2' && page.text(node) === 'İndirimler').length
  const r = open({ answers: { '/api/services/5': shop('Endüstri', { serviceTypes: ['industrial'] }), [list]: { body: { data: [discount] } } } })
  await r.settle()
  assert.equal(headings(r), 1)
  for (const text of ['Fren bakımı', '%15 indirim', 'Fren', 'Disk değişimi', '1.000,00 ₺', '850,00 ₺']) assert.ok(r.has(text), text)
  assert.ok(r.nav.api.includes('service-discounts/service/5'))
  r.press('Hizmetler')
  await r.settle()
  assert.equal(headings(r), 1, 'the services tab lists them too')
  for (const [answer, label] of [[{ body: { data: [] } }, 'empty'], [{ status: 502, body: { message: 'Servise ulaşılamadı.' } }, 'failing'], [{ status: 404, body: { message: 'İşlem bulunamadı' } }, 'unknown']]) {
    const other = open({ answers: { '/api/services/5': shop('Endüstri', { serviceTypes: ['industrial'] }), [list]: answer } })
    await other.settle()
    assert.equal(other.find(node => node.props['aria-label'] === 'İndirimler').length, 0, label + ': no section')
    assert.ok(!other.has('İndirimler'), label + ': no heading')
    assert.ok(!other.has('alamadı') && !other.has('bulunamadı'), label + ': no error text')
  }
})
