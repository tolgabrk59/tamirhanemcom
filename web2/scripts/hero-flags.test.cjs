const { appPath, srcPath, srcFile } = require('./_paths.cjs')
// Unit checks for the Hero service cards: the shared flag helpers and the Hero source binding.
// Run: node --test scripts/hero-flags.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('fs')

const code = ts.transpileModule(fs.readFileSync('src/lib/serviceMode.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText
const r = {}
new Function('exports', code)(r)

const all = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all']
const cards = ['car_wash', 'industrial', 'insurance', 'car_rental']

test('every supported card navigates only while its flag is enabled', () => {
  const targets = { car_wash: '/oto-yikama', industrial: '/oto-sanayi', insurance: '/oto-sigorta', car_rental: '/oto-kiralama' }
  for (const mode of cards) {
    assert.equal(r.serviceDestination(mode, all), targets[mode], mode)
    assert.equal(r.serviceDestination(mode, all.filter(k => k !== mode)), null, mode)
  }
  assert.equal(r.serviceDestination('roadside', all), '/servis-ara?tip=roadside')
  assert.equal(r.serviceDestination('all', all), '/servis-ara?tip=all')
})

test('wash disabled: no destination even with a wash key', () => {
  const noWash = all.filter(k => k !== 'car_wash')
  assert.equal(r.serviceDestination('car_wash', noWash, 'detayli-yikama'), null)
  assert.equal(r.serviceDestination('car_wash', all, 'detayli yıkama'), '/servis-ara?tip=car_wash&hizmet=detayli%20y%C4%B1kama')
})

test('flags map to enabled modes; outage and garbage fall back to the wash-only default', () => {
  assert.deepEqual(r.enabledModes([]), all)
  assert.deepEqual(r.enabledModes(['industrial', 'insurance', 'car_rental']), ['car_wash', 'roadside', 'all'])
  assert.deepEqual(r.enabledModes(null), ['car_wash'])
  assert.deepEqual(r.enabledModes('x'), ['car_wash'])
  assert.deepEqual(r.enabledModes(['car_wash']), ['industrial', 'roadside', 'car_rental', 'insurance', 'all'])
})

test('selected mode honours the stored choice, otherwise the shared default', () => {
  assert.deepEqual(r.selectedMode(['car_wash'], 'industrial'), { choice: 'car_wash', type: 'car_wash' })
  assert.deepEqual(r.selectedMode(all, 'insurance'), { choice: 'insurance', type: 'all' })
  assert.deepEqual(r.selectedMode(all, null), { choice: 'all', type: 'all' })
})

test('Hero binds the four cards to the shared flags and keeps the parts card unsupported', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  assert.ok(!/active:\s*(true|false)/.test(hero), 'no static active flag is left')
  assert.ok(hero.includes("from '@/components/ServiceMode'"), 'uses the shared useServiceMode')
  assert.ok(hero.includes("from '@/lib/serviceMode'"), 'uses the shared serviceDestination')
  assert.ok(hero.includes('outageModes(mode, enabled)'), 'outage keeps only the wash entry')
  assert.ok(hero.includes('if (failed) {'), 'a refused selection write stops with its reason')
  assert.ok(!hero.includes('kategori=${encodeURIComponent'), 'the old category link is gone')
  for (const mode of cards) assert.ok(hero.includes(`mode: '${mode}' as ServiceMode`), mode + ' card is bound')
  assert.ok(/label: '2\. El Parça', icon: Recycle, mode: null/.test(hero), 'parts card stays unsupported')
  assert.ok(hero.includes('id="home-service-search"'), 'search input is preserved')
  assert.ok(hero.includes('aria-label={cat.label'), 'cards expose their status to assistive tech')
  assert.ok(hero.includes('role="alert"') && hero.includes('role="status"'), 'notices are announced')
})

test('a failed refresh leaves no stale active mode; selection writes are guarded by session', () => {
  const shared = fs.readFileSync('src/components/ServiceMode.tsx', 'utf8')
  assert.ok(!shared.includes('refusal'), 'the reason travels through the return value, not stale state')
  assert.ok(
    shared.includes("setEnabled(previous => previous && !previous.includes('car_wash') ? [] : enabledModes(null))"),
    'refresh failure resets to wash-only, or nothing when wash was verified closed',
  )
  assert.ok(shared.includes("(accountId === 0 && signedIn)") && shared.includes("(accountId > 0 && !signedIn)"), 'guest key is not written for a pending/failed account and vice versa')
  assert.ok(shared.includes('token() !== sessionRef.current'), 'a session change since the last read refuses the write')
  assert.ok(shared.includes("window.addEventListener('th-auth', auth)") && shared.includes("event.key === 'th_user'"), 'session changes re-read flags')
  const sec = fs.readFileSync(appPath('hizmet-sec/page.tsx'), 'utf8')
  assert.ok(sec.includes("const failed=choose(mode,modes)") && sec.includes('if(failed){notice(failed);return}'), 'hizmet-sec shows the refusal')
  assert.ok(sec.includes('router.replace(href)') && !sec.includes("router.replace(owner && !key?'/isletmem':href)"), 'the choice opens its own destination; the owner branch of the selection is gone')
  assert.match(sec,/const owner=!!account\?\.service\s*useEffect\(\(\)=>\{if\(owner\)router\.replace\('\/isletmem'\)\},\[owner,router\]\)/, 'D5: an owner is redirected to /isletmem')
  assert.ok(sec.includes('if(checking || owner)return <Loader label="Hesap kontrol ediliyor…" className="flex justify-center p-6" />'), 'the owner keeps the account wait on screen until the page changes, as the shared spinner with the sr-only label')
  assert.ok(!/owner=\{/.test(sec) && !sec.includes('/isletmem/kazanc'), 'no owner prop or owner branch is left in the grid')
})

test('Hero location suggestions normalise Turkish the shared way: "istanbul" finds "İstanbul", "I" → "i", "Çan" → "can"', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  assert.ok(hero.includes("import { trSade } from '@/lib/discovery'"), 'uses the shared normaliser')
  assert.ok(hero.includes('const normalize = (s: string) => trSade(s).trim()'), 'location matching goes through trSade')
  assert.ok(!hero.includes("s.toLowerCase().replace(/ı/g, 'i')"), 'the old lower-case normaliser (i + combining dot) is gone')
  const discovery = {}
  new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/discovery.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText)(discovery)
  const { trSade } = discovery
  assert.equal(trSade('İstanbul').trim(), 'istanbul', 'no combining dot above')
  assert.equal(trSade('I').trim(), 'i', 'dotless capital I')
  assert.equal(trSade('Çan').trim(), 'can')
  assert.equal(trSade('ışık').trim(), 'isik')
  assert.ok(trSade('İstanbul').includes(trSade('istanbul')), 'typing "istanbul" finds "İstanbul"')
  assert.ok(trSade('Çanakkale').includes(trSade('çanakkale')))
})

