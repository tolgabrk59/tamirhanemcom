'use strict'
// Is the production build of a copy usable for the browser probes?  node scripts/_build-check.cjs <copy>
// Prints the build id and exits 0, or prints the reason and exits 1.
//
// Why: a Next server stores the pages it draws under .next/server/route-cache, and that key carries no build id. When
// `next build` runs while a server of the previous build is still alive in the same copy (a probe run that was not
// over), that server draws pages again after the build has emptied .next and stores them there. The new build then
// serves those pages: their scripts no longer exist, nothing hydrates and every page stays on its loading text.
const fs = require('node:fs')
const path = require('node:path')

const walk = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]) : []

/** A broken % escape names no file of this build. */
function exists(next, name) {
  try { return fs.existsSync(path.join(next, decodeURIComponent(name))) } catch { return false }
}

/** The reasons the build of `copy` must not be used; empty when it is fine. */
function problems(copy) {
  const next = path.join(copy, '.next')
  if (!fs.existsSync(path.join(next, 'BUILD_ID'))) return ['No production build in ' + next + ' (run next build first, and wait until it has finished).']
  // BUILD_ID is written long before the pages: a build that is still running, or was stopped, has no prerender manifest yet
  // (next 15.5 writes it in its last second, after every page was drawn).
  if (!fs.existsSync(path.join(next, 'prerender-manifest.json'))) return ['The production build in ' + next + ' is not finished (no prerender-manifest.json): wait for next build to end, or run it again.']
  const cache = path.join(next, 'server', 'route-cache')
  const foreign = new Set()
  for (const file of walk(cache)) {
    if (!/\.(html|rsc)$/.test(file)) continue
    // The name runs to the quote, bracket or query that ends it: "a.json-1.js" is one file, not "a.js".
    const missing = [...fs.readFileSync(file, 'utf8').matchAll(/\/_next\/(static\/[^"'\\ )<>?#]+\.(?:js|css))(?=["'\\ )<>?#]|$)/g)].some(match => !exists(next, match[1]))
    if (missing) foreign.add(file.slice(file.indexOf('$') + 1).replace(/\\/g, '/').replace(/\.(html|rsc)$/, '').replace(/^\/index$/, '/'))
  }
  if (!foreign.size) return []
  const pages = [...foreign].sort()
  return [(pages.length === 1 ? '1 cached page was' : pages.length + ' cached pages were') + ' drawn by a server of another build: ' + pages.join(', ') + '. ' +
    'They ask for scripts this build does not have, so these pages never hydrate. Rebuild with no probe or server running in this copy ' +
    '(or delete ' + cache + ' and build again).']
}

module.exports = { problems }

if (require.main === module) {
  const copy = process.argv[2]
  if (!copy) { console.error('usage: node scripts/_build-check.cjs <built copy>'); process.exit(2) }
  const found = problems(copy)
  if (found.length) { for (const line of found) console.error('BUILD NOT USABLE: ' + line); process.exit(1) }
  console.log(fs.readFileSync(path.join(copy, '.next', 'BUILD_ID'), 'utf8').trim())
}
