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
  assert.match(render({ title: 'T', className: 'space-y-5' }, [React.createElement('p', { key: 'a' }, 'A')]), /<div data-panel-title="" class="flex items-center gap-3 max-lg:sticky[^"]*">/, 'no margin with space-y')
  assert.match(render({ title: 'T' }, [React.createElement('p', { key: 'a' }, 'A')]), /<div data-panel-title="" class="flex items-center gap-3 max-lg:sticky[^"]* mb-4">/)
})

test('the title is cut by default; only wrapTitle lets it take a second line (from lg: on the phone bar it is always cut)', () => {
  const body = [React.createElement('p', { key: 'a' }, 'A')]
  const classes = props => /<h1 class="([^"]*)">T<\/h1>/.exec(render({ title: 'T', ...props }, body))[1].split(' ')
  const phone = ['max-lg:text-xl', 'max-lg:leading-6', 'max-lg:font-bold', 'max-lg:tracking-[-0.5px]', 'max-lg:text-[#4A4A4A]', 'font-display', 'text-2xl', 'lg:text-3xl', 'font-extrabold', 'tracking-tight', 'text-th-fg']
  const cut = (props, phoneCut, deskCut) => {
    const list = classes(props)
    for (const token of phone) assert.ok(list.includes(token), token)
    // On the phone the title wraps to two lines instead of being cut; `truncate` is the desktop's (lg:truncate) only.
    assert.ok(list.includes('max-lg:line-clamp-2') && !list.includes('truncate') && !list.includes('max-lg:truncate'), 'two lines on the phone, never a dotted cut')
    assert.equal(list.includes('lg:truncate'), deskCut, 'cut from lg')
  }
  cut({}, true, true)
  cut({ wrapTitle: true }, true, false)
})

// The mobile app's GlobalHeader (mobil-karsilastirma: m-randevular-1, m-01-ilk): below lg the titled row is the yellow
// bar itself: sticky in the flow at the top of the page, 88px at least and as tall as its content; a round 44px Geri at
// its left, title and subtitle centred in #4A4A4A (5.59:1 on #FFC507), the actions on a second row.
test('a titled row is the phone bar: sticky, a grid with 88px at least, a round 44px Geri; the page arrow waits for lg; a title-less row is the old one', () => {
  const body = [React.createElement('p', { key: 'a' }, 'A')]
  const html = render({ title: 'T', subtitle: 'S', back: true, actions: React.createElement('button', { key: 'b' }, 'X') }, body)
  const row = /<div data-panel-title="" class="([^"]*)"/.exec(html)[1].split(' ')
  const { PHONE_BAR } = load(path.join('src', 'components', 'panel', 'phoneBar.ts'))
  const { PHONE_BLEED } = load(path.join('src', 'components', 'panel', 'phoneBar.ts'))
  for (const token of (PHONE_BAR + ' ' + PHONE_BLEED + ' max-lg:-mt-4 md:max-lg:-mt-6').split(' ')) assert.ok(row.includes(token), token)
  assert.doesNotMatch(html, /max-lg:fixed|max-lg:h-20|pointer-events-none/, 'nothing fixed, no height to keep in step elsewhere')
assert.match(html, /<div data-panel-actions="" class="flex items-center gap-2 ml-auto max-lg:col-start-1 max-lg:col-span-3 max-lg:row-start-2[^"]*">/, 'the actions take the second row, over the whole width of the bar')
  const backs = [...html.matchAll(/<button type="button" aria-label="Geri" class="([^"]*)"/g)].map(m => m[1])
  assert.equal(backs.length, 2, 'the bar Geri and the page arrow')
  assert.match(backs[0], /^lg:hidden max-lg:col-start-1 max-lg:row-start-1 max-lg:self-center max-lg:flex shrink-0 items-center justify-center w-11 h-11 rounded-full border border-white\/30 bg-white\/25 /, 'the bar Geri: 44px, in the grid, hidden from lg')
  assert.match(backs[1], /^w-11 h-11 shrink-0 items-center justify-center text-th-fg hidden lg:flex$/, 'the page arrow waits for lg (it took onBack on the phone before)')
  assert.match(html, /<div class="min-w-0 flex-1 max-lg:col-start-2 max-lg:row-start-1 max-lg:self-center max-lg:py-2 max-lg:text-center"><h1 /, 'the title block is the centred second column of the grid, with 8px above and below')
  assert.match(html, /<p class="text-sm lg:text-base text-th-fg-sub max-lg:line-clamp-2 max-lg:mt-0.5 max-lg:text-\[13px\] max-lg:font-medium max-lg:leading-\[18px\] max-lg:text-\[#4A4A4A\]">S<\/p>/, 'the subtitle keeps th-fg-sub from lg, two lines on the bar')
  assert.equal((html.match(/<h1/g) || []).length, 1, 'one h1')
  assert.match(render({ title: 'T', onBack: () => {} }, body), /<button type="button" aria-label="Geri" class="lg:hidden[^"]*"><svg[^>]*lucide/, 'the bar Geri is drawn first')
  // The page box's own top padding, undone on the phone only; its defaults when the page names none.
  const { phonePullTop } = load(path.join('src', 'components', 'panel', 'phoneBar.ts'))
