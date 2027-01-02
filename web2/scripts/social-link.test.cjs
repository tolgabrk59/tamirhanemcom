// Run from web2 with node --test scripts/social-link.test.cjs
// Linking a Google/Facebook sign-in to an existing password account: the proxy contract of /api/auth/social
// action:'link' and the step's own markup. The step inside the real window runs in social-error.test.cjs.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { appPath } = require('./_paths.cjs')

function load(file, map) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const out = {}
  new Function('exports', 'require', code)(out, k => (k in map ? map[k] : require(k)))
  return out
}

const calls = [], limits = []
let upstream, limited
const { POST } = load(appPath('api/auth/social/route.ts'), {
  'next/server': { NextResponse: { json: (body, init) => ({ status: init.status, headers: init.headers, body }) } },
  '@/lib/rate-limit': { rateLimit: async (_req, preset) => { limits.push(preset); return limited } },
})
const post = body => POST({ json: async () => body })
const session = { success: true, isNewUser: false, jwt: 'j', user: { id: 1, username: 'ayse_y', name: 'Ayşe', surname: 'Yılmaz', email: 'a@b.com', password: 'hash', googleId: 'gid' } }
const LINK_CODES = ['INVALID_REQUEST', 'TOKEN_INVALID', 'WRONG_PASSWORD', 'ACCOUNT_BLOCKED', 'ACCOUNT_NOT_FOUND', 'ALREADY_LINKED', 'PASSWORD_NOT_SET', 'TOO_MANY_ATTEMPTS']
test.beforeEach(() => {
  calls.length = limits.length = 0
  limited = null
  upstream = { status: 200, body: session }
  process.env.WEB_SOCIAL_AUTH_ENABLED = 'true'
  global.fetch = async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); return { ok: upstream.status < 400, status: upstream.status, json: async () => upstream.body } }
})

test('link sends exactly the provider credential and the password, and answers like a sign-in', async () => {
  for (const [provider, credential] of [['google', { idToken: 'g' }], ['facebook', { accessToken: 'f' }]]) {
    calls.length = 0
    const r = await post({ provider, action: 'link', ...credential, password: ' Gizli 1 ', username: 'x', extra: 1 })
    assert.equal(r.status, 200)
    assert.equal(r.headers['Cache-Control'], 'no-store')
    assert.ok(calls[0].url.endsWith('/' + provider + '-auth/link'), calls[0].url)
    assert.deepEqual(calls[0].body, { ...credential, password: ' Gizli 1 ' }, 'the password is passed on as typed')
    const login = await post({ provider, ...credential })
    assert.deepEqual(r.body, login.body, 'same session shape as the sign-in')
    assert.doesNotMatch(JSON.stringify(r.body), /hash|gid/)
  }
})

test('link refuses apple, a missing credential and a password outside 1–200 characters before any upstream call', async () => {
  const link = { provider: 'google', action: 'link', idToken: 'g', password: 'p' }
  const apple = await post({ provider: 'apple', action: 'link', identityToken: 'i', nonce: 'n', password: 'p' })
  assert.equal(apple.status, 400, 'also without any Apple configuration')
  for (const bad of [{ idToken: undefined }, { password: undefined }, { password: '' }, { password: 5 }, { password: ['p'] }, { password: 'x'.repeat(201) }])
    assert.equal((await post({ ...link, ...bad })).status, 400, JSON.stringify(bad).slice(0, 40))
  assert.equal(calls.length, 0)
  assert.equal((await post({ ...link, password: 'x'.repeat(200) })).status, 200)
})

test('only link is rate limited here, and the limit reaches the window as TOO_MANY_ATTEMPTS', async () => {
  limited = { status: 429 }
  assert.equal((await post({ provider: 'google', idToken: 'g' })).status, 200)
  assert.deepEqual(limits, [], 'a sign-in does not touch the limiter')
  calls.length = 0
  const r = await post({ provider: 'google', action: 'link', idToken: 'g', password: 'p' })
  assert.deepEqual([r.status, r.body.code], [429, 'TOO_MANY_ATTEMPTS'])
  assert.deepEqual(limits, ['auth'])
  assert.equal(calls.length, 0)
})

test('a password is forwarded for link only', async () => {
  await post({ provider: 'google', idToken: 'g', password: 'p' })
  await post({ provider: 'google', action: 'bogus', idToken: 'g', password: 'p' })
  await post({ provider: 'google', action: 'register', idToken: 'g', password: 'p', username: 'ayse_y', phone: '5321234567', otpCode: '123456', agreements: { service: true } })
  assert.deepEqual(calls.map(c => c.url.split('/').pop()), ['login', 'login', 'register'])
  for (const c of calls) assert.equal('password' in c.body, false)
})

test('codes pass through an allow list per action; nothing else of the refusal leaves the server', async () => {
  const refuse = (status, body) => { upstream = { status, body: { success: false, message: 'm', email: 'a@b.com', userId: 4, ...body } } }
  for (const code of LINK_CODES) {
    refuse(409, { code })
    const r = await post({ provider: 'google', action: 'link', idToken: 'g', password: 'p' })
    assert.equal(r.status, 409)
    assert.deepEqual(r.body, { message: 'm', code })
    assert.deepEqual((await post({ provider: 'google', idToken: 'g' })).body, { message: 'm' }, code + ' is not a sign-in code')
  }
  refuse(409, { code: 'ACCOUNT_LINK_REQUIRED' })
  assert.deepEqual((await post({ provider: 'google', idToken: 'g' })).body, { message: 'm', code: 'ACCOUNT_LINK_REQUIRED' })
  for (const code of ['DB_ERROR', 'constructor', 7, { a: 1 }, null]) {
    refuse(500, { code })
    assert.deepEqual((await post({ provider: 'google', action: 'link', idToken: 'g', password: 'p' })).body, { message: 'm' })
  }
})

