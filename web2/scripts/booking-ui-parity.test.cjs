// B1-B16 (docs/panel-parity/UI-NOTLARI.md, randevu): the /randevu differences from the mobile screen
// (app/(screens)/CarWashAppointment.tsx), each verified against the mobile source line first.
// Run: node --test scripts/booking-ui-parity.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { appPath, srcFile } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')
const { jsx } = require('react/jsx-runtime')

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const page = read(appPath('randevu/page.tsx'))
const controls = read(appPath('randevu/BookingControls.tsx'))
function load(file) {
  const out = {}
  // wash.ts reads the package contents (coversSelection) from washCatalog; the module loader answers that one import.
  new Function('exports', 'require', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(out,
    name => name === '@/lib/washCatalog' ? load(srcFile('src/lib/washCatalog')) : require(name))
  return out
}
const wash = load(srcFile('src/lib/wash'))
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

test('B9 the happy hours notice reads "Her gün, tüm gün" like mobile pencereMetni (:7019-7027, formatHappyHoursWindow :6227-6247)', () => {
  const always = { campaign_type: 'happy_hours', happy_hours_days: WEEK, happy_hours_start: '00:00:00', happy_hours_end: '23:59:00' }
  assert.equal(wash.happyNotice(always), 'Fırsat Saati indirimini seçtiniz. Bu indirim her gün, tüm gün geçerlidir.')
  assert.equal(wash.happyNotice({ ...always, happy_hours_days: WEEK.slice(0, 5), happy_hours_start: '09:00:00', happy_hours_end: '18:00:00' }),
    'Fırsat Saati indirimini seçtiniz. Bu indirim hafta içi her gün 09:00 - 18:00 saatleri arasında geçerlidir.')
  assert.equal(wash.happyNotice({ ...always, happy_hours_days: ['saturday', 'sunday'], happy_hours_end: '24:00:00' }),
    'Fırsat Saati indirimini seçtiniz. Bu indirim hafta sonu, tüm gün geçerlidir.')
  assert.equal(wash.happyNotice({ ...always, happy_hours_days: ['monday', 'wednesday'], happy_hours_start: '10:00:00', happy_hours_end: '12:00:00' }),
    'Fırsat Saati indirimini seçtiniz. Bu indirim Pazartesi, Çarşamba 10:00 - 12:00 saatleri arasında geçerlidir.')
  assert.match(wash.happyNotice({}), /^Fırsat Saati indirimini seçtiniz\. Bu indirim kampanya günlerinde belirlenen saatlerde geçerlidir\.$/)
})

test('B12 the date reads "25 Aralık Cuma, 11:00" (mobile dayjs "D MMMM dddd" + time, :5510; summary "D MMM ddd", :7363)', () => {
  assert.equal(wash.appointmentLabel('2026-12-25', '11:00'), '25 Aralık Cuma, 11:00')
  assert.equal(wash.appointmentLabel('2026-12-25', ''), '25 Aralık Cuma')
  assert.equal(wash.appointmentLabel('2027-01-05', '09:30'), '5 Ocak Salı, 09:30')
  assert.equal(wash.appointmentLabel('', '11:00'), '')
  // The confirm summary and the result screen use it; the raw ISO date is gone from both.
  assert.equal(page.split('appointmentLabel(appointmentDate, appointmentTime)').length, 3, 'summary + result screen')
  assert.doesNotMatch(page, /\{appointmentDate\}\{appointmentTime \? ` \$\{appointmentTime\}` : ''\}/)
})

test('B11 alternative dates start closed (mobile adds them from a secondary "Alternatif Ekle" action, :5720-5799; the summary only lists them, :7344-7370)', () => {
  const open = page.indexOf('<details className="rounded-xl border border-th-border/20 px-3 py-2">')
  assert.ok(open > 0, 'a closed details block')
  const close = page.indexOf('</details>', open)
  const summary = page.indexOf('<summary className="cursor-pointer text-sm font-semibold">Alternatif tarih/saat', open)
  const field = page.indexOf('aria-label="Alternatif tarih"', open)
  assert.ok(summary > open && summary < close, 'the summary names the block')
  assert.ok(field > summary && field < close, 'the inputs sit inside it')
  assert.ok(!page.includes('<p><strong>Alternatif tarih/saat</strong>'), 'no always-open block')
})

test('B7 the price summary says the chosen discount waits for the date (mobile shows the step 3 price as potential only, :7761-7781)', () => {
  const start = page.indexOf('aria-label="Fiyat özeti"')
  const summary = page.slice(start, page.indexOf('</section>', start))
  assert.match(summary, /\{wash && chosen && !finalPricing\.savings && \(!appointmentDate \|\| !appointmentTime\) && <p className="text-xs text-th-fg-sub">Seçili indirim tarih ve saat seçilince uygulanır\.<\/p>\}/)
})

test('M-01 the chosen discount card shows the expected price before a day is chosen (store app 2.3.0: 510,00 ₺ / 600,00 ₺ / −90,00 ₺)', async () => {
  const hour = { id: 9, title: 'Fırsat Saati', campaign_type: 'happy_hours', discount_type: 'percentage', discount_value: 15,
    happy_hours_days: WEEK, happy_hours_start: '16:30:00', happy_hours_end: '19:00:00' }
  const items = [{ serviceKey: 'ic_dis_yikama', serviceName: 'ic-dis-yikama', price: 600, duration: 30 }]
  // The rule: without a day the price rule gives nothing (the bar, the summary and the request keep that), the
  // expectation is the selection's own discount; inside the window both agree, outside it the price stays the list price.
  assert.equal(wash.discount(hour, items, 'otomobil', '', ''), 0)
  assert.equal(wash.bestWashOffer([hour], items, 'otomobil').savings, 90)
  assert.equal(wash.discount(hour, items, 'otomobil', '2030-01-15', '17:00'), 90)
  assert.equal(wash.discount(hour, items, 'otomobil', '2030-01-15', '11:00'), 0)
  // The page: the expectation exists only while the day or the time is missing, and only the card reads it.
  assert.match(page, /const expectedSavings = wash && chosen && selectedServicePricing && finalPricing && !finalPricing\.savings && \(!appointmentDate \|\| !appointmentTime\)\n\s+\? bestWashOffer\(\[chosen\], offerItems\(selectedServicePricing\), vehicleBodyType\)\.savings : 0/)
  assert.match(page, /pay=\{finalPricing \? \{ original: finalPricing\.original, payable: Math\.round\(\(finalPricing\.discounted - expectedSavings\) \* 100\) \/ 100,/)
  // The bar of the discount step alone shows the same expectation, says so, and its action names the discount; the
  // other steps, the summary and the request keep the real amount.
  assert.match(page, /const barExpected = currentStep === 'form-provider' \? expectedSavings : 0\n\s+const barPayable = Math\.round\(\(payable - barExpected\) \* 100\) \/ 100/)
  // As on the app that bar is one price line: the campaign type, the amount with the kuruş and the saving. The hours
  // an expected discount needs are said by the chosen card, so the bar has no line for it.
  assert.match(page, /\{discountAction \? <>\s*<span[^>]*>\{chosen\?\.campaign_type === 'happy_hours' \? 'Fırsat Saati' : chosen\?\.campaign_type === 'first_wash' \? 'İlk Yıkama' : [^\n]*'Müdavim İndirimi' : [^\n]*\}<\/span>/)
  assert.match(page, /\{lira\(barPayable\)\}<\/strong>[\s\S]{0,160}\{lira\(finalPricing\.original\)\}<\/s>[\s\S]{0,420}\{lira\(finalPricing\.original - barPayable\)\} kazanç<\/span>/)
  assert.match(page, /&& !barExpected && \(!appointmentDate \|\| !appointmentTime\) && <span className="block text-\[11px\] text-th-fg-sub">Seçili indirim tarih ve saat seçilince uygulanır\.<\/span>\}/)
  assert.ok(!page.includes('Seçilen saate göre uygulanır'))
  assert.match(page, /const discountAction = wash && currentStep === 'form-provider' && !!chosen && \(!!finalPricing\?\.savings \|\| expectedSavings > 0\)/)
  assert.match(page, /\{discountAction \? 'Bu indirimle devam et' : 'Devam Et'\}/)
  assert.equal(page.split(/\bexpectedSavings\b/).length - 1, 6, 'the definition, the card (amount, note), the step 3 bar (comment, amount) and its action; not the summary or the request')
  const request = page.slice(page.indexOf('const requestCampaign'), page.indexOf('function unavailable'))
  assert.ok(request.length > 0 && !/expectedSavings|barPayable|barExpected/.test(request), 'the request rule does not read the expectation')
  // The card: the amount to pay, the struck list price, the saving, and the amber line of an hour campaign.
  const element = tag => ({ children, ...props }) => jsx(tag, { ...props, children })
  const r = createRenderer({ stubs: {
    'next/link': { default: element('a') },
    '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null }),
  } })
  const { PriceOptions } = r.load(appPath('randevu/BookingControls.tsx'))
  const show = async pay => {
    r.set(jsx(PriceOptions, { offers: [hour], applicable: [hour], selected: 9, automatic: 9, pending: false, choose() {}, pay }))
    await r.settle()
    return r.text(r.find(node => node.type === 'label')[0])
  }
  const expected = await show({ original: 600, payable: 510, note: '' })
  for (const words of ['Randevu tarihini bu aralıktan seçmelisin', 'Ödeyeceğin', '510,00 ₺', '600,00 ₺', '−90,00 ₺']) assert.ok(expected.includes(words), words + ' in: ' + expected)
  assert.ok(!expected.includes('tarih ve saat seçilince'), 'no waiting note beside a shown discount')
  // Nothing to expect (the selection is outside the campaign): the list price with the note, no struck price, no saving.
  const plain = await show({ original: 600, payable: 600, note: 'Seçili indirim tarih ve saat seçilince uygulanır.' })
  assert.ok(plain.includes('600,00 ₺') && plain.includes('Seçili indirim tarih ve saat seçilince uygulanır.') && !plain.includes('−'), plain)
})

test('"İndirimsiz" stays chosen: only a campaign that left the usable list goes back to the suggested one', () => {
  // 0 is never an id of the usable list; without its own exception the choice was undone at once and the request
  // carried the suggested campaign (booking-steps.browser.cjs "normal": body.campaign must be undefined).
  assert.match(page, /if \(campaignsAllowed && !incoming && campaign !== null && campaign !== 0 && !applicableIds\.split\(','\)\.includes\(String\(campaign\)\)\) choose\(null\)/)
})

test('B4 the plate field is labelled like the other fields (mobile AddVehiclePostRegister.tsx:481 "Plaka *" above the input)', () => {
  assert.match(page, /<label className="block text-sm text-th-fg mb-2 font-medium">Plaka \*<input required className="input-dark mt-2 font-normal" value=\{plate\}/)
  assert.ok(!page.includes('<label>Plaka<input'), 'no bare label')
})

test('B2 a programmatically focused step heading draws no focus ring (mobile GlobalHeader title is plain text, :8013-8015)', () => {
  const headings = page.match(/<h2[^>]*ref=\{focusBookingHeading\}[^>]*>/g) || []
  assert.equal(headings.length, 3, 'the three step headings take the focus')
  for (const heading of headings) assert.match(heading, /\boutline-none\b/, heading)
  assert.ok(page.includes('heading.focus({preventScroll:true})'), 'the focus itself stays')
})

test('B13 the loyalty bar is thin and shows "{current} / {target} yıkama" like mobile (:6746-6770)', async () => {
  const element = tag => ({ children, ...props }) => jsx(tag, { ...props, children })
  const r = createRenderer({ stubs: {
    'next/link': { default: element('a') },
    '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null }),
  } })
  const { PriceOptions } = r.load(appPath('randevu/BookingControls.tsx'))
  const loyalty = { id: 5, title: 'Müdavim İndirimi', campaign_type: 'loyalty', discount_value: 10, discount_type: 'percentage', loyalty_wash_count: 5 }
  r.set(jsx(PriceOptions, { offers: [loyalty], applicable: [], status: { total_washes: 2 }, selected: 0, automatic: undefined, pending: false, rewards: 0, choose() {} }))
  await r.settle()
  assert.equal(r.find(node => node.type === 'progress').length, 0, 'no native progress block')
  const bar = r.find(node => node.props.role === 'progressbar')[0]
  assert.ok(bar, 'a progressbar')
  assert.deepEqual([bar.props['aria-valuemin'], bar.props['aria-valuemax'], bar.props['aria-valuenow']], [0, 5, 2])
  assert.match(bar.props.className, /\bh-1\.5\b/)
  const box = r.text(bar.parents.at(-1))
  assert.match(box, /İLERLEME/)
  assert.match(box, /2 \/ 5 yıkama/)
  assert.ok(controls.includes('aria-label="Müdavim ilerlemesi"'))
})

test('B14 the step heading carries the step icon (mobile stepIcons :8076-8080: drops=Hizmet, business=Servis, calendar=Tarih)', () => {
  // Phone parity: the three step icons are the app's (Ionicons: sparkles=Hizmet, business=Servis, calendar=Tarih), drawn in currentColor.
  assert.match(page, /\{pickingServices \? <IonSparklesOutline className="w-5 h-5 text-th-fg" \/> : currentStep === 'form-provider' \? <IonBusinessOutline className="w-5 h-5 text-th-fg" \/> : <IonCalendarOutline className="w-5 h-5 text-th-fg" \/>}/)
  assert.ok(!page.includes('<Wrench className="w-5 h-5'), 'no wrench on the date step')
  assert.ok(!page.includes('<Droplets className="w-5 h-5') && !page.includes('<Building2 className="w-5 h-5') && !page.includes('<Calendar className="w-5 h-5'), 'no lucide step icon is left')
})

test('B1 a thin progress bar and a shorter step bar (mobile progressBar 3 px, stepDot 29 px: CarWashAppointment.styles.ts:100-157, :8050-8063)', () => {
  assert.ok(page.includes('<nav aria-label="Randevu adımları" className="mb-4">'), 'less space under the step bar')
  assert.match(page, /<div aria-hidden="true" className="h-\[3px\] overflow-hidden rounded-full bg-brand-500\/15"><div className="h-full rounded-full bg-gradient-to-r from-\[#FFF4D1\] via-\[#FFD968\] to-\[#FBC300\]" style=\{\{ width: `\$\{index < 0 \? 0 : Math\.round\(\(\(index \+ 1\) \/ visibleSteps\.length\) \* 100\)\}%` \}\} \/><\/div>/)
  assert.match(page, /grid size-7 place-items-center rounded-full/, 'smaller step dots')
  assert.ok(page.includes("position <= index ? 'bg-mobile-brand-light text-mobile-ink' : 'bg-th-overlay/10 text-th-fg'"), 'P19 step colours kept')
})

test('B6 with a business already chosen the provider step shows "name · Değiştir" (mobile has no provider step for a fixed service, :8071-8075)', () => {
  assert.match(page, /if \(currentStep === 'form-provider'\) setProviderListOpen\(!selectedService\)/)
  assert.match(page, /const providerCollapsed = wash && currentStep === 'form-provider' && !!selectedService && !providerListOpen/)
  assert.match(page, /<strong>\{selectedServiceData\?\.name\}<\/strong>\s*<p>\{activeCategories\} · <button type="button" className="underline" onClick=\{\(\) => setProviderListOpen\(true\)\}>Değiştir<\/button><\/p>/)
})

test('B8 the discount is chosen once (mobile modal at step 3→4 :3316-3325, "Kampanya Değiştir" :6587-6599), not on every step', () => {
  assert.equal(page.split('campaignPicker}').length - 1, 2, 'the provider step and the date step toggle only')
  assert.ok(page.includes('{wash && selectedService && !hediye && currentStep === \'form-provider\' && campaignPicker}'), 'provider step')
  assert.match(page, /\{campaignOpen && campaignPicker\}/)
  assert.match(page, /<button type="button" className="underline" onClick=\{\(\) => setCampaignOpen\(open => !open\)\}>\{campaignOpen \? 'Kapat' : 'Kampanyayı Değiştir'\}<\/button>/)
  assert.ok(!page.includes('{!pending && campaignPicker}'), 'no picker on the confirm step')
})

test('B10 the hours come as a grid of chips, closed ones dimmed (mobile :5610-5703); no 26-option select', () => {
  assert.match(page, /<div role="group" aria-label="Saat" className="grid grid-cols-3 gap-2 sm:grid-cols-4">/)
// p25 (deliberate web difference): a slot the chosen campaign is valid for is announced as "indirimli saat" and wears
// the app's campaign look (amber ground, the clock icon of "Fırsat Saati" with the short rate); closed chips keep
// "kapalı", the rest stay bare. A chosen slot stays green (with the amber ground under it when the slot is a campaign one).
assert.match(page, /aria-pressed=\{on\} aria-label=\{off \? `\$\{t\}, kapalı` : deal \? `\$\{t\}, indirimli saat` : t\} disabled=\{off\}/)
assert.match(page, /: deal \? 'border-\[#FBC300\] bg-\[#FFF3C4\] text-\[#5A4500\][^']*dark:bg-brand-500\/15 dark:text-amber-200'/)
assert.match(page, /\{deal && !on && <span aria-hidden className="absolute right-1 top-1[^"]*bg-\[#FBC300\][^"]*"><IonTimeOutline size=\{9\} \/>\{shortRate\}<\/span>\}/)
  assert.ok(!page.includes('<option value="" className="bg-th-bg-alt">Saat seçin</option>'), 'no hour select')
assert.match(page, /\? cn\('border-green-600 text-green-800 dark:text-green-300', deal \? 'bg-\[#FFF3C4\] dark:bg-brand-500\/15' : 'bg-green-500\/15'\)/)
})

test('B5 wash services are priced multi-select cards (mobile :4654-4700, HizmetKarti.tsx); the types without a mobile screen keep the drop-down', () => {
  const start = page.indexOf('Hizmet Seçin *')
  const block = page.slice(start, page.indexOf('{pickingServices && fixedRight', start))
  assert.match(block, /wash \? \(\s*(\/\/[^\n]*\n\s*)?<div role="group" aria-label="Hizmetler" className="grid grid-cols-1 gap-2 sm:grid-cols-2">/)
  assert.match(block, /aria-pressed=\{on\} disabled=\{locked\}/)
  assert.match(block, /onClick=\{\(\) => changeServiceSelection\(cat\.name, on\)\}/)
  for (const text of ['Birlikte seçilemez', "'e dahil", 'Fiyat servise göre', 'KDV Dahil']) assert.ok(block.includes(text), text)
  assert.match(block, /: \(\s*<div className="relative">\s*<select/)
  assert.ok(!page.includes('hizmet seçildi — ekle...') || block.includes('hizmet seçildi — ekle...'), 'the drop-down text stays with the drop-down')
})
