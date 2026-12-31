const { srcFile, srcPath } = require('./_paths.cjs')
// Unit checks for the home page's "açılınca haber ver" form: the contact rule, the service keys and the mail route.
// The route is run against a local Strapi sink and a local SMTP sink, so the row and the mail on the wire are read back.
// Run: node --test scripts/service-notify.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')
const ts = require('typescript')
const fs = require('fs')
const { NextRequest, NextResponse } = require('next/server')

function load(file, stubs = {}) {
  const js = ts.transpileModule(fs.readFileSync(srcFile(file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const resolve = name => {
    if (stubs[name]) return stubs[name]
    if (name.startsWith('@/')) return load('src/' + name.slice(2), stubs)
    if (name.startsWith('.')) return load(path.posix.join(path.posix.dirname(file), name), stubs)
    return require(name)
  }
  const out = {}
  new Function('exports', 'require', js)(out, resolve)
  return out
}

async function smtpSink() {
  const messages = []
  const server = net.createServer(socket => {
    let buffer = ''
    let collecting = false
    socket.write('220 test ESMTP\r\n')
    socket.on('error', () => {})
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8')
      if (collecting) {
        const end = buffer.indexOf('\r\n.\r\n')
        if (end < 0) return
        messages.push(buffer.slice(0, end))
        buffer = buffer.slice(end + 5)
        collecting = false
        socket.write('250 queued\r\n')
      }
      let cut
      while ((cut = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, cut)
        buffer = buffer.slice(cut + 2)
        const verb = line.toUpperCase()
        if (verb.startsWith('EHLO') || verb.startsWith('HELO')) socket.write('250-test\r\n250 AUTH PLAIN\r\n')
        else if (verb.startsWith('AUTH PLAIN')) socket.write('235 ok\r\n')
        else if (verb === 'DATA') { collecting = true; socket.write('354 go ahead\r\n'); break }
        else if (verb === 'QUIT') socket.write('221 bye\r\n')
        else socket.write('250 ok\r\n')
      }
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { messages, port: server.address().port, close: () => new Promise(resolve => server.close(resolve)) }
}

// Strapi's side of the route: every request is recorded, the answer is set per case.
async function strapiSink() {
  const calls = []
  let reply = { status: 201, body: { ok: true, mesaj: 'Listedesiniz. Hizmet açıldığında size haber vereceğiz.' } }
  const server = http.createServer((request, response) => {
    let raw = ''
    request.on('data', chunk => { raw += chunk })
    request.on('end', () => {
      calls.push({ method: request.method, url: request.url, auth: request.headers.authorization || '', body: raw ? JSON.parse(raw) : null })
      response.writeHead(reply.status, { 'content-type': 'application/json' })
      response.end(JSON.stringify(reply.body))
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { calls, set: (status, body) => { reply = { status, body } }, port: server.address().port, close: () => new Promise(resolve => server.close(resolve)) }
}

// A port nothing listens on.
const closedPort = () => new Promise(resolve => { const probe = net.createServer(); probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)) }) })

function decodeMime(raw) {
  // Folded header lines are joined, and the space between two adjacent encoded words is dropped (RFC 2047).
  const head = raw.slice(0, raw.indexOf('\r\n\r\n')).replace(/\r?\n[ \t]/g, '').replace(/\?=\s+=\?/g, '?==?')
  const word = (match, encoding, data) => encoding.toUpperCase() === 'B'
    ? Buffer.from(data, 'base64').toString('utf8')
    : Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (all, hex) => String.fromCharCode(parseInt(hex, 16))), 'binary').toString('utf8')
  const body = raw.slice(raw.indexOf('\r\n\r\n') + 4)
  const encoding = (head.match(/^Content-Transfer-Encoding: (\S+)/mi) || [])[1] || ''
  let text = body
  if (/base64/i.test(encoding)) text = Buffer.from(body.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64').toString('utf8')
  else if (/quoted-printable/i.test(encoding)) text = Buffer.from(body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (all, hex) => String.fromCharCode(parseInt(hex, 16))), 'binary').toString('utf8')
  return {
    to: (head.match(/^To: (.*)$/mi) || [])[1] || '',
    subject: ((head.match(/^Subject: (.*)$/mi) || [])[1] || '').replace(/=\?UTF-8\?([BQ])\?(.*?)\?=/gi, word),
    body: text,
  }
}

const lib = load('src/lib/serviceNotify')

test('contact: an address or a Turkish mobile number, normalised; anything else is refused', () => {
  const ok = value => lib.parseContact(value)
  assert.deepEqual(ok(' ORNEK@Eposta.com '), { ok: true, contact: { kanal: 'eposta', deger: 'ornek@eposta.com' } })
  assert.deepEqual(ok(' BİLİŞİM@Example.COM '), { ok: true, contact: { kanal: 'eposta', deger: 'bilişim@example.com' } }, 'İ küçülünce birleştirme noktası kalmaz')
  for (const phone of ['0532 123 45 67', '+90 532 123 45 67', '905321234567', '(532) 123-45-67', '5321234567'])
    assert.deepEqual(ok(phone), { ok: true, contact: { kanal: 'telefon', deger: '05321234567' } }, phone)
  for (const bad of ['', '   ', null, 42, 'abc', 'a@b', 'a b@c.com', 'a@b.c d', '0532123456', '02121234567', '53212345678', '+1 415 555 0100', 'a@b.com\u0000', 'x'.repeat(101)])
    assert.equal(ok(bad).ok, false, String(bad))
  assert.equal(ok('a@b').error, 'Geçerli bir e-posta adresi yazın.')
  assert.equal(ok('02121234567').error, 'Geçerli bir telefon numarası yazın.')
})

test('request: only the four coming-soon services, each with a valid contact', () => {
  assert.deepEqual(Object.keys(lib.notifyServices), ['industrial', 'insurance', 'car_rental', 'parca'])
  assert.equal(lib.notifyServices.parca, 'Yedek Parça')
  for (const service of Object.keys(lib.notifyServices))
    assert.deepEqual(lib.parseNotifyRequest({ hizmet: service, iletisim: 'a@b.com' }), { ok: true, service, contact: { kanal: 'eposta', deger: 'a@b.com' } }, service)
  for (const body of [null, {}, { hizmet: 'car_wash', iletisim: 'a@b.com' }, { hizmet: 'constructor', iletisim: 'a@b.com' }, { hizmet: ['industrial'], iletisim: 'a@b.com' }])
    assert.deepEqual(lib.parseNotifyRequest(body), { ok: false, error: 'Geçersiz hizmet.' }, JSON.stringify(body))
  assert.equal(lib.parseNotifyRequest({ hizmet: 'industrial', iletisim: 'abc' }).ok, false)
})

test('mail: the service, the channel and the contact, with markup escaped', () => {
  const html = lib.notifyMail('industrial', { kanal: 'eposta', deger: 'a<b@c.com' }).html
  assert.match(html, /Oto Sanayi/)
  assert.match(html, /E-posta/)
  assert.ok(html.includes('a&#60;b@c.com') && !html.includes('a<b@c.com'))
  assert.match(lib.notifyMail('parca', { kanal: 'telefon', deger: '05321234567' }).html, /Telefon/)
})

test('Hero: a coming-soon card opens the dialog and gets the focus back when it closes', () => {
  const hero = fs.readFileSync(srcPath('src/components/home/Hero.tsx'), 'utf8')
  const dialog = fs.readFileSync(srcPath('src/components/home/ServiceNotifyDialog.tsx'), 'utf8')
  assert.match(hero, /notifyOpener\.current = event\.currentTarget/, 'the card is remembered as the opener')
  assert.match(hero, /aria-haspopup=\{active \|\| loading \? undefined : 'dialog'\}/)
  assert.match(hero, /disabled=\{loading \|\| \(active && opening\)\}/, 'a resolved coming-soon card is enabled; a pending one is not')
  assert.match(hero, /else if \(!loading\) \{[\s\S]*?setNotifyFor\(cat\)[\s\S]*?\}/, 'the card opens the dialog instead of navigating')
  assert.match(hero, /returnFocusTo=\{notifyOpener\.current\}/)
  assert.match(dialog, /element\.close\(\)\s*returnFocusTo\?\.focus\(\)/, 'closing returns the focus to the opener')
  assert.match(dialog, /aria-invalid=\{invalid === 'iletisim'\}/)
  assert.match(dialog, /href="\/etk"/, 'the consent line carries the ETK text')
})

test('route: a valid request is written to the Strapi list and then mailed; a refused or unsaved one is never answered as saved', async t => {
  const sink = await smtpSink()
  const strapi = await strapiSink()
  const saved = { ...process.env }
  t.after(async () => { for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'ADMIN_NOTIFY_EMAIL', 'STRAPI_ADMIN_EMAIL', 'STRAPI_API_URL']) delete process.env[key]; Object.assign(process.env, saved); await sink.close(); await strapi.close() })
  t.mock.method(console, 'error', () => {})
  t.mock.method(console, 'warn', () => {})
  process.env.SMTP_HOST = '127.0.0.1'
  process.env.SMTP_PORT = String(sink.port)
  process.env.SMTP_USER = 'test-user'
  process.env.SMTP_PASS = 'test-pass'
  process.env.ADMIN_NOTIFY_EMAIL = 'isletme@example.test'
  process.env.STRAPI_API_URL = `http://127.0.0.1:${strapi.port}/api/`
  const route = load('src/app/api/hizmet-haber/route', { '@/lib/rate-limit': { rateLimit: async () => null } })
  const post = body => route.POST(new NextRequest('http://localhost/api/hizmet-haber', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
  const refused = async (body, status, error, note = '') => {
    const response = await post(body)
    assert.equal(response.status, status, note || JSON.stringify(body))
    assert.deepEqual(await response.json(), { success: false, error })
  }
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com' }, 400, 'Devam etmek için onay kutusunu işaretleyin.')
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: 'true' }, 400, 'Devam etmek için onay kutusunu işaretleyin.')
  await refused({ hizmet: 'car_wash', iletisim: 'a@b.com', onay: true }, 400, 'Geçersiz hizmet.')
  await refused({ hizmet: 'industrial', iletisim: 'abc', onay: true }, 400, 'Geçerli bir e-posta adresi veya telefon numarası yazın.')
  assert.equal(sink.messages.length, 0, 'a refused request sends no mail')
  assert.equal(strapi.calls.length, 0, 'a refused request reaches no list')

  const mailed = await post({ hizmet: 'industrial', iletisim: ' ORNEK@EPOSTA.com ', onay: true })
  assert.equal(mailed.status, 200)
  assert.deepEqual(await mailed.json(), { success: true })
  assert.equal(mailed.headers.get('cache-control'), 'no-store')
  const phone = await post({ hizmet: 'parca', iletisim: '+90 532 123 45 67', onay: true })
  assert.equal(phone.status, 200)
  // The list receives the normalised contact and the consent flag, from the server and with no credential attached.
  assert.deepEqual(strapi.calls.map(call => [call.method, call.url, call.auth, call.body]), [
    ['POST', '/api/hizmet-bekleme', '', { hizmetTuru: 'industrial', iletisim: 'ornek@eposta.com', onay: true }],
    ['POST', '/api/hizmet-bekleme', '', { hizmetTuru: 'parca', iletisim: '05321234567', onay: true }],
  ])
  assert.equal(sink.messages.length, 2)
  const first = decodeMime(sink.messages[0])
  assert.equal(first.to, 'isletme@example.test')
  assert.match(first.subject, /Açılınca Haber Verilecek: Oto Sanayi$/)
  assert.match(first.body, /ornek@eposta\.com/)
  assert.match(first.body, /ETK onayı verildi/)
  const second = decodeMime(sink.messages[1])
  assert.match(second.subject, /Yedek Parça$/)
  assert.ok(second.body.includes('05321234567') && !second.body.includes('+90'))

  // The row is the record: without a recipient, or with a mail that cannot be sent, the answer stays "saved".
  delete process.env.ADMIN_NOTIFY_EMAIL
  delete process.env.STRAPI_ADMIN_EMAIL
  assert.equal((await post({ hizmet: 'insurance', iletisim: 'a@b.com', onay: true })).status, 200, 'no recipient: the row is saved and no mail is tried')
  assert.equal(sink.messages.length, 2)
  process.env.ADMIN_NOTIFY_EMAIL = 'isletme@example.test'
  process.env.SMTP_PORT = String(await closedPort())
  assert.equal((await post({ hizmet: 'car_rental', iletisim: 'a@b.com', onay: true })).status, 200, 'an unsent mail does not undo a saved row')
  assert.equal(strapi.calls.length, 4)
  process.env.SMTP_PORT = String(sink.port)

  // The backend's own refusal keeps its message and status; anything else is "not saved".
  const mailedBefore = sink.messages.length
  strapi.set(400, { data: null, error: { status: 400, name: 'BadRequestError', message: 'Bekleme listesi sınırına ulaştınız.' } })
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: true }, 400, 'Bekleme listesi sınırına ulaştınız.')
  strapi.set(401, { data: null, error: { status: 401, name: 'UnauthorizedError', message: 'Haber almak için giriş yapmalısınız.' } })
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: true }, 502, 'Kayıt yapılamadı.', 'a backend without the contact path is a server fault, not the visitor\'s')
  strapi.set(500, { data: null, error: { status: 500, name: 'ApplicationError', message: 'An application error occurred.' } })
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: true }, 502, 'Kayıt yapılamadı.')
  strapi.set(201, { ok: false, mesaj: 'kayit yok' })
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: true }, 502, 'Kayıt yapılamadı.')
  process.env.STRAPI_API_URL = `http://127.0.0.1:${await closedPort()}/api`
  await refused({ hizmet: 'industrial', iletisim: 'a@b.com', onay: true }, 502, 'Kayıt yapılamadı.', 'an unreachable list')
  assert.equal(sink.messages.length, mailedBefore, 'nothing unsaved is mailed')
})

test('route: the rate limiter answers first and is passed through', async () => {
  const limited = NextResponse.json({ success: false, error: { code: 'RATE_LIMIT_EXCEEDED' } }, { status: 429 })
  const route = load('src/app/api/hizmet-haber/route', { '@/lib/rate-limit': { rateLimit: async () => limited } })
  const response = await route.POST(new NextRequest('http://localhost/api/hizmet-haber', { method: 'POST', body: 'not json' }))
  assert.equal(response.status, 429)
})
