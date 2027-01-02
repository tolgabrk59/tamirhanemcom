// scripts/static-pages.test.cjs: the shortcut that answers a prerendered page without starting the Next server
// (worker.js + scripts/gen-static-pages.cjs + scripts/static-pages-core.cjs).
// Covered: which pages the generator takes and which it leaves to OpenNext, the answer's headers, HEAD, the ETag,
// every way a request falls through to OpenNext, the legal-text guard at build, the command order in package.json,
// its empty exception list LEGAL_TEXT_MAY_BE_MISSING for legal pages without a Strapi document, the command order in package.json, and the
// prefetch={false} of the links that stand on every page.
// Run: node --test scripts/static-pages.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.join(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const core = require('./static-pages-core.cjs')
const pkg = JSON.parse(read('package.json'))

/** A .meta as next build writes it: two headers the browser's router reads, cache tags, the route cache key with the build id. */
const META = {
  headers: { 'x-nextjs-stale-time': '300', 'x-nextjs-prerender': '1', 'x-next-cache-tags': '_N_T_/layout,_N_T_/kvkk' },
  routeCache: { key: 'BUILDID$/kvkk', owner: { kind: 'APP_PAGE', sourceRoute: '/(public)/kvkk/page' }, isFallback: false },
}
/** A legal page as LegalDocument.tsx draws it: one h1, the "Sürüm" line with its text nodes apart, the article. */
const legalHtml = (text = 'Birinci paragraf. '.repeat(60)) =>
  '<html><body><h1 class="x">KVKK Aydınlatma Metni</h1>' +
  '<p class="text-th-fg-muted text-sm">Sürüm <!-- -->1.3<!-- --> · Yürürlük: <!-- -->10 Aralık 2026</p>' +
  '<article class="glass-card legal-md min-w-0"><p>' + text + '</p></article></body></html>'
const fallbackHtml = '<html><body><div class="glass-card p-8"><p>Bu belge şu anda yüklenemedi.</p></div></body></html>'
const rsc = '0:I[1,["1","static/chunks/x.js"],""]\n2:<article class="glass-card legal-md">metin</article>'

/** A built project directory: .next/prerender-manifest.json, the page files under .next/server/app, .open-next/worker.js.
 *  files: route -> { html, rsc, meta, entry } (null: the file is not written; entry: the manifest's own fields). */
function project(t, files, { manifest, worker = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'static-pages-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), text)
  }
  const routes = {}
  for (const [route, file] of Object.entries(files)) {
    const base = '.next/server/app' + (route === '/' ? '/index' : route)
    routes[route] = {
      srcRoute: route,
      dataRoute: (route === '/' ? '/index' : route) + '.rsc',
      initialRevalidateSeconds: false,
      experimentalBypassFor: [],
      allowHeader: [],
      ...(file.entry || {}),
    }
    if (file.html !== null) write(base + '.html', file.html ?? '<html><body>sayfa</body></html>')
    if (file.rsc !== null) write(base + '.rsc', file.rsc ?? '0:I[]\n1:sayfa')
    if (file.meta !== null) write(base + '.meta', JSON.stringify(file.meta ?? META))
  }
  write('.next/prerender-manifest.json', JSON.stringify({ version: 4, routes, dynamicRoutes: {}, notFoundRoutes: [], preview: {}, ...(manifest || {}) }))
  if (worker) write('.open-next/worker.js', 'export default { fetch() {} }')
  return dir
}

/** The generator, as package.json runs it, on the given project directory. */
const generate = (dir) => spawnSync(process.execPath, [path.join(__dirname, 'gen-static-pages.cjs'), dir], { encoding: 'utf8' })

/** The ASSETS binding with a few files: path -> [body, headers]. Records what was asked for. */
function fakeAssets(files) {
  const asked = []
  const fetchFile = async (assetPath) => {
    asked.push(assetPath)
    const hit = files[assetPath]
    return hit ? new Response(hit[0], { headers: hit[1] }) : new Response('not found', { status: 404 })
  }
  return { asked, fetchFile }
}

