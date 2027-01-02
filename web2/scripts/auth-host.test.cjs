const { srcPath } = require('./_paths.cjs')
// P02: the login window lives in AuthHost (root layout), not in Header.
// Run: node --test scripts/auth-host.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

// A root-level app file (src/app/layout.tsx) is ambiguous through srcPath once the route groups carry their own.
const read = rel => fs.readFileSync(/^src\/app\/[^/]+$/.test(rel) ? path.resolve(process.cwd(), rel) : srcPath(rel), 'utf8')
const authHost = read('src/components/layout/AuthHost.tsx')
const header = read('src/components/layout/Header.tsx')
const layout = read('src/app/layout.tsx')
const serviceDetail = read('src/app/servis-ara/[id]/page.tsx')

function transpile(file) {
  return ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
}

// Minimal React/LoginModal/window stand-ins so the real listener code runs.
function mountAuthHost() {
  const states = []
  let cursor = 0
  let props = null
  const lastProps = () => props
  const listeners = new Map()
  const fakeReact = {
    useState(initial) {
      const index = cursor++
      if (!(index in states)) states[index] = initial
      return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value }]
    },
    useEffect(effect) { effect() },
  }
  const fakeModal = p => { props = p; return null }
  const fakeJsx = (type, props) => ({ type, props })
  const fakeWindow = {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
    dispatchEvent: event => { dispatched.push(event.type); return true },
  }
  const dispatched = []
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail } }
  const out = {}
  new Function('exports', 'require', 'window', 'CustomEvent', '__jsx', transpile('src/components/layout/AuthHost.tsx'))(
    out, name => name === 'react' ? fakeReact
      : name === 'react/jsx-runtime' ? { jsx: fakeJsx, jsxs: fakeJsx }
      : name === '@/components/shared/LoginModal' ? { __esModule: true, default: fakeModal } : require(name),
    fakeWindow, CustomEvent, fakeJsx)
  const open = detail => listeners.get('open-login-modal')(new CustomEvent('open-login-modal', { detail }))
  // One render: the component body (hooks replay) and the element it returns.
  const render = () => { cursor = 0; const element = out.default(); element.type(element.props) }
  render()
  return { states, listeners, open, render, props: lastProps, dispatched }
}

