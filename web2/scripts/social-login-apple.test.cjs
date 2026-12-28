// Run from web2 with node --test scripts/social-login-apple.test.cjs
// SocialLogin's Apple popup (apple()) runs for real with a small hook runtime: state, effects and the handler are the
// component's own; the Apple SDK (a stub the test answers by hand), the script tags and the parent's callbacks are stand-ins.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')

const file = 'src/components/shared/SocialLogin.tsx'
const src = fs.readFileSync(file, 'utf8')
const code = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
const CONFIG = { NEXT_PUBLIC_APPLE_CLIENT_ID: 'com.example.web', NEXT_PUBLIC_APPLE_REDIRECT_URI: 'https://example.com/api/auth/social' }
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate) }
const SDK_FAILED = 'Apple ile giriş yapılamadı. Lütfen tekrar deneyin.'
const NO_IDENTITY = 'Apple kimliği alınamadı.'

function run({ props = {}, env = CONFIG, hostWidth = 320 } = {}) {
  for (const k of Object.keys(CONFIG)) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k] }
  const cells = [], credentials = [], errors = [], inits = [], signIns = [], pending = [], scripts = [], googleButtons = []
  let i = 0, dirty = false, queue = [], tree
  const same = (a, b) => a && b && a.length === b.length && a.every((v, n) => Object.is(v, b[n]))
  const react = {
    ...React,
    useState: init => { const n = i++; if (!(n in cells)) cells[n] = typeof init === 'function' ? init() : init; return [cells[n], v => { const next = typeof v === 'function' ? v(cells[n]) : v; if (!Object.is(next, cells[n])) { cells[n] = next; dirty = true } }] },
    useRef: init => { const n = i++; return cells[n] ??= { current: init } },
    useCallback: (fn, deps) => { const n = i++; if (!cells[n] || !same(cells[n].deps, deps)) cells[n] = { fn, deps }; return cells[n].fn },
    useEffect: (fn, deps) => { const n = i++; if (!cells[n] || !same(cells[n].deps, deps)) { const old = cells[n]; cells[n] = { deps }; queue.push(() => { old?.stop?.(); cells[n].stop = fn() }) } },
  }
  // The popup stays pending until the test resolves or rejects it; init records what Apple receives.
  const window = { AppleID: { auth: {
    init: o => inits.push(o),
    signIn: () => { signIns.push(true); return new Promise((resolve, reject) => pending.push({ resolve, reject })) },
  } }, google: { accounts: { id: { initialize() {}, renderButton: (_, o) => googleButtons.push(o) } } } }
  const document = { createElement: () => ({ remove() {} }), head: { appendChild: s => { scripts.push(s.src); queueMicrotask(() => s.onload()) } } }
  const out = {}
  new Function('exports', 'require', 'window', 'document', code)(out, k => (k === 'react' ? react : require(k)), window, document)
  const current = { onCredential: c => credentials.push(c), onError: m => errors.push(m), disabled: false, active: true, generation: { current: 0 }, ...props }
  const render = () => {
    for (let round = 0; round < 25; round++) {
      dirty = false; i = 0
      tree = out.default(current)
      const host = [tree.props.children].flat().find(n => n?.type === 'div')
      host.props.ref.current = { offsetWidth: hostWidth }
      const run = queue; queue = []
      run.forEach(fn => fn())
      if (!dirty) return
    }
    throw Error('render loop')
  }
  const text = node => Array.isArray(node) ? node.map(text).join('') : node === null || node === undefined || typeof node === 'boolean' ? '' : typeof node === 'object' ? text(node.props.children) : String(node)
  const nodes = () => {
    if (dirty) render()
    const found = []
    const walk = node => { if (Array.isArray(node)) return node.forEach(walk); if (node === null || typeof node !== 'object') return; found.push(node); walk(node.props.children) }
    walk(tree)
    return found
  }
  const appleButton = () => nodes().filter(n => n.type === 'button' && /Apple/.test(text(n)))[0]
  render()
  return {
    credentials, errors, inits, signIns, pending, scripts, googleButtons, nodes, text, current, button: appleButton,
    /** Clicks Apple and waits for the SDK's pending signIn(); `p` is apple()'s own promise (in an object: an async function
     *  returning a promise is assimilated, so awaiting it here would wait for the popup's answer). The nonce digest runs off
     *  the thread pool, so this waits for the call itself, not for a fixed number of ticks. */
    start: async () => {
      const p = appleButton().props.onClick(), had = pending.length
      for (let i = 0; i < 5000 && pending.length === had; i++) await new Promise(resolve => setImmediate(resolve))
      assert.ok(pending.length > had, 'the popup was opened')
      return { p }
    },
    /** The component's own status line: the web SDK lines only. */
    local: () => nodes().filter(n => n.props.role === 'status').map(text),
  }
}
const last = m => m.pending.at(-1)
const popupFailure = m => last(m).reject(Object.assign(new Error('popup'), { errorCode: 'popup_blocked' }))
const cancel = code => m => last(m).reject(Object.assign(new Error('cancel'), { errorCode: code }))