const PAGES = {
  '/kvkk': { file: '/kvkk', headers: { 'x-nextjs-stale-time': '300', 'x-nextjs-prerender': '1' } },
  '/': { file: '/index', headers: {} },
}
const req = (url, { method = 'GET', headers = {} } = {}) => new Request('https://tamirhanem.com' + url, { method, headers })
const HEADERS_OF_GET = {
  'content-type': 'text/html; charset=utf-8',
  vary: 'rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch',
  'cache-control': 'public, max-age=0, must-revalidate',
  'x-static-page': '1',
  'x-nextjs-stale-time': '300',
  'x-nextjs-prerender': '1',
  etag: '"v1"',
}

test('planPages: a prerendered page with its .html, .rsc and .meta is taken; the two client headers of the .meta come along, cache tags and the route cache key do not', () => {
  const io = { html: () => true, rsc: () => true, meta: () => META }
  const plan = core.planPages({ routes: { '/kvkk': { dataRoute: '/kvkk.rsc', initialRevalidateSeconds: 300 }, '/': { dataRoute: '/index.rsc' } } }, io)
  assert.deepEqual(plan.pages, {
    '/': { file: '/index', headers: { 'x-nextjs-stale-time': '300', 'x-nextjs-prerender': '1' } },
    '/kvkk': { file: '/kvkk', headers: { 'x-nextjs-stale-time': '300', 'x-nextjs-prerender': '1' } },
  })
  assert.deepEqual(plan.legal, ['/kvkk'], 'a page with revalidate > 0 is a legal page')
  assert.deepEqual(plan.skipped, [])
})

test('planPages: route handlers, the not-found page, a status other than 200 (manifest or .meta) and a page without its files are left to OpenNext and named', () => {
  const routes = {
    '/robots.txt': { srcRoute: '/robots.txt', dataRoute: null, initialHeaders: {} },
    '/_not-found': { dataRoute: '/_not-found.rsc', initialStatus: 404 },
    '/eski': { dataRoute: '/eski.rsc', initialStatus: 308 },
    '/gizli': { dataRoute: '/gizli.rsc' },
    '/eksik': { dataRoute: '/eksik.rsc' },
    '/ok': { dataRoute: '/ok.rsc' },
  }
  const io = {
    html: (route) => route !== '/eksik',
    rsc: (route) => route !== '/eksik',
    meta: (route) => (route === '/gizli' ? { status: 404, headers: {} } : route === '/ok' ? null : META),
  }
  const plan = core.planPages({ routes }, io)
  assert.deepEqual(Object.keys(plan.pages), ['/ok'])
  assert.deepEqual(plan.pages['/ok'], { file: '/ok', headers: {} }, 'no .meta: no header is invented')
  assert.deepEqual(plan.skipped, [
    { route: '/_not-found', why: 'the not-found page' },
    { route: '/eksik', why: 'no .next/server/app/eksik.html' },
    { route: '/eski', why: 'status 308' },
    { route: '/gizli', why: 'status 404' },
    { route: '/robots.txt', why: 'no data route (a route handler, not a page)' },
  ])
})

test('checkLegalPage: a document with its title, version and text passes; the fallback page, a missing article, a short text, a missing version or title and an RSC payload without the article are named', () => {
  assert.deepEqual(core.checkLegalPage({ html: legalHtml(), rsc }), [])
  assert.match(core.checkLegalPage({ html: fallbackHtml, rsc: 'fallback' }).join('\n'), /Strapi gave no text/)
  assert.deepEqual(core.checkLegalPage({ html: legalHtml(), rsc: 'no article here' }), ['the RSC payload carries no legal-md article'])
  assert.deepEqual(core.checkLegalPage({ html: legalHtml('Kısa.'), rsc }), ['legal text too short (5 chars, 500 needed)'])
  assert.deepEqual(core.checkLegalPage({ html: legalHtml().replace(/Sürüm <!-- -->1\.3<!-- -->/, ''), rsc }), ['no "Sürüm" line'])
  assert.deepEqual(core.checkLegalPage({ html: legalHtml().replace(/<h1[^>]*>.*?<\/h1>/, ''), rsc }), ['no title'])
  assert.deepEqual(core.checkLegalPage({ html: legalHtml().replace(/<article.*?<\/article>/, ''), rsc }), ['no legal-md article'])
})

