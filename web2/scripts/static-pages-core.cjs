'use strict'
// The shortcut that answers a prerendered page without starting the Next server.
// Shared by scripts/gen-static-pages.cjs (build time), worker.js (the Cloudflare Worker entry) and
// scripts/static-pages.test.cjs. Pure functions: no file system, no Workers API.
//
// Why: the Workers free plan allows 10 ms of CPU per request, and the OpenNext handler starts the 15 MB Next server
// for every request, also for the ~100 pages `next build` prerendered (exceededCpu 1102 in production). A page a
// visitor opens with a plain GET or HEAD is answered from the prerendered file (2–4 ms); every other request goes
// to OpenNext unchanged.

/** Where the generator puts the pages, inside the assets directory, as a URL path. Cloudflare reserves /cdn-cgi/*:
 *  the files are read through the ASSETS binding only and never served to a visitor. */
const ASSETS_PREFIX = '/cdn-cgi/_pages'
/** The same place as a directory of the project. */
const ASSETS_DIR = '.open-next/assets' + ASSETS_PREFIX
/** The extensions there: .html would be redirected by the asset server's "pretty path" rule, .rsc means nothing to it. */
const HTML_FILE = '.page'
const RSC_FILE = '.flight'
/** The list the generator writes and worker.js imports: a missing list fails the wrangler bundle, so a deploy that
 *  skips the generator (opennextjs-cloudflare build empties .open-next first) does not ship. */
const LIST_FILE = '.open-next/static-pages.json'
const LIST_FORMAT = 1

/** Next's setVaryHeader (next/dist/server/base-server.js), lower case. */
const VARY = 'rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch'
const HTML_TYPE = 'text/html; charset=utf-8'
const RSC_TYPE = 'text/x-component; charset=utf-8'
/** Asked again on every view (the ETag makes a repeat a 304): no browser or shared cache keeps a stale HTML. */
const CACHE_CONTROL = 'public, max-age=0, must-revalidate'
/** Marks the answer in the devtools and in the preview check. */
const MARKER_HEADER = 'x-static-page'
/** The headers of a page's .meta that the browser's Next router reads (client/components/app-router-headers.js).
 *  Anything else, the cache tags first, stays inside the build. */
const CLIENT_HEADERS = ['x-nextjs-stale-time', 'x-nextjs-prerender']

/** A page of prerender-manifest.json with revalidate > 0 now serves the text of the build until the next deploy.
 *  Today those are the legal documents only, so each is checked as a legal text; PANEL_LEGAL_PREFIX is the panel
 *  copy of them (profilim/yasal/[slug]). */
const PANEL_LEGAL_PREFIX = '/profilim/yasal/'
/** LegalDocument.tsx draws this text when Strapi gave nothing at build time (src/lib/legal.ts returns null then);
 *  such a page must never be published. */
const LEGAL_FALLBACK_TEXT = 'Bu belge şu anda yüklenemedi'
/** Visible characters a legal text needs at least (the shortest real one, ETK, has 2 677). */
const LEGAL_MIN_CHARS = 500
/** The legal pages whose Strapi document does not exist yet. While such a page is built with LEGAL_FALLBACK_TEXT
 *  the generator leaves it to OpenNext with a warning instead of stopping the deploy: not listed, not copied, so the page
 *  shows the document as soon as Strapi has it. Once a text is built, the page is checked and served like any other; every
 *  legal page outside this list (the panel copies included) still stops the build when its text is missing.
 *  Empty since 2026-12-27: /cerez-politikasi, /on-bilgilendirme-formu and /teslimat-kosullari are permanent redirects to
 *  /gizlilik and /mesafeli-satis-sozlesmesi (as on mobile) and are no longer built. Name a route here only while it has no
 *  document yet. */
const LEGAL_TEXT_MAY_BE_MISSING = []

/** The .html of a route under .next/server/app: '/' is index.html; a route group such as (panel) is not in the path. */
const htmlFile = (route) => '.next/server/app' + (route === '/' ? '/index' : route) + '.html'
/** The .meta beside it, when next build wrote one. */
const metaFile = (route) => '.next/server/app' + (route === '/' ? '/index' : route) + '.meta'
/** The .rsc of a route: the manifest's own dataRoute. */
const rscFile = (entry) => '.next/server/app' + entry.dataRoute
/** A page's name inside ASSETS_PREFIX ('/' is /index). */
const pageFile = (route) => (route === '/' ? '/index' : route)

/**
 * What the generator does with each route of prerender-manifest.json.
 * io.html(route, entry) and io.rsc(route, entry): does the file exist; io.meta(route, entry): the parsed .meta, or null.
 * Returns { pages: { route: { file, headers } }, skipped: [{ route, why }], legal: [route] }.
 */
function planPages(manifest, io) {
  const routes = (manifest && manifest.routes) || {}
  const pages = {}
  const skipped = []
  const legal = []
  for (const route of Object.keys(routes).sort()) {
    const entry = routes[route]
    if (typeof entry.initialRevalidateSeconds === 'number') legal.push(route)
    const meta = io.meta(route, entry)
    const why = skipReason(route, entry, meta, io)
    if (why) {
      skipped.push({ route, why })
      continue
    }
    pages[route] = { file: pageFile(route), headers: pickClientHeaders(meta) }
  }
  return { pages, skipped, legal }
}

/** Why a route is left to OpenNext, or null. */
function skipReason(route, entry, meta, io) {
  if (route === '/_not-found') return 'the not-found page'
  if (!entry.dataRoute) return 'no data route (a route handler, not a page)'
  if (entry.initialStatus != null && entry.initialStatus !== 200) return 'status ' + entry.initialStatus
  if (meta && meta.status != null && meta.status !== 200) return 'status ' + meta.status
  if (!io.html(route, entry)) return 'no ' + htmlFile(route)
  if (!io.rsc(route, entry)) return 'no ' + rscFile(entry)
  return null
}

