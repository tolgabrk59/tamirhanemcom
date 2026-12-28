// Step 3, second package: the visual gaps left in SCREEN-STATUS.md (E10 L203, E25 L438, E38 L642, E42 L709, E53 L849).
// Mobile references are quoted by file:line in each test (Z:/my-strapi-v4-frontend, read-only).
// Run: node --test scripts/step3-visual.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { appPath, srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const h = require('react').createElement
/** A source check that names what is missing instead of printing the whole file. */
const has = (source, regex, what) => assert.ok(regex.test(source), what || ('missing ' + regex))
const count = (source, regex) => (source.match(regex) || []).length

/** The plain literal arrays of a TSX module: imported icons become stand-ins, so the texts can be compared. */
function constants(file, names) {
  const source = read(file)
  const out = {}
  for (const name of names) {
    const literal = new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\n\\]|\\{[^\\n]*\\})\\r?\\n').exec(source)
    assert.ok(literal, name + ' is a literal in ' + file)
    const identifiers = [...new Set([...literal[1].matchAll(/\b([A-Z][A-Za-z]+)\b/g)].map((m) => m[1]))]
    out[name] = new Function(...identifiers, 'return ' + literal[1])(...identifiers.map((id) => ({ icon: id })))
  }
  return out
}

function load(file, stubs = {}) {
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const out = {}
  new Function('exports', 'require', code)(out, (name) => stubs[name] ?? require(name))
  return out
}

/** WCAG 2.x contrast of two hex colours. */
function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, b] = hex.replace('#', '').match(/.{2}/g).map((part) => parseInt(part, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [light, dark] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** RIFF/WEBP facts of a file without a decoder: animated (ANIM chunk) and the canvas size (VP8X, else the VP8 or VP8L header). */
function webp(file) {
  const bytes = fs.readFileSync(file)
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file + ' is RIFF')
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file + ' is WebP')
  let animated = false, width = null, height = null
  const chunks = []
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = bytes.toString('ascii', at, at + 4)
    const size = bytes.readUInt32LE(at + 4)
    chunks.push(id)
    if (id === 'ANIM') animated = true
    // VP8X: flags, 3 reserved bytes, then the canvas width-1 and height-1 as 24-bit little-endian.
    if (id === 'VP8X') {
      width = 1 + (bytes[at + 12] | (bytes[at + 13] << 8) | (bytes[at + 14] << 16))
      height = 1 + (bytes[at + 15] | (bytes[at + 16] << 8) | (bytes[at + 17] << 16))
    }
    // VP8 (lossy): the 3-byte frame tag, the 9d 01 2a start code, then 14-bit width and height.
    if (id === 'VP8 ' && width === null) {
      const p = at + 8
      assert.deepEqual([...bytes.subarray(p + 3, p + 6)], [0x9d, 0x01, 0x2a], file + ' has the VP8 start code')
      width = (bytes[p + 6] | (bytes[p + 7] << 8)) & 0x3fff
      height = (bytes[p + 8] | (bytes[p + 9] << 8)) & 0x3fff
    }
    // VP8L (lossless): the 0x2f signature, then width-1 and height-1 as 14 bits each.
    if (id === 'VP8L' && width === null) {
      const p = at + 8
      assert.equal(bytes[p], 0x2f, file + ' has the VP8L signature')
      const bits = bytes.readUInt32LE(p + 1)
      width = 1 + (bits & 0x3fff)
      height = 1 + ((bits >>> 14) & 0x3fff)
    }
    at += 8 + size + (size & 1)
  }
  return { animated, bytes: bytes.length, width, height, chunks }
}

// ---------------------------------------------------------------- E10
test('E10: the home guide shows the steps and texts of the mobile HomeTutorial, in its order', () => {
  // mobile components/tutorial/HomeTutorial.tsx:121-195 ALL_STEPS filtered: a guest sees the showForGuest steps, a customer all but "login".
  const file = appPath('oto-yikama/HomeTutorial.tsx')
  const { guest, customer, common } = constants(file, ['guest', 'customer', 'common'])
  const step = ({ target, title, message }) => ({ target, title, message })
  assert.deepEqual(step(guest), { target: 'login', title: 'Giriş Yap', message: 'Hesabınıza giriş yaparak tüm özelliklere erişebilirsiniz' })
  assert.deepEqual(customer.map(step), [
    { target: 'notification', title: 'Bildirimler', message: 'Randevu güncellemeleri ve önemli bildirimleri buradan takip edebilirsiniz' },
    { target: 'favourite', title: 'Favoriler', message: 'Beğendiğiniz servisleri favorilere ekleyerek hızlıca ulaşabilirsiniz' },
  ])
  assert.deepEqual(common.map(step), [
    { target: 'appointments', title: 'Randevularım', message: 'Tüm randevularınızı buradan görüntüleyebilir ve yönetebilirsiniz' },
    { target: 'assistant', title: 'TamirHanem Asistan', message: 'Yapay zeka destekli asistanımız ile sorularınızı sorun, aracınız hakkında bilgi alın' },
    { target: 'campaigns', title: 'Kampanyalar', message: 'Özel indirimler ve kampanyalardan yararlanın' },
    { target: 'profile', title: 'Profilim', message: 'Araçlarınızı ekleyin, profilinizi düzenleyin' },
  ])
  const source = read(file)
  has(source, /const steps=accountId\?\[\.\.\.customer,\.\.\.common\]:\[guest,\.\.\.common\]/, 'customer: notification, favourite, then the tabs; guest: login, then the tabs')
  // mobile 536-560: "{n} / {total}" with a progress bar, Geri (from step 2), Geç, İleri | Tamamla. They stay.
  assert.ok(source.includes('{step+1} / {steps.length}'))
  assert.ok(source.includes("'Tamamla':'İleri'"))
  assert.ok(source.includes('>Geri</button>') && source.includes('>Geç</button>'))
})

