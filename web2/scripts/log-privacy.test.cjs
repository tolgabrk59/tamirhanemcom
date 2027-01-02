// Server logs carry no personal data, secrets or raw upstream bodies: only constants, statuses, counts, ids and error names.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { createRenderer } = require('./_render.cjs')
const { appPath } = require('./_paths.cjs')

// What a log may print besides constants. A new value has to be harmless before it is added here.
const SAFE = [
  /^(e|err|error|\w+Error)\.name$/, /^\w+\.status(Text)?$/, /^status$/, /^(\w+\.)*(trim\(\)\.)?(length|count)$/, /^(\w+\.)?(id|userId|messageId|chatId)$/,
  /^(brand|model|year|season|brandUpper|modelUpper|yearNum|seasonType|ageInDays|resource|key|prefix)$/, /^formatTL\(prices\.avgPrice\)$/,
  /^(specificUrls|baseUrls|results|baseResults)\[bestIdx\](\.length)?$/, /^Object\.keys\(userData\)$/, /^smsResult\.error$/,
]
function unsafe(node) {
  if (ts.isParenthesizedExpression(node)) return unsafe(node.expression)
  if (ts.isConditionalExpression(node)) return [...unsafe(node.whenTrue), ...unsafe(node.whenFalse)]
  if (ts.isBinaryExpression(node)) return [...unsafe(node.left), ...unsafe(node.right)]
  if (ts.isTemplateExpression(node)) return node.templateSpans.flatMap(span => unsafe(span.expression))
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return []
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) return []
  const text = node.getText().replace(/\?\./g, '.')
  return SAFE.some(rule => rule.test(text)) ? [] : [text]
}
function scan(name, source) {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true), found = []
  const visit = node => {
    if (ts.isCallExpression(node) && /^console\b/.test(node.expression.getText()))
      for (const text of node.arguments.flatMap(unsafe)) found.push(name + ':' + (file.getLineAndCharacterOfPosition(node.getStart()).line + 1) + ' ' + text)
    // console.error handed over as a function would print whatever it is given.
    if (ts.isIdentifier(node) && node.text === 'console' && !(ts.isPropertyAccessExpression(node.parent) && ts.isCallExpression(node.parent.parent) && node.parent.parent.expression === node.parent)) found.push(name + ' console reference')
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [path.join(dir, entry.name)] : [])

test('no console call under src/app/api and src/lib prints a value outside the safe list', () => {
  for (const bad of ["phone || 'YOK'", 'error', 'error.message', 'errText.substring(0, 200)', 'JSON.stringify(result)', '`x ${plaka}`', "'a' + token", '{ input: phone }', 'body'])
    assert.equal(scan('x.ts', `console.log('x', ${bad})`).length, 1, bad)
  for (const bad of ['run().catch(console.error)', 'const log = console.log']) assert.equal(scan('x.ts', bad).length, 1, bad)
  assert.deepEqual(scan('x.ts', "console.log('x', phone ? 'VAR' : 'YOK', !!phone, res.status, error instanceof Error ? error.name : 'Hata')"), [])
  const files = [...walk('src/app/api'), ...walk('src/lib')]
  assert.ok(files.length > 50)
  assert.deepEqual(files.flatMap(file => scan(file, fs.readFileSync(file, 'utf8'))), [])
})

const SECRETS = /5551112233|34ABC123|34 ABC 123|Gizli|ham-govde|fixture/
function load(file, fetch, stubs = {}) {
  const lines = [], log = (...args) => lines.push(args.map(arg => arg instanceof Error ? arg.stack : typeof arg === 'string' ? arg : JSON.stringify(arg)).join(' '))
  const route = createRenderer({
    stubs: { 'next/server': { NextResponse: Response }, ...stubs },
    globals: { fetch, console: { log, warn: log, error: log }, process: { env: { STRAPI_API_URL: 'https://mock.invalid/api', STRAPI_API_TOKEN: 'token-fixture' } } },
  }).load(appPath(file))
  return { route, lines }
}

test('park-mesaj/send logs neither the plate, the phone, the message nor an upstream text', async () => {
  const user = populated => ({ data: { id: 9, attributes: populated ? { phone: '5551112233' } : {} } })
  const vehicles = populated => async url => {
    url = String(url)
    if (url.includes('/vehicles')) return Response.json({ data: [{ attributes: { plate: '34 ABC 123', user: user(populated) } }] })
    if (url.includes('/users-customers/')) return Response.json({ data: { attributes: { phone: '5551112233' } } })
    return Response.json({ data: [] })
  }
  const cases = [vehicles(true), vehicles(false), async () => Response.json({ data: [] }), async () => { throw Error('ham-govde 5551112233') }, async () => new Response('ham-govde')]
  const seen = []
  for (const fetch of cases) {
    const { route, lines } = load('api/park-mesaj/send/route.ts', fetch, { '@/lib/netgsm': { sendSMS: async () => ({ success: false, error: 'ham-govde', message: 'ham-govde' }) } })
    const response = await route.POST(new Request('https://web.invalid/', { method: 'POST', body: JSON.stringify({ plaka: '34 abc 123', message: 'Gizli mesaj' }) }))
    seen.push(response.status)
    assert.ok(lines.length > 0)
    assert.doesNotMatch(lines.join('\n'), SECRETS)
  }
  assert.deepEqual(seen, [200, 200, 404, 404, 404])
})

test('check-phone logs neither the phone nor the name; open route, no server key, yes/no only', async () => {
  const asked = []
  const record = init => async (url, init) => { asked.push([String(url), new Headers(init?.headers).get('Authorization')]); return init(url, init) }
  const cases = [record(async () => Response.json({ available: false, reason: 'Bu telefon numarası kayıtlı' })),
    record(async () => Response.json({ available: true })), record(async () => { throw Error('ham-govde 5551112233') })]
  for (const fetch of cases) {
    const { route, lines } = load('api/user/check-phone/route.ts', fetch, { '@/lib/rate-limit': { rateLimit: async () => null } })
    const request = new Request('https://web.invalid/?phone=5551112233')
    Object.defineProperty(request, 'nextUrl', { value: new URL(request.url) })
    const response = await route.GET(request)
    assert.ok([200, 502].includes(response.status))
    const body = await response.json()
    assert.equal(body.success, response.status === 200)
    assert.deepEqual(Object.keys(body).sort(), response.status === 200 ? (body.exists ? ['available', 'exists', 'reason', 'success'] : ['available', 'exists', 'success']) : ['error', 'success'], 'no user, no vehicles, no name')
    assert.ok(lines.length > 0)
    assert.doesNotMatch(lines.join('\n'), SECRETS)
  }
  for (const [url, auth] of asked) {
    assert.match(url, /^https:\/\/mock\.invalid\/api\/auth\/check-phone\?value=5551112233$/, 'the anonymous Strapi endpoint, with the normalized number')
    assert.equal(auth, null, 'no server key on an open route')
  }
  const { route } = load('api/user/check-phone/route.ts', async () => { throw Error('must not be asked') }, { '@/lib/rate-limit': { rateLimit: async () => null } })
  for (const query of ['', '?phone=abc', '?phone=12345']) {
    const request = new Request('https://web.invalid/' + query)
    Object.defineProperty(request, 'nextUrl', { value: new URL(request.url) })
    assert.equal((await route.GET(request)).status, 400, query)
  }
  assert.doesNotMatch(fs.readFileSync(appPath('api/user/check-phone/route.ts'), 'utf8'), /STRAPI_API_TOKEN|users-customers|vehicles/, 'the old lookup is gone')
})
