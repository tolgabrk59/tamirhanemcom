const { srcPath } = require('./_paths.cjs')
// The shared spinner that replaces plain "Yükleniyor…" texts (mobile: ActivityIndicator).
// Run: node --test scripts/loader.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const file = srcPath('src/components/shared/Loader.tsx')
const out = {}
new Function('exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  fileName: 'Loader.tsx', compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(out, name => require(name))
const { Loader } = out
const markup = props => renderToStaticMarkup(React.createElement(Loader, props))
const spinner = html => html.match(/<span aria-hidden="true" class="([^"]*)"/)[1].split(/\s+/)

test('Loader: the visible part is a spinning brand ring, the label stays for screen readers inside role="status"', () => {
  const html = markup({ label: 'Yükleniyor…' })
  assert.match(html, /^<span role="status">/)
  assert.ok(spinner(html).includes('animate-spin') && spinner(html).includes('border-brand-500') && spinner(html).includes('border-t-transparent') && spinner(html).includes('rounded-full'), spinner(html).join(' '))
  assert.match(html, /<span class="sr-only">Yükleniyor…<\/span><\/span>$/, 'the text is not deleted: it is only visually hidden')
  assert.ok(!html.includes('>Yükleniyor…</span></span></span>'), 'no visible copy of the label is left')
})

test('Loader: large is the 32px page/list ring, small the 18px ring of a button or row; className reaches the root', () => {
  assert.ok(spinner(markup({ label: 'x' })).includes('size-8') && spinner(markup({ label: 'x' })).includes('border-[3px]'))
  assert.ok(spinner(markup({ label: 'x', size: 'small' })).includes('size-[18px]') && !spinner(markup({ label: 'x', size: 'small' })).includes('size-8'))
  assert.match(markup({ label: 'x', className: 'flex justify-center p-4' }), /^<span role="status" class="flex justify-center p-4">/)
})

test('Loader: status={false} adds no role, for places that already sit in a role="status" or aria-busy container', () => {
  assert.match(markup({ label: 'Güncelleniyor…', size: 'small', status: false }), /^<span><span aria-hidden="true"/)
  assert.match(markup({ label: 'Güncelleniyor…', size: 'small', status: false }), /<span class="sr-only">Güncelleniyor…<\/span>/)
})