test('a link refusal without a message gets the neutral text of the window, not the sign-in one', async () => {
  upstream = { status: 409, body: { success: false, code: 'ALREADY_LINKED' } }
  const r = await post({ provider: 'facebook', action: 'link', accessToken: 'f', password: 'p' })
  assert.deepEqual(r.body, { message: step.LINK_ERRORS.ALREADY_LINKED('Facebook'), code: 'ALREADY_LINKED' })
  assert.equal(r.body.message, 'Bu Facebook hesabı bağlanamadı. Lütfen şifrenizle giriş yapın.')
})

test('an older backend: the 409 without a code is passed on as before', async () => {
  const message = 'Bu e-posta adresi ile kayıtlı bir hesap zaten var. Lütfen şifrenizle giriş yapın.'
  upstream = { status: 409, body: { success: false, message } }
  const r = await post({ provider: 'google', idToken: 'g' })
  assert.equal(r.status, 409)
  assert.deepEqual(r.body, { message })
})

test('link never turns into a registration: an answer without a session is refused', async () => {
  upstream = { status: 200, body: { success: true, isNewUser: true, googleProfile: { email: 'a@b.com' } } }
  const r = await post({ provider: 'google', action: 'link', idToken: 'g', password: 'p' })
  assert.equal(r.status, 502)
  assert.equal(r.body.isNewUser, undefined)
})

const step = load('src/components/shared/SocialLink.tsx', {
  '@/components/icons': new Proxy({}, { get: () => () => null }),
  '@/components/icons/mobil': new Proxy({}, { get: () => () => null }),
  '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
})
const html = props => renderToStaticMarkup(React.createElement(step.default, { busy: false, onSubmit() {}, onForgot() {}, onCancel() {}, ...props }))

test('the step: labelled password field, three buttons, errors tied to the field or in the box', () => {
  const plain = html({})
  assert.match(plain, /<label for="social-link-password"[^>]*>Şifre<\/label>/)
  assert.match(plain, /<input(?=[^>]*id="social-link-password")(?=[^>]*type="password")(?=[^>]*autoComplete="current-password")/i)
  for (const name of ['Bağla ve giriş yap', 'Şifremi unuttum', 'Vazgeç', 'aria-label="Şifreyi göster"']) assert.ok(plain.includes(name), name)
  assert.doesNotMatch(plain, /role="alert"|aria-invalid|gradient/)
  const wrong = html({ code: 'WRONG_PASSWORD', error: step.LINK_ERRORS.WRONG_PASSWORD('Google') })
  assert.match(wrong, /aria-invalid="true" aria-describedby="social-link-error"/)
  assert.match(wrong, /<p id="social-link-error" role="alert"[^>]*>Şifre hatalı\.<\/p>/)
  const many = html({ code: 'TOO_MANY_ATTEMPTS', error: 'Bekleyin' })
  assert.match(many, /<div role="alert"/)
  assert.doesNotMatch(many, /aria-invalid/)
  const forgot = markup => /<button[^>]*class="([^"]*)"[^>]*>Şifremi unuttum/.exec(markup)[1]
  assert.match(forgot(html({ code: 'PASSWORD_NOT_SET', error: 'x' })), /border-brand-500/)
  assert.doesNotMatch(forgot(plain), /border-brand-500/)
  assert.match(forgot(plain), /(^| )text-amber-800 .*dark:text-brand-500/, 'readable on the light theme, brand yellow on the dark one')
  assert.match(html({ busy: true }), /disabled=""[^>]*>Bağlanıyor\.\.\./)
})

test('every code of the contract has its own Turkish text', () => {
  assert.deepEqual(Object.keys(step.LINK_ERRORS).sort(), [...LINK_CODES].sort())
  assert.match(step.LINK_ERRORS.TOKEN_INVALID('Facebook'), /“Facebook ile devam et” düğmesine yeniden basın/)
})

test('ALREADY_LINKED shows the text of the server, or a neutral one when it is missing or unusable', () => {
  const text = message => step.LINK_ERRORS.ALREADY_LINKED('Google', message)
  assert.equal(text('  Bu e-postayla birden çok hesap var. Destek ile iletişime geçin. '), 'Bu e-postayla birden çok hesap var. Destek ile iletişime geçin.')
  assert.equal(text('x'.repeat(200)), 'x'.repeat(200))
  for (const bad of [undefined, null, '', '   ', 7, { a: 1 }, 'x'.repeat(201)])
    assert.equal(text(bad), 'Bu Google hesabı bağlanamadı. Lütfen şifrenizle giriş yapın.')
  assert.equal(step.LINK_ERRORS.WRONG_PASSWORD('Google', 'sunucu'), 'Şifre hatalı.', 'the other codes keep their own text')
})
