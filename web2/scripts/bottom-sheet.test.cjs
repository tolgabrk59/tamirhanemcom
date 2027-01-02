// components/panel/BottomSheet: focus, the ways to close it, the lock during a save. Run: node --test scripts/bottom-sheet.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { srcFile } = require('./_paths.cjs')

async function open(props = {}, { strict = false } = {}) {
  const body = { name: 'body' }, document = { body, activeElement: body }
  const timers = []
  const window = {
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimeout() {},
  }
  const element = name => ({ name, disabled: false, focus() { if (!this.disabled) document.activeElement = this } })
  const opener = element('opener'), field = element('field')
  const page = createRenderer({ strict, globals: { document, window }, stubs: { './BottomSheet.module.css': { default: { sheet: 'sheet', sheetLeaving: 'sheetLeaving' } } } })
  // The renderer has no DOM: the first ref of the component is its dialog.
  // close() fires the dialog's own close event, as in a browser; the handler there calls onClose unless the sheet is busy.
  const node = {
    open: false, shown: 0,
    showModal() { this.open = true; this.shown++; document.activeElement = { name: 'Kapat' } },
    close() { if (!this.open) return; this.open = false; document.activeElement = body; opener.focus(); page.find(n => n.type === 'dialog')[0]?.props.onClose({ currentTarget: this }) },
    querySelector: () => props.children ? field : null,
  }
  const leave = []
  const added = []
  node.classList = { added, add(name) { added.push(name) }, contains: name => added.includes(name) }
  node.addEventListener = (type, fn) => { if (type === 'animationend') leave.push(fn) }
  const makeRef = page.react.useRef
  let first
  page.react.useRef = value => { const ref = makeRef(value); if ((first ??= ref) === ref) ref.current = node; return ref }
  const BottomSheet = page.load(srcFile('src/components/panel/BottomSheet')).default
  const seen = { closed: 0, sent: 0 }
  const show = more => page.set(more === null ? null : jsx.jsx(BottomSheet, { title: 'Servis Adını Düzenle', onClose: () => seen.closed++, onSubmit: () => seen.sent++, ...props, ...more }))
  opener.focus()
  show()
  await page.settle()
  const dialog = () => page.find(n => n.type === 'dialog')[0]
  return {
    page, seen, node, opener, dialog, leave, timers, focus: () => document.activeElement.name, async show(more) { show(more); await page.settle() },
    /** The leave animation reports its end: the sheet closes and the focus goes back to the opener. */
    async finish() { assert.ok(leave.length, 'a close started the leave animation'); leave.shift()({ pseudoElement: '' }); await page.settle() },
    cancel() { let stopped = false; dialog().props.onCancel({ preventDefault() { stopped = true } }); return stopped },
    click(down, up = down) { const at = where => ({ target: where === 'outside' ? node : {}, currentTarget: node }); dialog().props.onPointerDown(at(down)); dialog().props.onClick(at(up)) },
  }
}

for (const strict of [false, true]) test('labelled modal; the first field has the focus, the opener gets it back' + (strict ? ' (StrictMode)' : ''), async () => {
  const view = await open({ children: 'alan' }, { strict })
  const [title] = view.page.find(node => node.type === 'h2')
  assert.deepEqual([view.dialog().props['aria-labelledby'], view.page.text(title)], [title.props.id, 'Servis Adını Düzenle'])
  assert.deepEqual([view.node.open, view.focus()], [true, 'field'])
  await view.show(null)
  assert.deepEqual([view.node.open, view.focus()], [false, 'opener'])
  assert.equal((await open()).focus(), 'Kapat', 'without a field the browser chooses')
})

test('an opener that is enabled in the closing commit still gets the focus', async () => {
  const view = await open({ children: 'alan' })
  view.opener.disabled = true
  const close = view.node.close
  view.node.close = function () { close.call(this); view.opener.disabled = false }
  await view.show(null)
  assert.equal(view.focus(), 'opener')
})

test('Escape, the backdrop, Kapat and İptal close it; a drag that ends outside does not', async () => {
  // Each way closes its own sheet: with the leave animation, the first one unmounts before the next could run.
  for (const [way, close] of [
    ['Escape', view => { assert.equal(view.cancel(), true, 'the caller decides, not the browser'); view.finish() }],
    ['backdrop', view => { view.click('outside'); view.finish() }],
    ['İptal', view => { view.page.press('İptal'); view.finish() }],
    ['Kapat', view => { view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick(); view.finish() }],
  ]) {
    const view = await open()
    await close(view)
    assert.equal(view.seen.closed, 1, way)
  }
  const view = await open()
  view.click('inside', 'outside')
  view.click('inside')
  assert.deepEqual([view.seen.closed, view.leave.length], [0, 0], 'a drag that ends outside, and a click inside, leave it open')
})

