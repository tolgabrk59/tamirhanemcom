// P06: sign-in and role guards of the panel. The guards are rendered for real (react-dom/server) with the
// session hook stubbed per state; effects and handlers are captured and run by hand (no DOM here).
// Run: node --test scripts/panel-guards.test.cjs
const { appPath, srcPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const jsxRuntime = require('react/jsx-runtime')
const { renderToStaticMarkup } = require('react-dom/server')

const APP = path.resolve(process.cwd(), 'src', 'app')
const PROFILE = path.join(APP, '(panel)', 'profilim')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
const compile = file => ts.transpileModule(read(file), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText

/** A module world: '@/…' and relative imports are loaded from src with the given stubs and globals. */
function world({ session, stubs = {}, globals = {} }) {
  const cache = new Map()
  const log = { effects: [], replaced: [], buttons: [], keys: [], events: [], logins: 0, retries: 0 }
  const capture = make => (type, props, key) => {
    if (type === 'button') log.buttons.push(props)
    if (type === React.Fragment && key !== undefined) log.keys.push(key)
    return make(type, props, key)
  }
  const fixed = {
    react: { ...React, useEffect: effect => { log.effects.push(effect) } },
    'react/jsx-runtime': { ...jsxRuntime, jsx: capture(jsxRuntime.jsx), jsxs: capture(jsxRuntime.jsxs) },
    'next/navigation': { useRouter: () => ({ back() {}, push() {}, replace: url => log.replaced.push(url) }), usePathname: () => '/profilim/araclar' },
    '@/lib/mobil': {
      useAccount: () => ({ account: null, error: '', checking: false, setSelected() {}, retryAccount: () => { log.retries++ }, ...session }),
      useRole: () => { throw Error('guards must not use useRole') },
      login: () => { log.logins++ },
      token: () => '', api: async () => ({}), mobileButton: 'btn', panel: 'panel', field: 'field',
    },
    // Only the back button reads the role; it is not part of the guards.
    './useGoBack': { useGoBack: () => () => {} },
    ...stubs,
  }
  const env = {
    window: { dispatchEvent: event => log.events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail } },
    Event: class { constructor(type) { this.type = type } },
    get localStorage() { throw Error('localStorage read while rendering') },
    ...globals,
  }
  const load = file => {
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }
    cache.set(file, mod)
    const req = name => {
      if (name in fixed) return fixed[name]
      if (name === '@/components/icons') return require('./_icons.cjs')
      if (name === '@/components/icons/mobil') return require('./_mobile-icons.cjs')
      if (!name.startsWith('.') && !name.startsWith('@/')) return require(name)
      const base = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name)
      const found = ['.ts', '.tsx'].map(ext => base + ext).find(candidate => fs.existsSync(candidate))
      if (!found) throw Error('unresolved ' + name + ' from ' + file)
      return load(found)
    }
    // Getter-based globals: a render that touches localStorage throws.
    new Function('exports', 'require', 'module', 'env', 'with (env) {' + compile(file).replace(/^"use strict";/, '') + '\n}')(mod.exports, req, mod, env)
    return mod.exports
  }
  return { log, load, render: element => renderToStaticMarkup(element) }
}
const ACCOUNT = path.resolve('src/components/panel/RequireAccount.tsx')
const BUSINESS = path.resolve('src/components/panel/RequireBusiness.tsx')
const h = React.createElement
const child = h('p', null, 'GİZLİ İÇERİK')
const customer = { id: 14, services: [], service: null }
const owner = { id: 15, services: [{ id: 12, name: 'Oto' }, { id: 13, name: 'Oto 2' }], service: { id: 12, name: 'Oto' } }
const button = (log, text) => {
  const found = log.buttons.filter(props => props.children === text)
  assert.equal(found.length, 1, 'one button named ' + text)
  return found[0]
}
function guard(session, props = {}, globals) {
  const w = world({ session, globals })
  const html = w.render(h(w.load(ACCOUNT).default, props, child))
  return { ...w, html }
}

