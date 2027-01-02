// Park message routes: the plate is checked before it enters a query that carries the server token.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRenderer } = require('./_render.cjs')
const { appPath } = require('./_paths.cjs')

function load(file, upstream) {
  const calls = [], sms = []
  const quiet = { log() {}, error() {}, warn() {} }
  const loaded = createRenderer({
    stubs: { 'next/server': { NextResponse: Response }, '@/lib/netgsm': { sendSMS: async (...args) => { sms.push(args); return { success: true } } } },
    globals: { console: quiet, process: { env: { STRAPI_API_URL: 'https://mock.invalid/api', STRAPI_API_TOKEN: 'server-fixture' } },
      fetch: async (url, options) => { calls.push([new URL(url), options]); return Response.json(upstream(new URL(url)) ?? { data: [] }) } },
  }).load(appPath(file))
  return { loaded, calls, sms }
}
const check = (upstream = () => null) => {
  const { loaded, calls } = load('api/park-mesaj/check-plaka/route.ts', upstream)
  return { calls, run: async plate => loaded.GET(new Request('https://web.invalid/?plaka=' + encodeURIComponent(plate))) }
}
const send = (upstream = () => null) => {
  const { loaded, calls, sms } = load('api/park-mesaj/send/route.ts', upstream)
  return { calls, sms, run: async body => loaded.POST(new Request('https://web.invalid/', { method: 'POST', body: JSON.stringify(body) })) }
}
const GOOD = [['34 abc 123', '34ABC123'], ['06A1234', '06A1234'], ['34 ŞĞ 123', '34ŞĞ123'], ['34 abc 12345', '34ABC12345'], ['MÜ AB 1234E', 'MÜAB1234E'], ['B-MA 1234', 'B-MA1234'],
  ['AB12 CDE', 'AB12CDE'], ['W 12345 AB', 'W12345AB'], ['WEB-1234-5678', 'WEB-1234-5678']]
const BAD = ['34ABC123&populate=*', '34ABC123&filters[id][$gt]=0', '34ABC123#', '%', '34%', '34_BC123', '../users', '34/ABC', '34?ABC', '34ABC=1', '34.ABC', '3', 'A'.repeat(16)]
const MESSAGE = 'Aracınızı çeker misiniz? a&b=c#d'

test('valid plates are normalized, encoded and asked without redirects', async () => {
  for (const [plate, wanted] of GOOD) for (const [name, { calls, run }] of Object.entries({ check: check(), send: send() })) {
    const response = await run(name === 'check' ? plate : { plaka: plate, message: MESSAGE })
    assert.equal(response.status, name === 'check' ? 200 : 404, name + ' ' + plate)
    assert.deepEqual(calls.map(([url]) => [url.pathname, [...url.searchParams]]), [
      ['/api/arac-plakalar', [['filters[plaka][$eq]', wanted], ['filters[is_active][$eq]', 'true']]],
      ['/api/vehicles', [['filters[plate][$contains]', wanted], ['populate', 'user']]],
    ])
    for (const [, options] of calls) assert.deepEqual([options.redirect, options.headers.Authorization], ['error', 'Bearer server-fixture'])
  }
})

test('anything else is a 400 before any request', async () => {
  for (const plate of BAD) for (const [name, { calls, run }] of Object.entries({ check: check(), send: send() })) {
    const response = await run(name === 'check' ? plate : { plaka: plate, message: MESSAGE })
    assert.deepEqual([response.status, (await response.json()).error, calls.length], [400, 'Geçersiz plaka formatı', 0], name + ' ' + plate)
  }
  for (const body of [{ message: MESSAGE }, { plaka: { a: 1 }, message: MESSAGE }, { plaka: '34ABC123', message: ['uzun', 'dizi', 1, 2, 3] }, { plaka: '34ABC123', message: 'kısa' }, { plaka: '34ABC123' }]) {
    const { calls, run } = send()
    assert.deepEqual([(await run(body)).status, calls.length], [400, 0], JSON.stringify(body))
  }
})

test('send: the message stays in the JSON body and the SMS; no request follows a redirect', async () => {
  const { calls, sms, run } = send(url => url.pathname === '/api/vehicles' ? { data: [{ attributes: { plate: '34 ABC 123', user: { data: { id: 9, attributes: {} } } } }] }
    : url.pathname === '/api/users-customers/9' ? { data: { attributes: { phone: '5550000000' } } } : null)
  const response = await run({ plaka: '34 abc 123', message: MESSAGE })
  assert.deepEqual([response.status, (await response.json()).smsSent], [200, true])
  assert.deepEqual(calls.map(([url]) => url.pathname), ['/api/arac-plakalar', '/api/vehicles', '/api/users-customers/9', '/api/park-mesajlari'])
  assert.ok(calls.every(([, options]) => options.redirect === 'error'))
  assert.equal(calls[3][0].search, '')
  assert.deepEqual(JSON.parse(calls[3][1].body).data, { plaka_text: '34ABC123', message: MESSAGE, status: 'sent' })
  assert.equal(sms[0][0], '5550000000')
  assert.ok(sms[0][1].includes(MESSAGE))
})
