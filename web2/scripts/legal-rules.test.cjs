const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('fs')

function load(file, deps) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  new Function('exports', 'require', code)(exports, (name) => {
    if (name in deps) return deps[name]
    throw new Error('unexpected import ' + name)
  })
  return exports
}

const menu = load('src/lib/profileMenu.ts', {})
const legal = load('src/lib/legal.ts', { './profileMenu': menu })

test('same seven documents as mobile LegalPolicies, in order', () => {
  assert.deepEqual(menu.LEGAL_DOCUMENTS.map((d) => d.slug), [
    'kullanici-sozlesmesi',
    'kvkk',
    'gizlilik-politikasi',
    'acik-riza',
    'mesafeli-hizmet',
    'iptal-iade',
    'etk',
  ])
  for (const d of menu.LEGAL_DOCUMENTS) assert.match(d.href, /^\/[a-z-]+$/)
})

test('strapi placeholder resolves to the web page of the same document', () => {
  const text = 'Guncel versiyonu ${API_BASE}/legal/gizlilik-politikasi adresinde yayimlanmaktadir.'
  assert.equal(legal.resolveLegalPlaceholders(text), 'Guncel versiyonu /gizlilik adresinde yayimlanmaktadir.')
  assert.equal(legal.resolveLegalPlaceholders('${API_BASE}/legal/etk'), '/etk')
})

test('unknown slug falls back to its own path and other text stays untouched', () => {
  assert.equal(legal.resolveLegalPlaceholders('${API_BASE}/legal/bilinmeyen'), '/bilinmeyen')
  assert.equal(legal.resolveLegalPlaceholders('${API_BASE}/api/x'), '${API_BASE}/api/x')
  assert.equal(legal.resolveLegalPlaceholders('API_BASE /legal/kvkk'), 'API_BASE /legal/kvkk')
  assert.equal(legal.resolveLegalPlaceholders('1. KAPSAM\n- Madde'), '1. KAPSAM\n- Madde')
})
