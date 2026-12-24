const { srcPath } = require('./_paths.cjs')
// Password login route: an outage is not reported as a wrong password. Run: node --test scripts/login-route.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file, mocks = {}, globals = {}) {
  const out = {}
  const code = ts.transpileModule(fs.readFileSync(srcPath(file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function('exports', 'require', ...Object.keys(globals), code)(out, name => mocks[name] ?? require(name), ...Object.values(globals))
  return out
}
const rules = load('src/lib/authRules.ts')
const OUTAGE = { success: false, error: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.' }
const WRONG = { success: false, error: 'Kullanıcı adı veya şifre hatalı.' }
const PASSWORD = 'gizli-parola', JWT = 'gizli-jwt', USERNAME = 'gizli-kullanici'
const user = { id: 7, username: USERNAME, email: 'a@b.test' }
const me = { ...user, name: 'Ayşe', surname: 'Yılmaz', phone: '5551112233', adress: 'Çorlu' }
const json = (data, status = 200) => () => new Response(JSON.stringify(data), { status })
const session = json({ jwt: JWT, user })
const reject = error => () => Promise.reject(error)

// Every run also checks: no-store answer, both Strapi calls guarded, nothing written to the log.
async function login(local, meAnswer = json(me), body = JSON.stringify({ identifier: ` ${USERNAME} `, password: PASSWORD })) {
  const calls = [], logs = [], timeouts = []
  const log = (...args) => logs.push(args)
  const { POST } = load('src/app/api/auth/login/route.ts', {
    'next/server': { NextResponse: Response }, '@/lib/authRules': rules,
  }, {
    fetch: async (url, init) => { calls.push({ url, ...init }); return (url.endsWith('/users/me') ? meAnswer : local)() },
    console: { log, error: log, warn: log, info: log, debug: log },
    AbortSignal: { timeout: ms => { timeouts.push(ms); return AbortSignal.timeout(ms) } },
  })
  const res = await POST(new Request('http://localhost/api/auth/login', { method: 'POST', body }))
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  for (const call of calls) {
    assert.equal(call.cache, 'no-store')
    assert.equal(call.redirect, 'error')
    assert.ok(call.signal instanceof AbortSignal)
  }
  assert.deepEqual(timeouts, calls.map(() => 8000))
  assert.deepEqual(logs, [], 'nothing is logged')
  return { status: res.status, data: await res.json(), calls }
}

test('success: the trimmed identifier is sent and every field of the answer is kept', async () => {
  const { status, data, calls } = await login(session)
  assert.equal(status, 200)
  assert.deepEqual(data, { success: true, jwt: JWT, user: { id: 7, username: USERNAME, email: 'a@b.test', name: 'Ayşe Yılmaz', firstName: 'Ayşe', lastName: 'Yılmaz', phone: '5551112233', adress: 'Çorlu' } })
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/api/auth/local', '/api/users/me'])
  assert.deepEqual(JSON.parse(calls[0].body), { identifier: USERNAME, password: PASSWORD })
  assert.equal(calls[1].headers.Authorization, 'Bearer ' + JWT)
})

test('4xx: 401 with the mapped text; 429 stays 429', async () => {
  const strapiError = (message, status) => json({ data: null, error: { status, message } }, status)
  for (const [answer, status, data] of [
    [strapiError('Invalid identifier or password', 400), 401, WRONG],
    [strapiError('Your account has been blocked by an administrator', 403), 401, { success: false, error: 'Hesabınız engellenmiş. Lütfen destek ile iletişime geçin.' }],
    [() => new Response('<html>', { status: 400 }), 401, WRONG],
    [strapiError('Too many requests, please try again later.', 429), 429, { success: false, error: 'Çok fazla deneme yaptınız. Lütfen biraz bekleyin.' }],
  ]) {
    const result = await login(answer)
    assert.deepEqual([result.status, result.data], [status, data])
    assert.equal(result.calls.length, 1)
  }
})

test('outage: 503 with the unexpected-error text, never "wrong password"', async () => {
  const cases = {
    '500 with an empty body': () => new Response('', { status: 500 }),
    '502 HTML': () => new Response('<html>', { status: 502 }),
    '500 with a credential-like text': json({ error: { message: 'Invalid identifier' } }, 500),
    'network error or refused redirect': reject(new TypeError('fetch failed')),
    timeout: reject(new DOMException('timed out', 'TimeoutError')),
    'an unfollowed redirect': () => new Response(null, { status: 302 }),
    '200 with broken JSON': () => new Response('{bozuk'),
    '200 null': json(null),
    '200 without jwt': json({ user }),
    '200 without user': json({ jwt: JWT }),
  }
  for (const [name, answer] of Object.entries(cases)) {
    const { status, data, calls } = await login(answer)
    assert.deepEqual([status, data], [503, OUTAGE], name)
    assert.equal(calls.length, 1, name)
  }
})

test('/users/me failure: the login goes on with the user of the first answer', async () => {
  const expected = { success: true, jwt: JWT, user: { id: 7, username: USERNAME, email: 'a@b.test', name: USERNAME, firstName: '', lastName: '', phone: '', adress: '' } }
  for (const answer of [() => new Response('', { status: 500 }), reject(new TypeError('fetch failed')), () => new Response('{bozuk'), json(null)]) {
    const { status, data } = await login(session, answer)
    assert.deepEqual([status, data], [200, expected])
  }
})

test('invalid request: 400 and nothing is sent to Strapi', async () => {
  for (const body of ['{bozuk', '', 'null', '{}', JSON.stringify({ identifier: 'a', password: 5 }), JSON.stringify({ identifier: ' ', password: 'x' }), JSON.stringify({ identifier: 'a', password: '' }), JSON.stringify({ identifier: 'a'.repeat(257), password: 'x' })]) {
    const { status, data, calls } = await login(session, undefined, body)
    assert.equal(status, 400, body)
    assert.equal(data.success, false)
    assert.equal(calls.length, 0)
  }
})
