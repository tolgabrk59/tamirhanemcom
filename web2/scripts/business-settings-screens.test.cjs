// P16-2: business info, prices, amenities and working hours. The tab, the server and the renderer come from business-routes.test.cjs.
// Run: node --test scripts/business-settings-screens.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { W } = require('./business-routes.test.cjs')
const React = require('react')
const ts = require('typescript')
const { open: openTab, checkFrame, record, body, WEEK } = require('./business-routes.test.cjs')
const { srcPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const INFO = '/isletmem/servis-bilgileri', PRICES = '/isletmem/fiyatlar', PERKS = '/isletmem/imkanlar', HOURS = '/isletmem/calisma-saatleri'
/** A business open every day: the closed-hours screen picks today first and WEEK closes Sunday, so the day of the run must not matter. */
const OPEN_WEEK = Object.fromEntries(Object.keys(WEEK).map(day => [day, WEEK.monday]))

/** The tab with the words of these tests: named buttons, the result window and the open sheet. The map is a stand-in. */
async function open(url, options = {}) {
  const maps = []
  // The pages' icons are the mobile set; the real index compiles 500+ icon files on every tab, which ran this file past its time limit.
  const icons = new Proxy({}, { get: (_, key) => 'svg-' + String(key) })
  const w = await openTab(url, { ...options, stubs: { 'next/dynamic': { default: () => props => { maps.push(props); return React.createElement('x-map') } }, '@/components/icons': icons, '@/components/icons/mobil': icons, ...options.stubs } })
  const { r } = w
  const buttons = label => r.find(node => node.type === 'button' && (node.props['aria-label'] ?? r.text(node).trim()) === label)
  const inside = type => (node, parents) => parents.some(parent => parent.type === type || parent.props.role === type)
  return Object.assign(w, {
    buttons,
    map: () => r.find(node => node.type === 'x-map').length ? maps.at(-1) : undefined,
    async click(label) {
      const found = buttons(label)
      assert.equal(found.length, 1, 'button ' + label)
      assert.ok(!found[0].props.disabled, 'enabled button ' + label)
      found[0].props.onClick()
      await r.settle()
    },
    async fill(name, value) { r.type(name, value); await r.settle() },
    async submit() { await r.submit(); await r.settle() },
    alert() {
      const [box] = r.find(node => node.props.role === 'alertdialog')
      return box && [r.text(box.children.find(node => node.type === 'h2')), r.text(box.children.find(node => node.type === 'p'))]
    },
    sheet: () => r.find((node, parents) => node.type === 'h2' && inside('dialog')(node, parents)).map(node => r.text(node))[0],
    sheetError: () => r.find((node, parents) => node.props.role === 'alert' && inside('dialog')(node, parents)).map(node => r.text(node))[0],
    has: text => r.text().includes(text),
  })
}
const before = (w, ...texts) => {
  const at = texts.map(text => w.r.text().indexOf(text))
  assert.ok(at.every(index => index >= 0), JSON.stringify([texts, at]))
  assert.deepEqual(at, [...at].sort((a, b) => a - b), texts.join(' < '))
}

test('pages: owner frame, one title, open sections and Geri', async () => {
  for (const page of [
    ['servis-bilgileri', 'Servis Profilini Düzenle', 'Servis bilgilerinizi güncelleyin'],
    ['fiyatlar', 'Hizmetler ve Fiyatlar', '1 hizmet seçili'],
    ['imkanlar', 'Servis İmkanları', '1 / 12 aktif'],
    ['calisma-saatleri', 'Çalışma Saatleri', 'Randevu alınabilecek saatler'],
  ]) await checkFrame(...page)
})

test('every control has a name on every page and in every window', async () => {
  const check = (w, where) => {
    for (const node of w.r.find(node => /^(input|select|textarea)$/.test(node.type))) assert.ok(w.r.labelOf(node).trim(), where + ': ' + node.props.name)
    for (const node of w.r.find(node => node.type === 'button')) assert.ok((node.props['aria-label'] ?? w.r.text(node)).trim(), where + ': button')
    for (const node of w.r.find(node => node.type === 'dialog')) assert.ok(node.props['aria-labelledby'] || node.props['aria-label'], where + ': dialog')
  }
  for (const url of [INFO, PRICES, PERKS, HOURS]) check(await open(url), url)
  for (const label of ['Servis Adını Düzenle', 'Telefon Numarasını Düzenle', 'Adres Düzenle', 'Hizmetleri Seç']) {
    const w = await open(INFO)
    await w.click(label)
    assert.equal(w.sheet(), label)
    check(w, label)
  }
})

// ---- Servis bilgileri ----
const SAVED = { name: 'Oto 12', location: 'Kadıköy', phone: 905321234567, latitude: 40.98, longitude: 29.02, available: true, categories: [3] }

test('E18-01 E18-05 E18-06: rows in the mobile order, with the phone format and Belirtilmemiş', async () => {
  const w = await open(INFO)
  before(w, 'Profil fotoğrafınızı güncellemek için kamera simgesine dokunun', 'Servis Adı', 'Oto 12', 'Telefon Numarası', '+90 532 123 45 67', 'Adres', 'Kadıköy', 'Müsaitlik', 'Müsait',
    'Hizmetler ve Fiyatlar', 'Sunduğunuz hizmetleri seçin ve fiyatlandırın', 'Servis İmkanları', 'WiFi, otopark, çay/kahve ve diğer özellikler', 'Kaydet', 'Galeri (2/30)')
  assert.deepEqual(w.r.find(node => node.type === 'a').map(node => node.props.href), [PRICES, PERKS])
  assert.equal(w.r.find(node => /^(latitude|longitude)$/.test(node.props.name)).length, 0)
  const empty = await open(INFO, { records: { 12: { name: '', phone: null, location: null, categories: [] } } })
  assert.equal(empty.r.text().split('Belirtilmemiş').length - 1, 4)
})

test('E18-01: a window saves its own field only, without a question, and closes', async () => {
  const w = await open(INFO)
  await w.click('Servis Adını Düzenle')
  await w.fill('name', ' Yeni Ad ')
  await w.submit()
  assert.deepEqual([w.writes, w.asked, w.sheet()], [[body(12, { name: 'Yeni Ad' })], [], undefined])
  assert.ok(w.has('Yeni Ad'))
  await w.click('Telefon Numarasını Düzenle')
  await w.fill('phone', '0533 111 22 33')
  await w.submit()
  assert.deepEqual(w.writes[1], body(12, { phone: 905331112233 }))
  assert.ok(w.has('+90 533 111 22 33'))
  assert.equal(w.sheet(), undefined, 'it does not open again after the read')
})

test('E18-01: İptal drops the draft; an invalid field and a server error stay inside the window with the text', async () => {
  const w = await open(INFO)
  await w.click('Servis Adını Düzenle')
  await w.fill('name', 'Vazgeçilen')
  await w.click('İptal')
  assert.deepEqual([w.sheet(), w.has('Oto 12'), w.has('Vazgeçilen'), w.writes.length], [undefined, true, false, 0])
  await w.click('Servis Adını Düzenle')
  assert.equal(w.r.input('name').props.value, 'Oto 12')
  await w.fill('name', '  ')
  await w.submit()
  assert.deepEqual([w.sheetError(), w.writes.length], ['Servis adı boş olamaz.', 0])
  await w.fill('name', 'Kalan ad')
  w.db.fail = /^PUT/
  await w.submit()
  assert.deepEqual([w.sheet(), w.sheetError(), w.r.input('name').props.value, w.alert()], ['Servis Adını Düzenle', 'Sunucu hatası', 'Kalan ad', undefined])
  await w.click('İptal')
  assert.equal(w.status(), '')
  await w.click('Telefon Numarasını Düzenle')
  assert.equal(w.sheetError(), undefined, 'the error of the last window is gone')
  await w.fill('phone', '')
  await w.submit()
  assert.equal(w.sheetError(), 'Geçerli bir telefon numarası giriniz. (Örnek: 532 123 45 67)')
  w.db.fail = null
  await w.fill('phone', '532 000 00 00')
  await w.submit()
  assert.deepEqual([w.sheet(), w.writes.at(-1)], [undefined, body(12, { phone: 905320000000 })])
})

const reply = (json, ok = true) => ({ ok, json: async () => json })
const geocode = answer => ({ fetch: async target => target.startsWith('/api/geocode') ? answer(new URL(target, 'https://example.org').searchParams) : undefined })

test('E18-02: Mevcut Konum fills the place and the short address; only the three address fields are sent', async () => {
  const asked = []
  const w = await open(INFO, geocode(query => { asked.push(Object.fromEntries(query)); return reply({ address: 'Moda Cad. 5, Kadıköy' }) }))
  await w.click('Adres Düzenle')
  await w.click('Mevcut Konum')
  assert.equal(w.r.input('location').props.value, 'Moda Cad. 5, Kadıköy')
  await w.submit()
  assert.deepEqual(asked, [{ lat: '41.500000', lon: '28.500000', format: 'short' }])
  assert.deepEqual(w.writes, [body(12, { location: 'Moda Cad. 5, Kadıköy', latitude: 41.5, longitude: 28.5 })])
})

test('E16-01: without a found address the typed one stays; an empty one becomes Seçilen konum', async () => {
  for (const [typed, shown] of [['Yazdığım adres', 'Yazdığım adres'], ['', 'Seçilen konum']]) {
    const w = await open(INFO, geocode(() => reply({}, false)))
    await w.click('Adres Düzenle')
    await w.fill('location', typed)
    await w.click('Mevcut Konum')
    assert.equal(w.r.input('location').props.value, shown)
    await w.submit()
    assert.deepEqual(w.writes, [body(12, { location: shown, latitude: 41.5, longitude: 28.5 })])
  }
})

test('E18-02: typing during the address search keeps the typed text', async () => {
  let answer
  const w = await open(INFO, geocode(() => new Promise(done => { answer = done })))
  await w.click('Adres Düzenle')
  await w.click('Mevcut Konum')
  await w.submit()
  assert.deepEqual([w.sheetError(), w.writes.length], ['Konum alınıyor, lütfen bekleyin.', 0])
  await w.fill('location', 'Elle yazılan')
  answer(reply({ address: 'Geç gelen' }))
  await w.r.settle()
  assert.equal(w.r.input('location').props.value, 'Elle yazılan')
  assert.equal(w.buttons('Mevcut Konum').length, 1)
})

test('E18-02: the shared map opens on the saved place, beside the sheet, and hands over its choice', async () => {
  const w = await open(INFO)
  await w.click('Adres Düzenle')
  await w.click('Haritadan Seç')
  assert.deepEqual([w.map().start, w.map().fallbackAddress, w.map().shortAddress], [{ latitude: 40.98, longitude: 29.02 }, 'Kadıköy', true])
  assert.equal(w.r.find((node, parents) => node.type === 'x-map' && parents.some(parent => parent.type === 'dialog')).length, 0, 'Escape of the map cannot reach the sheet')
  w.map().onConfirm({ latitude: 40, longitude: 30, address: 'Haritadaki adres' }, false)
  w.map().onClose()
  await w.r.settle()
  assert.deepEqual([w.map(), w.sheet()], [undefined, 'Adres Düzenle'])
  await w.submit()
  assert.deepEqual(w.writes, [body(12, { location: 'Haritadaki adres', latitude: 40, longitude: 30 })])
})

test('E18-02: an address without a place is looked up; nothing found asks for the place', async () => {
  const nowhere = { records: { 12: { latitude: null, longitude: null } } }
  const found = await open(INFO, nowhere)
  await found.click('Adres Düzenle')
  await found.submit()
  assert.deepEqual(found.writes, [body(12, { location: 'Kadıköy', latitude: 39.9, longitude: 32.8 })])
  const lost = await open(INFO, { ...nowhere, ...geocode(() => reply({ message: 'Adres bulunamadı.' }, false)) })
  await lost.click('Adres Düzenle')
  await lost.submit()
  assert.match(lost.sheetError(), /^Konum gerekli: Müşterilerin sizi haritada bulabilmesi için "Mevcut Konum" ya da "Haritadan Seç"/)
  assert.equal(lost.writes.length, 0)
  await lost.fill('location', ' ')
  await lost.submit()
  assert.equal(lost.sheetError(), 'Adres boş olamaz.')
})

test('E18-03: the categories stay, in their own window; a failed list can be read again', async () => {
  let fails = true
  const w = await open(INFO, { fetch: async target => target === '/api/categories' && fails ? reply({ error: true }, false) : undefined })
  assert.ok(w.has('Kategoriler alınamadı'))
  await w.click('Hizmetleri Seç')
  assert.equal(w.buttons('Kaydet').length, 1, 'the page button only: an unread list cannot be saved')
  fails = false
  await w.click('Tekrar dene')
  await w.fill('Detay', true)
  await w.submit()
  assert.deepEqual(w.writes, [body(12, { categories: [3, 4] })])
  assert.ok(w.has('Oto Yıkama, Detay'))
})

test('E39-04 E18-04 E18-09: the switch waits for Kaydet; a missing value is open; success goes back once', async () => {
  const w = await open(PERKS, { records: { 12: { available: null } } })
  await w.go(INFO)
  assert.equal(w.r.input('available').props.checked, true)
  assert.equal(w.r.input('available').props.role, 'switch')
  await w.click('Kaydet')
  assert.deepEqual(w.writes, [body(12, SAVED)])
  assert.deepEqual([w.alert(), w.asked], [['Başarılı', 'Servis bilgileri güncellendi.'], []])
  await w.click('Tamam')
  assert.deepEqual([w.address, w.moves.filter(([kind]) => kind === 'back').length], [PERKS, 1])
  await w.go(INFO)
  await w.fill('available', false)
  assert.deepEqual([w.has('Müsait Değil'), w.asked, w.writes.length], [true, [], 1])
  await w.click('Kaydet')
  assert.deepEqual(w.writes[1], body(12, { ...SAVED, available: false }))
})

test('E18-09: a failed general save stays on the page and keeps the switch', async () => {
  const w = await open(INFO)
  await w.fill('available', false)
  w.db.fail = /^PUT/
  await w.click('Kaydet')
  assert.deepEqual([w.alert(), w.address, w.r.input('available').props.checked], [['Hata', 'Sunucu hatası'], INFO, false])
  await w.click('Tamam')
  assert.deepEqual([w.moves, w.address], [[], INFO])
  const nameless = await open(INFO, { records: { 12: { name: '' } } })
  await nameless.click('Kaydet')
  assert.deepEqual([nameless.alert(), nameless.writes], [['Uyarı', 'Servis adı boş olamaz.'], []])
})

// Backend service.js:6-13 SAHIP_DUZENLEYEBILIR has neither price nor rating (update :47 drops them): the web leaves both out.
test('E18-08: Kaydet leaves price and rating out, even when the loaded service carries them', async () => {
  const w = await open(INFO, { records: { 12: { rating: 4.6 } } })
  await w.click('Kaydet')
  assert.deepEqual(w.writes, [body(12, SAVED)])
  await w.click('Tamam')
})

test('E18-06: the photo is uploaded inside the lock and removed after a question; the gallery keeps working', async () => {
  const w = await open(INFO)
  const file = new w.File('a.webp')
  await w.fill('available', false)
  const free = w.hold(/story-upload/)
  await w.fill('Profil fotoğrafını değiştir', [file])
  assert.deepEqual([w.status(), w.buttons('Kaydet')[0].props.disabled, w.writes], ['Kaydediliyor…', true, []])
  await free()
  assert.deepEqual([w.writes, w.status()], [[body(12, { ProfilePicture: 501 })], 'Profil fotoğrafı güncellendi.'])
  assert.equal(w.r.input('available').props.checked, false, 'the unsaved switch survives')
  await w.click('Profil fotoğrafını kaldır')
  assert.deepEqual(w.alert(), ['Profil Fotoğrafını Kaldır', 'Profil fotoğrafınızı kaldırmak istediğinizden emin misiniz?'])
  await w.click('İptal')
  assert.equal(w.writes.length, 1)
  await w.click('Profil fotoğrafını kaldır')
  await w.click('Kaldır')
  assert.deepEqual([w.writes[1], w.status(), w.buttons('Profil fotoğrafını kaldır').length], [body(12, { ProfilePicture: null }), 'Profil fotoğrafı kaldırıldı.', 0])
  await w.fill('Galeriye fotoğraf ekle', [file, file])
  await w.click('Galeri fotoğrafı 1: Kaldır')
  await w.click('Kaldır')
  assert.deepEqual(w.writes.slice(2).map(write => write[2].data), [{ gallery: [71, 72, 502, 503] }, { gallery: [72, 502, 503] }])
  await w.fill('Galeriye fotoğraf ekle', Array(7).fill(file))
  assert.deepEqual([w.status(), w.writes.length, w.asked], ['En fazla 6 fotoğraf seçebilirsiniz', 4, []])
})

// ---- Fiyatlar ----
const row = (price, duration = 30) => ({ price, duration, active: price > 0 })
const START = record(12).car_wash_pricing
const cards = w => w.r.find(node => node.type === 'button' && 'aria-expanded' in node.props)
const card = (w, name) => {
  const found = cards(w).filter(node => w.r.text(node).startsWith(name))
  assert.equal(found.length, 1, 'card ' + name)
  return found[0]
}
const press = async (w, name) => { card(w, name).props.onClick(); await w.r.settle() }
const PRICE_ERROR = 'Geçerli bir fiyat girin (örn. 500 veya 1.500,50). Ondalık için virgül kullanın; eksi işareti kullanılamaz.'
/** What the field holds now: the state of a controlled field, the typed text of a form field. */
const held = (w, name) => {
  const node = w.r.input(name)
  if ('value' in node.props) return node.props.value
  const form = [...node.parents].reverse().find(parent => parent.type === 'form')
  return w.r.entries(form).find(([key]) => key === node.props.name)[1]
}
/** A real keyboard: one key at a time, each added to what the field made of the keys before it. */
const keys = async (w, name, text) => {
  await w.fill(name, '')
  for (const key of text) await w.fill(name, held(w, name) + key)
}
/** The texts of the review: typed key by key and pasted they used to end in different numbers. */
const TYPED = [
  ['1.234.567', 1234567], ['0.500', 0.5], ['1.500', 1500], ['12,5', 12.5], ['250.5', 250.5], ['12.50', 12.5], ['0.5', 0.5],
  ['1.234.567,89', 1234567.89], ['2500000', 2500000], ['12.345.678,90', 12345678.9], ['99,90', 99.9],
  ['-5', null], ['1,500.00', null], ['1,5,0', null], ['1.2.3', null], ['12.34,5', null],
]

test('E15-01 E15-05 E15-09: fifteen closed cards, counted like mobile; choosing one writes nothing', async () => {
  const w = await open(PRICES, { records: { 12: { car_wash_pricing: { ...START, cam_filmi: { suv: row(0) } } } } })
  assert.deepEqual([cards(w).length, cards(w).some(node => node.props['aria-expanded'] === true)], [15, false])
  assert.ok(w.has('1 hizmet seçili'), 'neither the unknown service nor the one without a price')
  assert.match(w.r.text(card(w, 'Dış Yıkama')), /1 araç tipinde fiyat girildi/)
  assert.doesNotMatch(w.r.text(card(w, 'Cam Filmi')), /Hizmeti eklemek için tıklayın/)
  assert.equal(w.r.text().split('Sunmak istediğiniz hizmetleri seçin ve her araç tipi için fiyat belirleyin. Hizmeti eklemek için tıklayın. Fiyat girilen hizmetler müşterilere gösterilir.').length, 2)
  assert.equal(w.r.text().split('Hizmeti eklemek için tıklayın').length, 2, 'the help is said once, in the notice')
  assert.equal(w.r.find(node => node.type === 'select').length, 0)
  await press(w, 'Motor Yıkama')
  assert.match(w.r.text(card(w, 'Motor Yıkama')), /Fiyat girilmemiş/)
  assert.equal(card(w, 'Motor Yıkama').props['aria-expanded'], false)
  await w.fill('Far Parlatma', true)
  assert.deepEqual([w.has('3 hizmet seçili'), w.writes], [true, []])
})

// P20-7: from lg the cards stand under "Kayıtlı hizmetler" and "Eklenebilecek hizmetler"; the part follows the saved
// prices, never the tick of this visit. Below lg (and before the width is read) there is no heading and the catalogue order.
test('P20-7 from lg two headings by the saved prices; a ticked card keeps its place and moves up once its price is saved; below lg nothing changes', async t => {
  // "Kayıtlı", not "Seçili": the subtitle counts the ticked cards too ("3 hizmet seçili"), the first part holds the saved ones only.
  const TITLES = ['Kayıtlı hizmetler', 'Eklenebilecek hizmetler']
  // The cards brought back on the screen: the id asked from the document and what scrollIntoView was given.
  const watch = w => { const scrolls = []; w.document.getElementById = id => ({ scrollIntoView: how => scrolls.push([id, how]) }); return scrolls }
  const NEAREST = { block: 'nearest', behavior: 'instant' }
  // What is drawn, in the order it is read: the two headings and the name of each card.
  const drawn = w => w.r.find(node => (node.type === 'h2' && TITLES.includes(w.r.text(node))) || (node.type === 'section' && 'aria-label' in node.props))
    .map(node => node.type === 'h2' ? '# ' + w.r.text(node) : node.props['aria-label'])
  const phone = await open(PRICES)
  /** The name of a card -> its key in the catalogue. */
  const keys = Object.fromEntries(Object.entries(phone.r.load(srcPath('src/lib/washCatalog.ts')).SERVICE_LABELS).map(([key, name]) => [name, key]))
  const names = Object.keys(keys)
  assert.deepEqual(drawn(phone), names, 'below lg: no heading, the catalogue order')
  const savedNames = names.filter(name => /araç tipinde fiyat girildi/.test(phone.r.text(card(phone, name))))
  assert.ok(savedNames.length > 0 && savedNames.length < names.length, 'the record has both kinds')
  const rest = names.filter(name => !savedNames.includes(name))

  const queries = []
  globalThis.matchMedia = query => { queries.push(query); return { matches: true, addEventListener() {}, removeEventListener() {} } }
  t.after(() => { delete globalThis.matchMedia })
  const w = await open(PRICES)
  const scrolls = watch(w)
  assert.deepEqual(queries, ['(min-width: 1024px)'])
  assert.deepEqual(drawn(w), ['# ' + TITLES[0], ...savedNames, '# ' + TITLES[1], ...rest], 'from lg: the saved ones, then the rest, each part in the catalogue order')
  const headings = w.r.find(node => node.type === 'h2' && TITLES.includes(w.r.text(node)))
  assert.ok(headings.every(node => node.props.className.split(' ').includes('md:col-span-2')), 'a heading takes the whole row of the grid')
  assert.equal(new Set(headings.map(node => node.parents.at(-1))).size, 1, 'one grid holds both parts: a card changes part without being drawn again')
  assert.ok(!w.r.find(node => /(^|\s|:)order-/.test(node.props.className || '')).length, 'no CSS order: the keyboard follows the screen')
  // Ticked only: selected and open, but still under "Eklenebilecek hizmetler", at its place.
  const moved = rest[1]
  await press(w, moved)
  assert.match(w.r.text(card(w, moved)), /Fiyat girilmemiş/)
  await press(w, moved)
  assert.equal(card(w, moved).props['aria-expanded'], true)
  assert.deepEqual(drawn(w), ['# ' + TITLES[0], ...savedNames, '# ' + TITLES[1], ...rest], 'a tick moves nothing')
  assert.deepEqual(scrolls, [], 'the first load, a tick and an opened card scroll nothing')
  // Its price saved: it moves up, into the catalogue order of the saved part, and stays open.
  await w.click(moved + ', SUV: Fiyat Ekle')
  await w.fill('price', '350')
  await w.submit()
  assert.equal(w.sheet(), undefined, 'the window closed')
  const after = names.filter(name => savedNames.includes(name) || name === moved)
  assert.deepEqual(drawn(w), ['# ' + TITLES[0], ...after, '# ' + TITLES[1], ...rest.filter(name => name !== moved)])
  assert.equal(card(w, moved).props['aria-expanded'], true, 'the open card stays open')
  // The card that changed part is brought back, once, as little as needed and without a smooth scroll; nothing else is.
  assert.deepEqual(scrolls, [['service-' + keys[moved], NEAREST]])
  assert.equal(w.r.find(node => node.type === 'section' && node.props['aria-label'] === moved)[0].props.id, 'service-' + keys[moved], 'the id asked for is the id of the card')
  // A second price on the same card: it stays in its part, nothing scrolls.
  await w.click(moved + ', Pickup: Fiyat Ekle')
  await w.fill('price', '400')
  await w.submit()
  assert.equal(scrolls.length, 1, 'a save that leaves the card in its part scrolls nothing')
  // Removed: back under the second heading, and brought back there.
  await w.fill(moved, false)
  await w.click('Kaldır')
  assert.deepEqual(drawn(w), ['# ' + TITLES[0], ...savedNames, '# ' + TITLES[1], ...rest])
  assert.deepEqual(scrolls.slice(1), [['service-' + keys[moved], NEAREST]], 'the removed card is brought back as well')

  // Below lg the same save moves no card and scrolls nothing.
  delete globalThis.matchMedia
  const small = await open(PRICES)
  const quiet = watch(small)
  await press(small, moved)
  await press(small, moved)
  await small.click(moved + ', SUV: Fiyat Ekle')
  await small.fill('price', '350')
  await small.submit()
  assert.equal(small.sheet(), undefined)
  assert.deepEqual([drawn(small), quiet], [names, []], 'below lg: the catalogue order and no scroll')
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })

  // An empty part has no heading.
  const none = await open(PRICES, { records: { 12: { car_wash_pricing: {} } } })
  assert.deepEqual(drawn(none), ['# ' + TITLES[1], ...names])
  const all = await open(PRICES, { records: { 12: { car_wash_pricing: Object.fromEntries(Object.keys(none.r.load(srcPath('src/lib/washCatalog.ts')).SERVICE_LABELS).map(key => [key, { otomobil: row(100) }])) } } })
  assert.deepEqual(drawn(all), ['# ' + TITLES[0], ...names])
})

