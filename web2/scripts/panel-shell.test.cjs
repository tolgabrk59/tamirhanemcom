const { srcPath } = require('./_paths.cjs')
// P05: panel shell (phone header + tab bar, desktop rail), the single tab source and the page container.
// Run: node --test scripts/panel-shell.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const APP = path.resolve(process.cwd(), 'src', 'app')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const lib = name => {
  const out = {}
  new Function('exports', 'require', ts.transpileModule(read(srcPath('src/lib/' + name)), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText)(out, name => name === '@/components/icons' || name === '@/components/icons/mobil' || name === '@/components/panel/TabIcons' ? new Proxy({}, { get: (_, key) => ({ name: String(key) }) }) : require(name))
  return out
}
const { panelTabs, isTabSelected, currentTabTitle, homeTarget, roleHome, isTabRoot, parentPath, isTabBarPath } = lib('panelTabs.ts')
const CUSTOMER = ['Ana Sayfa', 'Randevular', 'TamirAsistan', 'Fırsatlar', 'Profil']
const OWNER = ['Panel', 'Randevular', 'TamirAsistan', 'Kazanç', 'İşletmem']

test('role → the five tabs, in the mobile order, with the mobile icons and hrefs', () => {
  const customer = panelTabs('customer'), owner = panelTabs('owner')
  assert.deepEqual(customer.map(tab => tab.title), CUSTOMER)
  assert.deepEqual(owner.map(tab => tab.title), OWNER)
  assert.deepEqual(customer.map(tab => tab.url), ['/oto-yikama', '/profilim/randevular', '/asistan', '/firsatlar', '/profilim'])
  assert.deepEqual(owner.map(tab => tab.url), ['/isletmem', '/profilim/randevular', '/asistan', '/isletmem/kazanc', '/profilim'], 'P07: Kazanç is a page, İşletmem is the owner menu')
  assert.deepEqual(customer.map(tab => tab.Icon.name), ['Home', 'CalendarDays', 'Bot', 'Tag', 'User'])
  assert.deepEqual(owner.map(tab => tab.Icon.name), ['LayoutGrid', 'CalendarDays', 'Bot', 'Wallet', 'Store'])
  assert.deepEqual(panelTabs('guest').map(tab => tab.title), CUSTOMER, 'guests see the customer tabs')
  assert.deepEqual(customer.map(tab => tab.tour), ['home', 'appointments', 'assistant', 'campaigns', 'profile'], 'the tutorial targets stay on the customer tabs')
  assert.ok(owner.every(tab => tab.tour === undefined), 'no tutorial target on owner tabs')
  assert.ok(owner.every(tab => !('assign' in tab)), 'every owner tab is a normal page change')
  assert.equal(homeTarget(false), '/oto-yikama')
  assert.equal(homeTarget(true), '/isletmem')
})

test('selection rule: path, the profile tab for /profilim/* except randevular, and the owner pages under İşletmem except Kazanç', () => {
  const customer = panelTabs('customer'), owner = panelTabs('owner')
  assert.equal(isTabSelected.length, 3, 'the path alone decides')
  const sel = (tabs, p) => tabs.map((_, i) => isTabSelected(tabs, i, p))
  assert.deepEqual(sel(customer, '/oto-yikama'), [true, false, false, false, false])
  assert.deepEqual(sel(customer, '/profilim/randevular'), [false, true, false, false, false], 'randevular is its own tab')
  assert.deepEqual(sel(customer, '/profilim/araclar'), [false, false, false, false, true], 'every /profilim/* page sits under Profil')
  assert.deepEqual(sel(customer, '/profilim'), [false, false, false, false, true])
  assert.deepEqual(sel(customer, '/isletmem'), [false, false, false, false, false], 'a customer on /isletmem has no selected tab')
  assert.deepEqual(sel(owner, '/isletmem'), [true, false, false, false, false])
  assert.deepEqual(sel(owner, '/isletmem/kazanc'), [false, false, false, true, false])
  for (const p of ['/profilim', '/isletmem/servis-bilgileri', '/isletmem/sorular', '/isletmem/indirimler/yeni', '/isletmem/indirimler/5']) assert.deepEqual(sel(owner, p), [false, false, false, false, true], p)
  assert.deepEqual(sel(customer, '/isletmem/kazanc'), [false, false, false, false, false])
  assert.deepEqual(sel(owner, '/profilim/randevular'), [false, true, false, false, false])
  for (const tabs of [customer, owner]) {
    assert.deepEqual(sel(tabs, '/profilim/randevular/gecmis'), [false, true, false, false, false], 'the history sits under Randevular')
    for (const p of ['/profilim/yasal', '/profilim/yasal/kvkk']) assert.deepEqual(sel(tabs, p), [false, false, false, false, true], p)
  }
  assert.deepEqual(sel(customer, '/firsatlar/kampanya/5'), [false, false, false, true, false], 'a campaign sits under Fırsatlar')
  assert.deepEqual(sel(owner, '/firsatlar/kampanya/5'), [false, false, false, false, false], 'the owner has no Fırsatlar tab')
  assert.equal(currentTabTitle(customer, '/profilim/araclar'), 'Profil')
  assert.equal(currentTabTitle(owner, '/isletmem/kazanc'), 'Kazanç')
  assert.equal(currentTabTitle(customer, '/servis-ara'), null, 'a sub page has no tab title')
})