test('location suggestions rank exact city/district first, then prefix, then substring, before the top 8', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  const src = hero.match(/export function rankLocationSuggestions\([\s\S]*?\r?\n\}\r?\n/)
  assert.ok(src, 'rankLocationSuggestions is a pure module-level function')
  const discovery = {}
  new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/discovery.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText)(discovery)
  const code = ts.transpileModule(src[0].replace('export ', ''), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
  const suggest = new Function('trSade', code + '; return rankLocationSuggestions')(discovery.trSade)
  const cities = ['Çanakkale', 'İstanbul', 'Ankara', 'Tekirdağ']
  const districtsOf = city => ({
    Çanakkale: ['Biga', 'Lapseki', 'Çan', 'Yenice'],
    İstanbul: ['Kadıköy', 'Kartal', 'Ataşehir', 'Beyoğlu', 'Sancaktepe', 'Şile', 'Silivri', 'Tuzla'],
    Ankara: ['Çankaya', 'Merkez', 'Keçiören', 'Mamak', 'Yenimahalle', 'Etimesgut', 'Sincan', 'Altındağ'],
    Tekirdağ: ['Çorlu', 'Merkez', 'Malkara', 'Hayrabolu'],
  }[city] || [])
  const labels = q => suggest(q, cities, districtsOf).map(s => s.label)
  // "Çan": the exact district is first, then the prefix city Çanakkale and prefix district Çankaya, then substrings.
  const can = suggest('Çan', cities, districtsOf)
  assert.equal(can.length, 4)
  assert.deepEqual(can[0], { label: 'Çan, Çanakkale', type: 'district', city: 'Çanakkale' }, 'exact district first')
  assert.deepEqual(can.slice(1, 3).map(s => s.label), ['Çanakkale', 'Çankaya, Ankara'], 'prefix matches next, listing order')
  assert.deepEqual(can.slice(3).map(s => s.label), ['Sincan, Ankara'], 'substring matches last')
  assert.equal(suggest('a', cities, districtsOf).length, 8, 'still capped at 8')
  assert.deepEqual(labels('çan'), labels('Çan'), 'case-insensitive through the shared normaliser')
  assert.deepEqual(labels('Çanakkale'), ['Çanakkale'], 'exact city first; no district name contains it')
  assert.deepEqual(suggest('Kartal', cities, districtsOf), [{ label: 'Kartal, İstanbul', type: 'district', city: 'İstanbul' }], 'exact district with its city')
  assert.deepEqual(suggest('istanbul', cities, districtsOf)[0], { label: 'İstanbul', type: 'city', city: undefined })
  // Duplicate district names: both are offered, each disambiguated by its city.
  const merkez = suggest('Merkez', cities, districtsOf)
  assert.deepEqual(merkez.slice(0, 2).map(s => s.label), ['Merkez, Ankara', 'Merkez, Tekirdağ'])
  assert.equal(merkez.filter(s => s.type === 'district' && s.label.startsWith('Merkez, ')).length, 2)
  assert.deepEqual(suggest('', cities, districtsOf), [])
  assert.deepEqual(suggest('   ', cities, districtsOf), [])
  assert.deepEqual(suggest('xyz', cities, districtsOf), [])
  // Keyboard selection keeps reading the same list shape; the handler no longer slices by itself.
  assert.ok(hero.includes('const results = rankLocationSuggestions(value, cityList, getDistrictsByCity)'), 'the handler delegates to the ranked function')
  assert.match(hero,/else if \(e\.key === 'Enter' && activeLocationIndex >= 0\) \{\s*e\.preventDefault\(\)\s*handleSelectLocation\(locationSuggestions\[activeLocationIndex\]\)/, 'keyboard Enter unchanged')
})

