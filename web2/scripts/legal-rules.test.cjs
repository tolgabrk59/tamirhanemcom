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

const realFetch = global.fetch
const buildPhase = 'phase-production-build'

async function withFetch(impl, phase, fn) {
  const prevPhase = process.env.NEXT_PHASE
  global.fetch = impl
  if (phase) process.env.NEXT_PHASE = phase
  else delete process.env.NEXT_PHASE
  try {
    return await fn()
  } finally {
    global.fetch = realFetch
    if (prevPhase === undefined) delete process.env.NEXT_PHASE
    else process.env.NEXT_PHASE = prevPhase
  }
}

const strapiOk = (list) => async () => ({ ok: true, status: 200, json: async () => ({ data: list }) })
const strapi503 = async () => ({ ok: false, status: 503, json: async () => ({}) })
const networkDown = async () => {
  throw new TypeError('fetch failed')
}
const entry = (slug, version) => ({ id: 1, attributes: { slug, version, title: 'T', content_md: 'x' } })

test('runtime: 503 and network error from Strapi throw (ISR keeps last good page)', async () => {
  await withFetch(strapi503, null, async () => {
    await assert.rejects(legal.getActiveLegalDocument('kvkk'), /legal-documents 503/)
  })
  await withFetch(networkDown, null, async () => {
    await assert.rejects(legal.getActiveLegalDocument('kvkk'), /fetch failed/)
  })
})

test('production build: 503 and network error return null instead of breaking the build', async () => {
  await withFetch(strapi503, buildPhase, async () => {
    assert.equal(await legal.getActiveLegalDocument('kvkk'), null)
  })
  await withFetch(networkDown, buildPhase, async () => {
    assert.equal(await legal.getActiveLegalDocument('kvkk'), null)
  })
})

test('successful response without a record or with missing fields returns null', async () => {
  await withFetch(strapiOk([]), null, async () => {
    assert.equal(await legal.getActiveLegalDocument('kvkk'), null)
  })
  await withFetch(strapiOk([{ id: 2, attributes: { slug: 'kvkk' } }]), null, async () => {
    assert.equal(await legal.getActiveLegalDocument('kvkk'), null)
  })
  await withFetch(strapiOk([entry('kvkk', 'v3')]), null, async () => {
    assert.equal((await legal.getActiveLegalDocument('kvkk')).version, 'v3')
  })
})

test('metas/versions: one failing document does not drop the others or reject', async () => {
  const fetchBySlug = async (url) =>
    url.includes('slug][$eq]=gizlilik-politikasi') ? strapi503() : strapiOk([entry('x', 'v2')])()
  await withFetch(fetchBySlug, null, async () => {
    const metas = await legal.getActiveLegalMetas(['kvkk', 'gizlilik-politikasi', 'etk'])
    assert.deepEqual(Object.keys(metas).sort(), ['etk', 'kvkk'])
    assert.equal(metas.kvkk.version, 'v2')
    const versions = await legal.getActiveLegalVersions(['kvkk', 'gizlilik-politikasi'])
    assert.deepEqual(versions, { kvkk: 'v2' })
  })
  await withFetch(networkDown, null, async () => {
    assert.deepEqual(await legal.getActiveLegalMetas(['kvkk']), {})
    assert.deepEqual(await legal.getActiveLegalVersions(['kvkk']), {})
  })
})