test('serveStaticPage: a plain GET of a listed page answers the .page with Next\'s headers, the .meta\'s client headers and the file\'s ETag; no cache tag', async () => {
  const assets = fakeAssets({ '/cdn-cgi/_pages/kvkk.page': ['<html>kvkk</html>', { etag: '"v1"' }] })
  const response = await core.serveStaticPage(req('/kvkk'), PAGES, assets.fetchFile)
  assert.deepEqual([response.status, await response.text()], [200, '<html>kvkk</html>'])
  assert.deepEqual(Object.fromEntries(response.headers), HEADERS_OF_GET)
  assert.deepEqual(assets.asked, ['/cdn-cgi/_pages/kvkk.page'])
})

test('serveStaticPage: RSC: 1 answers the .flight as text/x-component with the same vary; the root page is /index; a query string changes nothing', async () => {
  const assets = fakeAssets({
    '/cdn-cgi/_pages/kvkk.flight': ['flight', { etag: '"f1"' }],
    '/cdn-cgi/_pages/index.page': ['<html>ana</html>', {}],
  })
  const rsc = await core.serveStaticPage(req('/kvkk?_rsc=abc', { headers: { rsc: '1', 'next-router-state-tree': '%5B%22%22%5D', 'next-router-prefetch': '1' } }), PAGES, assets.fetchFile)
  assert.deepEqual([rsc.status, await rsc.text(), rsc.headers.get('content-type'), rsc.headers.get('vary'), rsc.headers.get('cache-control'), rsc.headers.get('x-nextjs-stale-time'), rsc.headers.get('etag')],
    [200, 'flight', 'text/x-component; charset=utf-8', HEADERS_OF_GET.vary, HEADERS_OF_GET['cache-control'], '300', '"f1"'])
  const home = await core.serveStaticPage(req('/?utm=x'), PAGES, assets.fetchFile)
  assert.deepEqual([home.status, await home.text(), home.headers.get('x-nextjs-prerender')], [200, '<html>ana</html>', null])
  assert.deepEqual(assets.asked, ['/cdn-cgi/_pages/kvkk.flight', '/cdn-cgi/_pages/index.page'])
  assert.equal(await core.serveStaticPage(req('/kvkk', { headers: { rsc: '0' } }), PAGES, assets.fetchFile), null, "only the literal '1' is an RSC request, as in Next (is-rsc-request.js)")
})

test('serveStaticPage: HEAD answers the same headers without a body', async () => {
  const assets = fakeAssets({ '/cdn-cgi/_pages/kvkk.page': ['<html>kvkk</html>', { etag: '"v1"' }] })
  const response = await core.serveStaticPage(req('/kvkk', { method: 'HEAD' }), PAGES, assets.fetchFile)
  assert.deepEqual([response.status, await response.text()], [200, ''])
  assert.deepEqual(Object.fromEntries(response.headers), HEADERS_OF_GET)
})

test('serveStaticPage: If-None-Match with the file\'s ETag (weak or strong, or *) answers 304 with the same headers; another ETag answers 200', async () => {
  const assets = fakeAssets({ '/cdn-cgi/_pages/kvkk.page': ['<html>kvkk</html>', { etag: '"v1"' }] })
  for (const given of ['"v1"', 'W/"v1"', '"x", "v1"', '*']) {
    const response = await core.serveStaticPage(req('/kvkk', { headers: { 'if-none-match': given } }), PAGES, assets.fetchFile)
    assert.deepEqual([response.status, await response.text()], [304, ''], given)
    assert.deepEqual(Object.fromEntries(response.headers), HEADERS_OF_GET, given)
  }
  const fresh = await core.serveStaticPage(req('/kvkk', { headers: { 'if-none-match': '"v2"' } }), PAGES, assets.fetchFile)
  assert.deepEqual([fresh.status, await fresh.text()], [200, '<html>kvkk</html>'])
})