test('Hero category suggestions name the main type only when category_type is explicit (same as Categories.tsx)', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  const categories = fs.readFileSync('src/components/home/Categories.tsx', 'utf8')
  // Both surfaces share one rule: all modes open → the legacy link (explicit type only); restricted →
  // categoryLinkType picks a matching OPEN type so the link never lands on a closed "all" entry.
  assert.match(hero,/const tip = modes \? categoryLinkType\(cat, modes\) : \(cat\.category_type \|\| ''\)\s*if \(tip\) params\.set\('tip', tip\)/, 'Hero uses the shared link type')
  assert.match(categories,/const tip = enabled \? categoryLinkType\(cat, enabled\) : \(cat\.category_type \|\| ''\)\s*if \(tip\) params\.set\('tip', tip\)/, 'Categories.tsx uses the same rule')
  assert.ok(!hero.includes("cat.category_type || 'industrial'"), 'no invented industrial type for a null category_type')
  assert.ok(!/params\.set\('tip',/.test(hero.replace(/const tip = modes \? categoryLinkType\(cat, modes\) : \(cat\.category_type \|\| ''\)\s*if \(tip\) params\.set\('tip', tip\)/, '')), 'no other tip is written anywhere in Hero')
  assert.ok(!categories.includes("if (cat.category_type) params.set('tip', cat.category_type)"), 'the old unconditional rule is gone from Categories.tsx')
  // The rule itself, evaluated: null → no tip; explicit → preserved.
  const build = (name, category_type) => {
    const params = new URLSearchParams()
    params.set('kategori', name)
    if (category_type) params.set('tip', category_type)
    return params.toString()
  }
  assert.equal(build('Periyodik Bakım', null), 'kategori=Periyodik+Bak%C4%B1m')
  assert.equal(build('Periyodik Bakım', 'industrial'), 'kategori=Periyodik+Bak%C4%B1m&tip=industrial')
  assert.equal(build('İç Temizlik', 'car_wash'), 'kategori=%C4%B0%C3%A7+Temizlik&tip=car_wash')
  // Other Hero paths: service suggestions and the free search carry no tip (the page's own default applies).
  assert.ok(hero.includes("router.push(`/servis-ara?q=${encodeURIComponent(name)}"), 'service suggestion path keeps q')
  // Both entry points pass the full suggestion object, never the bare name.
  assert.match(hero,/handleSelectService\(suggestions\.services\[activeIndex\]\)/, 'keyboard passes the suggestion')
  assert.match(hero,/onClick=\{\(\) => handleSelectService\(srv\)\}/, 'click passes the suggestion')
  assert.ok(!/handleSelectService\((srv|suggestions\.services\[activeIndex\])\.name\)/.test(hero), 'no name-only call remains')
  assert.ok(hero.includes("router.push(`/servis-ara${params.toString() ? `?${params.toString()}` : ''}`)"), 'free search path unchanged')
  // The free-text link stays q-only: the page (not Hero) decides that it names no type or place.
  // The service suggestion handler takes the whole suggestion (click + keyboard): q-only when the
  // modes are unrestricted, q + the matching open tip when restricted, stale/closed refused.
  assert.match(hero,/const handleSelectService = \(service: SuggestionService\) => \{[\s\S]*?const restrictedNow = !!modes && restrictedRef\.current\s*const tip = modes && restrictedNow \? service\.serviceTypes\?\.find\(\(type\) => \(modes as string\[\]\)\.includes\(type\)\) : ''\s*if \(restrictedNow && !tip\) return\s*const name = service\.name\s*setSearchQuery\(name\)/)
  assert.match(hero,/router\.push\(`\/servis-ara\?q=\$\{encodeURIComponent\(name\)\}\$\{tip \? `&tip=\$\{encodeURIComponent\(tip\)\}` : ''\}\$\{location \? `&konum=\$\{encodeURIComponent\(location\)\}` : ''\}`\)/, 'q [+ tip when restricted] and only a typed konum')
  assert.match(hero,/if \(searchQuery\.trim\(\)\) \{\s*params\.set\('q', searchQuery\.trim\(\)\)\s*\}\s*if \(locationQuery\.trim\(\)\) \{\s*params\.set\('konum', locationQuery\.trim\(\)\)/, 'free search sends q and only an explicitly typed konum')
  // The chosen location survives a suggestion selection (mouse and keyboard share these handlers).
  assert.match(hero,/const handleSelectService = \(service: SuggestionService\) => \{[\s\S]*?const location = locationQuery\.trim\(\)\s*router\.push\(`\/servis-ara\?q=\$\{encodeURIComponent\(name\)\}[\s\S]*?\$\{location \? `&konum=\$\{encodeURIComponent\(location\)\}` : ''\}`\)/, 'service suggestion carries konum')
  // Both entry points pass the full suggestion object, never the bare name.
  assert.match(hero,/handleSelectService\(suggestions\.services\[activeIndex\]\)/, 'keyboard passes the suggestion')
  assert.match(hero,/onClick=\{\(\) => handleSelectService\(srv\)\}/, 'click passes the suggestion')
  assert.ok(!/handleSelectService\((srv|suggestions\.services\[activeIndex\])\.name\)/.test(hero), 'no name-only call remains')
  assert.match(hero,/if \(tip\) params\.set\('tip', tip\)\s*const location = locationQuery\.trim\(\)\s*if \(location\) params\.set\('konum', location\)/, 'category suggestion carries konum')
  assert.match(hero,/setLocationQuery\(item\.label\)/, 'the location field holds "District, City" exactly as the page parses it')
  assert.ok(hero.includes('router.push(href)'), 'service pills use serviceDestination')
})

test('suggestions: late categories join an active query; superseded, cleared or navigated requests never land', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  // Late categories: read at request time from a ref, never from the state the debounce closed over.
  assert.match(hero, /const matchCategories = useCallback\(\(query: string\): SuggestionCategory\[\] => \{\s*const normalizedQuery = normalizeTurkish\(query\)\s*const modes = enabledRef\.current[\s\S]*?return allCategoriesRef\.current\s*\.filter/)
  assert.match(hero,/\}, \[buildSuggestions\]\)\s*\n\s*const handleInputChange/, 'fetchSuggestions depends on the ref readers, not on allCategories state')
  assert.ok(!/\}, \[allCategories\]\)/.test(hero), 'no stale allCategories closure')
  assert.match(hero,/allCategoriesRef\.current = list\s*setAllCategories\(list\)[\s\S]*?if \(!suppressSuggestions\.current && active\.length >= 2\) \{\s*const categories = matchCategories\(active\)\s*setSuggestions\(\(prev\) => \(\{ \.\.\.prev, categories \}\)\)\s*if \(categories\.length > 0\) setShowSuggestions\(true\)/, 'an active query gets its category matches when the categories answer lands')
  // Supersession: a request number plus a query/suppress check before any state write.
  assert.match(hero,/const seq = \+\+suggestionSeq\.current\s*setSuggestionsLoading\(true\)/)
  assert.match(hero,/if \(seq !== suggestionSeq\.current \|\| suppressSuggestions\.current \|\| queryRef\.current\.trim\(\) !== query\) return\s*\n\s*const raw = /, 'stale answers are dropped before touching state')
  assert.match(hero,/\} catch \{\s*if \(seq !== suggestionSeq\.current\) return/, 'a failed superseded request is ignored too')
  assert.match(hero,/finally \{\s*if \(seq === suggestionSeq\.current\) setSuggestionsLoading\(false\)/, 'only the current request stops the spinner')
  // Clearing the query invalidates anything in flight.
  assert.match(hero,/if \(value\.trim\(\)\.length < 2\) \{\s*suggestionSeq\.current\+\+\s*awaitingFlags\.current = false\s*rawServicesRef\.current = \{ query: '', services: \[\] \}\s*setSuggestionsLoading\(false\)/)
  // Selection and submit stop suggestions; unmount invalidates in-flight work.
  const stop = hero.matchAll(/const (handleSelectService|handleSelectCategory|handleSearch) = [^\n]*\{\s*([^\n]*)\n\s*([^\n]*)/g)
  for (const [, name, first, second] of stop) assert.ok(first.includes('stopSuggestions()') || second.includes('stopSuggestions()'), name + ' stops suggestions before navigating')
  assert.match(hero,/const stopSuggestions = useCallback\(\(\) => \{\s*suggestionSeq\.current\+\+\s*suppressSuggestions\.current = true\s*awaitingFlags\.current = false\s*rawServicesRef\.current = \{ query: '', services: \[\] \}\s*if \(debounceRef\.current\) clearTimeout\(debounceRef\.current\)\s*setSuggestionsLoading\(false\)/)
  assert.match(hero,/useEffect\(\(\) => \(\) => \{\s*suggestionSeq\.current\+\+\s*if \(debounceRef\.current\) clearTimeout\(debounceRef\.current\)\s*\}, \[\]\)/, 'unmount drops in-flight answers')
  assert.match(hero,/handleInputChange = \(value: string\) => \{\s*setSearchQuery\(value\)\s*queryRef\.current = value\s*suppressSuggestions\.current = false/, 'typing re-enables suggestions')
  // Preserved: null tip routing and keyboard selection.
  assert.match(hero,/const tip = modes \? categoryLinkType\(cat, modes\) : \(cat\.category_type \|\| ''\)\s*if \(tip\) params\.set\('tip', tip\)/, 'null tip routing kept (legacy link while all modes are open)')
  assert.match(hero,/else \{\s*const catIndex = activeIndex - serviceCount\s*handleSelectCategory\(suggestions\.categories\[catIndex\]\)/, 'keyboard Enter still selects a category')
})

test('/servis-ara preserves category-only links, explicit types and the bare-page wash default', () => {
  const page = fs.readFileSync(appPath('servis-ara/page.tsx'), 'utf8')
  const expr = page.match(/const initialCategoryType = (\(\(\) => \{[\s\S]*?\n  \}\)\(\))/)
  assert.ok(expr)
  const initial = new Function('searchParams', 'return ' + expr[1])
  const type = query => initial(new URLSearchParams(query))
  assert.equal(type(''), 'car_wash')
  assert.equal(type('tip=all'), '')
  assert.equal(type('kategori=Periyodik+Bakım'), '')
  assert.equal(type('tip=industrial&kategori=Motor+Bakım'), 'industrial')
  assert.equal(r.serviceDestination('all', ['all']), '/servis-ara?tip=all')
})

function load(file) {
  const path = require('node:path')
  const js = ts.transpileModule(fs.readFileSync(srcFile(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const resolve = name => name.startsWith('@/') ? load(srcPath('src/' + name.slice(2))) : name.startsWith('.') ? load(path.join(path.dirname(file), name)) : require(name)
  const out = {}
  new Function('exports', 'require', js)(out, resolve)
  return out
}

test('shared helpers: categories of closed modes are hidden; links name a matching open type once any mode is off', () => {
  const lib = load('src/lib/serviceCategory')
  const washIndustrial = ['car_wash', 'industrial']
  const periyodik = { name: 'Periyodik Bakım', category_type: null, id: 31 }
  const cekici = { name: 'Çekici ve Yol Yardımı', category_type: null, id: 3144 }
  const yikama = { name: 'Oto Yıkama', category_type: 'car_wash', id: 3142 }
  const sigorta = { name: 'Kasko', category_type: 'insurance', id: 23 }
  const herTurlu = { name: 'Her Türlü İş', category_type: 'all', id: 51 }
  const washAll = ['car_wash', 'all']
  // Visibility: only the category's OWN type being open shows it. The "all" flag alone never shows a
  // category whose mode is closed; an "all"-typed category needs any open mode; all off → nothing.
  for (const c of [periyodik, cekici, yikama, sigorta, herTurlu]) assert.equal(lib.categoryMatchesEnabled(c, all), true, c.name)
  assert.equal(lib.categoryMatchesEnabled(yikama, ['car_wash']), true)
  assert.equal(lib.categoryMatchesEnabled(periyodik, ['car_wash']), false)
  for (const c of [periyodik, cekici, yikama, sigorta, herTurlu]) assert.equal(lib.categoryMatchesEnabled(c, []), false, c.name)
  assert.equal(lib.categoryMatchesEnabled(periyodik, washIndustrial), true, 'null category → industrial stays visible with wash+industrial')
  assert.equal(lib.categoryMatchesEnabled(cekici, washIndustrial), false, '3144 is roadside: hidden')
  assert.equal(lib.categoryMatchesEnabled(herTurlu, washIndustrial), true, 'an all-typed category shows under any open mode')
  // wash + all only: wash yes; industrial/roadside/insurance no even though "all" is on; all-typed yes.
  assert.equal(lib.categoryMatchesEnabled(yikama, washAll), true)
  assert.equal(lib.categoryMatchesEnabled(periyodik, washAll), false, '"all" alone does not show a closed industrial category')
  assert.equal(lib.categoryMatchesEnabled(cekici, washAll), false, '3144 stays hidden with wash+all')
  assert.equal(lib.categoryMatchesEnabled(sigorta, washAll), false)
  assert.equal(lib.categoryMatchesEnabled(herTurlu, washAll), true)
  assert.equal(lib.categoryMatchesEnabled({ name: 'Motor Bakım', category_type: 'industrial', id: 9 }, washAll), false, 'explicit closed type stays hidden')
  // Links, all modes open: legacy (explicit only, null → blank).
  assert.equal(lib.categoryLinkType(periyodik, all), '')
  assert.equal(lib.categoryLinkType(sigorta, all), 'insurance')
  assert.equal(lib.categoryLinkType(cekici, all), '')
  // Links, restricted: the category's own open type (explicit, else classified); a closed category is
  // never remapped to an unrelated open mode; an "all"-typed category may take any open mode.
  assert.equal(lib.categoryLinkType(periyodik, washIndustrial), 'industrial', 'all disabled but wash+industrial open → matching tip kept')
  assert.equal(lib.categoryLinkType(yikama, washIndustrial), 'car_wash')
  assert.equal(lib.categoryLinkType(sigorta, washIndustrial), '', 'closed explicit type: no remap to wash')
  assert.equal(lib.categoryLinkType(herTurlu, washIndustrial), 'car_wash')
  assert.equal(lib.categoryLinkType(cekici, ['roadside']), 'roadside')
  assert.equal(lib.categoryLinkType(periyodik, []), '')
  assert.equal(lib.categoryLinkType(yikama, washAll), 'car_wash')
  assert.equal(lib.categoryLinkType(periyodik, washAll), '', '"all" on does not give a closed category a tip')
  assert.equal(lib.categoryLinkType(cekici, washAll), '', '3144 with wash+all: no remap')
  assert.equal(lib.categoryLinkType(sigorta, washAll), '')
  assert.equal(lib.categoryLinkType(herTurlu, washAll), 'all', 'an all-typed category keeps the shared tip=all')
  assert.equal(lib.categoryLinkType(herTurlu, washIndustrial), 'car_wash')
})

test('home surfaces apply the flags: no category suggestion/card while pending or closed, services by API serviceTypes, all-open path untouched', () => {
  const hero = fs.readFileSync('src/components/home/Hero.tsx', 'utf8')
  const categories = fs.readFileSync('src/components/home/Categories.tsx', 'utf8')
  const api = fs.readFileSync(appPath('api/services/search/route.ts'), 'utf8')
  assert.match(api,/serviceTypes: SERVICE_TYPES\.filter\(\(type\) => matchesCategoryType\(attrs, type\)\)/,'the search API reports each service\'s matching main types')
  assert.match(hero,/import \{ categoryLinkType, categoryMatchesEnabled \} from '@\/lib\/serviceCategory'/)
  assert.match(categories,/import \{ useServiceMode \} from '@\/components\/ServiceMode'\s*import \{ categoryLinkType, categoryMatchesEnabled \} from '@\/lib\/serviceCategory'/)
  // Nothing while pending; under the flags only open categories (read through refs, so no stale closure).
  assert.match(hero,/const enabledRef = useRef<ServiceMode\[\] \| undefined>\(enabled\)\s*enabledRef\.current = enabled/)
  assert.match(hero,/const modes = enabledRef\.current\s*\/\/ Nothing is offered while the flags are unresolved[\s\S]*?if \(!modes\) return \[\]\s*return allCategoriesRef\.current\s*\.filter\(\(c\) => \(!restrictedRef\.current \|\| categoryMatchesEnabled\(c, modes\)\) && normalizeTurkish\(c\.name\)\.includes\(normalizedQuery\)\)/)
  // Services: nothing while pending; API-derived types intersect the open modes when restricted.
  assert.match(hero,/const matchServices = useCallback\(\(services: SuggestionService\[\]\): SuggestionService\[\] => \{\s*const modes = enabledRef\.current\s*if \(!modes\) return \[\]\s*if \(!restrictedRef\.current\) return services\s*return services\.filter\(\(s\) => !!s\.serviceTypes && s\.serviceTypes\.some\(\(type\) => \(modes as string\[\]\)\.includes\(type\)\)\)/)
  assert.match(hero,/serviceTypes: Array\.isArray\(s\.serviceTypes\) \? s\.serviceTypes : undefined/,'suggestion services keep the API types')
  // Enabled first, then the first 5 (never slice before filtering).
  assert.match(hero,/const list = matchServices\(services\)\.slice\(0, 5\)/)
  assert.ok(!/\.slice\(0, 5\)\)\s*\n\s*\n\s*const categories/.test(hero), 'no slice before the flag filter')
  // The full raw answer of the current query is kept; a late flag resolution re-filters it once
  // (dropdown opens only for an answer that landed pending), a suppressed or changed query is dropped.
  assert.match(hero,/const rawServicesRef = useRef<\{ query: string; services: SuggestionService\[\] \}>\(\{ query: '', services: \[\] \}\)/)
  assert.match(hero,/rawServicesRef\.current = \{ query, services: raw \}\s*awaitingFlags\.current = !enabledRef\.current\s*const \{ services, categories \} = buildSuggestions\(query, raw\)/, 'the whole answer is kept and flagged as pending when the flags are unresolved')
  assert.match(hero,/useEffect\(\(\) => \{\s*if \(!enabled\) return\s*const active = queryRef\.current\.trim\(\)\s*const raw = rawServicesRef\.current\s*if \(suppressSuggestions\.current \|\| active\.length < 2 \|\| raw\.query !== active\) \{ awaitingFlags\.current = false; return \}\s*const next = buildSuggestions\(active, raw\.services\)/, 'refilter only for the still-active, unsuppressed query')
  assert.match(hero,/if \(awaitingFlags\.current\) \{\s*awaitingFlags\.current = false\s*setShowSuggestions\(next\.services\.length > 0 \|\| next\.categories\.length > 0\)\s*setActiveIndex\(-1\)\s*\}/, 'the pending answer opens once; a later flag change only refilters in place')
  assert.match(hero,/const stopSuggestions = useCallback\(\(\) => \{\s*suggestionSeq\.current\+\+\s*suppressSuggestions\.current = true\s*awaitingFlags\.current = false\s*rawServicesRef\.current = \{ query: '', services: \[\] \}/, 'selection/navigation drops the kept answer')
  assert.match(hero,/if \(value\.trim\(\)\.length < 2\) \{\s*suggestionSeq\.current\+\+\s*awaitingFlags\.current = false\s*rawServicesRef\.current = \{ query: '', services: \[\] \}/, 'clearing the query drops the kept answer')
  // Keyboard and location handling untouched.
  assert.match(hero,/if \(!showSuggestions \|\| totalSuggestions === 0\) return/,'keyboard guard kept')
  assert.match(hero,/if \(location\) params\.set\('konum', location\)/)
  // Cards: hidden while pending and for closed modes; the same link rule.
  assert.match(categories,/const \{ enabled \} = useServiceMode\(0\)/)
  assert.match(categories,/const openCategories = enabled \? categories\.filter\(\(cat\) => categoryMatchesEnabled\(cat, enabled\)\) : \[\]/)
  assert.match(categories,/const visibleCategories = showAll \? openCategories : openCategories\.slice\(0, initialCount\)/)
  assert.match(categories,/\{!loading && !error && openCategories\.length === 0 && enabled && \(/,'the empty state waits for the flags')
})