test('E15-02 E15-03: four vehicles; the window cleans the text and sends the whole price object once', async () => {
  const w = await open(PRICES)
  await press(w, 'Dış Yıkama')
  assert.equal(w.buttons('Dış Yıkama, Otomobil: 200,00 ₺, 30 dk').length, 1)
  for (const vehicle of ['SUV', 'Minibüs', 'Pickup']) assert.equal(w.buttons(`Dış Yıkama, ${vehicle}: Fiyat Ekle`).length, 1, vehicle)
  await w.click('Dış Yıkama, Otomobil: 200,00 ₺, 30 dk')
  assert.deepEqual([w.sheet(), w.has('Otomobil için fiyat belirle'), w.r.input('price').props.value, w.r.input('duration').props.value], ['Dış Yıkama', true, '200', '30'])
  // The field keeps the typed text without the letters; the minus sign stays and is refused, it never turns into 250,5.
  await w.fill('price', '-250,5 TL')
  assert.equal(w.r.input('price').props.value, '-250,5')
  await w.fill('duration', '')
  await w.submit()
  assert.deepEqual([w.writes, w.sheet(), w.sheetError()], [[], 'Dış Yıkama', PRICE_ERROR])
  await w.fill('price', '250,5 TL')
  assert.deepEqual([w.r.input('price').props.value, w.sheetError()], ['250,5', undefined])
  await w.submit()
  assert.deepEqual(w.writes, [body(12, { car_wash_pricing: { ...START, dis_yikama: { otomobil: row(250.5) } } })])
  assert.deepEqual([w.sheet(), w.asked, w.status(), w.buttons('Dış Yıkama, Otomobil: 250,50 ₺, 30 dk').length], [undefined, [], 'Kaydedildi', 1])
  await w.click('Dış Yıkama, Otomobil: 250,50 ₺, 30 dk')
  await w.fill('price', '')
  await w.fill('duration', '0')
  await w.submit()
  assert.deepEqual(w.writes[1][2].data.car_wash_pricing.dis_yikama.otomobil, row(0))
  assert.equal(card(w, 'Dış Yıkama').props['aria-expanded'], true, 'a price of 0 leaves the card open on this visit')
})

