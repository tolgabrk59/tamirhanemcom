const { appPath } = require('./_paths.cjs')
// Unit checks for the wash gate on the booking page and the past appointments list, aligned with
// mobile (decision D1(a)): the shared service flag gates only /hizmet-sec (mobile
// ServiceTypeSelection). Every other wash surface behaves as open, with no "pending" state (mobile
// defaults car_wash to enabled). The /randevu wash reads (campaigns, pending summary, loyalty, wash
// counts, reward check, closures, wash status) run on `wash` = the wash type; the `hizmet` / `hediye` /
// campaign preselection applies once per URL whatever the flags say; a gift link is always a gift
// booking; a telafi entry never refuses on the flag; the "Yeniden Al" link of a past wash appointment
// always carries its wash keys. On /randevu the flags drive only the non-wash types (bookableModes).
// Run: node --test scripts/wash-gate-booking.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const ts = require('typescript')

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const page = read(appPath('randevu/page.tsx'))
const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
const detail = read(appPath('servis-ara/[id]/page.tsx'))
const transpile = (source, extra = {}) => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, ...extra },
}).outputText
const load = (file, resolve = require) => {
  const out = {}
  new Function('exports', 'require', transpile(read(file)))(out, resolve)
  return out
}
const lib = load('src/lib/serviceMode.ts')
const catalog = load('src/lib/washCatalog.ts')
const category = load('src/lib/serviceCategory.ts', name => name === '@/lib/serviceMode' ? lib : require(name))
const evalTS = (body, args) => new Function(ts.transpileModule('function __f(' + args.join(',') + '){' + body + '}', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText + ';return __f')()
// The preselection effect: its gate + once-per-URL guard as the page writes them, and the body that follows.
const PRESELECT_HEAD = 'if (rebook) return\n    const url = searchParams.toString()\n    if (preselectedUrl.current === url) return\n'
const PRESELECT_EFFECT = /useEffect\(\(\)=>\{\n    if \(rebook\) return\n    const url = searchParams\.toString\(\)\n    if \(preselectedUrl\.current === url\) return\n([\s\S]*?)\n  \},\[categories,categoriesLoading,searchParams,rebook,campaignParam,incoming\]\)/

// Flag states: unresolved, everything off, wash off (industrial first), wash only, everything on, outage fallback.
const PENDING = undefined
const OFF = lib.enabledModes(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'])
const CLOSED = lib.enabledModes(['car_wash'])
const WASH_ONLY = ['car_wash']
const OPEN = lib.enabledModes([])
const OUTAGE = lib.enabledModes(null)
const label = enabled => enabled === undefined ? 'pending' : JSON.stringify(enabled)
assert.equal(page.match(/const wash=([^\r\n]+)/)[1], "selectedCategoryType==='car_wash'", '`wash` is the wash type alone')
const wash = evalTS('return ' + page.match(/const wash=([^\r\n]+)/)[1], ['selectedCategoryType'])
const typeAllowedExpr = evalTS('return ' + page.match(/const typeAllowed = ([^\r\n]+)/)[1], ['enabledModes', 'selectedCategoryType'])
const typeAllowedOf = (flags, type) => typeAllowedExpr(lib.bookableModes(flags), type)
// The effect that replaces a closed type once the flags are in.
const FLAG_GUARD = 'if (!typeFlags || (enabledModes as string[]).includes(selectedCategoryType)) return\n'
const FLAG_EFFECT = /useEffect\(\(\) => \{\n    if \(!typeFlags \|\| \(enabledModes as string\[\]\)\.includes\(selectedCategoryType\)\) return\n([\s\S]*?)\n  \}, \[typeFlags\]\)/
// `wash` for a selected type, derived exactly as the page derives it (no flag input).
const washFor = (type = 'car_wash') => wash(type)

// The effect that contains `anchor`: its body and its dependency list.
function effectAt(source, anchor) {
  const at = source.indexOf(anchor)
  assert.ok(at > 0, 'anchor found: ' + anchor)
  const start = source.lastIndexOf('useEffect(', at)
  const open = source.indexOf('{', start)
  const end = source.indexOf('\n  }, [', at)
  assert.ok(start > 0 && open > start && end > at, 'the anchor sits inside an effect: ' + anchor)
  return { body: source.slice(open + 1, end), deps: source.slice(end + '\n  }, ['.length, source.indexOf(']', end)).split(',').map(dep => dep.trim()) }
}
// Runs an effect body with every setter recorded (or replaced by the `live` functions), `api` stubbed to a
// never-settling promise and every other free variable taken from `values`.
function runEffect(body, values = {}, names = [], live = {}) {
  const calls = [], setters = {}
  const all = ['api', 'setPendingStats', 'setEligible', 'setNoRewards', 'setServiceStats', 'setRewardCheck', 'setServiceFlags', 'setWashStatus',
    'setClosures', 'updateOffers', 'setOffersLoaded', 'setSelectedCategoryType', 'setSelectedCategories', 'choose', 'warnSelection',
    'setServices', 'setSelectedService', 'setServicesLoading', 'setSearchFailed',
    'readSignal', 'jwt', 'wash', 'washOpen', 'flagsPending', 'campaignsAllowed', 'campaignParam', 'hediye', 'selectedService', 'incoming', 'rewardKey',
    'rebook', 'categories', 'categoriesLoading', 'searchParams', 'keyOf', 'CATEGORY_TYPE_KEY', 'SERVICE_LABELS', 'conflictsWithSelection',
    'pendingSummary', 'ornekIsletmeMi', 'isClosureList', 'preselectedUrl',
    'typeAllowed', 'fixedRight', 'originService', 'giftFilter', 'signedIn', 'city', 'district', 'vehicleBodyType', 'wantedService', 'manualBusiness', 'searchAttempt',
    'selectedCategorySlugs', 'selectedCategoryType', 'selectedCategories', 'enabledModes', 'categoryMatchesType', ...names]
  const args = all.map(name => {
    if (live[name]) return live[name]
    if (name === 'api') return (...call) => { calls.push(call[0]); return new Promise(() => {}, () => {}) }
    if (name.startsWith('set') || ['updateOffers', 'choose', 'warnSelection'].includes(name)) return (...call) => { (setters[name] ??= []).push(call.length === 1 ? call[0] : call) }
    return values[name]
  })
  const cleanup = evalTS(body, all)(...args)
  return { calls, setters, cleanup }
}
// Compiles a render block (JSX → h()) into a function of the given free variables.
const compileJSX = (block, args) => new Function(transpile('function __f(' + args.join(',') + '){' + block + '}',
  { jsx: ts.JsxEmit.React, jsxFactory: 'h' }) + ';return __f')()
const h = (type, props, ...children) => ({ type, props, children })
const textOf = node => typeof node === 'string' || typeof node === 'number' ? String(node)
  : Array.isArray(node) ? node.map(textOf).join('') : node && typeof node.type === 'function' ? textOf(node.type(node.props)) : node && node.children ? textOf(node.children) : ''
const element = (node, type) => (Array.isArray(node) ? node : [node]).flat(Infinity).filter(child => child && typeof child === 'object' && child.type === type)[0]
// The shared spinner rendered for real, with the same h(): its sr-only label is the text a block still announces.
const Loader = new Function('exports', 'h', transpile(read('src/components/shared/Loader.tsx'), { jsx: ts.JsxEmit.React, jsxFactory: 'h' }) + ';return exports.Loader')({}, h)

test('randevu: no wash flag gate; `wash` is the selected type; the flags drive only the non-wash types', () => {
  assert.ok(page.includes("import { useServiceMode } from '@/components/ServiceMode'"))
  assert.ok(page.includes('const { enabled: typeFlags } = useServiceMode(0)\n  const enabledModes = bookableModes(typeFlags)'), 'flags read through the shared hook')
  for (const gone of ['washOpen', 'washClosed', 'flagsPending', 'telafiClosed']) {
    assert.ok(!page.includes(gone), 'no ' + gone + ' gate on the booking page')
    assert.ok(!list.includes(gone), 'no ' + gone + ' gate on the appointments list')
  }
  assert.ok(!/washOpen|washClosed|flagsPending/.test(page), 'no flag-derived wash value is left in the page')
  assert.deepEqual(['car_wash', 'industrial', ''].map(wash), [true, false, false], 'a wash booking is the wash type')
  for (const enabled of [PENDING, [], CLOSED, ['industrial'], WASH_ONLY, OPEN, OUTAGE]) {
    assert.equal(typeAllowedOf(enabled, 'car_wash'), true, label(enabled) + ': wash is always allowed (D1)')
    assert.equal(typeAllowedOf(enabled, 'industrial'), !!enabled && enabled.includes('industrial'), label(enabled) + ': industrial follows its flag, closed while pending')
    assert.equal(typeAllowedOf(enabled, ''), false, label(enabled) + ': no type is never allowed')
  }
  // The initial type is still wash without a tip; the flag effect replaces a closed non-wash type by the first open one.
  assert.ok(page.includes("tipParam && tipParam !== 'all' ? tipParam : 'car_wash'"))
  const flagEffect = page.match(FLAG_EFFECT)
  assert.ok(flagEffect, 'the flag effect is keyed on the flags')
  const applyFlags = (enabled, type) => runEffect(FLAG_GUARD + flagEffect[1],
    { typeFlags: enabled, enabledModes: lib.bookableModes(enabled), selectedCategoryType: type }, ['typeFlags']).setters
  assert.deepEqual(applyFlags(PENDING, 'industrial'), {}, 'pending: a non-wash type waits, it is not replaced')
  assert.deepEqual(applyFlags(WASH_ONLY, 'industrial'), { setSelectedCategoryType: ['car_wash'], setSelectedCategories: [[]] }, 'industrial off → first open type, selection cleared')
  assert.deepEqual(applyFlags(CLOSED, 'industrial'), {}, 'industrial open: kept')
  assert.deepEqual(applyFlags(CLOSED, 'car_wash'), {}, 'wash off in the flags: the wash type is kept (D1)')
  assert.deepEqual(applyFlags(OUTAGE, 'car_wash'), {}, 'outage fallback keeps wash')
  assert.deepEqual(applyFlags(OPEN, 'car_wash'), {}, 'open keeps the wash type')
  assert.deepEqual(applyFlags([], 'car_wash'), {}, 'all off: the wash type is kept (D1)')
})

test('randevu: an unusable campaign link leads back to the wash discounts', () => {
  assert.ok(page.includes('href="/firsatlar/indirimler">Fırsatlara dön</Link>'))
})

test('randevu: wash campaigns are read on mount whatever the flags say (mobile never flag-gates them)', async () => {
  const effect = page.match(/useEffect\(\(\)=>\{\n    let live=true\n    setOffersLoaded\(false\)\n([\s\S]*?)\n  \},\[\]\)/)
  assert.ok(effect, 'the campaign read is a mount-only effect with no flag dependency')
  assert.ok(effect[1].includes("api('wash-home-campaigns/grouped')"), 'the read is the campaign one')
  assert.ok(effect[1].includes('return ()=>{live=false}'), 'an answer that lands after unmount is dropped')
  assert.equal((page.match(/wash-home-campaigns/g) || []).length, 1, 'the campaign list is requested from this one place')
  const body = 'setOffersLoaded(false)\n' + effect[1]
  const run = () => runEffect(body)
  const { calls, setters, cleanup } = run()
  assert.deepEqual(calls, ['wash-home-campaigns/grouped'], 'the list is read on mount')
  assert.deepEqual(setters.setOffersLoaded, [false], 'loading until the list answers')
  assert.equal(typeof cleanup, 'function')
  cleanup()
  // The answer lands unless the effect was dropped (unmount) first.
  const settle = async (drop) => {
    const setters = {}
    const record = name => value => { (setters[name] ??= []).push(value) }
    const cleanup = evalTS('let live=true\n' + body, ['updateOffers', 'setOffersLoaded', 'api'])(
      record('updateOffers'), record('setOffersLoaded'),
      () => Promise.resolve({ data: [{ campaigns: [{ id: 9 }] }, { campaigns: [{ id: 11 }, { id: 12 }] }] }))
    if (drop) cleanup()
    await new Promise(resolve => setImmediate(resolve))
    return setters
  }
  assert.deepEqual((await settle(false)).updateOffers, [[{ id: 9 }, { id: 11 }, { id: 12 }]], 'the grouped list is flattened into the offers')
  assert.deepEqual((await settle(false)).setOffersLoaded, [false, true])
  assert.deepEqual((await settle(true)).updateOffers, undefined, 'dropped: a late campaign list is not shown')
})

test('randevu: every wash read waits for `wash` (the wash type) and re-runs when it changes', () => {
  const reads = [
    ['pending summary', "setPendingStats(undefined)\n    if (!jwt || !wash) return", ['readSignal', 'jwt', 'wash'], ['/api/user/appointments']],
    ['loyalty', "setEligible(undefined)\n    setNoRewards(false)\n    if (!jwt || !wash || !campaignsAllowed || campaignParam !== null) return", ['readSignal', 'jwt', 'wash', 'campaignsAllowed', 'campaignParam', 'hediye'], ['platform-loyalty/eligible-services']],
    ['wash counts', "setServiceStats(undefined)\n    if (!jwt || !wash || !campaignsAllowed || hediye || campaignParam !== null) return", ['readSignal', 'jwt', 'wash', 'campaignsAllowed', 'hediye', 'campaignParam'], ['service-user-wash-counts/my-all-service-stats']],
    ['reward check', "setRewardCheck(undefined)\n    setServiceFlags(undefined)\n    if (!jwt || !wash || !selectedService || !campaignsAllowed || incoming) return", ['readSignal', 'jwt', 'wash', 'selectedService', 'campaignsAllowed', 'hediye', 'incoming', 'rewardKey'], ['platform-loyalty/my-status', 'services/12']],
    ['closures', "setClosures(null)\n    if (!selectedService || !jwt || !wash) return", ['readSignal', 'selectedService', 'jwt', 'wash'], ['saat-kapatmalari/servis/12']],
    ['wash status', "setWashStatus(undefined)\n    if (!jwt || !selectedService || !wash) return", ['readSignal', 'jwt', 'selectedService', 'wash'], ['service-user-wash-counts/my-status/12']],
  ]
  const state = { jwt: 'jwt', readSignal: undefined, campaignsAllowed: true, campaignParam: null, hediye: false, selectedService: '12', incoming: undefined, rewardKey: '12' }
  for (const [name, anchor, deps, expected] of reads) {
    const { body, deps: actual } = effectAt(page, anchor)
    for (const dep of deps) assert.ok(actual.includes(dep), name + ': the effect depends on ' + dep + ' (' + actual.join(',') + ')')
    assert.match(body.split('\n').filter(Boolean)[0], /^    set\w+\((undefined|null|false)\)/, name + ': the read resets its state first')
    for (const type of ['industrial', '']) {
      const { calls, setters } = runEffect(body, { ...state, wash: washFor(type) })
      assert.deepEqual(calls, [], name + ' ' + (type || 'no type') + ': no ' + expected.join(', ') + ' request')
      assert.equal((setters[Object.keys(setters)[0]] || []).length, 1, name + ': the stale state is cleared')
    }
    {
      const { calls, cleanup } = runEffect(body, { ...state, wash: washFor('car_wash') })
      assert.deepEqual(calls, expected, name + ': the read runs under the wash type')
      assert.equal(typeof cleanup, 'function')
      cleanup()
    }
  }
})

const cat = (id, name, category_type, slug) => ({ id, name, category_type, slug })
const CATEGORIES = [
  cat(3142, 'Dış Yıkama', null, 'dis-yikama'),
  cat(3143, 'İç Temizlik', null, 'ic-temizlik'),
  cat(3144, 'İç + Dış Yıkama', null, 'ic-dis-yikama'),
  cat(3145, 'Kapıda Yıkama', null, 'kapida-yikama'), // wash name without a price label
  cat(10, 'Motor Bakım', 'industrial', 'motor-bakim'),
]
test('randevu: hizmet / hediye / campaign links preselect their wash category whatever the flags say, once the categories answer', () => {
  const effect = page.match(PRESELECT_EFFECT)
  assert.ok(effect, 'the preselection is not gated on the flag and does not re-run on it')
  assert.ok(page.includes('const preselectedUrl = useRef<string | null>(null)'), 'the applied URL is remembered in a ref')
  const body = effect[1]
  assert.ok(body.includes("setSelectedCategoryType('car_wash')\n      const single = categories.find(c => keyOf(c.slug) === incoming?.single)"), 'the campaign branch sits behind the same gate')
  assert.ok(body.includes("const wanted=searchParams.get('hediye')==='1'?['dis_yikama']:(searchParams.get('hizmet')||'').split(',').filter(Boolean)"), 'the link keys are read as before')
  assert.ok(body.includes('!c || !Object.hasOwn(SERVICE_LABELS,wanted[i]) || conflictsWithSelection(wanted[i],wanted.slice(0,i))'), 'the label and conflict guards are kept')
  assert.equal((body.match(/preselectedUrl\.current = url/g) || []).length, 3, 'the URL is remembered exactly when something was applied (campaign with its offer, refused keys, applied keys)')
  const preselect = ({ categoriesLoading = false, params = {}, categories = CATEGORIES, incoming, rebook = 0, ref = { current: null } }) => {
    const hediye = !rebook && params.hediye === '1'
    const campaignParam = !rebook && !hediye ? params.campaign ?? null : null
    const url = new URLSearchParams(params).toString()
    const { setters } = runEffect(PRESELECT_HEAD + body, {
      rebook, categories, categoriesLoading, searchParams: { get: key => params[key] ?? null, toString: () => url }, campaignParam, incoming,
      keyOf: catalog.keyOf, CATEGORY_TYPE_KEY: item => category.classifyCategoryType(item.category_type, item.name, item.id),
      SERVICE_LABELS: catalog.SERVICE_LABELS, conflictsWithSelection: catalog.conflictsWithSelection,
      preselectedUrl: ref,
    })
    return {
      // setSelectedCategories is called with one array; every other setter here with one scalar.
      selected: setters.setSelectedCategories ?? [],
      typed: setters.setSelectedCategoryType ?? [],
      chosen: setters.choose ?? [],
      warned: (setters.warnSelection ?? []).filter(Boolean),
      applied: ref.current === url,
    }
  }
  const LINK = { serviceId: '12', hizmet: 'dis_yikama' }
  const links = [['hizmet', LINK], ['hediye', { hediye: '1' }], ['campaign', { campaign: '5' }], ['two keys', { hizmet: 'dis_yikama,ic_temizlik' }]]
  for (const [kind, params] of links) {
    const result = preselect({ params, categoriesLoading: true, ref: { current: 'another url' } })
    if (kind === 'campaign') {
      assert.deepEqual([result.typed, result.chosen], [['car_wash'], [5]], 'campaign (categories loading): the type and the campaign apply at once')
      assert.equal(result.applied, false, 'campaign: nothing remembered before the offer is known')
    } else {
      assert.deepEqual([result.selected, result.typed, result.chosen], [[], [], []], kind + ' (categories loading): nothing preselected yet')
      assert.equal(result.applied, false, kind + ': nothing is remembered, so the late categories answer still applies it')
    }
  }
  assert.deepEqual(preselect({ params: LINK }).selected, [['Dış Yıkama']], 'the link selects its service')
  assert.deepEqual(preselect({ params: LINK }).typed, ['car_wash'], 'the link opens on the wash type')
  assert.deepEqual(preselect({ params: { hediye: '1' } }).typed, ['car_wash'], 'the gift link opens on the wash type')
  assert.deepEqual(preselect({ params: { hediye: '1' } }).selected, [['Dış Yıkama']], 'the gift link selects the exterior wash')
  assert.deepEqual(preselect({ params: { hizmet: 'dis_yikama,ic_temizlik' } }).selected, [['Dış Yıkama', 'İç Temizlik']], 'several keys')
  const campaign = preselect({ params: { campaign: '5' }, incoming: { single: 'dis_yikama' } })
  assert.deepEqual([campaign.typed, campaign.chosen, campaign.selected], [['car_wash'], [5], [['Dış Yıkama']]], 'the campaign link opens on wash')
  const conflict = preselect({ params: { hizmet: 'dis_yikama,ic_dis_yikama' } })
  assert.deepEqual([conflict.selected, conflict.warned.length], [[[]], 1], 'conflicting keys clear the selection with a notice')
  const unlabeled = preselect({ params: { hizmet: 'kapida-yikama' } })
  assert.deepEqual([unlabeled.selected, unlabeled.warned.length], [[[]], 1], 'a key without a price label is still refused')
  const telafi = preselect({ params: { telafi: '7', hizmet: 'dis_yikama' }, rebook: 7 })
  assert.deepEqual([telafi.selected, telafi.applied], [[], false], 'a telafi right keeps its own preselection')
  assert.deepEqual(preselect({ params: LINK }).warned, [], 'an applied selection clears the notice')
  assert.equal(preselect({ params: {} }).applied, false, 'a bare /randevu applies nothing')
})


test('randevu: a campaign link preselects once the offer AND the categories answered, in either answer order, without a loop on a failed categories read', () => {
  const effect = page.match(PRESELECT_EFFECT)
  assert.ok(effect, 'once-per-URL preselection')
  const body = effect[1]
  assert.ok(body.includes('if (incoming && !categoriesLoading) preselectedUrl.current = url'), 'the URL counts as applied only with a settled category list')
  const campaignParams = { campaign: '5', serviceId: '5' }
  const url = new URLSearchParams(campaignParams).toString()
  // One render of the effect with the state it sees. `categories` may be the list or [] while loading or after a failed read.
  const run = (effectBody, { ref, incoming, categories, categoriesLoading }) => {
    const { setters } = runEffect(PRESELECT_HEAD + effectBody, {
      rebook: 0, categories, categoriesLoading, campaignParam: '5', incoming, preselectedUrl: ref,
      searchParams: { get: key => campaignParams[key] ?? null, toString: () => url },
      keyOf: catalog.keyOf, CATEGORY_TYPE_KEY: item => category.classifyCategoryType(item.category_type, item.name, item.id),
      SERVICE_LABELS: catalog.SERVICE_LABELS, conflictsWithSelection: catalog.conflictsWithSelection,
    })
    return { selected: (setters.setSelectedCategories ?? []).at(-1) ?? null, applied: ref.current === url, ran: Object.keys(setters).length > 0 }
  }
  // The pre-fix body remembered the URL as soon as the offer was known (the race under test).
  const prefixBody = body.replace('if (incoming && !categoriesLoading) preselectedUrl.current = url', 'if (incoming) preselectedUrl.current = url')
  assert.notEqual(prefixBody, body)

  // Campaign answer first: the URL is not remembered while the categories load; once they land the service is selected and remembered.
  const campaignFirst = { ref: { current: null } }
  const a1 = run(body, { ...campaignFirst, incoming: { single: 'dis_yikama' }, categories: [], categoriesLoading: true })
  assert.deepEqual([a1.selected, a1.applied], [[], false], 'campaign first, categories loading: nothing remembered')
  // setCategories and setCategoriesLoading(false) may land in separate renders: either intermediate state gives the same end.
  const a1b = run(body, { ...campaignFirst, incoming: { single: 'dis_yikama' }, categories: CATEGORIES, categoriesLoading: true })
  assert.deepEqual([a1b.selected, a1b.applied], [['Dış Yıkama'], false], 'categories set but still flagged loading: selected, not yet remembered')
  const a2 = run(body, { ...campaignFirst, incoming: { single: 'dis_yikama' }, categories: CATEGORIES, categoriesLoading: false })
  assert.deepEqual([a2.selected, a2.applied], [['Dış Yıkama'], true], 'both answered: selected and remembered')
  // The customer changes the selection afterwards; any re-run (categories re-read) applies nothing over it.
  const a3 = run(body, { ...campaignFirst, incoming: { single: 'dis_yikama' }, categories: CATEGORIES, categoriesLoading: false })
  assert.deepEqual([a3.ran, a3.applied], [false, true], 'remembered URL: the effect returns before touching the selection')

  // The same sequence on the pre-fix body loses the selection: remembered with an empty list, never re-applied.
  const broken = { ref: { current: null } }
  const b1 = run(prefixBody, { ...broken, incoming: { single: 'dis_yikama' }, categories: [], categoriesLoading: true })
  const b2 = run(prefixBody, { ...broken, incoming: { single: 'dis_yikama' }, categories: CATEGORIES, categoriesLoading: false })
  assert.deepEqual([b1.applied, b2.selected, b2.ran], [true, null, false], 'pre-fix: the URL was remembered too early and the categories answer never selected the service')

  // Categories first: the offer is not known yet, nothing remembered; with the offer the selection lands once.
  const categoriesFirst = { ref: { current: null } }
  const c1 = run(body, { ...categoriesFirst, incoming: undefined, categories: CATEGORIES, categoriesLoading: false })
  assert.deepEqual([c1.selected, c1.applied], [[], false], 'categories first, offer pending: nothing remembered')
  const c2 = run(body, { ...categoriesFirst, incoming: { single: 'dis_yikama' }, categories: CATEGORIES, categoriesLoading: false })
  assert.deepEqual([c2.selected, c2.applied], [['Dış Yıkama'], true])
  assert.deepEqual(c2, a2, 'both answer orders end in the same selection')

  // /api/categories fails: the list stays empty, loading ends; the URL is remembered once and no re-run loops.
  const failed = { ref: { current: null } }
  const f1 = run(body, { ...failed, incoming: { single: 'dis_yikama' }, categories: [], categoriesLoading: true })
  const f2 = run(body, { ...failed, incoming: { single: 'dis_yikama' }, categories: [], categoriesLoading: false })
  const f3 = run(body, { ...failed, incoming: { single: 'dis_yikama' }, categories: [], categoriesLoading: false })
  assert.deepEqual([f1.applied, f2.selected, f2.applied, f3.ran], [false, [], true, false], 'a failed categories read settles once; later renders do not re-run the effect body')
})

test('randevu: the URL preselection is applied once per URL; a later re-run keeps what the customer chose', () => {
  const effect = page.match(PRESELECT_EFFECT)
  assert.ok(effect, 'once-per-URL preselection')
  const body = effect[1]
  const run = ({ params, ref, incoming, categoriesLoading = false, rebook = 0 }) => {
    const hediye = !rebook && params.hediye === '1'
    const campaignParam = !rebook && !hediye ? params.campaign ?? null : null
    const url = new URLSearchParams(params).toString()
    const { setters } = runEffect(PRESELECT_HEAD + body, {
      rebook, categories: CATEGORIES, categoriesLoading, campaignParam, incoming, preselectedUrl: ref,
      searchParams: { get: key => params[key] ?? null, toString: () => url },
      keyOf: catalog.keyOf, CATEGORY_TYPE_KEY: item => category.classifyCategoryType(item.category_type, item.name, item.id),
      SERVICE_LABELS: catalog.SERVICE_LABELS, conflictsWithSelection: catalog.conflictsWithSelection,
    })
    return { selected: (setters.setSelectedCategories ?? [])[0] ?? null, typed: (setters.setSelectedCategoryType ?? [])[0] ?? 'car_wash',
      chosen: (setters.choose ?? [])[0] ?? null, applied: ref.current === url }
  }
  const LINK = { serviceId: '5', hizmet: 'dis_yikama' }
  // The customer changes the selection, then the effect re-runs (a re-read offer, another render): nothing
  // is applied over the choice.
  const ref = { current: null }
  assert.deepEqual(run({ params: LINK, ref }), { selected: ['Dış Yıkama'], typed: 'car_wash', chosen: null, applied: true }, 'first run: applied')
  const remembered = ref.current
  const second = run({ params: LINK, ref })
  assert.deepEqual([second.selected, second.applied], [null, true], 'second run: nothing applied, the ref untouched')
  assert.equal(ref.current, remembered)
  const third = run({ params: LINK, ref })
  assert.deepEqual([third.selected, third.chosen], [null, null], 'the URL values are NOT re-applied over the customer\'s choice')
  // A late categories answer still applies once.
  const lateRef = { current: null }
  assert.equal(run({ params: LINK, ref: lateRef, categoriesLoading: true }).selected, null, 'categories loading: nothing')
  assert.equal(lateRef.current, null, 'nothing remembered while loading')
  assert.deepEqual(run({ params: LINK, ref: lateRef }).selected, ['Dış Yıkama'], 'late answer: applied once')
  assert.equal(run({ params: LINK, ref: lateRef }).selected, null, 'and not again')
  // Another URL (navigation) is another preselection.
  const nav = { current: null }
  assert.deepEqual(run({ params: LINK, ref: nav }).selected, ['Dış Yıkama'], 'first URL applied')
  assert.deepEqual(run({ params: { hizmet: 'ic_temizlik' }, ref: nav }).selected, ['İç Temizlik'], 'a new URL applies again')
  assert.equal(nav.current, new URLSearchParams({ hizmet: 'ic_temizlik' }).toString())
  // Campaign link: type and campaign apply at once, the category once the offer is known; from then on nothing.
  const camp = { current: null }
  const campaignParams = { campaign: '5', serviceId: '5' }
  const first = run({ params: campaignParams, ref: camp })
  assert.deepEqual([first.typed, first.chosen, first.selected, first.applied], ['car_wash', 5, [], false], 'offer not loaded yet: nothing remembered')
  assert.equal(camp.current, null)
  const second2 = run({ params: campaignParams, ref: camp, incoming: { single: 'dis_yikama' } })
  assert.deepEqual([second2.typed, second2.chosen, second2.selected, second2.applied], ['car_wash', 5, ['Dış Yıkama'], true], 'offer loaded: applied and remembered')
  assert.equal(camp.current, new URLSearchParams(campaignParams).toString())
  const third2 = run({ params: campaignParams, ref: camp, incoming: { single: 'dis_yikama' } })
  assert.deepEqual([third2.chosen, third2.selected], [null, null], 'a later re-run (offer re-read) re-applies nothing')
  // Refused keys are remembered too, so the notice is not re-raised on every re-run.
  const refused = { current: null }
  assert.deepEqual(run({ params: { hizmet: 'dis_yikama,ic_dis_yikama' }, ref: refused }).selected, [], 'conflicting keys refused once')
  assert.equal(refused.current, new URLSearchParams({ hizmet: 'dis_yikama,ic_dis_yikama' }).toString())
  assert.equal(run({ params: { hizmet: 'dis_yikama,ic_dis_yikama' }, ref: refused }).selected, null, 'not again')
})

test('randevu: "Devam Et" for a wash link — the state comes from the type gate (typeAllowed), preselection and provider effects; enabled for wash whatever the flags say, disabled for a non-wash type while pending', async () => {
  const gates = page.slice(page.indexOf('const priced ='), page.indexOf('const index = visibleSteps'))
  assert.match(page,/disabled=\{!next\?\.reachable\}/)
  const buttonNames = ['covered', 'chosen', 'finalPricing', 'selectedCategories', 'wash', 'differentClass', 'hediye', 'giftReady', 'searchFailed', 'servicesLoading',
    'selectedService', 'booking', 'unavailable', 'appointmentTime', 'appointmentDate', 'city', 'typeAllowed', 'selectedCategoryType']
  const disabled = evalTS(`const entry={},incoming=null,brand='Ford',model='Focus',selectedVehicleId='1'
    ${gates}
    return !visibleSteps.at(-1).reachable`, ['bookingSteps', ...buttonNames]).bind(null, load('src/lib/bookingSteps.ts').bookingSteps)
  const flagEffect = page.match(FLAG_EFFECT)[1]
  const preselectEffect = page.match(PRESELECT_EFFECT)[1]
  const { body: servicesEffect } = effectAt(page, 'if (hediye && !giftFilter) {')
  const initialType = evalTS('return ' + page.match(/const \[selectedCategoryType, setSelectedCategoryType\] = useState\(\n\s*([^\n)]+)\)/)[1], ['tipParam'])
  const selectedServiceData = evalTS('return ' + page.match(/if \(!selectedService\) return null\n    return ([^\n]+)/)[1], ['selectedService', 'services'])
  const giftLinkOf = evalTS('return ' + page.match(/const giftLink = ([^\n]+)/)[1], ['rebook', 'searchParams'])
  const hediyeOf = evalTS('return ' + page.match(/const hediye = ([^\n]+)/)[1], ['giftLink'])
  const washBusiness = { id: 12, name: 'Parlak Yıkama', car_wash_pricing: { dis_yikama: { otomobil: { price: 100, duration: 20, active: true } } } }
  const industrialBusiness = { id: 12, name: 'Usta Oto', car_wash_pricing: null }
  const list = business => () => Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [business] }) })
  // The page's own pieces in their order: the flag effect moves a disabled type, the preselection fills the
  // selection, the provider effect picks the business; `wash` and `typeAllowed` are the page's expressions.
  const simulate = async ({ enabled, params, city = '', signedIn = true, respond }) => {
    const state = { selectedCategoryType: initialType(params.tip ?? null), selectedCategories: [], selectedService: '', services: [], servicesLoading: false, searchFailed: false }
    const ref = { current: null }
    const url = new URLSearchParams(params).toString()
    const searchParams = { get: key => params[key] ?? null, toString: () => url }
    const live = { setSelectedCategoryType: value => { state.selectedCategoryType = value }, setSelectedCategories: value => { state.selectedCategories = value },
      setServices: value => { state.services = value }, setSelectedService: value => { state.selectedService = value },
      setServicesLoading: value => { state.servicesLoading = value }, setSearchFailed: value => { state.searchFailed = value },
      choose: () => {}, warnSelection: () => {} }
    runEffect(FLAG_GUARD + flagEffect,
      { typeFlags: enabled, enabledModes: lib.bookableModes(enabled), selectedCategoryType: state.selectedCategoryType }, ['typeFlags'], live)
    runEffect(PRESELECT_HEAD + preselectEffect,
      { rebook: 0, categories: CATEGORIES, categoriesLoading: false, searchParams, campaignParam: params.campaign ?? null, incoming: undefined, preselectedUrl: ref,
        keyOf: catalog.keyOf, CATEGORY_TYPE_KEY: item => category.classifyCategoryType(item.category_type, item.name, item.id),
        SERVICE_LABELS: catalog.SERVICE_LABELS, conflictsWithSelection: catalog.conflictsWithSelection }, [], live)
    const washNow = wash(state.selectedCategoryType)
    const allowed = typeAllowedOf(enabled, state.selectedCategoryType)
    const hediyeNow = hediyeOf(giftLinkOf(0, searchParams))
    const requests = []
    runEffect(servicesEffect, { typeAllowed: allowed, fixedRight: false, incoming: undefined, originService: null, hediye: hediyeNow, giftFilter: hediyeNow ? [] : undefined, city, wash: washNow,
      signedIn, jwt: signedIn ? 'jwt' : null, categories: CATEGORIES, selectedCategoryType: state.selectedCategoryType, selectedCategories: state.selectedCategories,
      selectedCategorySlugs: state.selectedCategories.map(name => CATEGORIES.find(item => item.name === name)?.slug ?? ''), district: '', vehicleBodyType: 'otomobil',
      wantedService: params.serviceId ?? null, manualBusiness: { current: null }, searchAttempt: 0, categoryMatchesType: category.categoryMatchesType, keyOf: catalog.keyOf,
      fetch: (path, init) => { requests.push([path, init]); return respond ? respond(path, init) : new Promise(() => {}, () => {}) } }, ['fetch'], live)
    await new Promise(resolve => setImmediate(resolve))
    const disabledNow = (patch = {}) => {
      const service = selectedServiceData(state.selectedService, state.services)
      const values = { covered: true, chosen: { id: 1 }, finalPricing: service ? { breakdown: state.selectedCategories } : null, selectedCategories: state.selectedCategories,
        wash: washNow, differentClass: false, hediye: hediyeNow, giftReady: false, searchFailed: state.searchFailed, servicesLoading: state.servicesLoading,
        selectedService: state.selectedService, booking: { bookable: true }, unavailable: () => false, appointmentTime: '10:00', appointmentDate: '2026-12-23', city,
        typeAllowed: allowed, selectedCategoryType: state.selectedCategoryType, ...patch }
      return disabled(...buttonNames.map(name => values[name]))
    }
    return { disabled: disabledNow, state, requests, wash: washNow, typeAllowed: allowed, hediye: hediyeNow, service: selectedServiceData(state.selectedService, state.services),
      searchFailed: state.searchFailed }
  }
  const LINK = { serviceId: '12', hizmet: 'dis_yikama' }
  // A non-wash link while the flags are pending: the type waits, no provider request, "Devam Et" disabled.
  const pending = await simulate({ enabled: PENDING, params: { serviceId: '12', tip: 'industrial' }, city: 'İstanbul', respond: list(industrialBusiness) })
  assert.deepEqual([pending.state.selectedCategoryType, pending.typeAllowed, pending.state.services, pending.state.selectedService, pending.requests.length],
    ['industrial', false, [], '', 0], 'pending: industrial waits for its flag, no provider request')
  assert.equal(pending.disabled({ selectedCategories: ['Motor Bakım'] }), true, 'pending: "Devam Et" disabled even with a chosen service')
  // The flags say industrial is closed: the first open type (wash) takes over.
  const closed = await simulate({ enabled: WASH_ONLY, params: { serviceId: '12', tip: 'industrial' }, respond: list(washBusiness) })
  assert.deepEqual([closed.state.selectedCategoryType, closed.wash, closed.typeAllowed], ['car_wash', true, true], 'industrial closed: the booking moves to wash')
  // Wash, whatever the flags say (D1: pending, off, closed, open, outage fallback): the wash link preselects, the wash list loads, the button is enabled.
  for (const enabled of [PENDING, OFF, CLOSED, WASH_ONLY, OPEN, OUTAGE]) {
    const open = await simulate({ enabled, params: LINK, respond: list(washBusiness) })
    assert.deepEqual([open.state.selectedCategoryType, open.state.selectedCategories, open.state.selectedService, open.service?.id, open.searchFailed],
      ['car_wash', ['Dış Yıkama'], '12', 12, false], label(enabled) + ': preselected and booked as wash')
    assert.equal(open.requests.length, 1)
    assert.ok(open.requests[0][0].includes('wash=1') && open.requests[0][0].includes('vehicleType=otomobil'), label(enabled) + ': the provider search is the wash search')
    assert.equal(open.disabled(), false, label(enabled) + ': "Devam Et" enabled')
  }
  // A gift link is a gift booking whatever the flags say (mobile never re-checks the flag past /hizmet-sec).
  const gift = await simulate({ enabled: OPEN, params: { hediye: '1', serviceId: '12' }, city: 'İstanbul', respond: list(washBusiness) })
  assert.deepEqual([gift.hediye, gift.requests.length, gift.state.selectedCategories, gift.state.servicesLoading], [true, 1, ['Dış Yıkama'], false],
    'gift link (eligible list answered): the gift search runs, the gift preselection is kept')
  assert.equal(hediyeOf(giftLinkOf(0, { get: key => key === 'hediye' ? '1' : null })), true, 'a gift link stays active with no flag input at all')
})

