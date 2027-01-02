// SessionGates tells the home guide when it may start through a store (useTutorialReady), not through a context above
// the page: a context change there made React draw a page again while its streamed segment was still hidden.
// Run: node --test scripts/session-gates.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { srcPath } = require('./_paths.cjs')
const { createRenderer, read } = require('./_render.cjs')

const h = React.createElement
const FILE = srcPath('src/components/SessionGates.tsx')
const doc = (accepted, version = 'v2') => ({ slug: 'kvkk', title: 'KVKK', version, effectiveDate: null, changeSummary: null, accepted })

/** A document page as LegalDocument.tsx draws it; the reader (shared/LegalReader.tsx) reads it from `page`. */
const page = (version = '1.3', title = 'KVKK Aydınlatma Metni') =>
  `<html><body><h1 class="text-3xl">${title}</h1><p class="text-th-fg-muted text-sm">\n Sürüm <!-- -->${version}<!-- --> · Yürürlük: <!-- -->10 Aralık 2026<!-- -->\n</p><article class="glass-card legal-md"><h2 id="a">1. MADDE</h2><p>KVKK metni.</p></article></body></html>`
/** jwt: the session; answers: one legal-consent reply per call (a function throws or returns the documents). page: the
 *  document page the reader gets for any document it asks for ('' or a refused answer: none). */
function gates({ jwt = '', answers = [], page: html = '', status = 200 } = {}) {
  const listeners = {}, calls = [], reads = []
  const session = { jwt }
  const target = { addEventListener: (name, run) => { listeners[name] = run }, removeEventListener: name => { delete listeners[name] }, dispatchEvent: event => listeners[event.type]?.(event) }
  const r = createRenderer({
    stubs: {
      'next/link': { default: ({ children, ...props }) => h('a', props, children) },
      'react-dom': { createPortal: children => children },
      '@/lib/mobil': {
        token: () => session.jwt, login() {},
        // The guest session of the first interaction (scripts/guest-quota.test.cjs): nothing here interacts.
        isPanelPath: () => true, ensureGuest: () => Promise.resolve(''),
        api: async (path, method) => { calls.push(method + ' ' + path); const next = answers.shift(); return { data: { documents: typeof next === 'function' ? await next() : next } } },
      },
    },
    globals: {
      window: target, document: { ...target, visibilityState: 'visible' }, localStorage: { removeItem() {} }, StorageEvent: class {}, Event: class { constructor(type) { this.type = type } }, confirm: () => true, setTimeout: () => 0, clearTimeout() {},
      fetch: async url => { reads.push(String(url)); return { ok: status < 400 && !!html, status, text: async () => html } },
    },
  })
  // The store hook of the small test React: read now, draw again when the store calls. Like React, it reads once more
  // when it starts to listen (a change between the draw and the subscription is not lost), and a reader that left
  // counts every call it still gets.
  const late = { calls: 0 }
  r.react.useSyncExternalStore = (subscribe, get) => {
    const drawn = get()
    r.react.useEffect(() => {
      let gone = false
      const stop = subscribe(() => { if (gone) late.calls++; r.touch() })
      if (get() !== drawn) r.touch()
      return () => { stop(); gone = true }
    }, [subscribe])
    return drawn
  }
  const mod = r.load(FILE)
  const draws = { page: 0 }
  const Page = () => { draws.page++; return h('main', null, 'sayfa') }
  const Reader = () => h('output', null, mod.useTutorialReady() ? 'hazır' : 'bekle')
  const page = h(Page)
  /** The tree with the reader, or without it (the reader left, the gates stay). */
  const mount = (reader = true) => r.set(h(mod.default, null, page, reader && h(Reader, { key: 'reader' })))
  mount()
  return { r, session, listeners, calls, reads, draws, late, mount, state: () => r.find(node => node.type === 'output').map(node => r.text(node)).join() }
}