test('serveStaticPage: another method, a server action, a segment prefetch, preview mode, a path not listed as written (trailing slash, /index, case, a sub path, a prototype name) answer null and read no file', async () => {
  const assets = fakeAssets({ '/cdn-cgi/_pages/kvkk.page': ['x', {}], '/cdn-cgi/_pages/kvkk.flight': ['y', {}], '/cdn-cgi/_pages/index.page': ['z', {}] })
  const cases = [
    ['/kvkk', { method: 'POST' }],
    ['/kvkk', { method: 'OPTIONS' }],
    ['/kvkk', { headers: { 'next-action': 'abc' } }],
    ['/kvkk', { headers: { 'next-action': 'abc', rsc: '1' } }],
    ['/kvkk', { headers: { 'next-router-segment-prefetch': '/kvkk/page' } }],
    ['/kvkk', { headers: { cookie: 'a=1; __prerender_bypass=x; b=2' } }],
    ['/kvkk', { headers: { cookie: '__prerender_bypass=' } }],
    ['/kvkk/', {}],
    ['/index', {}],
    ['/KVKK', {}],
    ['/kvkk/alt', {}],
    ['/yok', {}],
    ['/constructor', {}],
    ['/__proto__', {}],
    ['/', { method: 'POST' }],
  ]
  for (const [url, init] of cases) assert.equal(await core.serveStaticPage(req(url, init), PAGES, assets.fetchFile), null, JSON.stringify([url, init]))
  assert.deepEqual(assets.asked, [], 'no file was read')
  // A cookie of another name does not block the answer.
  assert.equal((await core.serveStaticPage(req('/kvkk', { headers: { cookie: 'x__prerender_bypass=1' } }), PAGES, assets.fetchFile)).status, 200)
})

test('serveStaticPage: a file the assets do not have, cannot give, or answer with a redirect is left to OpenNext and its body is released', async () => {
  let cancelled = 0
  const pages = { '/y404': { file: '/404', headers: {} }, '/y500': { file: '/500', headers: {} }, '/y302': { file: '/302', headers: {} } }
  const fetchFile = async (assetPath) => {
    const status = Number(/\/(\d{3})\./.exec(assetPath)[1])
    return new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array([1])), cancel: () => { cancelled++ } }), { status, headers: status === 302 ? { location: '/elsewhere' } : {} })
  }
  for (const route of Object.keys(pages)) assert.equal(await core.serveStaticPage(req(route), pages, fetchFile), null, route)
  assert.equal(cancelled, 3)
})

test('createHandler: a listed page is answered without loading OpenNext; anything else loads it for that request and hands over request, env and ctx as they came', async () => {
  let loaded = 0
  const handed = []
  const openNext = { fetch: async (request, env, ctx) => { handed.push([request, env, ctx]); return new Response('opennext:' + new URL(request.url).pathname) } }
  const files = []
  const env = { ASSETS: 'binding' }, ctx = { waitUntil: 'fn' }
  const handler = core.createHandler(PAGES, {
    file: (assetPath, request, env_) => { files.push([assetPath, request.url, env_]); return Promise.resolve(new Response('<html/>')) },
    openNext: async () => { loaded++; return openNext },
  })
  const hit = await handler.fetch(req('/kvkk'), env, ctx)
  assert.deepEqual([hit.status, await hit.text(), loaded, handed.length], [200, '<html/>', 0, 0])
  assert.deepEqual(files, [['/cdn-cgi/_pages/kvkk.page', 'https://tamirhanem.com/kvkk', env]])
  const miss = await handler.fetch(req('/kvkk', { method: 'POST' }), env, ctx)
  assert.deepEqual([await miss.text(), loaded, files.length], ['opennext:/kvkk', 1, 1], 'a miss reads no file')
  assert.deepEqual([handed[0][0].method, handed[0][1], handed[0][2]], ['POST', env, ctx])
  assert.equal((await handler.fetch(req('/yok'), env, ctx)).status, 200)
  assert.equal(loaded, 2, 'OpenNext is loaded per request, never ahead of time')
})