test('randevu: a gift-wash link is always a gift booking; no closed-wash notice exists', async () => {
  assert.ok(page.includes("const giftLink = !rebook && searchParams.get('hediye') === '1'"), 'the URL value is kept apart')
  assert.ok(page.includes('const hediye = giftLink'), 'one derived active-gift value, no flag')
  const giftLinkOf = evalTS('return ' + page.match(/const giftLink = ([^\n]+)/)[1], ['rebook', 'searchParams'])
  const hediyeOf = evalTS('return ' + page.match(/const hediye = ([^\n]+)/)[1], ['giftLink'])
  const param = value => ({ get: key => key === 'hediye' ? value : null })
  assert.equal(giftLinkOf(0, param('1')), true)
  assert.equal(giftLinkOf(0, param(null)), false)
  assert.equal(giftLinkOf(7, param('1')), false, 'a telafi link is never a gift link')
  assert.equal(hediyeOf(true), true, 'a gift link is active regardless of any flag')
  assert.equal(hediyeOf(false), false)
  // The campaign parameter keeps its URL meaning (a gift link ignores ?campaign).
  const campaignParamOf = evalTS('return ' + page.match(/const campaignParam = ([^\n]+)/)[1], ['rebook', 'giftLink', 'searchParams'])
  assert.equal(campaignParamOf(0, true, { get: key => key === 'campaign' ? '5' : null }), null)
  assert.equal(campaignParamOf(0, false, { get: key => key === 'campaign' ? '5' : null }), '5')
  // Provider effect: the gift branch (loading until the eligible list answers) needs the ACTIVE gift value.
  const { body: servicesEffect } = effectAt(page, 'if (hediye && !giftFilter) {')
  const run = async (hediye, giftFilter) => {
    const fetched = []
    const { setters } = runEffect(servicesEffect, { typeAllowed: true, fixedRight: false, incoming: undefined, originService: null, hediye, giftFilter, city: 'İstanbul', wash: false,
      signedIn: true, jwt: 'jwt', categories: CATEGORIES, selectedCategoryType: 'industrial', selectedCategories: [], selectedCategorySlugs: [], district: '', vehicleBodyType: 'otomobil',
      wantedService: null, manualBusiness: { current: null }, searchAttempt: 0, keyOf: catalog.keyOf, categoryMatchesType: category.categoryMatchesType,
      fetch: path => { fetched.push(path); return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) }) } }, ['fetch'])
    await new Promise(resolve => setImmediate(resolve))
    return { setters, fetched }
  }
  const waiting = await run(true, undefined)
  assert.deepEqual([waiting.setters.setServicesLoading, waiting.fetched.length, waiting.setters.setServices], [[true], 0, undefined],
    'gift without the eligible list yet: loading until it answers (as before)')
  const ready = await run(true, [])
  assert.deepEqual([ready.setters.setServicesLoading, ready.fetched.length], [[true, false], 1], 'gift with the eligible list answered: the search proceeds as before')
  // No closed-wash notice anywhere on the page.
  assert.ok(!page.includes('Hediye yıkama şu anda kullanılamıyor'), 'no closed-wash gift notice')
  assert.ok(!page.includes('if (giftLink && washClosed) {'), 'no gift closed branch')
})

