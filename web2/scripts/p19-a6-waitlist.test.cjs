// P19-A6: the service waitlist saves like mobile app/(auth)/ServiceTypeSelection.tsx:2371-2379 — the body
// goes straight to /hizmet-bekleme (remote-configs is not asked) and a failed save shows the mobile's fixed texts.
// Run: node --test scripts/p19-a6-waitlist.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const React = require('react')
const ts = require('typescript')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')
const h = React.createElement

function loadRoute(fetch) {
  const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const serviceMode = {}
  new Function('exports', compile(srcPath('src/lib/serviceMode.ts')))(serviceMode)
  const out = {}
  new Function('exports', 'require', 'fetch', compile(appPath('api/mobil/route.ts')))(
    out, k => k === '@/lib/serviceMode' ? serviceMode : require(k), fetch)
  return out
}
const post = (hizmetTuru, auth = 'Bearer t') => ({
  method: 'POST', nextUrl: new URL('https://example.org/api/mobil?path=hizmet-bekleme'),
  headers: new Headers(auth ? { authorization: auth } : {}),
  json: async () => (hizmetTuru === undefined ? {} : { hizmetTuru }),
})

test('A6 the save does not ask remote-configs: a config outage no longer blocks it', async () => {
  const calls = []
  const { POST } = loadRoute(async (url, options) => {
    calls.push([new URL(url).pathname, options?.method ?? 'GET', options?.body, options?.headers?.Authorization])
    if (url.endsWith('/remote-configs')) return new Response('', { status: 500 })
    if (url.endsWith('/users/me')) return Response.json({ id: 71 })
    return Response.json({ ok: true, mesaj: 'Listeye eklendi.' })
  })
  const res = await POST(post('industrial'))
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true, mesaj: 'Listeye eklendi.' })
  assert.deepEqual(calls.map(c => c[0]), ['/api/users/me', '/api/hizmet-bekleme'], 'remote-configs is not read')
  assert.deepEqual(calls[1].slice(1), ['POST', JSON.stringify({ hizmetTuru: 'industrial' }), 'Bearer t'], 'the mobile body with the user JWT')
})

test('A6 a service the config marks open is still posted, as mobile does', async () => {
  const { POST } = loadRoute(async url => {
    if (url.endsWith('/remote-configs')) return Response.json({ data: [{ attributes: { feature_flags: { service_types: { industrial: { enabled: true } } } } }] })
    if (url.endsWith('/users/me')) return Response.json({ id: 71 })
    return Response.json({ ok: true })
  })
  assert.equal((await POST(post('industrial'))).status, 200)
})

test('A6 the save still needs a session, a known type and an honest backend answer', async () => {
  let sent = 0
  const { POST } = loadRoute(async url => {
    if (url.endsWith('/users/me')) return Response.json({ id: 71 })
    sent++
    return Response.json({ error: { message: 'Kapalı' } }, { status: 500 })
  })
  const anonymous = await POST(post('industrial', ''))
  assert.equal(anonymous.status, 401)
  assert.equal(sent, 0)
  const invalid = await POST(post('yok'))
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).message, 'Geçersiz hizmet.')
  assert.equal(sent, 0)
  const refused = await POST(post('industrial'))
  assert.equal(refused.status, 500)
  assert.equal((await refused.json()).message, 'Kapalı')
})