test('busy: nothing closes or sends; a dialog the browser closed anyway opens again', async () => {
  const view = await open({ busy: true })
  assert.equal(view.cancel(), true)
  view.click('outside')
  for (const button of view.page.find(node => node.type === 'button')) assert.equal(button.props.disabled, true)
  await view.page.submit()
  view.node.open = false
  view.dialog().props.onClose({ currentTarget: view.node })
  assert.deepEqual([view.seen, view.node.open], [{ closed: 0, sent: 0 }, true])
  await view.show({ busy: false })
  view.dialog().props.onClose({ currentTarget: view.node })
  assert.equal(view.seen.closed, 0, 'the close event of a dialog that is open again')
  view.node.open = false
  view.dialog().props.onClose({ currentTarget: view.node })
  assert.equal(view.seen.closed, 1)
})

test('Kaydet sends the form once; the error is inside the sheet; without onSubmit there is no form', async () => {
  const view = await open({ error: 'Servis adı boş olamaz.', submitLabel: 'Ekle' })
  assert.equal(view.page.button('Ekle').props.type, 'submit')
  await view.page.submit()
  assert.equal(view.seen.sent, 1)
  const [error] = view.page.find(node => node.props.role === 'alert')
  assert.equal(view.page.text(error), 'Servis adı boş olamaz.')
  assert.ok(error.parents.some(node => node.type === 'dialog'))
  const bare = await open({ onSubmit: undefined })
  assert.deepEqual([bare.page.find(node => node.type === 'form').length, bare.page.find(node => node.type === 'button').length], [0, 1])
})

test('a close waits for the leave animation; a second close while it runs does nothing', async () => {
  const view = await open()
  view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
  assert.deepEqual([view.seen.closed, view.node.classList.added, view.leave.length], [0, ['sheetLeaving'], 1], 'still open until the animation ends')
  assert.equal(view.timers.length, 1, 'a fallback closes a sheet whose animation never reports its end')
  view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
  assert.deepEqual([view.seen.closed, view.leave.length, view.timers.length], [0, 1, 1], 'no second listener or timer')
  view.leave[0]({ pseudoElement: '' })
  await view.page.settle()
  assert.deepEqual([view.seen.closed, view.node.open, view.focus()], [1, false, 'opener'])
})

test('the entrance animation ending, or the backdrop leaving, does not close the sheet', async () => {
  const view = await open()
  view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
  // ::backdrop has its own leave animation with the same end event.
  view.leave[0]({ pseudoElement: '::backdrop' })
  assert.deepEqual([view.seen.closed, view.node.open], [0, true], 'the backdrop leaving does not close the sheet')
  // The entrance ends after the leave started only when the sheet was closed at once; not a leave of this sheet.
  view.node.classList.added.length = 0
  view.leave[0]({ pseudoElement: '' })
  await view.page.settle()
  assert.deepEqual([view.seen.closed, view.node.open], [0, true], 'an animationend without the leave class does not close it')
})

test('without an animationend the fallback timer closes the sheet', async () => {
  const view = await open()
  view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
  assert.equal(view.seen.closed, 0)
  view.timers[0].fn()
  await view.page.settle()
  assert.deepEqual([view.seen.closed, view.node.open], [1, false])
})

test('reduced motion, no matchMedia or no classList: the sheet closes in the same commit, nothing waits', async () => {
  for (const [window, withClassList] of [[{ matchMedia: () => ({ matches: true }) }, true], [{}, true], [{ matchMedia: () => ({ matches: false }) }, false]]) {
    const document = { body: { name: 'body' }, activeElement: null }
    const node = { open: false, showModal() { this.open = true }, close() { this.open = false }, querySelector: () => null }
    if (withClassList) node.classList = { add() { throw Error('no animation to start') } }
    const page = createRenderer({ globals: { document, window }, stubs: { './BottomSheet.module.css': { default: { sheet: 'sheet', sheetLeaving: 'sheetLeaving' } } } })
    const makeRef = page.react.useRef
    let first
    page.react.useRef = value => { const ref = makeRef(value); if ((first ??= ref) === ref) ref.current = node; return ref }
    const BottomSheet = page.load(srcFile('src/components/panel/BottomSheet')).default
    let closed = 0
    page.set(jsx.jsx(BottomSheet, { title: 'Filtreler', onClose: () => closed++, children: 'alan' }))
    await page.settle()
    page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
    assert.equal(closed, 1)
  }
})
