// P19: the notification window of the home page and of the panel title gives the focus back to its bell only after
// the window has left the page; the campaign gate resets only on a session change; a home panel still goes to its
// target when the session changed in another tab meanwhile.
// Run: node --test scripts/p19-close-focus.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const h = React.createElement
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
let account = { id: 14, name: 'Deniz', service: { id: 12 } }

/** A bell with its window stubbed as x-panel; the frames the close asks for are kept, not run. */
async function bell(file, mount, pick) {
  const frames = [], focus = [], drawn = []
  const r = createRenderer({
    stubs: {
      'react-dom': { createPortal: node => node },
      'next/navigation': { usePathname: () => '/isletmem' },
      'next/link': { default: ({ children, prefetch, ...props }) => h('a', props, children) },
      '@/components/icons': icons,
      '@/lib/portalRoot': { portalRoot: () => ({}) },
      '@/lib/notification-badge': { useUnreadCount: () => 0, refreshBadge() {} },
      '@/lib/businessRules': { mediaUrl: () => '' },
      '@/lib/panelRules': { PERIODS: [], photoUrl: () => null, todayHours: () => '' },
      '@/lib/utils': { cn: (...parts) => parts.filter(Boolean).join(' ') },
      '@/lib/mobil': { panel: '' },
      './BusinessProvider': { useBusiness: () => ({ session: { account } }) },
      './titleBell': { titleBellDrawn(next) { drawn.push(next) } },
      './NotificationPanel': { default: ({ close }) => h('x-panel', { close }) },
      '@/components/layout/NotificationPanel': { default: ({ close }) => h('x-panel', { close }) },
    },
    globals: {
      window: { addEventListener() {}, removeEventListener() {} },
      requestAnimationFrame: run => { frames.push(run); return frames.length },
    },
  })
  r.set(mount(r.load(srcPath(file))))
  await r.settle()
  const windows = () => r.find(n => n.type === 'x-panel').length
  const trigger = r.find(pick)[0]
  // The host nodes of the harness carry no element: the button's own ref object is filled here, with a focus that
  // records whether the window was still in the page when it ran (a modal dialog makes the rest inert, so a focus
  // under it is lost).
  trigger.props.ref.current = { focus(options) { focus.push({ windows: windows(), options }) } }
  trigger.props.onClick()
  await r.settle()
  assert.equal(windows(), 1, 'the window opened')
  r.find(n => n.type === 'x-panel')[0].props.close()
  // A frame the close asked for runs as the browser would, before React's next commit.
  for (const run of frames.splice(0)) run()
  await r.settle()
  return { r, focus, windows, trigger, drawn }
}

