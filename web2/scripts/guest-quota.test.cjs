// Guest session on the web — user decision 2026-12-25. A visitor without an account gets a guest JWT like the app
// (contexts/AuthContext.tsx:159-200 getOrCreateGuestToken; utils/apiClient.ts:94-100 sends it on every call), with the
// web's own limits: only on a panel page and only on the visitor's first real interaction (a page that merely loads makes
// none, so browser bots make none), never on the public site; one flight at a time; the stored 7-day JWT (backend
// guest-auth.js:82) is reused across tabs; a 429 is not retried before Retry-After has passed and nothing tries to get
// around the quota (guest-auth.js:9-10: 10 per IP per 10 minutes, 120 an hour, shared with the app's own guests); no page
// waits for it. The record lives in th_guest, apart from th_user: token() still means a signed-in account only. It is
// not sent once its 7 days are over (counted from the record's own time) and it is dropped only when the server refuses
// that record itself: a 401 of a request that carried it, which account confirms. A 403 is the endpoint refusing the
// guest role and never drops it — dropping on it made every interaction on such a page produce a new guest.
// Run: node --test scripts/guest-quota.test.cjs
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const h = React.createElement
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText

// ---- the proxy ----
/** Strapi is mocked: the route runs with that fetch; call(method, path) is one request to /api/mobil. */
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

test('proxy: POST guest-auth/login asks Strapi once, empty body, no Authorization whoever the client is; the reply is the guest JWT', async () => {
  const { call, calls } = proxy(() => Response.json({ jwt: 'a.b.c', user: { id: 81, username: 'Misafir_1', type: 'guest' }, message: 'Guest kullanıcı başarıyla oluşturuldu' }))
  const response = await call('POST', 'guest-auth/login', { body: {}, authorization: 'Bearer whatever-the-client-has' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { jwt: 'a.b.c', user: { id: 81 } })
  assert.equal(calls.length, 1, 'one guest is one quota unit: one request')
  assert.ok(calls[0].url.endsWith('/guest-auth/login'), calls[0].url)
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.body, '{}', 'mobile sends {} (AuthContext.tsx:167)')
  assert.equal(calls[0].init.headers.Authorization, undefined, 'a token the client sent is not forwarded')
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
})

test('proxy: a 429 keeps its status and Retry-After; another refusal keeps its own status; a reply without a JWT is a 502', async () => {
  const limited = proxy(() => Response.json({ error: { message: 'Çok fazla misafir oturumu isteği. Lütfen biraz sonra tekrar deneyin.' } }, { status: 429, headers: { 'Retry-After': '77' } }))
  const tooMany = await limited.call('POST', 'guest-auth/login', { body: {} })
  assert.equal(tooMany.status, 429)
  assert.equal(tooMany.headers.get('retry-after'), '77', 'the client waits this out')
  const refused = proxy(() => Response.json({ error: { message: 'Guest kullanıcı oluşturulamadı' } }, { status: 400 }))
  const bad = await refused.call('POST', 'guest-auth/login', { body: {} })
  assert.equal(bad.status, 400)
  assert.equal((await bad.json()).message, 'Guest kullanıcı oluşturulamadı')
  const noLimit = proxy(() => Response.json({}, { status: 429 }))
  assert.equal((await noLimit.call('POST', 'guest-auth/login')).status, 429, 'a 429 without Retry-After stays a 429')
  for (const reply of [{ jwt: '', user: { id: 81 } }, { jwt: 'a.b.c', user: {} }, { jwt: 'a.b.c' }, { user: { id: 81 } }, { jwt: 'a.b.c', user: { id: 0 } }]) {
    assert.equal((await proxy(() => Response.json(reply)).call('POST', 'guest-auth/login')).status, 502, JSON.stringify(reply))
  }
  assert.equal((await proxy(() => new Response('<html>', { status: 200 })).call('POST', 'guest-auth/login')).status, 502, 'not JSON')
})

test('proxy: GET guest-auth/login and every other guest-auth path stay 404 — Strapi is not asked', async () => {
  const { call, calls } = proxy(() => { throw Error('asked') })
  assert.equal((await call('GET', 'guest-auth/login')).status, 404)
  assert.equal((await call('POST', 'guest-auth/active')).status, 404)
  assert.equal((await call('DELETE', 'guest-auth/cleanup')).status, 404)
  assert.equal(calls.length, 0)
})

