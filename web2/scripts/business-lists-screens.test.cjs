// P16-4: discounts, closed hours and staff. The tab, the server and the renderer come from business-routes.test.cjs.
// Run: node --test scripts/business-lists-screens.test.cjs
const { read } = require('./_render.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { open, checkFrame, record, campaign, W, WEEK } = require('./business-routes.test.cjs')

/** A business open every day. The closed-hours screen picks today first (PanelClosedHours.tsx:67-68), and WEEK closes Sunday,
 * so the form is there on every day the run falls on. */
const OPEN_WEEK = Object.fromEntries(Object.keys(WEEK).map(day => [day, WEEK.monday]))
/** The hours of a business closed every day. */
const CLOSED_WEEK = Object.fromEntries(Object.keys(WEEK).map(day => [day, WEEK.sunday]))

/** The window the provider opened: [title, message] or undefined. */
const alert = w => {
  const [box] = w.r.find(node => node.props.role === 'alertdialog')
  if (!box) return undefined
  const part = type => w.r.text(box.children.find(child => child.type === type))
  return [part('h2'), part('p')]
}
/** A button inside the alert box (the page can hold a button with the same text). */
const alertButton = (w, label) => {
  const [box] = w.r.find(node => node.props.role === 'alertdialog')
  const stack = [...box.children]
  while (stack.length) {
    const node = stack.pop()
    if (node.type === 'button' && w.r.text(node).trim() === label) return node
    if (node.children) stack.push(...node.children)
  }
  throw Error('alert button ' + label)
}
const inAlert = async (w, label) => { alertButton(w, label).props.onClick({ preventDefault() {} }); await w.r.settle() }
const radio = (w, part) => w.r.find(node => node.props.role === 'radio' && (node.props['aria-label'] || w.r.text(node)).includes(part))[0]
const pick = async (w, part) => { radio(w, part).props.onClick({ preventDefault() {} }); await w.r.settle() }
/** aria-label Geri: it has no text. */
const geri = async w => { w.r.find(node => node.props['aria-label'] === 'Geri')[0].props.onClick(); await w.r.settle() }
const countIn = (w, group, test) => {
  const [box] = w.r.find(node => node.props.role === 'radiogroup' && node.props['aria-label'] === group)
  const stack = [...box.children]
  let count = 0
  while (stack.length) {
    const node = stack.pop()
    if (node && typeof node !== 'string') {
      if (test(node)) count++
      if (node.children) stack.push(...node.children)
    }
  }
  return count
}
/** A button whose text starts with the label (the story cards carry a hint line). */
const pressStart = async (w, label) => {
  w.r.find(node => node.type === 'button' && w.r.text(node).startsWith(label))[0].props.onClick({ preventDefault() {} })
  await w.r.settle()
}

test('pages: owner frame, one title, open sections and Geri', async () => {
  for (const page of [
    ['kapali-saatler', 'Kapalı Saatler', 'Randevu alınmayacak saatler'],
    ['personel', 'Personel', 'Ekibinizi yönetin'],
    ['indirimler', 'Servis İndirimlerim', 'İndirimlerinizi yönetin'],
    ['indirimler/yeni', 'Yeni İndirim', 'Müşterilerinize özel kampanya oluşturun'],
    ['indirimler/5', 'İndirimi Düzenle', 'Kampanya detaylarını güncelleyin'],
  ]) await checkFrame(...page)
  const other = await open('/isletmem/personel', { records: { 12: { service_type: 'industrial' } } })
  assert.match(other.r.text(), /Teknisyen Yönetimi.*Teknisyen ekibinizi yönetin/)
})

test('the discount list keeps id="indirimler"; other business types get their own list and no campaign editor', async () => {
  const wash = await open('/isletmem/indirimler', { campaigns: [campaign(), campaign({ id: 6, service: { id: 99 }, title: 'BAŞKASININ' })] })
  const section = wash.r.find(node => node.props.id === 'indirimler')
  assert.equal(section.length, 1)
  assert.match(wash.r.text(section[0]), /ESKİ KAMPANYA/)
  assert.doesNotMatch(wash.r.text(), /BAŞKASININ/)
  assert.deepEqual(wash.r.find(node => node.type === 'a' && /indirimler\//.test(node.props.href)).map(node => node.props.href),
    ['/isletmem/indirimler/yeni', '/isletmem/indirimler/5'], 'one link to a new campaign at every width')
  assert.match(read(path.join(W, 'ServiceDiscounts.tsx')), /<section id="indirimler">/)
  const records = { 12: { service_type: 'industrial' } }
  const other = await open('/isletmem/indirimler', { records })
  assert.equal(other.r.find(node => node.type === 'x-service-discounts').length, 1)
  assert.equal(other.reads('business-campaigns'), 0)
  for (const rel of ['yeni', '5']) assert.deepEqual((await open('/isletmem/indirimler/' + rel, { records })).moves, [['replace', '/isletmem/indirimler']])
})

test('body: closed hours keep ?service= and their messages; staff keeps its fields', async () => {
  const w = await open('/isletmem/kapali-saatler', { records: { 12: { is_open_24_7: true } } })
  assert.equal(w.reads('saat-kapatmalari/benim?service=12'), 1)
  assert.equal(countIn(w, 'Gün', node => node.props.role === 'radio'), 30, '30 day chips')
  assert.equal(w.r.find(node => node.props.role === 'radio' && (node.props['aria-label'] || '').includes('Bitiş')).length, 0, 'no end before a start')
  await w.do(() => w.r.press('Tüm günü kapat'), () => w.r.submit())
  const [method, target, data] = w.writes[0]
  assert.deepEqual([method, target, Object.keys(data)], ['POST', 'saat-kapatmalari?service=12', ['tarih', 'baslangic', 'bitis', 'aciklama']])
  assert.equal(w.status(), '')
  assert.match(alert(w)[0], /Saat kapatıldı/)
  assert.match(alert(w)[1], / arasına randevu alınamaz\.$/)
  await inAlert(w, 'Tamam')
  assert.equal(alert(w), undefined)
  w.db.blocks = [{ id: 4, tarih: data.tarih, baslangic: '10:00', bitis: '11:00' }]
  const reload = () => { w.r.find(node => node.props['aria-label'] === 'Yenile')[0].props.onClick({ preventDefault() {} }); return w.r.settle() }
  await w.do(() => reload(), () => w.r.press('Aç'))
  assert.deepEqual(w.writes.length, 1, 'Vazgeç sends nothing')
  await inAlert(w, 'Vazgeç')
  await w.do(() => w.r.press('Aç'))
  await inAlert(w, 'Aç')
  assert.deepEqual(w.writes[1], ['DELETE', 'saat-kapatmalari/4?service=12', undefined])
  assert.equal(w.status(), 'Saat yeniden açıldı.')
  const staff = await open('/isletmem/personel')
  assert.equal(staff.r.find(node => node.type === 'input').length, 0, 'no form until the window opens')
  await staff.do(() => staff.r.find(node => node.props['aria-label'] === 'Personel Ekle')[0].props.onClick({ preventDefault() {} }))
  assert.match(staff.r.text(staff.r.find(node => node.type === 'dialog')[0]), /Yeni Personel Ekle/)
  await staff.do(() => staff.r.type('Personel Adı', 'Veli'), () => staff.r.submit())
  assert.deepEqual(staff.writes[0].slice(0, 2), ['POST', 'technicians'])
  assert.deepEqual([staff.writes[0][2].data.name, staff.writes[0][2].data.service], ['Veli', 12])
  assert.deepEqual([staff.status(), alert(staff)], ['', ['Başarılı', 'Personel eklendi.']])
  await inAlert(staff, 'Tamam')
  await staff.do(() => staff.r.find(node => node.props['aria-label'] === 'Ali sil')[0].props.onClick({ preventDefault() {} }))
  assert.equal(staff.writes.length, 1, 'Vazgeç sends nothing')
  await inAlert(staff, 'Vazgeç')
  await staff.do(() => staff.r.find(node => node.props['aria-label'] === 'Ali sil')[0].props.onClick({ preventDefault() {} }))
  await inAlert(staff, 'Sil')
  assert.deepEqual(staff.writes[1], ['DELETE', 'technicians/8', undefined])
  assert.deepEqual([staff.status(), alert(staff)], ['', ['Başarılı', 'Personel silindi.']])
})

const PRICED = { package_original_price: 200, package_discount_price: 180 }
const FIRST = { service_id: 12, campaign_type: 'first_wash', description: 'Açıklama', terms_conditions: null, discount_type: 'percentage', discount_value: 10, is_active: true, applicable_car_wash_services: ['dis_yikama'], ...PRICED }
const subset = (actual, expected) => assert.deepEqual(Object.fromEntries(Object.keys(expected).map(key => [key, actual[key]])), expected)
test('body: a campaign with a background, with a new image and with the saved image; one save, then the list with its message', async t => {
  const w = await open('/isletmem/indirimler/yeni')
  await w.do(() => w.r.submit())
  assert.deepEqual([alert(w), w.writes, w.asked], [['Hata Oluştu', 'İndirim başlığı gerekli'], [], []], 'no confirm, a window instead')
  await inAlert(w, 'Kapat')
  await w.do(() => pressStart(w, 'Otomatik'), () => w.r.press('Görseli Oluştur'))
  await w.do(() => w.r.type('title', 'YILBAŞI'), () => w.r.type('description', 'Açıklama'), () => w.r.type('discount_value', '10'), () => w.r.type('services', true, 'dis_yikama'))
  const asideText = w.r.text(w.r.find(node => node.type === 'aside')[0])
  assert.match(asideText, /İLK YIKAMA İNDİRİMİ.*YILBAŞI/)
  assert.match(asideText, /Dış Yıkama.*200,00 ₺.*180,00 ₺/)
  const free = w.hold(/^POST wash-home-campaigns/)
  w.r.submit(); w.r.submit()
  await free()
  assert.equal(w.writes.length, 1)
  assert.deepEqual(w.writes[0].slice(0, 2), ['POST', 'wash-home-campaigns/my-service'])
  subset(w.writes[0][2].data, { ...FIRST, title: 'YILBAŞI', story_background_key: 'bg_1', story_overlay_color: '#5A5A5A', story_font_color: 'white', story_images: undefined })
  assert.deepEqual([w.moves, w.status()], [[['replace', '/isletmem/indirimler']], ''])
  assert.deepEqual(alert(w), ['Başarılı!', 'Kampanyanız onaya gönderildi. Onaylandıktan sonra yayınlanır.'])

  const image = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  const file = new image.File('s.webp')
  t.mock.method(URL, 'createObjectURL', () => 'blob:test')
  await image.do(() => image.r.find(node => node.type === 'input' && node.props.type === 'file')[0].props.onChange({ target: { files: [file], value: '' } }), () => image.r.submit())
  assert.deepEqual(image.writes[0].slice(0, 2), ['PUT', 'wash-home-campaigns/my-service/5'])
  subset(image.writes[0][2].data, { ...FIRST, title: 'ESKİ KAMPANYA', story_images: [501], story_background_key: null, story_overlay_color: undefined })

  const kept = await open('/isletmem/indirimler/5', { campaigns: [campaign({ story_background_key: null, story_images: [{ id: 90 }] })] })
  await kept.do(() => kept.r.submit())
  assert.deepEqual(Object.keys(kept.writes[0][2].data).filter(key => key.startsWith('story_')), [])

  const failing = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  failing.db.fail = /^PUT/
  await failing.do(() => failing.r.type('title', 'YENİ AD'), () => failing.r.submit())
  assert.deepEqual([failing.moves, failing.status()], [[], ''])
  assert.deepEqual(alert(failing), ['Hata Oluştu', 'Sunucu hatası'])
  await inAlert(failing, 'Tamam')
  failing.db.fail = null
  await failing.do(() => failing.r.submit())
  assert.equal(failing.writes.at(-1)[2].data.title, 'YENİ AD', 'the form kept its input')
})

test('campaign list: stop, start and delete; a missing campaign and a failed list say so', async () => {
  const w = await open('/isletmem/indirimler', { campaigns: [campaign()] })
  await w.do(() => w.r.press('Durdur'))
  assert.deepEqual([w.writes[0], w.status()], [['PATCH', 'wash-home-campaigns/my-service/5/toggle-active', {}], ''])
  assert.deepEqual(alert(w), ['Durduruldu', 'İndirim geçici olarak durduruldu. Dilediğiniz zaman tekrar başlatabilirsiniz.'])
  await inAlert(w, 'Tamam')
  await w.do(() => w.r.press('Sil'))
  assert.deepEqual(w.writes.length, 1, 'İptal sends nothing')
  await inAlert(w, 'İptal')
  await w.do(() => w.r.press('Sil'))
  await inAlert(w, 'Sil')
  assert.deepEqual([w.writes[1], w.status()], [['DELETE', 'wash-home-campaigns/my-service/5', undefined], ''])
  assert.deepEqual(alert(w), ['Başarılı', 'İndirim başarıyla silindi.'])
  assert.match((await open('/isletmem/indirimler/77', { campaigns: [campaign()] })).r.text(), /İndirim bulunamadı/)
  w.db.fail = /business-campaigns/
  await w.go('/isletmem/fiyatlar')
  await w.go('/isletmem/indirimler')
  assert.match(w.r.text(), /İndirimler alınamadı\. Yeniden dene/)
})

test('campaign approval: a draft waits for approval, a published one is shown, a stopped one is closed; the forms say so', async () => {
  const w = await open('/isletmem/indirimler', { campaigns: [
    campaign({ publishedAt: null }),
    campaign({ id: 6, title: 'YAYINDAKİ', publishedAt: '2026-12-02T00:00:00.000Z' }),
    campaign({ id: 7, title: 'DURAN', is_active: false, publishedAt: null }),
    campaign({ id: 8, title: 'BİTEN', end_date: '2020-01-01T00:00:00.000Z', publishedAt: '2019-12-01T00:00:00.000Z' }),
    campaign({ id: 9, title: 'ESKİ KAYIT' }),
  ] })
  const cards = w.r.find(node => node.type === 'article')
  const state = card => ['Onay bekliyor', 'Yayında', 'Kapalı', 'Süresi Doldu'].filter(text => w.r.text(card).includes(text))
  assert.deepEqual(cards.map(card => [card.props['aria-label'], state(card)]),
    [['ESKİ KAMPANYA', ['Onay bekliyor']], ['YAYINDAKİ', ['Yayında']], ['DURAN', ['Kapalı']], ['BİTEN', ['Süresi Doldu']], ['ESKİ KAYIT', ['Yayında']]])
  const note = /Onaylandıktan sonra yayınlanır\. Düzenlerseniz yeniden onaya gönderilir\./
  assert.deepEqual(cards.map(card => note.test(w.r.text(card))), [true, false, true, false, false], 'only a draft carries the note')
  for (const card of cards) assert.match(w.r.text(card), /Düzenle/)
  // Starting a draft does not promise that customers see it.
  await w.do(() => w.r.find(node => node.type === 'button' && w.r.text(node).includes('Başlat'))[0].props.onClick())
  assert.deepEqual(alert(w), ['Aktif Edildi', 'İndirim başarıyla aktifleştirildi. Onaylandıktan sonra müşterileriniz görebilir.'])

  const fresh = await open('/isletmem/indirimler/yeni')
  assert.match(fresh.r.text(), /Kampanyanız onaya gönderilir; onaylandıktan sonra müşterilerinize görünür\./)
  const draft = await open('/isletmem/indirimler/5', { campaigns: [campaign({ publishedAt: null })] })
  assert.match(draft.r.text(), /Bu kampanya onay bekliyor\. Değişiklikleriniz kaydedildiğinde kampanya yeniden onaya gönderilir; onaylandıktan sonra yayınlanır\./)
  const live = await open('/isletmem/indirimler/5', { campaigns: [campaign({ publishedAt: '2026-12-02T00:00:00.000Z' })] })
  assert.match(live.r.text(), /Değişiklikleriniz kaydedildiğinde kampanya yeniden onaya gönderilir/)
  assert.doesNotMatch(live.r.text(), /Bu kampanya onay bekliyor/)
})

test('a campaign save leads to the list only while its form is still open', async () => {
  for (const strict of [false, true]) {
    const start = async () => {
      const w = await open('/isletmem/indirimler/5', { campaigns: [campaign()], strict })
      const free = w.hold(/^PUT wash-home-campaigns/)
      void w.r.submit() // ends when free() is called
      await w.r.settle()
      return { w, free }
    }
    const stay = await start()
    await stay.free()
    assert.deepEqual([stay.w.moves, stay.w.address, stay.w.status()], [[['replace', '/isletmem/indirimler']], '/isletmem/indirimler', ''])
    assert.deepEqual(alert(stay.w), ['Başarılı!', 'İndirim başarıyla güncellendi!'])
    assert.match(stay.w.r.text(), /ESKİ KAMPANYA/, 'the list is read')

    const inside = await start()
    await inside.w.go('/isletmem/personel')
    await inside.free()
    assert.deepEqual([inside.w.moves, inside.w.status()], [[['push', '/isletmem/personel']], ''])
    assert.deepEqual(alert(inside.w), ['Başarılı!', 'İndirim başarıyla güncellendi!'])
    const sil = inside.w.r.find(node => node.props['aria-label'] === 'Ali sil')[0]
    assert.equal(sil && sil.props.disabled, false, 'the page is read and unlocked')

    const questions = await start()
    await questions.w.go('/isletmem/sorular') // reads nothing through the provider
    await questions.free()
    assert.deepEqual(questions.w.moves, [['push', '/isletmem/sorular']])

    const again = await start()
    await again.w.go('/isletmem/imkanlar')
    await again.w.go('/isletmem/indirimler/5')
    await again.free()
    assert.deepEqual([again.w.address, again.w.moves.length], ['/isletmem/indirimler/5', 2], 'a newly opened form is not closed')

    const outside = await start()
    await outside.w.go('/profilim')
    const before = outside.w.calls.length
    await outside.free()
    assert.deepEqual([outside.w.moves, outside.w.address, outside.w.calls.length], [[['push', '/profilim']], '/profilim', before], 'no move and no request')
    assert.equal(outside.w.writes.length, 1)
  }
})

test('Geri from a direct link climbs: campaign → list → /profilim, without a loop', async () => {
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  await w.back()
  assert.equal(w.address, '/isletmem/indirimler')
  await w.back()
  assert.deepEqual([w.address, w.moves], ['/profilim', [['replace', '/isletmem/indirimler'], ['replace', '/profilim']]])
})

test('Geri leaves the editor: the closed form does not open again', async () => {
  const w = await open('/profilim', { campaigns: [campaign()] })
  for (const next of ['/isletmem/fiyatlar', '/isletmem/indirimler', '/isletmem/indirimler/5']) await w.go(next)
  // E14-05: the Kapat button is gone, Geri does the same.
  await geri(w)
  assert.equal(w.address, '/isletmem/indirimler')
  await w.back()
  assert.equal(w.address, '/isletmem/fiyatlar')
  const direct = await open('/isletmem/indirimler/yeni')
  await geri(direct)
  assert.deepEqual([direct.moves, direct.writes], [[['replace', '/isletmem/indirimler']], []])
})

test('a failed read after a save keeps the success message beside the error', async () => {
  for (const [label, title, done] of [['Durdur', 'Durduruldu', 'İndirim geçici olarak durduruldu.'], ['Sil', 'Başarılı', 'İndirim başarıyla silindi.']]) {
    const w = await open('/isletmem/indirimler', { campaigns: [campaign()] })
    w.db.fail = /^GET business-campaigns/
    if (label === 'Sil') {
      await w.do(() => w.r.press(label))
      await inAlert(w, 'Sil')
    } else await w.do(() => w.r.press(label))
    const full = label === 'Sil' ? done : 'İndirim geçici olarak durduruldu. Dilediğiniz zaman tekrar başlatabilirsiniz.'
    assert.deepEqual([alert(w), w.status()], [[title, full + ' Sunucu hatası'], ''])
    const record = await open('/isletmem/indirimler', { campaigns: [campaign()] })
    record.db.fail = /^GET services/
    if (label === 'Sil') {
      await record.do(() => record.r.press(label))
      await inAlert(record, 'Sil')
    } else await record.do(() => record.r.press(label))
    assert.deepEqual(alert(record), [title, full + ' Güncel bilgiler alınamadı, sayfayı yenileyin.'])
  }
  const start = await open('/isletmem/indirimler', { campaigns: [campaign({ is_active: false })] })
  start.db.fail = /^GET business-campaigns/
  await start.do(() => start.r.press('Başlat'))
  assert.deepEqual(alert(start), ['Aktif Edildi', 'İndirim başarıyla aktifleştirildi. Müşterileriniz artık bu indirimi görebilir. Sunucu hatası'])
  const staff = await open('/isletmem/personel')
  staff.db.fail = /^GET technicians/
  await staff.do(() => staff.r.find(node => node.props['aria-label'] === 'Ali sil')[0].props.onClick({ preventDefault() {} }))
  await inAlert(staff, 'Sil')
  assert.deepEqual(alert(staff), ['Başarılı', 'Personel silindi. Sunucu hatası'])
  // The list opened after a campaign save.
  const saved = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  saved.db.fail = /^GET business-campaigns/
  await saved.do(() => saved.r.submit())
  assert.deepEqual([saved.address, saved.status()], ['/isletmem/indirimler', ''])
  assert.deepEqual(alert(saved), ['Başarılı!', 'İndirim başarıyla güncellendi!. Sunucu hatası'])
  // Without a save the error stands alone.
  await saved.go('/isletmem/imkanlar')
  await saved.go('/isletmem/indirimler')
  assert.equal(saved.status(), 'Sunucu hatası')
})

test('headings: campaign titles are h2 under the page title, the preview is aria-labelled', async () => {
  const w = await open('/isletmem/indirimler', { campaigns: [campaign()] })
  assert.deepEqual(w.r.find(node => /^h[2-6]$/.test(node.type)).map(node => [node.type, w.r.text(node)]), [['h2', 'ESKİ KAMPANYA']])
  await w.go('/isletmem/indirimler/5')
  const heads = w.r.find(node => /^h[2-6]$/.test(node.type)).map(node => w.r.text(node))
  assert.equal(heads[0], 'İndirim Türü')
  assert.doesNotMatch(read(path.join(W, 'ServiceDiscounts.tsx')), /<h[3-6]/)
})

test('switching the business leaves an open campaign', async () => {
  for (const rel of ['yeni', '5']) {
    const editor = await open('/isletmem/indirimler/' + rel, { services: [12, 13], campaigns: [campaign()] })
    await editor.do(() => editor.r.type('İşletme seç', '13'))
    assert.deepEqual(editor.moves, [['replace', '/isletmem/indirimler']], rel)
  }
})

// ---- A2: windows, errors and live form state ----
const press = async (w, label, at = 0) => { w.r.find(node => node.type === 'button' && node.props['aria-label'] === label)[at].props.onClick({ preventDefault() {} }); await w.r.settle() }
const dialogs = w => w.r.find(node => node.type === 'dialog')
const errorsIn = (w, inside) => w.r.find((node, parents) => node.props.role === 'alert' && parents.some(parent => parent.type === 'dialog') === inside).map(node => w.r.text(node))
const named = (w, dialog) => { const id = dialog.props['aria-labelledby']; const [title] = w.r.find(node => id && node.props.id === id); return title && w.r.text(title) }
/** The browser's element behind a dialog: closed by the browser, so onClose has to decide. */
const closedByBrowser = () => ({ open: false, shown: 0, showModal() { this.open = true; this.shown++ } })
const sentTo = (w, method) => w.writes.filter(write => write[0] === method)

const DISCOUNT = { id: 85, title: 'Kış bakımı', description: 'Açıklama', category: { id: 8, name: 'Fren' }, original_price: 300, discount_type: 'percentage', discount_value: 15, start_date: '2026-12-01T00:00:00.000Z', end_date: '2099-12-31T20:59:59.999Z', is_active: true, views: 17, clicks: 3, vehicle_filter_type: 'custom', applicable_brands: ['BMW'], applicable_models: { BMW: [] } }
/** The real ServiceDiscounts of a business that is no car wash. Its clock is stopped when the test ends. */
async function discounts(t, rows = [DISCOUNT]) {
  const w = await open('/isletmem/indirimler', {
    records: { 12: { service_type: 'industrial' } }, stubs: { '../ServiceDiscounts': null },
    answer: ({ target, method }) => !target.startsWith('/api/user/service-discounts') ? undefined
      : target.includes('catalog=categories') ? { data: [{ id: 8, name: 'Fren' }] }
      : target.includes('catalog=') ? { data: ['BMW', 'Ford'] } : method === 'GET' ? { data: rows } : { data: {} },
  })
  t.after(() => w.go('/profilim'))
  return w
}

test('A2-1 a refused discount save shows the server message inside the window and keeps the input; a failed delete stays on the page', async t => {
  const w = await discounts(t)
  await press(w, 'Yeni İndirim Ekle')
  await w.do(() => w.r.type('title', 'Fren fırsatı'), () => w.r.type('İNDİRİM (%) *', '20'), () => pick(w, 'Fren'))
  w.db.fail = /^POST/
  await w.do(() => w.r.submit())
  assert.deepEqual([errorsIn(w, true), errorsIn(w, false)], [['Sunucu hatası'], []])
  w.db.fail = null
  await w.do(() => w.r.submit())
  assert.deepEqual(sentTo(w, 'POST').map(write => write[2].data.title), ['Fren fırsatı', 'Fren fırsatı'])
  assert.deepEqual([dialogs(w).length, alert(w)], [0, ['Başarılı', 'İndirim başarıyla oluşturuldu!']])
  await inAlert(w, 'Tamam')
  w.db.fail = /^DELETE/
  await press(w, 'Sil')
  await inAlert(w, 'Sil')
  assert.deepEqual(errorsIn(w, false), ['Sunucu hatası'])
})

test('A2-2 staff: success closes the window for good; a refusal shows its message there and a new window starts clean', async () => {
  const w = await open('/isletmem/personel')
  await press(w, 'Personel Ekle')
  await w.do(() => w.r.type('Personel Adı *', 'Veli'))
  w.db.fail = /^POST technicians/
  await w.do(() => w.r.submit())
  assert.deepEqual([errorsIn(w, true), w.r.input('Personel Adı *').props.value], [['Sunucu hatası'], 'Veli'])
  w.db.fail = null
  const free = w.hold(/^GET services/)
  await w.do(() => w.r.submit())
  assert.equal(dialogs(w).length, 1, 'open and mounted while the list is read again')
  await free()
  assert.deepEqual([dialogs(w).length, alert(w)], [0, ['Başarılı', 'Personel eklendi.']])
  await inAlert(w, 'Tamam')
  assert.equal(dialogs(w).length, 0)
  await press(w, 'Ali düzenle')
  w.db.fail = /^PUT technicians/
  await w.do(() => w.r.submit())
  assert.deepEqual(errorsIn(w, true), ['Sunucu hatası'], 'the message of this save, at the first try')
  await press(w, 'Kapat')
  await press(w, 'Ali düzenle')
  assert.deepEqual(errorsIn(w, true), [], 'an old message is not shown in a new window')
  w.db.fail = null
  await w.do(() => w.r.submit())
  assert.deepEqual([dialogs(w).length, alert(w)], [0, ['Başarılı', 'Personel güncellendi.']])
})

test('A2-3 Escape in the brand window does not reach the form behind it', async t => {
  const w = await discounts(t)
  await press(w, 'Kış bakımı düzenle')
  await pressStart(w, 'Marka Seç')
  const [editor, picker] = dialogs(w)
  // React hands the picker's cancel and close to every React parent too.
  const from = { target: {}, currentTarget: closedByBrowser(), preventDefault() {} }
  editor.props.onCancel(from)
  editor.props.onClose?.(from)
  await w.r.settle()
  assert.equal(dialogs(w).length, 2)
  picker.props.onCancel({ preventDefault() {} })
  await w.r.settle()
  assert.equal(dialogs(w).length, 1, 'only the brand window closes')
  // A second quick Escape was meant for the brand window; the browser may close the form without asking.
  const node = closedByBrowser()
  dialogs(w)[0].props.onCancel({ preventDefault() {} })
  dialogs(w)[0].props.onClose({ target: node, currentTarget: node })
  await w.r.settle()
  assert.deepEqual([dialogs(w).length, node.shown], [1, 1])
  const later = Date.now() + 1000
  t.mock.method(Date, 'now', () => later)
  dialogs(w)[0].props.onCancel({ preventDefault() {} })
  await w.r.settle()
  assert.equal(dialogs(w).length, 0, 'a later Escape closes the form')
})

test('closed hours: a business closed today offers no form and says why, on every day of the week', async () => {
  const w = await open('/isletmem/kapali-saatler', { records: { 12: { working_hours: CLOSED_WEEK } } })
  assert.equal(countIn(w, 'Gün', node => node.props.role === 'radio'), 30, 'the day chips are still there')
  assert.equal(w.r.find(node => node.type === 'form').length, 0)
  assert.equal(w.r.find(node => node.type === 'button' && w.r.text(node) === 'Tüm günü kapat').length, 0)
  assert.match(w.r.text(), /Bu gün çalışma saatlerinizde kapalı görünüyor; zaten randevu alınamaz\./)
  assert.equal(w.writes.length, 0)
})

test('A2-4 closed hours: a failed first read ends the loading and Yenile reads again', async () => {
  for (const fail of [/^GET saat-kapatmalari/, /^GET services/]) {
    const w = await open('/isletmem/kazanc', { records: { 12: { working_hours: OPEN_WEEK } } })
    w.db.fail = fail
    await w.go('/isletmem/kapali-saatler')
    assert.match(w.r.text(), /alınamadı/)
    assert.doesNotMatch(w.r.text(), /yükleniyor/)
    assert.equal(w.r.find(node => node.type === 'form').length, 0)
    w.db.fail = null
    const reload = w.r.find(node => node.props['aria-label'] === 'Yenile')[0]
    assert.equal(reload.props.disabled, false)
    await press(w, 'Yenile')
    assert.equal(w.r.find(node => node.type === 'form').length, 1)
    assert.doesNotMatch(w.r.text(), /alınamadı/)
  }
})

test('A2-4 closed hours: nothing can be sent while an old list is read again', async () => {
  const w = await open('/isletmem/kapali-saatler', { records: { 12: { working_hours: OPEN_WEEK } } })
  const free = w.hold(/^GET saat-kapatmalari/)
  await press(w, 'Yenile')
  assert.equal(w.r.button('Tüm günü kapat').props.disabled, true)
  await free()
  assert.equal(w.r.button('Tüm günü kapat').props.disabled, false)
})

test('A2-5 staff: an unreadable business shows the error card; Tekrar Dene brings the list', async () => {
  const w = await open('/isletmem/kazanc')
  w.db.fail = /^GET services/
  await w.go('/isletmem/personel')
  assert.doesNotMatch(w.r.text(), /yükleniyor/)
  assert.match(w.r.text(w.r.find(node => node.props.role === 'alert')[0]), /İşletme bilgileri alınamadı/)
  w.db.fail = null
  await w.do(() => w.r.press('Tekrar Dene'))
  assert.match(w.r.text(), /Ali/)
  assert.equal(w.r.find(node => node.props.role === 'alert').length, 0)
})

const tileOf = (w, name, value) => w.r.find(node => node.type === 'input' && node.props.name === name && node.props.value === value)[0].parents.filter(node => node.type === 'label').at(-1)
const chosen = (w, name, value) => /bg-\[#FFF5CC\]/.test(tileOf(w, name, value).props.className)
const asideText = w => w.r.text(w.r.find(node => node.type === 'aside')[0])
test('A2-6 happy hours and the wash count are live, reach the preview and survive a change of the type', async () => {
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign({ campaign_type: 'happy_hours', happy_hours_days: ['monday'], happy_hours_start: '09:00:00.000', happy_hours_end: '11:00:00.000' })] })
  await w.do(() => w.r.type('happy_days', true, 'tuesday'), () => w.r.type('happy_days', false, 'monday'), () => w.r.type('happy_start', '10:30'), () => w.r.type('happy_end', '15:45'))
  assert.deepEqual([chosen(w, 'happy_days', 'monday'), chosen(w, 'happy_days', 'tuesday')], [false, true])
  assert.match(asideText(w), /Salı günleri 10:30.15:45/)
  await w.do(() => w.r.type('campaign_type', true, 'loyalty'))
  await w.do(() => w.r.type('loyalty_count', '7'))
  assert.match(w.r.text(), /Her 7 yıkamada bir indirim uygulanacak/)
  await w.do(() => w.r.type('campaign_type', true, 'happy_hours'))
  assert.equal(chosen(w, 'happy_days', 'tuesday'), true)
  await w.do(() => w.r.type('campaign_type', true, 'loyalty'))
  assert.match(w.r.text(), /Her 7 yıkamada bir indirim uygulanacak/)
  await w.do(() => w.r.type('campaign_type', true, 'happy_hours'), () => w.r.submit())
  subset(w.writes[0][2].data, { campaign_type: 'happy_hours', happy_hours_days: ['tuesday'], happy_hours_start: '10:30:00.000', happy_hours_end: '15:45:00.000' })
})

