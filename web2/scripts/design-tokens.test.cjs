const { srcPath } = require('./_paths.cjs')
// P04: the mobile palette applies to the (panel) route group only; the public :root/.light/.dark values stay.
// Run: node --test scripts/design-tokens.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const APP = path.resolve(process.cwd(), 'src', 'app')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const css = read(path.join(APP, 'globals.css'))
const tailwind = ts.transpileModule(read(path.resolve(process.cwd(), 'tailwind.config.ts')), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const tw = {}
new Function('exports', tailwind)(tw)
const mobile = tw.default.theme.extend.colors.mobile

// The declarations of one CSS rule body: ".sel { --a: x; --b: y; }" -> { '--a': 'x', '--b': 'y' }
const varsOf = (cssText, selector) => {
  const start = cssText.indexOf(selector + ' {')
  assert.ok(start >= 0, 'rule ' + selector)
  const body = cssText.slice(start, cssText.indexOf('\n  }', start))
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]))
}

test('tailwind: the fixed mobile palette, no `gold` color', () => {
  assert.deepEqual(mobile, {
    brand: '#FBC300', 'brand-light': '#FFD32E', ink: '#5A5A5A', text: '#5A5A5A', sub: '#6B7280', muted: '#9CA3AF', line: '#E7E7E7',
    field: '#E3E3E3', 'line-soft': '#F3F4F6', bg: '#FAFBFC', icon: '#FFFBEB', danger: '#EF4444', 'danger-bg': '#FEF2F2',
  })
  assert.equal(tw.default.theme.extend.colors.gold, undefined, 'a `gold` color would collide with the .text-gold component class')
})

