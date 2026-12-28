// Run from web2 with node --test scripts/legal-reader.test.cjs
// P19: the consent texts open in the screen through one reader (src/components/shared/LegalReader.tsx), as mobile
// LegalModal.tsx / CompleteGoogleProfile.tsx:180-191 do; ReConsentGate.tsx:99-108 opens the version asked for and, when
// the copy at hand is another version, the link instead. The text source is the web's own document page
// (src/components/legal/LegalDocument.tsx), read here from a stand-in response.
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const h = React.createElement
const FILE = srcPath('src/components/shared/LegalReader.tsx')
/** A document page as LegalDocument.tsx draws it: the h1, the "Sürüm" line (its text nodes apart, as React serves them), the article; then Next's payload. */
const page = (version = '1.5', title = 'Kullanıcı Sözleşmesi') =>
  `<!DOCTYPE html><html><head><title>x</title></head><body><div class="section-container"><h1 class="text-3xl">${title}</h1>` +
  `<p class="text-th-fg-muted text-sm">\n Sürüm <!-- -->${version}<!-- --> · Yürürlük: <!-- -->10 Aralık 2026<!-- -->\n</p>` +
  `<article class="glass-card p-6 md:p-10 text-sm leading-relaxed text-th-fg-sub legal-md min-w-0"><h2 id="kapsam-ve-amac">1. KAPSAM</h2><p>Birinci &amp; paragraf.</p></article>` +
  `</div><script>self.__next_f.push([1,"3:\\u003carticle class=\\\"legal-md\\\">payload</article>"])</script></body></html>`
const noArticle = '<html><body><div class="glass-card p-8"><p>Bu belge şu anda yüklenemedi.</p></div></body></html>'

/** A window whose listeners know the capture phase and stopPropagation, like the browser's. */
function target() {
  const listeners = {}
  return {
    addEventListener: (type, fn, capture) => {
      ;((listeners[type] ??= { capture: new Set(), bubble: new Set() })[capture ? 'capture' : 'bubble']).add(fn)
    },
    removeEventListener: (type, fn, capture) => listeners[type]?.[capture ? 'capture' : 'bubble'].delete(fn),
    dispatchEvent: event => {
      const list = listeners[event.type]
      if (!list) return
      event.stopped = false
      event.stopPropagation = () => { event.stopped = true }
      event.preventDefault ??= () => {}
      for (const fn of [...list.capture, ...list.bubble]) {
        if (event.stopped) break
        fn(event)
      }
    },
    count: (type, capture) => listeners[type]?.[capture ? 'capture' : 'bubble'].size ?? 0,
  }
}

/** The reader over a window with a page listener of its own (LoginModal's Escape and Tab trap sit on the bubble phase).
 *  defer: the page answer waits until `answer` is called. */
function mount({ html = page(), status = 200, offline = false, component = 'reader', props = {}, defer = false } = {}) {
  const window = target(), requests = [], seen = [], icon = () => null
  const document = { body: 'BODY', activeElement: null }
  let portal = null, answer
  const r = createRenderer({
    stubs: {
      'react-dom': { createPortal: (children, container) => { portal = container; return children } },
      '@/components/icons': { AlertCircle: icon, ExternalLink: icon, Loader2: icon, X: icon },
    },
    globals: {
      window, document,
      fetch: (url, init) => {
        requests.push([url, init])
        if (defer) return new Promise(resolve => { answer = resolve })
        return offline ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({ ok: status < 400, status, text: async () => html })
      },
    },
  })
  window.addEventListener('keydown', event => seen.push(event.key))
  const mod = r.load(FILE)
  const opener = { isConnected: true, focused: 0, focus() { this.focused++; document.activeElement = this } }
  document.activeElement = opener
  const close = { count: 0 }
  const common = { href: '/kullanim-sartlari', title: 'Kullanıcı Sözleşmesi' }
  r.set(component === 'reader'
    ? h(mod.default, { ...common, ...props, onClose: () => { close.count++ } })
    : h('label', null, h('input', { type: 'checkbox', checked: false, onChange() { assert.fail('reading is not consenting') } }), ' ', h(mod.LegalLink, { ...common, ...props }, 'Kullanıcı Sözleşmesi')))
  return { r, mod, window, document, requests, seen, opener, close, portal: () => portal, answer: value => answer(value) }
}
const dialog = m => m.r.find(node => node.props.role === 'dialog' && node.props['aria-labelledby'] === 'legal-reader-title')
const closeButton = m => m.r.find(node => node.type === 'button' && node.props['aria-label'] === 'Kapat')
const link = (m, href = '/kullanim-sartlari') => m.r.find(node => node.type === 'a' && node.props.href === href)
/** A click on a host node; `currentTarget` is the element the browser would hand over (the focused link). */
const click = (node, extra = {}, currentTarget = node) => {
  const event = { prevented: 0, button: 0, preventDefault() { this.prevented++ }, currentTarget, ...extra }
  node.props.onClick(event)
  return event
}

