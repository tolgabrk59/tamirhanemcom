'use strict'
// P13 PA (B-1 / B-2): ownership of GET /api/user/appointments and the /api/mobil appointment actions.
// The web routes do not decide ownership; the backend does (appointment.js find: foreign serviceId -> 403,
// otherwise rows limited to the caller). These tests run the real route files in a vm against a local
// stand-in for that rule. No network, no .env, no backend checkout needed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { appPath, srcFile } = require('./_paths.cjs')

const root = path.resolve(__dirname, '..')
const API = 'https://strapi.invalid/api'
const LIST = appPath('api/user/appointments/route.ts', root)
const MOBIL = appPath('api/mobil/route.ts', root)

function load(file, fetch) {
  const cache = new Map()
  const run = target => {
    if (cache.has(target)) return cache.get(target)
    const exports = {}
    cache.set(target, exports)
    const { outputText } = ts.transpileModule(fs.readFileSync(target, 'utf8'), {
      fileName: target, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    })
    vm.runInNewContext(outputText, {
      exports, fetch, URL, URLSearchParams, Request, Response, Headers, FormData, AbortSignal, console,
      process: { env: { STRAPI_API_URL: API } },
      require: name => {
        if (name === 'next/server') return { NextResponse: Response }
        if (name.startsWith('@/')) return run(srcFile('src/' + name.slice(2), root))
        throw Error('Unexpected import: ' + name)
      },
    }, { filename: target })
    return exports
  }
  return run(file)
}

// Accounts: 14 = customer, 20 = owner of service 12, 30 = owner of service 99.
const OWNERS = { 12: 20, 99: 30 }
const USERS = { 'jwt-musteri': 14, 'jwt-sahip': 20, 'jwt-yabanci': 30 }
const SECRET = { name: 'Gizli Müşteri', phone: '+905551112233', plate: '34 GZL 34' }
const booking = (id, userId, serviceId, extra = {}) => ({
  id, status: 'Onaylandı',
  user: { id: userId, name: SECRET.name, username: 'gizli', phone: SECRET.phone },
  service: { id: serviceId, name: 'Servis ' + serviceId },
  vehicle: { plate: SECRET.plate },
  original_price: 500, discount_amount: 50, wallet_discount: 25, total_price: 425,
  processStartedAt: '2026-12-21T07:00:00Z', autoCompletedAt: '2026-12-21T09:00:00Z',
  customerClaimedDelivery: true, customerClaimedDeliveryAt: '2026-12-21T06:55:00Z',
  selected_services: [{ serviceName: 'İç Dış Yıkama', serviceKey: 'full', price: 500 }],
  offerPrice: 425, matchedDate: '2026-12-21T10:00:00Z',
  ...extra,
})
const ROWS = [booking(71, 14, 12), booking(72, 14, 99), booking(73, 20, 99)]

// appointment.js find: 380-394 (foreign serviceId -> 403), 395-399 (first own service), 409-416 ($or rows).
function backend() {
  const calls = []
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    const target = new URL(url)
    assert.equal(target.origin + target.pathname, API + '/appointments')
    const userId = USERS[String(init.headers?.Authorization).replace('Bearer ', '')]
    if (!userId) return Response.json({ error: { status: 401 } }, { status: 401 })
    const asked = target.searchParams.get('serviceId')
    if (asked && OWNERS[asked] !== userId) {
      // The rows ride along on purpose: the route must drop the body of a refused answer.
      return Response.json({ data: ROWS, error: { status: 403, message: 'Bu servise erişim yetkiniz yok. ' + SECRET.phone } }, { status: 403 })
    }
    const service = Number(asked) || Number(Object.keys(OWNERS).find(id => OWNERS[id] === userId)) || null
    return Response.json(ROWS.filter(r => r.user.id === userId || (service && r.service.id === service)))
  }
  return { calls, fetch }
}
async function list(jwt, query = '') {
  const { calls, fetch } = backend()
  const { GET } = load(LIST, fetch)
  const response = await GET(new Request('https://web.invalid/api/user/appointments' + query, {
    headers: jwt ? { authorization: 'Bearer ' + jwt } : {},
  }))
  const text = await response.text()
  return { calls, status: response.status, text, body: JSON.parse(text), cache: response.headers.get('cache-control') }
}
const noSecret = text => { for (const value of Object.values(SECRET)) assert.ok(!text.includes(value), 'leaked: ' + value) }