test('useRole derives the role from useAccount without another request', () => {
  const source = read(srcPath('src/lib/mobil.ts'))
  const hook = /export function useRole\(\)[\s\S]*?\n\}\n/.exec(source)
  assert.ok(hook, 'useRole is exported')
  assert.match(hook[0], /const \{ account, checking \} = useAccount\(\)/)
  assert.doesNotMatch(hook[0], /api\(|fetch\(/, 'no request of its own')
  const out = {}
  new Function('exports', 'useAccount', ts.transpileModule(hook[0], { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText)(out, () => state)
  let state = { account: null, checking: true }
  assert.deepEqual(out.useRole(), { role: 'guest', serviceId: undefined, checking: true })
  state = { account: { id: 1, services: [] }, checking: false }
  assert.deepEqual(out.useRole(), { role: 'customer', serviceId: undefined, checking: false })
  state = { account: { id: 1, service: { id: 9 } }, checking: false }
  assert.deepEqual(out.useRole(), { role: 'owner', serviceId: 9, checking: false })
})

test('while the role is unknown the rail shows unlabelled skeletons; the bar reads the same tabs', () => {
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  assert.match(read(srcPath('src/components/panel/PanelNav.tsx')), /const \{ role, checking \} = useRole\(\)/)
  const skeleton = /\{checking \? \(([\s\S]*?)\) : \(/.exec(rail)
  assert.ok(skeleton, 'a checking branch per rail item')
  assert.match(skeleton[1], /aria-hidden/)
  assert.doesNotMatch(skeleton[1], /tab\.title|<tab\.Icon/, 'no label and no icon before the role is known')
  const barSkeleton = /\{pending && tabs\.map\(\(tab: PanelTab\) => \(([\s\S]*?)\)\)\}/.exec(tabs)
  assert.ok(barSkeleton, 'the bar has a pending branch too')
  assert.match(barSkeleton[1], /aria-hidden/)
  assert.doesNotMatch(barSkeleton[1], /tab\.title|<tab\.Icon/, 'no label on the bar before the role is known')
  assert.match(tabs, /const pending = panel && checking/, 'only the panel bar waits for the role; the site bar is unchanged')
  assert.doesNotMatch(rail, /<h1/, 'the header never draws an h1')
  assert.match(shell, /<PanelTabBar \/>/)
  assert.match(read(srcPath('src/components/panel/PanelNav.tsx')), /<MobileTabs\s+tone="panel"\s+badge=\{count\}/, 'the bar takes the shared count')
})

test('the page, main and the legal footer are server-rendered outside Suspense; only the nav leaves are client', () => {
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.doesNotMatch(shell, /^'use client'/m, 'PanelShell is a server component')
  assert.doesNotMatch(shell, /useSearchParams|useRole|useAccount/, 'no hook in the shell')
  assert.equal((shell.match(/<Suspense>/g) || []).length, 1, 'exactly one Suspense in the shell: under main')
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.match(nav, /^'use client'/m)
  assert.doesNotMatch(nav, /Suspense/, 'the context wrapper does not suspend the page')
  assert.match(nav, /<PanelNavContext\.Provider value=\{\{ role, checking, count, path \}\}>\{children\}<\/PanelNavContext\.Provider>/)
  assert.match(shell, /<main className="flex-1"><Suspense>\{children\}<\/Suspense><\/main>/, 'main renders children behind a Suspense boundary (React #418)')
  assert.match(shell, /React #418/, 'the reason is written next to the boundary')
  for (const leaf of ['PanelRail.tsx', 'PanelHeader.tsx']) {
    const text = read(srcPath('src/components/panel/' + leaf))
    assert.match(text, /^'use client'/m, leaf + ' is a client leaf')
    if (/useSearchParams\(/.test(text)) assert.match(text, /<Suspense fallback=\{[^\n]*\}\}?>/, leaf + ' has its own sized fallback')
  }
  assert.match(read(srcPath('src/components/panel/PanelNav.tsx')), /fallback=\{<div aria-hidden className="lg:hidden fixed bottom-0 inset-x-0 h-\[65px\]/, 'the bar fallback keeps the 65px height')
  assert.match(read(srcPath('src/components/panel/PanelRail.tsx')), /<Suspense fallback=\{<nav aria-hidden className=\{cn\('hidden lg:flex fixed top-0 left-0 bottom-0', RAIL_WIDTH/, 'the rail fallback keeps its width')
  assert.match(shell, /<PanelFooter \/>/, 'the legal footer is part of the server tree')
})

test('one live subscription: a badge that is not live opens no socket; the panel\'s socket is PanelNav\'s, on every page', () => {
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  assert.match(tabs, /export function useAppointmentBadge\(account: Account \| null, owner: boolean, path: string, enabled = true, live = enabled\)/, 'the site bar keeps live = enabled')
  assert.match(tabs, /useAppointmentEvents\(live \? account : null\)/, 'no socket unless live')
  assert.match(tabs, /useAppointmentBadge\(account, owner, path, panel && sharedBadge === undefined\)/, 'the bar queries only on the panel and without a shared count: the public bar shows no count')
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.equal((nav.match(/useAppointmentBadge\(/g) || []).length, 1, 'one query in the panel')
  assert.equal((nav.match(/useAppointmentEvents\(/g) || []).length, 1, 'one subscription, in the panel navigation')
  for (const leaf of ['PanelRail.tsx', 'PanelHeader.tsx']) assert.doesNotMatch(read(srcPath('src/components/panel/' + leaf)), /useAppointmentBadge\(|useAppointmentEvents\(/, leaf + ' reads the count from the context')
})

test('the badge is queried once: PanelNav hands its count to the rail and the bar, which skip their own query; its socket stands on every page', () => {
  const shell = read(srcPath('src/components/panel/PanelNav.tsx'))
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  assert.equal((shell.match(/useAppointmentBadge\(/g) || []).length, 1, 'one query in the panel navigation')
  assert.match(shell, /const desktop = useDesktop\(\)\n\s*useAppointmentEvents\(account\)\n\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*const \[count\] = useAppointmentBadge\(account, role === 'owner', path, isTabBarPath\(path, role === 'owner'\) \|\| desktop, false\)/, 'the socket depends on the account only (every page); asked on the pages of the bar (the owner flag included), and from lg on every page for the rail')
  assert.match(tabs, /export function useAppointmentBadge\([^)]*enabled = true, live = enabled\) \{\n\s*const \[count, badge\] = useState\(0\)\n\s*\/\/[^\n]*\n\s*useAppointmentEvents\(live \? account : null\)\n\s*useEffect\(\(\) => \{\n\s*if \(!enabled\) return/)
  assert.match(tabs, /const count = sharedBadge \?\? queried/)
  assert.match(tabs, /useAppointmentBadge\(account, owner, path, panel && sharedBadge === undefined\)/, 'the bar queries only on the panel and without a shared count: the public bar shows no count')
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  assert.match(rail, /\{i === 1 && count > 0 && \(/, 'the rail shows the badge on Randevular')
  assert.match(rail, /const \{ role, checking, count, path \} = usePanelNav\(\)/)
  assert.match(rail, /const tabs = panelTabs\(role\)/)
})

test('useDesktop hears a MediaQueryList without addEventListener (old Safari): the legacy pair, else the first reading only', () => {
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.match(nav, /if \(typeof query\.addEventListener !== 'function'\) \{\n\s*if \(typeof query\.addListener !== 'function'\) return\n\s*query\.addListener\(update\)\n\s*return \(\) => query\.removeListener\(update\)\n\s*\}\n\s*query\.addEventListener\('change', update\)\n\s*return \(\) => query\.removeEventListener\('change', update\)/, 'no call of a missing method: the effect cannot throw')
})

test('desktop rail: labels under the icons, w-20 with the content clearing it, data-tour and "Uygulama" on both navigations', () => {
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(rail, /aria-label="Uygulama"/, 'rail nav label')
  assert.match(tabs, /aria-label="Uygulama"/, 'bar nav label (never visible together)')
  assert.match(rail, /data-tour=\{owner \? undefined : tab\.tour\}/, 'the tutorial target is on the rail too')
  assert.match(tabs, /data-tour=\{owner \? undefined : tab\.tour\}/, 'the tutorial target is on the bar too')
  assert.match(rail, /<tab\.Icon size=\{20\}[^\n]*\n\s*<span className=\{cn\('text-\[11px\] font-semibold leading-none whitespace-nowrap'[^\n]*\{i === 2 \? 'Asistan' : tab\.title\}<\/span>/, 'icon with its label under it')
  assert.match(rail, /export const RAIL_WIDTH = 'w-20'/, 'rail width constant lives in the rail')
  assert.doesNotMatch(rail, /from '.\/PanelShell'/, 'no rail → shell import (cycle)')
  assert.doesNotMatch(shell, /RAIL_WIDTH =/, 'the shell no longer defines it')
  assert.match(shell, /lg:pl-20/, 'content clears the w-20 rail')
  assert.match(rail, /hidden lg:flex fixed top-0 left-0 bottom-0/, 'rail from lg')
  for (const text of [rail, tabs]) assert.doesNotMatch(text, /location\.assign|useSearchParams\(/, 'P07: tabs are plain links chosen by the path')
})

test('every account action of the old Header/Sidebar is reachable at 390 (header) and 1366 (rail)', () => {
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  for (const [name, text] of [['PanelHeader', header], ['PanelRail', rail]]) {
    assert.match(text, /<NotificationBell account=\{account\} compact \/>/, name + ': bell')
    assert.match(text, /onClick=\{toggleTheme\}/, name + ': theme')
    assert.match(text, /<NotificationBell account=\{account\} compact \/>|account \? \(|\{!account && \(/, name + ': signed-in branch')
  }
  assert.match(header, /onClick=\{login\}/, 'guest: Giriş on the phone')
  assert.match(rail, /onClick=\{login\}/, 'guest: Giriş on the desktop')
  assert.match(rail, /<Link href="\/profilim" [^>]*aria-label="Hesabım"/, 'desktop: profile menu (wallet, favourites, offers, logout) through /profilim')
  for (const [name, text] of [['phone', header], ['desktop', rail]]) {
    assert.match(text, /<Link href=\{roleHome\(role\)\} [^>]*aria-label="TamirHanem ana sayfa"/, name + ': the brand leads to the start page of the role')
    assert.doesNotMatch(text, /href="\/"/, name + ': no fixed way out to the public site')
  }
  assert.match(read(srcPath('src/components/panel/PanelNav.tsx')), /href="\/" className="font-semibold[^>]*>Normal Site</, 'the legal footer keeps the public site link, for guests')
  assert.match(read(srcPath('src/components/panel/PanelShell.tsx')), /<PublicSiteLink \/>/)
})

test('PanelHeader: no h1, no repeated brand in the middle, a back button on sub pages', () => {
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  assert.doesNotMatch(header, /<h1/, 'the page keeps its own h1')
  // 2027-01-02, the user's choice (draft A): from lg the brand is the public site's wordmark "tamirhanem" beside its slogan;
  // below lg the logo pill stays (the wordmark at 60px does not fit beside the round buttons).
  assert.equal((header.match(/TamirHanem/g) || []).length, 2, 'the brand appears once at run time: the logo pill\'s text and the aria-label of the brand link (the photo of a signed-in user says "Profilim"), not again in the middle')
  assert.match(header, /text-\[36px\] font-extrabold leading-none tracking-\[-0\.9px\] text-\[#5A5A5A\] lg:block" style=\{\{ fontFamily: 'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' \}\}>tamirhanem<\/span>/, 'the wordmark from lg: Inter 800 36px (the user\'s sizing: 60px filled the whole bar), #5A5A5A')
  assert.match(header, /ml-auto hidden whitespace-nowrap pr-6 text-\[18px\] italic leading-none text-\[#5A5A5A\] lg:block" style=\{\{ fontFamily: 'Georgia, "Times New Roman", serif' \}\}>“Her araç kıymetlidir”<\/span>/, 'the slogan in the right layer, pushed to the end of the room before the buttons (ml-auto: mr-auto dropped it on the wordmark when a page has two buttons only): Georgia italic 18px, #5A5A5A')
  assert.match(header, /\{tabRoot && slogan\}/, 'the slogan stands on the tab roots, beside the wordmark')
  assert.doesNotMatch(header, /text-\[60px\]/, 'the 60px wordmark is gone')
  assert.match(header, /<Link href="\/profilim" prefetch=\{false\} className=\{cn\(iconButton[^}]*\} aria-label="Profilim">\s*<HomeAvatar accountId=\{account\.id\} \/>/, 'the photo of a signed-in user opens the profile')
  assert.match(read(path.join(APP, '(panel)', 'oto-yikama', 'HomeHeader.tsx')), /<Link href="\/profilim" prefetch=\{false\} aria-label=\{'Profilim: ' \+ name\}[\s\S]*<span[^>]*>\{name\}<\/span>/, 'the name tag opens the profile and keeps the visible name')
  assert.match(header, /const tabRoot = isTabRoot\(path\)/, 'the header decides with the pure path rule, independent of the role and of checking')
  assert.doesNotMatch(header, /import \{ (panelTabs|isTabSelected)/, 'no tab/role import in the header rule')
  assert.equal(isTabRoot('/oto-yikama'), true, 'customer home')
  assert.equal(isTabRoot('/oto-yikama?x=1'), true, 'query ignored')
  assert.equal(isTabRoot('/hizmet-sec'), true, 'customer service picker is a root')
  assert.equal(isTabRoot('/profilim'), true, 'profile root (customer tab and owner root)')
  assert.equal(isTabRoot('/isletmem'), true, 'owner panel root')
  assert.equal(isTabRoot('/isletmem/kazanc'), true, 'Kazanç is a tab root')
  assert.equal(isTabRoot('/isletmem/fiyatlar'), false, 'a business page gets Geri')
  assert.equal(isTabRoot('/profilim/araclar'), false, 'profile sub page gets Geri')
  assert.equal(isTabRoot('/servis-ara/12'), false, 'detail gets Geri')
  assert.equal(isTabRoot('/'), false)
  assert.match(header, /\{!tabRoot \? \(\n\s*<button type="button" className=\{iconButton\} aria-label="Geri" onClick=\{goBack\}>/, 'sub pages get a back button')
  assert.match(header, /const goBack = useGoBack\(\)/, 'the header uses the shared back helper')
  assert.doesNotMatch(header, /router\.back/, 'no bare router.back in the header')
  // The bar is three fixed layers under one header that shows at every width (the titled row of a page paints over the ground, the
  // buttons stay above it): the ground, the left side (brand or Geri), the right side (bell, theme, login).
  assert.match(header, /<header data-panel-header>/, 'the bar shows at every width (from lg it stands above the rail)')
  // 2027-01-01, the user's colour rule (sarılar #FBC300, koyular #5A5A5A; "gradyanı kaldır"): the ground is one flat brand yellow.
  assert.match(header, /<div aria-hidden className=\{cn\('fixed top-0 inset-x-0 z-40 h-14 lg:left-20', 'bg-\[#FBC300\]', shadow, TITLED_BAR, 'lg:\[clip-path:inset\(-40px_0_-40px_0\)\]'\)\} \/>/, 'every page, the wash home (Pano layout) too, stands on the flat brand yellow with its shadow; from lg the ground starts after the w-20 rail and casts its shadow downwards only, never on the rail')
  // The wash home of a signed-in customer: the brand at the left, the photo at the right at every width, the name tag from lg before the bell.
  assert.match(header, /identity && !washHome \? \(\n\s*identity/, 'the wash home shows the brand at the left; the other tab roots keep the photo and the name there')
  assert.match(header, /const washIdentity = washHome && account && \(\n\s*<div className="mr-4 hidden items-center gap-1\.5 lg:flex">\{avatarLink\}<HomeIdentity key=\{account\.id\} accountId=\{account\.id\} \/><\/div>\n\s*\)/, 'the wash home from lg: the photo and the name tag stand before the wordmark, at the left of the bar (the user\'s trial 2027-01-02)')
  assert.match(header, /<>\n\s*\{washIdentity\}\n\s*<Link href=\{roleHome\(role\)\}/, 'the wash home: the photo and the name come first, then the brand link')
  assert.doesNotMatch(header, /slogan\}\n\s*\{\/\*/, 'no second photo and name at the right of the slogan')
  assert.match(header, /\{washHome && <span className="lg:hidden">\{avatarLink\}<\/span>\}/, 'the wash home: the photo opens the profile from the right at every width; from lg it stands with the name before the buttons (2027-01-02), below lg alone at the end')
  assert.match(header, /text-sm max-\[379px\]:hidden">TamirHanem<\/span>/, 'below lg the logo pill stays and its text steps back under 380px, where the round buttons of the wash home reach it')
  // Each class is written out in full: Tailwind only makes the classes it can read in the source, never a joined one.
  for (const [name, end] of [['TITLED_BAR', ':h-\\[88px\\]'], ['TITLED_HIDDEN', ':hidden']])
    assert.match(header, new RegExp("const " + name + " = 'max-lg:\\[body:has\\(\\[data-panel-title\\]\\)_&\\]" + end + "'"), name + ': the titled-row rule, below lg only')
  assert.doesNotMatch(header, /TITLED\w* \+ '/, 'no joined class')
  assert.match(header, /const LAYER = 'fixed top-0 z-\[45\] flex items-center pointer-events-none \[&>\*\]:pointer-events-auto'/, 'the button layers stand above the row; only their children take a touch')
  assert.match(header, /cn\(LAYER, 'left-0 h-14 pl-3 lg:left-20', TITLED_HIDDEN\)/, 'the brand / the header Geri step back under a titled row (the row draws Geri) and start after the rail from lg')
  assert.match(header, /cn\(LAYER, 'right-0 h-14 justify-end gap-1.5 pr-3 max-lg:w-auto lg:left-20', TITLED_BAR, TITLED_NARROW\)/, 'bell, theme and login stay, centred in the first 80px of the row; from lg the layer spans the bar after the rail and hugs its end (no slogan: nothing over the photo), so the slogan can stand before the buttons')
  assert.match(header, /const washHome = \(path === '\/oto-yikama' \|\| path === '\/hizmet-sec'\) && !account\?\.service/, 'the service picker (/hizmet-sec) wears the wash home bar: wordmark, slogan, then the photo and the name')
  assert.match(header, /<button type="button" className=\{cn\(iconButton, TITLED_HIDDEN\)\} onClick=\{toggleTheme\}/, 'under a titled row the theme button steps back (the app has none there)')
  assert.doesNotMatch(header, /TITLED_SLOT|aria-hidden className=\{cn\(slot/, 'no empty slot under a titled row: one button, so the row stays symmetric')
  assert.match(header, /data-tour="login" className=\{cn\(iconButton, TITLED_SMALL\)\}/, 'the login of a guest: the one button of a titled row, a 32px circle')
  assert.match(header, /const slot = 'flex w-10 h-10 shrink-0 items-center justify-center'/, "the bell slot is 36px high (w-10: the bell's own width)")
  // 52px = 8 + 44: the one slot phoneBar.ts leaves at the right of its title column (the grid is symmetric: 44 / title / 44).
  assert.match(header, /const TITLED_NARROW = 'max-lg:\[body:has\(\[data-panel-title\]\)_&\]:w-\[52px\] max-lg:\[body:has\(\[data-panel-title\]\)_&\]:gap-0 max-lg:\[body:has\(\[data-panel-title\]\)_&\]:pr-2'/, 'the one slot: 52px, 8px to the edge')
  assert.match(header, /const TITLED_SMALL = 'max-lg:\[body:has\(\[data-panel-title\]\)_&\]:w-8 max-lg:\[body:has\(\[data-panel-title\]\)_&\]:h-8'/, 'the login: a 32px circle under a titled row')
  assert.match(header, /const TOUCH_44 = 'relative before:absolute before:-inset-1\.5 before:content-\[""\]'/, 'their touch area stays 44px (32 + 6 + 6)')
  const phoneBar = read(srcPath('src/components/panel/phoneBar.ts'))
  assert.ok(phoneBar.includes('max-lg:grid-cols-[44px_minmax(0,1fr)_44px]'), 'the row is symmetric, 44 / title / 44 (+ gaps of 8): the title is centred on the screen, 240px wide at 360')
  assert.match(phoneBar, /const PHONE_ACTIONS = 'max-lg:col-start-1 max-lg:col-span-3 max-lg:row-start-2 max-lg:mt-2 max-lg:ml-0 max-lg:flex-wrap max-lg:justify-center'/, 'the actions of the page: a second row over the whole width, centred')
  const grid = phoneBar.match(/max-lg:grid-cols-\[(\d+)px_minmax\(0,1fr\)_(\d+)px\]/)
  assert.equal(grid[1], grid[2], 'the two side columns are the same: the title column is centred on the screen')
})

test('bottom space: 65px bar + safe area only under a drawn bar (below lg), 2rem elsewhere; the bar button overflow is not added', () => {
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(shell, /pb-8 max-lg:\[body:has\(\[data-panel-bar\]\)_&\]:pb-\[calc\(65px\+env\(safe-area-inset-bottom\)\)\]/, 'the room follows the bar marker: below lg only, and from lg / on a sub page pb-8')
  assert.doesNotMatch(shell, /lg:pb-8/, 'no separate desktop value any more: pb-8 is the base')
  assert.doesNotMatch(shell, /4rem\+65px/, 'no double bottom space')
})

// The body room of the two fixed booking boxes (sub pages: no bar, the box rests on the safe area) against the box's own
// height, read from its classes. Line boxes (Tailwind): text-xs 16px, text-sm 20px, text-base 24px; a text-[10px] line at
// the inherited 1.5 → 15px. mobileButton (lib/mobil.ts): min-h-11 (44px) with py-2, an 18px icon beside a 24px line → 44px;
// the service buttons: py-3, a text-sm line and a 16px icon → 44px (min-h-11).
test('fixed booking boxes on sub pages: the body room is the box itself plus a gap (the safe area aside), so nothing ends under it', () => {
  const bottom = 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]'
  const campaign = read(path.join(APP, '(panel)', 'firsatlar', 'kampanya', '[id]', 'page.tsx'))
  const service = read(path.join(APP, '(panel)', 'servis-ara', '[id]', 'page.tsx'))
  const tokens = (source, pattern) => { const found = source.match(pattern); assert.ok(found, 'the box is found'); return found[1].split(' ') }
  const campaignBox = tokens(campaign, /<div className="([^"]*)">\s*<button className=\{btn \+ ' w-full'\}/)
  const serviceBox = tokens(service, /<section aria-label="Randevu" className="([^"]*)"/)
  for (const [file, box] of [['campaign', campaignBox], ['service', serviceBox]]) {
    for (const token of ['border-t', 'pt-3', bottom]) assert.ok(box.includes(token), file + ': ' + token)
    assert.ok(!box.includes('pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]'), file + ': no unconditional bar room')
  }
  const frame = 1 + 12 + 24 // border-t + pt-3 + the 1.5rem bottom padding
  const button = 44
  const notice = 1 + 12 + 20 + 16 + 12 + 1 + 12 // the blocked notice: border, p-3, a text-sm title, one text-xs message line, border, mb-3
  const GAP = 12
  const cases = [
    ['campaign: 6rem', 96, frame + button], // 81
    ['service, bookable: 6.75rem', 108, frame + button, frame + Math.max(button, 16 + 24 + 15)], // 81; a selection with a list price: 92
    ['service, blocked: 11.75rem', 188, frame + button + notice, frame + button + notice + 16], // 155; a two-line message: 171
  ]
  for (const [name, room, ...heights] of cases) for (const height of heights) assert.ok(room - height >= GAP, name + ': room ' + room + ' − box ' + height + ' ≥ ' + GAP)
  assert.match(campaign, /body\{padding-bottom:6rem\}/)
  assert.match(service, /body\{padding-bottom:\$\{blocked \? '11\.75rem' : '6\.75rem'\}\}/)
})

test('fixed and sticky bottom boxes: the 65px bar room only under a drawn bar (below lg); on a sub page they rest on the safe area', () => {
  const underBar = 'max-lg:[body:has([data-panel-bar])_&]:'
  const page = file => read(path.join(APP, '(panel)', file))
  const cases = [
    ['firsatlar/kampanya/[id]/page.tsx', /<div className="([^"]*)">\s*<button className=\{btn \+ ' w-full'\}/, 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]', 'pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]'],
    ['servis-ara/[id]/page.tsx', /<section aria-label="Randevu" className="([^"]*)"/, 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]', 'pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]'],
    ['isletmem/calisma-saatleri/page.tsx', /<div className="(sticky [^"]*)">\s*<button disabled=\{busy \|\| !payload\}/, 'bottom-[env(safe-area-inset-bottom)]', 'bottom-[calc(65px+env(safe-area-inset-bottom))]'],
    ['isletmem/indirimler/page.tsx', /aria-label="İndirim Oluştur"\s*className="([^"]*)"/, 'bottom-[calc(env(safe-area-inset-bottom)+24px)]', 'bottom-[calc(65px+env(safe-area-inset-bottom)+24px)]'],
    ['isletmem/ServiceDiscounts.tsx', /<div className="(fixed right-5 [^"]*)">/, 'bottom-[calc(env(safe-area-inset-bottom)+24px)]', 'bottom-[calc(65px+env(safe-area-inset-bottom)+24px)]'],
    ['questions', /data-ask-button[\s\S]*?className="([^"]*)"/, 'bottom-[calc(env(safe-area-inset-bottom)+20px)]', 'bottom-[calc(65px+env(safe-area-inset-bottom)+20px)]'],
  ]
  for (const [file, pattern, base, withBar] of cases) {
    const source = file === 'questions' ? read(srcPath('src/components/shared/Questions.tsx')) : page(file)
    const found = source.match(pattern)
    assert.ok(found, file + ': the bottom box is found')
    const tokens = found[1].split(' ')
    assert.ok(tokens.includes(base), file + ': rests on the safe area where no bar is drawn')
    assert.ok(tokens.includes(underBar + withBar), file + ': the 65px room only under a drawn bar, below lg')
    assert.ok(!tokens.includes(withBar), file + ': no unconditional 65px room')
    assert.ok(tokens.includes('lg:static') || tokens.includes('lg:hidden') || tokens.includes('md:hidden') || tokens.includes('md:static'), file + ': the desktop rule is kept')
  }
  // The assistant quick panel keeps its 65px: it opens only outside the compact use, i.e. on /asistan, a tab root with the bar.
  const chat = read(srcPath('src/components/AssistantChat.tsx'))
  assert.match(chat, /if \(compact\) return\n\s*const changed = \(event: Event\) => setQuickOpen/, 'the quick panel listens only outside the compact (other-route) use')
  assert.doesNotMatch(chat, /setQuickOpen\(true\)/, 'no other opener')
})

test('support ways (WhatsApp, Hata Bildir, Hatalı Park) come from one shared constant and sit in the panel footer', () => {
  const legal = read(srcPath('src/components/layout/legal.ts'))
  assert.match(legal, /export const SUPPORT = \{\s*whatsapp: 'https:\/\/wa\.me\/\d+',\s*wrongPark: '\/arac\/park-mesaj',\s*report: '\/hata-bildir',?\s*\}/)
  const sidebar = read(srcPath('src/components/layout/Sidebar.tsx'))
  assert.doesNotMatch(sidebar, /https:\/\/wa\.me\//, 'the sidebar no longer carries the literal number')
  for (const key of ['whatsapp', 'wrongPark', 'report']) assert.match(sidebar, new RegExp('href=\\{SUPPORT\\.' + key + '\\}'), 'sidebar reads SUPPORT.' + key)
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(shell, /<nav aria-label="Destek" className="lg:hidden [^>]*>\s*<a href=\{SUPPORT\.whatsapp\}[^>]*>WhatsApp Destek<\/a>/)
  assert.match(shell, /<Link href=\{SUPPORT\.wrongPark\}[^>]*>Hatalı Park Bildirimi<\/Link>/)
  assert.match(shell, /<Link href=\{SUPPORT\.report\}[^>]*>Hata Bildir<\/Link>/)
})

test('P21-1 the panel footer from lg: support pills on top, small grey rows under them; below lg legal, support, company as before', () => {
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.doesNotMatch(shell, /^'use client'/m)
  const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>'))
  const navs = [...footer.matchAll(/<nav aria-label="([^"]*)"(?: className="([^"]*)")?>([\s\S]*?)<\/nav>/g)].map(([, name, classes = '', body]) => ({ name, classes, body }))
  assert.deepEqual(navs.map(nav => nav.name), ['Destek', 'Yasal', 'Destek'], 'the reading order is the drawn order: no CSS order')
  assert.doesNotMatch(footer, /\border-(first|last|\d)/)
  const [pills, legal, phone] = navs
  // Exactly one support row is drawn at any width; the other is display:none and out of the Tab order.
  assert.match(pills.classes, /^hidden lg:flex /)
  assert.match(phone.classes, /^lg:hidden flex flex-wrap items-center justify-center gap-x-3 gap-y-1\.5$/, 'the phone row is the old one')
  assert.equal(legal.classes, 'max-lg:!mt-0', 'the hidden row adds no gap on the phone')
  const targets = body => [...body.matchAll(/href=\{SUPPORT\.(\w+)\}/g)].map(match => match[1])
  assert.deepEqual([targets(pills.body), targets(phone.body)], [['whatsapp', 'wrongPark', 'report'], ['whatsapp', 'wrongPark', 'report']])
  assert.match(shell, /const pill = 'inline-flex min-h-11 [^']*focus-visible:outline-2/, '44px, visible focus')
  for (const [icon, color, label] of [['MessageCircle', 'green', 'WhatsApp Destek'], ['CircleParking', 'amber', 'Hatalı Park Bildirimi'], ['TriangleAlert', 'red', 'Hata Bildir']]) {
    assert.match(pills.body, new RegExp("cn\\(pill, 'border-" + color + '-300 bg-' + color + '-100 text-' + color + '-800 hover:bg-' + color + '-200 dark:[^\']*dark:text-' + color + '-300 [^\']*\'\\)\\}>\\s*<' + icon + ' aria-hidden [^>]*/>' + label + '\\s*</'), label)
    assert.ok(phone.body.includes('>' + label + '</'), label + ' on the phone')
  }
  assert.doesNotMatch(phone.body, /pill|aria-hidden/)
})

test('P20-9 the panel footer from xl: three rows (legal links, support links, company · registry · copyright); below xl the five lines stay', () => {
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>'))
  // The rows of the footer box: the lg pills, two navigations and the one box of the three lines.
  assert.match(footer, /^<footer className="[^"]* text-center space-y-2 text-\[11px\] text-th-fg-muted lg:text-th-fg-sub">[\s\S]*?<\/nav>[\s\S]*?<nav aria-label="Yasal"[^>]*>[\s\S]*?<\/nav>\s*<nav aria-label="Destek"[\s\S]*?<\/nav>\s*\{\/\*[^\n]*\*\/\}\s*<div className="([^"]*)">\s*<p>\{COMPANY\.name\}<\/p>\s*<p className="text-\[10px\] ([^"]*)">\{COMPANY\.registry\}<\/p>\s*<p className="([^"]*)">&copy; <CopyrightYear initialYear=\{new Date\(\)\.getFullYear\(\)\} \/> Next AI Teknoloji · TamirHanem\. Tüm hakları saklıdır\.<\/p>\s*<\/div>\s*$/, 'every text, link list and the year stay, in the same order')
  const [, box, registry, copyright] = /<div className="([^"]*)">\s*<p>\{COMPANY\.name\}<\/p>\s*<p className="text-\[10px\] ([^"]*)">[^\n]*\n\s*<p className="([^"]*)">&copy;/.exec(footer)
  // Below xl the box only repeats the footer's own gap (space-y-2), so the three lines stand as they did. Not from lg: the
  // one line needs about 1048 px and the content is narrower than that until about 1176 px, where it wrapped behind a dot.
  assert.deepEqual(box.split(' ').filter(name => !name.startsWith('xl:')), ['space-y-2'])
  for (const token of ['xl:flex', 'xl:flex-wrap', 'xl:justify-center', 'xl:space-y-0']) assert.ok(box.split(' ').includes(token), token)
  // The dots between the parts are drawn from xl only and are no text: nothing is added to what a reader hears or a test reads.
  for (const classes of [registry, copyright]) assert.deepEqual(classes.split(' '), ['xl:before:mr-2', "xl:before:content-['·']"])
  // Nothing of the one line starts at a narrower width: between 1024 and 1279 px the three lines stay.
  for (const classes of [box, registry, copyright]) assert.doesNotMatch(classes, /(^| )(sm|md|lg):/)
  assert.equal(footer.split('<p').length - 1, 3, 'three lines of text')
  assert.equal(footer.split('<PublicSiteLink />').length - 1, 1)
  assert.equal(footer.split('LEGAL_LINKS.map').length - 1, 1)
})

test('the panel home shows the charging stations where the mobile home does: after the favourites, before the invitation', () => {
  const home = read(path.join(APP, '(panel)', 'oto-yikama', 'page.tsx'))
  assert.match(home, /<Favorites [^\n]*\n\s*<ChargingStations [^\n]*\n\s*<ReferralCard /)
  assert.match(read(path.join(APP, '(panel)', 'oto-yikama', 'ChargingStations.tsx')), /<Link href="\/sarj-istasyonlari"/, 'the section leads to the full page')
})

test('exactly one bell is visible per width: the phone header below lg, the rail from lg, both the shared NotificationBell', () => {
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  // The header's own classes: the drawn check in "no panel link leads a signed-in user to …".
  assert.match(rail, /<nav aria-label="Uygulama" className=\{cn\('hidden lg:flex/, 'rail from lg')
  for (const [name, text] of [['PanelHeader', header], ['PanelRail', rail]]) {
    assert.equal((text.match(/<NotificationBell /g) || []).length, 1, name + ': one bell mount')
    assert.doesNotMatch(text, /aria-label="Bildirimler"/, name + ': the label comes from the shared component, not copied')
  }
})

test('sticky and scroll offsets follow the shell: 56px phone bar, no bar from lg; the data-panel wrapper stays plain', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const offenders = []
  for (const file of walk(path.join(APP, '(panel)')).filter(file => /\.tsx$/.test(file))) {
    if (/\b(sticky top-16|scroll-mt-20|scroll-mt-24)\b/.test(read(file))) offenders.push(path.relative(APP, file))
  }
  assert.deepEqual(offenders, [], 'no old 64px/80px/96px offsets in the panel')
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(shell, / pt-14 lg:pl-20/, 'phone content starts under the 56px bar')
  assert.match(shell, /<main className="flex-1">/, 'main carries no offset class')
  const layout = read(path.join(APP, '(panel)', 'layout.tsx'))
  assert.match(layout, /<div data-panel className=\{`\$\{poppins\.variable\} min-h-screen bg-th-bg text-th-fg antialiased`\}>/)
  assert.doesNotMatch(layout, /transform|filter|contain|overflow|backdrop/, 'the portal root keeps the plain wrapper')
})

test('the tutorial binds to the visible one of the two data-tour carriers', () => {
  const tutorial = read(path.join(APP, '(panel)', 'oto-yikama', 'HomeTutorial.tsx'))
  assert.match(tutorial, /querySelectorAll<HTMLElement>\('\[data-tour="'\+id\+'"\]'\)\]\.find\(el=>el\.getClientRects\(\)\.length>0\) \?\? null/, 'first rendered target, not the first match')
  assert.doesNotMatch(tutorial, /return document\.querySelector</, 'querySelector (first match, possibly display:none) is gone')
})

test('PanelPage: no form variant without an aside is left on a panel page', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const files = [...walk(path.join(APP, '(panel)')).filter(file => /page\.tsx$|View\.tsx$/.test(file)), srcPath('src/components/account/AccountPage.tsx'), srcPath('src/components/AssistantChat.tsx'), srcPath('src/components/shared/Questions.tsx')]
  const offenders = []
  for (const file of files) {
    const text = read(file)
    for (const m of text.matchAll(/<PanelPage variant="form"[^>]*>/g)) if (!/\baside=/.test(m[0])) offenders.push(path.relative(process.cwd(), file) + ': ' + m[0])
  }
  assert.deepEqual(offenders, [], 'form only with an aside; otherwise list/grid/split')
  assert.match(read(path.join(APP, '(panel)', 'firsatlar', 'kampanya', '[id]', 'page.tsx')), /<PanelPage variant="split" className="space-y-4" aside=\{service \? \(/, 'the campaign page moves its existing service block to the aside')
})

test('rail and bar use the mobile colours; both phone bars wear the panel look and are hidden from lg', () => {
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  // 2027-01-01: the bar and its fallback are one flat brand yellow (the gradient went with the user's colour rule).
  for (const token of ['bg-[#FBC300]', 'bg-white/35', 'color="#5A5A5A"', 'bg-[#5A5A5A]', 'ring-[3px] ring-[#FBC300]']) assert.ok(tabs.includes(token) || nav.includes(token), 'mobile colour ' + token)
  assert.match(tabs, /h-\[65px\]/, 'bar height 65')
  assert.match(tabs, /env\(safe-area-inset-bottom\)/, 'safe area kept')
  assert.match(tabs, /aria-label="Uygulama"/)
  assert.match(tabs, /aria-current=\{selected \? 'page' : undefined\}/)
  assert.match(tabs, /data-tour=\{owner \? undefined : tab\.tour\}/, 'the tutorial binds to the visible tab item')
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  assert.match(tabs, /className="lg:hidden fixed bottom-0 inset-x-0 z-40 "/, 'both bars below lg only; their yellow is drawn behind the links, so the notch stays open')
  assert.doesNotMatch(tabs, /clip-path:|clipPath|\[mask|mask-/, 'nothing cuts the raised button')
  // 2026-12-31, the user's decision: the public bar wears the panel's look too (until then it was left as it was, while the panel alone followed the app).
  assert.doesNotMatch(tabs, /bg-th-bg border-t|text-brand-500/, 'the old white site bar is gone')
  assert.match(tabs, /<BarBackground \/>/, "both bars: the same drawing, one flat brand yellow like the site's top bar (2027-01-01: no gradient)")
  assert.match(tabs, /\{site \? <StillRobot \/> : <Robot \/>\}/, 'the public centre: the robot, without the animated halo')
  assert.match(tabs, /\{site \? 'Asistan' : tab\.title\}/, 'the public bar keeps its short label')
})

test('the panel layout draws PanelShell only; the public chrome is gone from the panel', () => {
  const layout = read(path.join(APP, '(panel)', 'layout.tsx'))
  assert.doesNotMatch(layout, /SiteChrome|Header|Sidebar|Footer|MobileTabs/, 'no public chrome in the panel')
  assert.match(layout, /import PanelShell from '@\/components\/panel\/PanelShell'/)
  assert.match(layout, /<PanelShell>\{children\}<\/PanelShell>/)
  assert.match(layout, /data-panel/)
  assert.match(layout, /Poppins/)
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(shell, /lg:pl-20 lg:pt-14[^"']*pb-8/, 'content clears the w-20 rail and, from lg, the top bar')
  assert.match(shell, /pb-\[calc\(65px\+env\(safe-area-inset-bottom\)\)\]/, 'content clears the bar and the safe area')
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  assert.match(rail, /<nav aria-label="Uygulama"/, 'the rail is the panel navigation (the mobile label)')
  assert.match(rail, /aria-label="TamirHanem ana sayfa"/, 'the brand link')
  assert.match(shell, /COMPANY\.name/, 'company line under the page')
  assert.match(shell, /LEGAL_LINKS\.map/, 'legal links under the page')
  assert.match(shell, /<PublicSiteLink \/>/)
})

test('the header keeps every account action reachable: bell, theme, login, and the profile menus on /profilim', () => {
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  assert.match(header, /<NotificationBell account=\{account\} compact \/>/)
  assert.match(header, /onClick=\{toggleTheme\}/)
  assert.match(header, /onClick=\{login\}/, 'guests sign in from the header')
  // Its placement (phone only, yellow) is read from the drawn header in "no panel link leads…".
  assert.match(header, /aria-label="Geri"/)
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  assert.match(rail, /onClick=\{toggleTheme\}/, 'theme toggle on the desktop rail too')
  assert.match(rail, /onClick=\{login\}/, 'guests sign in from the rail too')
  const profilim = read(path.join(APP, '(panel)', 'profilim', 'page.tsx'))
  const menu = read(srcPath('src/lib/profileMenu.ts'))
  assert.match(profilim, /Çıkış Yap/, 'logout')
  for (const href of ['/profilim/cuzdanim', '/profilim/favoriler', '/profilim/teklifler', '/profilim/randevular']) assert.ok(menu.includes(href), 'menu reaches ' + href)
  assert.match(profilim, /openLogin\('login'\)/, 'guests sign in from /profilim')
  assert.match(read(srcPath('src/components/layout/legal.ts')), /export const LEGAL_LINKS/, 'legal links are shared')
  const footer = read(srcPath('src/components/layout/Footer.tsx'))
  assert.match(footer, /import \{ COMPANY, LEGAL_LINKS, type FooterLink \} from '@\/components\/layout\/legal'/)
  assert.doesNotMatch(footer, /const LEGAL_LINKS/, 'the public footer reads the shared list')
})

test('no panel page pads or narrows itself any more: pt-24, min-h-screen, mt-20 and narrow max-w wrappers are gone', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const pages = walk(path.join(APP, '(panel)')).filter(file => /page\.tsx$/.test(file))
  const offenders = []
  for (const file of pages) {
    const text = read(file)
    const rel = path.relative(APP, file)
    if (/\bpt-24\b|\bmin-h-screen\b|\bmt-20\b/.test(text)) offenders.push(rel + ': outer offset')
    // Page wrappers (div/section) capped at the old phone-column widths. Paragraph measure is not a page wrapper.
    if (/<(div|section) className="(section-container )?max-w-(2xl|3xl|4xl) mx-auto/.test(text)) offenders.push(rel + ': narrow wrapper')
  }
  assert.deepEqual(offenders, [])
  const shellPages = ['profilim/page.tsx', 'profilim/araclar/page.tsx', 'hizmet-sec/page.tsx', 'firsatlar/page.tsx', 'randevu/page.tsx', 'oto-yikama/page.tsx', 'servis-ara/page.tsx', 'servis-ara/[id]/page.tsx']
  for (const rel of shellPages) assert.match(read(srcPath('src/app/' + rel)), /<PanelPage variant="(list|grid|form|split)"/, rel + ' uses PanelPage')
  assert.match(read(srcPath('src/components/account/AccountPage.tsx')), /<PanelPage variant="list" className=\{cn\('space-y-5', className\)\}>/)
  // P06: the guest state of the questions pages lives in RequireAccount.
  assert.match(read(srcPath('src/components/panel/RequireAccount.tsx')), /<PanelPage variant="list" className="space-y-3">/)
  assert.match(read(srcPath('src/components/panel/RequireAccount.tsx')), /<PanelPage variant="list" className="space-y-3 lg:flex lg:flex-col lg:justify-center lg:min-h-\[60dvh\]">/, 'the guest card: the same page box, centred from lg')
  const chat = read(srcPath('src/components/AssistantChat.tsx'))
  assert.match(chat, /return compact \? body : <PanelPage variant="list" className="lg:flex lg:flex-auto lg:flex-col">\{body\}<\/PanelPage>/, 'the page box grows with main from lg only')
  assert.match(chat, /<div className=\{compact\?'space-y-3':'space-y-4'\}>/, 'the compact chat keeps its classes')
})

test('PanelPage: list/grid/split fill the room from lg, a form keeps its column; aside column from lg (tablet is one flow), column grid, phone px-4', () => {
  const source = read(srcPath('src/components/panel/PanelPage.tsx'))
  assert.match(source, /list: 'lg:max-w-none',\s*grid: 'lg:max-w-none',\s*split: 'lg:max-w-none',/, 'a list, grid or split page has no top width from lg: the room right of the rail')
  assert.match(source, /form: 'max-w-3xl',/, 'a form stays readable; the room when an aside is given')
  assert.match(source, /const width = aside \? 'lg:max-w-none' : WIDTH\[variant\]\n/)
  assert.match(source, /'mx-auto w-full px-4 md:px-6 xl:px-8', LEFT\[width\], padding, width, width === 'lg:max-w-none' && WIDE_SECTIONS, direct && rest\)/, 'phone px-4; padding on the outer box, the rest on the children parent')
  // From lg the page's own `.section-container` sections (mx-auto max-w-7xl, the public pages' wrapper) take the wide box's
  // width and its padding instead of centring at 1280px and padding a second time; below lg they are untouched.
  assert.match(source, /const WIDE_SECTIONS = 'lg:\[&_\.section-container\]:max-w-none lg:\[&_\.section-container\]:px-0'/, 'the section rule, lg only, scoped to the box')
  // The readable column: from lg its left margin is the centring margin less half the rail and never below 0 (the box
  // cannot stand under the rail); each class is written out whole so Tailwind makes it. A box without a top width needs
  // no rule. The drawn rule is worked out in panel-page-render.test.cjs.
  assert.match(source, /'max-w-3xl': 'lg:ml-\[max\(0px,calc\(\(100%_-_48rem\)_\/_2_-_2\.5rem\)\)\]',\n\}/)
  assert.doesNotMatch(source, /max-w-6xl/, 'the 1152px top width is gone: a wide screen fills the room')
  assert.doesNotMatch(source.replace(/\/\*[\s\S]*?\*\//g, ''), /translate|transform/, 'no transform on the page box: it would be the containing block of every fixed child')
  assert.match(source, /lg:grid-cols-\[minmax\(0,1fr\)_320px\] xl:grid-cols-\[minmax\(0,1fr\)_360px\]/, 'aside column from lg')
  assert.doesNotMatch(source, /md:grid-cols-\[minmax/, 'no aside column on tablet')
  assert.match(source, /lg:sticky/, 'aside sticks')
  assert.match(source, /2: 'md:grid md:grid-cols-2 md:items-start md:gap-4', 3: 'md:grid md:grid-cols-2 xl:grid-cols-3 md:items-start md:gap-4'/, 'two columns on 768–1023, three from xl; items keep their own height')
  assert.doesNotMatch(source, /pt-14|pt-16|pl-16|min-h-screen/, 'no shell offset inside the page')
})

test('the custom `tablet` breakpoint is gone from tailwind and from the source', () => {
  const tailwind = ts.transpileModule(read(path.resolve(process.cwd(), 'tailwind.config.ts')), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  assert.doesNotMatch(tailwind, /tablet:/, 'no tablet screen')
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const users = walk(path.resolve(process.cwd(), 'src')).filter(file => /\.(tsx|ts)$/.test(file) && /tablet:/.test(read(file)))
  assert.deepEqual(users, [], 'no tablet: class left')
})

test('PanelPage: page classes reach the children (no inner wrapper without aside/columns; space-y stays off the grid from md)', () => {
  const source = read(srcPath('src/components/panel/PanelPage.tsx'))
  assert.match(source, /const direct = !aside && columns === 1/, 'direct rendering when there is nothing to wrap for')
  assert.match(source, /LEFT\[width\], padding, width, width === 'lg:max-w-none' && WIDE_SECTIONS, direct && rest\)/, 'the non-padding classes go on the children direct parent (the outer box when direct)')
  assert.match(source, /\{direct \? children : aside \? \(/, 'children are rendered directly when direct (no wrapper at all)')
  assert.match(source, /<div className=\{cn\('min-w-0', COLUMNS\[columns\], rest, rest\.some\(token => token\.startsWith\('space-y-'\)\) && 'md:space-y-0'\)\}>\{children\}<\/div>/, 'with a grid: classes on the inner box, space-y yields to the gap from md')
  assert.match(source, /<div data-panel-title=\{titled \? '' : undefined\} className=\{cn\('flex items-center gap-3', phoneBar, !spaced && 'mb-4', titled && tokens\.includes\(FLUSH\) && 'max-lg:mb-0'\)\}>/, 'the header margin yields to space-y; a titled row takes the phone bar; bar-flush closes the gap below lg only')
  assert.match(source, /const isPad = \(token: string\) => \/\^\(md:\)\?\(p\|px\|py\|pt\|pb\)-\/\.test\(token\)/, 'padding tokens are told apart')
  assert.match(source, /'w-11 h-11 shrink-0 items-center justify-center text-th-fg', !titled && onBack \? 'flex' : 'hidden lg:flex'/, 'the page back button: desktop only unless the page owns the behaviour and draws no bar')
  for (const rel of ['firsatlar/page.tsx', 'firsatlar/kampanya/[id]/page.tsx', 'profilim/cuzdanim/WalletView.tsx', 'hizmet-sec/page.tsx', 'profilim/page.tsx']) {
    const text = read(srcPath('src/app/' + rel))
    assert.match(text, /<PanelPage variant="(list|grid)"[^>]*className="space-y-\d/, rel + ' passes space-y to PanelPage')
  }
})

test('grid items keep their own height: hizmet-sec slider and the profilim coming-soon card do not stretch', () => {
  const source = read(srcPath('src/components/panel/PanelPage.tsx'))
  assert.match(source, /md:items-start/, 'grid items start (no stretch)')
  assert.match(read(path.join(APP, '(panel)', 'hizmet-sec', 'page.tsx')), /<PanelPage variant="grid" columns=\{2\}/)
  // B28 (UI-NOTLARI): the profile menu grid is the page's own now, two balanced columns, items start (no stretch).
  assert.match(read(path.join(APP, '(panel)', 'profilim', 'page.tsx')), /<div className="space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">/)
})

test('the business panel and the favourites use the desktop width', () => {
  // P07: each section is a page; PanelPage gives the width, an aside or an inner grid the second column.
  const isletmem = rel => read(path.join(APP, '(panel)', 'isletmem', ...rel.split('/')))
  for (const rel of ['kazanc', 'fiyatlar', 'imkanlar', 'kapali-saatler', 'personel', 'yorumlar', 'indirimler']) assert.match(isletmem(rel + '/page.tsx'), /<BusinessPage\s+variant="list"/, rel + ': the content area')
  for (const rel of ['servis-bilgileri/page.tsx', 'indirimler/CampaignEditor.tsx']) assert.match(isletmem(rel), /<BusinessPage variant="form" [^>]*?\s*aside=\{/, rel + ': form with a side column')
  assert.match(isletmem('PanelClosedHours.tsx'), /grid gap-5 lg:grid-cols-2/, 'closed hours: form and list side by side from lg')
  assert.match(isletmem('BusinessProvider.tsx'), /<p role="status" className="sticky top-14 bg-th-bg empty:mb-0 empty:p-0">/, 'the empty status line takes no space and stays under the top bar at every width')
  assert.match(read(path.join(APP, '(panel)', 'servis-ara', '[id]', 'page.tsx')), /<button onClick=\{goBack\} className="btn-gold px-6 py-3">/, 'service detail: Geri Dön uses the shared helper')
  assert.match(read(path.join(APP, '(panel)', 'servis-ara', '[id]', 'page.tsx')), /const router = useRouter\(\)\r?\n\s*const goBack = useGoBack\(\)/, 'the hook runs before any conditional return')
  assert.match(isletmem('kazanc/page.tsx'), /grid gap-5 lg:grid-cols-2/, 'earnings use the content area from lg')
  assert.match(read(path.join(APP, '(panel)', 'profilim', 'favoriler', 'FavoritePanel.tsx')), /<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">\{items\.map/, 'favourite cards: 2 from md, 3 from xl')
})

test('"Giriş Yap" waits for the session check; a same-size placeholder keeps the layout; an account error shows it', () => {
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  assert.match(header, /const \{ account, error, checking \} = useAccount\(\)/)
  assert.match(header, /\{!account && \(checking && !error \? \(\n\s*\/\/[^\n]*\n\s*<span aria-hidden className=\{iconButton\} \/>/, 'phone: placeholder while checking')
  assert.match(rail, /\) : !checking \|\| error \? \(\n\s*<button[^>]*onClick=\{login\} aria-label="Giriş Yap">/, 'desktop: only after the check or on error')
  assert.match(rail, /<span aria-hidden className=\{cn\(button, 'h-11'\)\} \/>/, 'desktop placeholder of the button size')
  assert.doesNotMatch(header, /\{!account && \(\n\s*<button/, 'no login button while the session is unknown')
})

test('the phone tab bar keeps one label baseline with 6px under it; the centre button may overflow upward', () => {
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  assert.match(tabs, /'relative flex flex-col items-center justify-end h-\[65px\] pb-1\.5 text-\[11px\] leading-none font-semibold'/, 'labels at the bottom, 6px padding')
  assert.doesNotMatch(tabs, /h-\[65px\] gap-1/, 'no gap between icon and label')
  assert.match(tabs, /shrink-0 items-center justify-center w-\[59px\] h-\[59px\] mb-1\.5 rounded-full/, 'the 59px centre button does not shrink: it overflows upward')
  assert.match(tabs, /w-16 h-16 rounded-full bg-white\/35/, 'the 64px circle of the selected item')
})

test('the copyright year is a small client component fed by the server; the public footer and the panel footer both use it', () => {
  const year = read(srcPath('src/components/layout/CopyrightYear.tsx'))
  assert.match(year, /^'use client'/m)
  assert.match(year, /const \[year, setYear\] = useState\(initialYear\)\n\s*useEffect\(\(\) => \{ setYear\(new Date\(\)\.getFullYear\(\)\) \}, \[\]\)/, 'same method as the public footer had')
  const footer = read(srcPath('src/components/layout/Footer.tsx'))
  assert.doesNotMatch(footer, /useState|useEffect/, 'the year state left the footer')
  assert.equal((footer.match(/<CopyrightYear initialYear=\{initialYear\} \/>/g) || []).length, 2, 'both public lines')
  const shell = read(srcPath('src/components/panel/PanelShell.tsx'))
  assert.match(shell, /&copy; <CopyrightYear initialYear=\{new Date\(\)\.getFullYear\(\)\} \/>/, 'panel footer: server year as the initial value')
  assert.doesNotMatch(shell, /const year = /)
})

test('both shells wrap the page in a Suspense boundary under main (React #418 during hydration)', () => {
  for (const file of ['src/components/panel/PanelShell.tsx', 'src/components/layout/SiteChrome.tsx']) {
    const text = read(srcPath(file))
    assert.match(text, /<main className="flex-1"><Suspense>\{children\}<\/Suspense><\/main>/, file)
    assert.match(text, /React #418/, file + ' explains why')
    assert.doesNotMatch(text, /^'use client'/m, file + ' stays a server component')
  }
})

test('PanelTabBar has no children prop; PanelNav imports the tab bar module once', () => {
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.match(nav, /export function PanelTabBar\(\) \{/)
  assert.doesNotMatch(nav, /children\?: ReactNode/)
  assert.equal((nav.match(/from '@\/components\/layout\/MobileTabs'/g) || []).length, 1, 'one import of the tab bar module')
  assert.match(nav, /import MobileTabs, \{ useAppointmentBadge \} from '@\/components\/layout\/MobileTabs'/)
})
test('favourites page: PanelPage owns width and padding; the confirm dialog keeps its two buttons', () => {
  const panel = read(path.join(APP, '(panel)', 'profilim', 'favoriler', 'FavoritePanel.tsx'))
  assert.match(panel, /return <div className=\{dismiss \? 'flex h-full min-h-0 flex-col' : undefined\}>/, 'no own width/padding on the page view; the modal view unchanged')
  assert.doesNotMatch(panel, /mx-auto max-w-3xl px-4/, 'the old container is gone')
  assert.match(panel, /<div className="grid grid-cols-2 gap-3">\s*<button autoFocus/, 'confirm dialog: two buttons, grid-cols-2')
  assert.match(panel, /\(dismiss \? 'grid' : 'hidden lg:grid'\)/, 'the page back button is hidden below lg only in the page view (the bar draws Geri)')
})

test('the page back buttons are hidden below lg (the header owns Geri on the phone) and use the shared helper; pages with their own behaviour keep theirs', () => {
  // The three pages hand their title to PanelPage (title + back onBack): the bar Geri on the phone, the page arrow from lg, drawn by it.
  for (const rel of ['profilim/araclar/page.tsx', 'profilim/bildirimler/page.tsx', 'profilim/teklifler/page.tsx']) {
    const text = read(srcPath('src/app/' + rel))
    assert.match(text, /<PanelPage variant="list"[^>]*\bback onBack=\{back\}/, rel + ': the page arrow from lg (the phone bar draws Geri) with the shared helper')
    assert.doesNotMatch(text, /router\.back\(\)/, rel + ': no bare router.back')
  }
  assert.doesNotMatch(read(srcPath('src/app/profilim/degerlendirmeler/page.tsx')), /PanelBack|router\.back\(\)/, 'degerlendirmeler draws AccountPage: its title row and Geri come from there')
  // profilim/duzenle: drawn in "profile edit: no window or toast…" below. odeme's redirect: profile-rules E30-07.
  const wallet = read(srcPath('src/app/profilim/cuzdanim/WalletView.tsx'))
  assert.match(wallet, /<PanelPage variant="list"[^>]*\bback onBack=\{back\}/, 'wallet: the title and Geri are PanelPage\'s (the bar on the phone, the arrow from lg)')
  const questions = read(srcPath('src/components/shared/Questions.tsx'))
  assert.doesNotMatch(questions, /onBack=\{\(\) => router\.back\(\)\}/, 'questions: no fake custom behaviour')
  const destek = read(path.join(APP, '(panel)', 'profilim', 'destek', 'page.tsx'))
  // mobile Support.tsx:780-782: the topic list has the back button too (previous page); the sub-views step back inside the page.
  assert.match(destek, /<AccountPage title=\{title\} subtitle=\{subtitle\} onBack=\{view !== 'categories' \? back : undefined\}/, 'destek keeps its own sub-view back; the root uses the shared one')
  const account = read(srcPath('src/components/account/AccountPage.tsx'))
  assert.match(account, /\{back && <PanelBack onClick=\{go\} \/>/, 'AccountPage rule: the page arrow from lg only')
  assert.match(account, /<button type="button" onClick=\{go\} aria-label="Geri" className=\{PHONE_BACK\}>/, 'on the phone the bar Geri (the same go: onBack, the fixed href, the shared helper)')
  assert.match(read(srcPath('src/components/panel/PanelBack.tsx')), /phone \? 'flex gap-2 [^']*' : 'hidden lg:flex'/, 'PanelBack rule')
  assert.match(account, /const goBack = useGoBack\(\)/, 'AccountPage uses the shared helper')
  assert.match(read(path.join(APP, '(panel)', 'profilim', 'randevular', 'AppointmentList.tsx')), /icon=\{CalendarDays\} back=\{false\}/, 'randevular is a tab root: no desktop back link')
})

test('gorsel 4: from lg every sub page has the PanelPage title row (44px arrow, left h1, subtitle), below lg the old header stays', () => {
  const profile = path.join(APP, '(panel)', 'profilim')
  const DESK = 'lg:font-display lg:text-3xl lg:font-extrabold lg:tracking-tight'
  for (const [file, title, icon] of [
    ['cuzdanim/WalletView.tsx', 'title'],
  ]) {
    const text = read(path.join(profile, '(hesap)', file))
    assert.ok(text.includes('<PanelPage variant="list"') && text.includes(title + '='), file + ': the title of PanelPage (phone bar below lg, the desktop title row from lg)')
  }
  for (const file of ['araclar', 'bildirimler', 'teklifler']) assert.match(read(path.join(profile, '(hesap)', file, 'page.tsx')), /<PanelPage variant="list"[^>]*\btitle=/, file + ': one h1, drawn by PanelPage')
  const favorites = read(path.join(profile, 'favoriler', 'FavoritePanel.tsx'))
  assert.match(favorites, /<Heading id="favorite-title" className=\{dismiss \? 'text-lg font-extrabold tracking-tight sm:text-xl' : cn\('tracking-tight lg:font-display lg:text-3xl lg:font-extrabold', PHONE_H1, PHONE_TITLE, 'max-lg:whitespace-nowrap max-lg:!text-lg max-\[379px\]:!text-\[15px\]'\)\}>/, 'favourites: the page title is the phone bar title (#5A5A5A; one line: 18px, 15px under 380), the window keeps its own')
  assert.match(favorites, /<MciArrowLeft size=\{dismiss \? 24 : 20\} aria-hidden\/>/, 'favourites: the window keeps its arrow')
  const legal = read(srcPath('src/components/legal/LegalDocument.tsx'))
  assert.match(legal, /panel \? 'text-center mt-4 mb-6 lg:mt-0 lg:flex lg:items-center lg:gap-3 lg:text-left' : 'mb-8 lg:mb-10'/, 'legal text: one row from lg; the public page is left-aligned like the other public headers')
  assert.ok(legal.includes("panel ? 'mx-auto max-w-4xl lg:mx-0' : ''"), 'legal text without contents: from lg the card starts under the left title, below lg centred')
  // The shared shell, drawn: the bar Geri on the phone (round, 44px), the page arrow from lg, one row, one h1; no icon
  // and no phone text link any more (the app's GlobalHeader has neither: m-randevular-1, m-01-ilk).
  const { createRenderer } = require('./_render.cjs')
  const classes = node => node.props.className.split(' ')
  return (async () => {
    for (const [props, buttons, arrow] of [[{}, 2, true], [{ onBack() {} }, 2, true], [{ back: false }, 1, false]]) {
      const r = createRenderer({ stubs: {
        'next/navigation': { useRouter: () => ({}) }, '@/lib/mobil': { api: async () => ({}) },
        '@/components/icons': new Proxy({}, { get: (_, name) => 'svg-' + String(name) }),
        '@/components/panel/PanelPage': { default: ({ children }) => children },
        '@/components/panel/useGoBack': { useGoBack: () => () => {} },
      } })
      r.set(r.react.createElement(r.load(srcPath('src/components/account/AccountPage.tsx')).default, { title: 'T', subtitle: 'S', icon: 'i', children: null, ...props }))
      await r.settle()
      const back = r.find(node => node.type === 'button')
      assert.equal(back.length, buttons)
      const [bar, page] = back
      const h1 = r.find(node => node.type === 'h1')[0]
      assert.ok(classes(h1).includes('text-2xl') && classes(h1).includes('lg:text-3xl'))
      assert.equal(r.find(node => node.type === 'i').length, 0, 'no icon beside the title')
      assert.equal(bar.props['aria-label'], 'Geri')
      for (const name of ['lg:hidden', 'max-lg:flex', 'w-11', 'h-11', 'rounded-full', 'bg-white/25', 'max-lg:col-start-1']) assert.ok(classes(bar).includes(name), name)
      // The bar Geri's own arrow (the page arrow of PanelBack draws the same icon from lg): no phone text link.
      const inBar = []
      ;(function walk(node) { if (!node || typeof node !== 'object') return; if (node.type && node.type.displayName === 'MciArrowLeft') inBar.push(node); if (node.children) node.children.forEach(walk) })(bar)
      assert.equal(inBar.length, 1, 'the one arrow icon is the bar Geri: no phone text link')
      const row = bar.parents.at(-1)
      assert.equal(row.props['data-panel-title'], '')
      assert.ok(['flex', 'items-center', 'gap-3', 'max-lg:sticky', 'max-lg:top-0', 'max-lg:grid', 'max-lg:-mt-4', 'md:max-lg:-mt-6', 'max-lg:-mx-4'].every(name => classes(row).includes(name)), 'the titled row is the phone bar: sticky at the top, the box padding undone below lg only (from lg the row keeps it), bled to the edges')
      assert.ok(!classes(row).some(name => /^-mt-|^md:-mt-/.test(name)), 'no bare negative margin: it would lift the desktop title row')
      assert.ok(h1.parents.includes(row), 'the h1 is in the row')
      // 20px bold #4A4A4A on the phone, two lines at most (no dotted cut); `truncate` is the desktop's only (lg:truncate).
      for (const name of ['max-lg:text-xl', 'max-lg:font-bold', 'max-lg:line-clamp-2', 'max-lg:text-[#5A5A5A]']) assert.ok(classes(h1).includes(name), name)
      assert.equal(classes(h1).includes('truncate'), false, 'no single-line cut on the phone')
      if (!arrow) continue
      for (const name of ['lg:size-11', 'hidden']) assert.ok(classes(page).includes(name), name)
      assert.ok(page.parents.includes(row), 'arrow and title in one row from lg')
    }
  })()
})

test('parentPath: no history → the section root, otherwise the role home', () => {
  assert.equal(parentPath('/profilim/tercihler', false), '/profilim')
  assert.equal(parentPath('/profilim/randevular', false), '/profilim/randevular')
  for (const owner of [false, true]) {
    assert.equal(parentPath('/profilim/randevular/gecmis', owner), '/profilim/randevular')
    assert.equal(parentPath('/profilim/yasal', owner), '/profilim')
    assert.equal(parentPath('/profilim/yasal/kvkk', owner), '/profilim')
  }
  for (const p of ['/profilim/randevular/gecmis', '/profilim/yasal', '/profilim/yasal/kvkk']) assert.equal(isTabRoot(p), false, p + ' shows Geri on the phone')
  // P07: the menu of the business pages is on /profilim.
  for (const p of ['/isletmem/fiyatlar?x=1', '/isletmem/indirimler', '/isletmem/sorular']) assert.equal(parentPath(p, true), '/profilim', p)
  for (const p of ['/isletmem/indirimler/yeni', '/isletmem/indirimler/5']) assert.equal(parentPath(p, true), '/isletmem/indirimler', p)
  assert.equal(parentPath('/isletmem/kazanc', true), '/isletmem/kazanc', 'tab root keeps itself')
  assert.equal(parentPath('/firsatlar/kampanya/3', false), '/firsatlar')
  assert.equal(parentPath('/firsatlar', false), '/firsatlar', 'a tab root keeps itself even as a section root')
  assert.equal(parentPath('/servis-ara/3', false), '/servis-ara')
  assert.equal(parentPath('/servis-ara', false), '/oto-yikama', 'section root that is not a tab root → role home')
  assert.equal(parentPath('/servis-ara', true), '/isletmem')
  assert.equal(parentPath('/profilim', false), '/profilim', 'tab root keeps itself')
  assert.equal(parentPath('/isletmem', true), '/isletmem', 'tab root keeps itself')
  for (const p of ['/servis-ara', '/firsatlar', '/profilim/tercihler', '/hizmet-sec', '/asistan', '/randevu', '/oto-yikama', '/karsilastirma']) {
    if (isTabRoot(p)) continue
    assert.notEqual(parentPath(p, false), p, p + ' never loops back to itself')
    assert.notEqual(parentPath(p, true), p, p + ' (owner) never loops back to itself')
  }
  assert.equal(parentPath('/oto-yikama', false), '/oto-yikama')
  assert.equal(parentPath('/oto-yikama', true), '/isletmem')
  assert.equal(parentPath('/', true), '/isletmem')
  const hook = read(srcPath('src/components/panel/useGoBack.ts'))
  assert.match(hook, /if \(history\.length > 1\) router\.back\(\)\n\s*else router\.replace\(isTabRoot\(path\) \? roleHome\(role\) : parentPath\(path, role === 'owner'\)\)/, 'no history: a tab root has no section root but itself, so the role home')
})

// ---- P17: the real components, run by scripts/_render.cjs ----
const React = require('react')
const { createRenderer } = require('./_render.cjs')
const h = React.createElement
const GUEST = { account: null, error: '', checking: false }
const MEMBER = { ...GUEST, account: { id: 1, services: [] } }
const BUSINESS = { ...GUEST, account: { id: 2, services: [], service: { id: 9 } } }
const pending = n => Array.from({ length: n }, () => ({ status: 'Tarih Belirlendi' }))

/** draw(url, session) shows the named components of the panel at that address. */
function panel(names) {
  let path = '/', session = GUEST
  const events = new EventTarget()
  const answers = []
  const r = createRenderer({
    stubs: {
      'next/navigation': { usePathname: () => path, useRouter: () => ({}) },
      'next/link': { default: ({ children, ...props }) => h('a', props, children) },
      'next/image': { default: props => h('img', props) },
      '@/lib/mobil': { api: () => new Promise((resolve, reject) => answers.push({ resolve: rows => resolve({ data: rows }), reject })), login() {}, useAccount: () => session, useRole: () => ({ role: session.account?.service ? 'owner' : session.account ? 'customer' : 'guest', checking: session.checking }) },
      '@/lib/appointmentEvents': { appointmentRefresh: 'refresh', useAppointmentEvents() {} },
      '@/components/layout/NotificationBell': { default: () => null },
      '@/components/providers/ThemeProvider': { useTheme: () => ({ theme: 'light', toggleTheme() {} }) },
      './useGoBack': { useGoBack: () => () => {} },
    },
    globals: { window: events, document: { hidden: false }, history: { length: 1 }, setInterval: () => 0, clearInterval() {} },
  })
  const nav = r.load(srcPath('src/components/panel/PanelNav.tsx'))
  const parts = { bar: nav.PanelTabBar, site: nav.PublicSiteLink }
  for (const [name, file] of [['rail', 'PanelRail'], ['header', 'PanelHeader']]) if (names.includes(name)) parts[name] = r.load(srcPath('src/components/panel/' + file + '.tsx')).default
  if (names.includes('public')) parts.public = r.load(srcPath('src/components/layout/MobileTabs.tsx')).default
  return {
    r, events, answers,
    async draw(url, next = session) { path = url; session = next; r.set(h(nav.PanelNav, null, names.map(name => h(parts[name], { key: name })))); await r.settle() },
    links: () => r.find(node => node.type === 'a').map(node => node.props.href),
    label: href => r.find(node => node.type === 'a' && node.props.href === href)[0].props['aria-label'],
    badge: () => r.find(node => /bg-\[#EF4444\]/.test(node.props.className || '')).map(node => r.text(node)),
  }
}

test('roleHome: the start page of each role', () => {
  assert.deepEqual(['owner', 'customer', 'guest'].map(roleHome), ['/isletmem', '/hizmet-sec', '/'])
  assert.equal(homeTarget(false), '/oto-yikama', 'the Ana Sayfa tab is not moved')
})

// Mobile ServisPaneli.tsx:642-652 has one bell, in the panel title; its setup screen (:590-594) has none at all. On the
// web the title bell (isletmem/PanelHero.tsx) is drawn only on the panel itself: while it is on the page the phone header
// and the rail hide theirs, and a panel that is still loading, in setup or in error — no title bell yet — keeps them.
test('one bell on /isletmem: the header and the rail bells step back while the title bell is drawn, and return when it leaves', async () => {
  const w = panel(['header', 'rail'])
  await w.draw('/isletmem', BUSINESS)
  const bells = () => w.r.find(node => node.props['data-tour'] === 'notification')
  assert.equal(bells().length, 2, 'header and rail: without a title bell (loading, setup, error) both stay')
  assert.ok(bells().every(node => String(node.props.className).startsWith('flex w-10 h-10 shrink-0 items-center justify-center') || node.props.className === 'inline-flex'), 'their wrapper, the tour target: the 36px slot in the header, untouched in the rail')
  const { titleBellDrawn } = w.r.load(srcPath('src/app/isletmem/titleBell.ts'))
  titleBellDrawn(true)
  await w.r.settle()
  assert.equal(bells().length, 0, 'the title bell is on the page: no second bell in the header or the rail')
  titleBellDrawn(false)
  await w.r.settle()
  assert.equal(bells().length, 2, 'the title bell left with its hero: both are back')
  for (const [file, text] of [['PanelHeader.tsx', read(srcPath('src/components/panel/PanelHeader.tsx'))], ['PanelRail.tsx', read(srcPath('src/components/panel/PanelRail.tsx'))]]) {
  assert.match(text, /account && !titleBell && <span data-tour="notification" className=(\{cn\(slot, '[^']*', TITLED_BELL\)\}|"inline-flex")/, file + ': the bell waits for the title bell to be absent')
    assert.match(text, /import \{ useTitleBell \} from '\.\.\/\.\.\/app\/\(panel\)\/isletmem\/titleBell'/, file + ' reads the one store')
  }
})

test('no panel link leads a signed-in user to "/"; "Normal Site" is for guests; an unknown role gets no brand link', async () => {
  // The phone header: only on the phone, fixed on top under nothing, the mobile height and the mobile yellow.
  const phone = panel(['header'])
  await phone.draw('/profilim', MEMBER)
  const header = phone.r.find(node => node.type === 'header')[0]
  assert.equal(header.props.className, undefined, 'the header itself shows at every width (the bar is no longer phone-only)')
  const classes = phone.r.find(node => node.type === 'div' && /inset-x-0/.test(node.props.className || ''))[0].props.className.split(' ')
  for (const token of ['fixed', 'top-0', 'inset-x-0', 'z-40', 'h-14', 'bg-[#FBC300]'])
    assert.ok(classes.includes(token), 'phone header: ' + token)
  for (const [session, home] of [[MEMBER, '/hizmet-sec'], [BUSINESS, '/isletmem'], [GUEST, '/']]) {
    const w = panel(['header', 'rail', 'bar', 'site'])
    await w.draw('/profilim', session)
    const brands = w.r.find(node => node.props['aria-label'] === 'TamirHanem ana sayfa')
    // The rail brand leads to the start page of the role; the photo of a signed-in header opens the profile instead.
    assert.deepEqual(brands.map(node => node.props.href), session.account ? [home] : [home, home])
    assert.deepEqual(w.r.find(node => node.props['aria-label'] === 'Profilim').map(node => node.props.href), session.account ? ['/profilim'] : [])
    assert.equal(w.links().includes('/'), session === GUEST)
    assert.equal(w.r.text().includes('Normal Site'), session === GUEST)
  }
  for (const session of [{ ...GUEST, checking: true }, { ...GUEST, error: 'Oturum doğrulanamadı.' }]) {
    const w = panel(['header', 'rail', 'site'])
    await w.draw('/profilim', session)
    assert.equal(w.links().includes('/'), false)
    assert.match(w.r.text(), /TamirHanem/, 'the brand itself stays')
    assert.doesNotMatch(w.r.text(), /Normal Site/)
  }
})

test('the badge keeps its count on a tab change, drops with the account and is part of the link', async () => {
  const w = panel(['bar', 'rail'])
  await w.draw('/oto-yikama', MEMBER)
  w.answers.shift().resolve([...pending(3), { status: 'Tarih Belirlendi', carWash: false }])
  await w.r.settle()
  assert.deepEqual(w.badge(), ['3', '3'], 'bar and rail; the visit that is no wash is not counted')
  await w.draw('/firsatlar')
  assert.equal(w.answers.length, 1, 'read again')
  assert.deepEqual(w.badge(), ['3', '3'], 'no flash to 0 while the answer is on its way')
  assert.equal(w.label('/profilim/randevular'), 'Randevular, 3 işlem bekliyor')
  assert.equal(w.label('/oto-yikama'), 'Ana Sayfa')
  for (const node of w.r.find(node => /bg-\[#EF4444\]/.test(node.props.className || ''))) assert.ok(node.parents.some(parent => parent.type === 'a'), 'inside the link')
  await w.draw('/firsatlar', { ...MEMBER, account: { id: 5, services: [] } })
  assert.deepEqual(w.badge(), [], 'the count of the other account is gone at once')
  w.answers.shift().resolve(pending(8))
  await w.r.settle()
  assert.deepEqual(w.badge(), [], 'its late answer is ignored')
  w.answers.shift().resolve(pending(120))
  await w.r.settle()
  assert.deepEqual(w.badge(), ['99+', '99+'])
})

// The phone bar belongs to the tab roots only (the app's (tabs) group), at every width below lg and for every role:
// a sub page draws no bar, no strip and no skeleton, and asks nothing for the badge.
test('the bar is drawn on the tab roots only: exact path, query string and trailing slash ignored, no sub page, the owner alike outside his Kazanç tab; no strip, no skeleton, no badge request elsewhere', async () => {
  assert.equal(isTabBarPath('/yol-yardim'), true)
  assert.equal(isTabRoot('/yol-yardim'), false)
  assert.equal(isTabBarPath.length, 1, 'the path decides; the owner flag is optional (without it: no bar at /isletmem/kazanc, the next test)')
  for (const p of ['/oto-yikama', '/profilim/randevular', '/asistan', '/firsatlar', '/profilim', '/isletmem']) assert.equal(isTabBarPath(p), true, p)
  for (const p of ['/oto-yikama?x=1', '/profilim/randevular/', '/asistan/?q=2', '/firsatlar/', '/firsatlar?chip=y', '/isletmem?tab=1', '/profilim/']) assert.equal(isTabBarPath(p), true, p + ': query string and trailing slash ignored')
  for (const p of ['/randevu', '/firsatlar/indirimler', '/firsatlar/kampanya/5', '/firsatlar/indirimler?chip=y', '/profilim/araclar', '/profilim/randevular/gecmis', '/isletmem/kazanc', '/isletmem/kazanc/', '/isletmem/fiyatlar?x=1', '/hizmet-sec', '/hizmet-sec/', '/servis-ara', '/servis-ara/9', '/oto-yikama-x', '/profilimx', '/asistan/mesaj', '/'])
    assert.equal(isTabBarPath(p), false, p + ': no bar')
  const bars = w => w.r.find(node => node.type === 'nav' && node.props['aria-label'] === 'Uygulama' && /fixed bottom-0/.test(node.props.className))
  const rails = w => w.r.find(node => node.type === 'nav' && node.props['aria-label'] === 'Uygulama' && /hidden lg:flex/.test(node.props.className))
  const strips = w => w.r.find(node => /bg-\[var\(--surface\)\]/.test(node.props.className || ''))
  // Drawn: the bar, its strip and its marker on the tab root; nothing of it on a sub page, for a guest, a customer and an owner.
  for (const session of [GUEST, MEMBER, BUSINESS]) {
    const w = panel(['bar', 'rail'])
    await w.draw('/profilim', session)
    assert.equal(bars(w).length, 1, 'the bar on the tab root')
    assert.equal(strips(w).length, 1, 'the strip under it')
    assert.equal(bars(w)[0].props['data-panel-bar'], true, 'the shell reads the bar from this marker')
    await w.draw('/profilim/araclar', session)
    assert.equal(bars(w).length, 0, 'no bar on the sub page')
    assert.equal(strips(w).length, 0, 'no strip')
    assert.equal(w.r.find(node => /animate-pulse/.test(node.props.className || '')).length, 0, 'no skeleton')
    assert.equal(w.r.find(node => node.type === 'picture').length, 0, 'no robot frame (the bar\'s picture; the rail\'s robot has none)')
    assert.equal(rails(w).length, 1, 'the rail is still drawn: it is the desktop navigation, on every page')
  }
  // The badge: asked on the pages of the bar only (below lg); a sub page makes no request.
  const w = panel(['bar', 'rail'])
  await w.draw('/profilim/araclar', MEMBER)
  assert.equal(w.answers.length, 0, 'a customer sub page asks nothing')
  await w.draw('/isletmem/fiyatlar', BUSINESS)
  assert.equal(w.answers.length, 0, 'the owner sub page asks nothing (his Kazanç tab is a bar page: the next test)')
  await w.draw('/isletmem', BUSINESS)
  assert.equal(w.answers.length, 1, 'the owner tab root asks once')
  w.answers.shift().resolve([])
  await w.r.settle()
  await w.draw('/profilim', MEMBER)
  assert.equal(w.answers.length, 1, 'the customer tab root asks once')
  w.answers.shift().resolve(pending(2))
  await w.r.settle()
  assert.deepEqual(w.badge(), ['2', '2'])
  // While the role is unknown: nothing on a sub page, the five pending items on a tab root.
  const unknown = panel(['bar'])
  await unknown.draw('/firsatlar/indirimler', { ...MEMBER, checking: true })
  assert.equal(bars(unknown).length, 0, 'no bar while the role is checked on a sub page')
  await unknown.draw('/firsatlar', { ...MEMBER, checking: true })
  assert.equal(unknown.r.find(node => /animate-pulse/.test(node.props.className || '')).length, 5, 'the pending skeleton on the tab root')
  // The fallback of the bar is never shown on a sub page either: PanelTabBar leaves before it.
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.match(nav, /const \{ count, path, role \} = usePanelNav\(\)\n\s*if \(!isTabBarPath\(path, role === 'owner'\)\) return null/, 'the bar leaf decides by the path rule and the role')
  assert.match(nav, /import \{ isTabBarPath \} from '@\/lib\/panelTabs'/)
})

// The owner's fourth tab is a bar page too: mobile app/(tabs)/Campaigns.tsx:570 shows Ödeme Takibi for a business account
// under the same (tabs) group, labelled Kazanç (ISLETME_LABEL_MAP, _layout.tsx:274-279). Only for the business account:
// a customer or a guest at /isletmem/kazanc is sent away by the page (RequireBusiness, BusinessOnly) and draws nothing of the bar.
test('owner: /isletmem/kazanc draws the bar, its strip and the marker, asks the badge and has Kazanç selected; a customer and a guest get none of it there', async () => {
  assert.equal(isTabBarPath('/isletmem/kazanc', true), true, 'the owner flag adds Kazanç')
  for (const p of ['/isletmem/kazanc?yil=2026', '/isletmem/kazanc/']) assert.equal(isTabBarPath(p, true), true, p + ': query string and trailing slash ignored')
  for (const p of ['/isletmem/kazanc/5', '/isletmem/kazanc-x', '/isletmem/fiyatlar', '/isletmem/indirimler', '/hizmet-sec']) assert.equal(isTabBarPath(p, true), false, p + ': the owner flag adds Kazanç only')
  for (const role of [false, undefined]) for (const p of ['/isletmem/kazanc', '/isletmem/kazanc/']) assert.equal(isTabBarPath(p, role), false, p + ': without the owner flag no bar')
  const bars = w => w.r.find(node => node.type === 'nav' && node.props['aria-label'] === 'Uygulama' && /fixed bottom-0/.test(node.props.className))
  const strips = w => w.r.find(node => /bg-\[var\(--surface\)\]/.test(node.props.className || ''))
  const skeleton = w => w.r.find(node => /animate-pulse/.test(node.props.className || '')).length
  const w = panel(['bar'])
  await w.draw('/isletmem/kazanc', BUSINESS)
  assert.equal(bars(w).length, 1, 'the bar on the owner\'s Kazanç tab')
  assert.equal(bars(w)[0].props['data-panel-bar'], true, 'the marker: the shell keeps its 65px of room under the bar (body:has([data-panel-bar]))')
  assert.equal(strips(w).length, 1, 'the strip under it')
  assert.equal(skeleton(w), 0, 'the role is known: items, no skeleton')
  assert.deepEqual(w.links(), ['/isletmem', '/profilim/randevular', '/asistan', '/isletmem/kazanc', '/profilim'], 'the five owner tabs')
  assert.deepEqual(w.r.find(node => node.type === 'a' && node.props['aria-current'] === 'page').map(node => node.props.href), ['/isletmem/kazanc'], 'Kazanç is the selected tab')
  assert.equal(w.answers.length, 1, 'the badge is asked once on this bar page')
  // An owner's badge counts the rows of his own service that wait for him (panelRules.ts appointmentBadge).
  w.answers.shift().resolve([{ status: 'Beklemede', serviceId: 9 }, { status: 'Beklemede', serviceId: 9 }])
  await w.r.settle()
  assert.deepEqual(w.badge(), ['2'])
  for (const p of ['/isletmem/kazanc?yil=2026', '/isletmem/kazanc/']) {
    await w.draw(p, BUSINESS)
    assert.equal(bars(w).length, 1, p + ': the bar')
    assert.equal(strips(w).length, 1, p + ': the strip')
  }
  // A customer and a guest at the same address: no bar, no strip, no skeleton, no request, as before.
  for (const session of [MEMBER, GUEST]) {
    const other = panel(['bar'])
    await other.draw('/isletmem/kazanc', session)
    assert.equal(bars(other).length, 0, 'no bar')
    assert.equal(strips(other).length, 0, 'no strip')
    assert.equal(skeleton(other), 0, 'no skeleton')
    assert.equal(other.answers.length, 0, 'no badge request')
  }
  // While the role is unknown the address draws nothing: the skeleton stays on the roots of every role.
  const unknown = panel(['bar'])
  await unknown.draw('/isletmem/kazanc', { ...GUEST, checking: true })
  assert.equal(bars(unknown).length, 0)
  assert.equal(skeleton(unknown), 0)
  // Both gates read the owner flag: the bar leaf from the account, PanelTabBar from the context's role.
  assert.match(read(srcPath('src/components/layout/MobileTabs.tsx')), /if \(panel && !isTabBarPath\(path, owner\)\) return null/, 'the bar leaf: the path rule and the owner flag')
  const nav = read(srcPath('src/components/panel/PanelNav.tsx'))
  assert.match(nav, /const \{ count, path, role \} = usePanelNav\(\)\n\s*if \(!isTabBarPath\(path, role === 'owner'\)\) return null/, 'the panel\'s bar leaf decides by the path rule and the role')
})

test('panel bar: selected circle, robot image and notch; the public bar wears the same look with the homepage\'s menu and a still centre', async () => {
  const w = panel(['bar'])
  // A tab root: the bar is not drawn on the campaign page under it any more.
  await w.draw('/firsatlar', MEMBER)
  const link = href => w.r.find(node => node.type === 'a' && node.props.href === href)[0]
  const inside = (href, test) => w.r.find((node, parents) => parents.includes(link(href)) && test(node)).length
  const circle = node => /w-16 h-16 rounded-full bg-white\/35/.test(node.props.className || '')
  const scaled = node => /motion-safe:scale-\[1\.08\]/.test(node.props.className || '')
  assert.deepEqual([inside('/firsatlar', circle), inside('/firsatlar', scaled), inside('/profilim', circle), inside('/profilim', scaled)], [1, 1, 0, 0])
  assert.equal(w.r.find(node => node.type === 'img' && node.props.src === '/testbott.webp' && node.props.unoptimized).length, 1)
  assert.equal(w.r.find(node => node.type === 'path').length, 1, 'the notch')
  // Nothing is drawn below the 65px of the drawing (a full-page screenshot grew by it); a strip inside the nav fills the safe area.
  const svg = w.r.find(node => node.type === 'path')[0].parents.find(parent => parent.type === 'svg')
  assert.equal(svg.props.height, '65')
  assert.doesNotMatch(svg.props.className, /overflow-visible/)
  assert.match(w.r.find(node => node.type === 'path')[0].props.d, /140,0 V65 H0 Z$/, 'the path ends with the drawing')
  assert.equal(w.r.find(node => /\btop-16 bottom-0 left-1\/2 w-\[140px\]/.test(node.props.className || '')).length, 1, 'the strip ends with the nav')
  // The page colour stands behind the notch: outside the nav, under the fixed boxes of a page (z-30), as high as the bar.
  const backing = r => r.find(node => /bg-\[var\(--surface\)\]/.test(node.props.className || ''))
  assert.equal(backing(w.r).length, 1)
  assert.ok(!backing(w.r)[0].parents.some(parent => parent.type === 'nav'))
  for (const token of ['lg:hidden', 'pointer-events-none', 'fixed', 'inset-x-0', 'bottom-0', 'z-[29]', 'h-[calc(65px+env(safe-area-inset-bottom))]']) assert.ok(backing(w.r)[0].props.className.split(' ').includes(token), token)
  assert.ok(fs.statSync('public/testbott.webp').size > 200000)

  const site = panel(['public'])
  await site.draw('/oto-yikama', MEMBER)
  // 2026-12-31, the user's decision (A): the public bar carries the homepage's menu, no longer the panel's tabs.
  assert.deepEqual(site.r.find(node => node.type === 'a').map(node => site.r.text(node)), ['Ana Sayfa', 'Servis Ara', 'Asistan', 'Randevu Al', 'Teklif Al'])
  assert.deepEqual(site.r.find(node => node.type === 'a').map(node => node.props.href), ['/hizmet-sec', '/servis-ara', '/ai/ariza-tespit', '/randevu', '/teklif-al'], "a member's home is his start page, like the site's Ana Sayfa link")
  await site.draw('/iletisim', GUEST)
  assert.deepEqual(site.r.find(node => node.type === 'a').map(node => node.props.href), ['/', '/servis-ara', '/ai/ariza-tespit', '/randevu', '/teklif-al'], "a guest's home is the public homepage")
  await site.draw('/oto-yikama', MEMBER)
  const current = w => w.r.find(node => node.type === 'a' && node.props['aria-current'] === 'page').map(node => w.r.text(node))
  assert.deepEqual(current(site), [], 'on /oto-yikama, which is none of the five, no public tab is current')
  await site.draw('/servis-ara/12', MEMBER)
  assert.deepEqual(current(site), ['Servis Ara'], 'a service page keeps Servis Ara current')
  assert.deepEqual(site.r.find(node => node.type === 'img').map(node => node.props.src), ['/airound-still.webp', '/testbott.webp'], 'the still halo, then the robot: no animated ring on a public page')
  assert.equal(site.r.find(node => node.type === 'path').length, 1, 'the notch, as on the panel')
  assert.equal(backing(site.r).length, 1, 'the notch shows the page colour on the public site too')
})

test('rail: brand logo, robot and the count in the link name; the bar fallback has the bar\'s shape', async () => {
  const w = panel(['rail'])
  await w.draw('/oto-yikama', MEMBER)
  w.answers.shift().resolve(pending(2))
  await w.r.settle()
  assert.deepEqual(w.r.find(node => node.type === 'img').map(node => [node.props.src, node.props.alt]), [['/brand-logo.png', 'TamirHanem'], ['/testbott.webp', '']])
  assert.equal(w.label('/profilim/randevular'), 'Randevular, 2 işlem bekliyor')
  assert.equal(w.label('/asistan'), 'TamirAsistan')
  // The 64 px button cannot hold "TamirAsistan": the rail shows the phone bar's short label, in the size of the other tabs.
  const shown = href => w.r.find((node, parents) => node.type === 'span' && /\bfont-semibold\b/.test(node.props.className || '') && parents.some(parent => parent.type === 'a' && parent.props.href === href))
  assert.deepEqual(shown('/asistan').map(node => w.r.text(node)), ['Asistan'])
  assert.deepEqual(shown('/firsatlar').map(node => w.r.text(node)), ['Fırsatlar'], 'the other tabs keep their title')
  const size = href => shown(href)[0].props.className.split(' ').filter(name => /^text-\[\d+px\]$/.test(name))
  assert.deepEqual([size('/asistan'), size('/firsatlar')], [['text-[11px]'], ['text-[11px]']])
  assert.ok(shown('/asistan')[0].props.className.split(' ').includes('text-[#FBC300]'), 'the assistant label stays yellow')
  assert.match(read(srcPath('src/components/panel/PanelNav.tsx')), /fallback=\{<div aria-hidden className="[^"]*h-\[65px\] rounded-t-\[20px\] bg-\[#FBC300\]" data-panel-bar \/>/)
})

test('profile edit: no window or toast sits in the animated box (its kept opacity would put it under the panel bars)', async () => {
  const user = { id: 1, username: 'a', jwt: 'x', firstName: 'Ayşe', lastName: 'Yıldız', phone: '5321234567', gender: 'Kadın', birthDate: '1990-01-01' }
  const reply = (body, ok = true) => ({ ok, json: async () => body })
  const backs = []
  const r = createRenderer({
    stubs: {
      'next/navigation': { useRouter: () => ({}) },
      '@/components/icons': new Proxy({}, { get: () => 'svg' }),
      'leaflet/dist/leaflet.css': {},
      '@/components/service-search/ServiceMap.module.css': { default: {} },
      '@/components/panel/PanelPage': { default: ({ className, children }) => h('div', { className }, children) },
      '@/components/panel/RequireAccount': { LoginRequired: () => null },
      '@/components/panel/useGoBack': { useGoBack: () => () => backs.push('back') },
    },
    globals: {
      window: new EventTarget(), setTimeout: () => 0, clearTimeout() {},
      localStorage: { getItem: () => JSON.stringify(user), setItem() {} },
      fetch: async (url, { method = 'GET' } = {}) => url === '/api/profile/verify' ? reply({ success: true, verificationToken: 't' })
        : method === 'PUT' ? reply({ code: 'PHONE_CHANGE_REAUTH_REQUIRED', methods: ['password'], oldPhoneLast4: '4567' }, false) : reply({ success: true, user }),
    },
  })
  r.set(h(r.load(srcPath('src/app/profilim/duzenle/page.tsx')).default))
  await r.settle()
  // The page's own Geri (the shared AccountPage): hidden on the phone, from lg it goes through the shared helper.
  const back = r.find(node => node.type === 'button' && r.text(node) === 'Geri')[0]
  assert.ok(back.props.className.split(' ').includes('hidden') && back.props.className.split(' ').includes('lg:flex'), 'edit: back link only from lg')
  back.props.onClick()
  assert.deepEqual(backs, ['back'], 'edit: the shared back helper')
  const animated = node => /animate-fade-in/.test(node.props.className || '')
  const shown = () => r.find(node => node.props.role === 'dialog' || /fixed top-6/.test(node.props.className || '')).map(node => [node.props['aria-label'] ?? r.text(node), node.parents.some(animated)])
  const fill = (id, value) => r.find(node => node.props.id === id)[0].props.onChange({ target: { value } })
  fill('pf-telefon', '5339876543')
  await r.settle()
  r.submit(r.find(node => node.type === 'form' && node.props['aria-label'] === 'Kişisel Bilgiler')[0])
  await r.settle()
  assert.deepEqual(shown(), [['Doğrulama', false]], 'the OTP window is not inside the animated box')
  fill('pf-otp', '123456')
  await r.settle()
  r.press('Doğrula ve Kaydet')
  await r.settle()
  assert.deepEqual(shown(), [['Kimliğinizi Doğrulayın', false]])
  assert.equal(r.find(animated).length, 1, 'the page itself still fades in')
})

test('nothing of the bar moves without motion-safe', () => {
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  for (const [found, prefix] of [...tabs.matchAll(/([\w-]+:)?(?:animate-badge-pulse|scale-\[|transition-)/g)].map(m => [m[0], m[1]])) assert.equal(prefix, 'motion-safe:', found)
  assert.match(read(path.resolve('tailwind.config.ts')), /'badge-pulse': 'badgePulse 800ms ease-in-out infinite alternate'/)
})

test('/asistan: the phone centre item is the "Hazır Mesajlar" button; elsewhere and from md it is the link', async () => {
  const w = panel(['bar'])
  await w.draw('/firsatlar', MEMBER)
  assert.equal(w.r.find(node => node.type === 'button').length, 0)
  await w.draw('/asistan')
  const button = () => w.r.button('Hazır Mesajlar').props
  assert.match(button().className, /\bmd:hidden\b/)
  assert.match(w.r.find(node => node.type === 'a' && node.props.href === '/asistan')[0].props.className, /\bmax-md:hidden\b/)
  const sent = []
  w.events.addEventListener('th-assistant-quick', event => sent.push(event.detail))
  assert.deepEqual([button()['aria-expanded'], button()['aria-controls']], [false, 'assistant-quick'])
  let focused = 0
  button().ref.current = { focus: () => focused++ }
  w.r.press('Hazır Mesajlar'); await w.r.settle()
  assert.equal(button()['aria-expanded'], true)
  assert.equal(focused, 0)
  w.events.dispatchEvent(new CustomEvent('th-assistant-quick', { detail: false })); await w.r.settle() // the chat closed it
  assert.equal(button()['aria-expanded'], false)
  assert.equal(focused, 1, 'the closed card gives the focus back')
  w.events.dispatchEvent(new CustomEvent('th-assistant-quick', { detail: false })); await w.r.settle()
  assert.equal(focused, 1, 'no focus is taken when nothing was open')
  w.r.press('Hazır Mesajlar'); w.r.press('Hazır Mesajlar'); await w.r.settle()
  assert.equal(sent[0], true)
})

test('the owner visit card: a status that can be read in both themes, Detay on the row, a 44 px personnel summary', () => {
  const source = read(path.join(APP, '(panel)', 'profilim', 'randevular', 'AppointmentList.tsx'))
  // A delivery sentence is a title of the mobile card and reads in capitals (buyukHarf, CarWashMyAppointments 4687); the pair is the same.
  // The words come from the mobile table (durumEtiketi, carwashStatus.ts 60-174; CarWashMyAppointments 3003, 3531, 5144); the pair stays.
  assert.match(source, /<b className=\{'shrink-0 text-brand-900 dark:text-brand-400' \+ \(delivery\.status \? ' uppercase' : ''\)}>\{delivery\.status \|\| durumEtiketi\(displayStatus, !!owner\)\}<\/b>/, 'the status colour is an existing pair')
  assert.match(source, /<div className="flex flex-wrap items-center gap-x-2 gap-y-1">\s*<strong className="min-w-0 flex-1 break-words">/, 'the name yields, the row is aligned')
  assert.ok(source.includes('className="shrink-0 self-center underline min-h-11 lg:min-h-12 min-w-11" onClick={() => setDetailId(a.id)}>Detay</button>'), 'Detay keeps its place with a long name')
  assert.match(source, /<summary className="-my-2.5 flex min-h-11 lg:min-h-12 w-full cursor-pointer items-center font-semibold">Personel · /, 'the personnel summary is a 44 px target without extra card space (48 px from lg)')
})
test('the customer date lines of the appointment card: a filled star opens the first date in the tone of the status, an "Alternatif" chip without a number each next one (CarWashMyAppointments 4167-4174, 7455-7462)', () => {
  const source = read(path.join(APP, '(panel)', 'profilim', 'randevular', 'AppointmentList.tsx'))
  const helper = source.slice(source.indexOf('const choiceLine ='), source.indexOf('const actions ='))
  // 4172-4174 with getStatusTone 3049-3052: the star takes the tone of its status (choiceStarTone: "Beklemede" #E88D2A, "Tarih Belirlendi" #3B82F6), set inline.
  assert.match(helper, /\{several && i === 0 && <IonStar aria-hidden="true" className="size-3\.5 shrink-0" style=\{\{ color: choiceStarTone\(s\) \}\}\/>/, 'the first date carries a filled star in the tone of its status before its word, silent for a reader')
  assert.doesNotMatch(helper, /text-brand-500/, 'the brand gold is gone from the star')
  assert.match(source, /import \{[^}]*\bchoiceStarTone\b[^}]*\} from '@\/lib\/appointmentRules'/, 'the tone comes from appointmentRules')
  assert.match(helper, /\{several && i > 0 && <span className="rounded bg-th-overlay\/10 px-1\.5 text-xs lg:text-sm font-bold text-th-fg-sub">Alternatif<\/span>}/, 'each next date an "Alternatif" chip without a number')
  assert.match(helper, /\{i === 0 && \(several \? <span className="sr-only">Tercihiniz · <\/span> : 'Tercihiniz · '\)\}\{slotLabel\(slot\)\}/, 'the first word stays for a reader; with one date it stays visible')
  assert.equal(helper.split('<IonStar').length - 1, 1, 'one star in the helper, on the first date only')
  assert.match(source, /import \{[^}]*\bIonStar\b[^}]*\} from '@\/components\/icons\/mobil'/, 'IonStar comes from the mobile set')
})

test('tab icons on the yellow ground (phone bar, desktop rail): the app\'s own filled icons, one dark colour', () => {
  const tabs = read(srcPath('src/lib/panelTabs.ts'))
  const tabIcons = read(srcPath('src/components/panel/TabIcons.tsx'))
  assert.doesNotMatch(read(srcPath('src/app/globals.css')), /icon-solid-yellow/, 'no recolouring of the two-tone icons: their big shape is the pale accent layer, which came out white on yellow')
  assert.match(tabs, /import \{ Home, LayoutGrid, CalendarDays, Tag, User, Wallet, Store \} from '@\/components\/panel\/TabIcons'/, 'the tab icons come from the solid set')
  // The app's own tab icons (app/(tabs)/_layout.tsx ICON_MAP, ISLETME_ICON_MAP): Ionicons filled shapes, drawn in one colour.
  assert.match(tabIcons, /export \{\n  IonHome as Home, IonCalendar as CalendarDays, IonPricetag as Tag, IonPerson as User,\n  IonGrid as LayoutGrid, IonWallet as Wallet, IonStorefront as Store,\n\} from '@\/components\/icons\/mobil'/, 'the seven tab icons are the app\'s Ionicons')
  assert.doesNotMatch(tabIcons, /icon-accent|opacity|fillOpacity/, 'one colour, no second tone')
  assert.match(read(srcPath('src/components/layout/MobileTabs.tsx')), /<Icon size=\{26\} color="#5A5A5A" \/>/, 'the phone bar icons: one dark colour')
  assert.match(read(srcPath('src/components/panel/PanelRail.tsx')), /const ACTIVE_ICON = '#5A5A5A'\nconst INACTIVE_ICON = '#5A5A5A'/, 'the rail: both dark, selected or not')
  assert.match(read(srcPath('src/components/panel/PanelRail.tsx')), /<tab\.Icon size=\{20\} color=\{selected \? ACTIVE_ICON : INACTIVE_ICON\} \/>/, 'the rail takes the same icons')
})

test('2027-01-01, the user\'s colour rule (sarılar #FBC300, koyular #5A5A5A; "gradyanı kaldır"): the panel frame wears one flat brand yellow', () => {
  const frame = {
    'PanelHeader.tsx': 'src/components/panel/PanelHeader.tsx',
    'PanelRail.tsx': 'src/components/panel/PanelRail.tsx',
    'PanelNav.tsx': 'src/components/panel/PanelNav.tsx',
    'MobileTabs.tsx': 'src/components/layout/MobileTabs.tsx',
    'phoneBar.ts': 'src/components/panel/phoneBar.ts',
  }
  for (const [name, file] of Object.entries(frame)) {
    const source = read(srcPath(file))
    assert.doesNotMatch(source, /bg-gradient|from-\[#FF|to-\[#FF/, name + ': no gradient on the frame')
    assert.match(source, /bg-\[#FBC300\]/, name + ': the flat brand yellow is written out')
  }
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  assert.equal((tabs.match(/bg-\[#FBC300\]/g) || []).length, 3, 'the phone bar: both sides and the strip under the notch, all one yellow')
  assert.doesNotMatch(tabs, /flat=\{|flat \?|flat = false/, 'nothing differs between the panel bar and the public bar any more')
  // "birleşim noktaları gözükmesin" (2027-01-01), measured before the fix: the rail's shadow darkened the top bar's yellow at
  // x 80-91 (251,195,0 -> 241,187,0). Now the rail stands under the header ground (z-[39] under z-40), so its shadow begins
  // below the top bar, and the ground's own shadow is clipped at its left edge, so it never spills on the rail.
  const rail = read(srcPath('src/components/panel/PanelRail.tsx'))
  const header = read(srcPath('src/components/panel/PanelHeader.tsx'))
  assert.match(rail, /RAIL_WIDTH, 'bg-\[#FBC300\] z-\[39\]'\)\} \/>/, 'the rail\'s fallback stands under the header ground')
  assert.match(rail, /hidden lg:flex fixed top-0 left-0 bottom-0 z-\[39\] flex-col items-center py-4 bg-\[#FBC300\] shadow-lg/, 'the rail stands under the header ground (z-40) with the flat yellow and its shadow')
  assert.equal((rail.match(/className=\{cn\([^)]*z-40/g) || []).length, 0, 'the rail no longer shares the ground\'s layer: the later one would paint its shadow on the top bar')
  assert.doesNotMatch(rail, /bg-gradient/, 'the rail fallback wears the same flat yellow')
})