test('A2-7/8 every text field has a name; a chosen tile has dark text and shows the keyboard focus', async () => {
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  for (const [name, label] of [['title', 'İndirim Başlığı *'], ['description', 'Açıklama'], ['terms_conditions', 'Şartlar ve Koşullar']]) {
    const input = w.r.input(name)
    const [by] = w.r.find(node => input.props.id && node.props.htmlFor === input.props.id || node.props.id && node.props.id === input.props['aria-labelledby'])
    assert.equal(by && w.r.text(by), label)
  }
  const tile = tileOf(w, 'campaign_type', 'first_wash')
  assert.match(tile.props.className, /text-mobile-ink/)
  assert.match(tile.props.className, /has-\[:focus-visible\]:ring/)
  const inside = w.r.find((node, parents) => parents.includes(tile)).map(node => String(node.props.className ?? ''))
  assert.ok(inside.length > 2)
  assert.deepEqual(inside.filter(name => name.includes('text-th-fg-sub')), [])
})

test('A2-9 the preview of a saved image uses the server address', async () => {
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign({ story_background_key: null, story_images: [{ id: 90, url: '/uploads/s.webp' }] })] })
  assert.deepEqual(w.r.find((node, parents) => node.type === 'img' && parents.some(parent => parent.type === 'aside')).map(node => node.props.src), ['https://api.tamirhanem.com/uploads/s.webp'])
})

