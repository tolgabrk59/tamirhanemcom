#!/usr/bin/env node
'use strict'
// Copies the pages `next build` prerendered to .open-next/assets/cdn-cgi/_pages, where only the Worker can read them,
// and writes the list worker.js serves them from (.open-next/static-pages.json).
// Runs after opennextjs-cloudflare build and before deploy, upload or preview (package.json). worker.js imports the
// list, so a deploy that skips this script does not bundle.
// Exits 1 when OpenNext was not built, when no page qualifies, when a legal page (revalidate > 0; the panel copies
// included) shows no text, version or title as built — Strapi down at build makes src/lib/legal.ts return null and
// LegalDocument.tsx draw "yüklenemedi", and that text would now stay until the next deploy — or when its file is missing.
// The one exception (LEGAL_TEXT_MAY_BE_MISSING in static-pages-core.cjs): a legal page whose Strapi document does not
// exist yet and is built with "yüklenemedi" is left to OpenNext with a warning, not listed and not copied.
// Usage: node scripts/gen-static-pages.cjs [<project directory, default: this repo>]
const fs = require('node:fs')
const path = require('node:path')
const core = require('./static-pages-core.cjs')

/** Copies and writes for the project in root; returns the lines that stopped it, or null when it is done. */
function generate(root) {
  const at = (file) => path.join(root, file)
  const exists = (file) => fs.existsSync(at(file))
  const read = (file) => fs.readFileSync(at(file), 'utf8')
  const readJson = (file) => JSON.parse(read(file))
  if (!exists('.open-next/worker.js')) {
    return ['.open-next/worker.js is missing: run opennextjs-cloudflare build first (it also empties .open-next).']
  }
  // A list of an earlier run is gone before anything is decided: a run that stops must leave nothing to deploy.
  fs.rmSync(at(core.LIST_FILE), { force: true })

  const metas = new Map()
  const meta = (route) => {
    if (!metas.has(route)) metas.set(route, exists(core.metaFile(route)) ? readJson(core.metaFile(route)) : null)
    return metas.get(route)
  }
  const manifest = readJson('.next/prerender-manifest.json')
  const plan = core.planPages(manifest, {
    html: (route) => exists(core.htmlFile(route)),
    rsc: (route, entry) => exists(core.rscFile(entry)),
    meta,
  })
  const { pages, skipped, legal } = plan
  const errors = []
  if (!Object.keys(pages).length) {
    errors.push('no prerendered page qualifies: ' + (skipped.length ? skipped.map((s) => s.route + ' (' + s.why + ')').join(', ') : 'prerender-manifest.json has no routes'))
  }
  if (!legal.length) errors.push('no page with revalidate > 0 in prerender-manifest.json: the legal protection would cover nothing')
  if (!legal.some((route) => route.startsWith(core.PANEL_LEGAL_PREFIX))) {
    errors.push('no ' + core.PANEL_LEGAL_PREFIX + '* page in prerender-manifest.json: the panel copies of the legal texts are missing')
  }
  for (const { route, why } of skipped) if (legal.includes(route)) errors.push('legal page ' + route + ': ' + why)
  // A legal page whose Strapi document does not exist yet (LEGAL_TEXT_MAY_BE_MISSING) and is built with the fallback
  // text is left to OpenNext with a warning: not listed, not copied, so it shows the document once Strapi has it.
  const withoutText = []
  for (const route of legal) {
    if (!pages[route] || !core.LEGAL_TEXT_MAY_BE_MISSING.includes(route)) continue
    if (!read(core.htmlFile(route)).includes(core.LEGAL_FALLBACK_TEXT)) continue
    delete pages[route]
    skipped.push({ route, why: 'built with "' + core.LEGAL_FALLBACK_TEXT + '": no Strapi document yet (LEGAL_TEXT_MAY_BE_MISSING)' })
    withoutText.push(route)
    console.error(
      'STATIC PAGES WARNING: legal page ' + route + ' is built with "' + core.LEGAL_FALLBACK_TEXT + '": no Strapi document yet ' +
      '(LEGAL_TEXT_MAY_BE_MISSING in scripts/static-pages-core.cjs). Left to OpenNext, not in the static list and not copied, ' +
      'so it shows the document as soon as Strapi has it.'
    )
  }
  for (const route of legal) {
    if (!pages[route]) continue
    const built = { html: read(core.htmlFile(route)), rsc: read(core.rscFile(manifest.routes[route])) }
    for (const problem of core.checkLegalPage(built)) errors.push('legal page ' + route + ': ' + problem)
  }
  // Whatever the route, the fallback text never leaves the build (a legal page was named above).
  for (const route of Object.keys(pages)) {
    if (!legal.includes(route) && read(core.htmlFile(route)).includes(core.LEGAL_FALLBACK_TEXT)) errors.push(route + ': shows "' + core.LEGAL_FALLBACK_TEXT + '"')
  }
  if (errors.length) return errors

  // Only this directory is removed, and only inside .open-next/assets.
  const outDir = path.resolve(at(core.ASSETS_DIR))
  const assetsRoot = path.resolve(at('.open-next/assets')) + path.sep
  if (!outDir.startsWith(assetsRoot)) return ['refusing to empty ' + outDir + ': not under ' + assetsRoot]
  fs.rmSync(outDir, { recursive: true, force: true })
  for (const [route, page] of Object.entries(pages)) {
    const target = at(core.ASSETS_DIR + page.file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(at(core.htmlFile(route)), target + core.HTML_FILE)
    fs.copyFileSync(at(core.rscFile(manifest.routes[route])), target + core.RSC_FILE)
  }
  fs.writeFileSync(at(core.LIST_FILE), JSON.stringify({ format: core.LIST_FORMAT, pages }) + '\n')
  const left = skipped.map((s) => s.route + ' (' + s.why + ')')
  const checked = legal.length - withoutText.length
  console.log(
    Object.keys(pages).length + ' pages -> ' + core.ASSETS_DIR + ' (' + checked + ' legal checked' +
    (withoutText.length ? ', ' + withoutText.length + ' legal without text left to OpenNext' : '') + '); list ' + core.LIST_FILE +
    (left.length ? '; left to OpenNext: ' + left.join(', ') : '')
  )
  return null
}

if (require.main === module) {
  const errors = generate(path.resolve(process.argv[2] || path.join(__dirname, '..')))
  if (errors) {
    for (const line of errors) console.error('STATIC PAGES NOT GENERATED: ' + line)
    process.exit(1)
  }
}

module.exports = { generate }
