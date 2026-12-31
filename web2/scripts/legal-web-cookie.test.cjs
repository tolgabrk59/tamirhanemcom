// Run from web2 with node --test scripts/legal-web-cookie.test.cjs
// User decision 2026-12-27 ("Mobildeki gibi yap", "Hazırla, gerekirse sonra değiştiririz"): the web has no separate
// cookie page (/cerez-politikasi is a 308 to /gizlilik) and Strapi's gizlilik-politikasi v1.2 describes only the
// mobile app, so the web shows its own clause 9 text inside that document (src/lib/legal.ts,
// withWebCookieClause): the heading, the version and every other clause stay as Strapi sent them. The text was
// corrected after a live measurement (2026-12-27, real Chrome, signed-out visitor, 8 pages): Cloudflare Web
// Analytics on every page, Google's g_state cookie and Facebook's local record when the login window opens, Google
// Maps on /sarj-istasyonlari, YouTube covers on /arac/videolar; no "çerez kullanmaz" / "bulunmaz" certainty.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

function load(file, deps) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  new Function('exports', 'require', code)(exports, (name) => {
    if (name in deps) return deps[name]
    throw new Error('unexpected import ' + name)
  })
  return exports
}

const menu = load('src/lib/profileMenu.ts', {})
const legal = load('src/lib/legal.ts', { './profileMenu': menu })

// Strapi gizlilik-politikasi v1.2 as mobile ships it (mobile constants/legal/documents.ts:554-705): headings are
// numbered UPPERCASE lines, bullets are "• ". Every heading line verbatim, a few body lines of each clause, clause 9
// as mobile wrote it. Section 6's numbered list ("1. Kişisel ...", "9. Zarara ...") is sentence case: not a heading.
const NINE = '9. ÇEREZLER VE BENZER TEKNOLOJİLER'
const TEN = '10. POLİTİKA DEĞİŞİKLİKLERİ'
const MOBILE_NINE = 'Mobil uygulama tipik web çerezi kullanmaz. Cihaz hafızasında oturum token, tercih ayarları ve cache verileri tutulur. Bu veriler cihazınızda saklanır, sunucuya gönderilmez.'
const STRAPI_DOC = [
  'GİZLİLİK POLİTİKASI / PRIVACY POLICY',
  '',
  'Geçerlilik Tarihi: 10.12.2026 — Versiyon: 1.2',
  '',
  'TamirHanem mobil uygulaması ("Uygulama"), Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti. ("Şirket", "biz") tarafından sunulmaktadır. Bu Gizlilik Politikası, Uygulama\'yı kullanan kişilerin ("siz", "kullanıcı") kişisel verilerinin nasıl toplandığını, kullanıldığını, korunduğunu ve paylaşıldığını açıklar.',
  '',
  'This Privacy Policy explains how the TamirHanem mobile application ("App") operated by Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti. ("Company", "we") collects, uses, protects and shares your personal data.',
  '',
  '1. ŞİRKET BİLGİLERİ / COMPANY INFORMATION',
  '',
  '• Şirket: Next AI Teknoloji Yazılım Sanayi ve Ticaret Limited Şirketi',
  '• MERSİS: 0631206750700001',
  '• E-posta: destek@next-ai.com.tr',
  '',
  '2. TOPLADIĞIMIZ VERİLER / DATA WE COLLECT',
  '',
  'Uygulama, hizmeti sunabilmek için aşağıdaki kişisel veri kategorilerini toplar:',
  '',
  'Kullanıcının Kendi Sağladığı Veriler:',
  '• Kimlik bilgileri: ad, soyad, doğum tarihi (18+ yaş kontrolü)',
  '• Sosyal giriş: Google, Facebook (yalnız Android) veya Apple ile giriş yaptığınızda ilgili hesabın kimlik numarası ve paylaşmayı seçtiğiniz ad ve e-posta adresi.',
  '',
  '3. VERİLERİ NEDEN KULLANIYORUZ / HOW WE USE DATA',
  '',
  '• Hesap oluşturma ve yönetme — Sözleşmenin ifası (KVKK m.5/2-c)',
  '',
  'Otomatik karar verme: Sistem dolandırıcılık skorlaması (trust score) yapar. Sonucuna itiraz hakkınız vardır (kvkk@next-ai.com.tr).',
  '',
  '4. VERİLERİN PAYLAŞILMASI / DATA SHARING',
  '',
  '• NomuPay: Ödeme aracılığı, sub-merchant ödemesi, kart tokenizasyonu (PCI-DSS).',
  '',
  'Verilerinizi reklam veya satış amaçlı asla 3. taraflarla satmıyoruz.',
  '',
  '5. VERİ SAKLAMA / DATA RETENTION',
  '',
  '• Hesap, randevu kayıtları: Hesap aktif + 10 yıl (TTK m.82, VUK m.253)',
  '',
  'Süresi dolan veriler silinir, yok edilir veya anonim hale getirilir.',
  '',
  '6. KULLANICI HAKLARI / YOUR RIGHTS',
  '',
  'KVKK m.11 ve GDPR uyarınca aşağıdaki haklara sahipsiniz:',
  '',
  '1. Kişisel verilerinizin işlenip işlenmediğini öğrenme',
  '9. Zarara uğradıysanız tazminat talep etme',
  '',
  '7. ÇOCUKLARIN GİZLİLİĞİ / CHILDREN\'S PRIVACY',
  '',
  'Uygulama 18 yaş altı kullanıcılara yönelik değildir. Kayıt sırasında doğum tarihi alınır ve 18 yaş altı kayıtlar reddedilir.',
  '',
  '8. GÜVENLİK / SECURITY',
  '',
  'KVKK m.12 ve endüstri standartları uyarınca:',
  '• TLS/SSL ile şifreli iletişim (uygulama ↔ sunucu)',
  '• Minimum veri prensibi (sadece gereken)',
  '',
  NINE,
  '',
  MOBILE_NINE,
  '',
  TEN,
  '',
  'Bu politikayı güncelleyebiliriz. Önemli değişikliklerde uygulama içi bildirim ile uyarılırsınız ve yeniden onayınız istenebilir. Geçmiş versiyonlar talep üzerine sağlanır.',
  '',
  '11. ŞİKAYET HAKKI',
  '',
  'KVKK Kurulu\'na (https://www.kvkk.gov.tr) veya yetkili tüketici hakem heyetlerine başvurabilirsiniz. AB\'den giriş yapan kullanıcılar GDPR kapsamında yerel veri koruma otoritesine başvurma hakkına sahiptir.',
  '',
  '12. İLETİŞİM / CONTACT',
  '',
  'Bu politika veya verileriniz hakkında her türlü soru için:',
  '',
  '• E-posta: kvkk@next-ai.com.tr',
  '• Adres: Esentepe Mah. Sancak Cad. Real Tower Plaza Kat:2 Daire:14 Çorlu / Tekirdağ / Türkiye',
  '',
  'Bu metnin güncel versiyonu Uygulama → Ayarlar → Yasal Dokümanlar ve ${API_BASE}/legal/gizlilik-politikasi adreslerinde yayımlanmaktadır.',
].join('\n')