// ---- the client (src/lib/mobil.ts) ----
const guestRecord = JSON.stringify({ jwt: 'guest-7d', id: 81, at: 1 })
const accountOk = { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ id: 81, services: [], service: null }) }
const guestReply = (jwt = 'guest.a.b') => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ jwt, user: { id: 81 } }) })
const refused = (status, retryAfter) => ({
  status, ok: false, headers: { get: name => String(name).toLowerCase() === 'retry-after' && retryAfter ? String(retryAfter) : null }, json: async () => ({ message: 'x' }),
})
/** The real mobil.ts with a localStorage bag, a fake clock and a fetch that answers in order (a function throws or returns the reply);
 *  `reply` answers every call once `answers` is used up (undefined: the default). */
function client({ stored = {}, signed = '', answers = [], bag = {}, reply } = {}) {
  Object.assign(bag, { ...(signed ? { th_user: JSON.stringify({ jwt: signed, id: 14 }) } : {}), ...stored })
  const requests = []
  const clock = { now: 1_000_000 }
  const localStorage = {
    getItem: key => bag[key] ?? null,
    setItem: (key, value) => { bag[key] = String(value) },
    removeItem: key => { delete bag[key] },
  }
  const r = createRenderer({
    globals: {
      localStorage, AbortSignal, Date: { now: () => clock.now },
      fetch: async (url, init) => {
        requests.push({ url, init })
        const next = answers.length ? answers.shift() : reply?.(String(url), init) ?? guestReply()
        return typeof next === 'function' ? next(url, init) : next
      },
      window: { dispatchEvent() {} }, Event: class {}, CustomEvent: class {},
    },
  })
  const mod = r.load(srcPath('src/lib/mobil.ts'))
  return { r, mod, bag, requests, localStorage, clock }
}

test('api: without a signed-in session a gateway call carries the guest JWT and an /api/... call never does; signed in, only the signed-in token; token() never means the guest', async () => {
  const c = client({ stored: { th_guest: guestRecord } })
  await c.mod.api('app-config')
  await c.mod.api('wash-home-campaigns/12/click', 'POST', {})
  await c.mod.api('/api/home?kind=weather', 'GET', undefined, '')
  assert.deepEqual(c.requests.map(q => q.init.headers.Authorization), ['Bearer guest-7d', 'Bearer guest-7d', undefined])
  assert.equal(c.requests[2].url, '/api/home?kind=weather')
  assert.equal(c.mod.token(), '', 'a guest is not a signed-in account')
  assert.equal(c.mod.guestToken(), 'guest-7d')
  const signed = client({ signed: 'customer-own', stored: { th_guest: guestRecord } })
  await signed.mod.api('app-config')
  await signed.mod.api('account', 'GET', undefined, '')
  assert.deepEqual(signed.requests.map(q => q.init.headers.Authorization), ['Bearer customer-own', undefined], 'a session sends its own token; a caller that passes none sends no guest either')
})