test('randevu: the telafi entry never refuses on the flag; loading, no-right and lock-error messages stay', () => {
  assert.ok(!page.includes('Telafi hakkı kullanılamıyor'), 'no closed-wash telafi refusal')
  const start = page.indexOf("if (rebook && jwt && inBooking && (!hak ||")
  assert.ok(start > 0, 'the telafi entry is found')
  const block = page.slice(start, page.indexOf('\n  }\n  if (campaignParam !== null && inBooking', start) + '\n  }'.length)
  const names = ['rebook', 'hak', 'jwt', 'inBooking', 'selectionLocked', 'lockedReady', 'serviceCancel', 'categoriesLoading', 'readyToSkip', 'currentStep', 'lockError', 'h', 'Link', 'Loader']
  const render = compileJSX(block, names)
  const defaults = { rebook: 7, hak: { id: 7 }, jwt: 'jwt', inBooking: true, selectionLocked: true, lockedReady: false, serviceCancel: false,
    categoriesLoading: false, readyToSkip: false, currentStep: 'form-service', lockError: '', h, Link: 'Link', Loader }
  const view = overrides => render(...names.map(name => ({ ...defaults, ...overrides })[name]))
  const message = node => { const p = element(node.children, 'p'); return [p.props.role, textOf(p)] }
  // Loading while the right loads, the lock error with a retry, nothing once ready.
  assert.deepEqual(message(view({})), ['status', 'Telafi bilgileri yükleniyor…'])
  assert.equal(element(view({}).children, 'button'), undefined)
  assert.deepEqual(message(view({ lockError: 'İşletme şu anda randevu kabul etmiyor.' })), ['alert', 'İşletme şu anda randevu kabul etmiyor.'])
  assert.ok(element(view({ lockError: 'İşletme şu anda randevu kabul etmiyor.' }).children, 'button'), 'the retry stays for a lock error')
  assert.equal(view({ lockedReady: true }), undefined, 'ready: the flow goes on')
  assert.equal(view({ selectionLocked: false, serviceCancel: true }), undefined, 'an unlocked right with the categories loaded: the flow goes on')
  // No right at all: the no-right message, no retry, the way back.
  assert.deepEqual(message(view({ hak: null })), ['alert', 'Bu randevu için kullanılabilir telafi hakkı bulunamadı.'])
  assert.ok(element(view({ hak: null }).children, 'button'), 'the no-right message keeps its retry (as before)')
  assert.equal(element(view({ hak: null }).children, 'Link').props.href, '/profilim/randevular?appointmentId=7', 'the way back')
  // The refusal the entry leans on is still there.
  assert.ok(page.includes("if (rebook && !wash) return 'Telafi hakkı yalnız oto yıkama için geçerlidir.'"), 'a telafi right is a wash right')
  // The normal-flow right read (mobile CarWashAppointment) runs for every signed-in normal booking, whatever the type.
  const normal = page.match(/setActiveRight\(null\)\s*\n(?:\s*\/\/[^\n]*\n)?\s*if \(([^)]*)\) return[\s\S]*?api\('\/api\/user\/telafi', 'GET'[\s\S]*?\}, \[([^\]]*)\]\)/)
  assert.ok(normal, 'the normal-flow telafi read is found')
  assert.equal(normal[1], 'rebook || !jwt')
  assert.equal(normal[2], 'readSignal, rebook, jwt')
})