// The dialog: a refused save (a non-2xx or a 200 without ok) and a network failure each show one fixed mobile text.
// guest: no userId and no session, as the page passes them for a visitor. listFails: the list read answers 502.
function waitlist({ answer, guest = false, jwt = 't', listFails = false }) {
  const closed = [], logins = [], calls = []
  const r = createRenderer({ stubs: {
    '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null }),
    '@/lib/mobil': {
      mobileButton: '', token: () => jwt, login: () => logins.push(1),
      api: async (path, method, data) => {
        calls.push([path, method, data])
        if (method !== 'GET') return answer(data)
        if (listFails) throw Object.assign(Error('Bekleme listesi alınamadı.'), { status: 502 })
        return { data: [] }
      },
    },
    '@/lib/serviceSelection': { serviceNames: { industrial: 'Endüstriyel' } },
  } })
  // No DOM: the dialog ref gets a stand-in (home-tutorial.test.cjs).
  const useRef = r.react.useRef
  r.react.useRef = value => { const ref = useRef(value); if (value === null) ref.current ??= { showModal() {}, close() {} }; return ref }
  const Dialog = r.load(srcPath('src/components/ServiceWaitlist.tsx')).ServiceWaitlist
  r.set(h(Dialog, { mode: 'industrial', userId: guest ? undefined : 7, close: () => closed.push(1) }))
  return { r, closed, logins, calls }
}
const alert = r => r.text(r.find(n => n.props.role === 'alert')[0])

// Mobile ServiceTypeSelection.tsx:2376-2379: a refused save and a connection failure each show one fixed text.
test('A6 a failed save shows the mobile texts, never the server\'s words or a raw browser error', async () => {
  let reply = () => { throw Object.assign(Error('Sunucu ayrıntısı'), { status: 500 }) }
  const w = waitlist({ answer: () => reply() })
  await w.r.settle()
  w.r.press('Açılınca Bana Haber Ver'); await w.r.settle()
  assert.equal(alert(w.r), 'KaydedilemediLütfen daha sonra tekrar deneyin.')
  assert.doesNotMatch(w.r.text(), /Sunucu ayrıntısı|Kayıt doğrulanamadı|Failed to fetch/)
  reply = () => { throw TypeError('Failed to fetch') }
  w.r.press('Açılınca Bana Haber Ver'); await w.r.settle()
  assert.equal(alert(w.r), 'KaydedilemediBağlantı hatası. Lütfen tekrar deneyin.')
  assert.doesNotMatch(w.r.text(), /Sunucu ayrıntısı|Kayıt doğrulanamadı|Failed to fetch/)
  reply = () => ({ ok: false })
  w.r.press('Açılınca Bana Haber Ver'); await w.r.settle()
  assert.equal(alert(w.r), 'KaydedilemediLütfen daha sonra tekrar deneyin.')
  reply = () => ({ ok: true })
  w.r.press('Açılınca Bana Haber Ver'); await w.r.settle()
  assert.match(w.r.text(), /Listedesiniz\. Bu hizmet açıldığında size bildirim göndereceğiz\./)
  assert.equal(w.r.button('Listedesiniz ✓').props.disabled, true)
  assert.doesNotMatch(w.r.text(), /Kaydedilemedi/)
})

test('A6 an expired session (401) keeps its flow: the one POST goes through api, the text is the mobile refused text', async () => {
  const w = waitlist({ answer: () => { throw Object.assign(Error('Giriş yapın'), { status: 401, code: undefined }) } })
  await w.r.settle()
  w.r.press('Açılınca Bana Haber Ver'); await w.r.settle()
  // the session check on a 401 lives inside api (lib/mobil.ts confirmExpired); the dialog adds nothing to it
  assert.deepEqual(w.calls.filter(c => c[1] === 'POST'), [['hizmet-bekleme', 'POST', { hizmetTuru: 'industrial' }]])
  assert.equal(alert(w.r), 'KaydedilemediLütfen daha sonra tekrar deneyin.')
  assert.doesNotMatch(w.r.text(), /Giriş yapın|Oturum/)
})

// Mobile ServiceTypeSelection.tsx:961-966 swallows a failed list read and :968 opens the dialog in every case.
test('A6 a failed list read still offers the save, and the save then works', async () => {
  let saves = 0
  const w = waitlist({ listFails: true, answer: () => { saves++; return { ok: true } } })
  await w.r.settle()
  const join = w.r.button('Açılınca Bana Haber Ver')
  assert.equal(join.props.disabled, false)
  assert.doesNotMatch(w.r.text(), /Kontrol ediliyor/)
  join.props.onClick()
  await w.r.settle()
  assert.deepEqual([saves, w.r.button('Listedesiniz ✓').props.disabled], [1, true])
  assert.deepEqual(w.calls.filter(c => c[1] === 'POST'), [['hizmet-bekleme', 'POST', { hizmetTuru: 'industrial' }]])
})

