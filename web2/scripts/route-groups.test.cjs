const { srcPath } = require('./_paths.cjs')
// P03: pages live under src/app/(public) and src/app/(panel); the root keeps only html/body, the hosts,
// api and the root files. URLs and looks do not change. Run: node --test scripts/route-groups.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

// appPath('layout'|'error'|'loading') is ambiguous once both groups carry those files: the root is the cwd's src/app.
const APP = path.resolve(process.cwd(), 'src', 'app')
const GROUPS = ['(public)', '(panel)']
const ROOT_KEEP = ['error.tsx', 'global-error.tsx', 'globals.css', 'layout.tsx', 'logolar.png', 'not-found.tsx', 'robots.ts', 'sitemap.ts', 'api']
const PANEL = ['asistan', 'firsatlar', 'hizmet-sec', 'isletmem', 'oto-yikama', 'profilim', 'randevu', 'servis-ara', 'yol-yardim']
const PUBLIC = ['ai', 'arac', 'arac-degeri', 'ariza-bul', 'ariza-rehberi', 'bakim-planlama', 'bakim-takvimi', 'belirtiler', 'blog', 'geri-cagrima',
  'guvenilirlik', 'hata-bildir', 'iletisim', 'incelemeler', 'karsilastirma', 'kronik-sorunlar', 'kurumsal', 'lastikler', 'obd', 'oto-kiralama',
  'oto-sanayi', 'oto-sigorta', 'sarj-istasyonlari', 'sss', 'yardim', 'teklif-al', 'sifremi-unuttum', 'ref', 'api-docs', 'acik-riza', 'cerez-politikasi',
  'etk', 'gizlilik', 'hesap-silme', 'iptal-iade', 'kullanim-sartlari', 'kvkk', 'mesafeli-satis-sozlesmesi', 'on-bilgilendirme-formu', 'teslimat-kosullari']
const read = file => fs.readFileSync(file, 'utf8')
const dirs = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => entry.name)
// Every URL a group serves: a page.tsx (or route.ts) marks a segment; group folders are transparent.
function urls(dir, prefix = '') {
  const out = []
  if (fs.existsSync(path.join(dir, 'page.tsx'))) out.push(prefix || '/')
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const full = path.join(dir, entry.name)
    const segment = /^\(.*\)$/.test(entry.name) ? '' : '/' + entry.name
    if (fs.existsSync(path.join(full, 'page.tsx'))) out.push((prefix + segment) || '/')
    out.push(...urls(full, prefix + segment))
  }
  return out
}

test('(a) nothing outside the groups carries a page.tsx', () => {
  const root = fs.readdirSync(APP, { withFileTypes: true }).map(entry => entry.name).sort()
  assert.deepEqual(root, [...ROOT_KEEP, ...GROUPS].sort(), 'root holds only the root files, api and the two groups')
  const stray = []
  const walk = dir => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory() && entry.name !== 'api' && !/^\(.*\)$/.test(entry.name)) { const full = path.join(dir, entry.name); if (fs.existsSync(path.join(full, 'page.tsx'))) stray.push(full); walk(full) } }
  walk(APP)
  assert.deepEqual(stray, [])
})

test('(b) the panel group holds exactly the nine panel pages', () => {
  const panel = path.join(APP, '(panel)')
  assert.deepEqual(dirs(panel).sort(), [...PANEL].sort())
  assert.equal(fs.existsSync(path.join(panel, 'page.tsx')), false, 'no / index inside the panel group')
})

test('(c) no URL is served by both groups', () => {
  const publicUrls = urls(path.join(APP, '(public)'))
  const panelUrls = urls(path.join(APP, '(panel)'))
  assert.ok(publicUrls.includes('/'), 'the home page moved into (public)')
  for (const name of PUBLIC) assert.ok(publicUrls.some(url => url === '/' + name || url.startsWith('/' + name + '/')), '(public) serves /' + name)
  for (const name of PANEL) assert.ok(panelUrls.some(url => url === '/' + name || url.startsWith('/' + name + '/')), '(panel) serves /' + name)
  const both = publicUrls.filter(url => panelUrls.includes(url))
  assert.deepEqual(both, [], 'shared URLs ' + JSON.stringify(both))
})

test('(d) loading lives in the groups only; both groups have layout, loading and error', () => {
  assert.equal(fs.existsSync(path.join(APP, 'loading.tsx')), false, 'a root loading.tsx would render above the group layouts without the menu')
  for (const group of GROUPS) {
    for (const file of ['layout.tsx', 'loading.tsx', 'error.tsx']) assert.ok(fs.existsSync(path.join(APP, group, file)), group + '/' + file)
    // P05: (public) keeps the site chrome; (panel) wraps the panel shell only.
    assert.match(read(path.join(APP, group, 'layout.tsx')), group === '(panel)' ? /<PanelShell>\{children\}<\/PanelShell>/ : /<SiteChrome>\{children\}<\/SiteChrome>/, group + ' layout wraps its shell only')
    assert.match(read(path.join(APP, group, 'error.tsx')), /export \{ default \} from '\.\.\/error'/, group + ' error re-exports the root boundary page')
  }
  assert.ok(fs.existsSync(path.join(APP, 'error.tsx')), 'the root error boundary stays')
})