test('readLegalPage: the article, the title and the "Sürüm" line of a document page; nothing without the article', () => {
  const { readLegalPage, sameVersion } = mount().mod
  const found = readLegalPage(page('1.5', 'Kullanıcı Sözleşmesi'))
  assert.deepEqual(found, {
    title: 'Kullanıcı Sözleşmesi', version: '1.5', meta: '1.5 · Yürürlük: 10 Aralık 2026',
    body: '<h2 id="kapsam-ve-amac">1. KAPSAM</h2><p>Birinci &amp; paragraf.</p>',
  })
  assert.equal(readLegalPage(noArticle), null, 'the " yüklenemedi" page has no article')
  assert.equal(readLegalPage(''), null)
  assert.equal(readLegalPage('<html><body></body></html>'), null)
  // The page prints the version without the letter; the consent status sends it with one.
  for (const [asked, atHand] of [['v1.5', '1.5'], ['1', 'v1'], ['V2.0', '2.0'], [' v1.4 ', '1.4']]) assert.equal(sameVersion(asked, atHand), true, asked + ' ' + atHand)
  assert.equal(sameVersion('v1.5', '1.6'), false)
  assert.equal(sameVersion('1.10', '1.1'), false)
})

test('a plain click on a consent name opens the document in the screen: the page is read once, shown with its version, through a portal to the body', async () => {
  const m = mount({ component: 'link' })
  await m.r.settle()
  const a = link(m)[0]
  assert.equal(a.props.target, '_blank', 'the link stays a link to the page in a new tab')
  assert.match(a.props.rel, /noopener/)
  assert.equal(m.r.text(a), 'Kullanıcı Sözleşmesi')
  assert.equal(dialog(m).length, 0)
  const event = click(a, {}, m.opener)
  assert.equal(event.prevented, 1, 'the tab is not opened')
  assert.equal(m.opener.focused, 1, 'the focus is on the link when the window opens')
  await m.r.settle()
  const box = dialog(m)
  assert.equal(box.length, 1)
  assert.equal(box[0].props['aria-modal'], 'true')
  assert.equal(m.portal(), 'BODY', 'the window is not inside the consent label: a click in it cannot tick the box')
  assert.deepEqual(m.requests.map(([url, init]) => [url, init.cache]), [['/kullanim-sartlari', 'no-store']])
  const text = m.r.text()
  for (const part of ['Kullanıcı Sözleşmesi', 'Sürüm 1.5 · Yürürlük: 10 Aralık 2026']) assert.ok(text.includes(part), part)
  const article = m.r.find(node => node.type === 'article')
  assert.equal(article.length, 1)
  assert.ok(article[0].props.dangerouslySetInnerHTML.__html.includes('1. KAPSAM'), 'the text of the page, not a made-up one')
  assert.equal(m.r.find(node => node.type === 'input')[0].props.checked, false, 'reading ticks nothing')
  // Closing: the window is gone and the focus is back on the link.
  click(closeButton(m)[0])
  await m.r.settle()
  assert.equal(dialog(m).length, 0)
  assert.deepEqual([m.opener.focused, m.r.find(node => node.type === 'input')[0].props.checked], [2, false])
})