test('RequireAccount: checking → error → guest → children, in that order', () => {
  const rows = [
    ['checking', { checking: true }, 'skeleton'],
    ['checking wins over a stale error', { checking: true, error: 'x' }, 'skeleton'],
    ['failed', { error: 'Oturum doğrulanamadı.' }, 'error'],
    ['guest', {}, 'guest'],
    ['customer', { account: customer }, 'children'],
    ['owner', { account: owner }, 'children'],
  ]
  for (const [name, session, expected] of rows) {
    const { html, log } = guard(session)
    const seen = {
      skeleton: /role="status"/.test(html) && html.includes('yükleniyor'),
      error: /role="alert"[^>]*>Hesap bilgileri alınamadı\.</.test(html),
      guest: html.includes('Giriş Gerekli'),
      children: html.includes('GİZLİ İÇERİK'),
    }
    assert.deepEqual(Object.keys(seen).filter(key => seen[key]), [expected], name)
    assert.deepEqual(log.replaced, [], name + ': no navigation')
    assert.equal(log.logins, 0, name + ': the sign-in window is not opened by itself')
    assert.deepEqual(log.events, [], name)
  }
})

test('RequireAccount guest card: sign-in and register open the window; the guest prop replaces only this state', () => {
  const { html, log, load } = guard({})
  assert.match(html, /<h1[^>]*>Giriş Gerekli<\/h1>/)
  button(log, 'Giriş Yap').onClick()
  assert.equal(log.logins, 1)
  button(log, 'Kayıt Ol').onClick()
  assert.deepEqual(log.events.map(event => [event.type, event.detail]), [['open-login-modal', { tab: 'register' }]])
  const { LoginRequired } = load(ACCOUNT)
  const custom = { guest: h(LoginRequired, { title: 'Başlık', message: 'Açıklama' }) }
  const own = guard({}, custom).html
  assert.ok(own.includes('Başlık') && own.includes('Açıklama') && !own.includes('Giriş Gerekli'))
  for (const session of [{ checking: true }, { error: 'x' }, { account: customer }]) assert.ok(!guard(session, custom).html.includes('Başlık'))
  // From lg the card stands in the middle of the content area, still max-w-xl wide; below lg nothing is added.
  const classes = (markup, tag) => new RegExp('<' + tag + '[^>]*class="([^"]*)"').exec(markup)[1].split(' ')
  const centre = ['lg:flex', 'lg:flex-col', 'lg:justify-center', 'lg:min-h-[60dvh]']
  // The loading and the error states keep the plain box and card: the guest card differs from them only by lg: classes.
  const plain = guard({ error: 'x' }).html
  for (const session of [{ checking: true }, { error: 'x' }]) assert.ok(!centre.some(token => classes(guard(session).html, 'div').includes(token)))
  for (const markup of [html, own]) {
    const box = classes(markup, 'div'), card = classes(markup, 'section')
    for (const token of centre) assert.ok(box.includes(token), token)
    for (const token of ['mx-auto', 'max-w-xl', 'lg:w-full']) assert.ok(card.includes(token), token)
    assert.deepEqual(box.filter(token => !centre.includes(token)).sort(), classes(plain, 'div').sort(), 'below lg the page box is the old one')
    assert.deepEqual(card.filter(token => token !== 'lg:w-full'), classes(plain, 'section'), 'below lg the card is the old one')
  }
})

test('RequireAccount error card: retry, and a confirmed sign-out that stays on the page', () => {
  const removed = [], alerts = []
  const { log, load, render } = world({
    session: { error: 'x' },
    stubs: {
      // Static rendering cannot re-render: the alert goes to a list instead of the state.
      react: { ...React, useState: () => [null, value => alerts.push(value)], useCallback: fn => fn },
      '@/components/shared/AppAlert': { AppAlert: () => null },
    },
    globals: { localStorage: { removeItem: key => removed.push(key) } },
  })
  render(h(load(ACCOUNT).default, null, child))
  button(log, 'Tekrar dene').onClick()
  assert.equal(log.retries, 1)
  button(log, 'Çıkış Yap').onClick()
  assert.deepEqual(removed, [], 'nothing happens before the confirmation')
  assert.deepEqual(alerts[0].buttons.map(b => b.text), ['Vazgeç', 'Çıkış Yap'])
  alerts[0].buttons[1].onPress()
  assert.deepEqual(removed, ['th_user'])
  assert.deepEqual(log.events.map(event => event.type), ['th-auth', 'th-logout'])
  assert.deepEqual(log.replaced, [])
})

