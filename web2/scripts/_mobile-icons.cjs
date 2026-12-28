'use strict'
// The real mobile icon module (MCI + Ionicons, src/components/icons/mobil) for tests whose own loader hands package
// names to require: require('./_mobile-icons.cjs'), the counterpart of ./_icons.cjs for the Solar module.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const cache = new Map()
function load(file) {
  if (cache.has(file)) return cache.get(file)
  const out = {}
  cache.set(file, out)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  // Only react and the module's own files: a fetch or another package would fail here.
  new Function('exports', 'require', 'fetch', code)(out, name => name === 'react' ? require('react') : load(path.resolve(path.dirname(file), name) + '.ts'))
  return out
}
module.exports = load(path.join(__dirname, '../src/components/icons/mobil/index.tsx'))
