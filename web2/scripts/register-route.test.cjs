const { srcPath } = require('./_paths.cjs')
// Sign-up route: conflicts are asked from Strapi's public availability endpoints (no server key), before the
// single-use SMS code is spent. Run: node --test scripts/register-route.test.cjs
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
const ROUTE = 'src/app/api/auth/register/route.ts'
const rules = load('src/lib/authRules.ts')
const phoneRules = load('src/lib/phone.ts')
const VERSIONS = { 'kullanici-sozlesmesi': 'v1.5', kvkk: 'v1.3', 'gizlilik-politikasi': 'v1.2', 'iptal-iade': 'v1.2', 'acik-riza': 'v1.2', etk: 'v1.4' }
const JWT = 'yeni-kullanici-jwt', RECEIPT = 'makbuz-1', PASSWORD = 'gizli-parola'
const FORM = {
  firstName: 'Ayşe', lastName: 'Yılmaz', username: 'ayse_y', email: '', phone: '532 123 45 67', password: PASSWORD, passwordRepeat: PASSWORD,
  birthDate: '1990-05-15', code: '123456', consents: { terms: true, kvkk: true, explicit: false, marketing: true },
}
const json = (data, status = 200) => () => new Response(JSON.stringify(data), { status })
const FREE = json({ available: true, format_valid: true })
const PHONE_TAKEN = json({ available: false, reason: 'Bu telefon numarası zaten kayıtlı', format_valid: true, normalized: '5321234567' })
const NAME_TAKEN = json({ available: false, reason: 'Bu kullanıcı adı zaten kullanılıyor', format_valid: true })
const STRAPI_TAKEN = json({ data: null, error: { status: 400, name: 'ApplicationError', message: 'Email or Username are already taken', details: {} } }, 400)
const CREATED = json({ jwt: JWT, user: { id: 30, username: 'ayse_y', email: 'ayse_y@temp.com' } })

// Fake Strapi keyed by path; unlisted paths answer the happy path. Every run checks that no request carries a
// server key: the only Authorization header is the new user's own JWT, and only after the account exists.
async function register(answers = {}, form = {}) {
  const calls = [], logs = []
  const log = (...args) => logs.push(args)
  const strapi = {
    '/api/auth/check-phone': FREE,
    '/api/auth/check-username': FREE,
    '/api/otp/verify': json({ success: true, message: 'Telefon numarası doğrulandı', verification_token: RECEIPT }),
    '/api/auth/local/register': CREATED,
    '/api/users/30': json({ id: 30 }),
    '/api/referrals/apply': json({ success: true }),
    ...answers,
  }
  const { POST } = load(ROUTE, {
    'next/server': { NextResponse: Response },
    '@/lib/rate-limit': { rateLimit: async () => null },
    '@/lib/phone': phoneRules,
    '@/lib/legal': { getActiveLegalVersions: async () => VERSIONS },
    '@/lib/authRules': rules,
  }, {
    fetch: async (url, init = {}) => {
      const { pathname, searchParams } = new URL(url)
      calls.push({ path: pathname, value: searchParams.get('value'), method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined })
      return strapi[pathname]()
    },
    console: { log, error: log, warn: log, info: log, debug: log },
  })
  const res = await POST(new Request('http://localhost/api/auth/register', { method: 'POST', headers: { 'user-agent': 'test-agent' }, body: JSON.stringify({ ...FORM, ...form }) }))
  const authorized = calls.filter(call => call.headers.Authorization)
  assert.deepEqual(authorized.map(call => [call.path, call.headers.Authorization]), authorized.map(call => [call.path, 'Bearer ' + JWT]), 'the only bearer is the new user\'s own JWT')
  assert.ok(authorized.every(call => calls.indexOf(call) > calls.findIndex(c => c.path === '/api/auth/local/register')), 'nothing is authorized before the account exists')
  return { status: res.status, data: await res.json(), calls, paths: calls.map(call => call.path), logs }
}
const spent = result => result.paths.includes('/api/otp/verify')

test('the route holds no server key and does not read the users collection', () => {
  const source = fs.readFileSync(srcPath(ROUTE), 'utf8')
  assert.doesNotMatch(source, /STRAPI_API_TOKEN|STRAPI_TOKEN|adminHeaders/)
  assert.doesNotMatch(source, /\/users\?/)
})

