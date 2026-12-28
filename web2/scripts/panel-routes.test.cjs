'use strict'
// P18: mobile screen -> web route parity. Run: node --test scripts/panel-routes.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { srcFile } = require('./_paths.cjs')
const { mobileScreens, webOnlyRoutes, MOBILE_INVENTORY_DATE } = require('../src/lib/panelRoutes.ts')
const { panelTabs } = require('./_render.cjs').createRenderer({ stubs: { '@/components/icons': require('./_icons.cjs') } }).load(srcFile('src/lib/panelTabs.ts'))

// Old addresses stay out of src: two older guards (business-routes, panel-subroutes) scan it for them.
// Each row's proof is checked below against the routing code that really redirects.
const legacyRedirects = [
  { from: '/profilim/odeme', to: '/profilim/odeme/gecmis', file: 'src/app/profilim/(hesap)/odeme/page.tsx', proof: "redirect('/profilim/odeme/gecmis')" },
  { from: '/profilim/engellenenler', to: '/profilim/gizlilik', file: 'src/app/profilim/(hesap)/engellenenler/page.tsx', proof: "redirect('/profilim/gizlilik')" },
  { from: '/profilim#yasal', to: '/profilim/yasal', file: 'src/app/profilim/page.tsx', proof: "window.location.replace('/profilim/yasal')" },
  { from: '/profilim/randevular#gecmis', to: '/profilim/randevular/gecmis', file: 'src/app/profilim/randevular/page.tsx', proof: "router.replace('/profilim/randevular/gecmis'" },
  { from: '/firsatlar#tum-indirimler', to: '/firsatlar/indirimler', file: 'src/app/firsatlar/page.tsx', proof: "router.replace('/firsatlar/indirimler')" },
  { from: '/isletmem?bolum=kazanc', to: '/isletmem/kazanc', file: 'src/app/isletmem/page.tsx', proof: "section === 'kazanc' ? '/isletmem/kazanc'" },
  { from: '/isletmem?bolum=panel', to: '/isletmem', file: 'src/app/isletmem/page.tsx', proof: "section !== 'ayarlar' ? '/isletmem'" },
  { from: '/isletmem?bolum=ayarlar#bilgiler', to: '/isletmem/servis-bilgileri', file: 'src/app/isletmem/page.tsx', proof: 'bilgiler: \'servis-bilgileri\'' },
  { from: '/isletmem?bolum=ayarlar#fiyatlar', to: '/isletmem/fiyatlar', file: 'src/app/isletmem/page.tsx', proof: 'fiyatlar: \'fiyatlar\'' },
  { from: '/isletmem?bolum=ayarlar#imkanlar', to: '/isletmem/imkanlar', file: 'src/app/isletmem/page.tsx', proof: 'imkanlar: \'imkanlar\'' },
  { from: '/isletmem?bolum=ayarlar#saatler', to: '/isletmem/calisma-saatleri', file: 'src/app/isletmem/page.tsx', proof: 'saatler: \'calisma-saatleri\'' },
  { from: '/isletmem?bolum=ayarlar#kapali', to: '/isletmem/kapali-saatler', file: 'src/app/isletmem/page.tsx', proof: 'kapali: \'kapali-saatler\'' },
  { from: '/isletmem?bolum=ayarlar#personel', to: '/isletmem/personel', file: 'src/app/isletmem/page.tsx', proof: 'personel: \'personel\'' },
  { from: '/isletmem?bolum=ayarlar#indirimler', to: '/isletmem/indirimler', file: 'src/app/isletmem/page.tsx', proof: 'indirimler: \'indirimler\'' },
  { from: '/isletmem?bolum=ayarlar#yorumlar', to: '/isletmem/yorumlar', file: 'src/app/isletmem/page.tsx', proof: 'yorumlar: \'yorumlar\'' },
  { from: '/isletmem?bolum=ayarlar', to: '/profilim', file: 'src/app/isletmem/page.tsx', proof: ": '/profilim'" },]

const APP = path.resolve(process.cwd(), 'src', 'app')
const routeGroups = /^\(.*\)$/

function pageInfos(dir, prefix = '') {
  const urls = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const full = path.join(dir, entry.name)
    const segment = routeGroups.test(entry.name) ? '' : '/' + entry.name
    const page = path.join(full, 'page.tsx')
    if (fs.existsSync(page)) urls.push({ route: prefix + segment, file: page })
    urls.push(...pageInfos(full, prefix + segment))
  }
  return urls
}

const cleanRoute = route => route.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
const mobileRoutes = mobileScreens.flatMap(screen => screen.routes.map(cleanRoute))
const coveredRoutes = new Set([...mobileRoutes, ...webOnlyRoutes.map(item => cleanRoute(item.route))])
const panelPages = pageInfos(path.join(APP, '(panel)'))
const redirectOnly = page => {
  const source = fs.readFileSync(page.file, 'utf8')
  const match = source.match(/^\s*import\s*\{\s*(?:redirect|permanentRedirect)\s*\}\s*from 'next\/navigation'\s*(?:\/\/[^\n]*\s*)*export default function [A-Za-z0-9_$]+\(\)\s*\{\s*(?:redirect|permanentRedirect)\(\s*['"]([^'"]+)['"]\s*\)\s*\}\s*$/)
  return match ? { target: match[1] } : null
}
const redirectPages = panelPages
  .map(page => ({ ...page, redirectTarget: redirectOnly(page) }))
  .filter(page => page.redirectTarget)