/** [before the marker, from the marker on]; the marker must be in the text. */
const splitAt = (text, marker) => {
  const at = text.indexOf(marker)
  assert.ok(at >= 0, JSON.stringify(marker) + ' is in the text')
  return [text.slice(0, at), text.slice(at)]
}
/** The clause between its heading line and the next clause's heading line, both excluded. */
const clauseBody = (text, heading, next) => {
  const [, from] = splitAt(text, heading)
  const [, tail] = splitAt(from, next)
  return from.slice(heading.length, from.length - tail.length)
}

test('(a) clause 9 of the Strapi text is replaced by the web text; the heading and every other clause stay byte for byte', () => {
  const out = legal.withWebCookieClause('gizlilik-politikasi', STRAPI_DOC)
  const bullets = legal.WEB_COOKIE_CLAUSE.split('\n')
  assert.ok(bullets.length >= 5 && bullets.length <= 10, bullets.length + ' bullets')
  for (const line of bullets) assert.match(line, /^• \S.*[.…]$/, 'a bullet: ' + line)
  // The live measurement (2026-12-27) is written down; nothing is claimed that the code and the measurement do not show.
  for (const part of ['Cloudflare Web Analytics', 'g_state', 'Google Maps', 'telefon numaranız', 'YouTube kapak görselleri', 'misafir oturumunuz']) {
    assert.ok(legal.WEB_COOKIE_CLAUSE.includes(part), 'the text names ' + part)
  }
  for (const gone of [/çerez kullanmaz/, /bulunmaz/, /yalnızca ilgili işlevi kullandığınızda/, /KVKK|GDPR/, /Google Analytics/]) {
    assert.doesNotMatch(legal.WEB_COOKIE_CLAUSE, gone, 'not in the text: ' + gone)
  }
  assert.deepEqual(splitAt(out, NINE)[0], splitAt(STRAPI_DOC, NINE)[0], 'everything before the heading')
  assert.deepEqual(splitAt(out, TEN)[1], splitAt(STRAPI_DOC, TEN)[1], 'everything from clause 10 on')
  const body = clauseBody(out, NINE, TEN)
  assert.equal(body, '\n\n' + legal.WEB_COOKIE_CLAUSE + '\n\n', 'the heading line, a blank line, the web bullets, a blank line, then clause 10')
  assert.equal(out.split(NINE).length, 2, 'the heading appears once')
  assert.doesNotMatch(out, /Mobil uygulama tipik web çerezi/)
  assert.equal(legal.resolveLegalPlaceholders(out), legal.resolveLegalPlaceholders(STRAPI_DOC).replace(MOBILE_NINE, legal.WEB_COOKIE_CLAUSE), 'nothing else moved')
})