test('globals: .light [data-panel] carries the mobile variables; :root and .light keep the public values', () => {
  const panel = varsOf(css, '.light [data-panel]')
  assert.deepEqual(panel['--brand-500'], '251 195 0')
  assert.deepEqual(panel['--brand-400'], '255 211 46')
  assert.deepEqual(panel['--th-fg'], '90 90 90')
  assert.deepEqual(panel['--th-fg-sub'], '107 114 128')
  assert.deepEqual(panel['--th-fg-muted'], '156 163 175')
  assert.deepEqual(panel['--th-bg'], '250 251 252')
  for (const name of ['--brand', '--brand-dark', '--input-focus-border', '--ghost-hover-border']) assert.equal(panel[name], '#FBC300', name)
  assert.equal(panel['--glass-border'], '#E7E7E7')
  assert.equal(panel['--input-border'], '#E3E3E3')
  for (const name of ['--glass-hover-border', '--glass-gradient-from', '--glass-gradient-to', '--input-focus-ring', '--badge-border', '--ghost-border', '--ghost-hover-bg', '--glow-color', '--divider-color', '--divider-center'])
    assert.match(panel[name] ?? '', /251, ?195, ?0/, name + ' maps to the #FBC300 rgb')
  for (const [name, value] of Object.entries(panel)) if (value.startsWith('rgba(') || value.startsWith('rgb(')) assert.doesNotMatch(value, /251, ?201, ?29|255, ?197, ?7/, name + ' no previous brand yellow left')
  assert.match(css, /\.light \[data-panel\] \.btn-gold \{\n\s*background: #FBC300;\n\s*color: #5A5A5A;/)
  // Public values untouched.
  const root = varsOf(css, ':root, .dark'), light = varsOf(css, '.light'), dark = root
  assert.equal(root['--brand-500'], '251 195 0')
  assert.equal(light['--brand-500'], undefined, '.light inherits the public brand-500')
  assert.equal(light['--brand'], '#FBC300')
  assert.equal(light['--th-fg'], '90 90 90')
  assert.equal(light['--glass-border'], '#e2e8f0')
  assert.equal(dark['--brand-500'], '251 195 0', 'dark shares the public brand yellow')
  assert.equal(dark['--brand'], '#FBC300')
  assert.ok(css.indexOf(':root, .dark {') < css.indexOf('.light {') && css.indexOf('.light {') < css.indexOf('.light [data-panel] {'), 'the panel scope comes after the public blocks')
  assert.doesNotMatch(css, /\.dark \[data-panel\]/, 'dark mode stays web-specific')
  assert.match(css, /\[data-panel\] \{\n\s*--font-jakarta: var\(--font-poppins\);/, 'display headings use Poppins in scope')
})

test('panel layout marks the scope with data-panel and loads Poppins; the public layout does not', () => {
  const panel = read(path.join(APP, '(panel)', 'layout.tsx'))
  assert.match(panel, /import \{ Poppins \} from 'next\/font\/google'/)
  assert.match(panel, /subsets: \['latin', 'latin-ext'\],\s*weight: \['400', '500', '600', '700', '800'\],\s*variable: '--font-poppins',\s*display: 'swap',/)
  const wrap = /<div data-panel className=\{`\$\{poppins\.variable\} min-h-screen bg-th-bg text-th-fg[^`]*`\}>/.exec(panel)
  assert.ok(wrap, 'data-panel wrapper carries the font variable, bg-th-bg and text-th-fg')
  assert.doesNotMatch(wrap[0], /\b(transform|filter|contain|overflow)-/, 'the wrapper creates no containing block for fixed children')
  // P05: the panel draws its own shell inside the data-panel scope.
  assert.match(panel, /<PanelShell>\{children\}<\/PanelShell>/)
  const publicLayout = read(path.join(APP, '(public)', 'layout.tsx'))
  assert.doesNotMatch(publicLayout, /data-panel|Poppins/)
  assert.doesNotMatch(read(path.join(APP, 'layout.tsx')), /data-panel|Poppins/)
})

test('panel files carry no undefined (bg|border|from|ring)-gold class; text-gold stays', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  const offenders = walk(path.join(APP, '(panel)')).filter(file => /\.(tsx|ts)$/.test(file) && /(?<![\w-])(bg|border|from|ring|to|via)-gold(?![\w-])/.test(read(file)))
  assert.deepEqual(offenders, [])
  assert.match(read(path.join(APP, '(panel)', 'profilim', 'page.tsx')), /text-xl lg:text-2xl font-bold tracking-tight/, 'the mobile profile heading is kept (text-xl); lg:text-2xl is the desktop step')
  for (const file of ['isletmem/PanelDashboard.tsx', 'profilim/page.tsx', 'profilim/degerlendirmeler/page.tsx']) assert.match(read(srcPath('src/app/' + file)), /(bg|border)-brand-500\/\d+/, file + ' uses brand-500')
  // The public header and CTA are untouched on purpose.
  assert.match(read(srcPath('src/components/layout/Header.tsx')) + read(srcPath('src/components/home/CTA.tsx')), /-gold/, 'public files keep their gold classes')
})

test('the eight double-shell wrappers no longer pad; the title icon has no box', () => {
  const files = ['araclar', 'bildirimler', 'degerlendirmeler', 'duzenle', 'odeme', 'teklifler'].map(name => srcPath('src/app/profilim/' + name + '/page.tsx'))
    .concat([path.join(APP, '(panel)', 'profilim', 'page.tsx'), srcPath('src/components/account/AccountPage.tsx')])
  assert.equal(files.length, 8)
  for (const file of files) {
    const text = read(file)
    assert.doesNotMatch(text, /min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16/, file)
    assert.doesNotMatch(text, /\bpt-20\b|\blg:pl-16\b/, file + ' no second top/left padding')
  }
  assert.match(read(files[0]), /<div className="bg-th-bg">[^<]*<PanelPage variant="list" className="animate-fade-in[^"]*"[^>]*>/)
  assert.match(read(srcPath('src/components/account/AccountPage.tsx')), /<section data-account-panel className="bg-th-bg">/)
  // The title icon is gone with its box: the app's GlobalHeader carries none beside the title, and the phone title is that bar.
  const account = read(srcPath('src/components/account/AccountPage.tsx'))
  assert.doesNotMatch(account, /size-\[26px\]|w-9 h-9/, 'no title icon, at any width')
  assert.match(account, /<div data-panel-title="" className=\{cn\('flex items-center gap-3', PHONE_BAR, PHONE_BLEED, phonePullTop\(\(className \?\? ''\)\.split\(\/\\s\+\/\)\)\)\}>/, 'the title row is the phone bar, bled to the edges, the box top padding undone')
  assert.match(account, /icon\?: LucideIcon/, 'the prop stays for its callers')
})

test('mobil.ts binds the shared mobile classes to the fixed palette, no literal hex left', () => {
  const source = read(srcPath('src/lib/mobil.ts'))
  assert.doesNotMatch(source, /#[0-9A-Fa-f]{6}\]|\[#[0-9A-Fa-f]{6}/, 'no bracketed hex utilities')
  assert.match(source, /bg-mobile-brand text-mobile-ink/, 'mobileButton')
  assert.match(source, /border border-mobile-line p-4/, 'panel')
  assert.match(source, /border border-mobile-field rounded-xl/, 'field')
  assert.match(source, /focus:border-mobile-brand focus:ring-2 focus:ring-mobile-brand\/20/, 'field focus')
  // Same colours as the literals they replace, so the public pages that share these strings do not change.
  assert.equal(mobile.brand, '#FBC300')
  assert.equal(mobile.ink, '#5A5A5A')
  assert.equal(mobile.line, '#E7E7E7')
  assert.equal(mobile.field, '#E3E3E3')
})

test('page-level windows mount inside the panel scope when there is one, on body otherwise', () => {
  const helper = read(srcPath('src/lib/portalRoot.ts'))
  assert.match(helper, /document\.querySelector<HTMLElement>\('\[data-panel\]'\) \?\? document\.body/)
  assert.doesNotMatch(helper, /^const .*= document\./m, 'the root is read per call, never while the module loads')
  // The real helper under a stand-in document: no scope -> body, scope -> the panel node.
  let scope = null
  const out = {}
  new Function('exports', 'document', ts.transpileModule(helper, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(
    out, { body: 'BODY', querySelector: selector => selector === '[data-panel]' ? scope : null })
  assert.equal(out.portalRoot(), 'BODY', 'public page: body')
  scope = 'PANEL'
  assert.equal(out.portalRoot(), 'PANEL', 'panel page: the data-panel node')
  for (const [file, pattern] of [
    ['src/components/layout/NotificationBell.tsx', /createPortal\(<NotificationPanel account=\{account\} close=\{close\} \/>, portalRoot\(\)\)/],
    ['src/app/(panel)/profilim/favoriler/FavoritePanel.tsx', /createPortal\(<HomeFavorites close=\{close\} userId=\{userId\}\/>,portalRoot\(\)\)/],
  ]) {
    const source = read(file.startsWith('src/app') ? path.join(APP, ...(file.slice('src/app/'.length).split('/'))) : srcPath(file))
    assert.ok(pattern.test(source), file + ' targets portalRoot()')
    assert.doesNotMatch(source, /createPortal\([^]*document\.body/, file + ' no direct body target')
    assert.match(source, /import \{ portalRoot \} from '@\/lib\/portalRoot'/)
  }
  // Root-level hosts are left on their own.
  for (const file of ['src/components/SessionGates.tsx', 'src/components/layout/AuthHost.tsx', 'src/components/shared/LoginModal.tsx']) assert.doesNotMatch(read(srcPath(file)), /portalRoot/, file)
})