// Every field the route opens only when serviceId is present.
const OWNER_ONLY = ['customerName', 'customerPhone', 'originalPrice', 'campaignDiscount', 'walletDiscount', 'claimedAt',
  'replacement', 'transferred', 'processStartedAt', 'autoCompletedAt', 'serviceItems', 'offerDetails', 'offerMatchedAt']

for (const jwt of ['jwt-yabanci', 'jwt-musteri']) {
  test('foreign serviceId: backend 403 stays 403 and carries no data (' + jwt + ')', async () => {
    const r = await list(jwt, '?history=1&serviceId=12')
    assert.equal(r.status, 403)
    assert.deepEqual(r.body, { success: false, error: 'Randevular alınamadı' })
    noSecret(r.text)
    assert.equal(r.calls.length, 1, 'no retry without serviceId')
    assert.equal(new URL(r.calls[0].url).searchParams.get('serviceId'), '12', 'the backend is asked about the same service')
    assert.equal(r.calls[0].init.headers.Authorization, 'Bearer ' + jwt, 'only the caller session is forwarded')
  })
}

test('owner serviceId: owner fields open, only rows of that service', async () => {
  const r = await list('jwt-sahip', '?history=1&serviceId=12')
  assert.equal(r.status, 200)
  assert.equal(r.cache, 'private, no-store')
  // 73 is the owner's own booking at service 99: the backend returns it, the route drops it.
  assert.deepEqual(r.body.data.map(a => a.id), [71])
  const [a] = r.body.data
  for (const key of OWNER_ONLY) assert.ok(key in a, 'missing owner field: ' + key)
  assert.equal(a.customerName, SECRET.name)
  assert.equal(a.customerPhone, SECRET.phone)
  assert.equal(a.originalPrice, 500)
  assert.equal(a.campaignDiscount, 50)
  assert.equal(a.walletDiscount, 25)
  assert.deepEqual(a.serviceItems, [{ name: 'İç Dış Yıkama', price: 500 }])
})

test('without serviceId: owner fields stay closed for a customer', async () => {
  const r = await list('jwt-musteri')
  assert.equal(r.status, 200)
  assert.deepEqual(r.body.data.map(a => a.id), [71, 72])
  assert.equal(new URL(r.calls[0].url).searchParams.has('serviceId'), false)
  for (const a of r.body.data) for (const key of OWNER_ONLY) assert.ok(!(key in a), 'open without serviceId: ' + key)
  assert.ok(!r.text.includes(SECRET.name) && !r.text.includes(SECRET.phone))
})

test('without serviceId: a business account still gets no customer identity', async () => {
  const r = await list('jwt-sahip')
  assert.equal(r.status, 200)
  // The backend adds the first own service's rows (MY-07), so row 71 belongs to another person.
  assert.deepEqual(r.body.data.map(a => a.id), [71, 73])
  for (const a of r.body.data) for (const key of OWNER_ONLY) assert.ok(!(key in a), 'open without serviceId: ' + key)
  assert.ok(!r.text.includes(SECRET.name) && !r.text.includes(SECRET.phone))
})

test('a malformed serviceId cannot open owner fields and never reaches the backend', async () => {
  for (const value of ['', '0', '-12', '12abc', '012', '12,99', '1e1']) {
    const r = await list('jwt-sahip', '?serviceId=' + value)
    assert.equal(r.status, 400, value)
    assert.equal(r.calls.length, 0, value)
  }
  // Repeated parameter: the value sent upstream is the value used for the row filter.
  const twice = await list('jwt-sahip', '?serviceId=99&serviceId=12')
  assert.equal(twice.status, 403)
  noSecret(twice.text)
})

test('no session: refused before the backend', async () => {
  const r = await list(null, '?serviceId=12')
  assert.equal(r.status, 400)
  assert.equal(r.calls.length, 0)
})