/** The /hizmet-sec grid under a flag outage: useServiceMode is replaced by the modes on screen and a failing refresh. */
async function selection(enabled, { outageModes }) {
  const opened = [], replaced = []
  const mode = { enabled, choose: () => '', refresh: async () => { throw Object.assign(Error('Hizmet durumu doğrulanamadı.'), { status: 503 }) } }
  const r = createRenderer({ stubs: {
    'next/link': { default: ({ children, prefetch, ...props }) => h('a', props, children) },
    'next/navigation': { useRouter: () => ({ replace: href => replaced.push(href) }) },
    '@/components/icons': new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null }),
    '@/lib/mobil': { api: async () => ({ data: [] }), mobileButton: '', token: () => 't',
      useAccount: () => ({ account: { id: 72 }, checking: false, error: '', retryAccount() {} }) },
    '@/components/ServiceMode': { outageModes, useServiceMode: () => mode },
    '@/components/ServiceWaitlist': { ServiceWaitlist: props => { opened.push(props.mode); return null } },
    '../oto-yikama/HomeCards': { Modal: () => null },
    '@/components/AssistantChat': { default: () => null },
    '@/components/panel/PanelPage': { default: ({ children }) => h('div', {}, children) },
  }, globals: {
    window: { addEventListener() {}, removeEventListener() {} },
    document: { addEventListener() {}, removeEventListener() {}, hidden: false, visibilityState: 'visible' },
    // the slider's 5 s rotation is never run: a failing test must not hang
    setInterval: () => 1, clearInterval() {},
  } })
  const name = r.load(srcPath('src/lib/serviceSelection.ts')).serviceNames.industrial
  r.set(h(r.load(appPath('hizmet-sec/page.tsx')).default)); await r.settle()
  const tap = label => r.find(n => n.type === 'button' && n.props['aria-label'] === name + ' · ' + label)[0].props.onClick()
  return { r, opened, replaced, tap }
}
const outageModes = createRenderer().load(srcPath('src/components/ServiceMode.tsx')).outageModes

// Mobile ServiceTypeSelection.tsx:1697-1704: a closed type opens the waiting list from the flags on screen, with no
// network at the click. A type shown as open keeps the outage notice of the page.
test('A6 a type shown as closed opens the waiting list although the flag read fails; one shown as open keeps the notice', async () => {
  const closed = await selection(['car_wash'], { outageModes })
  try {
    closed.tap('Yakında'); await closed.r.settle()
    assert.deepEqual(closed.opened, ['industrial'])
    assert.deepEqual(closed.replaced, [])
    assert.doesNotMatch(closed.r.text(), /Hizmet durumu doğrulanamadı/)
  } finally {
    closed.r.set(null); await closed.r.settle()
  }
  const shownOpen = await selection(['car_wash', 'industrial'], { outageModes })
  try {
    shownOpen.tap('Aktif'); await shownOpen.r.settle()
    assert.deepEqual(shownOpen.opened, [])
    assert.deepEqual(shownOpen.replaced, [])
    assert.match(shownOpen.r.text(), /Hizmet durumu doğrulanamadı\. Lütfen tekrar deneyin\./)
  } finally {
    shownOpen.r.set(null); await shownOpen.r.settle()
  }
})

test('A6 a guest is sent to the login, as on mobile', async () => {
  let saves = 0
  const w = waitlist({ answer: () => { saves++ }, guest: true, jwt: '' })
  await w.r.settle()
  w.r.press('Haber Almak İçin Giriş Yapın')
  assert.deepEqual([w.closed.length, w.logins.length, saves], [1, 1, 0])
})
