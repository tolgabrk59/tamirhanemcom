const { appPath } = require('./_paths.cjs')
// Unit checks for the wash entry after decision D1: the wash home mounts without any flag gate, the Home tab
// always leads to /oto-yikama for customers, the Fırsatlar page (campaign list), its wash discounts page
// (/firsatlar/indirimler) and the campaign detail fetch and link everything wash whatever the shared flags say.
// The campaign feed follows the stored business type alone, like mobile serviceTypeStore.selectedType.
// The flag gate itself lives on /hizmet-sec alone (scripts/wash-gate-booking.test.cjs).
// Run: node --test scripts/wash-entry.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
// Sources are read with LF line endings so multi-line patterns match in CRLF and LF files alike.
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const ts = require('typescript')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')

const page = read(appPath('oto-yikama/page.tsx'))
const tabs = read('src/components/layout/MobileTabs.tsx')
// P05: the tab items (and homeTarget) live in src/lib/panelTabs.ts; MobileTabs re-exports homeTarget.
const panelTabs = read('src/lib/panelTabs.ts')
const offers = read(appPath('firsatlar/page.tsx'))
const discountsPage = read(appPath('firsatlar/indirimler/page.tsx'))
const discounts = read(appPath('firsatlar/AllDiscounts.tsx'))
const list = read(appPath('firsatlar/CampaignList.tsx'))
const detailPage = read(appPath('firsatlar/kampanya/[id]/page.tsx'))
const detail = read(appPath('servis-ara/[id]/page.tsx'))
const rulesSource = read('src/lib/campaignRules.ts')
const lib = {}
new Function('exports', ts.transpileModule(read('src/lib/serviceMode.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(lib)
const rules = {}
new Function('exports', ts.transpileModule(read('src/lib/campaignRules.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(rules)
const evalTS = (body, args) => new Function(ts.transpileModule('function __f(' + args.join(',') + '){' + body + '}', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText + ';return __f')()
// D1: no surface outside /hizmet-sec reads the wash flag. A `washOpen` binding or the old shared-rule import
// in any of these files is a regression of the gate.
const washFlagFree = (name, source) => {
  assert.ok(!/\bwashOpen\b/.test(source), name + ': no washOpen binding')
  assert.ok(!/\bneedsWashOpen\b/.test(source), name + ': the needsWashOpen rule is not imported')
}
const src = panelTabs.match(/export function homeTarget\([\s\S]*?\n\}\n/)
assert.ok(src, 'homeTarget is a module-level function')
const homeTarget = new Function('exports', ts.transpileModule(src[0], {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText + '; return homeTarget')({})

test('Home tab: customers always land on the wash home, whatever the flags say; the owner gets the panel', () => {
  assert.equal(src[0].match(/^export function homeTarget\(([^)]*)\)/)[1], 'owner: boolean', 'the flags are not even a parameter')
  for (const enabled of [undefined, null, [], ['car_wash'], ['industrial'], lib.enabledModes(null), lib.serviceModes])
    assert.equal(homeTarget(false, enabled), '/oto-yikama', 'customer → /oto-yikama, flags ' + JSON.stringify(enabled))
  for (const enabled of [undefined, [], lib.enabledModes(['car_wash'])]) assert.equal(homeTarget(true, enabled), '/isletmem', 'owner → /isletmem')
})

test('wash page: no flag gate; the home mounts after the account check, business redirect and account error are kept', () => {
  assert.ok(!page.includes('useServiceMode'), 'the wash home never reads the shared flags')
  washFlagFree('oto-yikama', page)
  assert.ok(!page.includes('WashClosed'), 'the closed state is gone')
  assert.ok(!/enabled\.includes\('car_wash'\)|enabled===undefined/.test(page), 'no flag condition is left in the mount check')
  const loading = page.indexOf('if (checking || signedIn===null || business)')
  const mount = page.indexOf('return <WashHome key={account?.id ?? \'guest\'}')
  assert.ok(loading > 0 && mount > loading, 'loading → mount, in this order, with nothing in between')
  const first = page.indexOf('function OtoYikamaPage()')
  assert.equal(page.indexOf('<WashHome', first), page.indexOf('<', mount), 'WashHome is rendered nowhere before the loading check')
  assert.ok(page.includes("if(business) router.replace('/isletmem')"), 'business redirect kept')
  assert.ok(page.includes('if (error) return <div className="section-container py-12" role="alert">'), 'account error branch kept')
  assert.ok(page.includes('role="status"'), 'the loading state is announced')
  assert.ok(page.includes('<Link className="inline-flex min-h-11 items-center rounded-xl px-4 text-[13px] font-medium text-th-fg-muted hover:text-th-fg lg:border lg:border-th-border/25 lg:text-sm lg:font-semibold lg:text-th-fg" href="/hizmet-sec">Hizmet seç</Link>'),
    'the wash home links to /hizmet-sec as the one gated entry, without redirecting there')
  const linkAt = page.indexOf('href="/hizmet-sec">Hizmet seç')
  assert.ok(!page.slice(page.lastIndexOf('<Link ', linkAt), linkAt).includes('underline'), 'phone: the small link is plain, no underline')
  // Madde 3: below lg the field is the whole row under the header and the link is small (the app has no "Hizmet seç" button).
  assert.ok(page.includes('<div className="w-full min-w-0 lg:flex-1 lg:basis-60">') && page.includes('<div className="hidden lg:contents">'),
    'phone: the search alone in its row; from lg the buttons sit beside it as before')
  // Q1 (Pano layout): the appointment band opens the page under the header; on the phone the box, the band and the search section each add
  // 16px and the box takes its own back, so the field is 16px from the screen edge.
  assert.ok(page.includes('<PanelPage variant="grid" className="relative pt-3 md:pt-5 lg:pt-6">') && !page.includes('h-[26px] bg-mobile-brand'),
    'phone: no strip under the header, the band stands 12px below it; from lg the page keeps its 24px top padding')
  assert.ok(page.includes('<section className="section-container mb-6 relative z-20">'), 'the search section carries the section padding, as the band does')
  const gate = page.match(/function OtoYikamaPage\(\) \{[\s\S]*?\n\}\n/)[0]
  assert.ok(!/api\(/.test(gate), 'the mount check fetches nothing')
})

test('garbage flags still resolve to wash-only in the shared hook; the wash entry never consults them', () => {
  for (const garbage of [null, 'x', undefined, {}]) {
    const modes = lib.enabledModes(garbage)
    assert.ok(modes.includes('car_wash'), String(garbage))
    assert.equal(homeTarget(false, modes), '/oto-yikama')
  }
  assert.equal(homeTarget(false, lib.enabledModes(['car_wash'])), '/oto-yikama', 'wash off in the flags: the Home tab still opens the wash home')
})

test('MobileTabs: the Home tab is derived from the account only; the public bar is lg:hidden everywhere (rail on desktop)', () => {
  assert.ok(!tabs.includes('useServiceMode'), 'the tab bar never reads the shared flags')
  washFlagFree('MobileTabs', tabs)
  assert.ok(tabs.includes("export { homeTarget }"), 'MobileTabs keeps exporting homeTarget')
  assert.ok(tabs.includes("panelTabs(owner ? 'owner' : 'customer')"), 'the items come from panelTabs')
  assert.ok(panelTabs.includes("url: homeTarget(false)") && panelTabs.includes("url: homeTarget(true)"), 'Home url is derived from the owner flag alone')
  assert.ok(!panelTabs.includes("url: owner ? '/isletmem' : '/oto-yikama'"), 'the url is not hardcoded')
  assert.ok(!/url: homeTarget\(owner, /.test(panelTabs), 'no flag argument is passed')
  // 2026-12-31: both bars share one class (the panel look); the panel's own rule, the tab roots, stays in isTabBarPath.
  assert.ok(/className="lg:hidden fixed bottom-0 inset-x-0 z-40 "/.test(tabs), 'no route regex: hidden from lg; below lg the panel bar is drawn on the tab roots only (isTabBarPath in panelTabs.ts), so not on /hizmet-sec')
  assert.ok(!tabs.includes('(oto-yikama|hizmet-sec|servis-ara|'), 'the desktop route regex is gone')
  assert.ok(panelTabs.includes("path === tab.url"), 'selection follows the derived url')
})

// Runs every useEffect of a page component with the given names in scope and returns the router.replace targets.
const redirects = (source, scope) => {
  const targets = []
  const router = { replace: url => targets.push(url) }
  const effects = [...source.matchAll(/useEffect\(\(\) => \{\n([\s\S]*?)\n  \}, \[([^\]]*)\]\)/g)]
  assert.ok(effects.length > 0, 'the page has effects')
  for (const [, body] of effects) evalTS(body, ['router', ...Object.keys(scope)])(router, ...Object.values(scope))
  return targets
}

test('firsatlar page: like mobile Campaigns only title, guest banner and campaign list; no service flags', () => {
  for (const [name, source] of [['firsatlar', offers], ['indirimler', discountsPage], ['AllDiscounts', discounts], ['CampaignList', list], ['campaign detail', detailPage], ['service detail', detail]]) washFlagFree(name, source)
  assert.ok(offers.includes('const type = useStoredServiceType(accountId)'), 'the stored type, under the account key')
  for (const [name, source] of [['firsatlar', offers], ['indirimler', discountsPage], ['AllDiscounts', discounts], ['CampaignList', list], ['campaign detail', detailPage]])
    assert.ok(!source.includes('useServiceMode('), name + ': no flag request')
  assert.ok(offers.includes('<CampaignList type={type}/>'), 'the campaign list takes the type only')
  assert.match(offers, /<PanelPage variant="list" className="space-y-4" title="Tamirhanem Fırsatları" subtitle="Kaçırılmayacak Kampanyalar">/)
  assert.ok(!/<h[12]/.test(offers) && !/<h[12]/.test(list), 'the page title is the only heading')
  assert.ok(list.includes('aria-label="Tamirhanem Fırsatları"'), 'the feed keeps its region name')
  // P14-02, P14-03: none of these are on the mobile screen.
  for (const gone of ['useWashRewards', 'giftCount', 'hediye', 'Müdavim', 'service-discounts/active', 'Genel indirimler', 'AllDiscounts', 'ResizeObserver'])
    assert.ok(!offers.includes(gone), 'no ' + gone + ' on /firsatlar')
  assert.equal((offers.match(/<GuestBanner/g) || []).length, 1, 'one guest banner')
  assert.ok(offers.indexOf('{guest && <GuestBanner') < offers.indexOf('<CampaignList type'), 'guests only, above the chips')
  assert.ok(offers.includes('guest={!account}'), 'a guest is a visitor without an account')
})

test('firsatlar page: the old hash opens the wash discounts, an owner goes to Kazanç; both replace the history entry', () => {
  assert.deepEqual(redirects(offers, { location: { hash: '#tum-indirimler' }, owner: false }), ['/firsatlar/indirimler'])
  assert.deepEqual(redirects(offers, { location: { hash: '' }, owner: false }), [], 'a plain visit stays')
  assert.deepEqual(redirects(offers, { location: { hash: '#x' }, owner: false }), [], 'another hash stays')
  assert.deepEqual(redirects(offers, { location: { hash: '' }, owner: true }), ['/isletmem/kazanc'])
  assert.ok(!offers.includes('router.push'), 'Back never returns to a redirecting address')
  assert.ok(offers.includes('const owner = !!account?.service'), 'an owner is an account with a business')
  const blank = offers.indexOf('if (owner) return null')
  assert.ok(blank > 0 && blank < offers.indexOf('return <CustomerOffers'), 'the owner sees no customer list meanwhile')
})

test('indirimler page: title, back and refresh around AllDiscounts; no flags and no guard; rewards for customers only', () => {
  assert.match(discountsPage, /<PanelPage variant="list" back title="İndirimli Yıkamalar" subtitle="Kampanyalı oto yıkamalar" actions=\{/)
  assert.ok(discountsPage.includes('aria-label="Yenile"'), 'the refresh button is in the header')
  assert.ok(discountsPage.includes('<AllDiscounts signedIn={signedIn} ctx={ctx} revision={revision} retry={refresh}/>'))
  assert.ok(!/enabled/.test(discountsPage) && !/enabled/.test(discounts), 'no `enabled` prop or pending shell')
  assert.ok(discountsPage.includes("useWashRewards(customerId, 'platform-loyalty/my-status')"))
  assert.ok(discountsPage.includes('const customerId = account && !account.service ? account.id : undefined'), 'no reward request for a guest or an owner')
  assert.ok(!/Require(Account|Business)/.test(discountsPage), 'open to guests')
  assert.ok(!/<h1/.test(discounts), 'the page title is the only h1')
})

test('AllDiscounts: the wash business list is fetched on mount and on refresh, whatever the flags', () => {
  const effect = discounts.match(/useEffect\(\(\) => \{\n(    const controller = new AbortController\(\)[\s\S]*?)\n  \}, \[signedIn,revision\]\)/)
  assert.ok(effect, 'the wash-services read reruns on the session and the refresh button only')
  assert.ok(effect[1].includes("api('/api/campaigns/wash-services'"), 'the read is the wash-services one')
  const calls = []
  let controller
  class Tracked extends AbortController { constructor() { super(); controller = this } }
  const cleanup = evalTS(effect[1],
    ['AbortController', 'token', 'api', 'setLoading', 'setServices', 'setError', 'mapDiscountedService', 'DISCOUNT_EMPTY'])(
    Tracked, () => '', (...args) => { calls.push(args[0]); return new Promise(() => {}) }, () => {}, () => {}, () => {},
    rules.mapDiscountedService, rules.DISCOUNT_EMPTY)
  cleanup()
  assert.equal(controller.signal.aborted, true, 'the cleanup aborts the request')
  assert.deepEqual(calls, ['/api/campaigns/wash-services'], 'one request, no flag input')
  assert.equal((discounts.match(/\n  return \(\n/g) || []).length, 1, 'one render: no closed or pending branch')
  assert.ok(discounts.includes('aria-label="Tüm İndirimler"'), 'the region name is kept')
  assert.ok(discounts.includes("href={'/servis-ara/'+s.id}") && discounts.includes('{detail && <DiscountPanel'), 'the business links and the per-business sheet exist')
  assert.match(discounts, /aria-label="Sıralama" title="Sıralama" aria-haspopup="dialog"[\s\S]{0,200}lg:hidden/, 'the funnel button opens the sort choice below lg')
  assert.match(discounts, /<label className="hidden [^"]*lg:flex">[\s\S]{0,80}<select\s+id="campaign-sort"/, 'the select is the control from lg')
  assert.match(discounts, /\{DISCOUNT_EMPTY\.errorTitle\}[\s\S]{0,200}onClick=\{retry\}>Tekrar dene</, 'a failed read has a title and a retry')
})

test('firsatlar page: the feed type is the stored choice; no flag request, no choice is "all", insurance is "all"', async () => {
  const render = async (saved, { id = 5, blocked = false } = {}) => {
    const seen = [], store = { value: saved }, listeners = {}
    const page = createRenderer({
      stubs: {
        'next/navigation': { useRouter: () => router }, 'next/link': { default: 'a' },
        '@/lib/mobil': { panel: '', mobileButton: '', field: '', token: () => '', useAccount: () => ({ account: id ? { id } : null }), api: () => { throw Error('no flag request') } },
        '@/components/panel/PanelPage': { default: ({ children }) => children },
        [appPath('oto-yikama/HomeCards.tsx')]: {}, '../oto-yikama/HomeCards': { GuestBanner: () => null },
        './CampaignList': { default: ({ type }) => { seen.push(type); return null } },
      },
      globals: {
        location: { hash: '' },
        localStorage: { getItem: key => { if (blocked) throw Error('blocked'); return key === 'th-service-type-' + id ? store.value : null } },
        window: { addEventListener: (name, fn) => { listeners[name] = fn }, removeEventListener: name => { delete listeners[name] } },
      },
    })
    const router = { replace() {} }
    page.set(jsx.jsx(page.load(appPath('firsatlar/page.tsx')).default, {}))
    await page.settle()
    return { seen, store, listeners, page }
  }
  for (const [saved, type] of [[null, 'all'], ['industrial', 'industrial'], ['car_wash', 'car_wash'], ['roadside', 'roadside'], ['insurance', 'all'], ['all', 'all'], ['bozuk', 'all']]) {
    const { seen } = await render(saved)
    assert.deepEqual([...new Set(seen)], [undefined, type], 'nothing until storage is read, then ' + saved)
  }
  assert.equal((await render('industrial', { id: 0 })).seen.at(-1), 'industrial', 'a guest has its own key')
  assert.equal((await render('industrial', { blocked: true })).seen.at(-1), 'all', 'blocked storage is no choice')
  const view = await render('industrial')
  view.store.value = 'car_wash'
  view.listeners.storage({ key: 'baska' })
  await view.page.settle()
  assert.equal(view.seen.at(-1), 'industrial')
  view.listeners.storage({ key: 'th-service-type-5' })
  await view.page.settle()
  assert.equal(view.seen.at(-1), 'car_wash', 'a choice in another tab is followed')
})

test('CampaignList: no feed until the type is read; the feed lists every campaign of its type', () => {
  assert.ok(list.includes('CampaignList({type}:{type:ServiceMode|undefined})'), 'takes the type only')
  assert.ok(!/\benabled\b/.test(list) && !list.includes('açık hizmet yok'), 'no flag prop and no closed state')
  const pending = list.indexOf('if (!type) return <Loader label=')
  const feed = list.indexOf('return <CampaignFeed key={type} type={type}/>')
  assert.ok(pending > 0 && feed > pending, 'pending, then the feed')
  const feedStart = list.indexOf('function CampaignFeed(')
  assert.ok(feedStart > feed && list.indexOf('useCampaigns(') > feedStart, 'no campaign request is mounted before the gates')
  assert.ok(list.includes("useCampaigns('/api/campaigns?tip='+type)"), 'the feed still asks for its own type')
  assert.ok(!/\bwashOpen=\{/.test(list), 'the feed gets no wash flag prop')
  // (?<!-): the phone chip row's "overflow-visible" class is not a gated list.
  assert.ok(!/(?<!-)\bvisible\b/.test(list), 'no gated list exists')
  const shownExpr = list.match(/const shown = ([^\n]+)/)[1]
  const shown = (campaigns, chip) => evalTS('return ' + shownExpr, ['campaigns', 'chip', 'sortCampaigns'])(campaigns, chip, rules.sortCampaigns)
  const washShop = { id: 9, name: 'Deniz Oto', categories: [3142] }
  const mixed = { id: 12, name: 'Karma Usta', categories: [10, 3142] }
  const entries = [
    { id: 15, title: 'Kis bakimi', service: washShop, service_type_filter: 'all' }, // wash-only business, 'all' filter
    { id: 17, title: 'Genel firsat', service: null, service_type_filter: 'all' },
    { id: 22, title: 'Baska servis', service: { id: 7 }, service_type_filter: 'car_wash' },
    { id: 23, title: 'Sanayi firsati', service: { id: 11, categories: [10] }, service_type_filter: 'industrial' },
    { id: 24, title: 'Yag degisimi %20', service: mixed, service_type_filter: 'industrial', discount_percentage: 20 },
    { id: 25, title: 'Yikama ozel', service: washShop, service_type_filter: null }, // no filter, wash business
    { id: 26, title: 'No filter mixed', service: mixed },
    { id: 27, title: 'Platform', service: null, services: [mixed, { id: 3, categories: [20] }], service_type_filter: 'all' },
  ]
  assert.deepEqual(shown(entries, 'all').map(c => c.id), [15, 17, 22, 23, 24, 25, 26, 27],
    'every row is listed: wash-only "all", car_wash-filtered and filterless wash rows included')
  assert.deepEqual(shown(entries, 'highest_discount').map(c => c.id)[0], 24, 'the chips still sort the same list')
  assert.deepEqual(shown([], 'all'), [], 'nothing loaded stays empty')
  assert.ok(list.includes('sortCampaigns(campaigns, chip)'), 'the chips sort the raw list')
  assert.ok(list.includes('!campaigns.length ? CAMPAIGN_EMPTY.none'), 'the empty state follows the loaded list')
  assert.match(list, /\{DISCOUNT_EMPTY\.errorTitle\}[\s\S]{0,200}onClick=\{refresh\}>Tekrar dene</, 'a failed read is not shown as an empty list')
  // Mobile Campaigns.tsx:364-369; "newest" is a clock here, not sparkles.
  // 2026-12-28 (p23): the chips draw the app's own icon family (grid / flame / pricetag / sparkles, SCREEN-STATUS E07 :160).
  assert.ok(list.includes('{ all: IonGridOutline, ending_soon: IonFlameOutline, highest_discount: IonPricetagOutline, newest: IonSparklesOutline }'), 'the chip icons')
})

test('campaignRules: needsWashOpen is not exported any more; isCarWashCampaign and the car_wash list are untouched', () => {
  const mixed = { id: 12, categories: [10, 3142] }
  const base = { id: 1, service: null, services: [] }
  assert.equal(rules.needsWashOpen, undefined, 'the wash gate rule is gone from the module')
  assert.ok(!rulesSource.includes('needsWashOpen') && !rulesSource.includes('isWashOnly'), 'and from the source: no surface can import it again')
  assert.equal(rules.isCarWashCampaign({ ...base, service_type_filter: 'industrial', service: mixed }), true, 'the broad rule still reads the category alone')
  assert.equal(rules.isCarWashCampaign({ ...base, service_type_filter: 'all', service: mixed }), true)
  assert.equal(rules.isCarWashCampaign({ ...base, service_type_filter: 'car_wash', service: null }), true, 'the filter alone names a wash campaign')
  assert.equal(rules.isCarWashCampaign({ ...base, service_type_filter: 'industrial', service: { id: 3, categories: [10] } }), false, 'no wash category and no wash filter: not a wash campaign')
  assert.equal(rules.isCarWashCampaign({ ...base, service_type_filter: null, services: [{ id: 2, categories: [3142] }] }), true, 'a related wash business names it too')
  const now = Date.now()
  const active = (id, extra) => ({ ...base, id, service: mixed, ...extra })
  assert.deepEqual(rules.visibleCampaigns([active(1, { service_type_filter: 'industrial' }), active(2, { service_type_filter: 'all' }), active(3, {})], 'car_wash', now).map(c => c.id),
    [1, 2, 3], 'tip=car_wash still lists every wash-category campaign')
  assert.deepEqual(rules.visibleCampaigns([active(1, { service_type_filter: 'industrial' }), active(2, { service_type_filter: 'all' })], 'all', now).map(c => c.id), [1, 2])
  assert.ok(rulesSource.includes("export const isCarWashCampaign = (c: PlatformCampaign) =>\n  c.service_type_filter === 'car_wash' || hasWashCategory(c.service) || (c.services || []).some(hasWashCategory)\n"),
    'isCarWashCampaign is the same text as before')
  assert.ok(rulesSource.includes('active.filter(isCarWashCampaign)'), 'the car_wash list still uses it')
})

test('campaign detail: no flags, no closed notice — a wash campaign renders like any other once loaded; the error gate and the CTA are unchanged', () => {
  assert.ok(!detailPage.includes('useServiceMode'), 'the campaign detail never reads the shared flags')
  washFlagFree('campaign detail', detailPage)
  assert.ok(!detailPage.includes('açık değil'), 'the closed notice is gone')
  const body = detailPage.slice(detailPage.indexOf('function CampaignView('))
  const firstReturn = body.search(/\n  if \(/)
  const hooks = [...body.matchAll(/\buse[A-Z]\w*\(/g)].map(match => match.index)
  assert.ok(firstReturn > 0 && hooks.length > 0 && hooks.every(index => index < firstReturn), 'every hook sits above the first early return')
  const errorGate = body.indexOf('if (error || (campaign && !isActiveCampaign(campaign,now)))')
  const loading = body.indexOf('if (!campaign) return <Loader label=')
  const content = body.indexOf('const image = mediaUrl(campaign.campaign_image)')
  assert.ok(errorGate > 0 && loading > errorGate && content > loading, 'error, then loading, then the content: nothing in between')
  assert.ok(body.slice(loading, content).includes('<Loader label="Kampanya yükleniyor..."'), 'the loading state is the shared spinner, announced by its role="status" (scripts/loader.test.cjs)')
  assert.ok(body.slice(loading, content).trim().endsWith('/>'), 'the loading branch is the only gate before the content')
  assert.ok(body.indexOf('<button className={btn + \' w-full\'} onClick={book}>') > content, 'the CTA lives after the gates')
  assert.ok(body.includes("api('/api/campaigns/' + id,"), 'the campaign itself is still read the same way')
  // P14-11, P14-12: one button element, fixed above the tab bar below lg and in the aside from lg.
  assert.equal((body.match(/onClick=\{book\}/g) || []).length, 1, 'one booking button in the source')
  assert.ok(body.includes('        {booking}\n') && body.includes(') : booking} title='), 'with a business and without one')
  // The fixed bar covers the end of the page below lg: the body makes the room (footer included), not the aside.
  // The bar reaches the screen edge and fills the tab bar's notch; the extra 1.5rem clears the raised centre button.
  assert.ok(body.includes("const booking = <>\n    <style>{'@media (max-width:1023.98px){body{padding-bottom:6rem}}'}</style>\n    <div className=\"fixed "), 'the room comes and goes with the bar')
  assert.ok(!/pb-24|lg:pb-0/.test(body), 'no padding in the aside')
  // The 65px of the tab bar is paid only where the bar is drawn (a tab root, below lg); on a sub page (/firsatlar/kampanya/5)
  // the box rests on the safe area. The body room above belongs to the fixed box, not to the tab bar: it stays.
  const bookingBox = body.match(/<div className="([^"]*)">\s*<button className=\{btn \+ ' w-full'\} onClick=\{book\}>/)[1].split(' ')
  for (const token of ['fixed', 'inset-x-0', 'bottom-0', 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]', 'max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]', 'lg:static', 'lg:p-0']) assert.ok(bookingBox.includes(token), token)
  assert.ok(!bookingBox.includes('pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))]'), 'no unconditional 65px room on a sub page')
  assert.ok(body.indexOf('const booking = <>') > loading, 'an invalid campaign has no booking button')
  const book = evalTS(body.match(/function book\(\) \{\n([\s\S]*?)\n  \}\n/)[1],
    ['campaign', 'service', 'isActiveCampaign', 'setNotice', 'setAlert', 'NO_SERVICE_ALERT', 'router', 'serviceBookingLink'])
  const press = (service, active) => {
    const log = []
    book({ id: 1 }, service, () => active, text => log.push(['notice', text]), alert => log.push(['alert', alert.title, alert.message]),
      rules.NO_SERVICE_ALERT, { push: url => log.push(['push', url]) }, ({ serviceId }) => '/randevu?serviceId=' + serviceId)
    return log
  }
  assert.deepEqual(press({ id: 9 }, true), [['push', '/randevu?serviceId=9']])
  assert.deepEqual(press(null, true), [['alert', 'Bilgi', 'Bu kampanyaya ait servis bilgisi bulunamadı.']])
  assert.deepEqual(press({ id: 9 }, false), [['notice', 'Kampanya süresi doldu.']])
  assert.ok(!/<h1/.test(detailPage) && (detailPage.match(/title="Kampanya Detayı" subtitle="Fırsatlar" back/g) || []).length === 2, 'the page title is the only h1, in both states')
  assert.ok(detailPage.includes('aria-label="Paylaş"'), 'the share icon button has a name')
  // The page's decision, both gates read from the source and applied in their order: the campaign alone decides.
  const errorExpr = body.match(/if \((error \|\| \(campaign && !isActiveCampaign\(campaign,now\)\))\)/)[1]
  const loadingExpr = body.match(/if \((!campaign)\) return/)[1]
  const state = (campaign, active = true) => evalTS('if (' + errorExpr + ') return "error"\nif (' + loadingExpr + ') return "loading"\nreturn "content"',
    ['campaign', 'error', 'now', 'isActiveCampaign'])(campaign, '', Date.now(), (c, n) => active && rules.isActiveCampaign(c, n))
  const washCampaign = { id: 22, service: { id: 7 }, service_type_filter: 'car_wash' }
  const mixed = { id: 24, service: { id: 12, categories: [10, 3142] }, service_type_filter: 'industrial' }
  const general = { id: 17, service: null, service_type_filter: 'all' }
  const washOnlyAll = { id: 15, service: { id: 9, categories: [3142] }, service_type_filter: 'all' }
  assert.deepEqual([null, washCampaign, mixed, general, washOnlyAll].map(c => state(c)),
    ['loading', 'content', 'content', 'content', 'content'],
    'a pending campaign keeps loading; car_wash, "all" on a wash-only business and every other campaign render alike')
  assert.equal(state(washCampaign, false), 'error', 'an expired campaign still fails closed')
})