test('E15-03: thousands and decimals stay apart, the typed comma keeps its meaning and the saved value comes back unchanged', async t => {
  const w = await open(PRICES)
  await press(w, 'Dış Yıkama')
  const money = value => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + ' ₺'
  let current = 200
  for (const [typed, shown, wanted] of [
    // The field shows what was typed; the number is made once, at the save.
    ['12.345', '12.345', 12345],
    ['12.345,00', '12.345,00', 12345],
    ['1.500', '1.500', 1500],
    ['99,90', '99,90', 99.9],
    ['250.5', '250.5', 250.5],
  ]) {
    await w.click(`Dış Yıkama, Otomobil: ${money(current)}, 30 dk`)
    await w.fill('price', typed)
    assert.equal(w.r.input('price').props.value, shown, typed)
    await w.submit()
    assert.equal(w.writes.at(-1)[2].data.car_wash_pricing.dis_yikama.otomobil.price, wanted, typed)
    current = wanted
  }
  const big = await open(PRICES, { records: { 12: { car_wash_pricing: { dis_yikama: { otomobil: row(1500, 45) } } } } })
  await press(big, 'Dış Yıkama')
  await big.click('Dış Yıkama, Otomobil: 1.500,00 ₺, 45 dk')
  assert.equal(big.r.input('price').props.value, '1500')
  // A saved decimal opens with a comma and goes back as the same number, also one that looks like thousands.
  for (const saved of [250.5, 1.234, 1234567.89]) {
    const again = await open(PRICES, { records: { 12: { car_wash_pricing: { dis_yikama: { otomobil: row(saved, 45) } } } } })
    await press(again, 'Dış Yıkama')
    await again.click(`Dış Yıkama, Otomobil: ${money(saved)}, 45 dk`)
    assert.equal(again.r.input('price').props.value, String(saved).replace('.', ','), String(saved))
    await again.submit()
    assert.equal(again.writes.at(-1)[2].data.car_wash_pricing.dis_yikama.otomobil.price, saved, 'unchanged: ' + saved)
  }
})