test('(a) CRLF text: the other clauses keep their line endings and the web text takes the same ones', () => {
  const crlf = STRAPI_DOC.replace(/\n/g, '\r\n')
  const out = legal.withWebCookieClause('gizlilik-politikasi', crlf)
  assert.deepEqual(splitAt(out, NINE)[0], splitAt(crlf, NINE)[0])
  assert.deepEqual(splitAt(out, TEN)[1], splitAt(crlf, TEN)[1])
  assert.equal(clauseBody(out, NINE, TEN), '\r\n\r\n' + legal.WEB_COOKIE_CLAUSE.replace(/\n/g, '\r\n') + '\r\n\r\n')
  assert.equal((out.match(/\r\n/g) || []).length, out.split('\n').length - 1, 'every line ends CRLF')
})

test('(a) markdown headings (## 9. ...) and a mixed-case heading are recognised; the heading line itself is kept', () => {
  const md = STRAPI_DOC.replace(NINE, '## 9. Çerezler ve Benzer Teknolojiler').replace(TEN, '## 10. Politika Değişiklikleri')
  const out = legal.withWebCookieClause('gizlilik-politikasi', md)
  const nine = '## 9. Çerezler ve Benzer Teknolojiler', ten = '## 10. Politika Değişiklikleri'
  assert.deepEqual(splitAt(out, nine)[0], splitAt(md, nine)[0])
  assert.deepEqual(splitAt(out, ten)[1], splitAt(md, ten)[1])
  assert.equal(clauseBody(out, nine, ten), '\n\n' + legal.WEB_COOKIE_CLAUSE + '\n\n')
})

test('(b) without the cookie clause the text passes untouched: no clause 9, another document, a clause 9 on another subject, a last clause 9, empty text', () => {
  const noNine = STRAPI_DOC.replace(NINE + '\n\n' + MOBILE_NINE + '\n\n', '')
  assert.equal(noNine.includes('ÇEREZLER'), false)
  assert.equal(legal.withWebCookieClause('gizlilik-politikasi', noNine), noNine)
  assert.equal(legal.withWebCookieClause('kvkk', STRAPI_DOC), STRAPI_DOC, 'another document keeps the mobile sentence')
  const otherNine = STRAPI_DOC.replace(NINE, '9. BAŞKA KONU')
  assert.equal(legal.withWebCookieClause('gizlilik-politikasi', otherNine), otherNine, 'a clause 9 on another subject')
  // Clause 9 as the last clause: where it ends is unknown, so nothing is replaced.
  const lastNine = [NINE, '', MOBILE_NINE].join('\n')
  assert.equal(legal.withWebCookieClause('gizlilik-politikasi', lastNine), lastNine)
  assert.equal(legal.withWebCookieClause('gizlilik-politikasi', ''), '')
})

const realFetch = global.fetch
async function withFetch(impl, fn) {
  global.fetch = impl
  try {
    return await fn()
  } finally {
    global.fetch = realFetch
  }
}
const entry = (slug, content_md) => ({ id: 7, attributes: { slug, version: 'v1.2', title: 'Gizlilik Politikası', effective_date: '2026-12-10', content_md } })
const strapiOk = (list) => async () => ({ ok: true, status: 200, json: async () => ({ data: list }) })

test('the page (getActiveLegalDocument) shows the web clause; the consent versions and the list metas stay as Strapi sent them', async () => {
  await withFetch(strapiOk([entry('gizlilik-politikasi', STRAPI_DOC)]), async () => {
    const doc = await legal.getActiveLegalDocument('gizlilik-politikasi')
    assert.deepEqual([doc.id, doc.slug, doc.version, doc.title, doc.effectiveDate], [7, 'gizlilik-politikasi', 'v1.2', 'Gizlilik Politikası', '2026-12-10'])
    assert.ok(doc.content.includes(legal.WEB_COOKIE_CLAUSE), 'the web clause is in the page text')
    assert.doesNotMatch(doc.content, /Mobil uygulama tipik web çerezi/)
    assert.deepEqual(await legal.getActiveLegalVersions(['gizlilik-politikasi']), { 'gizlilik-politikasi': 'v1.2' })
    assert.deepEqual(await legal.getActiveLegalMetas(['gizlilik-politikasi']), { 'gizlilik-politikasi': { version: 'v1.2', effectiveDate: '2026-12-10' } })
  })
  await withFetch(strapiOk([entry('kvkk', STRAPI_DOC)]), async () => {
    assert.equal((await legal.getActiveLegalDocument('kvkk')).content.includes(MOBILE_NINE), true, 'another document is not touched')
  })
})

