// Campaign eligibility asked of the server — user decision 2026-12-25. Mobile hooks/useWashHomeCampaigns.ts:79-104 asks
// GET /wash-home-campaigns/:id/eligibility (types/washHomeCampaign.ts:83-92: {eligible, reason?, campaign?, discount?});
// backend custom-routes.js:74-83 is auth:false and reads the signed-in user from the token, the controller
// (wash-home-campaign.js:459-565) only counts, it writes nothing. On the web: one query when a signed-in customer moves
// from a campaign to booking; the local rule (discountRights.ts) stays the first filter; eligible:false is final and its
// reason is shown; a failed query is "unknown" and the screen keeps today's behavior; a guest is never asked.
// Run: node --test scripts/campaign-eligibility.test.cjs
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const ts = require('typescript')
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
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

test('proxy: GET wash-home-campaigns/:id/eligibility forwards the session and answers {eligible, reason, discount}; the campaign entity is not passed on', async () => {
  const { call, calls } = proxy(() => Response.json({ eligible: true, campaign: { id: 12, title: 'İlk yıkama', service: { data: { id: 51 } } }, discount: { type: 'percentage', value: 10, maxAmount: 50 } }))
  const response = await call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer customer-mock' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { eligible: true, reason: null, discount: { type: 'percentage', value: 10, maxAmount: 50 } })
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.endsWith('/wash-home-campaigns/12/eligibility'), calls[0].url)
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer customer-mock', 'the signed-in session decides, never a server token')
  assert.equal(calls[0].init.body, undefined, 'a query, nothing is written')
  const denied = await proxy(() => Response.json({ eligible: false, reason: 'Bu kampanyayı daha önce kullandınız' })).call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer customer-mock' })
  assert.equal(denied.status, 200)
  assert.deepEqual(await denied.json(), { eligible: false, reason: 'Bu kampanyayı daha önce kullandınız', discount: null })
})

test('proxy: an upstream refusal keeps its status and message; a reply that is not an eligibility answer is a 502', async () => {
  const missing = await proxy(() => Response.json({ error: { status: 404, name: 'NotFoundError', message: 'Kampanya bulunamadı' } }, { status: 404 })).call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer customer-mock' })
  assert.equal(missing.status, 404)
  assert.equal((await missing.json()).message, 'Kampanya bulunamadı')
  const forbidden = await proxy(() => Response.json({ error: { message: 'Forbidden' } }, { status: 403 })).call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer guest-mock' })
  assert.equal(forbidden.status, 403, 'not turned into a decision')
  for (const reply of [{}, { eligible: 'yes' }, null, { eligible: 1 }, { data: { eligible: true } }]) {
    assert.equal((await proxy(() => Response.json(reply)).call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer customer-mock' })).status, 502, JSON.stringify(reply))
  }
  assert.equal((await proxy(() => new Response('<html>', { status: 200 })).call('GET', 'wash-home-campaigns/12/eligibility', { authorization: 'Bearer customer-mock' })).status, 502)
})

test('proxy: the eligibility route needs a session and a numeric id; no other method; the neighbours are untouched', async () => {
  const { call, calls } = proxy(() => { throw Error('asked') })
  const anonymous = await call('GET', 'wash-home-campaigns/12/eligibility')
  assert.equal(anonymous.status, 401)
  assert.deepEqual(await anonymous.json(), { message: 'Giriş yapın' })
  for (const [method, query] of [['POST', 'wash-home-campaigns/12/eligibility'], ['GET', 'wash-home-campaigns/ab/eligibility'], ['GET', 'wash-home-campaigns/0/eligibility'], ['GET', 'wash-home-campaigns/12/eligibility/x'], ['GET', 'wash-home-campaigns/12/conversion']]) {
    assert.equal((await call(method, query, { authorization: 'Bearer customer-mock' })).status, 404, method + ' ' + query)
  }
  assert.equal(calls.length, 0)
})

// ---- the helper (src/lib/campaignEligibility.ts) ----
function helper() {
  const bag = { th_user: JSON.stringify({ jwt: 'customer-own', id: 14 }) }
  const requests = []
  const r = createRenderer({
    globals: {
      localStorage: { getItem: key => bag[key] ?? null, setItem: (key, value) => { bag[key] = String(value) }, removeItem: key => { delete bag[key] } },
      AbortSignal, Date,
      fetch: async (url, init) => {
        requests.push({ url, init })
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ eligible: false, reason: 'Bu serviste ilk yıkama hakkını kullandın' }) }
      },
      window: { dispatchEvent() {} }, Event: class {}, CustomEvent: class {},
    },
  })
  return { mod: r.load(srcPath('src/lib/campaignEligibility.ts')), requests, bag }
}

test('serverEligibility: one GET with the session for a signed-in customer; a guest or a bad id is never asked', async () => {
  const asked = []
  const { mod } = helper()
  const ask = async (route, jwt) => { asked.push([route, jwt]); return { eligible: false, reason: 'Bu kampanyayı daha önce kullandınız', campaign: { id: 12 }, discount: undefined } }
  assert.deepEqual(await mod.serverEligibility(12, 'customer-own', ask), { state: 'denied', reason: 'Bu kampanyayı daha önce kullandınız', discount: null })
  assert.deepEqual(asked, [['wash-home-campaigns/12/eligibility', 'customer-own']])
  assert.deepEqual(await mod.serverEligibility(12, '', ask), mod.UNKNOWN, 'a guest is never asked')
  assert.deepEqual(await mod.serverEligibility(0, 'customer-own', ask), mod.UNKNOWN)
  assert.deepEqual(await mod.serverEligibility(1.5, 'customer-own', ask), mod.UNKNOWN)
  assert.equal(asked.length, 1)
})

test('serverEligibility: allowed keeps the discount; a failed or malformed answer is unknown, so the screen keeps its own rule', async () => {
  const { mod } = helper()
  assert.deepEqual(
    await mod.serverEligibility(12, 'customer-own', async () => ({ eligible: true, campaign: { id: 12 }, discount: { type: 'fixed_amount', value: '75', maxAmount: null } })),
    { state: 'allowed', reason: null, discount: { type: 'fixed_amount', value: 75, maxAmount: null } },
  )
  assert.deepEqual(await mod.serverEligibility(12, 'customer-own', async () => ({ eligible: false })), { state: 'denied', reason: 'Bu kampanya şu anda kullanılamıyor.', discount: null })
  const failures = [async () => { throw Error('ağ') }, async () => { throw Object.assign(Error('yanıt'), { status: 502 }) }, async () => ({}), async () => ({ eligible: 'yes' }), async () => null]
  for (const ask of failures) assert.deepEqual(await mod.serverEligibility(12, 'customer-own', ask), mod.UNKNOWN, 'a failed query is never a refusal')
})

test('serverEligibility: by default the query is the gateway GET with the session, ten seconds like the mobile hook', async () => {
  const { mod, requests } = helper()
  const verdict = await mod.serverEligibility(12, 'customer-own')
  assert.deepEqual(verdict, { state: 'denied', reason: 'Bu serviste ilk yıkama hakkını kullandın', discount: null })
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/api/mobil?path=wash-home-campaigns%2F12%2Feligibility')
  assert.equal(requests[0].init.method, 'GET')
  assert.equal(requests[0].init.headers.Authorization, 'Bearer customer-own')
  assert.equal(requests[0].init.cache, 'no-store')
  assert.ok(requests[0].init.signal, 'a timeout signal')
})