test('the generator: copies .html as .page and .rsc as .flight under assets/cdn-cgi/_pages, writes the list with the client headers, and names what it left', t => {
  const dir = project(t, {
    '/': {},
    '/kvkk': { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } },
    '/profilim/yasal/kvkk': { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300, srcRoute: '/profilim/yasal/[slug]' } },
    '/robots.txt': { entry: { dataRoute: null, initialHeaders: {} } },
    '/_not-found': { meta: { status: 404, headers: {} }, entry: { initialStatus: 404 } },
  })
  const run = generate(dir)
  assert.equal(run.status, 0, run.stderr)
  const out = path.join(dir, '.open-next', 'assets', 'cdn-cgi', '_pages')
  for (const file of ['index.page', 'index.flight', 'kvkk.page', 'kvkk.flight', path.join('profilim', 'yasal', 'kvkk.page'), path.join('profilim', 'yasal', 'kvkk.flight')]) {
    assert.ok(fs.existsSync(path.join(out, file)), file)
  }
  for (const file of ['robots.txt.page', '_not-found.page']) assert.equal(fs.existsSync(path.join(out, file)), false, file)
  assert.equal(fs.readFileSync(path.join(out, 'kvkk.page'), 'utf8'), legalHtml(), 'the page is the file as it was built')
  const list = JSON.parse(fs.readFileSync(path.join(dir, '.open-next', 'static-pages.json'), 'utf8'))
  assert.equal(list.format, 1)
  assert.deepEqual(Object.keys(list.pages).sort(), ['/', '/kvkk', '/profilim/yasal/kvkk'])
  assert.deepEqual(list.pages['/kvkk'], { file: '/kvkk', headers: { 'x-nextjs-stale-time': '300', 'x-nextjs-prerender': '1' } })
  assert.match(run.stdout, /3 pages/)
  assert.match(run.stdout, /robots\.txt/)
})

test('the generator stops with exit 1 when OpenNext was not built, no page qualifies, or no legal page (a panel copy included) is listed', t => {
  const noWorker = generate(project(t, { '/': {} }, { worker: false }))
  assert.deepEqual([noWorker.status, noWorker.stdout], [1, ''])
  assert.match(noWorker.stderr, /\.open-next\/worker\.js is missing/)
  const empty = generate(project(t, {}, { manifest: { routes: {} } }))
  assert.equal(empty.status, 1)
  assert.match(empty.stderr, /no prerendered page qualifies/)
  const noLegal = project(t, { '/': {} })
  const run = generate(noLegal)
  assert.equal(run.status, 1)
  assert.match(run.stderr, /no page with revalidate > 0/)
  assert.equal(fs.existsSync(path.join(noLegal, '.open-next', 'static-pages.json')), false, 'a failed run writes no list')
  const noPanel = generate(project(t, { '/kvkk': { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } } }))
  assert.equal(noPanel.status, 1)
  assert.match(noPanel.stderr, /no \/profilim\/yasal\/\* page/)
})

test('the generator stops with exit 1 and names the page when Strapi gave a legal text nothing at build, or when its files are missing; a page that is not legal is only left out', t => {
  const fallback = generate(project(t, {
    '/kvkk': { html: fallbackHtml, rsc: 'fallback', entry: { initialRevalidateSeconds: 300 } },
    '/etk': { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } },
    '/profilim/yasal/etk': { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } },
  }))
  assert.equal(fallback.status, 1)
  assert.match(fallback.stderr, /legal page \/kvkk: Strapi gave no text/)
  assert.equal(fallback.stderr.trim().split('\n').length, 1, 'the fallback page is named once, not once per missing part')
  const ok = { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } }
  const missing = generate(project(t, { '/etk': { html: null, rsc, entry: { initialRevalidateSeconds: 300 } }, '/profilim/yasal/etk': ok }))
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /legal page \/etk: no \.next\/server\/app\/etk\.html/)
  const left = generate(project(t, { '/etk': ok, '/profilim/yasal/etk': ok, '/eksik': { html: null, rsc: null } }))
  assert.equal(left.status, 0, left.stderr)
  assert.match(left.stdout, /\/eksik \(no \.next\/server\/app\/eksik\.html\)/)
})