/** localStorage of the page; get/set may throw like a browser with storage switched off. */
function storage(t, stored, { blocked = false } = {}) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const box = { value: stored }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => box.value ?? null, setItem(key, value) { if (blocked) throw Error('QuotaExceededError'); box.key = key; box.value = value } } })
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage)
  return box
}
const card = async (w, type) => {
  w.r.type('campaign_type', true, type)
  w.r.find(node => node.type === 'input' && node.props.name === 'campaign_type' && node.props.value === type)[0].props.onClick?.({})
  await w.r.settle()
}
test('A2-10 the type help is a real window: named, closed by Escape, opened again until it is dismissed', async t => {
  const box = storage(t)
  const w = await open('/isletmem/indirimler/yeni')
  assert.equal(dialogs(w).length, 0)
  await card(w, 'loyalty')
  const [help] = dialogs(w)
  assert.ok(help, 'a native dialog')
  assert.equal(named(w, help), 'Müdavim')
  assert.equal(help.parents.some(node => node.type === 'form'), false)
  help.props.onCancel({ preventDefault() {} })
  await w.r.settle()
  assert.deepEqual([dialogs(w).length, box.value], [0, undefined])
  await card(w, 'loyalty')
  assert.equal(dialogs(w).length, 1, 'the same card opens it again')
  await w.do(() => w.r.type('Bir daha hatırlatma', true))
  dialogs(w)[0].props.onCancel({ preventDefault() {} })
  await w.r.settle()
  assert.deepEqual([dialogs(w).length, box.key, box.value], [0, 'dismissedCampaignTypeInfos', '["loyalty"]'])
  await card(w, 'loyalty')
  assert.equal(dialogs(w).length, 0)
})