test('the readiness is a store: no context wraps the page', () => {
  const source = read(FILE)
  assert.ok(!/createContext|\.Provider|useContext|useDeferredValue/.test(source.replace(/\/\/.*$/gm, '')), 'no context above the page, nothing deferred')
  assert.match(source, /export const useTutorialReady = \(\) => useSyncExternalStore\(subscribe, snapshot, onServer\)/)
  assert.match(source, /const onServer = \(\) => false/, 'the server and the first client draw agree: not ready')
  assert.match(source, /<>\n      \{children\}\n/, 'the page is passed through as it came')
  for (const file of ['src/app/oto-yikama/HomeTutorial.tsx', 'src/app/oto-yikama/MobileExtras.tsx']) {
    const reader = read(srcPath(file))
    assert.match(reader, /=useTutorialReady\(\)/, file)
    assert.doesNotMatch(reader, /useContext|[^e]TutorialReady/, file + ' reads no context')
  }
})

test('a guest turns ready after the first check; the reader hears it', async () => {
  const g = gates()
  assert.equal((await g.r.settle(), g.state()), 'hazır')
  assert.deepEqual(g.calls, [], 'a guest asks the server for nothing here: no consent status; its guest session waits for an interaction (scripts/guest-quota.test.cjs)')
})

test('a consent that waits keeps the guide closed until it is accepted', async () => {
  const g = gates({ jwt: 't', answers: [[doc(false)], [doc(true)]] })
  await g.r.settle()
  assert.equal(g.state(), 'bekle')
  assert.match(g.r.text(), /Yasal Metinlerimizi Güncelledik/)
  g.r.type('Yukarıdaki', true); await g.r.settle()
  g.r.press('Onayla ve Devam Et'); await g.r.settle()
  assert.equal(g.state(), 'hazır')
  assert.doesNotMatch(g.r.text(), /Yasal Metinlerimizi Güncelledik/)
  assert.deepEqual(g.calls, ['GET legal-consent/status', 'POST legal-consent/accept'])
})

test('an unknown consent state (the request fails) is not ready', async () => {
  const g = gates({ jwt: 't', answers: [() => { throw Error('ağ') }] })
  await g.r.settle()
  assert.equal(g.state(), 'bekle')
})

test('ready, then a later check fails: the state is unknown again, not ready', async () => {
  const g = gates({ jwt: 't', answers: [[doc(true)], () => { throw Error('ağ') }] })
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
  g.listeners.visibilitychange() // the page comes back to the front and asks again
  await g.r.settle()
  assert.deepEqual(g.calls, ['GET legal-consent/status', 'GET legal-consent/status'])
  assert.equal(g.state(), 'bekle')
  assert.doesNotMatch(g.r.text(), /Yasal Metinlerimizi Güncelledik/, 'no window for a state nobody knows')
})

test('another sign-in is not ready until its own consent state arrives', async () => {
  let answer
  const g = gates({ jwt: 't', answers: [[doc(true)], () => new Promise(done => { answer = done })] })
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
  g.session.jwt = 'u'
  g.listeners['th-auth']({ type: 'th-auth' })
  await g.r.settle()
  assert.equal(g.state(), 'bekle', 'the answer of the previous account does not count for this one')
  answer([doc(true)])
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
})

test('a reader that arrives in the draw that changes the value still hears the change', async () => {
  const g = gates({ jwt: 't', answers: [[doc(true)]] })
  g.mount(false)
  await g.r.settle()
  g.listeners['th-session-expired']() // ready turns off in the next draw ...
  g.mount() // ... the one the reader arrives in: it draws before the gates publish
  await g.r.settle()
  assert.equal(g.state(), 'bekle')
})

test('a reader that left is not called again', async () => {
  const g = gates({ jwt: 't', answers: [[doc(true)]] })
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
  g.mount(false)
  await g.r.settle()
  assert.equal(g.state(), '', 'the reader is gone')
  g.listeners['th-session-expired']()
  await g.r.settle()
  assert.match(g.r.text(), /Oturum Süresi Doldu/)
  assert.equal(g.late.calls, 0, 'the store dropped it')
})