test('the generator: LEGAL_TEXT_MAY_BE_MISSING names no route — /cerez-politikasi, /on-bilgilendirme-formu and /teslimat-kosullari are 308 redirects since 2026-12-27 and are no longer built — so a fallback text on any of the three stops with exit 1, like every other legal page', t => {
  assert.deepEqual(core.LEGAL_TEXT_MAY_BE_MISSING, [])
  const ok = { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } }
  const empty = { html: fallbackHtml, rsc: 'fallback', entry: { initialRevalidateSeconds: 300 } }
  for (const route of ['/cerez-politikasi', '/on-bilgilendirme-formu', '/teslimat-kosullari']) {
    const dir = project(t, { '/': {}, '/kvkk': ok, '/profilim/yasal/kvkk': ok, [route]: empty })
    const run = generate(dir)
    assert.equal(run.status, 1, route + ': ' + run.stderr)
    assert.ok(run.stderr.includes('STATIC PAGES NOT GENERATED: legal page ' + route + ': Strapi gave no text'), route + ': ' + run.stderr)
    assert.doesNotMatch(run.stderr, /STATIC PAGES WARNING/, route + ': no warning without the list')
    assert.equal(fs.existsSync(path.join(dir, '.open-next', 'static-pages.json')), false, route + ': a failed run writes no list')
  }
})

test('the generator: every legal page is held to the full text — a short, versionless or titleless text, a fallback /kvkk or a fallback panel copy stops with exit 1, never a warning', t => {
  const ok = { html: legalHtml(), rsc, entry: { initialRevalidateSeconds: 300 } }
  const empty = { html: fallbackHtml, rsc: 'fallback', entry: { initialRevalidateSeconds: 300 } }
  for (const [label, page, problem] of [
    ['short', { ...ok, html: legalHtml('Kısa.') }, 'legal text too short'],
    ['versionless', { ...ok, html: legalHtml().replace(/Sürüm <!-- -->1\.3<!-- -->/, '') }, 'no "Sürüm" line'],
    ['titleless', { ...ok, html: legalHtml().replace(/<h1[^>]*>.*?<\/h1>/, '') }, 'no title'],
    ['no article in the RSC payload', { ...ok, rsc: 'no article here' }, 'the RSC payload carries no legal-md article'],
  ]) {
    const dir = project(t, { '/': {}, '/kvkk': ok, '/profilim/yasal/kvkk': ok, '/etk': page })
    const run = generate(dir)
    assert.equal(run.status, 1, label)
    assert.ok(run.stderr.includes('STATIC PAGES NOT GENERATED: legal page /etk: ' + problem), label + ': ' + run.stderr)
    assert.equal(fs.existsSync(path.join(dir, '.open-next', 'static-pages.json')), false, label + ': a failed run writes no list')
  }
  for (const route of ['/kvkk', '/profilim/yasal/etk']) {
    const run = generate(project(t, { '/': {}, '/etk': ok, '/profilim/yasal/etk': ok, [route]: empty }))
    assert.equal(run.status, 1, route)
    assert.ok(run.stderr.includes('STATIC PAGES NOT GENERATED: legal page ' + route + ': Strapi gave no text'), run.stderr)
    assert.doesNotMatch(run.stderr, /STATIC PAGES WARNING/, route + ': an error, not a warning')
  }
})

test('the generator removes a list left by an earlier run before it decides, so a failed run cannot ship', t => {
  const dir = project(t, { '/': {} })
  fs.writeFileSync(path.join(dir, '.open-next', 'static-pages.json'), '{"format":1,"pages":{"/eski":{}}}')
  assert.equal(generate(dir).status, 1)
  assert.equal(fs.existsSync(path.join(dir, '.open-next', 'static-pages.json')), false)
})