test('A2-11 broken or blocked storage neither breaks the form nor keeps the help open', async t => {
  for (const stored of ['null', '{"a":1}', '5', '{']) {
    storage(t, stored)
    const w = await open('/isletmem/indirimler/yeni')
    await card(w, 'loyalty')
    assert.match(w.r.text(), /Müşterileriniz belirlediğiniz sayıda/, stored)
  }
  storage(t, undefined, { blocked: true })
  const w = await open('/isletmem/indirimler/yeni')
  await card(w, 'loyalty')
  await w.do(() => w.r.type('Bir daha hatırlatma', true), () => w.r.press('Anladım'))
  assert.doesNotMatch(w.r.text(), /Müşterileriniz belirlediğiniz sayıda/)
})

test('A2-12 the address of an uploaded image is released on change, Temizle and leaving', async t => {
  const { createObjectURL, revokeObjectURL } = URL
  const gone = []
  let made = 0
  Object.assign(URL, { createObjectURL: () => 'blob:' + ++made, revokeObjectURL: url => gone.push(url) })
  t.after(() => Object.assign(URL, { createObjectURL, revokeObjectURL }))
  const w = await open('/isletmem/indirimler/yeni')
  const choose = async () => { w.r.find(node => node.props.type === 'file')[0].props.onChange({ target: { files: [new w.File('s.webp')], value: '' } }); await w.r.settle() }
  await choose()
  assert.deepEqual(gone, [])
  await choose()
  assert.deepEqual(gone, ['blob:1'])
  await w.do(() => w.r.press('Temizle'))
  assert.deepEqual(gone, ['blob:1', 'blob:2'])
  await choose()
  await w.go('/isletmem/personel')
  assert.deepEqual(gone, ['blob:1', 'blob:2', 'blob:3'])
})