test('ready turns off in the same draw as the expiry and the consent window', async () => {
  const g = gates({ jwt: 't', answers: [[doc(true)], [doc(false, 'v3')]] })
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
  g.listeners['th-session-expired']()
  await g.r.settle()
  assert.equal(g.state(), 'bekle')
  assert.match(g.r.text(), /Oturum Süresi Doldu/)
  // A new sign-in: not ready at once, then the consent window of the new account.
  g.listeners['th-auth']({ type: 'th-auth' })
  await g.r.settle()
  assert.equal(g.state(), 'bekle')
  assert.match(g.r.text(), /Yasal Metinlerimizi Güncelledik/)
})

test('leaving the tree clears the store', async () => {
  const g = gates()
  await g.r.settle()
  assert.equal(g.state(), 'hazır')
  const mod = g.r.load(FILE)
  const Reader = () => h('output', null, mod.useTutorialReady() ? 'hazır' : 'bekle')
  g.r.set(h(Reader))
  await g.r.settle()
  assert.equal(g.state(), 'bekle', 'no SessionGates, not ready')
})

// P19: "Oku" opens the document in the screen (ReConsentGate.tsx:99-108, LegalModal.tsx), read from the web's own
// document page (LegalDocument.tsx); the version the server asks for is the one shown. Another version, or a page that
// cannot be read, keeps the link to the page. Reading ticks nothing.
test('"Oku" opens the asked version of the text in the screen; the box stays unticked; another version or an unreadable page keeps the link', async () => {
  const reader = g => g.r.find(node => node.props.role === 'dialog' && node.props['aria-labelledby'] === 'legal-reader-title')
  const oku = g => g.r.find(node => node.type === 'a' && node.props.href === '/kvkk')[0].props.onClick({ preventDefault() {}, button: 0, currentTarget: { focus() {} } })
  const ready = gates({ jwt: 't', answers: [[doc(false, 'v1.3')], [doc(true, 'v1.3')]], page: page() })
  await ready.r.settle()
  assert.equal(ready.r.text(ready.r.find(node => node.type === 'a' && node.props.href === '/kvkk')[0]), 'Oku')
  oku(ready)
  await ready.r.settle()
  assert.equal(reader(ready).length, 1)
  assert.deepEqual(ready.reads, ['/kvkk'])
  assert.match(ready.r.text(), /Sürüm 1\.3 · Yürürlük: 10 Aralık 2026/)
  assert.match(ready.r.find(node => node.type === 'article')[0].props.dangerouslySetInnerHTML.__html, /1\. MADDE/)
  assert.equal(ready.r.input('Yukarıdaki').props.checked, false, 'reading ticks nothing')
  ready.r.find(node => node.type === 'button' && node.props['aria-label'] === 'Kapat')[0].props.onClick({})
  await ready.r.settle()
  assert.equal(reader(ready).length, 0)
  assert.equal(ready.r.input('Yukarıdaki').props.checked, false)
  // Another version than the one the server asks for: not read in its place (ReConsentGate.tsx:100-103), the link stays.
  const other = gates({ jwt: 't', answers: [[doc(false, 'v9')]], page: page() })
  await other.r.settle()
  oku(other)
  await other.r.settle()
  assert.equal(other.r.find(node => node.type === 'article').length, 0)
  assert.match(other.r.text(), /Elinizdeki metin 1\.3 sürümünde; istenen sürüm v9\. Güncel metni bağlantıdan açın: Yeni sekmede aç/)
  // A page that cannot be read: the link stays.
  const none = gates({ jwt: 't', answers: [[doc(false, 'v1.3')]], status: 502 })
  await none.r.settle()
  oku(none)
  await none.r.settle()
  assert.match(none.r.text(), /Metin yüklenemedi\. Bağlantıdan açabilirsiniz: Yeni sekmede aç/)
  assert.equal(none.r.input('Yukarıdaki').props.checked, false)
})