test('source: SocialLogin takes an onError for the app-worded Apple failures, is silent on cancel and keeps the web SDK lines local', () => {
  assert.match(src, /onCredential:\(c:Credential\)=>void;onError\?:\(message:string\)=>void;disabled:boolean;active\?:boolean;generation:\{current:number\}\}/)
  // The app's texts, exactly (useAppleAuth.ts:92,109).
  assert.match(src, /const fail=\(text:string\)=>\{if\(onError\)onError\(text\);else E\(text\)\}/)
  assert.match(src, /else fail\(code==='missing'\?'Apple kimli\\u011fi al\\u0131namad\\u0131\.':'Apple ile giri\\u015f yap\\u0131lamad\\u0131\. L\\u00fctfen tekrar deneyin\.'\)/)
  // Cancel is silent (SignIn.tsx:230, SignUp.tsx:795): the old line is gone.
  assert.match(src, /else if\(\/cancel\|dismiss\/i\.test\(code\)\)return/)
  assert.doesNotMatch(src, /iptal edildi/)
  assert.doesNotMatch(src, /Apple kimlik bilgisi/)
  assert.doesNotMatch(src, /Apple giri\\u015fi ba\\u015flat\\u0131lamad\\u0131/)
  // The web SDK's own verdicts stay on the component's status line; nothing else does.
  assert.match(src, /if\(code==='state'\)E\('Apple oturumu do\\u011frulanamad\\u0131\. L\\u00fctfen yeniden deneyin\.'\)/)
  assert.match(src, /if\(!appleCfg\.ok\)\{E\('Apple giri\\u015fi yap\\u0131land\\u0131r\\u0131lmam\\u0131\\u015f\.'\);return\}/)
  assert.match(src, /if\(!crypto\.subtle\)\{E\('Apple giri\\u015fi i\\u00e7in g\\u00fcvenli ba\\u011flant\\u0131 \(HTTPS\) gerekli\.'\);return\}/)
  // A new attempt clears the parent's box before the popup opens (SignIn.tsx:226), after the stale/disabled gate of fresh().
  assert.match(src, /setAppleBusy\(true\);E\(''\);onError\?\.\(''\)/)
  assert.match(src, /\}catch\(e\)\{\s*if\(!fresh\(g\)\)return\s*const code=/)
})

test('an Apple popup without an identity token is the app\'s "Apple kimliği alınamadı." in the parent box, with no second local line (useAppleAuth.ts:92)', async () => {
  const m = run()
  const { p } = await m.start()
  assert.equal(m.inits.length, 1); assert.equal(m.signIns.length, 1)
  last(m).resolve({ authorization: { code: 'c', state: m.inits[0].state } })
  await p; await flush()
  assert.deepEqual(m.errors, ['', NO_IDENTITY])
  assert.deepEqual(m.local(), [])
  assert.deepEqual(m.credentials, [])
  assert.equal(m.text(m.button()), 'Apple ile devam et', 'the attempt is over')
  assert.equal(m.button().props['aria-busy'], false)
})

test('a failed popup is the app\'s "Apple ile giriş yapılamadı. Lütfen tekrar deneyin." in the parent box (useAppleAuth.ts:109; SignIn.tsx:231-233)', async () => {
  const m = run()
  const { p } = await m.start()
  popupFailure(m)
  await p; await flush()
  assert.deepEqual(m.errors, ['', SDK_FAILED])
  assert.deepEqual(m.local(), [])
  assert.deepEqual(m.credentials, [])
  assert.equal(m.text(m.button()), 'Apple ile devam et', 'the attempt is over: the button is free again')
  assert.equal(m.button().props['aria-busy'], false)
})

test('a cancelled popup is silent as in the app (SignIn.tsx:230, SignUp.tsx:795): no parent error, no local line, nothing sent, the button free', async () => {
  for (const code of ['user canceled', 'dismissed', 'ERR_CANCELED']) {
    const m = run()
    const { p } = await m.start()
    cancel(code)(m)
    await p; await flush()
    assert.deepEqual(m.errors, [''], code + ': only the start reset reached the parent')
    assert.deepEqual(m.local(), [], code)
    assert.deepEqual(m.credentials, [], code)
    assert.equal(m.text(m.button()), 'Apple ile devam et', code)
    assert.equal(m.button().props['aria-busy'], false, code)
  }
})