test('new user: checks, then the code, then an unauthenticated register and the profile with the user\'s own JWT', async () => {
  const { status, data, calls, paths, logs } = await register()
  assert.equal(status, 200)
  assert.deepEqual(data, { success: true, jwt: JWT, user: { id: 30, username: 'ayse_y', email: 'ayse_y@temp.com', phone: '5321234567', name: 'Ayşe Yılmaz', firstName: 'Ayşe', lastName: 'Yılmaz' } })
  assert.deepEqual(paths.slice(0, 2).sort(), ['/api/auth/check-phone', '/api/auth/check-username'])
  assert.deepEqual(paths.slice(2), ['/api/otp/verify', '/api/auth/local/register', '/api/users/30'])
  assert.deepEqual(calls.slice(0, 2).map(call => [call.path, call.method, call.value]).sort(), [['/api/auth/check-phone', 'GET', '5321234567'], ['/api/auth/check-username', 'GET', 'ayse_y']])
  assert.deepEqual(calls[2].body, { phone: '5321234567', code: '123456' })
  const sent = calls[3]
  assert.equal(sent.method, 'POST')
  assert.equal(sent.headers.Authorization, undefined)
  assert.equal(sent.headers['User-Agent'], 'test-agent')
  const { consents, ...account } = sent.body
  assert.deepEqual(account, { username: 'ayse_y', email: 'ayse_y@temp.com', password: PASSWORD, phone: '5321234567', fullName: 'Ayşe Yılmaz', name: 'Ayşe', surname: 'Yılmaz', birthDate: '1990-05-15', phone_verification_token: RECEIPT })
  assert.deepEqual(consents.map(row => [row.type, row.version, row.accepted]), [['terms', 'v1.5', true], ['kvkk', 'v1.3', true], ['privacy', 'v1.2', true], ['refund_policy', 'v1.2', true], ['explicit', 'v1.2', false], ['marketing', 'v1.4', true]])
  assert.deepEqual([calls[4].method, calls[4].headers.Authorization, calls[4].body], ['PUT', 'Bearer ' + JWT, { name: 'Ayşe', surname: 'Yılmaz', fullName: 'Ayşe Yılmaz', birthDate: '1990-05-15' }])
  assert.deepEqual(logs, [])
})

test('registered phone: 409 with the backend text, the SMS code is not spent and no account is asked for', async () => {
  const result = await register({ '/api/auth/check-phone': PHONE_TAKEN })
  assert.deepEqual([result.status, result.data], [409, { success: false, error: 'Bu telefon numarası zaten kayıtlı' }])
  assert.equal(spent(result), false)
  assert.equal(result.paths.includes('/api/auth/local/register'), false)
})

test('taken username: 409 with the backend text, the SMS code is not spent', async () => {
  const result = await register({ '/api/auth/check-username': NAME_TAKEN })
  assert.deepEqual([result.status, result.data], [409, { success: false, error: 'Bu kullanıcı adı zaten kullanılıyor' }])
  assert.equal(spent(result), false)
  assert.equal(result.paths.includes('/api/auth/local/register'), false)
})

test('phone and username both taken: the phone is reported first', async () => {
  const result = await register({ '/api/auth/check-phone': PHONE_TAKEN, '/api/auth/check-username': NAME_TAKEN })
  assert.deepEqual([result.status, result.data.error], [409, 'Bu telefon numarası zaten kayıtlı'])
})

test('reserved username: 400 with the reason, the SMS code is not spent', async () => {
  const result = await register({ '/api/auth/check-username': json({ available: false, reason: 'Bu kullanıcı adı sistem tarafından rezerve', format_valid: false }) }, { username: 'destek' })
  assert.deepEqual([result.status, result.data], [400, { success: false, error: 'Kullanıcı adı: Bu kullanıcı adı sistem tarafından rezerve' }])
  assert.equal(spent(result), false)
})

test('registered e-mail: only Strapi can tell, after the code is spent; 409 with the e-mail text', async () => {
  const result = await register({ '/api/auth/local/register': STRAPI_TAKEN }, { email: 'Ayse@Example.com' })
  assert.deepEqual([result.status, result.data], [409, { success: false, error: 'Bu e-posta adresi zaten kayıtlı' }])
  assert.equal(spent(result), true, 'there is no public e-mail check: the code is verified before Strapi refuses')
  assert.equal(result.calls.find(call => call.path === '/api/auth/local/register').body.email, 'ayse@example.com')
  assert.equal(result.paths.includes('/api/users/30'), false)
})

test('username taken between the check and the register (no e-mail typed): 409 with the mobile username text', async () => {
  const result = await register({ '/api/auth/local/register': STRAPI_TAKEN })
  assert.deepEqual([result.status, result.data], [409, { success: false, error: 'Bu kullanıcı adı zaten kullanılıyor' }])
})

test('fail-closed: username check unanswered while Strapi would refuse the username: 503 before the code, not the username text', async () => {
  const result = await register({ '/api/auth/check-username': json({}, 502), '/api/auth/local/register': STRAPI_TAKEN }, { email: 'a@b.co' })
  assert.deepEqual([result.status, result.data], [503, { success: false, error: rules.CHECK_UNREACHABLE }])
  assert.equal(spent(result), false)
})