test('C2 prices: typed key by key and filled in one piece end in the same text and the same number; a text that is no amount is refused and nothing is sent', async () => {
  for (const [text, wanted] of TYPED) {
    const results = []
    for (const enter of [keys, (w, name, value) => w.fill(name, value)]) {
      const w = await open(PRICES)
      await press(w, 'Dış Yıkama')
      await w.click('Dış Yıkama, Otomobil: 200,00 ₺, 30 dk')
      await enter(w, 'price', text)
      const shown = w.r.input('price').props.value
      await w.submit()
      results.push([shown, w.sheetError(), w.writes.map(write => write[2].data.car_wash_pricing.dis_yikama.otomobil.price)])
    }
    assert.deepEqual(results[0], results[1], 'key by key = in one piece: ' + text)
    assert.deepEqual(results[0], wanted === null ? [text, PRICE_ERROR, []] : [text, undefined, [wanted]], text)
  }
})

/** The service discount window of a business that is no car wash, with one category chosen. */
async function discountWindow(t, rows = []) {
  const w = await open('/isletmem/indirimler', {
    records: { 12: { service_type: 'industrial' } }, stubs: { '../ServiceDiscounts': null },
    answer: ({ target, method }) => !target.startsWith('/api/user/service-discounts') ? undefined
      : target.includes('catalog=categories') ? { data: [{ id: 8, name: 'Fren' }] }
      : target.includes('catalog=') ? { data: ['BMW', 'Ford'] } : method === 'GET' ? { data: rows } : { data: {} },
  })
  t.after(() => w.go('/profilim'))
  return w
}
const openNew = async w => { w.buttons('Yeni İndirim Ekle')[0].props.onClick(); await w.r.settle() }
const DISCOUNT_VALUE = 'İNDİRİM (TL) *', ORIGINAL = 'ORİJİNAL FİYAT (TL)'
const windowError = w => w.r.find((node, parents) => node.props.role === 'alert' && parents.some(parent => parent.type === 'dialog')).map(node => w.r.text(node))[0]
const sent = w => w.writes.filter(write => write[0] !== 'GET').map(write => write[2].data)

test('C2 service discount: both amount fields read key by key like in one piece, by the same rule; no text turns into another number', async t => {
  for (const [text, wanted] of TYPED) {
    const results = []
    for (const enter of [keys, (w, name, value) => w.fill(name, value)]) {
      const w = await discountWindow(t)
      await openNew(w)
      await w.fill('title', 'Fren fırsatı')
      w.r.find(node => node.props.role === 'radio' && w.r.text(node) === 'Sabit Tutar')[0].props.onClick()
      w.r.find(node => node.props.role === 'radio' && w.r.text(node) === 'Fren')[0].props.onClick()
      await w.r.settle()
      // The price is the typed text, the discount is 1: the price field is under test here.
      await enter(w, ORIGINAL, text)
      await w.fill(DISCOUNT_VALUE, '0,25')
      const shown = w.r.input(ORIGINAL).props.value
      assert.doesNotMatch(w.r.text(), /NaN/, text)
      await w.submit()
      results.push([shown, windowError(w), sent(w).map(data => [data.original_price, data.discount_value])])
    }
    assert.deepEqual(results[0], results[1], 'key by key = in one piece: ' + text)
    assert.deepEqual(results[0], wanted === null
      ? [text, 'Orijinal fiyatı geçerli bir tutar olarak girin (örn. 500 veya 1.500,00).', []]
      : [text, undefined, [[wanted, 0.25]]], text)
  }
  // The discount field, by the same rule.
  for (const [text, wanted] of TYPED) {
    const w = await discountWindow(t)
    await openNew(w)
    await w.fill('title', 'Fren fırsatı')
    w.r.find(node => node.props.role === 'radio' && w.r.text(node) === 'Sabit Tutar')[0].props.onClick()
    w.r.find(node => node.props.role === 'radio' && w.r.text(node) === 'Fren')[0].props.onClick()
    await w.r.settle()
    await keys(w, DISCOUNT_VALUE, text)
    assert.equal(w.r.input(DISCOUNT_VALUE).props.value, text)
    assert.doesNotMatch(w.r.text(), /NaN/, text)
    await w.submit()
    assert.deepEqual([windowError(w), sent(w).map(data => data.discount_value)],
      wanted === null ? ['Geçerli bir indirim değeri girin (örn. 20 veya 1.500,00).', []] : [undefined, [wanted]], text)
  }
})