test('RequireAccount keys the page by the account, not by the selected business', () => {
  const key = account => guard({ account }).log.keys
  assert.deepEqual(key(customer), [14])
  assert.deepEqual(key(owner), [15])
  assert.deepEqual(key({ ...owner, service: owner.services[1] }), [15], 'switching the business does not remount')
})

test('RequireBusiness: only a loaded account without a business is sent away, once', () => {
  const rows = [
    ['checking', { checking: true }, [], false],
    ['failed', { error: 'x' }, [], false],
    ['guest', {}, [], false],
    ['owner', { account: owner }, [], true],
    ['customer', { account: customer }, ['/profilim?erisim=yok'], false],
  ]
  for (const [name, session, redirects, open] of rows) {
    const w = world({ session })
    const html = w.render(h(w.load(BUSINESS).default, null, child))
    assert.deepEqual(w.log.replaced, [], name + ': no navigation while rendering')
    assert.equal(w.log.effects.length, 1, name + ': one effect')
    w.log.effects.forEach(run => run())
    assert.deepEqual(w.log.replaced, redirects, name)
    assert.equal(html.includes('GİZLİ İÇERİK'), open, name)
    assert.equal(/<p role="status">Erişim yok<\/p>/.test(html), redirects.length > 0, name)
  }
})

test('layouts: (hesap) needs an account, isletmem an account and a business; the shell stays open', () => {
  for (const [file, expected] of [
    [path.join(PROFILE, '(hesap)', 'layout.tsx'), { guest: 'Giriş Gerekli', customer: 'GİZLİ İÇERİK', owner: 'GİZLİ İÇERİK' }],
    [path.join(APP, '(panel)', 'isletmem', 'layout.tsx'), { guest: 'Erişim yok', customer: 'Erişim yok', owner: 'GİZLİ İÇERİK' }],
  ]) for (const [role, session] of Object.entries({ guest: {}, customer: { account: customer }, owner: { account: owner } })) {
    const w = world({ session })
    const html = w.render(h(w.load(file).default, null, child))
    assert.ok(html.includes(expected[role]), file + ' ' + role)
    assert.equal(html.includes('GİZLİ İÇERİK'), expected[role] === 'GİZLİ İÇERİK', file + ' ' + role)
  }
  for (const file of [path.join(APP, '(panel)', 'layout.tsx'), srcPath('src/components/panel/PanelShell.tsx')]) assert.doesNotMatch(read(file), /RequireAccount|RequireBusiness/)
})

// Mobile app/(user)/_layout.tsx:44-55: a business screen opened without a business account — a guest included, its
// isServiceOwner is false — gets "Erişim yok / Bu sayfa yalnız işletme hesapları içindir." and lands on the profile tab.
test('isletmem for a guest: no sign-in card; "Erişim yok" and one replace to /profilim, where the notice is drawn', () => {
  const w = world({ session: {} })
  const file = path.join(APP, '(panel)', 'isletmem', 'layout.tsx')
  const html = w.render(h(w.load(file).default, null, child))
  assert.match(html, /<p role="status">Erişim yok<\/p>/)
  assert.doesNotMatch(html, /Giriş Gerekli|Giriş Yap|Kayıt Ol|GİZLİ İÇERİK/)
  assert.equal(w.log.logins, 0, 'no login window')
  assert.deepEqual(w.log.events, [])
  assert.deepEqual(w.log.replaced, [], 'no navigation while rendering')
  assert.equal(w.log.effects.length, 1)
  w.log.effects.forEach(run => run())
  assert.deepEqual(w.log.replaced, ['/profilim?erisim=yok'], 'the address RequireBusiness sends a customer to; /profilim shows the notice once')
  // The account pages keep the sign-in card for a guest (ProfileTab.tsx:335-341 asks to sign in, the page never opens).
  const hesap = world({ session: {} }).render(h(w.load(path.join(PROFILE, '(hesap)', 'layout.tsx')).default, null, child))
  assert.match(hesap, /<h1[^>]*>Giriş Gerekli<\/h1>/)
})

