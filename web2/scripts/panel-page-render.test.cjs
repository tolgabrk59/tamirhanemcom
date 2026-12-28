// P05: PanelPage rendered for real (react-dom/server) — spacing, padding and back button structure.
// Run: node --test scripts/panel-page-render.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const ROOT = process.cwd()
const read = file => fs.readFileSync(file, 'utf8')
const cache = new Map()

// Loads a TS/TSX module with its '@/…' imports resolved from src/, next/navigation and the session
// hook stubbed so the component tree can render outside the Next router.
function load(rel) {
  if (cache.has(rel)) return cache.get(rel).exports
  const file = path.join(ROOT, rel)
  const source = read(file)
  const out = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  cache.set(rel, mod)
  const req = name => {
    if (name === 'next/navigation') return { useRouter: () => ({ back() {}, push() {} }), usePathname: () => '/profilim/araclar' }
    if (name === '@/lib/mobil') return { useRole: () => ({ role: 'customer' }), useAccount: () => ({ account: null }) }
    if (name.startsWith('.')) {
      const base = path.resolve(path.dirname(file), name)
      for (const ext of ['.ts', '.tsx', '.js']) if (fs.existsSync(base + ext)) return load(path.relative(ROOT, base + ext))
      throw new Error('unresolved ' + name)
    }
    if (name.startsWith('@/')) {
      const base = name.slice(2)
      for (const ext of ['.ts', '.tsx', '.js', '/index.tsx']) if (fs.existsSync(path.join(ROOT, 'src', base + ext))) return load(path.join('src', base + ext))
      throw new Error('unresolved ' + name)
    }
    return require(name)
  }
  new Function('exports', 'require', 'module', out)(mod.exports, req, mod)
  return mod.exports
}

const PanelPage = load(path.join('src', 'components', 'panel', 'PanelPage.tsx')).default
const { paddingClasses } = load(path.join('src', 'components', 'panel', 'PanelPage.tsx'))

const render = (props, children) => renderToStaticMarkup(React.createElement(PanelPage, props, ...React.Children.toArray(children)))
// Direct children of the first element carrying the class: tag names, comments dropped.
const directChildren = (html, cls) => {
  const start = html.indexOf(cls)
  assert.ok(start >= 0, 'class ' + cls + ' present')
  const open = html.lastIndexOf('<', start)
  const re = /<\/?([a-z0-9-]+)[^>]*?(\/?)>/gi
  re.lastIndex = open
  let depth = 0, m
  const tags = []
  while ((m = re.exec(html))) {
    const closing = m[0].startsWith('</'), selfClosing = m[2] === '/'
    if (depth === 1 && !closing) tags.push(m[1])
    if (closing) { depth--; if (depth === 0) break } else if (!selfClosing) depth++
  }
  return tags
}
test('columns=1 without aside: the children are the direct children of the space-y box (no inner wrapper)', () => {
  const html = render({ className: 'space-y-5' }, [React.createElement('section', { key: 'a' }, 'A'), React.createElement('div', { key: 'b' }, 'B'), React.createElement('p', { key: 'c' }, 'C')])
  assert.deepEqual(directChildren(html, 'space-y-5'), ['section', 'div', 'p'])
  assert.doesNotMatch(html, /data-panel-page="true"[^>]*><div class="min-w-0/, 'no min-w-0 wrapper in the direct case')
})

test('columns=2: one grid wrapper carries the page classes; its children are the blocks; space-y yields to the gap from md', () => {
  const html = render({ columns: 2, className: 'space-y-4 pt-4' }, [React.createElement('section', { key: 'a' }, 'A'), React.createElement('div', { key: 'b' }, 'B')])
  assert.deepEqual(directChildren(html, 'md:grid-cols-2'), ['section', 'div'])
  assert.match(html, /class="min-w-0 md:grid md:grid-cols-2 md:items-start md:gap-4 space-y-4 md:space-y-0"/)
  assert.match(html, /data-panel-page="true" class="[^"]*pt-4/, 'padding on the outer box')
})

test('aside: a two-column grid wraps the content and the aside; the content box carries the page classes', () => {
  const html = render({ variant: 'split', className: 'space-y-4', aside: React.createElement('aside', { key: 'x' }, 'X') }, [React.createElement('section', { key: 'a' }, 'A'), React.createElement('div', { key: 'b' }, 'B')])
  assert.deepEqual(directChildren(html, 'lg:grid-cols-[minmax'), ['div', 'aside'])
  assert.deepEqual(directChildren(html, 'min-w-0 space-y-4'), ['section', 'div'])
})

test('a header with space-y on the box loses its own mb-4; without space-y it keeps it', () => {
  assert.match(render({ title: 'T', className: 'space-y-5' }, [React.createElement('p', { key: 'a' }, 'A')]), /<div class="flex items-center gap-3">/, 'no margin with space-y')
  assert.match(render({ title: 'T' }, [React.createElement('p', { key: 'a' }, 'A')]), /<div class="flex items-center gap-3 mb-4">/)
})