test('A2-13 both own windows are named and survive a close the browser did not ask for', async t => {
  const w = await discounts(t)
  await press(w, 'Yeni İndirim Ekle')
  assert.equal(named(w, dialogs(w)[0]), 'Yeni İndirim Ekle')
  await press(w, 'Kapat')
  await press(w, 'Kış bakımı düzenle')
  assert.equal(named(w, dialogs(w)[0]), 'İndirimi Düzenle')
  const free = w.hold(/^PUT/)
  void w.r.submit() // ends when free() is called
  await w.r.settle()
  const node = closedByBrowser()
  dialogs(w)[0].props.onClose({ target: node, currentTarget: node })
  await w.r.settle()
  assert.deepEqual([dialogs(w).length, node.shown], [1, 1], 'opened again during the save')
  await free()
  await inAlert(w, 'Tamam')
  await press(w, 'Kış bakımı düzenle')
  node.open = false
  dialogs(w)[0].props.onClose({ target: node, currentTarget: node })
  await w.r.settle()
  assert.equal(dialogs(w).length, 0)

  const story = await open('/isletmem/indirimler/yeni')
  await pressStart(story, 'Otomatik')
  assert.equal(named(story, dialogs(story)[0]), 'Görsel Oluştur')
  dialogs(story)[0].props.onClose({ target: node, currentTarget: node })
  await story.r.settle()
  assert.equal(dialogs(story).length, 0)
})