test('a new Apple attempt clears the parent box first, as the app clears its message (SignIn.tsx:226)', async () => {
  const m = run()
  let { p } = await m.start()
  popupFailure(m)
  await p; await flush()
  assert.deepEqual(m.errors, ['', SDK_FAILED])
  ;({ p } = await m.start())
  assert.deepEqual(m.errors, ['', SDK_FAILED, ''], 'the second click clears the box before the popup opens')
  cancel('user canceled')(m)
  await p; await flush()
  assert.deepEqual(m.errors, ['', SDK_FAILED, ''], 'a cancelled retry leaves the box empty')
  assert.deepEqual(m.local(), [])
})

test('the web SDK line stays local: a state mismatch is "Apple oturumu doğrulanamadı..." on the status line and never reaches the parent', async () => {
  const m = run()
  const { p } = await m.start()
  last(m).resolve({ authorization: { id_token: 'idt', state: 'not-the-state' }, user: { name: { firstName: 'Ayşe' } } })
  await p; await flush()
  assert.deepEqual(m.errors, [''])
  assert.deepEqual(m.local(), ['Apple oturumu doğrulanamadı. Lütfen yeniden deneyin.'])
  assert.deepEqual(m.credentials, [])
})

test('a popup that answers after a close (generation bump), on a disabled form or an inactive window writes nothing anywhere', async () => {
  const answers = [
    ['reject', m => popupFailure(m)],
    ['resolve', m => last(m).resolve({ authorization: { code: 'c', id_token: 'idt', state: m.inits[0].state }, user: { name: { firstName: 'Ayşe', lastName: 'Y' } } })],
  ]
  for (const [how] of [['close'], ['disabled'], ['inactive']]) {
    for (const [kind, answer] of answers) {
      const what = how + ' + ' + kind
      const m = run()
      const { p } = await m.start()
      if (how === 'close') m.current.generation.current++ // every close path bumps the parent's ref synchronously
      if (how === 'disabled') { m.current.disabled = true; m.nodes() } // a request in flight disables the buttons
      if (how === 'inactive') { m.current.active = false; m.nodes() } // prop-driven close
      answer(m); await p; await flush()
      assert.deepEqual(m.errors, [''], what + ': only the start reset reached the parent')
      assert.deepEqual(m.local(), [], what)
      assert.deepEqual(m.credentials, [], what + ': no credential leaves')
      assert.equal(m.text(m.button()), 'Apple ile devam et', what)
      assert.equal(m.button().props['aria-busy'], false, what)
    }
  }
})

test('without a parent box the Apple failure still has one line of its own, in the app\'s words', async () => {
  const m = run({ props: { onError: undefined } })
  const { p } = await m.start()
  popupFailure(m)
  await p; await flush()
  assert.deepEqual(m.local(), [SDK_FAILED])
})

test('the Google button takes the measured width of its box, a whole number within Google\'s 200-400', async () => {
  for (const [hostWidth, width] of [[0, 200], [199, 200], [326, 326], [326.7, 326], [400, 400], [900, 400]]) {
    const m = run({ hostWidth })
    await flush()
    assert.deepEqual(m.googleButtons, [{ theme: 'outline', size: 'large', shape: 'pill', logo_alignment: 'center', text: 'continue_with', locale: 'tr', width }], String(hostWidth))
  }
})

test('Google, Facebook and Apple share one box (40px, at most 400px, centred); Facebook and Apple share one look with a hidden logo', () => {
  const m = run()
  const [facebook, apple] = m.nodes().filter(n => n.type === 'button')
  const google = m.nodes().find(n => n.type === 'div' && n.props.ref)
  for (const node of [google, facebook, apple])
    for (const c of ['mx-auto', 'h-10', 'w-full', 'max-w-[400px]']) assert.ok(node.props.className.split(' ').includes(c), c)
  assert.ok(google.props.className.includes('[color-scheme:light]'))
  assert.equal(facebook.props.className, apple.props.className)
  assert.ok(facebook.props.className.split(' ').includes('rounded-full'))
  assert.equal(m.text(facebook), 'Facebook ile devam et')
  for (const button of [facebook, apple]) assert.equal([button.props.children].flat().find(n => n?.type === 'svg').props['aria-hidden'], 'true')
})