test('C2 service discount: saved amounts open with a comma and are saved as the same numbers when nothing is typed', async t => {
  const saved = { id: 85, title: 'Kış bakımı', description: '', category: { id: 8, name: 'Fren' }, original_price: '1500.50', discount_type: 'fixed_amount', discount_value: 1.234,
    start_date: '2026-12-01T00:00:00.000Z', end_date: '2099-12-31T20:59:59.999Z', is_active: true, views: 0, clicks: 0, vehicle_filter_type: 'all' }
  const w = await discountWindow(t, [saved])
  await w.click('Düzenle')
  assert.deepEqual([w.r.input(ORIGINAL).props.value, w.r.input(DISCOUNT_VALUE).props.value], ['1500,5', '1,234'])
  assert.match(w.r.text(), /İndirimli Fiyat: 1\.499,27 TL/)
  await w.submit()
  assert.deepEqual(sent(w).map(data => [data.original_price, data.discount_value]), [[1500.5, 1.234]])
})

const WASH = { dis_yikama: { otomobil: row(2000) } }
const campaignForm = () => open('/isletmem/indirimler/yeni', { records: { 12: { car_wash_pricing: WASH } } })
const boxError = w => { const found = w.alert(); return found && found[1] }
async function campaignReady(w, kind) {
  w.r.find(node => node.type === 'button' && w.r.text(node).startsWith('Otomatik'))[0].props.onClick({ preventDefault() {} })
  await w.r.settle()
  w.r.press('Görseli Oluştur')
  await w.r.settle()
  w.r.type('title', 'KIŞ'); w.r.type('services', true, 'dis_yikama')
  for (const key of ['percentage', 'fixed_amount']) w.r.type('discount_type', key === kind, key)
  await w.r.settle()
}

test('C1 campaign: "12,5" is 12.5 percent and "1.500" is 1500 TL, typed key by key or in one piece; the preview never shows NaN', async () => {
  for (const [kind, text, wanted, preview] of [
    ['percentage', '12,5', 12.5, /Dış Yıkama: 2\.000,00 ₺ 1\.750,00 ₺/],
    ['fixed_amount', '1.500', 1500, /Dış Yıkama: 2\.000,00 ₺ 500,00 ₺/],
    ['fixed_amount', '1.234,56', 1234.56, /Dış Yıkama: 2\.000,00 ₺ 765,44 ₺/],
    ['percentage', '12.5', 12.5, /Dış Yıkama: 2\.000,00 ₺ 1\.750,00 ₺/],
  ]) {
    const results = []
    for (const byKey of [true, false]) {
      const w = await campaignForm()
      await campaignReady(w, kind)
      if (byKey) {
        // Every text on the way ("1", "12", "12,", "1.", "1.5" ...) draws a preview without NaN.
        await w.fill('discount_value', '')
        for (const key of text) {
          await w.fill('discount_value', held(w, 'discount_value') + key)
          assert.doesNotMatch(w.r.text(), /NaN/, kind + ' ' + held(w, 'discount_value'))
        }
      } else await w.fill('discount_value', text)
      assert.equal(held(w, 'discount_value'), text)
      assert.match(w.r.text(w.r.find(node => node.type === 'aside')[0]), preview, kind + ' ' + text)
      await w.submit()
      results.push([boxError(w), w.writes.map(write => [write[2].data.discount_type, write[2].data.discount_value])])
    }
    assert.deepEqual(results[0], results[1], 'key by key = in one piece: ' + text)
    assert.deepEqual(results[0][1], [[kind, wanted]], text)
  }
})

test('C1 campaign: a text that is no amount is refused in words, nothing is sent and the preview has no NaN', async () => {
  for (const text of ['-5', '1,500.00', '1,5,0', '1.2.3', '12,5 abc,', '', ',5']) {
    const w = await campaignForm()
    await campaignReady(w, 'percentage')
    await keys(w, 'discount_value', text)
    assert.doesNotMatch(w.r.text(), /NaN/, text)
    await w.submit()
    assert.deepEqual([w.alert(), w.writes], [['Hata Oluştu', 'Geçerli bir indirim değeri girin'], []], text)
  }
  // A saved value opens as its own number and is sent unchanged.
  const saved = await open('/isletmem/indirimler/5', { records: { 12: { car_wash_pricing: WASH } }, campaigns: [{ id: 5, service: { id: 12 }, title: 'ESKİ', is_active: true, campaign_type: 'first_wash',
    discount_type: 'percentage', discount_value: 12.5, start_date: '2099-01-01', end_date: '2099-02-01', applicable_car_wash_services: ['dis_yikama'], story_background_key: 'bg_1' }] })
  assert.equal(held(saved, 'discount_value'), '12,5')
  await saved.submit()
  assert.deepEqual(saved.writes.map(write => write[2].data.discount_value), [12.5])
})

test('E15-03: İptal writes nothing; a failed save keeps the window, the text and shows the error in it', async () => {
  const w = await open(PRICES)
  await press(w, 'Dış Yıkama')
  await w.click('Dış Yıkama, SUV: Fiyat Ekle')
  await w.fill('price', '300')
  await w.click('İptal')
  assert.deepEqual([w.writes, w.sheet()], [[], undefined])
  await w.click('Dış Yıkama, SUV: Fiyat Ekle')
  assert.equal(w.r.input('price').props.value, '')
  await w.fill('price', '250,5')
  w.db.fail = /^PUT/
  await w.submit()
  assert.deepEqual([w.sheet(), w.sheetError(), w.r.input('price').props.value, w.alert()], ['Dış Yıkama', 'Sunucu hatası', '250,5', undefined])
  w.db.fail = null
  await w.submit()
  assert.deepEqual([w.sheet(), w.writes.length], [undefined, 2])
})

test('E15-06: Tümüne Uygula asks in a window; without a car price it only warns', async () => {
  const w = await open(PRICES, { records: { 12: { car_wash_pricing: { dis_yikama: { otomobil: row(250) }, cam_filmi: { suv: row(90) } } } } })
  await press(w, 'Dış Yıkama')
  await w.click('Otomobil fiyatını tümüne uygula')
  assert.deepEqual(w.alert(), ['Tümüne Uygula', 'Otomobil fiyatı (250,00 ₺) tüm araç tiplerine uygulanacak.'])
  await w.click('Vazgeç')
  assert.equal(w.writes.length, 0)
  await w.click('Otomobil fiyatını tümüne uygula')
  await w.click('Uygula')
  const every = Object.fromEntries(['otomobil', 'suv', 'minibus', 'pickup'].map(type => [type, row(250)]))
  assert.deepEqual([w.writes, w.asked], [[body(12, { car_wash_pricing: { dis_yikama: every, cam_filmi: { suv: row(90) } } })], []])
  await press(w, 'Dış Yıkama')
  await press(w, 'Cam Filmi')
  await w.click('Otomobil fiyatını tümüne uygula')
  assert.deepEqual([w.alert(), w.status(), w.writes.length], [undefined, 'Önce otomobil fiyatını girin', 1])
})

test('E15-08: the box removes a service after a question; a failed save keeps it; an unsaved choice needs no request', async () => {
  const w = await open(PRICES)
  await w.fill('Dış Yıkama', false)
  assert.deepEqual(w.alert(), ['Hizmeti Kaldır', '"Dış Yıkama" hizmetini kaldırmak istediğinize emin misiniz? Bu hizmet için girilen tüm fiyatlar silinecek.'])
  await w.click('İptal')
  assert.deepEqual([w.writes, w.r.input('Dış Yıkama').props.checked], [[], true])
  w.db.fail = /^PUT/
  await w.fill('Dış Yıkama', false)
  await w.click('Kaldır')
  assert.deepEqual([w.r.input('Dış Yıkama').props.checked, w.status()], [true, 'Sunucu hatası'])
  w.db.fail = null
  await w.fill('Dış Yıkama', false)
  await w.click('Kaldır')
  assert.deepEqual(w.writes.at(-1), body(12, { car_wash_pricing: { ic_yikama: START.ic_yikama } }), 'the unknown service stays')
  assert.deepEqual([w.r.input('Dış Yıkama').props.checked, w.has('0 hizmet seçili')], [false, true])
  const count = w.writes.length
  await w.fill('Cam Filmi', true)
  await w.fill('Cam Filmi', false)
  await w.click('Kaldır')
  assert.deepEqual([w.r.input('Cam Filmi').props.checked, w.writes.length], [false, count])
})

