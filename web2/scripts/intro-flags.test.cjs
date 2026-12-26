const { srcPath, srcFile } = require('./_paths.cjs')
// IntroModal follows the shared service flags: which slides exist and which services are "Aktif".
// Run: node --test scripts/intro-flags.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const js = new Map()
function load(file, fetch) {
  if (!js.has(file)) js.set(file, ts.transpileModule(fs.readFileSync(srcFile(file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText)
  const resolve = name => name.startsWith('.') ? load(path.join(path.dirname(file), name), fetch)
    : name.startsWith('@/') ? load(srcPath('src/' + name.slice(2)), fetch) : require(name)
  const out = {}
  new Function('exports', 'require', 'fetch', 'process', js.get(file))(out, resolve, fetch, { env: { STRAPI_API_URL: 'https://fixture.invalid/api' } })
  return out
}
const { introPlan, introTexts, introLabels, introCta } = load('src/components/shared/IntroModal')
const { enabledModes, serviceModes, serviceLabels } = load('src/lib/serviceMode')
const modes = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance']
const activeOf = plan => Object.fromEntries(plan.services.map(s => [s.mode, s.active]))
const full = ['journey', 'wash', 'how', 'campaigns', 'start']

test('valid flags: every mode on shows the full deck with five services plus "Tüm Hizmetler", all active', () => {
  const plan = introPlan(enabledModes([]))
  assert.deepEqual(plan.slides, full)
  assert.equal(plan.wash, true)
  assert.deepEqual(activeOf(plan), Object.fromEntries([...modes, 'all'].map(m => [m, true])))
  assert.deepEqual(plan.services.map(s => s.mode), [...modes, 'all'], 'the five intro modes, then "Tüm Hizmetler"')
})

test('valid flags: wash only keeps the wash slides and marks the other four "Yakında"', () => {
  const plan = introPlan(enabledModes(['industrial', 'roadside', 'car_rental', 'insurance', 'all']))
  assert.deepEqual(plan.slides, full)
  assert.deepEqual(activeOf(plan), { car_wash: true, industrial: false, roadside: false, car_rental: false, insurance: false })
})

test('all flags off: no wash slides, nothing marked active', () => {
  const plan = introPlan(enabledModes([...serviceModes]))
  assert.deepEqual(plan.slides, ['journey', 'start'])
  assert.equal(plan.wash, false)
  assert.ok(plan.services.every(s => s.active === false))
})

test('wash closed while others are open: wash slides dropped, the open ones stay active', () => {
  const plan = introPlan(enabledModes(['car_wash', 'all']))
  assert.deepEqual(plan.slides, ['journey', 'start'])
  assert.deepEqual(activeOf(plan), { car_wash: false, industrial: true, roadside: true, car_rental: true, insurance: true })
})

test('unknown flags (not an array) fall back to the wash-only default like an outage', () => {
  for (const garbage of ['x', {}, null, undefined, 7]) {
    const plan = introPlan(enabledModes(garbage))
    assert.deepEqual(plan.slides, full, String(garbage))
    assert.deepEqual(activeOf(plan), { car_wash: true, industrial: false, roadside: false, car_rental: false, insurance: false }, String(garbage))
  }
  assert.deepEqual(introPlan(enabledModes(null)), introPlan(enabledModes('x')))
})

test('flags not read yet: journey slide only, no service promised active', () => {
  const plan = introPlan(undefined)
  assert.deepEqual(plan.slides, ['journey'], 'journey only until the flags resolve')
  assert.ok(plan.services.every(s => s.active === false))
  assert.equal(plan.wash, false)
})

test('both resolved decks: a saved step resumes only when inside the deck, never past its end', () => {
  const resume = (deck, saved) => {
    const step = Number(saved)
    const count = introPlan(deck).slides.length
    return Number.isInteger(step) && step >= 0 && step < count ? step : null
  }
  const five = enabledModes([]), two = enabledModes([...serviceModes])
  assert.equal(resume(five, '2'), 2)
  assert.equal(resume(two, '2'), null, 'a wash slide saved earlier is not reopened in the wash-less deck')
  assert.equal(resume(two, '1'), 1)
  assert.equal(resume(two, 'x'), null)
  assert.equal(resume(five, '5'), null)
})

test('all-only: "Tüm Hizmetler" is the sixth, only active row; first/last slides see something open', () => {
  const plan = introPlan(['all'])
  assert.deepEqual(plan.services.map(s => [s.mode, s.active]), [
    ['car_wash', false], ['industrial', false], ['roadside', false], ['car_rental', false], ['insurance', false], ['all', true],
  ])
  assert.deepEqual(plan.slides, ['journey', 'start'], 'wash slides stay out when the wash flag is off')
  assert.equal(plan.services.some(s => s.active), true, 'journey banner / final slide count the all row as open')
})

test('"Tüm Hizmetler" row appears only while the all flag is on; loading, wash-closed and all-off stay correct', () => {
  const rows = enabled => introPlan(enabled).services.map(s => s.mode)
  assert.deepEqual(rows(undefined), ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'], 'loading: five rows, nothing promised')
  assert.deepEqual(rows(enabledModes(['all'])), ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'], 'all off: five rows')
  assert.deepEqual(rows(enabledModes([...serviceModes])), ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'], 'true all-off: five rows, none active')
  assert.equal(introPlan(enabledModes([...serviceModes])).services.some(s => s.active), false)
  assert.deepEqual(rows(enabledModes(['car_wash'])), ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'], 'wash closed, all on: six rows')
  assert.deepEqual(introPlan(enabledModes(['car_wash'])).services.map(s => s.active), [false, true, true, true, true, true])
  assert.deepEqual(rows(enabledModes([])), ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'], 'everything on: six rows, all active')
})

test('IntroModal source: flags fetched only while open, no hardcoded promises, onboarding/session flow kept', () => {
  const src = fs.readFileSync('src/components/shared/IntroModal.tsx', 'utf8')
  assert.ok(!/active:\s*(true|false)/.test(src), 'no hardcoded active flag')
  // The wash line is conditional now (see the P10-E tests); what stays banned is the old, hardcoded wording.
  for (const gone of ['Hazırsın!', "indirimi kazan',", 'tek adres.\n']) assert.ok(!src.includes(gone), gone + ' removed')
  assert.ok(src.includes("api('service-flags','GET',undefined,'')"), 'reads the shared flags')
  assert.match(src, /if\(!open\)return\s+let active=true\s+api\('service-flags'/, 'fetch runs only while the dialog is open')
  assert.match(src, /\.catch\(\(\)=>\{ if\(active\)setEnabled\(enabledModes\(null\)\) \}\)\s+return \(\)=>\{active=false\}\s+\},\[open\]\)/, 'outage → wash-only default; cancelled when closed')
  assert.ok(src.includes("setCurrent(Number.isInteger(step) && step>=0 && step<count ? step : 0)"), 'stored step is clamped to the deck')
  assert.ok(src.includes("const currentSlide=Math.min(current,slides.length-1)"), 'a shorter deck still renders')
  assert.ok(src.includes('if(current===null)return null'), 'SSR / closed state renders nothing')
  assert.match(src, /if\(enabled===undefined \|\| resumed\.current \|\| current===null\)return\s+resumed\.current=true/, 'saved step applied once, after resolution')
  assert.ok(src.includes('const count=slidesFor(enabled).length') && src.includes('step<count)setCurrent(step)'), 'deferred step is clamped to the resolved deck')
  assert.ok(src.includes('{!pending && slides.map('), 'no slide dots before the flags resolve')
  assert.match(src, /\{pending \? <p role="status"[\s\S]*?Hizmetler yükleniyor…\s*<\/p> : <button type="button" className="flex w-full[^>]*onClick=\{\(\)=>last\?finish\('register'\):go\(currentSlide\+1\)\}>\s*\{slide\.cta\}\{last && <ChevronRight size=\{17\}\/>\}\s*<\/button>\}/, 'no button before the flags resolve; afterwards the slide\'s own label, the forward arrow on the last slide')
  assert.ok(src.includes('!pending && last && <p'), 'login link only on a resolved last slide')
  assert.ok(src.includes("onClick={()=>finish('guest')}"), 'skip/close stays usable while pending')
  assert.ok(src.includes('{anyActive') && src.includes("'Hesap oluştur ve aracını ekle; hizmetler açıldığında hazır ol.'"), 'all-off final slide makes no booking claim')
  assert.ok(src.includes('anyActive:plan.services.some(s=>s.active)'), 'final slide is told whether anything is open')
  assert.ok(src.includes("enabled?.includes('all') ? ['all'] : []") && src.includes("all: Sparkles"), 'sixth row bound to the all flag')
  assert.ok(src.includes('go(currentSlide+1)') && src.includes("idx===currentSlide?'w-6 bg-brand-500'"), 'footer follows the clamped slide')
  assert.ok(src.includes("location.assign('/hizmet-sec')") && src.includes("'open-login-modal'") && src.includes("window.dispatchEvent(new Event('th-intro-finished'))"), 'guest/login/register navigation kept')
  assert.ok(src.includes("if (token() || localStorage.getItem(seenKey) || document.querySelector('[data-modal-card],dialog[open],[aria-modal=\"true\"]')) return"), 'first-visit guard kept')
  const chrome = fs.readFileSync('src/components/layout/ClientChrome.tsx', 'utf8')
  assert.ok(chrome.includes("dynamic(() => import('@/components/shared/IntroModal'), { ssr: false })"), 'still client-only')
})

const words = enabled => introTexts(introPlan(enabled).services, false)
const washLine = ' Şimdi oto yıkama ile başlıyoruz!'
const plain = 'Araç bakım ihtiyaçlarınız için tek adres.'
const modalSrc = () => fs.readFileSync('src/components/shared/IntroModal.tsx', 'utf8')

// Mobile Onboarding.tsx:296-350 gives the slides the variants roadmap / features / howto / discounts / cta / register / vehicle;
// none is "info", so the "İlerle" block at :3000-3027 is never drawn. The button really drawn is :4015-4042: cta
// "Haydi Başlayalım" + arrow-forward, roadmap "Keşfet", howto "Anladım", features and discounts "Devam Et". No intro page
// has a "Geri" (grep 0 over the file, :2640-2900 and :4015-4042 included); the dots and the swipe go back.
test('P19 intro footer: each slide carries the app\'s own button (Keşfet / Devam Et / Anladım / Devam Et / Haydi Başlayalım + arrow), no "Geri", no "İlerle"', () => {
  const src = modalSrc()
  assert.ok(!src.includes('aria-label="Geri"') && !src.includes('ChevronLeft'), 'no back button (mobile has none)')
  assert.ok(!src.includes('İlerle'), '"İlerle" belongs to the unused info variant only')
  assert.deepEqual([introCta('journey'), introCta('wash'), introCta('how'), introCta('campaigns'), introCta('start')], ['Keşfet', 'Devam Et', 'Anladım', 'Devam Et', 'Haydi Başlayalım'], 'the app\'s button per slide (Onboarding.tsx:4024, 4036)')
  assert.deepEqual(introPlan(enabledModes([])).slides.map(introCta), ['Keşfet', 'Devam Et', 'Anladım', 'Devam Et', 'Haydi Başlayalım'], 'the full deck, in order')
  assert.deepEqual(introPlan(enabledModes([...serviceModes])).slides.map(introCta), ['Keşfet', 'Haydi Başlayalım'], 'wash closed: journey, then start')
  assert.match(src, /\{slide\.cta\}\{last && <ChevronRight size=\{17\}\/>\}/, 'the last slide carries the forward arrow')
  assert.ok(src.includes("last?finish('register'):go(currentSlide+1)"), 'the last slide goes on to the register tab')
  assert.match(src, /<button type="button" onClick=\{\(\)=>finish\('guest'\)\}[^>]*>\s*Geç <X size=\{16\}\/>/, '"Geç" stays in the header')
  assert.ok(src.includes("go(currentSlide+(event.key==='ArrowRight'?1:-1))"), 'the arrow keys still move both ways')
  assert.ok(src.includes('{!pending && slides.map(') && src.includes('aria-current={idx===currentSlide}'), 'the dots stay')
})

test('P10-E order and local labels: car_rental before insurance; Çekici and Sigorta/Kasko only in the intro', () => {
  assert.deepEqual(modes, ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance'])
  assert.deepEqual(introPlan(undefined).services.map(s => s.mode), [...modes])
  assert.equal(introLabels.roadside, 'Çekici')
  assert.equal(introLabels.insurance, 'Sigorta/Kasko')
  assert.equal(serviceLabels.roadside, 'Yol Yardım', 'lib labels are not changed')
  assert.equal(serviceLabels.insurance, 'Sigorta / Kasko', 'lib labels are not changed')
  assert.deepEqual({ ...introLabels, roadside: serviceLabels.roadside, insurance: serviceLabels.insurance }, serviceLabels, 'every other row keeps the lib label')
})

test('P10-E words: the wash subtitle only with the wash as the single open service; the banner names the wash while it is open', () => {
  const allOn = enabledModes([]), washOnly = enabledModes(['industrial', 'roadside', 'car_rental', 'insurance', 'all'])
  const washClosed = enabledModes(['car_wash', 'all']), allOff = enabledModes([...serviceModes])
  assert.equal(words(washOnly).subtitle, plain + washLine)
  assert.equal(words(washOnly).banner, 'Oto Yıkama şimdi aktif!')
  assert.equal(words(allOn).subtitle, plain, 'other open services: no "starting with wash"')
  assert.equal(words(allOn).banner, 'Oto Yıkama şimdi aktif!', 'the banner follows the wash flag, not the subtitle rule')
  assert.equal(words(['car_wash']).subtitle, plain + washLine, 'wash only')
  assert.equal(words(['car_wash', 'all']).subtitle, plain + washLine, '"Tüm Hizmetler" is the general entry, not a second service')
  assert.equal(words(['car_wash', 'industrial']).subtitle, plain, 'a second real service drops the line')
  assert.equal(words(['all']).subtitle, plain, 'the all row alone does not promise the wash')
  assert.equal(words(['all']).banner, 'Açık hizmetler burada', 'the all row still lights the neutral banner')
  assert.equal(words(washClosed).subtitle, plain)
  assert.equal(words(washClosed).banner, 'Açık hizmetler burada')
  assert.equal(words(allOff).subtitle, plain)
  assert.equal(words(allOff).banner, 'Henüz açık hizmet yok')
  assert.equal(words(allOff).note, 'Yakında burada olacağız')
  const loading = introTexts(introPlan(undefined).services, true)
  assert.equal(loading.subtitle, plain)
  assert.equal(loading.banner, 'Hizmetler yükleniyor…')
  const src = modalSrc()
  assert.equal(src.split(washLine).length, 2, 'the wash line exists once, inside introTexts')
  assert.equal(src.split('Oto Yıkama şimdi aktif!').length, 2)
  assert.ok(src.includes('{texts.subtitle}') && src.includes('{texts.banner}') && src.includes('{texts.note}'), 'the journey slide renders introTexts')
  assert.ok(!src.includes(plain + '\n'), 'the subtitle is not hardcoded on the slide')
  assert.ok(src.includes('{introLabels[svc.mode]}'), 'rows show the local labels')
})

test('P10-E campaign and last slide texts', () => {
  const src = modalSrc()
  assert.ok(src.includes("desc: 'İlk randevuna özel hoş geldin indirimi kazan!'"))
  assert.ok(src.includes("label: 'Hazır Başla!'"))
})

test('P10-E session: the seen key is written with a token, also on th-auth; /sifremi-unuttum is excluded', () => {
  const src = modalSrc()
  assert.match(src, /function markSeen\(\)\{\s+try \{localStorage\.setItem\(seenKey,'1'\)\}/)
  assert.match(src, /useEffect\(\(\)=>\{\s+if \(token\(\)\) \{markSeen\(\);return\}/, 'a stored session: remember and do not open')
  assert.match(src, /function auth\(\)\{\s+if \(token\(\)\) markSeen\(\)\s+stop\(\)\s+\}/)
  assert.match(src, /window\.addEventListener\('th-auth',auth\)/)
  assert.match(src, /window\.removeEventListener\('th-auth',auth\)/)
  assert.match(src, /if \(location\.pathname==='\/sifremi-unuttum'\) return\s+if \(token\(\) \|\| localStorage\.getItem\(seenKey\)/, 'excluded before the first-visit guard, which is kept')
})

test('P10-E swipe: a left touch swipe over 50px on the last slide opens sign-up; mouse and pending do not', () => {
  const src = modalSrc()
  assert.match(src, /touch:event\.pointerType==='touch'\}/)
  assert.match(src, /if \(Math\.abs\(event\.clientY-from\.y\)>=60\)return\s+if \(last && !pending && from\.touch && dx < -50\) \{finish\('register'\);return\}/, 'only after the vertical check: a diagonal scroll must not open sign-up')
  assert.equal(src.split("dx < -50").length, 2, 'no second swipe check before the vertical one')
})

// Mobile Onboarding.tsx:300-301 (slide 1), 273 ("Aktif"), 2696/2746 ("Yakında"), 2768-2769 (the highlight box),
// 94-98 (the five service names), 2929-2960 (Hızlı Kayıt / Araç Ekle / Hazır Başla!). SCREEN-STATUS 425 says the web
// reads "Hazırsın!"; this pins what the code really shows next to the app's words.
test('slide 1, its badges, the highlight box and the closing roadmap read exactly as the app', () => {
  const plan = introPlan(enabledModes(['industrial', 'roadside', 'car_rental', 'insurance', 'all']))
  const texts = introTexts(plan.services, false)
  assert.equal(texts.subtitle, 'Araç bakım ihtiyaçlarınız için tek adres. Şimdi oto yıkama ile başlıyoruz!')
  assert.equal(texts.banner, 'Oto Yıkama şimdi aktif!')
  assert.equal(texts.note, 'Hemen randevu almaya başla')
  assert.deepEqual(plan.services.filter(s => s.active).map(s => introLabels[s.mode]), ['Oto Yıkama'], 'the wash alone carries "Aktif"')
  assert.deepEqual(plan.services.map(s => introLabels[s.mode]), ['Oto Yıkama', 'Oto Sanayi', 'Çekici', 'Araç Kiralama', 'Sigorta/Kasko'])
  const src = fs.readFileSync(srcFile('src/components/shared/IntroModal.tsx'), 'utf8')
  assert.match(src, />Yolculuğumuz</)
  for (const label of ['Aktif', 'Yakında']) assert.ok(src.includes("'" + label + "'"), label)
  assert.deepEqual([...src.matchAll(/\{ icon: \w+, label: '([^']+)' \}/g)].map(m => m[1]), ['Hızlı Kayıt', 'Araç Ekle', 'Hazır Başla!'])
  assert.equal(src.includes('Hazırsın'), false, 'SCREEN-STATUS 425 named "Hazırsın!"; the code no longer has it')
})