test('the browser\'s own ways to the link keep it: a modified click or the middle button opens no window and is not stopped', async () => {
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    const m = mount({ component: 'link' })
    await m.r.settle()
    assert.equal(click(link(m)[0], extra).prevented, 0, JSON.stringify(extra))
    await m.r.settle()
    assert.deepEqual([dialog(m).length, m.requests.length, m.opener.focused], [0, 0, 0], JSON.stringify(extra))
  }
})

test('Escape and Tab belong to the window: the page under it does not see them; Escape closes it and the focus returns; the listener leaves with it', async () => {
  const m = mount()
  await m.r.settle()
  assert.equal(m.window.count('keydown', true), 1, 'one capture listener')
  m.window.dispatchEvent({ type: 'keydown', key: 'Tab' })
  m.window.dispatchEvent({ type: 'keydown', key: 'Escape' })
  assert.deepEqual(m.seen, [], 'LoginModal\'s own Escape and Tab handlers (bubble phase) never ran')
  await m.r.settle()
  assert.equal(m.close.count, 1, 'closed once')
  // The parent closes the window (onClose); leaving the tree gives the focus back and takes the listener along.
  m.r.set(null)
  await m.r.settle()
  assert.deepEqual([m.opener.focused, m.window.count('keydown', true)], [1, 0], 'the focus back on the opener, no listener left')
  m.window.dispatchEvent({ type: 'keydown', key: 'Escape' })
  assert.deepEqual(m.seen, ['Escape'], 'the page has its keys back')
})

test('the version asked for (ReConsentGate.tsx:99-108): the same version is read in the screen, another one is not read in its place and the link stays', async () => {
  for (const [asked, shown] of [['v1.5', true], ['1.5', true], ['v1.6', false]]) {
    const m = mount({ props: { version: asked } })
    await m.r.settle()
    const text = m.r.text()
    assert.equal(m.r.find(node => node.type === 'article').length, shown ? 1 : 0, asked)
    if (shown) assert.ok(text.includes('Sürüm 1.5 · Yürürlük: 10 Aralık 2026'), asked)
    else {
      assert.match(text, /Elinizdeki metin 1\.5 sürümünde; istenen sürüm v1\.6/)
      const away = link(m).find(node => node.props.target === '_blank' && m.r.text(node).includes('Yeni sekmede aç'))
      assert.ok(away, 'the link to the page is at hand')
    }
  }
})

test('a page that cannot be read keeps the link: no connection, a refused answer, a page without the text; a late answer after the close is dropped', async () => {
  for (const options of [{ offline: true }, { status: 502 }, { html: noArticle }]) {
    const m = mount(options)
    await m.r.settle()
    assert.match(m.r.text(), /Metin yüklenemedi\. Bağlantıdan açabilirsiniz: Yeni sekmede aç/, JSON.stringify(options))
    assert.equal(m.r.find(node => node.type === 'article').length, 0)
    assert.ok(link(m).some(node => node.props.href === '/kullanim-sartlari' && node.props.target === '_blank'))
  }
  // The window closes before the answer; the answer then arrives for nobody.
  const late = mount({ component: 'link', defer: true })
  await late.r.settle()
  click(link(late)[0], {}, late.opener)
  await late.r.settle()
  assert.match(late.r.text(), /Metin yükleniyor/)
  click(closeButton(late)[0])
  await late.r.settle()
  assert.equal(dialog(late).length, 0)
  late.answer({ ok: true, status: 200, text: async () => page() })
  await late.r.settle()
  assert.deepEqual([dialog(late).length, late.r.find(node => node.type === 'article').length, late.requests.length], [0, 0, 1], 'the page was asked for once and shown never')
})