test('package.json: deploy, upload and preview build with OpenNext, then generate the pages, then publish, each step only after the last; "build" stays next build', () => {
  assert.equal(pkg.scripts.build, 'next build')
  for (const [name, last] of [['deploy', 'deploy'], ['upload', 'upload'], ['preview', 'preview']]) {
    const script = pkg.scripts[name]
    assert.doesNotMatch(script, /\|\|/, name + ': no way around a failed step')
    assert.deepEqual(script.split('&&').map((step) => step.trim()), ['opennextjs-cloudflare build', 'node scripts/gen-static-pages.cjs', 'opennextjs-cloudflare ' + last], name)
  }
  assert.ok(fs.existsSync(path.join(root, 'scripts', 'gen-static-pages.cjs')))
})

test('wrangler.jsonc and worker.js: the entry is worker.js, which imports the generated list (a skipped generator fails the bundle), reads the pages through ASSETS and imports OpenNext only inside the handler', () => {
  const wrangler = read('wrangler.jsonc')
  assert.match(wrangler, /"main":\s*"worker\.js"/)
  assert.match(wrangler, /"directory":\s*"\.open-next\/assets"/)
  assert.match(wrangler, /"binding":\s*"ASSETS"/)
  assert.match(wrangler, /"binding":\s*"WORKER_SELF_REFERENCE"/)
  const worker = read('worker.js')
  assert.equal(core.LIST_FILE, '.open-next/static-pages.json')
  assert.match(worker, /import list from '\.\/\.open-next\/static-pages\.json'/)
  assert.match(worker, /import\('\.\/\.open-next\/worker\.js'\)/)
  assert.match(worker, /createHandler\(list\.pages/)
  assert.match(worker, /env\.ASSETS\.fetch\(/)
  assert.doesNotMatch(worker, /^export \{[^}]*\} from '\.\/\.open-next\/worker\.js'/m, 'a static re-export would load OpenNext on every request')
  assert.equal((worker.match(/^import /gm) || []).length, 2, 'only the list and the core are imported at start')
})

/** Every <Link ...> opening tag of a TSX file; brace-aware, so a => inside a prop does not end the tag. */
function linkTags(source) {
  const out = []
  const pattern = /<Link(?=[\s>])/g
  let match
  while ((match = pattern.exec(source))) {
    let depth = 0, end = -1
    for (let i = match.index + 5; i < source.length; i++) {
      const c = source[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) { end = i; break }
    }
    assert.notEqual(end, -1, 'unterminated <Link: ' + source.slice(match.index, match.index + 80))
    out.push(source.slice(match.index, end + 1))
  }
  return out
}

const CHROME = [
  'src/components/layout/Footer.tsx',
  'src/components/layout/Header.tsx',
  'src/components/layout/Sidebar.tsx',
  'src/components/layout/MobileTabs.tsx',
  'src/components/layout/NotificationBell.tsx',
  'src/components/panel/PanelShell.tsx',
  'src/components/panel/PanelNav.tsx',
  'src/components/panel/PanelRail.tsx',
  'src/components/panel/PanelHeader.tsx',
]

test('the links on every page (footer, header and sidebar menus, the bottom bars, the rail, the phone header, the bell) never prefetch: each <Link> carries prefetch={false}', () => {
  for (const file of CHROME) {
    const source = read(file)
    const tags = linkTags(source)
    assert.ok(tags.length > 0, file + ' has links')
    for (const tag of tags) assert.match(tag, /\bprefetch=\{false\}/, file + ': ' + tag.replace(/\s+/g, ' '))
    assert.doesNotMatch(source, /router\.prefetch\(/, file)
  }
  // The footer's link item renders Link for an internal address and a for an external one: only the Link gets the flag.
  assert.match(read('src/components/layout/Footer.tsx'), /\{ href: link\.href, prefetch: false \}/)
})