test('(e) not-found draws the site chrome once; the root layout has no Header, Sidebar, MobileTabs or Footer', () => {
  assert.match(read(path.join(APP, 'not-found.tsx')), /<SiteChrome>/)
  assert.equal((read(path.join(APP, 'not-found.tsx')).match(/<SiteChrome>/g) || []).length, 1)
  const layout = read(path.join(APP, 'layout.tsx'))
  assert.doesNotMatch(layout, /Header|Sidebar|MobileTabs|Footer|<main/, 'chrome moved out of the root layout')
  for (const token of ['<ThemeProvider>', 'noise-overlay', '<AuthHost />', '<IntroModal />', '<PushSession />', '<SessionGates>{children}</SessionGates>']) assert.ok(layout.includes(token), 'root layout keeps ' + token)
  assert.ok(layout.indexOf('<ThemeProvider>') < layout.indexOf('noise-overlay') && layout.indexOf('<AuthHost />') < layout.indexOf('<IntroModal />') && layout.indexOf('<IntroModal />') < layout.indexOf('<PushSession />') && layout.indexOf('<PushSession />') < layout.indexOf('<SessionGates>'), 'the host order is unchanged')
  const chrome = read(srcPath('src/components/layout/SiteChrome.tsx'))
  for (const token of ['<Sidebar />', '<Header />', '<MobileTabs />', '<Footer initialYear={new Date().getFullYear()} />',
    'className="lg:pl-16 lg:pb-16 pb-[calc(65px+env(safe-area-inset-bottom))] pt-14 lg:pt-16 min-h-screen flex flex-col"', '<main className="flex-1"><Suspense>{children}</Suspense></main>']) {
    assert.ok(chrome.includes(token), 'SiteChrome keeps ' + token)
  }
  assert.doesNotMatch(chrome, /'use client'/, 'SiteChrome is a server component; the client parts load through ClientChrome')
})

test('(f) robots closes /profilim and /isletmem', () => {
  const robots = read(path.join(APP, 'robots.ts'))
  assert.match(robots, /disallow: \['\/api\/', '\/profilim', '\/isletmem'\]/)
})

// 2026-12-27, like mobile: the cookie policy is a section of the Privacy Policy, the preliminary information form and the
// delivery terms are sections of the distance service contract (Strapi mesafeli-hizmet v1.4, gizlilik-politikasi v1.2). The
// three addresses are permanent redirects: permanentRedirect is next/navigation's 308 (redirect would be a 307). The page
// carries no metadata, revalidate or document, so next build lists nothing of it and the static generator copies nothing.
const REDIRECTS = { 'cerez-politikasi': '/gizlilik', 'on-bilgilendirme-formu': '/mesafeli-satis-sozlesmesi', 'teslimat-kosullari': '/mesafeli-satis-sozlesmesi' }

test('(g) /cerez-politikasi, /on-bilgilendirme-formu and /teslimat-kosullari are permanent redirects (308) to the documents that hold them, like mobile', () => {
  const ts = require('typescript')
  for (const [name, target] of Object.entries(REDIRECTS)) {
    const src = read(path.join(APP, '(public)', name, 'page.tsx')).replace(/\r\n/g, '\n')
    assert.match(src, /import \{ permanentRedirect \} from 'next\/navigation'/, name + ': permanentRedirect (308), not redirect (307)')
    assert.doesNotMatch(src, /metadata|revalidate|LegalDocument|lucide-react|@\/components\/icons|generateMetadata/, name + ': a bare redirect page')
    assert.ok(src.includes("permanentRedirect('" + target + "')"), name + ' -> ' + target)
    const code = ts.transpileModule(src, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText
    const out = {}, calls = []
    new Function('exports', 'require', code)(out, (mod) => (mod === 'next/navigation' ? { permanentRedirect: (url) => { calls.push(url); throw new Error('permanentRedirect ' + url) } } : require(mod)))
    assert.throws(() => out.default(), /permanentRedirect/, name + ': the page redirects instead of rendering')
    assert.deepEqual(calls, [target], name + ' -> ' + target)
    assert.ok(PUBLIC.includes(name), '(public) still serves /' + name)
  }
  for (const name of ['gizlilik', 'mesafeli-satis-sozlesmesi']) assert.ok(PUBLIC.includes(name), '/' + name + ' is served')
})
