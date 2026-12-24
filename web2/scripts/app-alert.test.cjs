// Focus of components/shared/AppAlert: it comes back to the opener and Tab stays inside; Escape keeps its rule.
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { srcFile } = require('./_paths.cjs')

async function open(alert, { strict = false } = {}) {
  const body = { name: 'body' }, document = { body, activeElement: body }, keys = new Set()
  const element = (name, more = {}) => ({ name, isConnected: true, focus() { if (!this.disabled) document.activeElement = this }, ...more })
  const opener = element('opener'), other = element('other')
  const page = createRenderer({ strict, globals: { document, window: { addEventListener: (_, fn) => keys.add(fn), removeEventListener: (_, fn) => keys.delete(fn) } } })
  const state = { alert, closed: 0 }
  let buttons = []
  const box = element('box', { contains: node => node === box || buttons.includes(node), querySelectorAll: () => buttons })
  // The renderer has no DOM: the first ref of the component is its box, present while an alert is shown.
  const makeRef = page.react.useRef
  page.react.useRef = value => {
    const ref = makeRef(value)
    if (page.box ??= ref, page.box === ref) Object.defineProperty(ref, 'current', { configurable: true, get: () => state.alert ? box : null })
    return ref
  }
  const { AppAlert } = page.load(srcFile('src/components/shared/AppAlert'))
  const onClose = () => { state.closed++; show(null) }
  const show = next => {
    state.alert = next
    const names = next ? next.buttons?.map(b => b.text) ?? ['Tamam'] : []
    // A removed element loses the focus to the body, like in the browser.
    if (!next && box.contains(document.activeElement)) document.activeElement = body
    buttons = names.map(name => element(name))
    page.set(jsx.jsx('main', { children: state.gone ? null : jsx.jsx(AppAlert, { alert: next, onClose }) }))
  }
  opener.focus()
  show(alert)
  await page.settle()
  const key = (name, shiftKey = false) => { let stopped = false; for (const run of [...keys]) run({ key: name, shiftKey, preventDefault() { stopped = true } }); return stopped }
  return { page, state, document, opener, other, box, key, keys, show, focus: () => document.activeElement.name, at: i => buttons[i].focus() }
}
const ASK = { title: 'Çıkış', message: 'Emin misiniz?', buttons: [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Çıkış Yap', style: 'destructive' }] }

for (const strict of [false, true]) test('the focus goes to the dialog and back to its opener' + (strict ? ' (StrictMode)' : ''), async () => {
  const view = await open(ASK, { strict })
  assert.equal(view.focus(), 'box')
  view.page.press('Vazgeç')
  await view.page.settle()
  assert.deepEqual([view.state.closed, view.focus(), view.keys.size], [1, 'opener', 0])
})

test('a second alert keeps the first opener; unmounting returns the focus too', async () => {
  const view = await open(ASK)
  view.show({ title: 'Bilgi', message: 'Tamam' })
  await view.page.settle()
  assert.equal(view.focus(), 'box')
  view.state.gone = true
  view.show(null)
  await view.page.settle()
  assert.equal(view.focus(), 'opener')
})

test('focus an action moved elsewhere stays there; a removed opener is left alone', async () => {
  const view = await open({ ...ASK, buttons: [{ text: 'Git', onPress: () => view.other.focus() }] })
  view.page.press('Git')
  await view.page.settle()
  assert.equal(view.focus(), 'other')
  const gone = await open(ASK)
  gone.opener.isConnected = false
  gone.key('Escape')
  await gone.page.settle()
  assert.equal(gone.focus(), 'body')
})

test('an opener disabled during the action gets the focus back after the error alert', async () => {
  const view = await open(ASK)
  view.opener.disabled = true
  view.page.press('Çıkış Yap')
  await view.page.settle()
  assert.equal(view.focus(), 'body')
  view.show({ title: 'Hata', message: 'Olmadı' })
  await view.page.settle()
  view.opener.disabled = false
  view.page.press('Tamam')
  await view.page.settle()
  assert.equal(view.focus(), 'opener')
})

test('Tab and Shift+Tab stay among the buttons', async () => {
  const view = await open(ASK)
  assert.deepEqual([view.key('Tab'), view.focus()], [true, 'Vazgeç'])
  assert.equal(view.key('Tab'), false, 'the browser moves between the buttons')
  view.at(1)
  assert.deepEqual([view.key('Tab'), view.focus()], [true, 'Vazgeç'], 'the last wraps to the first')
  assert.deepEqual([view.key('Tab', true), view.focus()], [true, 'Çıkış Yap'], 'the first wraps to the last')
  assert.equal(view.key('Tab', true), false)
  view.box.focus()
  assert.deepEqual([view.key('Tab', true), view.focus()], [true, 'Çıkış Yap'])
  view.other.focus()
  assert.deepEqual([view.key('Tab'), view.focus()], [true, 'Vazgeç'], 'focus behind the dialog is brought back')
  const single = await open({ title: 'Bilgi', message: 'x' })
  single.key('Tab')
  assert.deepEqual([single.key('Tab'), single.focus(), single.key('Tab', true), single.focus()], [true, 'Tamam', true, 'Tamam'])
})

test('Escape closes only a cancellable alert', async () => {
  for (const [alert, closed] of [[ASK, 1], [{ title: 'a', message: 'b' }, 1], [{ title: 'a', message: 'b', buttons: [{ text: 'Sil', style: 'destructive' }] }, 0]]) {
    const view = await open(alert)
    view.key('Escape')
    await view.page.settle()
    assert.equal(view.state.closed, closed)
  }
})

test('a tone adds its icon above the title; without a tone there is none', async () => {
  const icons = view => view.page.find(node => 'data-tone' in node.props)
  for (const tone of ['success', 'warning', 'error']) {
    const view = await open({ title: 'Başlık', message: 'x', tone })
    assert.deepEqual(icons(view).map(node => node.props['data-tone']), [tone])
    const [box] = view.page.find(node => node.props.role === 'alertdialog')
    assert.deepEqual(box.children.slice(0, 2).map(node => node.type), ['div', 'h2'])
  }
  assert.equal(icons(await open(ASK)).length, 0)
})
