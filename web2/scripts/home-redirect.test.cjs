const { srcPath } = require('./_paths.cjs')
// P10-A: a signed-in visit to "/" ends in the panel; public links follow the session.
// Run: node --test scripts/home-redirect.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const APP = path.resolve(process.cwd(), 'src', 'app')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const FILES = {
  layout: path.join(APP, 'layout.tsx'),
  page: path.join(APP, '(public)', 'page.tsx'),
  loading: path.join(APP, '(public)', 'loading.tsx'),
  ref: path.join(APP, '(public)', 'ref', '[code]', 'page.tsx'),
  redirect: srcPath('src/components/home/HomeRedirect.tsx'),
  header: srcPath('src/components/layout/Header.tsx'),
  sidebar: srcPath('src/components/layout/Sidebar.tsx'),
}
const SESSION = '{"jwt":"fixture"}'

function load(file, mocks, globals = {}) {
  const out = {}
  const code = ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  new Function('exports', 'require', ...Object.keys(globals), code)(out, name => name in mocks ? mocks[name] : name === '@/components/icons' ? require('./_icons.cjs') : require(name), ...Object.values(globals))
  return out.default ?? out
}

// ─── Head script ─────────────────────────────────
const headScript = read(FILES.layout).match(/const themeInitScript = `([\s\S]*?)`/)[1]
function runHead(pathname, stored, { search = '', theme = 'dark' } = {}) {
  const classes = new Set(['light']), replaced = []
  const root = { style: {}, classList: { add: c => classes.add(c), remove: c => classes.delete(c) } }
  const storage = { 'tamirhanem-theme': theme, th_user: stored }
  new Function('document', 'location', 'localStorage', headScript)(
    { documentElement: root },
    { pathname, search, replace: url => replaced.push(url) },
    { getItem: key => storage[key] ?? null })
  return { replaced, visibility: root.style.visibility, classes: [...classes] }
}

test('head script: only a session on "/" hides the page and leaves, whatever the query is', () => {
  const stay = { replaced: [], visibility: undefined, classes: ['dark'] }
  const leave = { replaced: ['/hizmet-sec'], visibility: 'hidden', classes: ['dark'] }
  assert.deepEqual(runHead('/', null), stay, 'guest')
  assert.deepEqual(runHead('/', '{"username":"x"}'), stay, 'a record without a token is a guest')
  assert.deepEqual(runHead('/', SESSION), leave, 'session')
  assert.deepEqual(runHead('/', SESSION, { search: '?x=1' }), leave, 'session with a query')
  assert.deepEqual(runHead('/', '{bozuk'), stay, 'corrupt JSON: no throw, the theme still applies')
  assert.deepEqual(runHead('/', 'null'), stay, 'a null record')
  assert.deepEqual(runHead('/blog', SESSION), stay, 'another path')
})

test('head script: a theme failure does not stop the redirect', () => {
  const replaced = []
  new Function('document', 'location', 'localStorage', headScript)(
    { documentElement: { style: {} } }, { pathname: '/', replace: url => replaced.push(url) }, { getItem: () => SESSION })
  assert.deepEqual(replaced, ['/hizmet-sec'], 'the two steps have their own try blocks')
})

// ─── HomeRedirect ────────────────────────────────
function mountRedirect({ jwt = '', visibility } = {}) {
  const env = { jwt, replaced: [], listeners: new Map(), leaving: false, cleanup: undefined }
  const router = { replace: url => env.replaced.push(url) }
  const Component = load(FILES.redirect, {
    react: {
      useState: () => [env.leaving, value => { env.leaving = value }],
      useLayoutEffect: effect => { env.effect = effect },
    },
    'next/navigation': { useRouter: () => router },
    '@/lib/mobil': { token: () => env.jwt },
  }, {
    window: {
      addEventListener: (name, fn) => env.listeners.set(name, fn),
      removeEventListener: (name, fn) => { if (env.listeners.get(name) === fn) env.listeners.delete(name) },
    },
    document: { documentElement: { style: { visibility } } },
  })
  env.render = () => Component()
  env.first = env.render()
  env.cleanup = env.effect()
  return env
}

test('HomeRedirect: an in-app visit with a session covers the page and goes to the panel', () => {
  const env = mountRedirect({ jwt: 'fixture' })
  assert.equal(env.first, null, 'the server HTML is unchanged')
  assert.deepEqual(env.replaced, ['/hizmet-sec'])
  assert.match(env.render().props.className, /fixed inset-0 z-\[70\] bg-th-bg/)
})

test('HomeRedirect: a guest stays; a page restored from the back cache is checked again', () => {
  const env = mountRedirect()
  assert.deepEqual(env.replaced, [])
  assert.equal(env.render(), null)
  assert.deepEqual([...env.listeners.keys()], ['pageshow'], 'no session event is listened to')
  env.jwt = 'fixture'
  env.listeners.get('pageshow')({ persisted: false })
  assert.deepEqual(env.replaced, [], 'a normal load is not a restore')
  env.listeners.get('pageshow')({ persisted: true })
  assert.deepEqual(env.replaced, ['/hizmet-sec'])
  env.cleanup()
  assert.equal(env.listeners.size, 0)
})

