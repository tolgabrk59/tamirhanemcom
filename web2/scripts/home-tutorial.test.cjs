// The home guide (oto-yikama/HomeTutorial.tsx): it waits for the session gates, and it never keeps the step of an
// account that left (a customer on 6 / 6 who turns into a guest has no sixth step: the page used to crash there).
// Run: node --test scripts/home-tutorial.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { appPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const h = React.createElement
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => h('svg', { 'data-icon': name }) })

/** user: the account id (0: a guest); saved: the stored step of that account; ready: what the session gates say. */
function tutorial({ user = 7, saved, ready = true, guestDone = false } = {}) {
  const store = new Map([['tamirhanem-intro-seen', '1']])
  if (saved != null) store.set('th-home-tour-' + (user || 'guest'), String(saved))
  if (guestDone) store.set('th-home-tour-guest', 'done')
  const session = { jwt: user ? 't' : '' }
  const gate = { ready }
  const timers = []
  const events = { addEventListener() {}, removeEventListener() {} }
  const box = { left: 10, top: 10, width: 40, height: 40, bottom: 50 }
  const target = { getClientRects: () => [box], getBoundingClientRect: () => box, scrollIntoView() {} }
  const node = { showModal() {}, close() {}, offsetWidth: 300, offsetHeight: 120, style: {} }
  let r
  const open = () => r.find(n => n.type === 'dialog')
  r = createRenderer({
    stubs: { '@/components/icons': icons, '@/components/SessionGates': { useTutorialReady: () => gate.ready }, '@/lib/mobil': { mobileButton: '', token: () => session.jwt } },
    globals: {
      window: { ...events, innerWidth: 390, innerHeight: 844 }, navigator: { onLine: true }, ResizeObserver: class { observe() {} disconnect() {} },
      // Like the page: an open window (the guide itself too) answers the "is a window open" question.
      document: { ...events, hidden: false, documentElement: { style: {} }, querySelectorAll: () => [target], querySelector: () => open()[0] ?? null },
      localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
      setTimeout: run => timers.push(run), clearTimeout: id => { timers[id - 1] = null },
    },
  })
  // No DOM here: the two refs of the guide (the window and its card) get a stand-in.
  const useRef = r.react.useRef
  r.react.useRef = value => { const ref = useRef(value); if (value === null) ref.current ??= node; return ref }
  const Tutorial = r.load(appPath('oto-yikama/HomeTutorial.tsx')).default
  const show = id => { session.jwt = id ? 't' : ''; r.set(h(Tutorial, id ? { accountId: id } : {})) }
  show(user)
  return {
    r, store, gate, show,
    /** Runs the timers that wait (the 500 ms before the guide opens), then draws. */
    async tick() { await r.settle(); for (const run of timers.splice(0)) run?.(); await r.settle() },
    guide() { const dialog = open()[0]; return dialog ? r.text(dialog).replace(/\s+/g, ' ') : null },
  }
}

test('not ready: the guide stays closed; it opens once the gates turn ready', async () => {
  const t = tutorial({ ready: false })
  await t.tick(); await t.tick()
  assert.equal(t.guide(), null, 'closed while the consent state is unknown or a consent waits')
  t.gate.ready = true; t.r.touch()
  await t.tick()
  assert.match(t.guide(), /^Bildirimler.*1 \/ 6/)
  t.gate.ready = false; t.r.touch()
  await t.r.settle()
  assert.equal(t.guide(), null, 'and it closes when they turn back')
})

test('a customer on the last step who turns into a guest: no crash, the guide closes', async () => {
  const t = tutorial({ saved: 5, guestDone: true })
  await t.tick()
  assert.match(t.guide(), /^Profilim.*6 \/ 6/)
  t.show(0)
  await t.r.settle() // steps[5] of a guest does not exist
  assert.equal(t.guide(), null)
  await t.tick()
  assert.equal(t.guide(), null, 'the guest finished the guide before')
  assert.equal(t.store.get('th-home-tour-guest'), 'done')
  assert.equal(t.store.get('th-home-tour-7'), '5', 'the customer keeps the place')
})

test('another account never continues on the step of the previous one', async () => {
  const t = tutorial({ saved: 2 })
  await t.tick()
  assert.match(t.guide(), /^Randevularım.*3 \/ 6/)
  t.show(0)
  await t.r.settle()
  assert.equal(t.guide(), null, 'the guide of the customer closes at once')
  await t.tick()
  assert.match(t.guide(), /^Giriş Yap.*1 \/ 5/, 'then the guest starts the own guide from its first step')
  // And back: the customer continues where the customer was.
  t.show(7)
  await t.r.settle()
  assert.equal(t.guide(), null)
  await t.tick()
  assert.match(t.guide(), /^Randevularım.*3 \/ 6/)
})