/** Texts by width: a node (or a parent) with hidden lg:… is for lg, lg:hidden for the narrower ones. */
const shownAt = (w, text) => {
  const [node] = w.r.find(node => node.children.some(child => typeof child === 'string' && child.includes(text)))
  const classes = [node, ...node.parents].flatMap(item => String(item.props.className ?? '').split(' '))
  return classes.includes('lg:hidden') ? 'narrow' : classes.includes('hidden') ? 'wide' : 'all'
}
test('A2-14/15/16 the empty text fits its button; room for the round button; 44px targets', async t => {
  const empty = await discounts(t, [])
  assert.deepEqual([shownAt(empty, 'Sağ alttaki butona'), shownAt(empty, 'düğmesiyle başlayın')], ['narrow', 'wide'])
  const list = await open('/isletmem/indirimler', { campaigns: [campaign()] })
  const [article] = list.r.find(node => node.type === 'article')
  assert.match(article.parents.at(-1).props.className, /(^| )pb-24 .*lg:pb-0/)
  const hours = await open('/isletmem/kapali-saatler', { records: { 12: { working_hours: OPEN_WEEK } } })
  assert.match(hours.r.button('Tüm günü kapat').props.className, /min-h-11/)
  const form = await open('/isletmem/indirimler/5', { campaigns: [campaign()] })
  assert.match(form.r.button('Temizle').props.className, /min-h-11/)
})