test('the title is cut by default; only wrapTitle lets it take a second line', () => {
  const body = [React.createElement('p', { key: 'a' }, 'A')]
  assert.match(render({ title: 'T' }, body), /<h1 class="font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-th-fg truncate">T<\/h1>/)
  assert.match(render({ title: 'T', wrapTitle: true }, body), /<h1 class="font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-th-fg">T<\/h1>/)
})

test('padding: a given side overrides only itself; the other side keeps 16px / 24px from md; pt-0 stays 0 on md', () => {
  assert.equal(paddingClasses([]), 'pt-4 md:pt-6 pb-4 md:pb-6')
  assert.equal(paddingClasses(['pt-4']), 'pt-4 md:pt-4 pb-4 md:pb-6')
  assert.equal(paddingClasses(['pt-0']), 'pt-0 md:pt-0 pb-4 md:pb-6')
  assert.equal(paddingClasses(['py-6']), 'py-6 md:py-6')
  assert.equal(paddingClasses(['space-y-5', 'pt-4', 'md:pt-2']), 'pt-4 md:pt-2 pb-4 md:pb-6', 'an explicit md class is not repeated')
  const html = render({ className: 'space-y-5 pt-0' }, [React.createElement('p', { key: 'a' }, 'A')])
  assert.match(html, /data-panel-page="true" class="[^"]*pt-0 md:pt-0 pb-4 md:pb-6/)
})

// The box never stands under the rail. From lg its left margin is max(0px, (100% - top width) / 2 - 2.5rem): the middle
// of the whole window where there is room, the rail's edge where there is none. (Before: lg:-translate-x-10 moved it
// 40px left at every width, 16px under the 80px rail at 1024.) The rule is read from the class that is really drawn
// and worked out like the browser does; scripts/panel-guards.browser.cjs layout measures the same in Chrome.
test('from lg the box is centred in the window where there is room and starts at the rail where there is none; no transform', () => {
  const RAIL = 80, REM = 16
  const TOP = { 'max-w-6xl': 72, 'max-w-3xl': 48 }
  const body = [React.createElement('p', { key: 'a' }, 'A')]
  const drawn = props => {
    const classes = /data-panel-page="true" class="([^"]*)"/.exec(render(props, body))[1].replace(/&amp;/g, '&').split(' ')
    const max = classes.filter(name => name.startsWith('max-w-'))
    assert.equal(max.length, 1, 'one top width: ' + classes)
    const left = classes.filter(name => /(^|:)-?m[lrxs]-/.test(name) && name !== 'mx-auto')
    assert.equal(left.length, 1, 'one margin rule beside mx-auto: ' + left)
    const rule = /^lg:ml-\[max\(0px,calc\(\(100%_-_(\d+)rem\)_\/_2_-_2\.5rem\)\)\]$/.exec(left[0])
    assert.ok(rule, 'from lg only, never below 0: ' + left[0])
    assert.equal(Number(rule[1]), TOP[max[0]], 'the rule takes the top width of this very box (' + max[0] + ')')
    assert.ok(classes.includes('mx-auto') && classes.includes('w-full'), 'below lg: centred as before; the right margin stays auto')
    assert.ok(!classes.some(name => /translate|transform|(^|:)(left|right|inset)-/.test(name)), 'no transform, no offset: ' + classes)
    const top = Number(rule[1]) * REM
    // The left and right edge of the box in a window of this width (main is the window less the rail).
    return window => {
      const room = window - RAIL, width = Math.min(room, top)
      const x = RAIL + Math.max(0, (room - top) / 2 - 2.5 * REM)
      return [x, x + width]
    }
  }
  const page = drawn({}), form = drawn({ variant: 'form' })
  for (const props of [{ variant: 'grid' }, { variant: 'split' }, { variant: 'form', aside: React.createElement('i') }, { columns: 2 }])
    assert.deepEqual(drawn(props)(1366), page(1366), 'list, grid, split and every page with an aside share the wide box')
  // 1366 and 1920: where the box stood before (centred in the whole window).
  assert.deepEqual([page(1366), page(1920)], [[107, 1259], [384, 1536]])
  // No room for the rail's width on both sides (below 1312): at the rail; the box ends at the window (1024) or at its top width.
  assert.deepEqual([page(1024), page(1232), page(1280), page(1311), page(1312), page(1314)], [[80, 1024], [80, 1232], [80, 1232], [80, 1232], [80, 1232], [81, 1233]])
  // The readable column has room at 1024 already: centred in the window there too.
  assert.deepEqual([form(1024), form(1366), form(1920)], [[128, 896], [299, 1067], [576, 1344]])
  for (let window = 1024; window <= 2560; window++) for (const box of [page, form]) {
    const [left, right] = box(window)
    assert.ok(left >= RAIL && right <= window, window + ': inside the window, right of the rail')
    // Centred in the window whenever the rail leaves room for it.
    if (left > RAIL) assert.equal(left, window - right, window + ': the same room on both sides')
  }
})