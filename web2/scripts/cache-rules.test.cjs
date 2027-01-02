'use strict'
// Cache rules for /api/categories and cachedFetch: an empty list is never cached (Redis or CDN), an empty cached
// entry is ignored, and work that must outlive the response goes through next/server after(). Run: node --test scripts/cache-rules.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { srcPath } = require('./_paths.cjs')

function load(file, mocks = {}, globals = {}) {
  const out = {}
  const code = ts.transpileModule(fs.readFileSync(srcPath(file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function('exports', 'require', ...Object.keys(globals), code)(out, name => mocks[name] ?? require(name), ...Object.values(globals))
  return out
}
const settle = () => new Promise(resolve => setImmediate(resolve))
const nonEmpty = data => Array.isArray(data) && data.length > 0
const CATEGORIES = [{ id: 1, name: 'Dış Yıkama' }]
const entry = (data, ageSeconds = 0) => ({ data, ts: Date.now() - ageSeconds * 1000 })

// Redis double: a Map with a log. `after` stands in for next/server after(); `throwing` mimics a call outside a request.
function harness({ store = new Map(), after, throwing = false } = {}) {
  const log = []
  const redis = {
    async get(key) { log.push(['get', key]); return store.has(key) ? JSON.parse(JSON.stringify(store.get(key))) : null },
    async set(key, value, options) { log.push(['set', key, JSON.parse(JSON.stringify(value)), options]); store.set(key, value) },
  }
  const handed = []
  const cache = load('src/lib/cache/cache-manager.ts', {
    './redis': { getRedis: () => redis },
    'next/server': { after: task => { handed.push(task); if (throwing) throw new Error('`after` was called outside a request scope.'); after?.(task) } },
  })
  const { CACHE_KEYS, buildKey } = load('src/lib/cache/keys.ts')
  const categories = { ...CACHE_KEYS.categories, isValid: nonEmpty }
  return { log, store, handed, cache, CACHE_KEYS, buildKey, categories }
}

test('an empty answer is never written to Redis', async () => {
  const { cache, categories, log } = harness()
  assert.deepEqual(await cache.cachedFetch('categories', async () => [], categories), [])
  assert.equal(log.filter(([op]) => op === 'set').length, 0)
})

test('an empty list already in Redis is ignored: the source is read and its answer replaces the entry', async () => {
  const { cache, categories, log, store } = harness({ store: new Map([['categories', entry([])]]) })
  assert.deepEqual(await cache.cachedFetch('categories', async () => CATEGORIES, categories), CATEGORIES)
  assert.deepEqual(log.map(([op]) => op), ['get', 'set'])
  assert.deepEqual(store.get('categories').data, CATEGORIES)
})

test('a fresh valid entry is served from Redis without asking the source', async () => {
  const { cache, categories, log } = harness({ store: new Map([['categories', entry(CATEGORIES)]]) })
  let asked = 0
  assert.deepEqual(await cache.cachedFetch('categories', async () => { asked++; return [] }, categories), CATEGORIES)
  assert.equal(asked, 0)
  assert.deepEqual(log.map(([op]) => op), ['get'])
})

test('a stale entry is served and refreshed in the background, through after(); an empty refresh is not written', async () => {
  let answer = CATEGORIES
  const { cache, categories, handed, log, store } = harness({ store: new Map([['categories', entry(CATEGORIES, 2000)]]) })
  let refreshed = 0
  const fetcher = async () => { refreshed++; return answer }
  assert.deepEqual(await cache.cachedFetch('categories', fetcher, categories), CATEGORIES)
  assert.equal(refreshed, 1)
  assert.equal(handed.length, 1, 'the refresh is handed to after()')
  await handed[0]
  await settle()
  assert.equal(log.filter(([op]) => op === 'set').length, 1, 'the valid refresh replaced the entry')
  assert.deepEqual(store.get('categories').data, CATEGORIES)

  handed.length = 0
  log.length = 0
  store.set('categories', entry(CATEGORIES, 2000))
  answer = []
  assert.deepEqual(await cache.cachedFetch('categories', fetcher, categories), CATEGORIES)
  await Promise.all(handed)
  await settle()
  assert.equal(log.filter(([op]) => op === 'set').length, 0, 'an empty refresh leaves the old entry alone')
})

test('the write after a cache miss is handed to after() and still happens when after() throws (no request scope)', async () => {
  for (const throwing of [false, true]) {
    const { cache, categories, handed, log, store } = harness({ throwing })
    assert.deepEqual(await cache.cachedFetch('categories', async () => CATEGORIES, categories), CATEGORIES)
    assert.equal(handed.length, 1)
    await handed[0]
    await settle()
    assert.deepEqual(log.map(([op]) => op), ['get', 'set'])
    assert.deepEqual(store.get('categories').data, CATEGORIES)
    assert.deepEqual(log[1][3], { ex: categories.stale })
  }
})

test("without isValid (services/search) an empty list is still cached: that route's contract is unchanged", async () => {
  const { cache, CACHE_KEYS, log, store } = harness()
  assert.deepEqual(await cache.cachedFetch('services:all', async () => [], CACHE_KEYS.services), [])
  assert.deepEqual(log.map(([op]) => op), ['get', 'set'])
  assert.deepEqual(store.get('services:all').data, [])
  assert.equal(CACHE_KEYS.services.isValid, undefined)
  assert.equal(CACHE_KEYS.categories.isValid, undefined, 'the shared config stays plain; the route adds its rule')
})

// /api/categories on the real cache-manager, with a Strapi double.
async function categoriesRoute({ store, data }) {
  const cacheHarness = harness({ store })
  const calls = []
  const route = load('src/app/api/categories/route.ts', {
    'next/server': { NextResponse: Response },
    '@/lib/cache/cache-manager': cacheHarness.cache,
    '@/lib/cache/keys': { CACHE_KEYS: cacheHarness.CACHE_KEYS, buildKey: cacheHarness.buildKey },
  }, {
    fetch: async (url, init) => { calls.push({ url, ...init }); return { ok: true, json: async () => ({ data }) } },
  })
  const response = await route.GET()
  return { response, body: await response.json(), calls, ...cacheHarness }
}

test('/api/categories: an empty Strapi answer is not cached in Redis and leaves with Cache-Control: no-store', async () => {
  const { response, body, calls, log } = await categoriesRoute({ data: [] })
  assert.equal(response.status, 200)
  assert.deepEqual(body, { success: true, data: [] })
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(log.filter(([op]) => op === 'set').length, 0)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].cache, 'no-store')
})

test('/api/categories: a real list is cached in Redis and keeps the public CDN headers', async () => {
  const strapi = [{ id: 1, name: 'Oto Yıkama', attributes: { name: 'Oto Yıkama', services: { data: [{ id: 5 }] } } }]
  const { response, body, log, handed } = await categoriesRoute({ data: strapi })
  assert.equal(response.headers.get('Cache-Control'), 'public, s-maxage=1800, stale-while-revalidate=3600')
  assert.deepEqual(body.data.map(category => category.id), [1])
  assert.equal(log.filter(([op]) => op === 'set').length, 1)
  assert.equal(handed.length, 1, 'the write is handed to after()')
})

test('/api/categories: an empty list left in Redis by an older build is not served', async () => {
  const strapi = [{ id: 1, name: 'Oto Yıkama' }]
  const { response, body, calls } = await categoriesRoute({ store: new Map([['categories', entry([])]]), data: strapi })
  assert.equal(calls.length, 1, 'the source was asked')
  assert.equal(body.data.length, 1)
  assert.equal(response.headers.get('Cache-Control'), 'public, s-maxage=1800, stale-while-revalidate=3600')
})
