// docs/panel-parity/UI-NOTLARI.md B maddeleri: B15, B19, B20, B21, B23, B24, B25, B26, B28 ve profil "Çevrimdışı Mod" rozeti.
// Mobil kanıt: CarWashHome.tsx:5185-5196, CarWashMyAppointments.tsx:6573-6633 / 7942-7967, ProfileTab.tsx:223-236 / 594-622 /
// 659-663 / 781, components/home/LoyaltyBubble.tsx, (user)/Wallet.tsx:168.
// Run: node --test scripts/ui-notes-b.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const React = require('react')
const { jsx } = require('react/jsx-runtime')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')
const h = React.createElement
const ts = require('typescript')

function loadTs(file) {
  const out = {}
  new Function('exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(out)
  return out
}

// ---- B15 ----
test('B15 a select that dropped the native arrow gets a chevron inside the panel, unless it draws one of its own', () => {
  const css = read(srcPath('src/app/globals.css'))
  const start = css.indexOf('[data-panel] select.appearance-none:not(:has(~ svg)) {')
  assert.ok(start > 0, 'the rule exists')
  const body = css.slice(start, css.indexOf('}', start))
  assert.match(body, /padding-right: 2\.25rem;/)
  assert.match(body, /background-image: url\("data:image\/svg\+xml[^"]*m6 9 6 6 6-6/)
  assert.match(body, /background-position: right 0\.75rem center;/)
  assert.match(body, /background-repeat: no-repeat;/)
  // The note: /randevu selects use appearance-none without any icon of their own.
  const randevu = read(appPath('randevu/page.tsx'))
  assert.ok((randevu.match(/className="input-dark appearance-none cursor-pointer/g) || []).length >= 8)
  assert.doesNotMatch(randevu, /ChevronDown/, 'no chevron of its own on /randevu')
  // servis-ara draws its own beside the select (pr-7 + ChevronDownIcon): excluded by :has(~ svg).
  assert.match(read(appPath('servis-ara/page.tsx')), /<ChevronDownIcon className="absolute right-2 top-1\/2/)
})
// The chevron rule above only reaches a select that gave up the native arrow; one that kept it shows Chrome's dark
// native arrow on the dark input. Every select on /randevu must carry appearance-none, the alternative-time one too.
test('B15 every select on /randevu carries appearance-none, so the chevron rule reaches each one', () => {
  const randevu = read(appPath('randevu/page.tsx'))
  // The tag carries arrow functions (=>), so it is read as the text from "<select" to the element's end, not up to the first ">".
  const selects = randevu.split(/(?=<select\b)/).slice(1).map(chunk => chunk.slice(0, chunk.indexOf('</select>')))
  assert.ok(selects.length >= 9, 'the selects were found: ' + selects.length)
  const bare = selects.filter(chunk => !/\bappearance-none\b/.test(chunk))
  assert.deepEqual(bare.map(chunk => (chunk.match(/aria-label="([^"]+)"/) || [])[1] ?? chunk.slice(0, 40)), [], 'selects still on the native arrow')
})

// ---- B20 / B21 ----
test('B20/B21 home rows: the phone scroller shows no scrollbar; services use five tablet columns and four to six desktop pills and the other rows share the width', async () => {
  const feed = read(appPath('oto-yikama/HomeFeed.tsx'))
  assert.match(feed, /const row = 'flex gap-3 overflow-x-auto snap-x pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 \[scrollbar-width:none\] \[&::-webkit-scrollbar\]:hidden'/)
  assert.match(feed, /const tiles = ' sm:grid sm:grid-cols-5 sm:snap-none sm:overflow-visible sm:pb-0 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 lg:gap-y-4'/)
  assert.match(feed, /const spread = ' sm:grid sm:grid-cols-\[repeat\(auto-fit,minmax\(11rem,1fr\)\)\] sm:snap-none sm:overflow-visible sm:pb-0'/)
  // Madde 4: on the phone the tile is a pill sized by its content (name and icon), no fixed width; from sm the grid cell.
  assert.match(feed, /shrink-0 snap-start sm:w-auto text-center group/, 'a service tile gives up its phone width')
  assert.match(feed, /mx-auto flex items-center rounded-full border border-\[color:var\(--c-line\)\] bg-\[color:var\(--c-pale\)\] py-2 pl-2 pr-3[^"]*group-hover:bg-\[color:var\(--c-soft\)\][^"]*sm:max-lg:block sm:max-lg:rounded-2xl/, 'category-tinted phone and desktop pills, stacked on tablet')
  assert.match(feed, /grid size-8 shrink-0 place-items-center rounded-full border border-\[color:var\(--c\)\] bg-\[color:var\(--c-soft\)\]/, 'phone: the category-coloured outlined round icon (32px)')
  assert.match(feed, /ml-2 block max-w-\[90px\] text-left text-xs font-semibold[^"']*text-th-fg truncate/, 'phone: the name beside the icon')
  assert.match(feed, /mt-1 block text-\[9px\] leading-tight text-th-fg-muted[^"']*sm:text-th-fg-sub/, 'phone: the price in a line under the pill')
  assert.match(feed, /title="Hizmetler" badge=\{categories\.length\} solidBadge/, 'the count of Hizmetler is the filled badge')
  assert.match(feed, /bg-mobile-brand py-1 text-white sm:bg-brand-500\/15 sm:py-0\.5 sm:text-brand-500/, 'phone: filled yellow badge with white number; from sm the pale pill')
  assert.match(feed, /const card = 'shrink-0 snap-start sm:w-auto rounded-2xl/, 'a card gives up its phone width')
  assert.equal((feed.match(/className=\{row \+ tiles\}/g) || []).length, 1, 'Hizmetler')
  assert.equal((feed.match(/className=\{row \+ spread\}/g) || []).length, 3, 'Favoriler, Son Yorumlar, Hızlı İpuçları')
  assert.match(feed, /const serviceGrid = spread \+ ' lg:grid-cols-3 xl:grid-cols-4 /)
  assert.match(feed, /className=\{row \+ serviceGrid\}>\s*\{items\.map/)
  assert.match(feed, /className=\{row \+ \(nearby \? spread : serviceGrid\)\}>\s*\{services\.map/)
  const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
  const view = createRenderer({
    stubs: { 'next/link': { default: ({ children, ...props }) => h('a', props, children) }, '@/components/icons': icons,
      '@/components/DiscountPanel': { default: () => null }, '@/lib/mobil': { api: () => {} }, './HomeCards': { ghostButton: '' } },
  })
  const cats = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, key: 'k' + i, name: 'Hizmet ' + i, icon: null, startingPrice: null }))
  view.set(h(view.load(appPath('oto-yikama/HomeFeed.tsx')).Categories, { categories: cats }))
  await view.settle()
  const tilesBox = view.find(n => n.type === 'div' && String(n.props.className).includes('sm:grid-cols-5'))
  assert.equal(tilesBox.length, 1)
  assert.ok(tilesBox[0].props.className.includes('[scrollbar-width:none]') && tilesBox[0].props.className.includes('[&::-webkit-scrollbar]:hidden'))
  assert.equal(view.find(n => n.type === 'a' && String(n.props.className).includes('sm:w-auto')).length, 15)
  assert.equal(view.find(n => n.type === 'a' && String(n.props.className).includes('w-28')).length, 0, 'no fixed 7rem tile on the phone')
  const badge = view.find(n => n.type === 'span' && String(n.props.className).includes('bg-mobile-brand py-1'))
  assert.deepEqual(badge.map(n => n.props.children), [15], 'the filled badge holds the count')
  view.set(h(view.load(appPath('oto-yikama/HomeFeed.tsx')).ServiceRow, { title: 'En Yakın', icon: null, href: '/servis-ara', services: [
    { id: 1, name: 'A', district: 'Çorlu', rating: 4, reviewCount: 2, image: null }, { id: 2, name: 'B', district: 'Çorlu', rating: 4, reviewCount: 2, image: null },
  ], nearby: true }))
  await view.settle()
  const two = view.find(n => n.type === 'div' && String(n.props.className).includes('repeat(auto-fit,minmax(11rem,1fr))'))
  assert.equal(two.length, 1, 'two cards share the row on the tablet and the desktop')
  // Madde 5 (phone ServiceCardCompact / DiscountedCardItem of mobile): the rating on the left and the distance on the right,
  // the amenity seats under a hairline only when the business told its amenities.
  // 2026-12-28 (p23): the phone card takes the app's compact card width (156px, ServiceCardCompact/Medium); from sm the grid cell as before.
  assert.match(feed, /className=\{card \+ ' w-\[156px\] sm:w-44 block hover:border-brand-500\/40'\}/, 'the phone card is 156px wide')
  assert.match(feed, /<Rating service=\{service\} count=\{nearby\} className=\{instead \? 'sm:hidden' : undefined\} \/>/, 'the rating is always drawn on the phone; from sm the nearest list drops it for the distance')
  assert.match(feed, /hidden font-normal text-th-fg-muted sm:inline">\(\{service\.reviewCount\}\)/, 'the count in brackets waits for sm')
  assert.match(feed, /\(known \? 'flex' : 'hidden sm:flex'\) \+ ' items-center justify-center border-t border-th-border\/30 pt-2/, 'the amenity row')
  for (const colour of ['#4CAF50', '#2196F3', '#795548', '#FF9800']) assert.ok(feed.includes("'text-[" + colour + "]']"), 'amenity colour ' + colour)
  assert.match(feed, /min-h-11 rounded-xl bg-\[#FBC300\] py-1\.5 text-xs font-extrabold text-\[#5A5A5A\][^"]*">Detaylar<\/button>/, 'the filled yellow "Detaylar" on the phone')
  assert.match(feed, /text-\[12\.5px\] font-extrabold text-\[#D93A3A\]/, 'the discounted price is red and extra bold')
  const links = view.find(n => n.type === 'a' && String(n.props.className).includes('w-[156px]'))
  assert.equal(links.length, 2)
  const link = links[0]
  const meta = link.props.children[1].props.children.find(node => node && node.type === 'span' && String(node.props.className).includes('justify-between'))
  assert.deepEqual(meta.props.children.map(node => node.type === 'span' && node.props.children?.length === 0 ? 'distance' : 'rating'), ['rating', 'rating'], 'no place: the rating on the left and nothing on the right')
  const amenityRow = link => link.props.children[1].props.children.at(-1)
  assert.deepEqual(links.map(card => String(amenityRow(card).props.className).split(' ').slice(0, 2)), [['hidden', 'sm:flex'], ['hidden', 'sm:flex']], 'no amenity data: the row waits for sm')
  view.set(h(view.load(appPath('oto-yikama/HomeFeed.tsx')).ServiceRow, { title: 'En Yakın', icon: null, href: '/servis-ara', services: [
    { id: 1, name: 'A', district: 'Çorlu', rating: 4.5, reviewCount: 12, image: null, distance: 3.5, has_wifi: true },
    { id: 2, name: 'B', district: 'Çorlu', rating: 4.5, reviewCount: 12, image: null, distance: 3.5, has_parking: false },
  ], nearby: true }))
  await view.settle()
  const far = view.find(n => n.type === 'a' && String(n.props.className).includes('w-[156px]'))[0]
  const row = far.props.children[1].props.children.find(node => node && node.type === 'span' && String(node.props.className).includes('justify-between'))
  // 2026-12-28 (p23): on the phone the nearest card draws the distance as the app's pale yellow pill with a navigation icon in front of the text.
  assert.deepEqual(row.props.children.map(node => node.type === 'span' && String(node.props.className).includes('text-[11px]') ? String(node.props.children.at(-1)) : 'rating'), ['rating', '≈ 3,5 km'], 'a known distance stands on the right, the rating stays on the left')
  assert.ok(String(amenityRow(far).props.className).startsWith('flex items-center justify-center border-t'), 'amenity data: the row is drawn')
  assert.deepEqual(amenityRow(far).props.children.map(seat => seat.props.children.at(-1).props.children.props['aria-hidden']), [true, false, true, true], 'only the known amenity is named; the unknown ones stay decorative')
  assert.ok(String(amenityRow(view.find(n => n.type === 'a' && String(n.props.className).includes('w-[156px]'))[1]).props.className).startsWith('flex items-center justify-center border-t'), 'a "no" answer is still data: the row is drawn')
  assert.equal(view.find(n => n.type === 'a' && String(n.props.className).includes('sm:w-auto')).length, 2)
})

// ---- B23 ----
test('B23 the appointment chip row hides its scrollbar, like the mobile filter bar', () => {
  assert.match(read(appPath('profilim/randevular/AppointmentList.tsx')),
    /<div className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-x-visible \[scrollbar-width:none\] \[&::-webkit-scrollbar\]:hidden" role="group" aria-label="Randevu durumu">/)
})

// ---- B24 / B25 ----
test('B24/B25 randevular: the mobile empty state after a good read; Yenile is an icon in the title row', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  assert.match(list, /aria-label="Boş randevular"/)
  assert.match(list, /owner \? 'Henüz randevu yok' : 'Henüz Randevunuz Yok'/)
  assert.match(list, /'Müşterileriniz randevu aldığında burada görünür\. Fiyatlarınız ve çalışma saatleriniz tam olursa sizi daha kolay bulurlar\.'\s*: 'Aracınızın bakımı için ilk adımı atın ve parlak bir başlangıç yapın!'/)
  // Phone parity: the empty state is the mobile one (CarWashMyAppointments 8040-8058): the app's car-wash icon in a pale gold disc
  // below lg, and the add icon of the app on the button.
  assert.match(list, /\{!owner && <Link className=\{btn \+ ' gap-2'\} href="\/randevu"><IonAddCircle aria-hidden className="size-\[18px\]" \/>Randevu Oluştur<\/Link>\}/)
  assert.match(list, /<span aria-hidden className="grid place-items-center max-lg:mb-1 max-lg:size-20 max-lg:rounded-full max-lg:bg-\[#FFF3CD\] max-lg:text-\[#E0A800\] dark:max-lg:bg-brand-500\/15 \[&>svg\]:size-10 lg:\[&>svg\]:size-16"><MciCarWash \/><\/span>/, 'the wash icon of the mobile empty state')
  assert.ok(!list.includes('<CarFront aria-hidden className="size-16'), 'no lucide stand-in is left in the empty state')
  // Only after a successful read, never beside a failed one.
  assert.match(list, /const listEmpty = !busy && !refreshing && !loadFailed && loadedScope === scope && !current\.length && !showingOffers/)
  assert.match(list, /current\.length && !visible\.length \? 'Bu bölümde randevu yok\.' : ''/, 'a filter without rows keeps the plain line')
  // B25: Wallet.tsx:168 — the refresh icon sits in the title row, beside "Randevu Al".
  assert.match(list, /actions=\{<>\s*\{refreshIcon\}\s*\{!owner && <>\s*<Link className=\{btn \+ ' max-lg:!hidden'\} href="\/randevu">Randevu Al<\/Link>\s*<Link href="\/randevu" aria-label="Randevu Oluştur" title="Randevu Oluştur"\s+className="[^"]*lg:hidden"/)
  assert.match(list, /<button type="button" aria-label="Yenile" title="Yenile" className="hidden lg:inline-flex size-11 items-center justify-center rounded-xl border border-th-border\/40 text-th-fg hover:bg-th-fg\/5 disabled:opacity-60"/)
  assert.match(list, /\{hasOffers && <button type="button" aria-pressed=\{showingOffers\}[\s\S]*?\n\s+<\/button>\}\n\s+<\/div>/, 'the row under the title holds the offers switch only')
})

// ---- B26 ----
test('B26 one bell per breakpoint; Bildirimler and Gelen Bildirimler no longer share an icon; the inbox stays reachable', () => {
  const r = loadTs(srcPath('src/lib/profileMenu.ts'))
  const items = r.profileMenu(false, true).flatMap(s => s.items)
  const settings = items.find(i => i.label === 'Bildirimler'), inbox = items.find(i => i.label === 'Gelen Bildirimler')
  assert.equal(settings.icon, 'bell')
  assert.equal(inbox.icon, 'inbox')
  assert.equal(inbox.href, '/profilim/bildirimler')
  assert.ok(!r.profileMenu(true, true).flatMap(s => s.items).some(i => i.href === '/profilim/bildirimler'), 'E31-05: the owner reaches the inbox with the header bell')
  const page = read(appPath('profilim/page.tsx'))
  assert.match(page, /import \{[^}]*\bInbox\b[^}]*\} from '@\/components\/icons'/)
  // Phone parity: the menu icons are the app's (MCI/Ionicons); the inbox keeps the lucide Inbox as before.
  assert.match(page, /chat: MciChatProcessing,\n\s+bell: MciBellRing, inbox: Inbox, help: MciHelpCircle/)
  // Phone and tablet: PanelHeader.tsx:44 draws the bell right above this header; from lg that header is gone and the page bell (ProfileTab.tsx:617-619) shows.
  assert.match(page, /const settingsBell = 'hidden lg:grid size-11 place-items-center rounded-full bg-white\/25 text-mobile-text transition-colors hover:bg-white\/40'/)
})

// ---- B28 ----
test('B28 the menu is cut once, in order, into two columns of similar weight', () => {
  const r = loadTs(srcPath('src/lib/profileMenu.ts'))
  const names = cols => cols.map(c => c.map(s => s.title).join('|'))
  assert.deepEqual(names(r.menuColumns(r.profileMenu(false, true))), ['GENEL|GEÇMİŞ VE FAVORİLER', 'AYARLAR VE DESTEK|DİĞER'])
  assert.deepEqual(names(r.menuColumns(r.profileMenu(false, false))), ['GENEL|GEÇMİŞ VE FAVORİLER', 'AYARLAR VE DESTEK|DİĞER'])
  assert.deepEqual(names(r.menuColumns(r.profileMenu(true, true))), ['İŞLETME|MÜŞTERİLER', 'AYARLAR VE DESTEK'])
  assert.deepEqual(names(r.menuColumns(r.profileMenu(true, true, 'industrial'))), ['İŞLETME|MÜŞTERİLER', 'AYARLAR VE DESTEK'])
  assert.deepEqual(r.menuColumns([]), [[]])
  assert.deepEqual(names(r.menuColumns(r.profileMenu(false, true).slice(0, 1))), ['GENEL'])
  for (const owner of [true, false]) assert.deepEqual(r.menuColumns(r.profileMenu(owner, true)).flat(), r.profileMenu(owner, true), 'the order is kept')
  const page = read(appPath('profilim/page.tsx'))
  assert.match(page, /<PanelPage variant="list" className="space-y-5 pt-0 md:pt-6">/)
  assert.match(page, /const columns = menuColumns\(menuSections\)/)
  assert.match(page, /<div className="space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">/)
  assert.match(page, /<div key=\{index\} className="mb-5 space-y-5 md:mb-0 md:flex md:flex-col md:gap-5 md:space-y-0">/)
  assert.doesNotMatch(page, /md:col-span-2|columns=\{2\}/)
})

const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
async function profilePage({ error = '', onLine = true } = {}) {
  const listeners = new Map()
  const main = ({ className, children }) => jsx('main', { className, children })
  const navigator = { onLine }
  const r = createRenderer({
    stubs: {
      '../../../../package.json': { default: require('../package.json') },
      '@/components/panel/PanelPage': { default: main },
      '@/components/icons': icons,
      // The mobile icons of the page carry their name the same way, so the icon of a row can be told apart.
      '@/components/icons/mobil': icons,
      '@/app/(panel)/oto-yikama/HomeCards': { GuestBanner: () => null },
      '@/components/account/ProfilePhotoDialog': { default: () => null },
      '@/components/ServiceMode': { useStoredServiceType: () => 'car_wash' },
      'next/link': { default: ({ href, children, className, ...rest }) => jsx('a', { href, className, 'aria-label': rest['aria-label'], children }) },
      '@/lib/mobil': { useAccount: () => ({ account: { id: 7 }, checking: false, error, retryAccount() {} }), api: async () => ({ user: {} }) },
    },
    globals: {
      StorageEvent: class {}, navigator,
      localStorage: { getItem: () => JSON.stringify({ id: 7, username: 'ali', jwt: 'mock', name: 'Ali' }), removeItem() {} },
      fetch: async () => Response.json({ features: { paymentMode: 'lead_gen' } }),
      window: Object.assign({ location: new URL('https://web.invalid/profilim'), history: { replaceState() {} } }, {
        addEventListener(type, fn) { listeners.set(type, fn) }, removeEventListener(type) { listeners.delete(type) }, dispatchEvent() {},
      }),
    },
  })
  r.set(jsx(r.load(appPath('profilim/page.tsx')).default, {}))
  await r.settle()
  return Object.assign(r, { navigator, async fire(type) { listeners.get(type)?.(); r.touch(); await r.settle() } })
}

test('B28 the page: on the phone the sections follow each other, from md in two columns', async () => {
  const w = await profilePage()
  const grid = w.find(n => n.type === 'div' && n.props.className === 'space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0')
  assert.equal(grid.length, 1)
  const columns = w.find(n => n.type === 'div' && n.props.className === 'mb-5 space-y-5 md:mb-0 md:flex md:flex-col md:gap-5 md:space-y-0', )
  assert.deepEqual(columns.map(c => c.children.map(child => w.text(child.children[0]))), [['GENEL', 'GEÇMİŞ VE FAVORİLER'], ['AYARLAR VE DESTEK', 'DİĞER']])
  const main = w.find(n => n.type === 'main')[0]
  assert.equal(w.find(n => n.props['data-profile-header'] !== undefined).length, 1)
  assert.ok(main.children.includes(grid[0]), 'the grid is a direct child of the page box, after the header')
  assert.ok(main.children.indexOf(grid[0]) > main.children.indexOf(w.find(n => n.props['data-profile-header'] !== undefined)[0]))
})

test('B26 the page: the inbox row carries its own icon; the bell is the page\'s own from lg only', async () => {
  const w = await profilePage()
  const rows = w.find(n => n.type === 'a' && n.props['aria-label'] === undefined && /^\/profilim\/(tercihler|bildirimler)$/.test(n.props.href))
  const iconOf = row => w.find(n => n.type === 'svg').filter(n => n.parents.includes(row)).map(n => n.props['data-icon'])[0]
  assert.deepEqual(rows.map(n => [n.props.href, w.text(n), iconOf(n)]).sort(), [['/profilim/bildirimler', 'Gelen Bildirimler', 'Inbox'], ['/profilim/tercihler', 'Bildirimler', 'MciBellRing']])
  const bell = w.find(n => n.props['aria-label'] === 'Bildirim ayarları')[0]
  assert.ok(bell.props.className.startsWith('hidden lg:grid '))
  assert.equal(bell.props.href, '/profilim/tercihler')
})

// ---- Çevrimdışı Mod ----
test('profile: the "Çevrimdışı Mod" badge follows navigator.onLine; offline the profile stays with the user at hand, other errors keep the error screen', async () => {
  const page = read(appPath('profilim/page.tsx'))
  assert.match(page, /const \[offline, setOffline\] = useState\(false\)/, 'the first paint carries no badge (server and client agree)')
  assert.match(page, /window\.addEventListener\('online', read\)/)
  assert.match(page, /window\.addEventListener\('offline', read\)/)
  assert.match(page, /setOffline\(navigator\.onLine === false\)/)
  const online = await profilePage()
  assert.equal(online.find(n => n.props['data-offline-badge'] !== undefined).length, 0)
  online.navigator.onLine = false
  await online.fire('offline')
  const badge = online.find(n => n.props['data-offline-badge'] !== undefined)
  assert.equal(badge.length, 1)
  assert.equal(badge[0].props.role, 'status')
  assert.equal(online.text(badge[0]), 'Çevrimdışı Mod')
  assert.match(badge[0].props.className, /bg-\[#5A5A5A\]/, 'offlineBadge #5A5A5A (ProfileTab.tsx:1098-1104)')
  assert.match(badge[0].props.className, /text-\[10px\] text-white/, 'offlineText 10 px white')
  online.navigator.onLine = true
  await online.fire('online')
  assert.equal(online.find(n => n.props['data-offline-badge'] !== undefined).length, 0)
  // A failed account read: on line it is the error screen with Tekrar dene; offline the profile stays (ProfileTab.tsx:232-236).
  const broken = await profilePage({ error: 'Oturum doğrulanamadı. Yeniden giriş yapın.' })
  assert.match(broken.text(), /Hesap bilgileri alınamadı\./)
  assert.equal(broken.find(n => n.props['data-offline-badge'] !== undefined).length, 0)
  const cut = await profilePage({ error: 'Oturum doğrulanamadı. Yeniden giriş yapın.', onLine: false })
  assert.doesNotMatch(cut.text(), /Hesap bilgileri alınamadı\./)
  assert.match(cut.text(), /Ali/)
  assert.equal(cut.find(n => n.props['data-offline-badge'] !== undefined).length, 1)
  assert.ok(cut.find(n => n.type === 'a' && n.props.href === '/profilim/tercihler' && n.props['aria-label'] === undefined).length === 1, 'the menu is still there offline')
})

// ---- B19 ----
function bubble(saved = null, width = 390) {
  const store = new Map(saved ? [['home.loyaltyBubble.position.7', JSON.stringify(saved)]] : [])
  const listeners = new Map()
  const r = createRenderer({
    stubs: {
      'next/link': { default: ({ children, ...props }) => h('a', props, children) }, '@/components/icons': icons,
      '@/lib/mobil': { api: async () => ({}), login() {}, token: () => 't', mobileButton: 'btn', panel: 'panel' },
    },
    globals: {
      localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
      window: { innerWidth: width, innerHeight: 844, addEventListener(type, fn) { listeners.set(type, fn) }, removeEventListener() {} },
      document: { addEventListener() {}, removeEventListener() {} },
    },
  })
  return Object.assign(r, { store, listeners })
}
const bubble_ = r => r.find(n => n.props['data-loyalty-bubble'] !== undefined)[0]
const pill = r => r.find(n => n.type === 'button' && /^Hediyeye|hediye yıkama/.test(String(n.props['aria-label'])))[0]
const pointer = (node, type, x, y, id = 1) => node.props['on' + type]({ pointerId: id, clientX: x, clientY: y, button: 0, currentTarget: { setPointerCapture() {} }, preventDefault() {} })
test('B19 the gift bubble: a tap opens, a drag moves it and it sticks to the nearest edge, the place is remembered, arrow keys move it too', async () => {
  const r = bubble()
  r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).LoyaltyBubble, { userId: 7, loyalty: { availableRewards: 0, currentWashes: 2, targetWashes: 5, progress: 40, totalWashes: 2, totalRewardsEarned: 0, washesUntilReward: 3, hasReward: false } }))
  await r.settle()
  assert.equal(bubble_(r).props.style, undefined, 'the default corner (right-3 bottom-24) while nothing was dragged')
  assert.match(bubble_(r).props.className, / right-3 bottom-\[116px\] lg:bottom-24/)
  assert.equal(pill(r).props.className.includes('touch-none'), true, 'a touch drag does not scroll the page')
  // A tap: under 4 px is a press, not a drag (LoyaltyBubble.tsx:160-162).
  pointer(pill(r), 'PointerDown', 300, 700)
  pointer(pill(r), 'PointerMove', 302, 701)
  assert.equal(bubble_(r).props.style, undefined)
  pointer(pill(r), 'PointerUp', 302, 701)
  pill(r).props.onClick()
  await r.settle()
  assert.match(r.text(), /Hediye Yıkama/, 'the window opens')
  assert.equal(r.store.has('home.loyaltyBubble.position.7'), false)
  r.listeners.get('keydown')({ key: 'Escape' })
  await r.settle()
  assert.doesNotMatch(r.text(), /Hediye Yıkama/, 'Escape closes it')
  // A drag: 390 wide, 168 wide bubble → the left edge is 12 px; y starts at the phone corner (844 - 48 - 116 = 680).
  pointer(pill(r), 'PointerDown', 300, 700)
  pointer(pill(r), 'PointerMove', 100, 600)
  await r.settle()
  assert.deepEqual(bubble_(r).props.style, { left: 12, top: 580 })
  pointer(pill(r), 'PointerUp', 100, 600)
  await r.settle()
  assert.deepEqual(bubble_(r).props.style, { left: 12, top: 580 }, 'it sticks to the left edge')
  assert.doesNotMatch(bubble_(r).props.className, / right-3 bottom-/)
  assert.deepEqual(JSON.parse(r.store.get('home.loyaltyBubble.position.7')), { side: 'left', y: 580 }, 'the place is kept like the mobile one (STORAGE_POSITION)')
  pill(r).props.onClick()
  await r.settle()
  assert.doesNotMatch(r.text(), /Hediye Yıkama/, 'the click that ends a drag is not a press')
  pointer(pill(r), 'PointerDown', 100, 600)
  pointer(pill(r), 'PointerUp', 100, 600)
  pill(r).props.onClick()
  await r.settle()
  assert.match(r.text(), /Hediye Yıkama/, 'the next press opens the window')
  r.listeners.get('keydown')({ key: 'Escape' })
  await r.settle()
  // The right edge and the limits.
  pointer(pill(r), 'PointerDown', 100, 600)
  pointer(pill(r), 'PointerMove', 380, -500)
  await r.settle()
  assert.deepEqual(bubble_(r).props.style, { left: 390 - 168 - 12, top: 64 }, 'x stops 12 px before the right edge, y under the top bar')
  pointer(pill(r), 'PointerUp', 380, -500)
  await r.settle()
  assert.deepEqual(JSON.parse(r.store.get('home.loyaltyBubble.position.7')), { side: 'right', y: 64 })
  // Keyboard: left/right pick the edge, up/down move in steps; a non-arrow key is left alone.
  let prevented = 0
  const key = (k) => pill(r).props.onKeyDown({ key: k, preventDefault() { prevented++ } })
  key('ArrowLeft')
  await r.settle()
  assert.equal(bubble_(r).props.style.left, 12)
  key('ArrowDown')
  await r.settle()
  assert.equal(bubble_(r).props.style.top, 64 + 24)
  assert.equal(prevented, 2)
  key('Enter')
  assert.equal(prevented, 2, 'Enter is left to the button')
  assert.deepEqual(JSON.parse(r.store.get('home.loyaltyBubble.position.7')), { side: 'left', y: 88 })
  // The close hides it until the numbers change (STORAGE_DISMISSED).
  r.find(n => n.type === 'button' && n.props['aria-label'] === 'Kapat')[0].props.onClick()
  await r.settle()
  assert.equal(bubble_(r), undefined)
  assert.equal(r.store.get('home.loyaltyBubble.dismissedFor.7'), 'progress:2/5')
  // The remembered place comes back with the next visit, inside the window.
  const again = bubble({ side: 'right', y: 5000 })
  again.set(h(again.load(appPath('oto-yikama/HomeCards.tsx')).LoyaltyBubble, { userId: 7, loyalty: { availableRewards: 1, currentWashes: 0, targetWashes: 5, progress: 0, totalWashes: 5, totalRewardsEarned: 1, washesUntilReward: 5, hasReward: true } }))
  await again.settle()
  assert.deepEqual(bubble_(again).props.style, { left: 390 - 168 - 12, top: 844 - 48 - 12 }, 'y is pulled back above the bottom edge')
})

test('B19 the gift bubble: the remembered place is fitted again once the pill is drawn, so a wide pill on the right edge stays inside the window', async () => {
  // Desktop (1.1.2027): from lg the pill's type is larger (210 px measured at 1366 and 1667), wider than the 168 px
  // the phone measures.
  const r = bubble({ side: 'right', y: 300 }, 1667)
  const loyalty = { availableRewards: 8, currentWashes: 0, targetWashes: 5, progress: 0, totalWashes: 40, totalRewardsEarned: 8, washesUntilReward: 5, hasReward: true }
  r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).LoyaltyBubble, { userId: 7, loyalty }))
  await r.settle()
  // Until the pill is drawn its size is unknown (168 px): the place computed from it would hang over the edge.
  assert.deepEqual(bubble_(r).props.style, { left: 1667 - 168 - 12, top: 300 })
  // The browser has measured the drawn pill (210 px); the next time it is drawn (the numbers change) the place follows the real size.
  bubble_(r).props.ref.current = { offsetWidth: 210, offsetHeight: 52 }
  r.find(n => n.type === 'button' && n.props['aria-label'] === 'Kapat')[0].props.onClick()
  await r.settle()
  assert.equal(bubble_(r), undefined)
  r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).LoyaltyBubble, { userId: 7, loyalty: { ...loyalty, availableRewards: 9 } }))
  await r.settle()
  assert.deepEqual(bubble_(r).props.style, { left: 1667 - 210 - 12, top: 300 }, '12 px inside the right edge whatever the width')
})

test('P20-8 panel home from lg: an idle "Şimdi yapılacaklar" is one column beside "Bugünün akışı"; with work it keeps the whole row', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  // The measure is the list the section draws (visible), not flow.actionIds: the same expression feeds the count, the empty box, the span and the mark.
  assert.match(list, /<section aria-label="Şimdi yapılacaklar" data-todo-idle=\{visible\.length \? undefined : ''\} className=\{'min-w-0 space-y-3' \+ \(visible\.length \? ' lg:col-span-2' : ''\)\}>/)
  assert.match(list, /\{visible\.length > 0 && <span className="rounded-full bg-brand-500\/15 px-3 text-sm lg:text-base">\{visible\.length\}<\/span>\}/)
  assert.match(list, /\{!visible\.length && <div className=\{panel \+ ' lg:p-5'\}>\s*<strong>Bekleyen işlem yok<\/strong>/)
  // The grid: to-do | flow, earnings | shortcuts, satisfaction | my page; the items follow each other in that order.
  const home = read(appPath('isletmem/PanelDashboard.tsx'))
  assert.match(home, /<div className="group\/panel grid gap-5 lg:grid-cols-2 lg:items-start lg:has-\[\[data-todo-idle\]\]:grid-flow-dense">/)
  assert.match(home, /<AppointmentList session=\{session\} embedded=\{\{ rows: appointments, actionIds: flow\.actionIds, refresh \}\} \/>\s*<PanelFlow flow=\{flow\} now=\{now\} hoursState=\{hoursState\} \/>/)
  const at = ['<PanelFlow ', 'aria-labelledby="earnings-title" className={\'min-w-0 space-y-3 \' + IDLE_LEFT}', 'aria-labelledby="shortcuts-title" className={\'min-w-0 space-y-3 \' + IDLE_RIGHT}', '<Satisfaction ratings=', "{!!service.id && (\n          <Link href={'/servis-ara/' + service.id}"].map(text => home.indexOf(text))
  assert.ok(at.every(index => index > 0) && at.every((index, i) => !i || at[i - 1] < index), 'flow, earnings, shortcuts, satisfaction, my page: ' + at)
  assert.match(home, /<section aria-labelledby="satisfaction-title" className=\{'min-w-0 space-y-3 ' \+ IDLE_LEFT\}>/, 'satisfaction is one column, the left one while idle (P20-11)')
  // Only lg classes were added: below lg the grid is one column and nothing spans.
  assert.ok(home.includes(" lg:col-span-2 lg:group-has-[[data-todo-idle]]/panel:col-[1] lg:p-4')}>"), 'the link: the whole row, the left column while the to-do list is idle')
  // P20-11: the mark is read by the grid (dense), the two column constants and the link; each class is written out whole.
  assert.ok(home.includes("const IDLE_LEFT = 'lg:group-has-[[data-todo-idle]]/panel:col-start-1'\nconst IDLE_RIGHT = 'lg:group-has-[[data-todo-idle]]/panel:col-start-2 lg:group-has-[[data-todo-idle]]/panel:row-span-2'\n"))
  assert.ok(read(appPath('isletmem/PanelFlow.tsx')).includes('<section aria-labelledby="flow-title" className="min-w-0 space-y-3 lg:group-has-[[data-todo-idle]]/panel:col-start-2 lg:group-has-[[data-todo-idle]]/panel:row-span-2">'))
})

// P20-8, really drawn: the embedded list of the panel home with no visit to act on, then with one. The mark the panel
// grid reads (data-todo-idle) and the span of the section must follow the rows that are drawn, not a constant.
test('P20-8 drawn: the embedded list marks itself idle with no action row and takes the whole row with one', async () => {
  const blank = () => null
  const NOW = Date.parse('2026-12-21T10:00:00+03:00')
  const visit = (id, patch = {}) => ({
    id, serviceId: 12, serviceName: 'Servis ' + id, status: 'Onay Bekliyor', appointmentDate: '2026-12-22', timeSlot: '10:00-11:00',
    panelSlot: { date: '2026-12-22', timeSlot: '10:00-11:00' }, createdAt: '2026-12-20T07:00:00Z', services: [], slots: [], issue: 'none', ...patch,
  })
  const events = new EventTarget()
  const win = { addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events) }
  const location = new URL('https://example.org/isletmem')
  const r = createRenderer({
    stubs: {
      'next/link': { default: ({ href, children, className }) => jsx('a', { href, className, children }) },
      '@/components/account/AccountPage': { default: ({ children }) => jsx('main', { children }) },
      '@/lib/mobil': { token: () => 'mock', login() {}, mobileButton: 'btn', field: 'field', panel: 'panel', api: async () => ({ data: [] }) },
      '@/lib/review-checks': { ownerReviewChecks: async () => ({}), receivedRatings: async () => ({}) },
      '../teklifler/useOfferHistory': { useOfferHistory: () => ({ busy: false, message: '', hide() {} }) }, '../teklifler/OfferInfo': { default: blank },
      './RatingDialog': { default: blank }, './DamageReport': { default: blank }, './CustomerTrust': { default: blank },
      './TrustBadge': { loadTrust: async () => ({ profiles: {}, partial: false }) },
      './PaymentStatus': { PaymentRow: blank, PaymentStrip: blank, primePayments: async () => {} },
    },
    globals: {
      window: win, location, document: { ...win, getElementById: () => null }, localStorage: { getItem: () => null },
      history: { replaceState() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
      Date: class extends Date { constructor(...args) { args.length ? super(...args) : super(NOW) } static now() { return NOW } },
    },
  })
  const { default: List } = r.load(appPath('profilim/randevular/AppointmentList.tsx'))
  const service = { id: 12, name: 'Oto', service_type: 'car_wash' }
  const session = { account: { id: 14, services: [service], service }, error: '', setSelected() {} }
  const rows = [visit(1), visit(2, { status: 'Tamamlandı' }), visit(3, { serviceId: 99 })]
  async function draw(actionIds) {
    r.set(jsx(List, { session, embedded: { rows, actionIds, refresh: async () => {} } }))
    await r.settle()
    const found = r.find(node => node.type === 'section' && node.props['aria-label'] === 'Şimdi yapılacaklar')
    assert.equal(found.length, 1, 'one section')
    const [section] = found
    return {
      idle: 'data-todo-idle' in section.props && section.props['data-todo-idle'] !== undefined, mark: section.props['data-todo-idle'],
      classes: section.props.className.split(' '), text: r.text(section), cards: r.find(node => node.type === 'article').length,
    }
  }
  // No action row: the empty box, the mark, one column.
  const none = await draw([])
  assert.deepEqual([none.idle, none.mark, none.cards], [true, '', 0])
  assert.deepEqual(none.classes, ['min-w-0', 'space-y-3'], 'idle: no span, so one column of the panel grid from lg')
  assert.match(none.text, /Bekleyen işlem yok/)
  // One action row: its card, no mark, the whole row.
  const one = await draw([1])
  assert.deepEqual([one.idle, one.mark, one.cards], [false, undefined, 1])
  assert.deepEqual(one.classes, ['min-w-0', 'space-y-3', 'lg:col-span-2'])
  assert.doesNotMatch(one.text, /Bekleyen işlem yok/)
  assert.match(one.text, /Şimdi yapılacaklar1/, 'the count beside the title')
  // The measure is what is drawn: an id of another business (or of no row) draws nothing and leaves the section idle.
  const foreign = await draw([3, 404])
  assert.deepEqual([foreign.idle, foreign.cards, foreign.classes], [true, 0, ['min-w-0', 'space-y-3']])
  // And back: the mark is not sticky.
  assert.deepEqual((await draw([1])).classes, ['min-w-0', 'space-y-3', 'lg:col-span-2'])
})