test('E14-08/12 the designer saves the dark overlay like mobile; the preview has the description, the amount and the price label', async () => {
  const w = await open('/isletmem/indirimler/yeni')
  await pressStart(w, 'Otomatik')
  await w.do(() => w.r.press('Görseli Oluştur'), () => w.r.type('title', 'KIŞ'), () => w.r.type('description', 'Kendi metnim'), () => w.r.type('discount_value', '10'), () => w.r.type('services', true, 'dis_yikama'))
  assert.match(asideText(w), /%10/)
  assert.match(asideText(w), /KIŞ.*Kendi metnim/)
  assert.match(asideText(w), /FIRSAT FİYATI/)
  await w.do(() => w.r.submit())
  subset(w.writes[0][2].data, { story_background_key: 'bg_1', story_overlay_color: '#5A5A5A', story_font_color: 'white' })
})

test('A2-17 the designer opens with the saved look; closing it changes nothing; without a look it starts with the first background', async () => {
  const pressed = w => w.r.find((node, parents) => node.props['aria-pressed'] === true && parents.some(parent => parent.type === 'dialog')).map(node => node.props['aria-label'] ?? w.r.text(node))
  const saved = { story_background_key: 'bg_4', story_overlay_color: '#FFFFFF', story_font_color: 'dark' }
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign(saved)] })
  await pressStart(w, 'Otomatik')
  assert.deepEqual(pressed(w), ['Arka plan 4', 'Overlay Açık', 'Yazı Koyu'])
  await w.do(() => w.r.press('Overlay Koyu'))
  await press(w, 'Kapat')
  assert.match(w.r.text(), /Kayıtlı görünüm/)
  await pressStart(w, 'Otomatik')
  assert.deepEqual(pressed(w), ['Arka plan 4', 'Overlay Açık', 'Yazı Koyu'], 'the closed draft is dropped')
  await press(w, 'Kapat')
  await w.do(() => w.r.submit())
  assert.deepEqual(Object.keys(w.writes[0][2].data).filter(key => key.startsWith('story_')), [])

  const black = await open('/isletmem/indirimler/5', { campaigns: [campaign({ ...saved, story_overlay_color: '#000000' })] })
  await pressStart(black, 'Otomatik')
  assert.deepEqual(pressed(black), ['Arka plan 4', 'Overlay Koyu', 'Yazı Koyu'])
  await black.do(() => press(black, 'Arka plan 3'), () => black.r.press('Görseli Oluştur'))
  await pressStart(black, 'Otomatik')
  assert.deepEqual(pressed(black), ['Arka plan 3', 'Overlay Koyu', 'Yazı Koyu'], 'the applied look opens again')

  const fresh = await open('/isletmem/indirimler/yeni')
  await pressStart(fresh, 'Otomatik')
  assert.deepEqual(pressed(fresh), ['Arka plan 1', 'Overlay Koyu', 'Yazı Açık'])
})

