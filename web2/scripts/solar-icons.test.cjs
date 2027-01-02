const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { usedNames, TYPES } = require('./build-solar-icons.cjs')
const map = require('./solar-icons.map.json')

const dir = path.join(__dirname, '../src/components/icons')
const icons = require('./_icons.cjs')
const html = (name, props) => renderToStaticMarkup(React.createElement(icons[name], props))
const svgTag = markup => markup.slice(0, markup.indexOf('>') + 1)

test('every icon name used in src exists in the module', () => {
  const used = [...usedNames().keys()].filter(name => !TYPES.includes(name))
  // 97 files moved their pictures to the mobile set (MCI/Ionicons); the Solar module keeps the rest.
  assert.ok(used.length > 100, 'names found: ' + used.length)
  assert.deepEqual(used.filter(name => !icons[name]), [])
})

test('the generated files follow the map', () => {
  assert.deepEqual(Object.keys(icons).sort(), [...Object.keys(map.icons), ...Object.keys(map.aliases)].sort())
  assert.equal(fs.readdirSync(path.join(dir, 'solar')).length, Object.keys(map.icons).length)
  for (const [alias, name] of Object.entries(map.aliases)) assert.equal(icons[alias], icons[name], alias)
  for (const name of Object.keys(map.icons)) {
    const entry = map.icons[name]
    const code = fs.readFileSync(path.join(dir, 'solar', name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase() + '.ts'), 'utf8').replace(/\r\n/g, '\n')
    assert.ok(code.includes('\n// ' + (typeof entry === 'string' ? entry : entry.icon ?? entry.note) + '\n'), name + ' is out of date')
    assert.match(code, /Solar Icons — 480 Design, CC BY 4\.0/)
    assert.match(code, /= \/\*#__PURE__\*\/ (line|solid)Icon\(/, name + ' can be dropped from the bundle')
    assert.match(html(name), /<path [^>]*d="M/, name + ' draws something')
  }
})

test('no magic, rocket, brain, robot or dollar pictures', () => {
  for (const [name, entry] of Object.entries(map.icons)) {
    const icon = typeof entry === 'string' ? entry : entry.icon ?? ''
    assert.doesNotMatch(icon, /magic|wand|sparkle|stars|star-(fall|shine|ring|rainbow)|rocket|brain|^bot-|dollar|tag-price|money-bag|hand-money|chat-round-money/, name)
  }
})

test('defaults and props are those of lucide', () => {
  const lucide = require('lucide-react')
  for (const name of ['X', 'Star', 'CheckCircle2', 'BadgeCheck', 'Trash2', 'Loader2']) {
    const attr = (markup, key) => svgTag(markup).match(new RegExp(' ' + key + '="([^"]*)"'))?.[1]
    const theirs = renderToStaticMarkup(React.createElement(lucide[name], { className: 'w-4' }))
    for (const key of ['class', 'width', 'height', 'viewBox', 'fill', 'aria-hidden']) assert.equal(attr(html(name, { className: 'w-4' }), key), attr(theirs, key), name + ' ' + key)
    assert.equal(icons[name].displayName, lucide[name].displayName)
  }
  const line = svgTag(html('X'))
  assert.match(line, /stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/)
  assert.match(svgTag(html('X', { size: 48, strokeWidth: 3, color: 'red', 'aria-label': 'Kapat', style: { top: 1 } })), /width="48" height="48".*stroke="red" stroke-width="3".*aria-label="Kapat" style="top:1px"/)
  assert.match(svgTag(html('X', { size: 48, absoluteStrokeWidth: true })), /stroke-width="1"/)
  const ref = {}
  assert.equal(icons.X.render({}, ref).props.ref, ref)
})

test('two tones: the accent lies under the main layer and takes its color from the variables', () => {
  const user = html('User')
  assert.ok(user.indexOf('fill="var(--icon-accent, currentColor)" opacity="var(--icon-accent-opacity, .5)"') > 0)
  assert.ok(user.indexOf('var(--icon-accent') < user.indexOf('fill="currentColor"'))
  assert.match(html('User', { color: 'red' }), /var\(--icon-accent, red\).*fill="red"/)
  assert.doesNotMatch(user, /stroke/)
})

test('.icon-accent sets both variables, and the license line stands in the footer and on the legal page', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8')
  assert.match(read('app/globals.css'), /\.icon-accent \{ --icon-accent: #FBC300; --icon-accent-opacity: 1; \}/)
  assert.match(read('components/icons/IconCredit.tsx'), /Simgeler: Solar Icons, 480 Design[\s\S]*https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/[\s\S]*CC BY 4\.0[\s\S]*uyarlandı/)
  for (const file of ['components/layout/Footer.tsx', 'app/(panel)/profilim/yasal/page.tsx']) assert.match(read(file), /<IconCredit /, file)
})

test('stars, hearts and play are empty until they get a fill', () => {
  for (const name of ['Star', 'StarHalf', 'Heart', 'Play', 'Quote']) {
    const empty = html(name)
    assert.match(svgTag(empty), /fill="none"/, name)
    // Without an own fill the paths take it from the svg: the fill prop, fill-current and [&>svg]:fill-current all work.
    assert.doesNotMatch(empty.slice(svgTag(empty).length), /fill=|stroke=/, name)
    assert.match(svgTag(html(name, { fill: '#FFC507' })), /fill="#FFC507"/, name)
  }
})
