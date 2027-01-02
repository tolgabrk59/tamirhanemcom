// The public read of one business's non-wash discounts (service-discounts/service/:id) through /api/mobil.
const { appPath, srcPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const { readFileSync } = require('node:fs')
function load(path, fetch) {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const out = {}
  new Function('exports', 'require', 'fetch', 'process', code)(out, k => k === '@/lib/serviceMode' ? load(srcPath('src/lib/serviceMode.ts'), fetch) : require(k), fetch, { env: { STRAPI_API_URL: 'https://mock.invalid/api' } })
  return out
}
const now = Date.now()
const day = n => new Date(now + n * 86400000).toISOString()
const row = (more = {}) => ({ id: 3, title: 'Fren bakımı', description: 'Disk değişimi', category: { id: 8, name: 'Fren' }, discount_type: 'percentage', discount_value: 15,
  original_price: 1000, start_date: day(-1), end_date: day(10), is_active: true, ...more })
async function get(strapi, auth) {
  const calls = []
  const { GET } = load(appPath('api/mobil/route.ts'), async (url, init) => { calls.push({ url: String(url), auth: init?.headers?.Authorization }); return strapi(String(url)) })
  const headers = new Headers(auth ? { authorization: auth } : {})
  const res = await GET({ method: 'GET', headers, nextUrl: new URL('https://example.org/api/mobil?path=service-discounts%2Fservice%2F9') })
  return { status: res.status, json: await res.json(), calls }
}

test('a guest reads the list of one business; the proxy sends no token and returns the named fields only', async () => {
  const r = await get(() => Response.json({ data: [{ id: 3, attributes: { ...row(), user: { email: 'private' } } }, { ...row(), id: 4, category: null, original_price: null }] }))
  assert.equal(r.status, 200)
  assert.equal(r.calls.length, 1)
  assert.equal(r.calls[0].url, 'https://mock.invalid/api/service-discounts/service/9')
  assert.equal(r.calls[0].auth, undefined)
  assert.deepEqual(r.json.data, [
    { id: 3, title: 'Fren bakımı', description: 'Disk değişimi', category: 'Fren', discountType: 'percentage', discountValue: 15, originalPrice: 1000, startDate: day(-1), endDate: day(10) },
    { id: 4, title: 'Fren bakımı', description: 'Disk değişimi', category: null, discountType: 'percentage', discountValue: 15, originalPrice: null, startDate: day(-1), endDate: day(10) },
  ])
  assert.doesNotMatch(JSON.stringify(r.json), /private|email|is_active|attributes/)
})

test('inactive, out-of-date, untitled or valueless rows are dropped; an empty list stays empty', async () => {
  const r = await get(() => Response.json({ data: [row(), row({ id: 5, is_active: false }), row({ id: 6, start_date: day(1) }), row({ id: 7, end_date: day(-1) }),
    row({ id: 8, title: '' }), row({ id: 9, discount_value: 0 }), row({ id: 10, discount_type: 'fixed_amount', discount_value: 100, is_active: undefined, start_date: null })] }))
  assert.deepEqual(r.json.data.map(d => d.id), [3, 10])
  assert.equal(r.json.data[1].discountType, 'fixed_amount')
  assert.deepEqual((await get(() => Response.json({ data: [] }))).json.data, [])
})

test('anything but a clean answer is an error, so the page draws no section', async () => {
  // An unknown upstream route stays a 404; everything else is a 502.
  for (const [strapi, status] of [[() => Response.json({}, { status: 404 }), 404], [() => Response.json({ error: { message: 'x' } }, { status: 500 }), 502], [() => new Response('not json', { status: 200 }), 502], [() => Response.json({}), 502], [() => Response.json({ data: { id: 3 } }), 502]]) {
    const r = await get(strapi)
    assert.equal(r.status, status)
    assert.ok(r.json.message)
    assert.doesNotMatch(r.json.message, /x/, 'no upstream detail')
  }
})

test('other service-discount paths keep their rules: "my" needs a session, a malformed id is not found', async () => {
  const { GET } = load(appPath('api/mobil/route.ts'), async () => Response.json({ data: [] }))
  const call = path => GET({ method: 'GET', headers: new Headers(), nextUrl: new URL('https://example.org/api/mobil?path=' + encodeURIComponent(path)) })
  assert.equal((await call('service-discounts/my')).status, 401)
  for (const path of ['service-discounts/service/0', 'service-discounts/service/9a', 'service-discounts/service/', 'service-discounts/service/9/1']) assert.equal((await call(path)).status, 404, path)
})