const redirectRoutes = new Set(redirectPages.map(page => cleanRoute(page.route)))
const panelRoutes = panelPages.filter(page => !redirectOnly(page)).map(page => cleanRoute(page.route))
const allAppPages = pageInfos(APP)

test('inventory is dated and complete', () => {
  assert.match(MOBILE_INVENTORY_DATE, /^\d{4}-\d{2}-\d{2}$/)
  const ids = mobileScreens.map(screen => screen.id)
  assert.equal(ids.length, new Set(ids).size)
  assert.deepEqual(ids, Array.from({ length: 55 }, (_, index) => 'E' + String(index + 1).padStart(2, '0')))
})

test('every table route has a page', () => {
  const pages = new Set(allAppPages.map(page => cleanRoute(page.route)))
  const missing = [...coveredRoutes].filter(route => !pages.has(route)).sort()
  assert.deepEqual(missing, [], 'missing pages: ' + missing.join(', '))
})

test('every panel page is mapped or explicitly web-only', () => {
  const orphan = panelRoutes.filter(route => !coveredRoutes.has(route)).sort()
  assert.deepEqual(orphan, [], 'unmapped panel routes: ' + orphan.join(', '))
})

test('redirect-only pages are legacy redirects, not screens', () => {
  assert.ok(redirectPages.length, 'the redirect-only page discovery must not go empty')
  for (const route of [...mobileRoutes, ...webOnlyRoutes.map(item => cleanRoute(item.route))])
    assert.ok(!redirectRoutes.has(route), route + ' is only a redirect and cannot be a screen route')
  const missing = redirectPages.filter(page => {
    const redirect = legacyRedirects.find(item => cleanRoute(item.from) === cleanRoute(page.route))
    return !redirect || cleanRoute(redirect.to) !== cleanRoute(page.redirectTarget.target)
  })
  assert.deepEqual(missing.map(page => page.route), [], 'redirect-only pages missing from legacyRedirects')
})

test('lists do not overlap and deliberate gaps have decisions', () => {
  const mobile = new Set(mobileRoutes)
  const duplicated = webOnlyRoutes.filter(item => mobile.has(cleanRoute(item.route)))
  assert.deepEqual(duplicated.map(item => item.route), [])
  for (const screen of mobileScreens) {
    if (screen.state === 'route') assert.ok(screen.routes.length, screen.id + ' needs a route')
    if (screen.state === 'not-moved') {
      assert.deepEqual(screen.routes, [], screen.id + ' marked not moved but has a route')
      assert.ok(screen.reason, screen.id + ' needs a reason')
      assert.ok(screen.decision, screen.id + ' needs a decision')
    }
    if (screen.state === 'component') assert.ok(screen.reason, screen.id + ' needs an adaptation reason')
  }
  for (const item of webOnlyRoutes) assert.ok(item.reason, item.route + ' needs a reason')
})

test('profile menu, legal links and bottom bar point to real routes', () => {
  const source = fs.readFileSync(srcFile('src/lib/profileMenu.ts'), 'utf8')
  const legalHref = '/profilim/yasal'
  const hrefs = [...source.matchAll(/href: (?:'([^']+)'|LEGAL_HREF)/g)]
    .map(([, href]) => href || legalHref)
    .filter(href => !href.startsWith('http') && !href.startsWith('tel:') && !href.startsWith('mailto:'))
  assert.ok(hrefs.length >= 25, 'profile menu href extraction should not go empty')
  const pages = new Set(allAppPages.map(page => cleanRoute(page.route)))
  const broken = [...new Set(hrefs)].filter(href => !pages.has(cleanRoute(href)))
  assert.deepEqual(broken, [], 'broken internal menu links: ' + broken.join(', '))

  const tabUrls = [...new Set([...panelTabs('guest'), ...panelTabs('customer'), ...panelTabs('owner')].map(tab => tab.url))]
  const brokenTabs = tabUrls.filter(url => !pages.has(cleanRoute(url)))
  assert.deepEqual(brokenTabs, [], 'broken tab links: ' + brokenTabs.join(', '))
})

test('query bolum is retired from runtime code', () => {
  const broken = []
  const scan = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) { scan(full); continue }
      if (!/\.(?:ts|tsx|js|css)$/.test(entry.name)) continue
      const relative = path.relative(process.cwd(), full).replace(/\\/g, '/')
      if (/[?&]bolum=/.test(fs.readFileSync(full, 'utf8'))) broken.push(relative)
    }
  }
  scan(path.join(process.cwd(), 'src'))
  assert.deepEqual(broken.sort(), [])
})

test('legacy redirects exist in the real routing code', () => {
  const byFile = new Map()
  for (const redirect of legacyRedirects) {
    assert.match(redirect.from, /^[/?#]/)
    const pages = new Set(allAppPages.map(page => cleanRoute(page.route)))
    assert.ok(pages.has(cleanRoute(redirect.to)), 'redirect target has no page: ' + redirect.to)
    const routePage = redirectPages.find(page => cleanRoute(page.route) === cleanRoute(redirect.from))
    const source = routePage ? routePage.file : srcFile(redirect.file)
    if (!byFile.has(source)) byFile.set(source, fs.readFileSync(source, 'utf8'))
    assert.ok(byFile.get(source).includes(redirect.proof), redirect.from + ' proof is stale: ' + redirect.proof)
  }
})