test('E15-04: Kaydet in the title sends the prices; the lock lasts until they are read again', async () => {
  const w = await open(PRICES)
  await w.click('Kaydet')
  assert.deepEqual([w.writes, w.asked, w.status()], [[body(12, { car_wash_pricing: START })], [], 'Kaydedildi'])
  await press(w, 'Dış Yıkama')
  const free = w.hold(/^GET services\/12$/)
  await w.click('Kaydet')
  w.db.services[12].car_wash_pricing.motor = { otomobil: row(90, 15) } // another device
  for (const node of [...w.buttons('Kaydet'), ...cards(w), ...w.buttons('Dış Yıkama, SUV: Fiyat Ekle'), w.r.input('Dış Yıkama')]) assert.equal(node.props.disabled, true)
  await free()
  await w.click('Dış Yıkama, SUV: Fiyat Ekle')
  await w.fill('price', '260')
  await w.submit()
  const sent = w.writes[2][2].data.car_wash_pricing
  assert.deepEqual([sent.motor.otomobil.price, sent.dis_yikama.suv.price], [90, 260])
})

// ---- İmkânlar ----
const NAMES = {
  has_waiting_room: 'Bekleme Salonu', has_tea_coffee: 'Çay / Kahve İkramı', has_wifi: 'Ücretsiz WiFi', has_tv: 'TV', has_ac: 'Klima', has_toilet: 'Tuvalet', has_parking: 'Otopark',
  accepts_online_payment: 'Online Ödeme', accepts_credit_card: 'Kredi Kartı', has_valet_service: 'Vale / Gel-Al Hizmeti', accepts_walk_in: 'Randevusuz Müşteri', is_open_24_7: '7/24 Açık',
}
const perks = (patch = {}) => ({ ...Object.fromEntries(Object.keys(NAMES).map(key => [key, key === 'has_wifi'])), ...patch })
const every = value => Object.fromEntries(Object.keys(NAMES).map(key => [key, value]))
const clock = t => { t.mock.timers.enable({ apis: ['setTimeout'] }); return async (w, ms) => { t.mock.timers.tick(ms); await w.r.settle() } }

test('a save sent while leaving shows no success on the next page; a failure names the business', async t => {
  for (const fails of [false, true]) {
    t.mock.timers.reset(); clock(t)
    const w = await open(PERKS)
    if (fails) w.db.fail = /^PUT/
    await w.fill('has_tv', true)
    await w.go(PRICES)
    assert.equal(w.writes.length, 1)
    assert.deepEqual([w.status(), w.alert()], fails ? ['', ['Kaydetme hatası', 'Oto 12 işletmesinin imkânları kaydedilemedi.']] : ['', undefined])
  }
})

test('gallery: over 30 is refused before any upload and says how many more fit', async () => {
  const w = await open(INFO, { records: { 12: { gallery: Array.from({ length: 28 }, (_, i) => ({ id: 100 + i, url: '/' + i + '.webp' })) } } })
  const file = new w.File('a.webp')
  await w.fill('Galeriye fotoğraf ekle', Array(5).fill(file))
  assert.deepEqual([w.status(), w.calls.filter(call => call.target.includes('story-upload')).length, w.writes.length], ['Galeri en fazla 30 fotoğraf olabilir; 2 fotoğraf daha ekleyebilirsiniz.', 0, 0])
  await w.fill('Galeriye fotoğraf ekle', [file, file])
  assert.equal(w.writes[0][2].data.gallery.length, 30)
  assert.equal(w.has('Galeri (30/30)'), true)
})

test('radio groups: one tab stop, the arrows, Home and End choose, disabled ones are skipped, the chosen one scrolls into view', async () => {
  const w0 = await open(PERKS, { records: { 12: { working_hours: OPEN_WEEK } } })
  const { radioGroupProps } = w0.r.load(path.join(W, 'PanelClosedHours.tsx'))
  const checked = [true, false, false, true, false]
  const made = checked.map((_, at) => ({
    at, clicks: 0, scrolled: 0, tabIndex: 9, disabled: at === 3,
    getAttribute: () => String(checked[at]), focus() { w0.document.activeElement = this },
    click() { this.clicks++; checked.fill(false); checked[at] = true }, scrollIntoView() { this.scrolled++ },
  }))
  const group = { querySelectorAll: () => made.filter(node => !node.disabled) }
  const props = radioGroupProps()
  props.ref(group)
  assert.deepEqual(made.map(node => node.tabIndex), [0, -1, -1, 9, -1], 'the chosen one, else the first; disabled ones are left alone')
  const key = async (from, name) => { w0.document.activeElement = made[from]; props.onKeyDown({ key: name, preventDefault() {} }); await w0.r.settle() }
  await key(0, 'ArrowRight')
  assert.deepEqual([w0.document.activeElement.at, made[1].clicks, made[1].tabIndex, made[1].scrolled], [1, 1, 0, 1])
  await key(1, 'End')
  assert.equal(w0.document.activeElement.at, 4, 'the disabled one is skipped')
  await key(4, 'ArrowDown')
  assert.equal(w0.document.activeElement.at, 0, 'wraps round')
  await key(0, 'ArrowLeft')
  assert.equal(w0.document.activeElement.at, 4)
  await key(4, 'Home')
  assert.deepEqual([w0.document.activeElement.at, made[3].clicks], [0, 0])
  await key(0, 'x')
  assert.equal(w0.document.activeElement.at, 0, 'other keys are left to the page')
  await w0.go('/isletmem/kapali-saatler')
  const has = name => w0.r.find(node => node.props.role === 'radiogroup' && node.props['aria-label'] === name && typeof node.props.onKeyDown === 'function').length
  assert.deepEqual([has('Gün'), has('Başlangıç'), has('Bitiş')], [1, 1, 0])
  await w0.r.find(node => node.props.role === 'radio' && w0.r.labelOf(node).startsWith('Başlangıç'))[0].props.onClick()
  await w0.r.settle()
  assert.equal(has('Bitiş'), 1)
  // The discount editor opens from its own list (service-discounts probe); here its source is checked.
  const source = fs.readFileSync(path.join(W, 'ServiceDiscounts.tsx'), 'utf8')
  assert.equal((source.match(/\{\.\.\.radioGroupProps\(\)\} role="radiogroup"/g) || []).length, 3)
  assert.equal((source.match(/type="number"/g) || []).length, 0, 'amounts are text with a decimal keyboard')
})

test('E17-01 E17-02 E17-03 E17-06 E17-P16-01: three groups with twelve switches, and the counters count them', async () => {
  const w = await open(PERKS)
  const switches = w.r.find(node => node.props.role === 'switch')
  assert.deepEqual(switches.map(node => [node.props.name, node.props['aria-label']]), Object.entries(NAMES))
  before(w, 'Tümünü Aç', 'Müşterilerinize sunduğunuz imkanları işaretleyin. Aktif imkanlar servis detay sayfanızda görünecektir.',
    'Konfor & Olanaklar', '1 / 7 aktif', 'Klimalı bekleme alanı', 'Ödeme Seçenekleri', '0 / 2 aktif', 'Hizmet Özellikleri', '0 / 3 aktif', 'Her gün, her saat hizmet')
  await w.fill('is_open_24_7', true)
  assert.deepEqual([w.has('2 / 12 aktif'), w.has('1 / 3 aktif'), w.r.input('is_open_24_7').props.checked], [true, true, true], 'the counters follow the switches, not the saved record')
})

test('E17-07: changes within 800 ms go in one request with twelve keys; 7/24 is the same field as in Çalışma Saatleri', async t => {
  const after = clock(t)
  const w = await open(PERKS)
  await w.fill('is_open_24_7', true)
  await after(w, 700)
  await w.fill('has_wifi', false)
  await after(w, 700)
  assert.equal(w.writes.length, 0)
  await after(w, 100)
  assert.deepEqual([w.writes, w.asked, w.status()], [[body(12, perks({ is_open_24_7: true, has_wifi: false }))], [], 'Kaydedildi'])
  await after(w, 5000)
  assert.equal(w.writes.length, 1)
  await w.go(HOURS)
  assert.equal(w.r.input('always').props.checked, true)
})