// Fail-closed: an unanswered check (429, 502, network, timeout, odd body) stops the registration before the code.
const UNANSWERED = {
  429: json({ available: false, reason: 'Cok fazla deneme yapildi.', format_valid: true, rate_limited: true }, 429),
  502: () => new Response('<html>', { status: 502 }),
  network: () => Promise.reject(new TypeError('fetch failed')),
  'broken JSON': () => new Response('{bozuk'),
  'no available field': json({ data: [] }),
  timeout: () => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000)),
}
test('availability unanswered (429, 502, network, timeout, odd body): 503, the code is not spent, no account is asked for', async () => {
  for (const [name, answer] of Object.entries(UNANSWERED)) {
    const result = await register({ '/api/auth/check-phone': answer, '/api/auth/check-username': answer })
    assert.deepEqual([result.status, result.data], [503, { success: false, error: rules.CHECK_UNREACHABLE }], name)
    assert.equal(spent(result), false, name)
    assert.equal(result.paths.includes('/api/auth/local/register'), false, name)
  }
})
test('fail-closed for the username alone: phone available, username check unanswered: 503, the code is not spent', async () => {
  for (const [name, answer] of Object.entries(UNANSWERED)) {
    const result = await register({ '/api/auth/check-username': answer })
    assert.deepEqual([result.status, result.data], [503, { success: false, error: rules.CHECK_UNREACHABLE }], name)
    assert.equal(spent(result), false, name)
  }
})
test('a definite refusal wins over an unanswered check: phone taken + username unreachable, and the reverse', async () => {
  const a = await register({ '/api/auth/check-phone': PHONE_TAKEN, '/api/auth/check-username': UNANSWERED[502] })
  assert.deepEqual([a.status, a.data.error, spent(a)], [409, 'Bu telefon numaras\u0131 zaten kay\u0131tl\u0131', false])
  const b = await register({ '/api/auth/check-phone': UNANSWERED[502], '/api/auth/check-username': NAME_TAKEN })
  assert.deepEqual([b.status, b.data.error, spent(b)], [409, 'Bu kullan\u0131c\u0131 ad\u0131 zaten kullan\u0131l\u0131yor', false])
})

// Risk (a) closed: an unanswered check no longer spends the code of a number Strapi already has.
test('RISK a (closed): check rate-limited (429) for a number Strapi already has: 503, the code is not spent', async () => {
  const result = await register({ '/api/auth/check-phone': UNANSWERED[429], '/api/auth/local/register': STRAPI_TAKEN })
  assert.deepEqual([result.status, result.data], [503, { success: false, error: rules.CHECK_UNREACHABLE }])
  assert.equal(spent(result), false)
})
// Risk (b) closed for a silent check: no account unless the phone was just answered "available".
test('RISK b (closed): the public phone check cannot answer (429, 502, network): 503, no account', async () => {
  for (const [name, answer] of Object.entries({ 429: UNANSWERED[429], 502: UNANSWERED[502], network: UNANSWERED.network })) {
    const result = await register({ '/api/auth/check-phone': answer, '/api/auth/local/register': CREATED })
    assert.equal(result.status, 503, name)
    assert.equal(result.paths.includes('/api/auth/local/register'), false, name)
  }
})
test('RISK b (closed): with a "taken" answer the route stops before the code and asks no account', async () => {
  const result = await register({ '/api/auth/check-phone': PHONE_TAKEN, '/api/auth/local/register': CREATED })
  assert.equal(result.status, 409)
  assert.equal(spent(result), false)
  assert.equal(result.paths.includes('/api/auth/local/register'), false)
})
// Still open on the web2 side: Strapi's register does not check the phone, so a number registered by someone else
// between the "available" answer and the code verification yields a second account. Needs a Strapi-side guard.
test('RISK b (open): the number registered by someone else between the check and the code: a second account with the same phone', async () => {
  const result = await register({ '/api/auth/local/register': CREATED })
  assert.equal(result.data.success, true)
  assert.equal(result.calls.find(call => call.path === '/api/auth/local/register').body.phone, '5321234567')
})

test('wrong SMS code: 400 with the backend text and no account is asked for', async () => {
  const result = await register({ '/api/otp/verify': json({ success: false, message: 'Yanlış kod. 4 deneme hakkınız kaldı.', remainingAttempts: 4 }, 400) })
  assert.deepEqual([result.status, result.data], [400, { success: false, error: 'Yanlış kod. 4 deneme hakkınız kaldı.' }])
  assert.equal(result.paths.includes('/api/auth/local/register'), false)
})

test('unverified phone at Strapi: its text is passed on with 400', async () => {
  const text = 'Telefon numarası doğrulanmadı. Lütfen SMS ile gelen kodu doğrulayın.'
  const result = await register({ '/api/auth/local/register': json({ data: null, error: { status: 400, message: text } }, 400) })
  assert.deepEqual([result.status, result.data], [400, { success: false, error: text }])
})

test('invalid form: 400 before any request', async () => {
  for (const [form, error] of [[{ phone: '4321234567' }, 'Geçerli bir telefon numarası girin'], [{ email: 'a@b' }, 'Geçerli bir e-posta girin.'], [{ code: '12345' }, rules.OTP_LENGTH_ERROR], [{ username: 'abcd' }, 'Kullanıcı adı en az 5 karakter olmalı']]) {
    const result = await register({}, form)
    assert.deepEqual([result.status, result.data, result.calls.length], [400, { success: false, error }, 0])
  }
})
