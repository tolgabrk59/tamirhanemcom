// P19: the panel help accordion (mobile app/(user)/HelpCenter.tsx FaqCategoryComponent) and the meta line of the
// panel copy of a legal document (mobile components/legal/LegalModal.tsx: "Sürüm v1.5 • Yürürlük 2026-12-10").
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { srcFile } = require('./_paths.cjs')

const pass = ({ children }) => children

async function helpPage() {
  const r = createRenderer({
    stubs: {
      'next/link': { default: ({ children, ...props }) => jsx.jsx('a', { ...props, children }) },
      '@/components/icons': new Proxy({}, { get: () => 'svg' }),
      '@/components/account/AccountPage': { default: pass }, '@/components/shared/AnimatedSection': { default: pass },
    },
  })
  const { HELP_FAQ } = r.load(srcFile('src/lib/helpFaq'))
  r.set(jsx.jsx(r.load(srcFile('src/components/help/HelpContent')).default, { panel: true }))
  await r.settle()
  const inItem = (node, parents) => parents.some(parent => parent.type === 'li')
  const categories = () => r.find((node, parents) => node.type === 'button' && 'aria-expanded' in node.props && !inItem(node, parents))
  const questions = () => r.find((node, parents) => node.type === 'button' && inItem(node, parents))
  const click = async node => { node.props.onClick(); await r.settle() }
  return {
    r, HELP_FAQ, categories, questions, click,
    open: () => categories().map(node => node.props['aria-expanded']),
    shown: () => questions().filter(node => node.props['aria-expanded']).map(node => r.text(node)),
    answers: () => r.find((node, parents) => node.type === 'p' && inItem(node, parents)).map(node => r.text(node)),
    search: async value => { r.find(node => node.type === 'input')[0].props.onChange({ target: { value } }); await r.settle() },
  }
}

test('help: every category opens and closes on its own, like the mobile list', async () => {
  const page = await helpPage()
  const [first, second] = page.HELP_FAQ
  assert.deepEqual(page.open(), [false, false, false, false, false], 'all closed at first')
  assert.equal(page.questions().length, 0)
  await page.click(page.categories()[0])
  await page.click(page.categories()[1])
  assert.deepEqual(page.open(), [true, true, false, false, false], 'the second one does not close the first')
  assert.equal(page.questions().length, first.items.length + second.items.length)
  await page.click(page.categories()[0])
  assert.deepEqual(page.open(), [false, true, false, false, false], 'closing one leaves the other open')
  assert.equal(page.questions().length, second.items.length)
})

test('help: each category keeps its own open question; a second question in the same category replaces the first', async () => {
  const page = await helpPage()
  const [first, second] = page.HELP_FAQ
  await page.click(page.categories()[0])
  await page.click(page.categories()[1])
  await page.click(page.questions()[0])
  await page.click(page.questions()[first.items.length])
  assert.deepEqual(page.shown(), [first.items[0].q, second.items[0].q], 'one open question in each category')
  assert.deepEqual(page.answers(), [first.items[0].a, second.items[0].a])
  await page.click(page.questions()[1])
  assert.deepEqual(page.shown(), [first.items[1].q, second.items[0].q], 'only the first category changed')
  await page.click(page.questions()[1])
  assert.deepEqual(page.shown(), [second.items[0].q], 'a second press closes the question')
  // The open question of a closed category is there again when the category reopens (the mobile component keeps it too).
  await page.click(page.categories()[1])
  assert.deepEqual(page.shown(), [])
  await page.click(page.categories()[1])
  assert.deepEqual(page.shown(), [second.items[0].q])
})

test('help: a search opens every matching category and gives the chosen ones back when it is cleared', async () => {
  const page = await helpPage()
  await page.click(page.categories()[1])
  await page.search(page.HELP_FAQ[0].title)
  assert.deepEqual(page.open(), [true], 'the matching category is open without a press')
  assert.equal(page.questions().length, page.HELP_FAQ[0].items.length)
  await page.search('zzzz-yok')
  assert.match(page.r.text(), /Aramanızla eşleşen konu bulunamadı/)
  await page.search('')
  assert.deepEqual(page.open(), [false, true, false, false, false])
})

const strapi = async () => ({ ok: true, status: 200, json: async () => ({ data: [{ id: 7, attributes: {
  slug: 'kvkk', version: 'v1.5', title: 'KVKK Aydınlatma Metni', effective_date: '2026-12-10', content_md: '1. MADDE\n\nKVKK metni.',
} }] }) })

async function legalMeta(panel) {
  const icon = () => null
  const r = createRenderer({
    stubs: { '@/components/icons': { AlertCircle: icon, ListTree: icon }, '@/components/panel/PanelPage': { default: pass }, '@/components/panel/PanelBack': { default: () => null } },
    globals: { fetch: strapi },
  })
  const mod = r.load(srcFile('src/components/legal/LegalDocument'))
  const html = require('react-dom/server').renderToStaticMarkup(await mod.default({ slug: 'kvkk', icon, panel }))
  return /<p class="(?:text-th-fg-muted text-sm(?: lg:text-base lg:text-th-fg-sub)?|mt-2 text-sm text-th-fg-sub)">([\s\S]*?)<\/p>/.exec(html)[1]
}

test('legal: the panel copy shows the mobile meta line; the public page keeps its own', async () => {
  assert.equal(await legalMeta(true), 'Sürüm v1.5 • Yürürlük 2026-12-10')
  assert.equal(await legalMeta(false), 'Sürüm 1.5 · Yürürlük: 10 Aralık 2026')
  // scripts/static-pages-core.cjs reads the version of both lines the same way.
  for (const [line, version] of [['Sürüm v1.5 • Yürürlük 2026-12-10', 'v1.5'], ['Sürüm 1.5 · Yürürlük: 10 Aralık 2026', '1.5']])
    assert.equal(/Sürüm\s+([^\s·]+)/.exec(line)[1], version)
})