/** The document page as the component draws it, through the real react-markdown + remark-gfm + remark-breaks. */
async function renderPage(slug, content_md) {
  const icon = () => null
  const r = createRenderer({
    stubs: { '@/components/icons': { AlertCircle: icon, ListTree: icon }, '@/components/panel/PanelPage': { default: () => null } },
    globals: { fetch: strapiOk([entry(slug, content_md)]) },
  })
  const mod = r.load(srcPath('src/components/legal/LegalDocument.tsx'))
  const { renderToStaticMarkup } = require('react-dom/server')
  return renderToStaticMarkup(await mod.default({ slug, icon }))
}
const between = (html, open, close) => {
  const at = html.indexOf(open)
  assert.ok(at >= 0, open + ' is in the page')
  return html.slice(at + open.length, html.indexOf(close, at))
}

test('(c) the page renders the web clause as valid markdown; the title, the "Sürüm" line and the table of contents are the same as with the mobile text', async () => {
  const web = await renderPage('gizlilik-politikasi', STRAPI_DOC)
  const mobile = await renderPage('kvkk', STRAPI_DOC)
  for (const html of [web, mobile]) {
    assert.equal(between(html, '<h1 class="text-[2rem] sm:text-4xl lg:text-5xl font-display font-extrabold tracking-[-0.035em] leading-[1.18]">', '</h1>'), 'Gizlilik Politikası')
    assert.equal(between(html, '<p class="mt-2 text-sm text-th-fg-sub">', '</p>'), 'Sürüm 1.2 · Yürürlük: 10 Aralık 2026')
    assert.match(html, /<summary[^>]*>.*?İçindekiler.*?<span class="ml-auto text-xs text-th-fg-muted">12 bölüm<\/span>/, 'twelve clause headings')
    for (const [id, text] of [['9-cerezler-ve-benzer-teknolojiler', NINE], ['10-politika-degisiklikleri', TEN], ['12-iletisim-contact', '12. İLETİŞİM / CONTACT']]) {
      assert.ok(html.includes(`<a href="#${id}"`), 'the table of contents lists ' + text)
      assert.ok(html.includes(`<h2 id="${id}">${text}</h2>`), 'the heading ' + text)
    }
    assert.equal(html.includes('<h2 id="9-zarara-ugradıysanız-tazminat-talep-etme"'), false, 'section 6\'s sentence-case list is not a heading')
  }
  const article = between(web, '<article class="glass-card p-6 md:p-10 text-sm leading-relaxed text-th-fg-sub legal-md min-w-0">', '</article>')
  const mobileArticle = between(mobile, '<article class="glass-card p-6 md:p-10 text-sm leading-relaxed text-th-fg-sub legal-md min-w-0">', '</article>')
  assert.match(mobileArticle, /<p>Mobil uygulama tipik web çerezi kullanmaz\./, 'the mobile page keeps mobile\'s sentence')
  assert.doesNotMatch(article, /Mobil uygulama tipik web çerezi/, 'the web page does not show it')
  // remark-gfm turns the e-mail address into a mailto link; the text is the same.
  const plain = article.replace(/<a href="mailto:[^"]+">([^<]+)<\/a>/g, '$1')
  for (const line of legal.WEB_COOKIE_CLAUSE.split('\n')) assert.ok(plain.includes(line), 'the web bullet is on the page: ' + line.slice(0, 40))
  assert.match(article, /<p>• Web sitesinin kendi kodu oturum ve tercihler için çerez yazmaz;[^]*?<\/p>/, 'the bullets are one paragraph with line breaks, like the document\'s own bullets')
  assert.match(article, /Bu politikayı güncelleyebiliriz\./, 'clause 10 follows')
  assert.match(article, /Yasal Dokümanlar ve \/gizlilik adreslerinde/, 'the closing line\'s placeholder resolves to the web page')
})

test('(d) /cerez-politikasi stays a permanent 308 to /gizlilik: no separate cookie page, no cookie document', () => {
  const redirects = fs.readFileSync(path.resolve(process.cwd(), 'public', '_redirects'), 'utf8')
  assert.match(redirects, /^\/cerez-politikasi \/gizlilik 308$/m)
  const page = fs.readFileSync(srcPath('src/app/cerez-politikasi/page.tsx'), 'utf8')
  assert.match(page, /import \{ permanentRedirect \} from 'next\/navigation'/)
  assert.ok(page.includes("permanentRedirect('/gizlilik')"))
  assert.doesNotMatch(page, /LegalDocument|lucide-react|@\/components\/icons|metadata/, 'a bare redirect page')
  assert.equal(menu.LEGAL_DOCUMENTS.some((d) => d.slug === 'cerez-politikasi'), false, 'no cookie document in the legal list')
})