/** Only the headers the browser's router reads, each with a string value; cache tags never leave. */
function pickClientHeaders(meta) {
  const out = {}
  const headers = (meta && meta.headers) || {}
  for (const name of CLIENT_HEADERS) {
    if (typeof headers[name] === 'string') out[name] = headers[name]
  }
  return out
}

/** The text of a page: scripts, styles, comments and tags dropped, the common entities decoded, whitespace folded. */
function stripHtml(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * What is wrong with a legal page's .html and .rsc as built: [] when the text, its version and its title are there.
 * The page is read the way LegalDocument.tsx draws it: one h1, the "Sürüm" line, the article with class legal-md.
 */
function checkLegalPage({ html, rsc }) {
  // The fallback page has no article, title or version either: one line says it.
  if (html.includes(LEGAL_FALLBACK_TEXT)) return ['Strapi gave no text at build (the page shows "' + LEGAL_FALLBACK_TEXT + '")']
  const problems = []
  const article = /<article[^>]*\blegal-md\b[^>]*>([\s\S]*?)<\/article>/.exec(html)
  if (!article) problems.push('no legal-md article')
  else {
    const chars = stripHtml(article[1]).length
    if (chars < LEGAL_MIN_CHARS) problems.push('legal text too short (' + chars + ' chars, ' + LEGAL_MIN_CHARS + ' needed)')
  }
  const title = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)
  if (!title || !stripHtml(title[1])) problems.push('no title')
  if (!/Sürüm\s+([^\s·]+)/.test(stripHtml(html))) problems.push('no "Sürüm" line')
  if (!rsc.includes('legal-md')) problems.push('the RSC payload carries no legal-md article')
  return problems
}

/**
 * The answer to a plain GET or HEAD of a listed page, or null when the request must go to OpenNext: another method,
 * a server action (next-action), a segment prefetch, preview mode (__prerender_bypass), a path that is not listed as
 * written (a trailing slash, /index, a prototype name), or a file the assets did not give. RSC: 1 answers the .flight.
 * fetchFile(assetPath) returns the ASSETS response.
 */
async function serveStaticPage(request, pages, fetchFile) {
  const headers = request.headers
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  if (headers.has('next-action') || headers.has('next-router-segment-prefetch')) return null
  if (hasCookie(headers.get('cookie'), '__prerender_bypass')) return null
  const pathname = new URL(request.url).pathname
  const page = Object.hasOwn(pages, pathname) ? pages[pathname] : null
  if (!page) return null
  const rsc = headers.get('rsc') === '1'
  const file = await fetchFile(ASSETS_PREFIX + page.file + (rsc ? RSC_FILE : HTML_FILE))
  if (!file.ok) {
    await discard(file)
    return null
  }
  const out = new Headers()
  out.set('content-type', rsc ? RSC_TYPE : HTML_TYPE)
  out.set('vary', VARY)
  out.set('cache-control', CACHE_CONTROL)
  out.set(MARKER_HEADER, '1')
  for (const [name, value] of Object.entries(page.headers || {})) out.set(name, value)
  const etag = file.headers.get('etag')
  if (etag) out.set('etag', etag)
  if (etag && matchesEtag(headers.get('if-none-match'), etag)) {
    await discard(file)
    return new Response(null, { status: 304, headers: out })
  }
  if (request.method === 'HEAD') await discard(file)
  return new Response(request.method === 'HEAD' ? null : file.body, { status: 200, headers: out })
}

/**
 * The Worker's fetch handler. worker.js passes the list's pages, the ASSETS read (file(assetPath, request, env)) and
 * the lazy OpenNext import (openNext()). OpenNext, the expensive part, is loaded for a request only when the static
 * answer does not cover it, and then gets request, env and ctx as they came.
 */
function createHandler(pages, { file, openNext }) {
  return {
    async fetch(request, env, ctx) {
      const answer = await serveStaticPage(request, pages, (assetPath) => file(assetPath, request, env))
      if (answer) return answer
      return (await openNext()).fetch(request, env, ctx)
    },
  }
}

async function discard(response) {
  try {
    await response.body?.cancel()
  } catch {
    // Already closed or unreadable: nothing to release.
  }
}

/** Whether the cookie header carries a cookie of that name, whatever its value. */
function hasCookie(header, name) {
  return !!header && new RegExp('(?:^|;)\\s*' + name + '=').test(header)
}

/** RFC 9110 If-None-Match against one ETag: * , or a listed tag equal to it (weak or strong). */
function matchesEtag(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false
  const bare = (tag) => tag.trim().replace(/^W\//, '')
  return ifNoneMatch.trim() === '*' || ifNoneMatch.split(',').some((tag) => bare(tag) === bare(etag))
}

module.exports = {
  ASSETS_PREFIX,
  ASSETS_DIR,
  HTML_FILE,
  RSC_FILE,
  LIST_FILE,
  LIST_FORMAT,
  VARY,
  HTML_TYPE,
  RSC_TYPE,
  CACHE_CONTROL,
  MARKER_HEADER,
  CLIENT_HEADERS,
  PANEL_LEGAL_PREFIX,
  LEGAL_FALLBACK_TEXT,
  LEGAL_MIN_CHARS,
  LEGAL_TEXT_MAY_BE_MISSING,
  htmlFile,
  metaFile,
  rscFile,
  pageFile,
  planPages,
  pickClientHeaders,
  stripHtml,
  checkLegalPage,
  serveStaticPage,
  createHandler,
}