// B-2: the proxy adds no identity of its own and passes a backend refusal through.
async function mobil(method, target, body, answer, auth = 'Bearer jwt-yabanci') {
  const calls = []
  const { GET, POST, PUT } = load(MOBIL, async (url, init = {}) => { calls.push({ url: String(url), init }); return answer() })
  const url = new URL('https://web.invalid/api/mobil?path=' + encodeURIComponent(target))
  const request = {
    method, nextUrl: url, headers: new Headers(auth ? { authorization: auth } : {}), json: async () => body,
  }
  const response = await { GET, POST, PUT }[method](request)
  const text = await response.text()
  return { calls, status: response.status, text, body: JSON.parse(text) }
}
const refusal = status => () => Response.json({ data: ROWS, error: { status, message: 'Yetkiniz yok.' } }, { status })
const ACTIONS = ['hide-history', 'archive', 'cancel', 'accept', 'reject', 'service-cancel', 'matchDate', 'no-show', 'customer-no-show',
  'extend-duration', 'refund-wallet', 'refund-card', 'customer-report-progress', 'confirm-attendance', 'report-delay', 'report-issue',
  'confirm-completion', 'vehicle-delivered', 'vehicle-received', 'send-reminder', 'request-new-date']

test('mobil appointment actions: caller session and body forwarded, backend refusal kept', async () => {
  for (const action of ACTIONS) for (const status of [403, 404]) {
    const body = { scope: 'user' }
    const r = await mobil('POST', 'appointments/71/' + action, body, refusal(status))
    assert.equal(r.status, status, action)
    assert.deepEqual(r.body, { message: 'Yetkiniz yok.' }, action)
    noSecret(r.text)
    assert.equal(r.calls.length, 1, action)
    assert.equal(r.calls[0].url, API + '/appointments/71/' + action)
    assert.equal(r.calls[0].init.headers.Authorization, 'Bearer jwt-yabanci')
    assert.deepEqual(JSON.parse(r.calls[0].init.body), body)
  }
})

test('mobil update-progress, technician, ratings, pending payment and note keep the refusal too', async () => {
  for (const [method, target, upstream] of [
    ['PUT', 'appointments/71/update-progress', 'appointments/71/update-progress'],
    ['PUT', 'appointments/71/technician', 'appointments/71/technician'],
    ['POST', 'ratings', 'ratings'],
    ['GET', 'payment/pending/5', 'payment/pending/5'],
    ['GET', 'appointments/71/odeme-durumu', 'appointments/71/odeme-durumu'],
    ['PUT', 'appointment-note/71', 'appointments/71'],
  ]) for (const status of [403, 404]) {
    const r = await mobil(method, target, { data: target.startsWith('appointment-note/') ? { pastnote: 'not' } : { appointment: 71, value: 5 } }, refusal(status))
    assert.equal(r.status, status, target)
    noSecret(r.text)
    assert.equal(r.calls.length, 1, target)
    assert.equal(r.calls[0].url, API + '/' + upstream)
    assert.equal(r.calls[0].init.headers.Authorization, 'Bearer jwt-yabanci')
  }
})

test('mobil: the note body is one field (pastnote, CompletedDate or PaymentHistory); a second field is refused here, never stripped and sent; a pending payment exposes three fields', async () => {
  const note = await mobil('PUT', 'appointment-note/71', { data: { pastnote: ' not ' } }, () => Response.json({}))
  assert.deepEqual(JSON.parse(note.calls[0].init.body), { data: { pastnote: 'not' } })
  const extra = await mobil('PUT', 'appointment-note/71', { data: { pastnote: ' not ', status: 'Tamamlandı', total_price: 1 } }, () => Response.json({}))
  assert.deepEqual([extra.status, extra.calls.length], [400, 0], 'a second field is refused (contract of 2026-12-25, scripts/appointment-note.test.cjs)')
  const pay = await mobil('GET', 'payment/pending/5', undefined, () =>
    Response.json({ status: 'pending', amount: 425, redirectUrl: 'https://pay.invalid/x', appointmentId: null, error: null }))
  assert.deepEqual(pay.body, { status: 'pending', appointmentId: null, error: null })
})

test('mobil: no session and paths outside the allowlist never reach the backend', async () => {
  const anonymous = await mobil('POST', 'appointments/71/cancel', {}, refusal(500), '')
  assert.deepEqual([anonymous.status, anonymous.calls.length], [401, 0])
  for (const [method, target] of [
    ['GET', 'appointments'], ['GET', 'appointments/71'], ['PUT', 'appointments/71'], ['POST', 'appointments/71/offer'],
    ['POST', 'appointments/71/accept-pool-offer'], ['POST', 'appointments/71/cancel/../../72/cancel'], ['POST', 'appointments/0/cancel'],
  ]) {
    const r = await mobil(method, target, {}, refusal(500))
    assert.deepEqual([r.status, r.calls.length], [404, 0], method + ' ' + target)
  }
})
