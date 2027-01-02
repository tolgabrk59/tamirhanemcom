const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { SETS, nameOf, shapes } = require('./build-mobile-icons.cjs')
const map = require('./mobile-icons.map.json')

const dir = path.join(__dirname, '../src/components/icons/mobil')
const cache = new Map()
function load(file) {
  if (cache.has(file)) return cache.get(file)
  const out = {}
  cache.set(file, out)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('exports', 'require', 'fetch', code)(out, name => name === 'react' ? React : load(path.resolve(path.dirname(file), name) + '.ts'))
  return out
}
const icons = load(path.join(dir, 'index.tsx'))
const html = (name, props) => renderToStaticMarkup(React.createElement(icons[name], props))

test('the generated files follow the map', () => {
  const names = Object.keys(SETS).flatMap(set => map[set].map(icon => nameOf(set, icon)))
  assert.equal(new Set(names).size, names.length)
  assert.deepEqual(Object.keys(icons).sort(), [...names].sort())
  for (const [set, { dir: folder, license, box }] of Object.entries(SETS)) {
    assert.equal(fs.readdirSync(path.join(dir, folder)).length, map[set].length)
    for (const icon of map[set]) {
      const name = nameOf(set, icon)
      const code = fs.readFileSync(path.join(dir, folder, icon + '.ts'), 'utf8')
      assert.ok(code.startsWith(license), name + ' has its license')
      assert.match(code, /= \/\*#__PURE__\*\/ mobileIcon\(/, name + ' can be dropped from the bundle')
      assert.equal(icons[name].displayName, name)
      assert.match(html(name), new RegExp(`viewBox="0 0 ${box} ${box}".*<(path|circle|ellipse|rect|line|poly)`), name)
    }
  }
})

test('names and props', () => {
  assert.equal(nameOf('MaterialCommunityIcons', 'calendar-clock'), 'MciCalendarClock')
  assert.equal(nameOf('Ionicons', 'star-outline'), 'IonStarOutline')
  const plain = html('MciCalendarClock')
  assert.match(plain, /width="24" height="24".*fill="currentColor"/)
  assert.doesNotMatch(plain, /stroke|icon-accent/)
  assert.match(html('MciCalendarClock', { size: 18, color: 'red', className: 'x', strokeWidth: 3, absoluteStrokeWidth: true, 'aria-label': 'Randevu' }),
    /^<svg [^>]*width="18" height="18"[^>]*class="lucide x" aria-label="Randevu"><path d="[^"]*" fill="red"><\/path><\/svg>$/)
  const line = html('IonStarOutline', { color: 'red' })
  assert.match(line, /<path [^>]*fill="none"/)
  assert.match(line, /stroke="red"/)
  assert.match(line, /stroke-width="32"/)
  const ref = {}
  assert.equal(icons.IonStarOutline.render({}, ref).props.ref, ref)
})

test('the generator stops at a drawing it does not know', () => {
  const svg = body => `<svg viewBox="0 0 24 24">${body}</svg>`
  assert.deepEqual(shapes('a', svg('<path d="M0 0"/>'), 24), ['M0 0'])
  assert.deepEqual(shapes('a', svg('<circle r="2" stroke="currentColor" stroke-width="3px"/>'), 24), [['circle', { r: '2', stroke: 'currentColor', strokeWidth: '3' }]])
  for (const body of ['', '<g/>', '<path d="M0 0" style="fill:red"/>', '<path d="M0 0" fill="#000"/>']) assert.throws(() => shapes('a', svg(body), 24))
  assert.throws(() => shapes('a', svg('<path d="M0 0"/>'), 512), /viewBox/)
})

test('both sources stand in the credit line', () => {
  const credit = fs.readFileSync(path.join(dir, '../IconCredit.tsx'), 'utf8')
  assert.match(credit, /Material Design Icons, Pictogrammers[\s\S]*Apache 2\.0[\s\S]*Ionicons, Ionic[\s\S]*MIT/)
})
