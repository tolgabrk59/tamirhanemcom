// Cloudflare Worker entry (wrangler.jsonc "main").
// A page that `next build` prerendered is answered from .open-next/assets/cdn-cgi/_pages for a plain GET or HEAD
// (scripts/gen-static-pages.cjs copies them there after opennextjs-cloudflare build): 2–4 ms of CPU instead of the
// ~38 ms the Next server costs on the 10 ms free plan. Every other request — a server action, a segment prefetch,
// preview mode, another method, a path not listed as written, a file that cannot be read — goes to the OpenNext
// handler, which is imported only then. The rules and the headers: scripts/static-pages-core.cjs.
// .open-next/worker.js also exports Durable Object classes (DOQueueHandler, DOShardedTagCache, BucketCachePurge);
// wrangler.jsonc binds none of them, so they are not re-exported here: a static re-export would load OpenNext on
// every request again. Add `export { ... } from './.open-next/worker.js'` when a durable_objects binding needs one.
import list from './.open-next/static-pages.json'
import { createHandler } from './scripts/static-pages-core.cjs'

export default createHandler(list.pages, {
  file: (assetPath, request, env) => env.ASSETS.fetch(new URL(assetPath, request.url), { method: 'GET', redirect: 'manual' }),
  openNext: () => import('./.open-next/worker.js').then((module) => module.default),
})