test('api: a 403 keeps the guest record (the endpoint refuses the guest role, not the record); a 401 drops it only when that guest JWT was the one sent, the record is still the same one and account refuses it too; a network error, a 5xx and a signed-in call never touch it', async () => {
  const forbidden = client({ stored: { th_guest: guestRecord }, answers: [refused(403), refused(403)] })
  for (let i = 0; i < 2; i++) await assert.rejects(forbidden.mod.api('questions/my-questions'), error => error.status === 403)
  await forbidden.r.settle()
  assert.equal(forbidden.bag.th_guest, guestRecord, '403: kept')
  assert.equal(forbidden.requests.length, 2, 'a 403 asks nothing more')
  const expired = client({ stored: { th_guest: guestRecord }, answers: [refused(401), refused(401)] })
  await assert.rejects(expired.mod.api('hizmet-bekleme'), error => error.status === 401)
  await expired.r.settle()
  assert.equal(expired.bag.th_guest, undefined, '401 of the guest JWT, and account says 401 for the same JWT: dropped')
  assert.deepEqual(expired.requests.map(q => [q.url, q.init.headers.Authorization]), [['/api/mobil?path=hizmet-bekleme', 'Bearer guest-7d'], ['/api/mobil?path=account', 'Bearer guest-7d']])
  const direct = client({ stored: { th_guest: guestRecord }, answers: [refused(401)] })
  await assert.rejects(direct.mod.api('account'), error => error.status === 401)
  assert.equal(direct.bag.th_guest, undefined, 'a 401 from account itself is the confirmation')
  assert.equal(direct.requests.length, 1)
  const endpointOnly = client({ stored: { th_guest: guestRecord }, answers: [refused(401), accountOk] })
  await assert.rejects(endpointOnly.mod.api('legal-consent/status'), error => error.status === 401)
  await endpointOnly.r.settle()
  assert.equal(endpointOnly.bag.th_guest, guestRecord, 'an endpoint that answers 401 to a valid guest (legal-document.js:217) while account still takes the JWT: kept')
  const other = client({ stored: { th_guest: guestRecord }, answers: [refused(401), refused(401)] })
  await assert.rejects(other.mod.api('account', 'GET', undefined, 'a-login-being-verified'), error => error.status === 401)
  await other.r.settle()
  assert.equal(other.bag.th_guest, guestRecord, "a 401 of another token (a login being verified while a guest record exists) is not about the record")
  assert.equal(other.requests.length, 1, 'and asks nothing about it')
  const bag = { th_guest: guestRecord }
  const replaced = client({ bag, answers: [() => { bag.th_guest = JSON.stringify({ jwt: 'guest.new', id: 82, at: 1 }); return refused(401) }, refused(401)] })
  await assert.rejects(replaced.mod.api('hizmet-bekleme'), error => error.status === 401)
  await replaced.r.settle()
  assert.equal(JSON.parse(bag.th_guest).jwt, 'guest.new', 'a record another tab made meanwhile is kept')
  assert.equal(replaced.requests.length, 1, 'and not asked about')
  for (const status of [500, 502, 503]) {
    const c = client({ stored: { th_guest: guestRecord }, answers: [refused(status)] })
    await assert.rejects(c.mod.api('hizmet-bekleme'), error => error.status === status)
    assert.equal(c.bag.th_guest, guestRecord, status + ': not the record\'s fault, kept')
  }
  const offline = client({ stored: { th_guest: guestRecord }, answers: [() => { throw Error('ağ') }] })
  await assert.rejects(offline.mod.api('hizmet-bekleme'), /ağ/)
  assert.equal(offline.bag.th_guest, guestRecord, 'offline: kept')
  const signed = client({ signed: 'customer-own', stored: { th_guest: guestRecord }, answers: [refused(401), refused(401)] })
  await assert.rejects(signed.mod.api('questions/my-questions'))
  await signed.r.settle()
  assert.equal(signed.bag.th_guest, guestRecord, 'a 401 of the signed-in session is about that session')
})

