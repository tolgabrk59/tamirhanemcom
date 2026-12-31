const { srcPath } = require('./_paths.cjs')
// The panel navigation with its real live hooks (useAppointmentEvents, useAppointmentBadge): one socket on every
// page of the panel at every width, the badge request only where the count is shown, a socket that survives a route
// change, and a MediaQueryList without addEventListener (old Safari).
// Run: node --test scripts/panel-nav-live.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { createRenderer } = require('./_render.cjs')
const h = React.createElement
const GUEST = { account: null, error: '', checking: false }
const MEMBER = { ...GUEST, account: { id: 1, services: [] } }

/** The panel at an address: a recorded socket.io, a recorded API, a window (with the given matchMedia, if any) and a document. */
function live(matchMedia) {
  let path = '/', session = GUEST
  const window = new EventTarget(), document = Object.assign(new EventTarget(), { hidden: false })
  if (matchMedia) window.matchMedia = matchMedia
  const sockets = [], requests = [], waits = []
  const io = url => {
    const listeners = new Map()
    const socket = {
      url, connects: 0, disconnects: 0,
      on: (name, fn) => listeners.set(name, [...(listeners.get(name) || []), fn]),
      emit() {},
      connect() { socket.connects++ },
      disconnect() { socket.disconnects++ },
      removeAllListeners() { listeners.clear() },
      fire: name => { for (const fn of listeners.get(name) || []) fn() },
    }
    sockets.push(socket)
    return socket
  }
  const r = createRenderer({
    stubs: {
      'next/navigation': { usePathname: () => path, useRouter: () => ({}) },
      'next/link': { default: ({ children, ...props }) => h('a', props, children) },
      'next/image': { default: props => h('img', props) },
      '@/lib/mobil': {
        api: url => { requests.push(url); return new Promise(() => {}) },
        useAccount: () => session,
        useRole: () => ({ role: session.account ? 'customer' : 'guest', checking: session.checking }),
      },
      './mobil': { token: () => (session.account ? 'jwt-' + session.account.id : '') },
      'socket.io-client': { io },
    },
    // The 300ms debounce of a socket event runs at once; the badge's minute timer never fires.
    globals: { window, document, setTimeout: (fn, ms) => { waits.push(ms); fn(); return 0 }, setInterval: () => 0, clearInterval() {} },
  })
  const nav = r.load(srcPath('src/components/panel/PanelNav.tsx'))
  return {
    r, window, sockets, requests, waits,
    /** PanelNav with the panel's tab bar (it is given the shared count) at the address. */
    async draw(url, next = session) { path = url; session = next; r.set(h(nav.PanelNav, null, h(nav.PanelTabBar))); await r.settle() },
    async mount(element) { r.set(element); await r.settle() },
    async clear() { r.set(null); await r.settle() },
  }
}

test('phone, sub page: the panel keeps its one live socket; only the badge request waits for a bar page', async () => {
  const w = live()
  await w.draw('/profilim/araclar', MEMBER)
  assert.deepEqual([w.sockets.length, w.sockets[0]?.connects, w.requests.length], [1, 1, 0], 'one connected socket on a sub page below lg; no /api/user/appointments without the bar')
  const refreshed = []
  for (const name of ['th-appointment-refresh', 'th-inbox-push', 'th-inbox-updated']) w.window.addEventListener(name, () => refreshed.push(name))
  w.sockets[0].fire('appointment:updated')
  assert.deepEqual(refreshed, ['th-appointment-refresh', 'th-inbox-push'], 'a booking event still reaches the page (appointments, inbox)')
  w.sockets[0].fire('notificationUpdated')
  assert.deepEqual(refreshed, ['th-appointment-refresh', 'th-inbox-push', 'th-inbox-updated'], 'a read-state event still reaches the bell')
})