test('E17-07: a change during a save is sent after it, with the last state', async t => {
  const after = clock(t)
  const w = await open(PERKS)
  await w.fill('has_tv', true)
  const free = w.hold(/^PUT/)
  await after(w, 800)
  await w.fill('has_ac', true)
  await w.fill('has_tv', false)
  await after(w, 800)
  assert.equal(w.writes.length, 1, 'one save at a time')
  await free()
  assert.deepEqual(w.writes.slice(1), [body(12, perks({ has_ac: true }))])
  assert.deepEqual([w.r.input('has_tv').props.checked, w.r.input('has_ac').props.checked], [false, true])
})

test('E17-07: a failed save keeps the switch, says so, does not repeat by itself and can be sent again', async t => {
  const after = clock(t)
  const w = await open(PERKS)
  w.db.fail = /^PUT/
  await w.fill('has_tv', true)
  await after(w, 800)
  await after(w, 5000)
  assert.deepEqual([w.writes.length, w.r.input('has_tv').props.checked, w.status(), w.has('Son değişiklik kaydedilemedi.')], [1, true, 'Sunucu hatası', true])
  w.db.fail = null
  await w.click('Tekrar dene')
  assert.deepEqual([w.writes[1], w.has('Son değişiklik kaydedilemedi.')], [body(12, perks({ has_tv: true })), false])
})

test('E17-07: leaving sends what waits; the next page reads after the save', async t => {
  clock(t)
  const w = await open(PERKS)
  await w.fill('has_tv', true)
  const reads = w.reads('services/12')
  const free = w.hold(/^PUT/)
  await w.go(PRICES)
  assert.deepEqual([w.writes, w.reads('services/12')], [[body(12, perks({ has_tv: true }))], reads])
  await free()
  assert.equal(w.reads('services/12'), reads + 1)
  assert.equal(cards(w).length, 15)
  await w.go(PERKS)
  await w.go(PRICES)
  assert.equal(w.writes.length, 1, 'nothing waits, nothing is sent')
})

test('E17-07: leaving during a save still sends the change made after it began', async t => {
  for (const next of [PRICES, '/profilim']) await leaveDuringSave(t, next)
})
async function leaveDuringSave(t, next) {
  t.mock.timers.reset()
  const after = clock(t)
  const w = await open(PERKS)
  await w.fill('has_tv', true)
  const free = w.hold(/^PUT/)
  await after(w, 800)
  await w.fill('has_ac', true)
  await w.go(next)
  assert.equal(w.writes.length, 1)
  await free()
  assert.deepEqual(w.writes.slice(1), [body(12, perks({ has_tv: true, has_ac: true }))])
  assert.equal(w.address, next)
  if (next === PRICES) assert.equal(cards(w).length, 15)
}

test('E17-07: switching the business sends the waiting change to the old one', async t => {
  clock(t)
  const w = await open(PERKS, { services: [12, 13], records: { 13: { has_wifi: false } } })
  await w.fill('has_tv', true)
  await w.fill('İşletme seç', '13')
  assert.deepEqual(w.writes, [body(12, perks({ has_tv: true }))])
  assert.deepEqual([w.r.input('has_tv').props.checked, w.has('0 / 12 aktif')], [false, true])
})

test('E17-05: Tümünü Aç and Tümünü Kapat ask first, then send twelve keys at once', async t => {
  const after = clock(t)
  const w = await open(PERKS)
  await w.click('Tümünü Aç')
  assert.deepEqual(w.alert(), ['Tümünü Etkinleştir', 'Tüm servis imkanlarını etkinleştirmek istiyor musunuz?'])
  await w.click('İptal')
  assert.equal(w.writes.length, 0)
  await w.click('Tümünü Aç')
  await w.click('Etkinleştir')
  assert.deepEqual([w.writes, w.has('12 / 12 aktif')], [[body(12, every(true))], true])
  await w.fill('has_tv', false)
  await w.click('Tümünü Kapat')
  await after(w, 800)
  assert.deepEqual([w.alert(), w.writes.length], [['Tümünü Kapat', 'Tüm servis imkanlarını kapatmak istiyor musunuz?'], 1], 'the save waits, so its message cannot replace the question')
  await w.click('Kapat')
  await after(w, 5000)
  assert.deepEqual([w.writes.slice(1), w.has('0 / 12 aktif'), w.asked], [[body(12, every(false))], true, []])
})

// ---- Çalışma saatleri ----
const SAVED_DAY = { open: '09:00:00.000', close: '18:00:00.000', closed: false }
const CLOSED_DAY = { open: null, close: null, closed: true }
const SENT_WEEK = Object.fromEntries(Object.keys(WEEK).map(day => [day, day === 'sunday' ? CLOSED_DAY : SAVED_DAY]))

test('E19-03 E19-04 E19-05: a switch means open; 7/24 hides the days; the hint is under them', async () => {
  const w = await open(HOURS)
  assert.deepEqual([w.r.input('monday').props.checked, w.r.input('sunday').props.checked, w.r.input('sunday').props['aria-label']], [true, false, 'Pazar açık'])
  const day = key => w.r.text(w.r.find(node => node.props['data-day'] === key)[0])
  assert.deepEqual([day('monday'), day('sunday')], ['Pazartesi–', 'PazarKapalı'])
  before(w, '7/24 Açık', 'Her gün, tüm saatlerde randevu alınabilir', 'Pazartesi saatlerini tüm günlere uygula', 'PazarKapalı', 'Gece yarısını aşan saatler desteklenir (örn. 22:00 – 01:00).', 'Kaydet')
  assert.equal(w.has('En az bir gün açık olmalı'), false)
  await w.fill('monday', false)
  await w.submit()
  assert.deepEqual(w.writes, [body(12, { is_open_24_7: false, working_hours: { ...SENT_WEEK, monday: CLOSED_DAY } })])
  await w.click('Tamam')
  const always = await open(HOURS)
  await always.fill('always', true)
  assert.equal(always.r.find(node => node.props['data-day']).length, 0)
  assert.equal(always.has('Gece yarısını'), false)
  await always.submit()
  assert.deepEqual(always.writes, [body(12, { is_open_24_7: true })])
})

test('E19-02: the warning follows the saved record and the 7/24 switch', async () => {
  const text = 'Çalışma saatleriniz tanımlı değil. Tanımlanana kadar bu servise randevu alınamaz.'
  const w = await open(HOURS, { records: { 12: { working_hours: null } } })
  assert.ok(w.has(text))
  await w.fill('always', true)
  assert.equal(w.has(text), false)
  await w.fill('always', false)
  await w.submit()
  assert.equal(w.has(text), false, 'defined by this save')
  assert.equal((await open(HOURS)).has(text), false)
})

test('E19-06: no question; the window goes back once; an error keeps the page and the typed hour', async () => {
  const w = await open(PERKS)
  await w.go(HOURS)
  await w.fill('mondayStart', '08:30')
  w.db.fail = /^PUT/
  await w.submit()
  assert.deepEqual(w.alert(), ['Kaydedilemedi', 'Sunucu hatası'])
  await w.click('Tamam')
  assert.deepEqual([w.address, w.r.input('mondayStart').props.value], [HOURS, '08:30'])
  w.db.fail = null
  await w.submit()
  assert.deepEqual([w.writes[1], w.asked], [body(12, { is_open_24_7: false, working_hours: { ...SENT_WEEK, monday: { ...SAVED_DAY, open: '08:30:00.000' } } }), []])
  assert.deepEqual(w.alert(), ['Kaydedildi', 'Çalışma saatleriniz güncellendi.'])
  await w.click('Tamam')
  assert.deepEqual([w.address, w.moves.filter(([kind]) => kind === 'back').length], [PERKS, 1])
})