test('an automatic look over a saved image: only the look is sent, and like the customer the editor then shows the look', async () => {
  const image = { story_images: [{ id: 90, url: '/uploads/s.webp' }] }
  const w = await open('/isletmem/indirimler/5', { campaigns: [campaign({ ...image, story_background_key: null })] })
  await pressStart(w, 'Otomatik')
  await w.do(() => w.r.press('Görseli Oluştur'), () => w.r.submit())
  const { data } = w.writes[0][2]
  assert.deepEqual(Object.keys(data).filter(key => key.startsWith('story_') && data[key] !== undefined).sort(), ['story_background_key', 'story_font_color', 'story_overlay_color'])
  const both = await open('/isletmem/indirimler/5', { campaigns: [campaign(image)] })
  assert.deepEqual(both.r.find((node, parents) => node.type === 'img' && parents.some(parent => parent.type === 'aside')).map(node => node.props.src), ['/discount-backgrounds/4.webp'])
})

test('E09-06/E34-10 an old discount keeps its note; Yenile waits for the running read', async t => {
  const w = await open('/isletmem/indirimler', { campaigns: [campaign({ campaign_type: 'discount' })] })
  assert.match(w.r.text(), /Eski indirim.*Türü değiştirmediğiniz sürece eski indirim türü korunur\./)
  const other = await discounts(t)
  for (const [page, read] of [[w, /^GET business-campaigns/], [other, /^GET \/api\/user\/service-discounts/]]) {
    const free = page.hold(read)
    const before = page.calls.length
    await press(page, 'Yenile')
    assert.ok(page.calls.length > before)
    assert.equal(page.r.find(node => node.props['aria-label'] === 'Yenile')[0].props.disabled, true)
    await free()
    assert.equal(page.r.find(node => node.props['aria-label'] === 'Yenile')[0].props.disabled, false)
  }
})