test('HomeRedirect: does nothing while the head script is already leaving', () => {
  assert.deepEqual(mountRedirect({ jwt: 'fixture', visibility: 'hidden' }).replaced, [])
})

test('HomeRedirect ignores session events, so the welcome step after sign-up is not skipped', () => {
  assert.doesNotMatch(read(FILES.redirect), /th-auth|storage|login-modal-closed/)
})

test('the home page stays a static server component with HomeRedirect first', () => {
  const page = read(FILES.page)
  assert.match(page, /<>\s*<HomeRedirect \/>\s*<Hero \/>/)
  assert.doesNotMatch(page, /'use client'|cookies\(|headers\(|force-dynamic/)
})

// ─── Header and Sidebar ──────────────────────────
function chrome(file, account) {
  const passthrough = new Proxy({}, {
    get: (_, tag) => ({ children, className, href }) => React.createElement(tag, { className, href }, children),
  })
  const Component = load(file, {
    'next/link': { __esModule: true, default: ({ href, children, className }) => React.createElement('a', { href, className }, children) },
    'next/image': { __esModule: true, default: () => null },
    'next/navigation': { usePathname: () => '/blog' },
    'framer-motion': { motion: passthrough, AnimatePresence: ({ children }) => children },
    '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
    '@/lib/mobil': { useAccount: () => ({ account }) },
    '@/components/providers/ThemeProvider': { useTheme: () => ({ theme: 'light', toggleTheme() {} }) },
    '@/components/layout/legal': { SUPPORT: { whatsapp: '#w', wrongPark: '#p', report: '#r' } },
    './NotificationBell': { __esModule: true, default: () => null },
  })
  return renderToStaticMarkup(React.createElement(Component))
}
const count = (html, href) => html.split(`href="${href}"`).length - 1

test('logo and home links: guest "/", customer /hizmet-sec, owner /isletmem', () => {
  const guest = null, customer = { id: 1 }, owner = { id: 2, service: { id: 3 } }
  // Sidebar: phone logo, drawer item, two vertical links, bottom bar item.
  for (const [file, links] of [[FILES.header, 1], [FILES.sidebar, 5]]) {
    const name = path.basename(file)
    assert.equal(count(chrome(file, guest), '/'), links, name + ' guest')
    const base = { '/hizmet-sec': count(chrome(file, guest), '/hizmet-sec'), '/isletmem': 0 }
    for (const [account, home] of [[customer, '/hizmet-sec'], [owner, '/isletmem']]) {
      const html = chrome(file, account)
      assert.equal(count(html, '/'), 0, name + ' keeps no "/" link for ' + home)
      // The owner block of the drawer has its own /isletmem link.
      const own = account === owner && file === FILES.sidebar ? 1 : 0
      assert.equal(count(html, home), base[home] + links + own, name + ' ' + home)
    }
  }
})

test('the drawer offers sign-in to guests only and Profilim to a signed-in user', () => {
  const guest = chrome(FILES.sidebar, null)
  assert.match(guest, /Giriş Yap/)
  assert.match(guest, /Kayıt Ol/)
  assert.doesNotMatch(guest, /Profilim/)
  for (const account of [{ id: 1 }, { id: 2, service: { id: 3 } }]) {
    const html = chrome(FILES.sidebar, account)
    assert.doesNotMatch(html, /Giriş Yap|Kayıt Ol/)
    assert.match(html, /<a href="\/profilim"[^>]*>(?:(?!<\/a>)[\s\S])*Profilim<\/a>/)
  }
})

test('Header and Sidebar no longer offer "Normal Site"', () => {
  for (const file of [FILES.header, FILES.sidebar]) assert.doesNotMatch(read(file), /Normal Site|\bGlobe\b/)
})

// ─── Referral link and loading ───────────────────
function openReferral(jwt) {
  const env = { replaced: [], saved: [], timers: 0 }
  const Component = load(FILES.ref, {
    react: { useEffect: effect => effect() },
    'next/navigation': { useParams: () => ({ code: 'ABC123' }), useRouter: () => ({ replace: url => env.replaced.push(url) }) },
    '@/lib/authRules': { cleanReferralCode: code => code, REFERRAL_MIN: 4, REFERRAL_STORAGE_KEY: 'ref' },
    '@/lib/mobil': { token: () => jwt },
    '@/components/shared/Loader': load(srcPath('src/components/shared/Loader.tsx'), {}),
  }, {
    localStorage: { setItem: (...args) => env.saved.push(args) },
    setTimeout: () => { env.timers++ },
  })
  Component()
  return env
}

test('referral link: a signed-in user goes to the panel with no pending code or sign-up window; a guest is unchanged', () => {
  assert.deepEqual(openReferral('fixture'), { replaced: ['/hizmet-sec'], saved: [], timers: 0 })
  assert.deepEqual(openReferral(''), { replaced: ['/'], saved: [['ref', 'ABC123']], timers: 1 })
})

test('the public loading text is correct Turkish', () => {
  const shared = { '@/components/shared/Loader': load(srcPath('src/components/shared/Loader.tsx'), {}) }
  assert.match(renderToStaticMarkup(React.createElement(load(FILES.loading, shared))), />Yükleniyor\.\.\.</)
})