assert.equal(phonePullTop([]), 'max-lg:-mt-4 md:max-lg:-mt-6', 'the defaults of paddingClasses')
assert.equal(phonePullTop(['pt-0', 'space-y-5']), 'max-lg:-mt-0 md:max-lg:-mt-0', 'pt-0 stays 0 on md too (repeated for md, like paddingClasses)')
assert.equal(phonePullTop(['py-6', 'md:pt-2', 'pb-2']), 'max-lg:-mt-6 md:max-lg:-mt-2', 'below lg only, from a table of written-out classes (a bare -mt-6 lifted the desktop title row); p and py count as the top; md as itself; pb is not the top')
assert.equal(phonePullTop(['pt-[13px]', 'md:pt-3']), 'md:max-lg:-mt-3', 'an unknown value gives no class: nothing Tailwind would not have made')
assert.equal(phonePullTop(['pt-[13px]']), 'max-lg:-mt-4 md:max-lg:-mt-6', 'an unknown value alone falls back to the defaults')
  const plain = render({ back: true }, body)
  assert.doesNotMatch(plain, /data-panel-title/, 'a title-less row is not the bar')
  assert.match(plain, /<div class="flex items-center gap-3 mb-4"><button type="button" aria-label="Geri" class="w-11 h-11 shrink-0 items-center justify-center text-th-fg hidden lg:flex">/, 'and keeps the old row: the arrow hidden on the phone')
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

// A list, grid or split page has no top width from lg: it fills the room right of the rail, 24px (md) / 32px (xl) at
// its right edge. The readable column (max-w-3xl) is centred in the whole window: from lg its left margin is
// max(0px, (100% - 48rem) / 2 - 2.5rem), the rail's edge where there is no room. The rules are read from the classes that
// are really drawn and worked out like the browser does; scripts/panel-guards.browser.cjs measures the same in Chrome.
test('from lg a list/grid/split page fills the room right of the rail; a form is centred in the window where there is room; no transform', () => {
  const RAIL = 80, REM = 16
  const TOP = 48 * REM
  const body = [React.createElement('p', { key: 'a' }, 'A')]
  const drawn = props => {
    const classes = /data-panel-page="true" class="([^"]*)"/.exec(render(props, body))[1].replace(/&amp;/g, '&').split(' ')
    const max = classes.filter(name => /^(lg:)?max-w-/.test(name))
    const left = classes.filter(name => /(^|:)-?m[lrxs]-/.test(name) && name !== 'mx-auto')
    const wide = max.length === 1 && max[0] === 'lg:max-w-none'
    if (wide) assert.equal(left.length, 0, 'a box without a top width has no margin rule: ' + left)
    else {
      assert.equal(max.length, 1, 'one top width: ' + classes)
      assert.equal(max[0], 'max-w-3xl', 'only the readable column has a top width')
      assert.equal(left.length, 1, 'one margin rule beside mx-auto: ' + left)
      const rule = /^lg:ml-\[max\(0px,calc\(\(100%_-_(\d+)rem\)_\/_2_-_2\.5rem\)\)\]$/.exec(left[0])
      assert.ok(rule, 'from lg only, never below 0: ' + left[0])
      assert.equal(Number(rule[1]), 48, 'the rule takes the top width of this very box (' + max[0] + ')')
    }
    // The page's own .section-container sections fill the wide box from lg (no 1280px top width, no second padding); the
    // readable column keeps them as they are. lg only: the phone's sections are untouched.
    const sections = classes.filter(name => name.includes('.section-container'))
    assert.deepEqual(sections, wide ? ['lg:[&_.section-container]:max-w-none', 'lg:[&_.section-container]:px-0'] : [], 'the section rule only on a wide box, lg only')
    assert.ok(classes.includes('mx-auto') && classes.includes('w-full'), 'below lg: centred as before; the right margin stays auto')
    assert.ok(!classes.some(name => /translate|transform|(^|:)(left|right|inset)-/.test(name)), 'no transform, no offset: ' + classes)
    // The left and right edge of the box in a window of this width (main is the window less the rail).
    return window => {
      if (wide) return [RAIL, window - (window >= 1280 ? 32 : 24)]
      const room = window - RAIL, width = Math.min(room, TOP)
      const x = RAIL + Math.max(0, (room - TOP) / 2 - 2.5 * REM)
      return [x, x + width]
    }
  }
  const page = drawn({}), form = drawn({ variant: 'form' })
  for (const props of [{ variant: 'grid' }, { variant: 'split' }, { variant: 'form', aside: React.createElement('i') }, { columns: 2 }])
    assert.deepEqual(drawn(props)(1366), page(1366), 'list, grid, split and every page with an aside share the wide box')
  // The whole room right of the rail: at 1366 it is 1262px wide (1152 before, 107px empty on both sides), at 1920 1808px.
  assert.deepEqual([page(1024), page(1366), page(1920), page(2560)], [[80, 1000], [80, 1334], [80, 1888], [80, 2528]])
  // The readable column has room at 1024 already: centred in the window there too.
  assert.deepEqual([form(1024), form(1366), form(1920)], [[128, 896], [299, 1067], [576, 1344]])
  for (let window = 1024; window <= 2560; window++) for (const box of [page, form]) {
    const [left, right] = box(window)
    assert.ok(left >= RAIL && right <= window, window + ': inside the window, right of the rail')
    // The readable column is centred in the window whenever the rail leaves room for it; the wide box fills the room.
    if (left > RAIL) assert.equal(left, window - right, window + ': the same room on both sides')
    else assert.ok(right >= window - 32, window + ': the wide box ends at the edge (32px at most)')
  }
})