test('E19-05 E19-09: all days closed stops Kaydet with a message; the summary shows the form, not the record', async () => {
  const w = await open(HOURS)
  const summary = () => w.r.text(w.r.find(node => node.type === 'dl')[0])
  assert.match(summary(), /Açık gün6 günHaftalık toplam54 saatKapalı günlerPazar$/)
  await w.fill('mondayStart', '08:30')
  assert.match(summary(), /^Bugün(Açık, 0[89]:[03]0 – 18:00|Kapalı)Açık gün6 günHaftalık toplam54 saat 30 dkKapalı günlerPazar$/, 'four rows, not the seven of the form')
  await w.fill('mondayStart', '')
  assert.match(summary(), /Haftalık toplam45 saat/)
  assert.ok(w.has('Saati eksik veya hatalı, toplama katılmadı: Pazartesi'))
  assert.match(w.r.find(node => node.props['aria-labelledby'] === 'week-summary')[0].props.className, /(^| )hidden (.* )?lg:block( |$)/, 'not on the phone')
  for (const row of w.r.find(node => node.type === 'dl')[0].props.children) assert.match(row.props.className, /^xl:flex /, 'stacked in the narrow 1024px card, side by side from xl')
  await w.fill('always', true)
  assert.equal(summary(), 'BugünAçık, 24 saatAçık gün7 günHaftalık toplam168 saatKapalı günlerYok')
  await w.fill('always', false)
  await w.fill('monday', false)
  await w.click('Pazartesi saatlerini tüm günlere uygula')
  assert.equal(w.r.button('Kaydet').props.disabled, true)
  assert.ok(w.has('En az bir gün açık olmalı'))
  assert.equal(summary(), 'BugünKapalıAçık gün0 günHaftalık toplam0 saatKapalı günlerPazartesi, Salı, Çarşamba, Perşembe, Cuma, Cumartesi, Pazar')
})

// ---- Reads, for all four ----
const TEXTS = {
  [INFO]: ['Servis bilgileri yükleniyor...', 'Servis bilgileri yüklenemedi.', 'Tekrar Dene', w => w.r.input('available')],
  [PRICES]: ['İşletme yükleniyor…', 'İşletme bilgileri alınamadı.', 'Tekrar dene', w => card(w, 'Dış Yıkama')],
  [PERKS]: ['İşletme yükleniyor…', 'İşletme bilgileri alınamadı.', 'Tekrar dene', w => w.r.input('has_tv')],
  [HOURS]: ['İşletme yükleniyor…', 'Çalışma saatleri yüklenemedi.', 'Tekrar dene', w => w.r.input('mondayStart')],
}
for (const [url, [loading, error, retry, form]] of Object.entries(TEXTS)) test('E18-11 E19-07: loading, a failed first read and a new try on ' + url, async () => {
  const w = await open('/isletmem/kazanc')
  w.db.fail = /^GET services/
  let free = w.hold(/^GET services/)
  await w.go(url)
  assert.ok(w.has(loading))
  assert.throws(() => form(w))
  await free()
  assert.deepEqual([w.has(loading), w.r.text().split(error).length - 1], [false, 1])
  assert.throws(() => form(w), 'no form on missing data')
  assert.equal(w.r.find(node => node.type === 'a' && node.props.href === '/profilim').length, url === INFO ? 1 : 0)
  w.db.fail = null
  await w.click(retry)
  form(w)
  assert.equal(w.has(error), false)
})

test('a failed read after a save replaces the form; Tekrar dene brings fresh data', async () => {
  const w = await open(PRICES)
  w.db.fail = /^GET services/
  await w.click('Kaydet')
  assert.equal(cards(w).length, 0)
  assert.equal(w.buttons('Kaydet')[0].props.disabled, true, 'old prices cannot be sent')
  assert.equal(w.status(), 'Kaydedildi. Güncel bilgiler alınamadı, sayfayı yenileyin.')
  w.db.fail = null
  await w.click('Tekrar dene')
  assert.equal(cards(w).length, 15)
})

test('each visit reads the record again and never shows the one from the visit before', async () => {
  const w = await open(HOURS)
  await w.go('/isletmem/kazanc')
  w.db.services[12].working_hours.monday.open = '07:00:00'
  const free = w.hold(/^GET services/)
  await w.go(HOURS)
  assert.equal(w.r.find(node => node.type === 'form').length, 0)
  await free()
  assert.equal(w.r.input('mondayStart').props.value, '07:00')
})

test('leaving during a save: the lock stays, the new page reads after it and the message belongs to one page', async () => {
  for (const fails of [false, true]) {
    const w = await open(PRICES)
    const free = w.hold(/^PUT services/)
    if (fails) w.db.fail = /^PUT/
    await w.click('Kaydet')
    const reads = w.reads('services/12')
    await w.go(PERKS)
    assert.equal(w.reads('services/12'), reads, 'no read of the record before the save ends')
    await free()
    assert.equal(w.reads('services/12'), reads + 1)
    assert.equal(w.status(), fails ? 'Sunucu hatası' : 'Kaydedildi')
    await w.go(PRICES)
    assert.equal(w.status(), '')
  }
})

test('switching the business drops late answers, the open window and the unsaved switch', async () => {
  const w = await open(INFO, { services: [12, 13] })
  await w.fill('available', false)
  await w.click('Servis Adını Düzenle')
  const free = w.hold(/services\/12$/)
  await w.fill('İşletme seç', '13')
  await free()
  assert.deepEqual([w.sheet(), w.has('Oto 13'), w.r.input('available').props.checked], [undefined, true, true])
  await w.click('Kaydet')
  assert.deepEqual([w.writes[0][1], w.writes[0][2].data.name], ['services/13', 'Oto 13'])
})

test('StrictMode: no request without a change and one for a change', async t => {
  const after = clock(t)
  for (const url of [INFO, PRICES, PERKS, HOURS]) assert.deepEqual((await open(url, { strict: true })).writes, [], url)
  const w = await open(PERKS, { strict: true })
  await w.fill('has_tv', true)
  await after(w, 800)
  assert.deepEqual(w.writes, [body(12, perks({ has_tv: true }))])
})

// ---- /api/geocode ----
test('E18-02 LocationPicker: start opens the map there without asking the GPS, shortAddress asks for the short form; without them nothing changes', async t => {
  const after = clock(t)
  for (const [props, center, positions, query] of [
    [{ start: { latitude: 40.98, longitude: 29.02 }, shortAddress: true }, [40.98, 29.02], 0, '?lat=41.000000&lon=29.000000&format=short'],
    [{}, [39.9334, 32.8597], 1, '?lat=41.000000&lon=29.000000'],
  ]) {
    const seen = { center: null, positions: 0, asked: [], on: {} }
    const marker = { addTo: () => marker, setLatLng() {} }
    const map = { setView(at) { seen.center = at; return map }, on(name, run) { seen.on[name] = run }, panTo() {}, invalidateSize() {}, remove() {} }
    const r = createRenderer({
      stubs: {
        'leaflet/dist/leaflet.css': {}, '@/components/service-search/ServiceMap.module.css': { default: {} },
        leaflet: { map: () => map, tileLayer: () => ({ addTo() {} }), marker: () => marker, divIcon: () => ({}) },
      },
      globals: {
        ResizeObserver: class { observe() {} disconnect() {} },
        navigator: { geolocation: { getCurrentPosition: (_, refuse) => { seen.positions++; refuse({ code: 1 }) } } },
        fetch: async target => { seen.asked.push(target); return reply({ address: 'Moda' }) },
      },
    })
    const Picker = r.load(srcPath('src/components/account/LocationPicker.tsx')).default
    r.set(React.createElement(Picker, { ...props, onConfirm() {}, onClose() {} }))
    await r.settle()
    seen.on.click({ latlng: { wrap: () => ({ lat: 41, lng: 29 }) } })
    await after({ r }, 500)
    assert.deepEqual([seen.center, seen.positions, seen.asked], [center, positions, ['/api/geocode' + query]])
  }
})

test('E18-02 /api/geocode: format=short gives the business address; the profile address and the checks stay', async () => {
  let answer = { name: 'Park', address: { road: 'Moda Caddesi', house_number: '5', suburb: 'Caferağa Mahallesi', town: 'Kadıköy', province: 'İstanbul', postcode: '34710', country: 'Türkiye' } }
  const route = {}
  new Function('exports', 'require', 'fetch', ts.transpileModule(fs.readFileSync(srcPath('src/app/api/geocode/route.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(
    route, () => ({ NextResponse: Response }), async () => Response.json(answer))
  const get = async query => { const result = await route.GET({ nextUrl: new URL('https://example.org/api/geocode?' + query) }); return [result.status, (await result.json()).address] }
  assert.deepEqual(await get('lat=40.98&lon=29.02&format=short'), [200, 'Moda Caddesi 5, Caferağa Mahallesi, Kadıköy, İstanbul'])
  assert.deepEqual(await get('lat=40.98&lon=29.02'), [200, 'Moda Caddesi No: 5, Caferağa Mahallesi, Kadıköy, İstanbul, 34710, Türkiye'])
  assert.equal((await get('lat=999&lon=1&format=short'))[0], 400)
  answer = { error: 'Unable to geocode' }
  assert.deepEqual(await get('lat=0&lon=0&format=short'), [200, ''])
})