test('AuthHost owns the only LoginModal mount; Header keeps none', () => {
  assert.match(authHost, /<LoginModal\b/, 'AuthHost renders LoginModal')
  assert.match(authHost, /'use client'/)
  assert.doesNotMatch(header, /LoginModal/, 'Header no longer imports or renders LoginModal')
  assert.doesNotMatch(header, /addEventListener\('open-login-modal'/, 'Header no longer listens for open-login-modal')
  assert.match(header, /addEventListener\('th-auth',\s*sync\)/, 'Header still syncs thUser through th-auth after login')
  assert.match(header, /dispatchEvent\(new CustomEvent\('open-login-modal', \{ detail: \{ tab: 'login' \} \}\)\)/)
  assert.match(header, /dispatchEvent\(new CustomEvent\('open-login-modal', \{ detail: \{ tab: 'register' \} \}\)\)/)
})

test('event detail maps to modal props exactly as before', () => {
  const host = mountAuthHost()
  assert.equal(host.states[0], false, 'closed until an event arrives')

  host.open({ tab: 'register', intro: true, email: 'a@b.test' })
  assert.deepEqual(host.states, [true, 'register', 'a@b.test', true])
  host.render()
  assert.equal(host.props().isOpen, true)
  assert.equal(host.props().defaultTab, 'register')
  assert.equal(host.props().introRegistration, true)
  assert.equal(host.props().defaultEmail, 'a@b.test')

  host.open({ tab: 'login', intro: true })
  assert.deepEqual(host.states, [true, 'login', '', false], 'intro only applies to the register tab; email resets')

  host.open(undefined)
  assert.deepEqual(host.states, [true, 'login', '', false], 'bare event (mobil.login()) opens the plain login tab')

  host.open({ tab: 'register', email: 42 })
  assert.deepEqual(host.states, [true, 'register', '', false], 'non-string email is ignored')

  host.render()
  host.props().onClose()
  assert.equal(host.states[0], false, 'onClose closes the modal')
})

test('root layout mounts exactly one AuthHost outside SessionGates, before IntroModal', () => {
  assert.equal((layout.match(/<AuthHost\s*\/>/g) || []).length, 1)
  const authHostAt = layout.indexOf('<AuthHost />')
  const gatesAt = layout.indexOf('<SessionGates>')
  const introAt = layout.indexOf('<IntroModal />')
  const themeAt = layout.indexOf('<ThemeProvider>')
  assert.ok(themeAt > -1 && themeAt < authHostAt, 'inside ThemeProvider')
  assert.ok(authHostAt < gatesAt, 'outside/above SessionGates')
  assert.ok(authHostAt < introAt, 'its listener attaches before IntroModal can dispatch')
  assert.match(layout, /import AuthHost from '@\/components\/layout\/AuthHost'/)
})

// The service page's intent rule, taken from its source so the real line is what runs.
const closedHandlerSource = serviceDetail.match(/const onClosed = (\(\) => \{ if \(!token\(\)\) loginIntent\.current = null \})/)?.[1]
const closedHandler = new Function('token', 'loginIntent', 'return ' + closedHandlerSource)

// LoginModal.finishLogin order (LoginModal.tsx): th_user written, th-auth, onLogin, then requestClose → onClose.
function finishLogin(env) {
  env.storage.set('th_user', '{"jwt":"fixture"}')
  env.events.push('th-auth')
  env.events.push('onLogin')
  env.events.push('login-modal-closed')
  env.pendingActions()
}

function servicePage() {
  const env = { storage: new Map(), events: [], actions: [], loginIntent: { current: null }, currentUser: null }
  env.token = () => env.storage.get('th_user') ? 'fixture' : ''
  env.onClosed = closedHandler(env.token, env.loginIntent)
  env.pendingActions = () => {
    // The page's effect on currentUser: runs the pending action once, then drops the intent.
    if (!env.currentUser || !env.loginIntent.current) return
    const intent = env.loginIntent.current
    env.loginIntent.current = null
    env.actions.push(intent)
  }
  env.login = intent => { env.loginIntent.current = intent }
  env.cancel = () => env.onClosed()
  env.signIn = () => { env.currentUser = { jwt: 'fixture' }; finishLogin(env) }
  return env
}

test('(a) cancelled window: a later login writes no favorite and opens no question window', () => {
  assert.ok(closedHandlerSource, 'the page defines the signed-out-only clear')
  assert.match(serviceDetail, /addEventListener\('login-modal-closed', onClosed\)/)
  assert.match(serviceDetail, /removeEventListener\('login-modal-closed', onClosed\)/)
  assert.match(serviceDetail, /if \(intent === 'slot'\)[\s\S]*?loginIntent\.current = null[\s\S]*?if \(intent === 'discounts'\)[\s\S]*?if \(intent === 'question'\)/, 'the intent is dropped before any action runs, so it runs once')
  for (const intent of ['favorite', 'question']) {
    const page = servicePage()
    page.login(intent)
    page.cancel()
    assert.equal(page.loginIntent.current, null, intent + ': intent dropped while signed out')
    page.signIn()
    assert.deepEqual(page.actions, [], intent + ': no action after the later login')
  }
})

test('(b) successful login: the pending action runs exactly once, in the real finishLogin order', () => {
  for (const intent of ['favorite', 'question']) {
    const page = servicePage()
    page.login(intent)
    page.signIn()
    assert.deepEqual(page.actions, [intent], intent + ': once')
    page.pendingActions()
    page.onClosed()
    assert.deepEqual(page.actions, [intent], intent + ': not repeated by later effects or closes')
  }
})

test('(3) an intent set while the window is open survives a close only if the session exists; a stale intent never outlives a cancel', () => {
  const page = servicePage()
  page.login('favorite')
  page.cancel()
  page.signIn()
  page.login('question')
  page.onClosed()
  assert.equal(page.loginIntent.current, 'question', 'signed in: closing the window keeps the new intent')
})

test('AuthHost onClose closes first, then announces login-modal-closed', () => {
  const host = mountAuthHost()
  host.open({ tab: 'login' })
  host.render()
  const order = []
  host.props().onClose()
  order.push(host.states[0] === false ? 'closed' : 'open')
  order.push(...host.dispatched)
  assert.deepEqual(order, ['closed', 'login-modal-closed'])
})

test('service detail uses the shared event and keeps its pending action after login', () => {
  assert.doesNotMatch(serviceDetail, /showLoginModal|loginForm|handleLogin/, 'local login form removed')
  assert.doesNotMatch(serviceDetail, /\/api\/auth\/login/)
  assert.match(serviceDetail, /dispatchEvent\(new CustomEvent\('open-login-modal', \{ detail: \{ tab: 'login' \} \}\)\)/)
  assert.match(serviceDetail, /loginIntent\.current = intent/)
  assert.match(serviceDetail, /openLogin\('favorite'\)/)
  assert.match(serviceDetail, /openLogin\('question'\)/)
  assert.match(serviceDetail, /if \(!currentUser \|\| !intent\) return/, 'pending action waits for the session')
  assert.match(serviceDetail, /setShowQuestionModal\(true\)/)
  assert.match(serviceDetail, /void writeFavorite\(currentUser\.jwt, null\)/)
})