test('NotificationBell: the bell is focused once the notification window has left the page, never before', async () => {
  const { focus, windows, trigger } = await bell('src/components/layout/NotificationBell.tsx',
    mod => h(mod.default, { account }), n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog')
  assert.equal(windows(), 0, 'closed')
  assert.equal(trigger.props['aria-expanded'], false)
  assert.equal(focus.some(f => f.windows > 0), false, 'no focus while the window is still in the page ' + JSON.stringify(focus))
  assert.deepEqual(focus.map(f => [f.windows, f.options]), [[0, { preventScroll: true }]], 'focused once, after the window is gone')
})

test('PanelBell: the title bell of the panel is focused once the notification window has left the page, never before', async () => {
  const { focus, windows, trigger } = await bell(appPath('isletmem/PanelHero.tsx'),
    mod => h(mod.PanelBell), n => n.type === 'button' && 'data-panel-bell' in n.props)
  assert.equal(windows(), 0, 'closed')
  assert.equal(trigger.props['aria-expanded'], false)
  assert.equal(focus.some(f => f.windows > 0), false, 'no focus while the window is still in the page ' + JSON.stringify(focus))
  assert.deepEqual(focus.map(f => [f.windows, f.options]), [[0, { preventScroll: true }]], 'focused once, after the window is gone')
})

test('PanelBell: an account or business change rebuilds a closed bell without touching the title-bell registration', async () => {
  const first = account
  const { r, focus, windows, drawn } = await bell(appPath('isletmem/PanelHero.tsx'),
    mod => h(mod.PanelBell), n => n.type === 'button' && 'data-panel-bell' in n.props)
  const triggers = () => r.find(n => n.type === 'button' && 'data-panel-bell' in n.props)
  const open = async () => {
    const trigger = triggers()[0]
    trigger.props.ref.current = { focus(options) { focus.push({ windows: windows(), options }) } }
    trigger.props.onClick()
    await r.settle()
    assert.equal(windows(), 1, 'the current account opened its window')
  }
  try {
    await open()
    account = { ...first, id: 15 }
    r.set(h(r.load(appPath('isletmem/PanelHero.tsx')).PanelBell)); await r.settle()
    assert.equal(windows(), 0, 'the old account left with its notification window')
    assert.equal(triggers()[0].props['aria-expanded'], false)
    assert.equal(focus.length, 1, 'an account change is not a user close that returns focus')
    assert.deepEqual(drawn, [true], 'the same title-bell registration stays')
    await open()
    account = { ...account, service: { id: 13 } }
    r.set(h(r.load(appPath('isletmem/PanelHero.tsx')).PanelBell)); await r.settle()
    assert.equal(windows(), 0, 'the old business left with its notification window')
    assert.equal(triggers()[0].props['aria-expanded'], false)
    assert.equal(focus.length, 1)
    assert.deepEqual(drawn, [true])
    await open()
    r.find(n => n.type === 'x-panel')[0].props.close()
    await r.settle()
    assert.equal(windows(), 0)
    assert.equal(focus.length, 2, 'a user close still returns focus once')
    assert.deepEqual(focus[1], { windows: 0, options: { preventScroll: true } }, 'after the window is gone')
  } finally {
    account = first
    r.set(null); await r.settle()
  }
  assert.deepEqual(drawn, [true, false], 'the registration is released only when the panel bell leaves')
})

test('useCampaignGate: a refusal stays through a storage event of another key; th-auth, th_user and a cleared storage reset it', async () => {
  const handlers = {}
  let session = 'a'
  const asked = []
  const r = createRenderer({
    stubs: {
      '@/lib/campaignEligibility': { serverEligibility: async (id, jwt) => { asked.push([id, jwt]); return { state: 'denied', reason: 'Bu serviste hakkını kullandın', discount: null } } },
      '@/lib/mobil': { token: () => session },
    },
    globals: { window: { addEventListener(type, fn) { (handlers[type] ??= []).push(fn) }, removeEventListener() {} } },
  })
  const { useCampaignGate } = r.load(srcPath('src/lib/useCampaignGate.ts'))
  let gate
  function Probe() { gate = useCampaignGate(); return null }
  r.set(h(Probe)); await r.settle()
  assert.deepEqual(Object.keys(handlers).sort(), ['storage', 'th-auth'])
  const fire = (type, event = {}) => { for (const fn of handlers[type] || []) fn(event) }
  assert.equal(await gate.ask(7, 'a', () => assert.fail('a denied customer does not go on')), false)
  await r.settle()
  assert.deepEqual(gate.refusal, { id: 7, reason: 'Bu serviste hakkını kullandın' })
  fire('storage', { key: 'th_seen', newValue: '1' })
  fire('storage', { key: 'tamirhanem-intro-seen', newValue: '1' })
  await r.settle()
  assert.deepEqual(gate.refusal, { id: 7, reason: 'Bu serviste hakkını kullandın' }, 'another key written in this or another tab leaves the refusal on the screen')
  session = 'b'
  fire('storage', { key: 'th_user', newValue: '{"id":2,"jwt":"b"}' })
  await r.settle()
  assert.equal(gate.refusal, null, 'th_user written in another tab: the refusal belonged to the other account')
  assert.equal(await gate.ask(7, 'b', () => assert.fail('denied')), false)
  await r.settle()
  assert.ok(gate.refusal, 'asked again for the account signed in now ' + JSON.stringify(asked))
  fire('th-auth')
  await r.settle()
  assert.equal(gate.refusal, null, 'a login or a logout here resets')
  assert.equal(await gate.ask(7, 'b', () => assert.fail('denied')), false)
  await r.settle()
  assert.ok(gate.refusal)
  session = ''
  fire('storage', { key: null, newValue: null })
  await r.settle()
  assert.equal(gate.refusal, null, 'a cleared storage ends the session: reset')
  assert.deepEqual(asked, [[7, 'a'], [7, 'b'], [7, 'b']], 'every query went out for the session it was asked for')
})

test('useHomePanel: a dismiss with a target still goes there when the session changed in another tab meanwhile', async () => {
  const handlers = {}, timers = [], pushes = [], closed = []
  let session = 'a', panel, shown = 0
  const router = { push: url => pushes.push(url) }
  const r = createRenderer({
    stubs: { 'next/navigation': { useRouter: () => router }, '@/lib/mobil': { token: () => session } },
    globals: {
      window: { addEventListener(type, fn) { (handlers[type] ??= []).push(fn) }, removeEventListener() {} },
      document: { documentElement: { style: {} } },
      location: { href: 'https://fixture.invalid/oto-yikama' },
      history: { state: { thHomePanel: true }, back() { for (const fn of handlers.popstate || []) fn() }, pushState() {} },
      matchMedia: () => ({ matches: true }),
      setTimeout: (run, ms) => { timers.push([run, ms]); return timers.length },
      clearTimeout() {},
    },
  })
  const { useHomePanel } = r.load(srcPath('src/components/layout/useHomePanel.ts'))
  function Probe() {
    panel = useHomePanel(() => closed.push('close'))
    if (!panel.ref.current) panel.ref.current = { showModal() { shown++ }, close() { closed.push('dialog.close') } }
    return h('dialog', { ref: panel.ref, 'data-leaving': panel.leaving })
  }
  r.set(h(Probe)); await r.settle()
  assert.equal(shown, 1)
  session = 'u'
  panel.dismiss('/randevu?serviceId=4&campaign=2')
  await r.settle()
  assert.equal(r.find(n => n.type === 'dialog')[0].props['data-leaving'], true, 'history.back() started the leaving')
  assert.deepEqual(timers.map(([, ms]) => ms), [0], 'reduced motion: no wait')
  timers[0][0]()
  assert.deepEqual(closed, ['close'], 'the window closed')
  assert.deepEqual(pushes, ['/randevu?serviceId=4&campaign=2'], 'and went on to the target, for the account signed in now')
  r.set(null); await r.settle()
  assert.deepEqual(closed, ['close', 'dialog.close'], 'the dialog is closed when the panel leaves')
})