// ---------------------------------------------------------------- E25
test('E25: receipt facts follow the mobile FisKarti (GecmisRandevuParcalari.tsx 50-77, 246-250, 285-297)', () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  assert.equal(lib.randevuTuru('İptal'), 'iptal')
  assert.equal(lib.randevuTuru('Reddedildi'), 'iptal')
  assert.equal(lib.randevuTuru('Kullanıcı Gelmedi'), 'gelmedi')
  assert.equal(lib.randevuTuru('Tamamlandı'), 'tamam')
  // 303-307: DD, MMM upper-cased in Turkish, the start of the first slot.
  assert.deepEqual(lib.tarihParcalari('2026-12-10', '10:00-11:00'), { gun: '10', ay: 'ARA', saat: '10:00' })
  assert.deepEqual(lib.tarihParcalari('2026-10-05', '09:30'), { gun: '05', ay: 'EKİ', saat: '09:30' })
  assert.deepEqual(lib.tarihParcalari('2026-01-31'), { gun: '31', ay: 'OCA', saat: '' })
  assert.equal(lib.tarihParcalari(''), null)
  // 349: the plate in Turkish upper case.
  assert.equal(lib.plakaYazi('34abc123'), '34ABC123')
  assert.equal(lib.plakaYazi('34ıjk789'), '34IJK789', "Turkish 'ı' upper-cases to 'I'")
  assert.equal(lib.plakaYazi(undefined), '')
  // 290-292: two service chips, the rest as "+N".
  assert.deepEqual(lib.gorunenHizmetler(['Dış Yıkama', 'İç Temizlik', 'Cila', 'Kuru']), { gorunen: ['Dış Yıkama', 'İç Temizlik'], fazla: 2 })
  assert.deepEqual(lib.gorunenHizmetler(['Dış Yıkama']), { gorunen: ['Dış Yıkama'], fazla: 0 })
  assert.deepEqual(lib.gorunenHizmetler([]), { gorunen: [], fazla: 0 })
  // 77, 293: payment text; a cancelled visit says "İptal edildi" instead.
  assert.equal(lib.odemeYazisi('card'), 'Kartla ödendi')
  assert.equal(lib.odemeYazisi('wallet'), 'Cüzdan')
  assert.equal(lib.odemeYazisi('cash'), null)
  assert.equal(lib.altBilgi({ duration: 45, tur: 'tamam', paymentMethod: 'card' }), '45 dk · Kartla ödendi')
  assert.equal(lib.altBilgi({ duration: 45, tur: 'iptal', paymentMethod: 'card' }), '45 dk · İptal edildi')
  assert.equal(lib.altBilgi({ duration: 0, tur: 'gelmedi', paymentMethod: 'cash' }), '')
  // 246-250: the date block colour per type.
  assert.deepEqual(lib.TARIH_RENK, { tamam: ['#FFE680', '#FFC507'], iptal: ['#FFE6E6', '#FFC9C9'], gelmedi: ['#FFEEDC', '#FFD2A8'] })
  // 68-75: the chip icon by the service name.
  assert.deepEqual(['İç Temizlik', 'Koltuk Yıkama', 'Pasta Cila', 'Motor Yıkama', 'Jant Temizliği', 'Dış Yıkama'].map(lib.hizmetIkonu),
    ['koltuk', 'koltuk', 'cila', 'motor', 'jant', 'su'])
})