test('a route change keeps the socket: bar page, sub page, bar page — one connection, no disconnect', async () => {
  const w = live()
  await w.draw('/profilim', MEMBER)
  assert.deepEqual([w.sockets.length, w.sockets[0].disconnects, w.requests.length], [1, 0, 1], 'the bar page: the socket and one request')
  await w.draw('/profilim/araclar', MEMBER)
  assert.deepEqual([w.sockets.length, w.sockets[0].disconnects, w.requests.length], [1, 0, 1], 'the sub page: the same socket, no request')
  await w.draw('/firsatlar', MEMBER)
  assert.deepEqual([w.sockets.length, w.sockets[0].disconnects, w.requests.length], [1, 0, 2], 'back on a bar page: asked again, the socket untouched')
  await w.clear()
  assert.equal(w.sockets[0].disconnects, 1, 'leaving the panel closes it once')
})

test('one subscription in the panel: the bar with a shared count opens none; the public site bar, which shows no count, opens none either', async () => {
  const w = live()
  await w.draw('/profilim', MEMBER)
  assert.deepEqual([w.sockets.length, w.requests.length], [1, 1], 'PanelNav and the panel bar: one socket, one request')
  await w.clear()
  await w.mount(h(w.r.load(srcPath('src/components/layout/MobileTabs.tsx')).default))
  // 2026-12-31: the public bar carries the homepage's menu and has no Randevular tab, so it has no count to ask or hear about.
  assert.deepEqual([w.sockets.length, w.requests.length], [1, 1], 'the public site bar, alone: no socket and no request')
  await w.clear()
  assert.deepEqual(w.sockets.map(socket => socket.disconnects), [1])
})

test('a guest opens no socket and asks nothing, on a bar page too', async () => {
  const w = live()
  await w.draw('/profilim', GUEST)
  assert.deepEqual([w.sockets.length, w.requests.length], [0, 0])
})

test('from lg the rail shows the count: crossing the breakpoint asks the badge; the socket is not rebuilt', async () => {
  const listeners = []
  const mql = {
    matches: false,
    addEventListener: (_, fn) => listeners.push(fn),
    removeEventListener: (_, fn) => { const at = listeners.indexOf(fn); if (at >= 0) listeners.splice(at, 1) },
  }
  const w = live(() => mql)
  await w.draw('/profilim/araclar', MEMBER)
  assert.deepEqual([w.sockets.length, w.requests.length], [1, 0], 'below lg: the socket, no request on a sub page')
  mql.matches = true
  for (const fn of [...listeners]) fn()
  await w.r.settle()
  assert.deepEqual([w.sockets.length, w.requests.length], [1, 1], 'from lg the rail shows the count, so it is asked; the socket stays')
  mql.matches = false
  for (const fn of [...listeners]) fn()
  await w.r.settle()
  assert.deepEqual([w.sockets.length, w.requests.length, w.sockets[0].disconnects], [1, 1, 0], 'back below lg: no new request, no disconnect')
  await w.clear()
  assert.equal(listeners.length, 0, 'the breakpoint listener goes with the effect')
})

test('old Safari: a MediaQueryList without addEventListener is heard through addListener/removeListener; nothing throws', async () => {
  const added = [], removed = []
  let matches = false
  const w = live(() => ({ get matches() { return matches }, addListener: fn => added.push(fn), removeListener: fn => removed.push(fn) }))
  await w.draw('/profilim/araclar', MEMBER)
  assert.deepEqual([added.length, w.sockets.length, w.requests.length], [1, 1, 0], 'the legacy listener is registered; below lg no request')
  matches = true
  for (const fn of [...added]) fn()
  await w.r.settle()
  assert.equal(w.requests.length, 1, 'the change is read through the legacy listener')
  await w.clear()
  assert.deepEqual([removed.length, added.length], [1, 1], 'removed with the effect, registered once')
})

test('a MediaQueryList with neither listener API: the first reading only; nothing throws', async () => {
  for (const [matches, asked] of [[false, 0], [true, 1]]) {
    const w = live(() => ({ matches }))
    await w.draw('/profilim/araclar', MEMBER)
    assert.deepEqual([w.sockets.length, w.requests.length], [1, asked], 'matches=' + matches + ': the first reading decides')
  }
})
