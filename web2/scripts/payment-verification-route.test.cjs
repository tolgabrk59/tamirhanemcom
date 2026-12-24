// P12 / E28. The callback only wakes the UI. The status route must verify the caller's appointment.
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { appPath } = require('./_paths.cjs')

function compile(file) {
  return ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}
const route = compile(appPath('api/payment/status/route.ts'))
const modules = { 'next/server': { NextResponse: Response } }
for (const name of ['auth', 'paymentReturn']) {
  const exports = {}
  vm.runInNewContext(compile(`${__dirname}/../src/lib/${name}.ts`), { exports, URL })
  modules['@/lib/' + name] = exports
}

function fixture(record, status = 200) {
  const calls = [], exports = {}
  const subject = Buffer.from(JSON.stringify({ id: 7 })).toString('base64url')
  const authorization = `Bearer fixture.${subject}.fixture`
  vm.runInNewContext(route, {
    exports, URL, Buffer, AbortSignal, require: name => modules[name],
    process: { env: { STRAPI_API_URL: 'https://fixture.invalid/api' } },
    async fetch(url, options) {
      calls.push({ url, options })
      return Response.json(record, { status })
    },
  })
  return {
    calls, authorization,
    get(query, signedIn = true) {
      return exports.GET(new Request('https://app.invalid/api/payment/status?' + query, {
        headers: signedIn ? { authorization } : {},
      }))
    },
  }
}

test('payment status requires a session and a canonical reference before any upstream read', async () => {
  const f = fixture({})
  assert.equal((await f.get('appointment=81', false)).status, 401)
  for (const query of ['id=', 'id=0', 'appointment=081', 'appointment=abc']) {
    assert.equal((await f.get(query)).status, 400)
  }
  assert.equal(f.calls.length, 0)
})

test('a consumed payment yields the appointment reference and no reusable bank link', async () => {
  const f = fixture({ status: 'consumed', appointmentId: 81, amount: 10, redirectUrl: 'https://www.nomupay.com.tr/' })
  const response = await f.get('id=32')
  assert.equal(response.status, 200)
  assert.equal(f.calls[0].url, 'https://fixture.invalid/api/payment/pending/32')
  assert.deepEqual(await response.json(), { status: 'consumed', appointmentId: 81, amount: 10, error: null, redirectUrl: null })
})

test('a paid record for a different appointment, missing owner or different customer cannot confirm payment', async () => {
  for (const row of [{ id: 82, user: { id: 7 } }, { id: 81 }, { id: 81, user: { id: 9 } }]) {
    const response = await fixture({ ...row, payment_status: 'paid' }).get('appointment=81')
    assert.equal(response.status, 404)
    assert.equal((await response.json()).payment_status, undefined)
  }
})

test('appointment verification forwards the session, disables redirects and caching, and exposes only the status', async () => {
  for (const state of ['paid', 'awaiting_completion', 'pending']) {
    const f = fixture({ data: { id: 81, attributes: { user: { data: { id: 7 } }, payment_status: state, note: 'private' } } })
    const response = await f.get('appointment=81')
    assert.equal(response.status, 200)
    assert.equal(f.calls.length, 1)
    const { url, options } = f.calls[0]
    assert.equal(url, 'https://fixture.invalid/api/appointments/81')
    assert.equal(options.headers.Authorization, f.authorization)
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.deepEqual(await response.json(), { payment_status: state })
  }
})

test('an upstream outage cannot be interpreted as a settled charge', async () => {
  const response = await fixture({ payment_status: 'paid' }, 503).get('appointment=81')
  assert.equal(response.status, 503)
  assert.equal((await response.json()).payment_status, undefined)
})