test('E25: the history card is a receipt: date block, TR plate badge, chips with +N, struck price when cancelled', async () => {
  const r = createRenderer()
  const { default: FisBaslik, FisFiyat } = r.load(appPath('profilim/randevular/FisKarti.tsx'))
  const visit = {
    id: 41, status: 'Tamamlandı', appointmentDate: '2026-12-10', timeSlot: '10:00-11:00', serviceName: 'Motor Merkezi',
    vehicleBrand: 'Volkswagen', vehicleModel: 'Golf', vehiclePlate: '34abc123', services: ['Dış Yıkama', 'İç Temizlik', 'Pasta Cila'],
    price: 450, duration: 60, paymentMethod: 'card',
  }
  const block = () => r.find((node) => /tarih-blok/.test(node.props.className || ''))[0]
  r.set(h(FisBaslik, { a: visit, owner: false, status: 'Tamamlandı' }))
  await r.settle()
  let text = r.text()
  // 302-309: day, month and time in a block coloured by the type.
  assert.match(text, /10ARA10:00/)
  assert.match(block().props.style.background, /#FFE680.*#FFC507/)
  // 344-351: the TR strip and the plate.
  assert.match(text, /TR34ABC123/)
  assert.match(text, /Volkswagen Golf/)
  // 358-373: two chips and "+1".
  assert.match(text, /Dış Yıkama.*İç Temizlik.*\+1/)
  const chips = () => r.find((node) => node.type === 'span' && /rounded-lg border/.test(node.props.className || ''))
  assert.ok(chips().every((chip) => !r.text(chip).includes('Pasta Cila')), 'the third service is the count: no chip shows it')
  assert.match(text, /TAMAMLANDI/, 'the pill says the mobile label of the status (carwashStatus.ts:85-87), not the raw status')
  assert.match(text, /Motor Merkezi/)

  r.set(h(FisBaslik, { a: { ...visit, status: 'İptal', vehiclePlate: '' }, owner: true, status: 'İptal' }))
  await r.settle()
  assert.match(block().props.style.background, /#FFE6E6.*#FFC9C9/)
  assert.ok(!r.text().includes('TR'), 'no plate, no badge')

  r.set(h(FisFiyat, { a: visit }))
  await r.settle()
  text = r.text()
  assert.match(text, /450,00/)
  assert.equal(r.find((node) => /line-through/.test(node.props.className || '')).length, 0, 'a finished visit keeps its price')
  assert.match(text, /60 dk · Kartla ödendi/)
  r.set(h(FisFiyat, { a: { ...visit, status: 'İptal' } }))
  await r.settle()
  assert.equal(r.find((node) => /line-through/.test(node.props.className || '')).length, 1, '391, 650: a cancelled visit shows its price struck')
  assert.match(r.text(), /60 dk · İptal edildi/)
})

test('E25: the history tab draws the receipt; the other tabs keep their card and every action stays', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  has(list, /import FisKarti, \{ DurumHapi, FisAyirici, FisFiyat \} from '\.\/FisKarti'/, 'the import')
  // The generic header stays for the other tabs; the history tab draws the receipt header instead. Below lg the other tabs
  // draw the phone card (RandevuKarti) since the phone-parity pass; from lg it is the generic header as before.
  has(list, /\{pastView \? <FisKarti a=\{a\} owner=\{!!owner\} status=\{String\(delivery\.status \|\| displayStatus\)\} \/> : !wide \? \(\s*<RandevuKarti a=\{a\} owner=\{!!owner\} status=\{String\(displayStatus\)\}/, 'the receipt header replaces the generic one in the history tab; the phone card below lg')
  has(list, /\) : \(\s*<div className="flex flex-wrap items-center gap-x-2 gap-y-1">\s*<strong className="min-w-0 flex-1 break-words">/, 'the generic header from lg')
  has(list, /<\/div>\s*\)\}\s*\{owner && profiles\[a\.mine\] && <CustomerTrust/, 'the generic header closes before the rest of the card')
  // Before the actions: the perforation, then the price beside the actions in one row.
  // Phone parity: below lg the actions of a finished visit fill the row at its end, and icon-only buttons keep their 44 px (YALNIZ_SIMGE).
  has(list, /\{pastView && <FisAyirici \/>\}\s*\{pastView \? \(\s*<div className="flex flex-wrap items-center gap-2 pb-3">\s*<FisFiyat a=\{a\} etiket=\{odemeEtiketleri\(a, labels\)\} \/>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<div className=\{'ml-auto flex flex-wrap items-center gap-1\.5 text-\[12px\] \[&_button\]:px-3 \[&_a\]:px-3' \+ openTop \+ \(owner \? '' : ' lg:ml-0 lg:w-full' \+ \(done \? ' max-lg:w-full max-lg:justify-end' : ''\)\) \+ YALNIZ_SIMGE\}>\{actions\}<\/div>\s*<\/div>\s*\) : \(\s*<div className=\{'flex flex-wrap gap-2' \+ openTop\}>\{actions\}<\/div>\s*\)\}/, 'perforation, then price and actions in one row; the action buttons take the phone padding and text size (652-665), the 44 px target stays')
  // The receipt notches are cut by the card itself (mobile 583: overflow hidden), so the history card clips; the others do not.
  // Phone parity: the other cards take the app's rounded card below lg; the history card clips the perforation notches as before.
  has(list, /className=\{panel\+' focus:ring-2 focus:ring-brand-500 lg:p-5'\+\(pastView\?' overflow-hidden':' max-lg:rounded-3xl'\)\}/, 'the history card clips the perforation notches')
  has(list, /const actions = \(\s*<>\s*\{owner && s === 'Beklemede' && \(/, 'the actions are the same JSX as before, held in one variable')
  // Every action of the history card is still there.
  for (const text of ['Geçmişten kaldır', 'Yeniden Al', '<RatingDialog', '<PaymentStrip', '>Değerlendirildi<', '>Puanlandı<']) assert.ok(list.includes(text), text)
})

test('E25 review: the date block is aria-hidden, so the full date and slot are read beside it, and the services behind "+N" are read after it', async () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  assert.equal(lib.tamTarihYazi('2026-12-10', '10:00-11:00'), '10 Aralık 2026, 10:00-11:00')
  assert.equal(lib.tamTarihYazi('2026-01-05', '09:30'), '5 Ocak 2026, 09:30')
  assert.equal(lib.tamTarihYazi('2026-01-05'), '5 Ocak 2026')
  assert.equal(lib.tamTarihYazi(''), '')
  const r = createRenderer()
  const { default: FisBaslik } = r.load(appPath('profilim/randevular/FisKarti.tsx'))
  const visit = {
    id: 41, status: 'Tamamlandı', appointmentDate: '2026-12-10', timeSlot: '10:00-11:00', serviceName: 'Motor Merkezi',
    vehicleBrand: 'Volkswagen', vehicleModel: 'Golf', vehiclePlate: '34ABC123',
    services: ['Dış Yıkama', 'İç Temizlik', 'Pasta Cila', 'Kuru'], price: 450, duration: 60, paymentMethod: 'card',
  }
  r.set(h(FisBaslik, { a: visit, owner: false, status: 'Tamamlandı' }))
  await r.settle()
  const block = r.find((node) => /tarih-blok/.test(node.props.className || ''))[0]
  assert.equal(block.props['aria-hidden'], true, 'the block stays hidden: its day, month and start are for the eye (302-310)')
  const read = r.find((node) => /\bsr-only\b/.test(node.props.className || '')).map((node) => r.text(node))
  assert.ok(read.includes('10 Aralık 2026, 10:00-11:00'), 'the full date and the whole slot are read: ' + JSON.stringify(read))
  assert.ok(read.includes('Diğer hizmetler: Pasta Cila, Kuru'), 'the services behind "+2" are read: ' + JSON.stringify(read))
  // What the eye sees is the mobile card: one block, two chips, "+2".
  assert.match(r.text(), /10ARA10:00/)
  assert.match(r.text(), /\+2/)
})

test('E25 review: the status pill and the date block read 4.5:1 or more on the light and the dark card, in the mobile tone', () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  const card = read(appPath('profilim/randevular/FisKarti.tsx'))
  // The card is white in the light theme and #0a0a12 in the dark one (panel: bg-white dark:bg-th-bg, globals.css:25). The pill is a
  // 9 % tint of its own colour (mobile 334: durumRenk + '17'), so each background is measured as that tint.
  const LIGHT = '#FFFFFF', DARK = '#0A0A12', TINT = 0x17 / 255
  const rgb = (hex) => hex.replace('#', '').match(/.{2}/g).map((part) => parseInt(part, 16))
  const tint = (surface, colour) => '#' + rgb(surface).map((channel, i) => Math.round(channel * (1 - TINT) + rgb(colour)[i] * TINT).toString(16).padStart(2, '0')).join('')
  const hue = (hex) => {
    const [red, green, blue] = rgb(hex).map((value) => value / 255)
    const max = Math.max(red, green, blue), min = Math.min(red, green, blue)
    if (max === min) return 0
    const d = max - min
    return Math.round(60 * (max === red ? (green - blue) / d + (green < blue ? 6 : 0) : max === green ? (blue - red) / d + 2 : (red - green) / d + 4))
  }
  const hueGap = (a, b) => Math.min(Math.abs(hue(a) - hue(b)), 360 - Math.abs(hue(a) - hue(b)))
  // GecmisRandevuParcalari.tsx 287: iptal -> GR.gul, gelmedi -> GR.turuncu, Tamamlandı -> GR.yesil, every other status -> the colour of
  // its STATUS_CONFIG entry (constants/carwashStatus.ts 60-174; COLORS 12-36). One tone per status, as on the phone.
  const tones = {
    Beklemede: '#FFC507', 'Tarih Belirlendi': '#3B82F6', Onaylandı: '#10B981', Tamamlandı: '#12A150', İptal: '#E5484D', Reddedildi: '#E5484D',
    'İşlem Başladı': '#0EA5A5', 'Araç Hazır': '#0EA5E9', 'Tamamlama Bekleniyor': '#F59E0B', 'Kullanıcı Gelmedi': '#D9730D', 'Ödeme Bekliyor': '#059669',
    'İşlem Bekliyor': '#00695C', Gecikmeli: '#D98A00', Yaklaşıyor: '#4B83D1',
  }
  for (const [status, colour] of Object.entries(tones)) assert.equal(lib.durumRengi(status), colour, 'the mobile tone of ' + status)
  // 286: a status mobile does not know falls back to STATUS_CONFIG['Tamamlandı'], whose colour is #6366F1.
  assert.equal(lib.durumRengi('Bilinmeyen Durum'), '#6366F1', 'the tone of the mobile fallback entry')
  // Why the text is not the tint colour itself: that one fails on the dark card, and for the no-show on the light one.
  assert.ok(contrast('#D9730D', tint(LIGHT, '#D9730D')) < 4.5 && contrast('#00695C', tint(DARK, '#00695C')) < 4.5, 'the single colour of mobile does not reach 4.5 here: the no-show tone on the white card, the pending tone on the dark one')
  for (const [renk, [acik, koyu]] of Object.entries(lib.DURUM_YAZI)) {
    const light = /text-\[(#[0-9A-F]{6})\]/.exec(acik)?.[1], dark = /dark:text-\[(#[0-9A-F]{6})\]/.exec(koyu)?.[1]
    assert.ok(light && dark && acik === 'text-[' + light + ']' && koyu === 'dark:text-[' + dark + ']', 'one light and one dark text class for ' + renk)
    const onLight = contrast(light, tint(LIGHT, renk)), onDark = contrast(dark, tint(DARK, renk))
    assert.ok(onLight >= 4.5 && onDark >= 4.5, renk + ': light ' + onLight.toFixed(2) + ', dark ' + onDark.toFixed(2))
    assert.ok(hueGap(light, renk) <= 12 && hueGap(dark, renk) <= 12, 'the mobile tone is kept for ' + renk)
  }
  for (const status of [...Object.keys(tones), 'Bilinmeyen Durum']) {
    assert.ok(lib.DURUM_YAZI[lib.durumRengi(status)], 'a text colour for ' + status)
  }
  has(card, /<span title=\{etiket\} className=\{kalip \+ yaziAcik \+ ' ' \+ yaziKoyu\} style=\{\{ backgroundColor: renk \+ '17' \}\}/, 'the pill takes its text from the map and keeps the tint')
  // The date block (587-590: GR.metin #5A5A5A) on both ends of every gradient: #5A5A5A reads 4.35:1 on #FFC507.
  assert.ok(contrast('#5A5A5A', '#FFC507') < 4.5)
  for (const [from, to] of Object.values(lib.TARIH_RENK)) for (const end of [from, to]) assert.ok(contrast(lib.TARIH_YAZI, end) >= 4.5, lib.TARIH_YAZI + ' on ' + end)
  has(card, /className="tarih-blok[^"]*" style=\{\{ background: `linear-gradient\(160deg, \$\{from\}, \$\{to\}\)`, color: TARIH_YAZI \}\}/, 'the block colours its day, month and time')
})

test('E25 review: the pill says the mobile label of the status (carwashStatus.ts 60-174): the customer label, the service label for the business, the raw status when unknown', () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  const expected = {
    Beklemede: ['TALEP ALINDI', 'YENİ TALEP'], 'Tarih Belirlendi': ['SERVİS TARİH ÖNERDİ', 'TARİH ÖNERDİNİZ'], Onaylandı: ['ONAYLANDI', 'ONAYLANDI'],
    Tamamlandı: ['TAMAMLANDI', 'TAMAMLANDI'], İptal: ['İPTAL EDİLDİ', 'İPTAL EDİLDİ'], Reddedildi: ['REDDEDİLDİ', 'REDDETTİNİZ'],
    'İşlem Başladı': ['İŞLEM BAŞLADI', 'İŞLEM BAŞLADI'], 'Araç Hazır': ['ARAÇ HAZIR', 'ARAÇ HAZIR'],
    'Tamamlama Bekleniyor': ['TAMAMLAMA BEKLENİYOR', 'MÜŞTERİ ONAYI BEKLENİYOR'], 'Kullanıcı Gelmedi': ['KATILIM SAĞLANAMADI', 'MÜŞTERİ GELMEDİ'],
    'Ödeme Bekliyor': ['TELAFİ BEKLİYOR', 'TELAFİ BEKLİYOR'], 'İşlem Bekliyor': ['İŞLEM BEKLİYOR', 'İŞLEM BEKLİYOR'],
    Gecikmeli: ['GECİKMELİ', 'GECİKMELİ'], Yaklaşıyor: ['YAKLAŞIYOR', 'YAKLAŞIYOR'],
  }
  for (const [status, [customer, service]] of Object.entries(expected)) {
    assert.deepEqual([lib.durumEtiketi(status, false), lib.durumEtiketi(status, true)], [customer, service], status)
  }
  // 286: mobile reads STATUS_CONFIG[a.status] || STATUS_CONFIG['Tamamlandı'], so a status it does not know would read "TAMAMLANDI": wrong
  // information. The web shows the raw status. A conscious difference, written in SCREEN-STATUS.md.
  assert.equal(lib.durumEtiketi('Yeni Durum', false), 'Yeni Durum')
  // The delivery sentence (deliveryView, noShowVisibility.ts 27-31) has the priority in the list and passes as it is.
  assert.equal(lib.durumEtiketi('Teslim durumu inceleniyor', false), 'Teslim durumu inceleniyor')
  // The card maps the status itself, so the list keeps passing delivery.status || displayStatus.
  const card = read(appPath('profilim/randevular/FisKarti.tsx'))
  has(card, /const etiket = durumEtiketi\(status, owner\)/, 'the card names the status')
  has(card, /<span title=\{etiket\} className=/, 'the title carries the whole label')
})

test('E25 review: under the service name the customer card shows the short address (GecmisRandevuParcalari.tsx 60-66, 325-332); the business card shows none', async () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  // 60-66: the quarter without "Mah." and the district: "..., Kazımiye Mah., Çorlu/Tekirdağ" -> "Kazımiye, Çorlu".
  assert.equal(lib.kisaAdres('Özgür Sk. No:12, Kazımiye Mah., Çorlu/Tekirdağ'), 'Kazımiye, Çorlu')
  assert.equal(lib.kisaAdres('Kazımiye Mahallesi, Çorlu/Tekirdağ'), 'Kazımiye, Çorlu', 'the whole word too')
  assert.equal(lib.kisaAdres('Atatürk Cad. 5, , İstanbul/Kadıköy'), 'İstanbul', 'no quarter: the district alone')
  assert.equal(lib.kisaAdres('Sanayi Sitesi, Çorlu'), 'Çorlu', 'no slash: the last part is the district')
  assert.equal(lib.kisaAdres('Yalnız bir parça'), 'Yalnız bir parça')
  assert.equal(lib.kisaAdres(''), '')
  assert.equal(lib.kisaAdres(undefined), '')
  const r = createRenderer()
  const { default: FisBaslik } = r.load(appPath('profilim/randevular/FisKarti.tsx'))
  const visit = {
    id: 41, status: 'Tamamlandı', appointmentDate: '2026-12-10', timeSlot: '10:00-11:00', serviceName: 'Motor Merkezi',
    serviceAddress: 'Özgür Sk. No:12, Kazımiye Mah., Çorlu/Tekirdağ', services: ['Dış Yıkama'], price: 450,
  }
  r.set(h(FisBaslik, { a: visit, owner: false, status: 'TAMAMLANDI' }))
  await r.settle()
  assert.match(r.text(), /Motor Merkezi.*Kazımiye, Çorlu.*TAMAMLANDI/s, 'the address sits between the name and the status pill')
  const rows = () => r.find((node) => node.type === 'span' && /\badres-satir\b/.test(node.props.className || ''))
  assert.equal(rows().length, 1, 'one address row')
  r.set(h(FisBaslik, { a: visit, owner: true, status: 'TAMAMLANDI' }))
  await r.settle()
  assert.equal(rows().length, 0, 'the business card has the customer name on top: no service address under it')
  r.set(h(FisBaslik, { a: { ...visit, serviceAddress: '' }, owner: false, status: 'TAMAMLANDI' }))
  await r.settle()
  assert.equal(rows().length, 0, 'no address, no row (325: !!kisaAdres(...))')
  // The API already sends the address (api/user/appointments/route.ts:295-297); the type carries it.
  has(read(appPath('profilim/randevular/AppointmentList.tsx')), /\n\s+serviceAddress\?: string\n/, 'the appointment type has serviceAddress')
})

test('E25 review: the photo stand-in is the mobile car-wash icon without a disc', () => {
  const card = read(appPath('profilim/randevular/FisKarti.tsx'))
  // Mobile 314-320, 547: the business photo or its stand-in, the app's car-wash in its blue (#3B8FD9) without the blue disc.
  has(card, /<span aria-hidden className="grid size-\[30px\] shrink-0 place-items-center"><MciCarWash size=\{24\} className="text-\[#3B8FD9\]" \/><\/span>/, 'the 30px place without a disc')
  assert.ok(!card.includes('<Droplets'), 'no lucide stand-in is left')
  assert.ok(!/bg-\[#FFC507\]\/60|#5FB3F9\]/.test(card), 'the gold and the blue stand-ins are gone')
})

test('E25 review: the receipt keeps the payment and refund words of the card line it replaced', async () => {
  const lib = load(srcPath('src/lib/fisKarti.ts'))
  const labels = { paid: 'Ödendi', pending: 'Ödeme bekliyor', refunded: 'İade edildi', partial_refund: 'Kısmi iade', requested: 'İade talebi alındı', completed: 'İade tamamlandı', failed: 'Başarısız' }
  // "Kartla ödendi" already sits under the price (293-295): the paid word is left out only then.
  assert.equal(lib.odemeEtiketleri({ status: 'Tamamlandı', paymentMethod: 'card', paid: 'paid', refund: '' }, labels), '')
  assert.equal(lib.odemeEtiketleri({ status: 'Tamamlandı', paymentMethod: 'cash', paid: 'paid', refund: '' }, labels), 'Ödendi')
  assert.equal(lib.odemeEtiketleri({ status: 'Tamamlandı', paymentMethod: 'wallet', paid: 'paid', refund: '' }, labels), 'Ödendi')
  assert.equal(lib.odemeEtiketleri({ status: 'Tamamlandı', paymentMethod: 'card', paid: 'paid', refund: 'requested' }, labels), 'İade talebi alındı')
  assert.equal(lib.odemeEtiketleri({ status: 'Tamamlandı', paymentMethod: 'card', paid: 'pending', refund: '' }, labels), 'Ödeme bekliyor')
  assert.equal(lib.odemeEtiketleri({ status: 'İptal', paymentMethod: 'card', paid: 'refunded', refund: 'refunded' }, labels), 'İade edildi', 'the same word twice is said once')
  const r = createRenderer()
  const { FisFiyat } = r.load(appPath('profilim/randevular/FisKarti.tsx'))
  const visit = { id: 41, status: 'Tamamlandı', price: 450, duration: 60, paymentMethod: 'card' }
  r.set(h(FisFiyat, { a: visit, etiket: 'İade talebi alındı' }))
  await r.settle()
  assert.match(r.text(), /60 dk · Kartla ödendi · İade talebi alındı/)
  r.set(h(FisFiyat, { a: visit }))
  await r.settle()
  assert.match(r.text(), /60 dk · Kartla ödendi/)
  has(read(appPath('profilim/randevular/AppointmentList.tsx')), /<FisFiyat a=\{a\} etiket=\{odemeEtiketleri\(a, labels\)\} \/>/, 'the list passes the words')
})

test('E25 review: the receipt parts share the left edge of the card, the perforation spans it, and a long status is cut only for the eye', () => {
  const card = read(appPath('profilim/randevular/FisKarti.tsx'))
  // The card is p-4 (panel); the receipt adds no side padding of its own, so the date block, the price and the payment line start together (585: padding 12 of the mobile card, which has none).
  has(card, /className="flex gap-3 pt-3 pb-2\.5"/, 'the header has no side padding')
  // 259-269, 635-646: the dashes run between two 16 px notches whose centres sit on the edges of the card; -mx-4 reaches past the panel padding.
  has(card, /<div aria-hidden className="relative -mx-4 h-3\.5">\s*<div className="absolute inset-x-3\.5 top-1\/2 border-t border-dashed[^"]*" \/>\s*<span className="absolute -left-2 top-1\/2 size-4 -translate-y-1\/2 rounded-full[^"]*" \/>\s*<span className="absolute -right-2 top-1\/2 size-4 -translate-y-1\/2 rounded-full[^"]*" \/>\s*<\/div>/, 'the perforation')
  // 334-336, 598-599: one line in a 112 px pill; carwashStatus.ts:135 says "KATILIM SAĞLANAMADI" for a no-show, longer than the web text, so the phone cuts it too.
  has(card, /const kalip = !tur\s*\? '[^\n]*\n\s*: 'inline-flex max-w-\[112px\] shrink-0 items-center gap-\[3px\] rounded-full px-\[7px\] py-\[3\.5px\] text-\[9\.5px\] font-semibold '\n/, 'the pill keeps its whole text (title and DOM) inside the mobile width')
  has(card, /<span className=\{tur && 'truncate'\}>\{etiket\}<\/span>/, 'only the drawing is cut')
})

// ---------------------------------------------------------------- E38
test('E38: typeback.webp is in public and painted behind the "Hizmetlerimiz" section only (ServiceTypeSelection.tsx 2161-2166, 2829-2833)', () => {
  const image = webp('public/typeback.webp')
  assert.deepEqual([image.animated, image.width, image.height], [false, 1024, 1024])
  assert.ok(image.bytes < 120000, 'the 137 KB PNG became a smaller WebP')
  const pageFile = appPath('hizmet-sec/page.tsx')
  const page = read(pageFile)
  has(page, /<section aria-label="Hizmetlerimiz" className="relative isolate">\s*<span aria-hidden className="pointer-events-none absolute -inset-4 -z-10 bg-\[url\('\/typeback\.webp'\)\] bg-\[length:512px\] opacity-10" \/>/, 'the pattern behind the section')
  assert.equal(count(page, /typeback\.webp/g), 1, 'the resource is referenced once on the page')
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])
  for (const file of walk('src').filter((name) => /\.tsx?$/.test(name) && path.resolve(name) !== pageFile)) {
    assert.ok(!read(file).includes('typeback'), 'typeback is not painted in ' + file)
  }
})

// ---------------------------------------------------------------- E42
test('E42: the centre button has the rotating airound frame of the app, a still frame under prefers-reduced-motion (_layout.tsx 202-229, 736-751)', () => {
  const ring = webp('public/airound.webp')
  assert.deepEqual([ring.animated, ring.width, ring.height], [true, 150, 148], 'the mobile file: 384 frames of 150x148 with alpha')
  // Re-encoded with the installed sharp (0.35.6): all 384 frames in order, the source delays, loop 0, alpha; lossy q30, lossless alpha
  // (669,196 B, 41 % smaller than the 1,142,394 B source; frame 96 checked against the source at 150 px). The 250 KB target is not
  // reachable with sharp: every 2nd frame gives 343 KB at 12 fps, q15 544 KB with visibly thinner, paler arcs; a smaller canvas encodes
  // larger (anti-aliased thin arcs), so the canvas stays 150x148.
  assert.ok(ring.bytes < 700000, 'under 700 KB: ' + ring.bytes)
  const still = webp('public/airound-still.webp')
  assert.deepEqual([still.animated, still.width, still.height], [false, 150, 148], 'its first frame, for reduced motion')
  const tabs = read(srcPath('src/components/layout/MobileTabs.tsx'))
  has(tabs, /export const AIR_IMAGE = '\/airound\.webp'/, 'AIR_IMAGE')
  has(tabs, /export const AIR_STILL_IMAGE = '\/airound-still\.webp'/, 'AIR_STILL_IMAGE')
  // 202-204: the grey 59px circle with the 3px yellow ring (736-741: the circle is the positioned parent of the frame); 206-219: airound behind the robot, 65px, 80 % opaque; 221-227: the robot on top.
  has(tabs, /<span className="relative flex shrink-0 items-center justify-center w-\[59px\] h-\[59px\] mb-1\.5 rounded-full bg-\[#5A5A5A\] ring-\[3px\] ring-\[#FFC507\] shadow-md">\s*<picture>\s*<source media="\(prefers-reduced-motion: reduce\)" srcSet=\{AIR_STILL_IMAGE\} \/>\s*<Image src=\{AIR_IMAGE\} alt="" width=\{65\} height=\{65\} unoptimized className="pointer-events-none absolute -inset-\[3px\] rounded-full object-cover opacity-80" \/>\s*<\/picture>\s*<Image src=\{ASSISTANT_IMAGE\} alt="" width=\{44\} height=\{44\} unoptimized className="relative z-\[2\]" \/>\s*<\/span>/, 'ring picture, then the robot, inside the circle')
  // The file animates itself (expo-image plays it on the phone): no CSS spin on top, so reduced motion is one still frame.
  assert.ok(!tabs.includes('animate-spin'), 'no CSS rotation beside the animated file')
  assert.equal(count(tabs, /<picture>\s*<source/g), 1, 'one picture element: the browser loads one of the two files by the media query')
  // The picture sits inside Robot(), the one piece both centre items draw (PanelItem's link and QuickButton).
  assert.equal(count(tabs, /<Robot \/>/g), 2, 'the link and the quick-messages button')
  assert.ok(tabs.indexOf('function Robot()') < tabs.indexOf('function QuickButton()'))
  has(tabs, /export const ASSISTANT_IMAGE = '\/testbott\.webp'/, 'the robot itself is unchanged')
})

// ---------------------------------------------------------------- E53
test('E53: the master card is the golden gradient with a bell that swings on change, and every category card has its icon (NotificationSettings.tsx 224-229, 279-355)', () => {
  const page = read(appPath('profilim/tercihler/page.tsx'))
  // 302-306: enabled #FFD32E -> #FFC507; disabled grey. 331-339: the title and the line under it.
  has(page, /className=\{'rounded-2xl p-4 bg-gradient-to-br ' \+ \(prefs\.masterEnabled \? 'from-\[#FFD32E\] to-\[#FFC507\] text-\[#1A1A1A\]' : 'from-\[#6B7280\] to-\[#4B5563\] text-white'\)\}/, 'the master card gradient')
  has(page, /<span className=\{'grid size-12 shrink-0 place-items-center motion-safe:transition-transform motion-safe:duration-300 ' \+ \(prefs\.masterEnabled \? 'motion-safe:scale-110' : 'motion-safe:rotate-\[15deg\] motion-safe:scale-90'\)\}>/, 'the bell, without a disc')
  // The account panel paints every label text-th-fg-sub (globals.css:647-649), a rule the section's text utility cannot beat: the label sets its own colour.
  has(page, /<label className="flex items-center gap-3 cursor-pointer" style=\{\{ color: prefs\.masterEnabled \? '#1A1A1A' : '#FFFFFF' \}\}>/, 'the label itself carries the card colour')
  // The app's icons (components/icons/mobil): the bell 30px on the phone, 36px from lg.
  has(page, /\{prefs\.masterEnabled \? <MciBellRing className="size-\[30px\] lg:size-9" aria-hidden \/> : <MciBellOff className="size-\[30px\] lg:size-9" aria-hidden \/>\}/, 'bell on, bell off')
  // 224-229: the category icon; on the phone in the app's tinted disc (gold when on, grey when off), from lg without a disc as before.
  has(page, /<span aria-hidden className=\{'grid size-\[38px\] shrink-0 place-items-center rounded-full ' \+ \(on \? 'text-\[#FFC507\] max-lg:bg-\[#FFC507\]\/15 lg:text-th-fg' : 'text-th-fg-sub max-lg:bg-mobile-line-soft dark:max-lg:bg-th-overlay\/10'\)\}>/, 'the category icon')
  const icons = /const CATEGORY_ICONS: Record<string, LucideIcon> = \{([^}]+)\}/.exec(page)
  assert.ok(icons, 'the icon map')
  const { visibleCategories } = load(srcPath('src/lib/prefsRules.ts'))
  for (const owner of [false, true]) for (const { id } of visibleCategories(true, owner)) assert.match(icons[1], new RegExp('\\b' + id + ':'), 'an icon for ' + id + (owner ? ' (owner)' : ''))
  // mobile 93, 105, 117, 128, 138, 169: the app's own icons now.
  assert.match(icons[1], /appointments: MciCalendarClock,/)
  assert.match(icons[1], /vehicle_reminders: MciCarClock,/)
  assert.match(icons[1], /service_updates: MciCarWrench,/)
  assert.match(icons[1], /promotions: MciTagHeart,/)
  assert.match(icons[1], /spare_parts: MciCogCounterclockwise,/)
  assert.match(icons[1], /system: MciCashCheck,/)
})

test('E53: the text of the master card reads at 4.5:1 or more on both ends of its gradient, in both states', () => {
  // Mobile puts white on gold (#FFFFFF on #FFC507) and on #9CA3AF: neither reaches 4.5, so those pairs were not copied.
  assert.ok(contrast('#FFD32E', '#1A1A1A') >= 4.5 && contrast('#FFC507', '#1A1A1A') >= 4.5, 'enabled: dark text on gold')
  assert.ok(contrast('#6B7280', '#FFFFFF') >= 4.5 && contrast('#4B5563', '#FFFFFF') >= 4.5, 'disabled: white on the darker grey')
  assert.ok(contrast('#FFC507', '#FFFFFF') < 4.5 && contrast('#9CA3AF', '#FFFFFF') < 4.5, 'the mobile pairs do not reach 4.5: this is why they were not copied')
  const page = read(appPath('profilim/tercihler/page.tsx'))
  has(page, /text-\[#1A1A1A\]/, 'dark text on gold')
  assert.ok(!page.includes('from-[#9CA3AF]'), 'the light grey of mobile is not used with white text')
})
