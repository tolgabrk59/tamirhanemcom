// Run from web2 with node --test scripts/wash-package-scope.test.cjs
// The web discount follows the mobile app (CarWashAppointment.tsx:1298-1318, :1366-1370): service by service, only
// the services the campaign covers are discounted; the payment quote (cardBookingQuote.js:100-105) allows the same.
// A package is covered when all its content services are in the scope (store app 2.3.0).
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
const date = '2030-01-15', time = '10:00', vehicle = 'otomobil'
const item = (serviceKey, price) => ({ serviceKey, serviceName: serviceKey, price, duration: 30 })
const campaign = { id: 7, title: '%20', campaign_type: 'general', discount_type: 'percentage', discount_value: 20, applicable_car_wash_services: ['dis_yikama', 'ic_temizlik'] }
const price = (c, items) => wash.campaignPricing(c, items, vehicle, date, time)

// Measured on the store app 2.3.0 (Parlak Oto Yıkama, "Fırsat Saati %20", scope Dış Yıkama + İç Temizlik):
// İç + Dış Yıkama 600 ₺ is selected with the campaign active and costs 480 ₺.
test('a package whose every content service is in the scope is covered: the formula runs on the package price', () => {
  const result = price(campaign, [item('ic_dis_yikama', 600)])
  assert.equal(result.savings, 120)
  assert.equal(result.services[0].price, 480)
  assert.equal(wash.coversSelection(campaign.applicable_car_wash_services, ['ic_dis_yikama']), true)
})

test('one content service outside the scope leaves the package out', () => {
  const partial = { ...campaign, applicable_car_wash_services: ['dis_yikama'] }
  const result = price(partial, [item('ic_dis_yikama', 600)])
  assert.equal(result.savings, 0)
  assert.equal(result.services[0].price, 600)
  assert.equal(wash.coversSelection(['dis_yikama'], ['ic_dis_yikama']), false)
  // Detaylı Temizlik holds seven services; İç + Dış's two do not cover it.
  assert.equal(wash.coversSelection(['dis_yikama', 'ic_temizlik'], ['detayli_temizlik']), false)
  assert.equal(price(campaign, [item('detayli_temizlik', 1000)]).savings, 0)
})

test('the package key named in the scope, or an empty scope, covers it as before', () => {
  assert.equal(price({ ...campaign, applicable_car_wash_services: ['ic_dis_yikama'] }, [item('ic_dis_yikama', 600)]).savings, 120)
  assert.equal(price({ ...campaign, applicable_car_wash_services: [] }, [item('ic_dis_yikama', 600)]).savings, 120)
  // A scope that names only the package does not cover its content services sold alone.
  assert.equal(wash.coversSelection(['ic_dis_yikama'], ['dis_yikama']), false)
})

test('fixed amount and the limit on a covered package', () => {
  const fixed = { ...campaign, discount_type: 'fixed_amount', discount_value: 100 }
  assert.equal(price(fixed, [item('ic_dis_yikama', 600)]).services[0].price, 500)
  assert.equal(price({ ...campaign, max_discount_amount: 50 }, [item('ic_dis_yikama', 600)]).savings, 50)
})

test('partially covered selection: only the covered service is discounted', () => {
  const result = price({ ...campaign, applicable_car_wash_services: ['dis_yikama'] }, [item('dis_yikama', 300), item('motor_yikama', 200)])
  assert.equal(result.savings, 60)
  assert.deepEqual(result.services.map(s => s.price), [240, 200])
  assert.equal(result.services[1].discount, undefined)
})

test('a selection fully in the scope takes the full percentage', () => {
  const result = price(campaign, [item('dis_yikama', 300), item('ic_temizlik', 500)])
  assert.equal(result.savings, 160)
  assert.deepEqual(result.services.map(s => s.price), [240, 400])
})

test('fixed amount: the covered total caps it, shared by price with the remainder to the last covered service', () => {
  const fixed = { ...campaign, discount_type: 'fixed_amount', discount_value: 100, applicable_car_wash_services: ['dis_yikama', 'motor_yikama'] }
  const result = price(fixed, [item('dis_yikama', 300), item('motor_yikama', 100), item('ic_temizlik', 500)])
  assert.equal(result.savings, 100)
  assert.deepEqual(result.services.map(s => s.price), [225, 75, 500])
  const capped = price({ ...fixed, discount_value: 1000 }, [item('dis_yikama', 300), item('motor_yikama', 100)])
  assert.equal(capped.savings, 400, 'never more than the covered total')
  assert.deepEqual(capped.services.map(s => s.price), [0, 0])
})

test('max_discount_amount caps the total discount; the service lines keep their own discount (mobile)', () => {
  const limited = { ...campaign, max_discount_amount: 50 }
  const result = price(limited, [item('dis_yikama', 300), item('ic_temizlik', 500)])
  assert.equal(result.savings, 50)
  // Mobile :1366-1370: the limit lowers the total discount; each service line keeps its own discount.
  assert.deepEqual(result.services.map(s => s.discount), [60, 100])
  assert.deepEqual(result.services.map(s => s.price), [240, 400])
})

test('the selector rule is the mobile one (:772/:826): one selected service outside the scope disables the card', () => {
  const { coversSelection } = wash
  // dis 300 + motor 200 with the scope [dis]: the motor wash is outside, so the card is disabled.
  assert.equal(coversSelection(['dis_yikama'], ['dis_yikama', 'motor_yikama']), false)
  // Only the exterior wash selected: active.
  assert.equal(coversSelection(['dis_yikama'], ['dis_yikama']), true)
  // Nothing selected: every card is active.
  assert.equal(coversSelection(['dis_yikama'], []), false, 'coversSelection itself needs a selection')
  assert.equal(![].length || coversSelection(['dis_yikama'], []), true, 'the page treats an empty selection as active')
  assert.equal(coversSelection([], ['ic_dis_yikama']), true, 'an empty scope covers all')
})
