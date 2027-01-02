// appointment-note/:id at the gate (src/app/api/mobil/route.ts) — extra item of 2026-12-25. Mobile app/(user)/PastOffers.tsx
// saves three things through the same route and method, PUT /appointments/:id {data:{field:value}}, one field at a time:
// pastnote (as today), CompletedDate 'YYYY-MM-DD' (:728-760) and PaymentHistory, a finite number of 0 or more (:826-857).
// Anything else, or two fields, is 400 here. The backend's own refusal — in the copy appointment.js:3382-3390 allows
// only note and vehicleCondition and answers 400 FIELDS_NOT_ALLOWED — keeps its status: never turned into a success.
// The session and the ownership stay the backend's (is-owner policy, appointment.js:3391-3399).
// Run: node --test scripts/appointment-note.test.cjs
const { appPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const ts = require('typescript')
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText

function proxy(strapi) {
  const calls = [], out = {}
  new Function('exports', 'require', 'fetch', compile(appPath('api/mobil/route.ts')))(out, name => {
    if (name.startsWith('@/')) {
      const lib = {}
      new Function('exports', 'require', compile(path.resolve('src', name.slice(2) + '.ts')))(lib, require)
      return lib
    }
    return require(name)
  }, async (url, init) => {
    calls.push({ url: String(url), init })
    return strapi(String(url), init)
  })
  const call = (method, query, { body, authorization } = {}) =>
    out[method]({ method, headers: new Headers(authorization ? { authorization } : {}), nextUrl: new URL('https://example.org/api/mobil?path=' + query), json: async () => body })
  return { call, calls }
}
const ok = () => Response.json({ data: { id: 55, attributes: { pastnote: 'not' } } })
const note = (body, strapi = ok) => proxy(strapi).call('PUT', 'appointment-note/55', { body, authorization: 'Bearer customer-mock' })

test('pastnote travels as today: trimmed, to PUT appointments/:id with the session', async () => {
  const p = proxy(ok)
  const response = await p.call('PUT', 'appointment-note/55', { body: { data: { pastnote: '  not  ' } }, authorization: 'Bearer customer-mock' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(p.calls.length, 1)
  assert.ok(p.calls[0].url.endsWith('/appointments/55'), p.calls[0].url)
  assert.equal(p.calls[0].init.method, 'PUT')
  assert.equal(p.calls[0].init.headers.Authorization, 'Bearer customer-mock')
  assert.deepEqual(JSON.parse(p.calls[0].init.body), { data: { pastnote: 'not' } })
  assert.equal((await note({ data: { pastnote: 'a' } })).status, 200)
})

test('CompletedDate (YYYY-MM-DD, a real calendar day) and PaymentHistory (a finite number, 0 or more) take the same road, one field at a time', async () => {
  for (const [field, value] of [['CompletedDate', '2026-12-25'], ['CompletedDate', '2024-02-29'], ['CompletedDate', '2000-01-01'], ['PaymentHistory', 0], ['PaymentHistory', 150.5], ['PaymentHistory', 999999]]) {
    const p = proxy(ok)
    const response = await p.call('PUT', 'appointment-note/55', { body: { data: { [field]: value } }, authorization: 'Bearer customer-mock' })
    assert.equal(response.status, 200, field + ' ' + value)
    assert.ok(p.calls[0].url.endsWith('/appointments/55'), p.calls[0].url)
    assert.equal(p.calls[0].init.method, 'PUT')
    assert.equal(p.calls[0].init.headers.Authorization, 'Bearer customer-mock')
    assert.deepEqual(JSON.parse(p.calls[0].init.body), { data: { [field]: value } }, field + ' ' + value + ' is forwarded as it came')
  }
})

test('anything else is 400 before Strapi is asked: a date that is not one, an amount that is not one, another field, two fields, nothing', async () => {
  const bad = [
    ['CompletedDate', '2026-02-30'], ['CompletedDate', '2026-13-01'], ['CompletedDate', '2026-00-10'], ['CompletedDate', '2026-12-32'], ['CompletedDate', '2023-02-29'],
    ['CompletedDate', '25.12.2026'], ['CompletedDate', '2026-1-5'], ['CompletedDate', '2026-12-25T00:00:00.000Z'], ['CompletedDate', ' 2026-12-25'], ['CompletedDate', 20261225], ['CompletedDate', null],
    ['PaymentHistory', -1], ['PaymentHistory', '100'], ['PaymentHistory', null], ['PaymentHistory', true], ['PaymentHistory', ''], ['PaymentHistory', {}], ['PaymentHistory', []],
    ['status', 'Tamamlandı'], ['note', 'x'], ['vehicleCondition', 'x'], ['user', 1],
  ]
  for (const [field, value] of bad) {
    const p = proxy(() => { throw Error('asked for ' + field) })
    const response = await p.call('PUT', 'appointment-note/55', { body: { data: { [field]: value } }, authorization: 'Bearer customer-mock' })
    assert.equal(response.status, 400, field + ' ' + JSON.stringify(value))
    assert.equal(p.calls.length, 0, field + ' ' + JSON.stringify(value))
  }
  for (const body of [{}, { data: {} }, { data: 'x' }, { data: null }, { data: { pastnote: 'a', CompletedDate: '2026-12-25' } }, { data: { CompletedDate: '2026-12-25', PaymentHistory: 5 } }, { data: { pastnote: 'a', PaymentHistory: 5 } }, { data: { pastnote: '' } }, { data: { pastnote: 'x'.repeat(2001) } }]) {
    const p = proxy(() => { throw Error('asked') })
    const response = await p.call('PUT', 'appointment-note/55', { body, authorization: 'Bearer customer-mock' })
    assert.equal(response.status, 400, JSON.stringify(body).slice(0, 60))
    assert.equal(p.calls.length, 0, JSON.stringify(body).slice(0, 60))
  }
})

test('a backend refusal keeps its own status and code: 400 FIELDS_NOT_ALLOWED is not turned into a success', async () => {
  const fields = await note({ data: { CompletedDate: '2026-12-25' } }, () => Response.json({ error: { status: 400, name: 'BadRequestError', message: 'Bu alanlar bu uç üzerinden güncellenemez: CompletedDate', details: { code: 'FIELDS_NOT_ALLOWED' } } }, { status: 400 }))
  assert.equal(fields.status, 400)
  assert.deepEqual(await fields.json(), { message: 'Bu alanlar bu uç üzerinden güncellenemez: CompletedDate', code: 'FIELDS_NOT_ALLOWED' })
  for (const status of [401, 403, 404, 500]) {
    const response = await note({ data: { PaymentHistory: 10 } }, () => Response.json({ error: { message: 'reddedildi ' + status } }, { status }))
    assert.equal(response.status, status)
    assert.deepEqual(await response.json(), { message: 'reddedildi ' + status })
  }
})

test('the two siblings of the branch are unchanged', async () => {
  const p = proxy(ok)
  assert.equal((await p.call('PUT', 'user-preference', { body: { show_only_my_vehicle_content: true }, authorization: 'Bearer customer-mock' })).status, 200)
  assert.deepEqual(JSON.parse(p.calls[0].init.body), { show_only_my_vehicle_content: true })
  assert.equal((await p.call('PUT', 'user-preference', { body: { show_only_my_vehicle_content: 'yes' }, authorization: 'Bearer customer-mock' })).status, 400)
  assert.equal((await p.call('POST', 'servis-islem-gecikmeleri', { body: { data: { appointmentId: 55 } }, authorization: 'Bearer customer-mock' })).status, 200)
  assert.deepEqual(JSON.parse(p.calls[1].init.body), { data: { appointmentId: 55 } })
  assert.equal((await p.call('POST', 'servis-islem-gecikmeleri', { body: { data: { appointmentId: 0 } }, authorization: 'Bearer customer-mock' })).status, 400)
})
