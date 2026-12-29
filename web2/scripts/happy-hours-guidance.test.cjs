// Run from web2 with node --test scripts/happy-hours-guidance.test.cjs
// The hour-campaign guidance (deliberate web difference from mobile, MOBIL-FARKLAR): the card words, the slot mark
// and the outside-the-window note all ask the same question — does the Strapi record define a whole hour window?
const { appPath, srcPath } = require('./_paths.cjs')
const test = require('node:test'),
  assert = require('node:assert/strict'),
  ts = require('typescript'),
  fs = require('node:fs')
function read(file) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  const resolve = (k) =>
    k === '@/lib/rate-limit'
      ? { rateLimit: async () => null }
      : k.startsWith('@/')
        ? read(srcPath('src/' + k.slice(2) + '.ts'))
        : require(k)
  new Function('exports', 'require', 'fetch', code)(exports, resolve, async () => ({ ok: false, json: async () => ({}) }))
  return exports
}
const wash = read('src/lib/wash.ts')
const base = { id: 9, title: 'Fırsat Saati', campaign_type: 'happy_hours', discount_type: 'percentage', discount_value: 20 }
const week = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const hourly = (days, start, end) => ({ ...base, happy_hours_days: days, happy_hours_start: start, happy_hours_end: end })
// 2030-01-15 is a Tuesday; the business is open 09:00-18:00 every day, 30-minute services.
const business = { working_hours: Object.fromEntries(week.map(day => [day, { open: '09:00', close: '18:00' }])) }
const date = '2030-01-15'

test('card words: three full windows, written with the app\'s day names and 16.30-style clocks', () => {
  assert.equal(wash.happyLabel(hourly(week, '16:30:00', '19:00:00')), 'Her gün 16.30 - 19.00 arası geçerli')
  assert.equal(wash.happyLabel(hourly(week.slice(0, 5), '16:30:00', '19:00:00')), 'Hafta içi her gün 16.30 - 19.00 arası geçerli')
  assert.equal(wash.happyLabel(hourly(['monday', 'wednesday'], '10:00:00', '12:00:00')), 'Pazartesi, Çarşamba 10.00 - 12.00 arası geçerli')
})

test('no words, no mark, no removal without a whole window (empty or partial record): the current behaviour stays', () => {
  const empty = { ...base }
  const partial = { ...base, happy_hours_start: '16:30:00' }
  for (const c of [empty, partial]) {
    assert.equal(wash.hasHappyHours(c), false)
    assert.equal(wash.happyLabel(c), '')
    assert.equal(wash.inHappyWindow(c, date, '23:00'), false, 'the outside-the-window note never shows')
  }
  // The price rule itself is untouched: a windowless campaign discounts at any time.
  assert.equal(wash.happy(empty, date, '23:00'), true)
  assert.equal(wash.happy(partial, date, '23:00'), true)
})

test('slot mark: a whole-day campaign marks every slot, an hour campaign only the slots inside, nothing without a campaign', () => {
  const slots = wash.grid(business, date, 30, 0)
  assert.ok(slots.includes('10:00') && slots.includes('17:30'), 'the open slots of the day')
  const allDay = { ...base, happy_hours_days: week, happy_hours_start: '00:00:00', happy_hours_end: '23:59:00' }
  assert.equal(slots.filter(t => wash.discountedSlot(allDay, date, t)).length, slots.length)
  const hour = hourly(week.slice(0, 5), '16:30:00', '19:00:00')
  assert.deepEqual(slots.filter(t => wash.discountedSlot(hour, date, t)), ['16:30', '17:00', '17:30'])
  assert.equal(slots.filter(t => wash.discountedSlot(undefined, date, t)).length, 0)
})

test('outside the window the request carries no campaign: the client strips it before the server can refuse', () => {
  const hour = hourly(week.slice(0, 5), '16:30:00', '19:00:00')
  assert.equal(wash.inHappyWindow(hour, date, '10:00'), false)
  assert.equal(wash.inHappyWindow(hour, date, '17:00'), true)
  // What the server would refuse: the same selection, campaign sent, slot outside the window.
  const items = [{ serviceKey: 'dis_yikama', serviceName: 'Dış Yıkama', price: 300, duration: 30 }]
  assert.equal(wash.discount(hour, items, 'otomobil', date, '10:00'), 0, 'no discount outside')
  assert.equal(wash.discount(hour, items, 'otomobil', date, '17:00'), 60, 'the discount inside, the note\'s amount')
  // The page sends campaign: undefined and the full price, which the route accepts without a campaign (route.ts:217).
})

test('the line under the slot grid explains the dots: with a chosen campaign and a marked slot, never without', () => {
  const page = fs.readFileSync(appPath('randevu/page.tsx'), 'utf8').replace(/\r\n/g, '\n')
  // Shown under the price (the phone bar after the "kazanç" chip, the desktop card under the discount line), only when
  // a campaign is chosen, a date is picked and at least one slot of that date is marked.
  assert.match(page, /const markNote = wash && chosen && !!appointmentDate && times\(appointmentDate\)\.some\(t=>dealSlot\(appointmentDate,t\)\) \? slotMarkNote\(chosen\) : ''/)
  // Both carry the clock icon of "Fırsat Saati" (IonTimeOutline, already imported in the page), never a tag icon.
  assert.match(page, /\{markNote && <span className="flex items-start gap-1 text-\[11px\] text-th-fg-sub"><IonTimeOutline size=\{11\}[^>]*aria-hidden \/>\{markNote\}<\/span>\}/)
  assert.match(page, /\{markNote && <p className="flex items-start gap-1 text-xs text-th-fg-sub"><IonTimeOutline size=\{12\}[^>]*aria-hidden \/>\{markNote\}<\/p>\}/)
  assert.ok(!page.includes('<IonPricetag size={9}'))
  // No longer under the slot grid.
  assert.ok(!page.includes('size-2 shrink-0 rounded-full bg-[#FBC300]'))
  const hour = hourly(week.slice(0, 5), '16:30:00', '19:00:00')
  assert.equal(wash.slotMarkNote(hour), 'Kampanyalı saat: 16.30 - 19.00 arası %20 indirim uygulanır')
  const allDay = { ...base, discount_value: 15, happy_hours_days: week, happy_hours_start: '00:00:00', happy_hours_end: '23:59:00' }
  assert.equal(wash.slotMarkNote(allDay), 'Kampanyalı saat: %15 indirim uygulanır (tüm saatler)')
  const fixed = { ...base, campaign_type: 'general', discount_type: 'fixed_amount', discount_value: 1500 }
  assert.equal(wash.slotMarkNote(fixed), 'Kampanyalı saat: 1.500 TL indirim uygulanır')
  // No chosen campaign: nothing to explain.
  assert.equal(wash.slotMarkNote(undefined), '')
})
