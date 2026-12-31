const { readFileSync } = require('node:fs')
const { appPath } = require('./_paths.cjs')
// The first-visit cookie notice: mounted once from the root layout, client-only, shown until acknowledged,
// and answering with the Privacy Policy's cookie clause (there is no separate cookie page).
// Run: node --test scripts/cookie-notice.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')

const layout = readFileSync('src/app/layout.tsx', 'utf8')
const chrome = readFileSync('src/components/layout/ClientChrome.tsx', 'utf8')
const source = readFileSync('src/components/shared/CookieNotice.tsx', 'utf8')
const policy = readFileSync(appPath('cerez-politikasi/page.tsx'), 'utf8')

test('root layout mounts the notice once, client-only, beside the other first-visit pieces', () => {
  assert.equal((layout.match(/<CookieNotice\s*\/>/g) || []).length, 1)
  assert.ok(layout.includes("import { CookieNotice, IntroModal, PermissionModal } from '@/components/layout/ClientChrome'"))
  assert.ok(chrome.includes("export const CookieNotice = dynamic(() => import('@/components/shared/CookieNotice'), { ssr: false })"))
  const order = ['<AuthHost />', '<CookieNotice />', '<IntroModal />', '<PushSession />', '<SessionGates>'].map(token => layout.indexOf(token))
  assert.ok(order.every(index => index >= 0) && order.every((index, i) => i === 0 || index > order[i - 1]), 'host, notice, intro, push, gates')
})

test('shown while the stored answer is absent; "Kabul Et" stores v1 and hides it', () => {
  assert.match(source, /export const cookieNoticeKey = 'th-cookie-notice'/)
  assert.match(source, /if \(!answered\) setShow\(true\)/)
  assert.match(source, /answered = localStorage\.getItem\(cookieNoticeKey\) === 'v1'/)
  assert.match(source, /if \(!show\) return null/)
  assert.match(source, /localStorage\.setItem\(cookieNoticeKey, 'v1'\)[\s\S]*?setShow\(false\)/)
  assert.match(source, /<button type="button" onClick=\{accept\}[\s\S]*?>\s*Kabul Et\s*<\/button>/)
  assert.match(source, /role="region" aria-label="Çerez kullanımı"/)
})

test('the text matches what the site does and points at the cookie clause', () => {
  assert.match(source, /href="\/cerez-politikasi"/)
  assert.match(policy, /permanentRedirect\('\/gizlilik'\)/, '/cerez-politikasi still resolves to the Privacy Policy')
  assert.match(source, /Oturumunuz ve tercihleriniz kendi tarayıcınızda saklanır; reklam amaçlı çerez kullanmıyoruz\./)
})

test('it sits above the phone bar and the desktop bar, and yields to the assistant quick panel', () => {
  assert.match(source, /bottom-\[calc\(65px\+env\(safe-area-inset-bottom\)\+12px\)\]/)
  assert.match(source, /lg:bottom-\[4\.5rem\]/)
  assert.match(source, /max-lg:\[body:has\(#assistant-quick\)_&\]:hidden/)
})
