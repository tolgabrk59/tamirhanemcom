// Step 3, first package: small differences from the mobile app (SCREEN-STATUS E20, E49, E50, E51, E53).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { appPath } = require('./_paths.cjs')

const read = (file) => fs.readFileSync(file, 'utf8')
function load(file) {
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const out = {}
  new Function('exports', code)(out)
  return out
}

test('E49: a favourite shows the price as on mobile, "{price}\'den başlayan"', () => {
  const panel = read(appPath('profilim/favoriler/FavoritePanel.tsx'))
  assert.match(panel, /\{formatMoney\(row\.startingPrice\)\}<\/strong>\s*<span[^>]*>\{"'den başlayan"\}<\/span>/)
  assert.ok(!panel.includes('Başlangıç fiyatı'))
  assert.ok(panel.includes("'Fiyat serviste belirlenir'"))
})

test('E53: only the car-wash type hides spare parts; no stored type shows them', () => {
  const page = read(appPath('profilim/tercihler/page.tsx'))
  assert.match(page, /const cats = visibleCategories\(.+, wash\)\r?\n/)
  assert.ok(!page.includes('!type'))
  // The subtitle rule is unchanged.
  assert.ok(page.includes("const subtitle = wash ? 'Oto yıkama bildirimlerinizi yönetin' : 'Bildirimleri yönetin'"))
})

test('E51: help categories carry no colour of their own and the panel alone draws their icons', () => {
  const { HELP_FAQ } = load('src/lib/helpFaq.ts')
  assert.deepEqual(HELP_FAQ.map((c) => [c.id, 'color' in c]), [
    ['randevu', false], ['odeme', false], ['hizmet', false], ['hesap', false], ['genel', false],
  ])
  const help = read('src/components/help/HelpContent.tsx')
  const icons = /const CATEGORY_ICONS: Record<string, LucideIcon> = \{([^}]+)\}/.exec(help)
  assert.ok(icons)
  for (const { id } of HELP_FAQ) assert.match(icons[1], new RegExp('\\b' + id + ':'))
  // The panel asks for the icons; the public page does not.
  assert.equal(help.split('<Questions query={query} icons />').length, 2)
  assert.equal(help.split('<Questions query={query} />').length, 2)
  assert.ok(help.indexOf('<Questions query={query} icons />') < help.indexOf('<div className="min-h-screen pt-24 pb-16">'))
  // 22px on the phone, in the app's pale box per category (2026-12-30); from lg one colour, 28px and no box as before.
  assert.match(help, /\{icons && Icon && \(\s*<span aria-hidden className=\{'grid size-10 shrink-0 place-items-center text-th-fg max-lg:rounded-xl ' \+ \(CATEGORY_TINTS\[category\.id\] \?\? ''\)\}>\s*<Icon className="size-\[22px\] lg:size-7" \/>/)
})

test('E50: the code timer is a badge with a clock icon and stays a timer for screen readers', () => {
  const page = read(appPath('sifremi-unuttum/page.tsx'))
  assert.match(page, /<span role="timer" aria-label="Kalan süre" className="inline-flex items-center gap-1 rounded-lg bg-\[#FBC300\]\/10 [^"]*">\s*<Clock size=\{14\} aria-hidden \/>\s*\{clock\.text\}\s*<\/span>/)
  // Mobile draws the four step dots as well (ForgetPassword.tsx renderStepIndicator): they stay.
  assert.ok(page.includes("aria-label={'Adım '+step+' / 4'}"))
  assert.ok(page.includes('<h2 className="font-semibold">Doğrulama Kodu</h2>'))
})

test('E20: version and date come from the mobile constants until the API answers', () => {
  const { LEGAL_DOCUMENTS, legalMeta } = load('src/lib/profileMenu.ts')
  // mobile constants/legal/documents.ts
  assert.deepEqual(LEGAL_DOCUMENTS.map((d) => [d.slug, d.version, d.effectiveDate]), [
    ['kullanici-sozlesmesi', 'v1.5', '2026-12-10'],
    ['kvkk', 'v1.3', '2026-12-10'],
    ['gizlilik-politikasi', 'v1.2', '2026-12-10'],
    ['acik-riza', 'v1.2', '2026-04-22'],
    ['mesafeli-hizmet', 'v1.4', '2026-10-24'],
    ['iptal-iade', 'v1.4', '2026-10-24'],
    ['etk', 'v1.2', '2026-04-22'],
  ])
  const doc = LEGAL_DOCUMENTS[5]
  assert.equal(legalMeta(doc), 'Sürüm v1.4 • 2026-10-24')
  assert.equal(legalMeta(doc, undefined), 'Sürüm v1.4 • 2026-10-24')
  // The API wins as a whole: its version is never shown beside the bundled date.
  assert.equal(legalMeta(doc, { version: 'v1.6', effectiveDate: '2027-01-05' }), 'Sürüm v1.6 • 2027-01-05')
  assert.equal(legalMeta(doc, { version: 'v1.6', effectiveDate: '' }), 'Sürüm v1.6')
  assert.equal(legalMeta(doc, { version: '', effectiveDate: '2027-01-05' }), 'Sürüm v1.4 • 2026-10-24')

  const page = read(appPath('profilim/yasal/page.tsx'))
  assert.ok(page.includes('{legalMeta(doc, meta[doc.slug])}'))
  assert.ok(!page.includes('meta[doc.slug] &&'))
})