test('route places: twelve account pages under (hesap); profile, support and appointments outside; shared modules stay', () => {
  const pages = ['araclar', 'bildirimler', 'cuzdanim', 'degerlendirmeler', 'duzenle', 'engellenenler', 'favoriler', 'gizlilik', 'odeme', 'sorular', 'teklifler', 'tercihler']
  const group = path.join(PROFILE, '(hesap)')
  assert.deepEqual(fs.readdirSync(group).sort(), [...pages, 'layout.tsx'].sort())
  for (const name of pages) assert.equal(appPath('profilim/' + name + '/page.tsx'), path.join(group, name, 'page.tsx'))
  assert.equal(appPath('profilim/odeme/gecmis/page.tsx'), path.join(group, 'odeme', 'gecmis', 'page.tsx'))
  for (const rel of ['page.tsx', 'destek/page.tsx', 'randevular/page.tsx', 'randevular/gecmis/page.tsx', 'yasal/page.tsx', 'yasal/[slug]/page.tsx', 'favoriler/FavoritePanel.tsx', 'teklifler/OfferInfo.tsx', 'teklifler/useOfferHistory.ts'])
    assert.equal(appPath('profilim/' + rel), path.join(PROFILE, ...rel.split('/')), rel)
  // Open to guests: no guard in the pages themselves (randevular has its own guest state).
  const open = ['hizmet-sec', 'oto-yikama', 'servis-ara', 'firsatlar', 'asistan', 'randevu'].flatMap(name => walk(path.join(APP, '(panel)', name)))
    .concat([path.join(PROFILE, 'page.tsx'), path.join(PROFILE, 'destek', 'page.tsx'), ...walk(path.join(PROFILE, 'yasal'))])
  for (const file of open.filter(name => /\.tsx?$/.test(name))) assert.doesNotMatch(read(file), /<Require(Account|Business)|panel\/Require/, file)
  assert.match(read(path.join(PROFILE, 'randevular', 'page.tsx')), /<RequireAccount guest=\{<LoginRequired\s+title="Randevularınız Burada Görünür"/)
  // P08: the history has its own guard with the default sign-in card.
  assert.match(read(path.join(PROFILE, 'randevular', 'gecmis', 'page.tsx')), /<RequireAccount>\s*<Session \/>\s*<\/RequireAccount>/)
})

test("no redirect to '/' is left under profilim and isletmem", () => {
  const files = [...walk(PROFILE), ...walk(path.join(APP, '(panel)', 'isletmem')), srcPath('src/components/shared/Questions.tsx'), ACCOUNT, BUSINESS].filter(file => /\.tsx?$/.test(file))
  assert.ok(files.length > 30)
  const offenders = files.filter(file => /(?:\b(?:push|replace|assign|redirect)\(\s*|location(?:\.href)?\s*=\s*)(['"`])\/\1/.test(read(file)))
  assert.deepEqual(offenders, [])
})

test('profile: the refusal notice is shown once and leaves the address; sign-out stays on the page', () => {
  const source = read(path.join(PROFILE, 'page.tsx'))
  const body = /useEffect\(\(\) => \{\n(    const url = new URL[^]*?)\n  \}, \[\]\)/.exec(source)
  assert.ok(body, 'the notice effect')
  const run = href => {
    const shown = [], urls = []
    const window = { location: { href }, history: { replaceState: (_state, _title, url) => { urls.push(url); window.location.href = new URL(url, href).href } } }
    const effect = new Function('window', 'show', body[1])
    effect(window, value => shown.push(value)); effect(window, value => shown.push(value))
    return { shown, urls }
  }
  assert.deepEqual(run('https://example.org/profilim?erisim=yok'), {
    shown: [{ title: 'Erişim yok', message: 'Bu sayfa yalnız işletme hesapları içindir.' }], urls: ['/profilim'],
  })
  assert.deepEqual(run('https://example.org/profilim?a=1&erisim=yok#yasal').urls, ['/profilim?a=1#yasal'])
  assert.deepEqual(run('https://example.org/profilim#yasal'), { shown: [], urls: [] })
  assert.match(source, /th-logout'\)\)\n    openLogin\('login'\)\n  \}/)
  assert.doesNotMatch(source, /useRouter/)
})

test('account deletion: the session events wait for "Tamam", or for leaving the page', async () => {
  const code = ts.transpileModule(read(srcPath('src/lib/useDeleteAccount.ts')), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  function page(result = {}) {
    const log = [], alerts = []
    let unmount
    const modules = {
      react: {
        useRef: current => ({ current }), useCallback: fn => fn, useEffect: effect => { unmount = effect() }, useState: initial => [initial, () => {}],
      },
      'next/navigation': { useRouter: () => ({ replace: url => log.push('replace ' + url) }) },
      '@/lib/aiConsent': { setAiConsent() {} },
      '@/lib/mobil': { login: () => log.push('login'), token: () => 'mock', api: async () => { if (result instanceof Error) throw result; return result } },
    }
    const exports = {}
    new Function('exports', 'require', 'window', 'Event', 'CustomEvent', 'localStorage', code)(
      exports,
      name => modules[name],
      { dispatchEvent: event => log.push(event.type) },
      class { constructor(type) { this.type = type } },
      class { constructor(type) { this.type = type } },
      { removeItem: key => log.push('remove ' + key) },
    )
    const { deleteAccount } = exports.useDeleteAccount(14, value => alerts.push(value))
    return { log, alerts, deleteAccount, unmount: () => unmount() }
  }
  const done = page()
  await done.deleteAccount()
  assert.deepEqual(done.log, ['remove th_user'], 'the token goes at once, the events do not')
  assert.equal(done.alerts[0].title, 'Hesabınız Silindi')
  assert.deepEqual(done.alerts[0].buttons.map(b => b.text), ['Tamam'])
  done.alerts[0].buttons[0].onPress()
  done.unmount()
  assert.deepEqual(done.log, ['remove th_user', 'th-auth', 'th-logout', 'replace /profilim', 'login'], 'events once')
  const left = page()
  await left.deleteAccount()
  left.unmount()
  assert.deepEqual(left.log, ['remove th_user', 'th-auth', 'th-logout'], 'browser back ends the session too')
  const early = page()
  early.unmount()
  await early.deleteAccount()
  assert.deepEqual([early.log, early.alerts], [['remove th_user', 'th-auth', 'th-logout'], []], 'left while the request was running')
  const failed = page(Error('olmadı'))
  await failed.deleteAccount()
  failed.unmount()
  assert.deepEqual(failed.log, [], 'a failed deletion keeps the session')
  assert.equal(failed.alerts[0].title, 'Silme Başarısız')
})

test('support: a changed token clears the previous account and keeps the typed text; the same token changes nothing', () => {
  const source = read(path.join(PROFILE, 'destek', 'page.tsx'))
  const body = /useEffect\(\(\) => \{\n(    let session = token\(\)[^]*?)\n  \}, \[loadStats\]\)/.exec(source)
  assert.ok(body, 'the session effect')
  const setters = [...source.matchAll(/const \[\w+, (set\w+|show)\] = useState/g)].map(match => match[1])
  let jwt = 'a', loads = 0
  const calls = {}, handlers = {}
  const names = { token: () => jwt, loadStats: () => { loads++ }, window: { addEventListener: (name, fn) => { handlers[name] = fn }, removeEventListener: name => { delete handlers[name] } } }
  for (const name of setters) names[name] = value => { calls[name] = value }
  const cleanup = new Function(...Object.keys(names), body[1])(...Object.values(names))
  assert.equal(loads, 1)
  handlers['th-auth'](); handlers.storage()
  assert.deepEqual([calls, loads], [{}, 1])
  jwt = ''
  handlers['th-auth']()
  assert.equal(loads, 2)
  assert.deepEqual(calls, { setView: 'categories', setCategory: null, setConversation: null, setConversations: [], setMessages: [], setStats: {}, setTotalUnread: 0, setLoading: false, setError: null, show: null })
  assert.deepEqual(setters.filter(name => !(name in calls)), ['setText', 'setSending'], 'only the typed text and the running send are kept')
  cleanup()
  assert.deepEqual(handlers, {})
})

test('loginDestination: an owner always lands on the panel, /profilim* and /isletmem* included (mobile SignIn.tsx:556-560); a customer leaves only the landing page, query and hash ignored', () => {
  const { loginDestination } = world({}).load(path.resolve('src/lib/loginDestination.ts'))
  for (const [pathname, search, hash, isOwner, expected] of [
    ['/isletmem', '', '', true, '/isletmem'],
    ['/isletmem', '?bolum=kazanc', '', true, '/isletmem'],
    ['/isletmem/kazanc', '', '', true, '/isletmem'],
    ['/isletmem/sorular', '', '', true, '/isletmem'],
    ['/profilim', '', '', true, '/isletmem'],
    ['/profilim/araclar', '?ekle=1', '', true, '/isletmem'],
    ['/profilimiz', '', '', true, '/isletmem'],
    ['/isletmem-basvuru', '', '', true, '/isletmem'],
    ['/', '', '', true, '/isletmem'],
    ['/randevu', '', '', true, '/isletmem'],
    ['/servis-ara/12', '', '', true, '/isletmem'],
    ['/blog/profilim', '', '', true, '/isletmem'],
    ['/', '', '', false, '/hizmet-sec'],
    ['/', '?ref=1', '', false, '/hizmet-sec'],
    ['/', '', '#sss', false, '/hizmet-sec'],
    ['/isletmem', '', '', false, null],
    ['/profilim/cuzdanim', '', '', false, null],
  ]) assert.equal(loginDestination(pathname, search, hash, isOwner), expected, [pathname + search + hash, isOwner].join(' '))
  const modal = read(srcPath('src/components/shared/LoginModal.tsx'))
  const finish = modal.slice(modal.indexOf('function finishLogin'), modal.indexOf('async function resolveLogin'))
  assert.match(finish, /selectBusiness\([^]*setItem\('th_user'[^]*'th-auth'[^]*onLogin\(user\)[^]*requestClose\(\)[^]*loginDestination\(location\.pathname, location\.search, location\.hash, !!business\)/, 'order kept')
  assert.doesNotMatch(finish, /'\/isletmem'/)
})

// Strapi is mocked: the first case proves the proxy's own refusal, the second only that Strapi's answer is
// passed on unchanged.
function proxy(strapi) {
  const calls = []
  const out = {}
  new Function('exports', 'require', 'fetch', compile(appPath('api/mobil/route.ts')))(out, name => {
    if (name === '@/lib/rate-limit') return { rateLimit: async () => null }
    if (name.startsWith('@/')) {
      const lib = {}
      new Function('exports', 'require', compile(path.resolve('src', name.slice(2) + '.ts')))(lib, require)
      return lib
    }
    return require(name)
  }, async (url, init) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization })
    return strapi(String(url))
  })
  const get = query => out.GET({ method: 'GET', headers: new Headers({ authorization: 'Bearer customer-mock' }), nextUrl: new URL('https://example.org/api/mobil?path=' + query) })
  return { get, calls }
}

test('customer JWT: the proxy refuses settlements and reviews before asking Strapi for them', async () => {
  for (const me of [{ id: 14, services: [] }, { id: 14 }, { id: 14, services: [], service: null }]) {
    const { get, calls } = proxy(url => {
      assert.ok(url.includes('/users/me?populate=services'), 'unexpected call ' + url)
      return Response.json(me)
    })
    for (const target of ['business-settlements/12/1', 'business-reviews/12/1']) assert.equal((await get(target)).status, 403, target)
    assert.equal(calls.length, 2, 'only the ownership check reached Strapi')
    assert.ok(calls.every(call => call.auth === 'Bearer customer-mock'))
  }
})

test('customer JWT: Strapi 403 passes through for assignments and closed hours; the staff list is 200 and empty', async () => {
  const { get, calls } = proxy(url => url.includes('/technicians?')
    ? Response.json({ data: [], meta: { pagination: { total: 0 } } })
    : Response.json({ data: null, error: { status: 403, name: 'ForbiddenError', message: 'Bu işlem için yetkiniz yok' } }, { status: 403 }))
  for (const target of ['technicians/atamalar', 'saat-kapatmalari/benim']) {
    const response = await get(target + '&service=12')
    assert.equal(response.status, 403, target)
    assert.equal((await response.json()).message, 'Bu işlem için yetkiniz yok')
    assert.ok(calls.at(-1).url.endsWith('/' + target + '?service=12'), calls.at(-1).url)
  }
  const staff = await get('technicians&service=12')
  assert.equal(staff.status, 200)
  assert.deepEqual((await staff.json()).data, [])
  assert.ok(calls.at(-1).url.includes('/technicians?filters[service][id][$eq]=12'))
  assert.equal(calls.length, 3)
  assert.ok(calls.every(call => call.auth === 'Bearer customer-mock'), 'the caller token only, no server token')
})