test('AppointmentList: no flag read; a past wash appointment always rebooks with its wash keys (mobile GecmisRandevuParcalari)', () => {
  assert.ok(!list.includes("import { useServiceMode } from '@/components/ServiceMode'"), 'the list does not read the flags')
  assert.equal((list.match(/useServiceMode\(/g) || []).length, 0)
  assert.ok(!list.includes('service-flags'), 'no direct flag request')
  const rows = list.indexOf('const cards = (')
  assert.ok(rows > 0, 'the rows are found')
  // The rebooking block as the row renders it (JSX compiled to h()); the card look (DUGME) and the phone icons of the block
  // are constants of its module, handed in here as the list's own (btn, plainLg) ones are.
  const start = list.indexOf("if (!done || owner || !a.serviceId) return null")
  assert.ok(start > rows, 'the block lives inside the rows')
  const block = list.slice(start, list.indexOf('</Link>', start) + '</Link>'.length)
  assert.ok(!/washOpen|enabled/.test(block), 'no flag gate precedes the link')
  const cardModule = read(appPath('profilim/randevular/RandevuKarti.tsx'))
  const DUGME = cardModule.match(/export const DUGME = '([^']*)'/)[1]
  const icon = () => null
  const render = new Function(transpile('function __f(a, done, owner, h, Link, btn, plainLg, confirm, DUGME, IonRefresh, IonRefreshCircle, pastView, reviewable){' + block + '}',
    { jsx: ts.JsxEmit.React, jsxFactory: 'h' }) + ';return __f')()
  const h = (type, props, ...children) => ({ type, props, children })
  const rebook = (row, done = true, owner = false) => {
    const node = render(row, done, owner, h, 'Link', 'btn', '', () => true, DUGME, icon, icon, false, {})
    return node ? node.props.href : null
  }
  const washRow = { serviceId: 12, serviceName: 'Parlak Yıkama', serviceKeys: ['dis_yikama', 'ic_yikama'] }
  const plainRow = { serviceId: 12, serviceName: 'Usta Oto', serviceKeys: [] }
  const keysRow = { serviceId: 12, serviceKeys: ['dis_yikama'] }
  assert.equal(rebook(washRow), '/randevu?serviceId=12&hizmet=dis_yikama%2Cic_yikama', 'a wash appointment always offers rebooking with its wash keys')
  assert.equal(rebook(plainRow), '/randevu?serviceId=12', 'a non-wash appointment keeps its link')
  assert.equal(rebook({ serviceId: 12 }), '/randevu?serviceId=12', 'no keys, no hizmet')
  assert.equal(rebook(keysRow), '/randevu?serviceId=12&hizmet=dis_yikama')
  // The original conditions are untouched.
  assert.equal(rebook(washRow, false), null, 'an active appointment has no rebooking')
  assert.equal(rebook(washRow, true, true), null, 'the owner never sees it')
  assert.equal(rebook({ serviceKeys: ['dis_yikama'] }), null, 'no business, no link')
  assert.match(list, /return <Link[^\n]*href=\{'\/randevu\?serviceId=' \+ a\.serviceId[^\n]*\n[^\n]*\n\s+\{pastView \? <IonRefresh[^\n]*Yeniden Al/, 'the link shape is unchanged (a card button since the phone-parity pass)')
  assert.ok(block.includes("confirm('Yeniden Randevu\\n' + (a.serviceName || 'Oto Yıkama'))"), 'the confirmation is kept')
})
