// components/panel/BottomSheet: focus, the ways to close it, the lock during a save. Run: node --test scripts/bottom-sheet.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { srcFile } = require('./_paths.cjs')

async function open(props = {}, { strict = false } = {}) {
  const body = { name: 'body' }, document = { body, activeElement: body }
  const element = name => ({ name, disabled: false, focus() { if (!this.disabled) document.activeElement = this } })
  const opener = element('opener'), field = element('field')
  const page = createRenderer({ strict, globals: { document } })
  // The renderer has no DOM: the first ref of the component is its dialog.
  const node = { open: false, shown: 0, showModal() { this.open = true; this.shown++; document.activeElement = { name: 'Kapat' } }, close() { this.open = false; document.activeElement = body; opener.focus() }, querySelector: () => props.children ? field : null }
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
    page, seen, node, opener, dialog, focus: () => document.activeElement.name, async show(more) { show(more); await page.settle() },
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
  const view = await open()
  assert.equal(view.cancel(), true, 'the caller decides, not the browser')
  view.click('outside')
  view.page.press('İptal')
  view.page.find(node => node.props['aria-label'] === 'Kapat')[0].props.onClick()
  assert.equal(view.seen.closed, 4)
  view.click('inside', 'outside')
  view.click('inside')
  assert.equal(view.seen.closed, 4)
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