test("the stored guest JWT lives 7 days (guest-auth.js:82), counted from the record's own time: past it nothing is sent for it and the next interaction makes a new one; a record without a time is not trusted", async () => {
  const DAY = 24 * 60 * 60 * 1000
  const record = age => JSON.stringify({ jwt: 'guest.old', id: 81, at: 1_000_000 - age })
  const fresh = client({ stored: { th_guest: record(7 * DAY - 3_600_000) } })
  assert.equal(fresh.mod.guestToken(), 'guest.old', '7 days minus an hour')
  await fresh.mod.api('app-config')
  assert.equal(fresh.requests[0].init.headers.Authorization, 'Bearer guest.old')
  for (const [age, why] of [[7 * DAY, '7 days'], [8 * DAY, '8 days']]) {
    const c = client({ stored: { th_guest: record(age) } })
    assert.equal(c.mod.guestToken(), '', why + ': no token any more')
    await c.mod.api('app-config')
    assert.equal(c.requests[0].init.headers.Authorization, undefined, why + ': not sent')
    assert.equal(c.bag.th_guest, record(age), 'a call neither writes nor removes anything')
  }
  const noTime = client({ stored: { th_guest: JSON.stringify({ jwt: 'guest.old', id: 81 }) } })
  assert.equal(noTime.mod.guestToken(), '', 'no time in the record: not trusted')
  const c = client({ stored: { th_guest: record(7 * DAY) }, answers: [guestReply('guest.fresh')] })
  assert.equal(await c.mod.ensureGuest(), 'guest.fresh', 'the next call that may make a guest replaces it')
  assert.deepEqual(JSON.parse(c.bag.th_guest), { jwt: 'guest.fresh', id: 81, at: c.clock.now })
  // A page that only loads still makes none; the first interaction does.
  const bag = { th_guest: record(7 * DAY) }
  const g = gates({ pathname: '/oto-yikama', bag, reply: url => url.includes('guest-auth') ? guestReply('guest.fresh') : undefined })
  await g.r.settle()
  assert.equal(g.guestPosts(), 0, 'loading makes none')
  g.fire('pointerdown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'the first interaction replaces the expired record')
  assert.deepEqual(JSON.parse(bag.th_guest), { jwt: 'guest.fresh', id: 81, at: g.clock.now })
})

test('ensureGuest: one flight, one POST without Authorization, the record in th_guest; a second tab reuses it and posts nothing; a session is never replaced', async () => {
  const c = client()
  const first = c.mod.ensureGuest(), again = c.mod.ensureGuest()
  assert.equal(first, again, 'the same promise while in flight')
  assert.equal(await first, 'guest.a.b')
  assert.equal(c.requests.length, 1)
  assert.equal(c.requests[0].url, '/api/mobil?path=guest-auth%2Flogin')
  assert.equal(c.requests[0].init.method, 'POST')
  assert.equal(c.requests[0].init.body, '{}')
  assert.equal(c.requests[0].init.headers.Authorization, undefined)
  assert.deepEqual(JSON.parse(c.bag.th_guest), { jwt: 'guest.a.b', id: 81, at: c.clock.now })
  assert.equal(await c.mod.ensureGuest(), 'guest.a.b', 'made once: the stored one')
  assert.equal(c.requests.length, 1)
  const otherTab = client({ bag: { th_guest: c.bag.th_guest } })
  assert.equal(await otherTab.mod.ensureGuest(), 'guest.a.b')
  assert.equal(otherTab.requests.length, 0, 'the stored 7-day JWT is reused across tabs')
  const signed = client({ signed: 'customer-own' })
  assert.equal(await signed.mod.ensureGuest(), '')
  assert.equal(signed.requests.length, 0, 'a signed-in session is never replaced by a guest')
})

test('ensureGuest: a 429 is not tried again before Retry-After has passed; another failure waits longer each time (mobile yenidenDenemeyiPlanla)', async () => {
  const c = client({ answers: [refused(429, 120), guestReply('guest.new')] })
  assert.equal(await c.mod.ensureGuest(), '')
  assert.equal(c.requests.length, 1)
  c.clock.now += 60_000
  assert.equal(await c.mod.ensureGuest(), '')
  assert.equal(c.requests.length, 1, 'Retry-After 120: not at 60 s')
  c.clock.now += 61_000
  assert.equal(await c.mod.ensureGuest(), 'guest.new')
  assert.equal(c.requests.length, 2, 'after 121 s')
  const d = client({ answers: [refused(500), refused(503), () => { throw Error('ağ') }, guestReply('guest.late')] })
  await d.mod.ensureGuest()
  d.clock.now += 2_999
  await d.mod.ensureGuest()
  assert.equal(d.requests.length, 1, '500: the next try waits 3 s')
  d.clock.now += 1
  await d.mod.ensureGuest()
  assert.equal(d.requests.length, 2)
  d.clock.now += 4_999
  await d.mod.ensureGuest()
  assert.equal(d.requests.length, 2, '503: then 5 s')
  d.clock.now += 1
  await d.mod.ensureGuest()
  assert.equal(d.requests.length, 3)
  d.clock.now += 9_999
  await d.mod.ensureGuest()
  assert.equal(d.requests.length, 3, 'network error: then 10 s')
  d.clock.now += 1
  assert.equal(await d.mod.ensureGuest(), 'guest.late')
  assert.equal(d.mod.guestToken(), 'guest.late')
})

test('isPanelPath: exactly the segments of src/app/(panel); the public site never makes a guest', () => {
  const { mod } = client()
  const dirs = group => fs.readdirSync(path.resolve('src/app', group), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
  for (const name of dirs('(panel)')) {
    assert.equal(mod.isPanelPath('/' + name), true, name)
    assert.equal(mod.isPanelPath('/' + name + '/x?y#z'), true, name + ' sub page')
  }
  for (const name of dirs('(public)')) assert.equal(mod.isPanelPath('/' + name), false, name)
  for (const pathname of ['/', '', '/kvkk', '/blog/x', '/api/x', '/hizmet-selection']) assert.equal(mod.isPanelPath(pathname), false, JSON.stringify(pathname))
})

// ---- the gates (src/components/SessionGates.tsx) ----
/** The real SessionGates over the real mobil.ts: a localStorage bag shared by "tabs", a fake clock, a counted fetch;
 *  `reply` answers every call once `answers` is used up (undefined: the default). */
function gates({ pathname, bag = {}, answers = [], reply } = {}) {
  const listeners = {}, requests = []
  const location = { pathname }
  const listen = (name, run) => { (listeners[name] ??= new Set()).add(run) }
  const target = { addEventListener: listen, removeEventListener: (name, run) => listeners[name]?.delete(run), dispatchEvent() {}, location }
  const localStorage = {
    getItem: key => bag[key] ?? null,
    setItem: (key, value) => { bag[key] = String(value) },
    removeItem: key => { delete bag[key] },
  }
  const clock = { now: 1_000_000 }
  const r = createRenderer({
    stubs: { 'next/link': { default: ({ children, ...props }) => h('a', props, children) } },
    globals: {
      window: target, document: { ...target, visibilityState: 'visible' }, localStorage, AbortSignal, Date: { now: () => clock.now },
      fetch: async (url, init) => {
        requests.push({ url, init })
        const consent = { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ data: { documents: [] } }) }
        const next = answers.length ? answers.shift() : reply?.(String(url), init) ?? (String(url).includes('guest-auth') ? guestReply() : consent)
        return typeof next === 'function' ? next(url, init) : next
      },
      StorageEvent: class {}, Event: class { constructor(type) { this.type = type } }, CustomEvent: class {}, confirm: () => true,
      setTimeout: () => 0, clearTimeout() {},
    },
  })
  // The store hook of the small test React (the pattern of scripts/session-gates.test.cjs): read now, draw again on a change.
  r.react.useSyncExternalStore = (subscribe, get) => {
    const drawn = get()
    r.react.useEffect(() => {
      const stop = subscribe(() => r.touch())
      if (get() !== drawn) r.touch()
      return () => stop()
    }, [subscribe])
    return drawn
  }
  const mod = r.load(srcPath('src/components/SessionGates.tsx'))
  r.set(h(mod.default, null, h('main', null, 'sayfa')))
  const fire = name => { for (const run of [...(listeners[name] ?? [])]) run({ type: name }) }
  const guestPosts = () => requests.filter(q => q.url.includes('guest-auth')).length
  return { r, listeners, requests, bag, location, clock, fire, guestPosts, state: () => r.text() }
}

