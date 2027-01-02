// scripts/_build-check.cjs: the probes refuse a build whose page cache was written by a server of another build.
// What happened (2026-12-25): `next build` ran in a copy while probe servers of the previous build were still alive.
// They drew pages again and stored them under .next/server/route-cache (Next keeps no build id in that key); the new
// build served those pages, their scripts were 404, nothing hydrated and 23 of 26 probes timed out on a loading text.
// Run: node --test scripts/build-check.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { problems } = require('./_build-check.cjs')

/** A build with one script and the given cached pages: { '/oto-yikama': 'webpack-old.js' } names the script a page asks for. */
function build(t, pages = {}, { id = 'B1', done = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-check-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text) }
  if (id) write('.next/BUILD_ID', id)
  // next build writes this in its last second (measured: 5 s after BUILD_ID, 3 ms before the last manifest).
  if (id && done) write('.next/prerender-manifest.json', '{}')
  write('.next/static/chunks/webpack-new.js', '')
  write('.next/static/chunks/app/(panel)/oto-yikama/page-new.js', '')
  write('.next/static/css/new.css', '')
  for (const [page, script] of Object.entries(pages)) {
    const at = '.next/server/route-cache/APP_PAGE/' + Buffer.from(page).toString('hex') + '/$' + (page === '/' ? '/index' : page)
    write(at + '.html', `<link rel="stylesheet" href="/_next/static/css/new.css"/><script src="/_next/static/chunks/${script}" async=""></script>`)
    write(at + '.rsc', `1:I[1,["1","static/chunks/x.js"],""]\n:HL["/_next/static/chunks/${script}","script"]`)
    write(at + '.meta', '{"headers":{}}')
  }
  return dir
}

test('a build without a page cache, or with pages of its own, is usable', t => {
  assert.deepEqual(problems(build(t)), [])
  assert.deepEqual(problems(build(t, { '/': 'webpack-new.js', '/oto-yikama': 'app/%28panel%29/oto-yikama/page-new.js' })), [], 'an encoded route group is the same file')
})

test('a cached page that asks for a script the build does not have is named', t => {
  const found = problems(build(t, { '/': 'webpack-new.js', '/oto-yikama': 'webpack-old.js', '/profilim/randevular': 'app/layout-old.js' }))
  assert.equal(found.length, 1)
  assert.match(found[0], /^2 cached pages were drawn by a server of another build: \/oto-yikama, \/profilim\/randevular\./)
  assert.match(found[0], /Rebuild with no probe or server running in this copy/, 'and it says what to do')
})

test('no build at all is a problem of its own', t => {
  assert.match(problems(build(t, {}, { id: '' }))[0], /^No production build/)
  assert.match(problems(path.join(os.tmpdir(), 'build-check-none-' + process.pid))[0], /^No production build/)
})

test('a build that is still running is not usable: BUILD_ID is there long before the pages are', t => {
  const found = problems(build(t, {}, { done: false }))
  assert.equal(found.length, 1)
  assert.match(found[0], /^The production build in .* is not finished \(no prerender-manifest\.json\)/)
})

test('a script name is read to its real end, and a broken % escape is a missing script, not a crash', t => {
  // chunks/a.json-1.js is one file: cut at ".js" it would be read as chunks/a.js.
  const dir = build(t, { '/': 'a.json-1.js' })
  fs.writeFileSync(path.join(dir, '.next/static/chunks/a.js'), '')
  assert.match(problems(dir)[0], /^1 cached page was drawn by a server of another build: \/\./, 'a.js exists, a.json-1.js does not')
  fs.writeFileSync(path.join(dir, '.next/static/chunks/a.json-1.js'), '')
  fs.rmSync(path.join(dir, '.next/static/chunks/a.js'))
  assert.deepEqual(problems(dir), [], 'the whole name is looked up')
  assert.match(problems(build(t, { '/oto-yikama': 'app/%E0%A4%A/page.js' }))[0], /^1 cached page was drawn by a server of another build: \/oto-yikama\./)
})

test('the command: 0 and the build id for a usable build, 1 and the reason otherwise', t => {
  const run = dir => spawnSync(process.execPath, [path.join(__dirname, '_build-check.cjs'), dir], { encoding: 'utf8' })
  const good = run(build(t, { '/': 'webpack-new.js' }, { id: 'GOOD-ID' }))
  assert.deepEqual([good.status, good.stdout.trim(), good.stderr], [0, 'GOOD-ID', ''])
  const bad = run(build(t, { '/': 'webpack-old.js' }))
  assert.equal(bad.status, 1)
  assert.equal(bad.stdout, '', 'no build id for a build that must not be used')
  assert.match(bad.stderr, /BUILD NOT USABLE: 1 cached page was drawn by a server of another build: \/\./)
})

test('run-probes.sh checks the build before the first probe and again after the last', () => {
  const script = fs.readFileSync(path.join(__dirname, 'run-probes.sh'), 'utf8').replace(/\r\n/g, '\n')
  const first = script.indexOf('before=$(node "$main/scripts/_build-check.cjs" "$main") || exit 1')
  const probes = script.indexOf("list | xargs -P")
  const last = script.indexOf('after=$(node "$main/scripts/_build-check.cjs" "$main")')
  assert.ok(first > 0 && first < probes && probes < last, 'before, the probes, after')
  assert.match(script, /if \[ "\$after" != "\$before" \]; then echo "INVALID RUN: the build changed or broke while the probes ran/)
  assert.match(script.slice(last), /code=1/, 'an invalid run never ends as passed')
})

test('run-probes.sh runs the result-window probe, so the final build is checked with it too', () => {
  const script = fs.readFileSync(path.join(__dirname, 'run-probes.sh'), 'utf8').replace(/\r\n/g, '\n')
  assert.match(script, /^\s*echo "\$main result-window result-window"$/m)
  assert.ok(fs.existsSync(path.join(__dirname, 'result-window.browser.cjs')))
})