test('gates: a panel page that only loads makes no guest; the first real interaction makes exactly one; later ones and a second page make none', async () => {
  const bag = {}
  const g = gates({ pathname: '/oto-yikama', bag })
  await g.r.settle()
  assert.match(g.state(), /sayfa/, 'the page is drawn at once: nothing waits for the guest')
  assert.equal(g.requests.length, 0, 'loading a page is not an interaction')
  for (const name of ['pointerdown', 'keydown', 'wheel']) assert.equal(g.listeners[name]?.size ?? 0, 1, name + ' is listened to')
  g.fire('pointerdown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'one POST on the first touch')
  const post = g.requests.find(q => q.url.includes('guest-auth'))
  assert.equal(post.init.method, 'POST')
  assert.equal(post.init.headers.Authorization, undefined)
  assert.equal(JSON.parse(bag.th_guest).jwt, 'guest.a.b')
  g.fire('keydown'); g.fire('wheel'); g.fire('pointerdown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'the stored record is used: nothing more is asked')
  assert.equal(bag.th_user, undefined, 'the guest is never a signed-in record')
  const page2 = gates({ pathname: '/profilim', bag })
  await page2.r.settle()
  page2.fire('pointerdown')
  await page2.r.settle()
  assert.equal(page2.guestPosts(), 0, 'a second page with the same storage posts nothing new')
})

test('gates: on the public site no interaction makes a guest; a signed-in session neither; leaving the tree removes the listeners', async () => {
  const bag = {}
  const publicPage = gates({ pathname: '/', bag })
  await publicPage.r.settle()
  publicPage.fire('pointerdown'); publicPage.fire('keydown'); publicPage.fire('wheel')
  await publicPage.r.settle()
  assert.equal(publicPage.requests.length, 0, 'public site: no request at all')
  const signed = gates({ pathname: '/profilim', bag: { th_user: JSON.stringify({ jwt: 'customer-own', id: 14 }) } })
  await signed.r.settle()
  signed.fire('pointerdown')
  await signed.r.settle()
  assert.equal(signed.guestPosts(), 0, 'a session asks for its consent state, never for a guest')
  assert.deepEqual(signed.requests.map(q => q.url), ['/api/mobil?path=legal-consent%2Fstatus'])
  signed.r.set(h('main', null, 'baştan'))
  await signed.r.settle()
  for (const name of ['pointerdown', 'keydown', 'wheel']) assert.equal(signed.listeners[name]?.size ?? 0, 0, name + ' listener removed')
})

test('gates: a refused guest POST (429) is not repeated by the next interactions before Retry-After', async () => {
  const bag = {}
  const g = gates({ pathname: '/hizmet-sec', bag, answers: [refused(429, 300)] })
  await g.r.settle()
  g.fire('pointerdown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1)
  g.clock.now += 299_000
  g.fire('pointerdown'); g.fire('keydown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'the quota is not pushed: nothing before Retry-After')
  assert.equal(bag.th_guest, undefined)
  assert.match(g.state(), /sayfa/, 'the page is the same without a guest')
})

test("gates: an unauthorized endpoint answering 401 and 403 to the guest, asked again and again between interactions, never makes a new guest (the quota is not spent); a guest the server no longer knows is replaced once", async () => {
  const bag = { th_guest: guestRecord }
  let known = true, refusals = 0, status = 0
  const g = gates({
    pathname: '/profilim', bag,
    reply: url => url.includes('guest-auth') ? guestReply('guest.new')
      : url.includes('account') ? (known ? accountOk : refused(401))
        : url.includes('legal-consent') ? refused(status || (++refusals % 2 ? 401 : 403)) : undefined,
  })
  const mod = g.r.load(srcPath('src/lib/mobil.ts'))
  await g.r.settle()
  for (let i = 0; i < 6; i++) {
    g.fire('pointerdown'); g.fire('wheel')
    await g.r.settle()
    await assert.rejects(mod.api('legal-consent/status'), error => error.status === (i % 2 ? 403 : 401))
    await g.r.settle()
  }
  assert.equal(g.guestPosts(), 0, 'not one guest made: the record stays, so nothing is asked of the quota')
  assert.equal(bag.th_guest, guestRecord)
  assert.equal(g.requests.filter(q => q.url.includes('account')).length, 1, 'asked about the guest once (30 s cooldown), then left alone')
  // The server no longer knows the guest: account says 401 too, the record goes, the next interaction makes exactly one new
  // guest, and the endpoint's refusals leave that one alone.
  known = false
  status = 401
  g.clock.now += 30_001
  await assert.rejects(mod.api('legal-consent/status'), error => error.status === 401)
  await g.r.settle()
  assert.equal(bag.th_guest, undefined, 'dropped once account confirms')
  assert.equal(g.guestPosts(), 0, 'api() itself never makes a guest')
  g.fire('keydown')
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'the next interaction makes one new guest')
  assert.equal(JSON.parse(bag.th_guest).jwt, 'guest.new')
  known = true
  for (let i = 0; i < 3; i++) {
    await assert.rejects(mod.api('legal-consent/status'), error => error.status === 401)
    g.fire('pointerdown')
    await g.r.settle()
  }
  g.clock.now += 30_001
  await assert.rejects(mod.api('legal-consent/status'), error => error.status === 401)
  await g.r.settle()
  assert.equal(g.guestPosts(), 1, 'the new guest is asked about at most once and kept: no loop')
  assert.equal(JSON.parse(bag.th_guest).jwt, 'guest.new')
})

test('the source keeps the guest apart from the account: token(), useAccount and useRole read th_user only; th_guest never reaches an /api/... route; no client IP is forged', () => {
  const source = read(srcPath('src/lib/mobil.ts'))
  const body = name => new RegExp('export function ' + name + '\\([^\\n]*\\n[\\s\\S]*?\\n\\}\\n').exec(source)
  for (const name of ['token', 'useAccount', 'useRole']) assert.doesNotMatch(body(name)[0], /th_guest|guestToken|ensureGuest/, name + ' does not read the guest')
  assert.match(source, /!path\.startsWith\('\/api\/'\)[^\n]*guestToken\(\)/, 'the guest JWT is attached to gateway calls only')
  for (const file of ['src/app/api/mobil/route.ts', 'src/lib/mobil.ts', 'src/components/SessionGates.tsx']) {
    const code = read(srcPath(file)).replace(/\/\/.*$/gm, '')
    assert.doesNotMatch(code, /x-forwarded-for|cf-connecting-ip|x-real-ip/i, file + ' forges no client IP')
  }
})
