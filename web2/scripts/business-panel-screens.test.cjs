// P16-3: panel home, earnings and reviews. The tab, the server and the renderer come from business-routes.test.cjs.
// Run: node --test scripts/business-panel-screens.test.cjs
const { appPath, srcPath } = require('./_paths.cjs')
const { read } = require('./_render.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { open, checkFrame, record, W } = require('./business-routes.test.cjs')

test('pages: owner frame, one title, open sections and Geri', async () => {
  for (const page of [
    ['', 'Oto 12'],
    ['kazanc', 'Kazanç', 'Kazanç ve alacak takibi'],
    ['yorumlar', 'Servis Değerlendirme', 'Hizmet puanlaması'],
  ]) await checkFrame(...page)
})

test('home: setup replaces the dashboard; finishing it on another page is celebrated once', async () => {
  const w = await open('/isletmem', { records: { 12: { car_wash_pricing: {} } } })
  const has = name => w.r.find(node => node.type === 'x-' + name).length
  assert.deepEqual([has('setup'), has('dashboard'), has('complete')], [1, 0, 0])
  await w.go('/isletmem/fiyatlar')
  w.db.services[12].car_wash_pricing = record(12).car_wash_pricing // saved there
  await w.go('/isletmem')
  assert.deepEqual([has('setup'), has('dashboard'), has('complete')], [0, 1, 1])
  await w.go('/isletmem/fiyatlar')
  await w.go('/isletmem')
  assert.equal(has('complete'), 0)
  w.db.fail = /saat-kapatmalari/
  await w.do(() => w.r.find(node => node.type === 'x-dashboard')[0].props.refresh())
  assert.match(w.r.text(), /İşletme veya kapalı saat bilgileri alınamadı\. Tekrar dene/)
  assert.equal(has('dashboard'), 1, 'the dashboard stays')
})

test('dashboard, setup and suggestions link to the new pages with a normal page change', () => {
  const dashboard = read(path.join(W, 'PanelDashboard.tsx'))
  assert.doesNotMatch(dashboard, /scroll=\{false\}|isletmem[^'"]*#/)
  assert.match(dashboard, /saat: '\/isletmem\/calisma-saatleri', fiyat: '\/isletmem\/fiyatlar', foto: '\/isletmem\/servis-bilgileri', iletisim: '\/isletmem\/servis-bilgileri'/)
  assert.match(read(path.join(W, 'PanelSetup.tsx')), /fiyat: 'fiyatlar', saat: 'calisma-saatleri', iletisim: 'servis-bilgileri'/)
  assert.match(read(path.join(W, 'PanelExtras.tsx')), /router\.push\('\/isletmem\/imkanlar'\)/)
  const used = ['isletmem/PanelDashboard.tsx', 'isletmem/PanelExtras.tsx', 'profilim/randevular/AppointmentList.tsx', 'hizmet-sec/page.tsx'].map(file => read(appPath(file)))
    .concat(['src/lib/profileMenu.ts', 'src/lib/panelTabs.ts', 'src/lib/notification-actions.ts', 'src/components/layout/Header.tsx', 'src/components/layout/Sidebar.tsx'].map(file => read(srcPath(file))))
    .flatMap(text => [...text.matchAll(/\/isletmem\/([a-z-]+)\b(?!\/'\))/g)].map(match => match[1]))
  for (const rel of new Set(used)) assert.ok(fs.existsSync(path.join(W, rel, 'page.tsx')), rel)
})

test('home: the business name wraps', async () => {
  const home = await open('/isletmem')
  assert.match(home.r.find(node => 'data-panel-page' in node.props)[0].props.className, /\[&_h1\]:whitespace-normal/)
})

// ---- E39: the real dashboard ----
const React = require('react')
const box = name => props => React.createElement('x-' + name, props, props.children)
const NOON = new Date(2026, 11, 24, 12, 0)
const HOUR = 3600000
const near = (minutes, patch = {}) => {
  const at = new Date(NOON.getTime() + minutes * 60000)
  const two = n => String(n).padStart(2, '0')
  const clock = d => two(d.getHours()) + ':' + two(d.getMinutes())
  const slot = { date: at.getFullYear() + '-' + two(at.getMonth() + 1) + '-' + two(at.getDate()), timeSlot: clock(at) + '-' + clock(new Date(at.getTime() + HOUR / 2)) }
  return { id: 1, serviceId: 12, status: 'Onaylandı', price: 300, paymentMethod: 'card', appointmentDate: slot.date, timeSlot: slot.timeSlot, panelSlot: slot, services: ['Dış yıkama'], customerName: 'Ali', vehiclePlate: '34 abc 12', ...patch }
}
const review = (id, createdAt, patch = {}) => ({ id, attributes: { value: 4, comment: 'Yorum ' + id, createdAt, user: { data: { id: 90 + id, attributes: { name: 'ismail', surname: 'kaya' } } }, ...patch } })
// HAKEDIS.md §2: the reply of business-earnings/<id>. The screens take every amount from it.
const summaryOf = (patch = {}) => ({
  servisId: 12, hesaplandi: NOON.toISOString(),
  kazanilan: { bugun: 0, hafta: 0, ay: 0, yil: 0, toplam: 0, adet: 0 },
  bekleyen: { toplam: 0, adet: 0, nomupay: 0, iban: 0, incelemede: 0 },
  odenen: { toplam: 0, adet: 0 }, beklenen: { toplam: 0, adet: 0 }, askida: { adet: 0 }, kalemler: [], ...patch,
})
// The documented example of business 11, for the business of these screens.
const DOC = summaryOf({
  kazanilan: { bugun: 0, hafta: 192, ay: 408, yil: 408, toplam: 408, adet: 2 },
  bekleyen: { toplam: 408, adet: 2, nomupay: 192, iban: 216, incelemede: 0 },
  kalemler: [
    { randevuId: 588, sinif: 'bekleyen', tutar: 192, kanal: 'nomupay', asama: 'itiraz_suresi', tarih: '2026-12-23T16:09:27.388Z', odemeTarihi: null },
    { randevuId: 566, sinif: 'bekleyen', tutar: 216, kanal: 'platform_iban', asama: 'fatura_bekliyor', tarih: '2026-12-13T17:05:00.324Z', odemeTarihi: null },
  ],
})
const refused = () => Object.assign(Error('Forbidden'), { status: 403 })
function clockAt(t) { t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: NOON }) }
async function panel(t, { visits = [], summary = summaryOf(), reviews = [], questions = [], blocks = [], service = {}, fail, services } = {}) {
  clockAt(t)
  const w = await open('/isletmem', {
    records: { 12: { rating: 4.8, ratingCount: 3, ...service } }, services,
    stubs: { './PanelDashboard': null, './PanelSetup': null, './PanelExtras': null, '../profilim/randevular/AppointmentList': { default: box('visits') }, '@/components/BrowserPush': { BrowserPush: box('push') } },
    answer: ({ target }) => {
      if (fail?.test(target)) throw Error('Sunucu hatası')
      if (target.startsWith('/api/user/appointments')) return { data: visits }
      if (target.startsWith('business-earnings')) return typeof summary === 'function' ? summary() : { data: summary }
      if (target.startsWith('business-reviews')) return { data: reviews }
      if (target.startsWith('questions')) return { data: questions }
      if (target.startsWith('saat-kapatmalari')) return { data: blocks }
    },
  })
  return Object.assign(w, screenTools(w))
}
function screenTools(w) {
  const { r } = w
  const has = text => r.text().includes(text)
  const label = name => r.find(node => node.props['aria-label'] === name)
  const by = (key, value) => r.find(node => key in node.props && (value === undefined || node.props[key] === value))
  const press = async node => { node.props.onClick({ preventDefault() {}, currentTarget: node, target: node }); await r.settle() }
  return { has, label, by, press, alert: () => by('role', 'alertdialog').map(node => r.text(node))[0] }
}

test('E39-01 hero: one h1, the stored rating, open or closed, no second bell', async t => {
  const w = await panel(t)
  const hero = () => w.r.text(w.by('data-panel-hero')[0])
  assert.deepEqual(w.r.find(node => node.type === 'h1').map(node => w.r.text(node)), ['Oto 12'])
  assert.match(hero(), /SERVİS PANELİOto 124,8 · 3 yorumAçık · 18:00$/)
  assert.equal(w.label('Bildirimler').length, 0)
  for (const [service, text] of [[{ available: false }, /Kapalı$/], [{ is_open_24_7: true }, /Açık$/], [{ ratingCount: 0 }, /Yorum yokAçık/]]) {
    t.mock.timers.reset()
    const other = await panel(t, { service })
    assert.match(other.r.text(other.by('data-panel-hero')[0]), text)
  }
})

test('E39-02 strip: three cards in order, the period menu changes the amount and closes with Escape', async t => {
  const w = await panel(t, { visits: [near(35)], summary: summaryOf({ kazanilan: { bugun: 100, hafta: 100, ay: 300, yil: 300, toplam: 300, adet: 2 } }) })
  const strip = () => w.r.text(w.by('data-summary')[0])
  assert.equal(strip(), 'Bugün1randevuSizi bekleyen0işlemBu hafta100 ₺hakediş')
  assert.deepEqual(w.r.find((node, parents) => node.type === 'a' && parents.some(p => 'data-summary' in p.props)).map(node => node.props.href), ['/profilim/randevular', '/profilim/randevular', '/isletmem/kazanc'])
  assert.equal(w.r.find((node, parents) => node.type === 'button' && parents.some(p => p.type === 'a')).length, 0, 'no button in a link')
  const button = () => w.r.find(node => node.props['aria-haspopup'] === 'menu')[0]
  await w.press(button())
  assert.equal(button().props['aria-expanded'], true)
  w.by('role', 'menu')[0].props.onKeyDown({ key: 'Escape', preventDefault() {} })
  await w.r.settle()
  assert.equal(w.by('role', 'menu').length, 0)
  await w.press(button())
  assert.deepEqual(w.by('role', 'menuitemradio').map(node => [w.r.text(node), node.props['aria-checked']]), [['Bugün', false], ['Bu hafta', true], ['Bu ay', false], ['Bu yıl', false]])
  await w.press(w.by('role', 'menuitemradio')[2])
  assert.match(strip(), /Bu ay300 ₺hakediş$/)
  assert.match(w.r.text(), /Bu ay hakediş300 ₺/)
  assert.equal(w.r.find(node => node.type === 'select').length, 0)
})

test('E39-03 switch: closing asks first, opening does not; one request; a failed save goes back', async t => {
  const w = await panel(t)
  const button = () => w.by('role', 'switch')[0]
  await w.press(button())
  assert.match(w.alert(), /^Randevuya kapatSiz yeniden açana kadar müşteriler işletmenize randevu alamaz\. Mevcut randevularınız etkilenmez\./)
  await w.do(() => w.r.press('Vazgeç'))
  assert.deepEqual([w.writes, button().props['aria-checked']], [[], true])
  await w.press(button())
  const free = w.hold(/^PUT/)
  const close = w.r.button('Kapat')
  close.props.onClick()
  close.props.onClick()
  await w.r.settle()
  assert.deepEqual([button().props['aria-checked'], button().props.disabled], [false, true], 'moves at once, locked while saving')
  assert.ok(w.by('data-panel-hero').length, 'the panel stays')
  await free()
  assert.deepEqual(w.writes, [['PUT', 'services/12', { data: { available: false } }]])
  assert.ok(w.has('Randevuya kapalı') && w.has('Yeniden açana kadar randevu alınamaz'))
  assert.equal(w.alert(), undefined, 'silent success')
  w.db.fail = /^PUT/
  await w.press(button())
  assert.equal(w.writes.length, 2, 'no question')
  assert.equal(button().props['aria-checked'], false)
  assert.match(w.alert(), /KaydedilemediDurum değiştirilemedi\. Bağlantınızı kontrol edip yeniden deneyin\./)
})

test('E39-05 earnings card: the recorded commission, only visible and confirmed visits, whole lira', async t => {
  const w = await panel(t, {
    visits: [near(120, { commissionRate: 25 }), near(-60, { id: 2, status: 'Tamamlandı' }), near(60, { id: 3, hiddenByService: true }), near(90, { id: 4, archivedByService: true }), near(90, { id: 5, status: 'Beklemede' })],
    summary: summaryOf({ kazanilan: { bugun: 270.5, hafta: 270.5, ay: 270.5, yil: 270.5, toplam: 270.5, adet: 1 }, bekleyen: { toplam: 270.5, adet: 1, nomupay: 270.5, iban: 0, incelemede: 0 } }),
  })
  assert.match(w.r.text(), /KazançDetayAktarım bekleyen270,50 ₺Bu hafta hakediş271 ₺Beklenen \(1 onaylı\)225 ₺/)
})

test('panel earnings come from the summary: the documented 408 TL, one amount, no channel split, no settlement pages', async t => {
  const w = await panel(t, { visits: [near(35)], summary: DOC })
  assert.match(w.r.text(), /KazançDetayAktarım bekleyen408,00 ₺Bu hafta hakediş192 ₺Beklenen \(1 onaylı\)270 ₺/)
  assert.match(w.r.text(w.by('data-summary')[0]), /Bu hafta192 ₺hakediş$/)
  const amounts = []
  for (const index of [0, 2, 3]) {
    await w.press(w.r.find(node => node.props['aria-haspopup'] === 'menu')[0])
    await w.press(w.by('role', 'menuitemradio')[index])
    amounts.push(w.r.text(w.by('data-summary')[0]).match(/(Bugün|Bu ay|Bu yıl)(\d+) ₺hakediş$/).slice(1).join(' '))
  }
  assert.deepEqual(amounts, ['Bugün 0', 'Bu ay 408', 'Bu yıl 408'])
  assert.doesNotMatch(w.r.text(), /NomuPay|IBAN|192,00|216/)
  assert.deepEqual([w.reads('business-earnings/12'), w.reads('business-settlements')], [1, 0])
  assert.equal(w.by('role', 'alert').length, 0)
})

test('panel: amounts sent as decimal text ("408.00") show the same amounts, with no error', async t => {
  const text = value => value.toFixed(2)
  const summary = { ...DOC, kazanilan: { ...DOC.kazanilan, hafta: text(192), ay: '408', toplam: text(408) },
    bekleyen: { ...DOC.bekleyen, toplam: text(408), nomupay: text(192), iban: text(216) }, odenen: { toplam: '0.00', adet: '0' },
    kalemler: DOC.kalemler.map(item => ({ ...item, tutar: text(item.tutar) })) }
  const w = await panel(t, { visits: [near(35)], summary })
  assert.match(w.r.text(), /KazançDetayAktarım bekleyen408,00 ₺Bu hafta hakediş192 ₺/)
  assert.match(w.r.text(w.by('data-summary')[0]), /Bu hafta192 ₺hakediş$/)
  assert.equal(w.by('role', 'alert').length, 0)
})

test('panel: a failed, refused or malformed summary shows 0 and no notice, as on mobile; a summary read before stays', async t => {
  const alerts = w => w.by('role', 'alert').map(node => w.r.text(node))
  const card = w => w.r.find(node => node.type === 'a' && node.props.href === '/isletmem/kazanc' && /Aktarım bekleyen/.test(w.r.text(node)))
  for (const summary of [() => { throw Error('Sunucu hatası') }, () => { throw refused() }, () => ({ data: [] }), () => ({ data: { ...DOC, servisId: 13 } }),
    () => ({ data: { ...DOC, bekleyen: { ...DOC.bekleyen, toplam: '408,00' } } }), () => ({ data: { ...DOC, kalemler: undefined } }), () => ({})]) {
    const w = await panel(t, { visits: [near(35)], summary })
    // ServisPaneli.tsx:392-394: Number(k?.hafta || 0). No error, no retry, nothing read instead.
    assert.deepEqual(alerts(w), [])
    assert.match(w.r.text(w.by('data-summary')[0]), /^Bugün1randevuSizi bekleyen0işlemBu hafta0 ₺hakediş$/)
    assert.match(w.r.text(card(w)[0]), /^Aktarım bekleyen0,00 ₺Bu hafta hakediş0 ₺Beklenen \(1 onaylı\)\d+ ₺/, 'the waiting amount and the period amount are 0; the expected amount is the visits\' own')
    assert.doesNotMatch(w.r.text(), /408|192|Tutarlar gösterilemiyor|Tekrar dene/)
    assert.equal(w.reads('business-settlements'), 0, 'no fall back to the settlement rows')
    assert.ok(w.r.find(node => node.type === 'h2').some(node => w.r.text(node) === 'Kazanç'))
    t.mock.timers.reset()
  }
  let reply = () => { throw Error('Sunucu hatası') }
  const w = await panel(t, { visits: [near(35)], summary: () => reply() })
  reply = () => ({ data: DOC })
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.deepEqual(alerts(w), [])
  assert.match(w.r.text(card(w)[0]), /^Aktarım bekleyen408,00 ₺/)
  reply = () => { throw refused() }
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.deepEqual(alerts(w), [])
  assert.match(w.r.text(card(w)[0]), /^Aktarım bekleyen408,00 ₺/, 'the summary read before stays')
})

test('E39-06/07/14/18 order of the blocks, separate warnings, no staff link and no staff request', async t => {
  const questions = Array.from({ length: 12 }, () => ({ status: 'pending', service: { id: 12 } }))
  const w = await panel(t, { questions })
  const text = w.r.text()
  const heads = ['İşletmenizi güçlendirin', 'Bugünün akışı', 'Kazanç', 'Hızlı işlemler', 'Müşteri memnuniyeti']
  assert.deepEqual(w.r.find(node => node.type === 'h2').map(node => w.r.text(node)), heads)
  assert.ok(text.indexOf('Müşteri memnuniyeti') < text.indexOf('Sayfam nasıl görünüyor?'))
  const visits = w.r.find(node => node.type === 'x-visits')[0]
  const order = w.r.find(() => true)
  assert.ok(order.indexOf(w.label('Öneriler')[0]) < order.indexOf(visits) && order.indexOf(visits) < order.findIndex(node => node.props.id === 'flow-title'))
  assert.equal(w.reads('technicians'), 0)
  assert.ok(!w.has('Personel'))
  const nav = w.r.find(node => node.type === 'nav')[0]
  assert.equal(nav.children.length, 6)
  assert.equal(w.r.text(nav), 'Saat KapatHepsi açıkFiyatlar2 hizmetÇalışma Saatleri09:00–18:00İndirimlerKampanya oluşturYorumlar4,8 · 39+Sorularyanıt bekliyor')

  t.mock.timers.reset()
  clockAt(t)
  // The setup comes first when hours or prices are missing, so the warnings are rendered on their own.
  const alone = await open('/isletmem/kazanc', {
    stubs: { '../profilim/randevular/AppointmentList': { default: box('visits') } },
    pages: r => {
      const D = r.load(path.join(W, 'PanelDashboard.tsx')).default
      return { kazanc: () => React.createElement(D, { service: { id: 12, working_hours: null, car_wash_pricing: null }, visitsState: 'ready', appointments: [], summary: summaryOf(), summaryFailed: false, ratings: [], ratingsFailed: false, unanswered: 0, blocks: [], hoursState: 'ready', refresh: async () => {} }) }
    },
  })
  const warnings = alone.r.find(node => node.type === 'a' && /border-(red|amber)-200/.test(node.props.className))
  assert.deepEqual(warnings.map(node => [node.props.href, /border-red/.test(node.props.className)]), [['/isletmem/calisma-saatleri', true], ['/isletmem/fiyatlar', true], ['/isletmem/servis-bilgileri', false]])
})

test('E39-08/09 satisfaction: the newest review, stars, the long date, no percentages; empty and failed differ', async t => {
  const w = await panel(t, { reviews: [review(9, '2026-11-01T09:00:00.000Z'), review(2, '2026-12-05T09:00:00.000Z')] })
  const text = w.r.text().slice(w.r.text().indexOf('Müşteri memnuniyeti'))
  assert.match(text, /4,83 yorum54321ismail K\.Yorum 25 Aralık 2026/)
  assert.doesNotMatch(text, /%/)
  assert.equal(w.label('4 yıldız').length, 1)
  const EMPTY = 'Henüz yorum yokTamamlanan randevulardan sonra müşterileriniz değerlendirme yapabilir.'
  t.mock.timers.reset()
  assert.ok((await panel(t)).has(EMPTY))
  t.mock.timers.reset()
  const failed = await panel(t, { fail: /^business-reviews/ })
  assert.ok(!failed.has('Henüz yorum yok') && failed.has('Yorumlar alınamadı.'))
})

test('E39-11 one loading text; returning to the tab reads once, not at once and not during a save', async t => {
  const w = await panel(t)
  await w.go('/isletmem/fiyatlar')
  const heard = {}
  w.document.addEventListener = (name, run) => { heard[name] = run }
  const free = w.hold(/^GET services/)
  await w.go('/isletmem')
  assert.equal(w.r.text().split('Panel hazırlanıyor…').length, 2)
  assert.doesNotMatch(w.r.text(), /yükleniyor/i)
  await free()
  const back = async () => { heard.visibilitychange(); await w.r.settle() }
  const reads = w.reads('services/12')
  await back()
  assert.equal(w.reads('services/12'), reads, 'just read')
  t.mock.timers.tick(6000)
  const slow = w.hold(/^GET/)
  await back()
  assert.equal(w.reads('services/12'), reads + 1)
  assert.ok(w.has('Bugün takviminiz boş') && !w.has('Panel hazırlanıyor…'), 'the content stays')
  await slow()
  t.mock.timers.tick(6000)
  await w.press(w.by('role', 'switch')[0])
  const saving = w.hold(/^PUT/)
  await w.do(() => w.r.press('Kapat'))
  await back()
  assert.equal(w.reads('services/12'), reads + 1, 'not while saving')
  await saving()
})

test('E39-11 a failed first read ends the loading; Tekrar dene opens the panel', async t => {
  const w = await panel(t)
  await w.go('/isletmem/fiyatlar')
  w.db.fail = /^GET services/
  await w.go('/isletmem')
  assert.doesNotMatch(w.r.text(), /hazırlanıyor/)
  w.db.fail = null
  await w.do(() => w.r.press('Tekrar dene'))
  assert.equal(w.by('data-panel-hero').length, 1)
})

test('E39-12 the page card has the logo, or the eye without a photo', async t => {
  const card = w => w.r.find((node, parents) => node.type === 'img' && parents.some(p => p.props.href === '/servis-ara/12'))
  const w = await panel(t)
  assert.equal(card(w)[0].props.src, 'https://api.tamirhanem.com/kapak.webp')
})

test('E39-13 flow: progress, the next visit, the ŞİMDİ line before it, a finished row on one line', async t => {
  const w = await panel(t, { visits: [near(35), near(-120, { id: 2, status: 'Tamamlandı', customerName: 'Veli' })], blocks: [{ id: 4, tarih: near(0).appointmentDate, baslangic: '15:00', bitis: '16:00' }] })
  const text = w.r.text()
  for (const part of ['ARA24', 'Perşembe', '2 randevu · 1 kapalı saat', '1 biten', '0 süren', '1 sırada', '%50', 'SIRADAKİ · 35 dk sonra', 'YarınBoş', 'Bu hafta1 randevu', 'Tümü', '34 ABC 12']) assert.ok(text.includes(part), part)
  assert.deepEqual(w.r.find(node => node.type === 'li' && ('data-state' in node.props || 'data-now' in node.props)).map(node => node.props['data-state'] ?? w.r.text(node)), ['done', 'ŞİMDİ 12:00', 'next', 'closed'])
  assert.doesNotMatch(text, /Bu hafta tamamlanan|Randevuları yönet/)
  t.mock.timers.reset()
  const first = await panel(t, { visits: [near(35)] })
  assert.equal(first.by('data-now').length, 0, 'no line before the first item')
  t.mock.timers.reset()
  const empty = await panel(t)
  for (const part of ['Randevu yok', 'Bugün takviminiz boş', 'Yeni randevu geldiğinde bildirim alırsınız; randevular burada saat sırasıyla görünür.']) assert.ok(empty.has(part), part)
  assert.equal(empty.r.find(node => node.type === 'a' && empty.r.text(node).includes('Bugün için saat kapat'))[0].props.href, '/isletmem/kapali-saatler')
  t.mock.timers.reset()
  assert.ok(!(await panel(t, { fail: /^saat-kapatmalari/ })).has('Bugün takviminiz boş'), 'unknown hours are not an empty day')
})

test('E39-15 suggestions: text by the number of photos, the ladder and the end after 2200 ms', async t => {
  const w = await panel(t, { service: { gallery: [], has_wifi: false } })
  assert.ok(w.has('0/3 öneri tamam · müşteriler dolu sayfaları tercih eder'))
  assert.ok(w.has('Bekleme alanı, yıkama hattı ve biten işlerden en az 3 fotoğraf ekleyin.'))
  assert.equal(w.r.text(w.by('data-ladder')[0]), '123')
  const push = () => w.r.find(node => node.type === 'x-push')[0]
  push().props.onSubscription(false)
  await w.r.settle()
  Object.assign(w.db.services[12], { gallery: [{ id: 71, url: '/a.webp' }] })
  t.mock.timers.tick(1)
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.ok(w.has('1/3 fotoğraf. Bekleme alanı ve yıkama hattından kareler ekleyin.'))
  Object.assign(w.db.services[12], { gallery: [1, 2, 3].map(id => ({ id, url: '/x' })), has_wifi: true, has_tv: true })
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  push().props.onSubscription(true)
  await w.r.settle()
  assert.ok(w.has('Tüm öneriler tamamSayfanız en güçlü haliyle görünüyor.'))
  t.mock.timers.tick(2200)
  await w.r.settle()
  assert.equal(w.label('Öneriler').length, 0)
})

test('E39-16 setup scene: 2 / 4, one next step with the only full button, no coordinates; the photo is saved from here', async t => {
  const w = await panel(t, { service: { ProfilePicture: null, car_wash_pricing: {} } })
  const steps = w.by('data-step')
  assert.deepEqual(w.r.find(node => node.type === 'h1').map(node => w.r.text(node)), ['Oto 12'])
  assert.ok(w.has('İŞLETME KURULUMU') && w.has('2 / 4') && w.has('2 adım kaldı. Tamamlayınca paneliniz açılır.'))
  assert.deepEqual(steps.map(node => /TAMAMLANDI|\d\. ADIM(SIRADAKİ)?/.exec(w.r.text(node))[0]), ['1. ADIMSIRADAKİ', '2. ADIM', 'TAMAMLANDI', 'TAMAMLANDI'])
  assert.equal(w.by('data-step-button').length, 1)
  assert.deepEqual(steps.slice(1).map(node => node.children[0].props.href), ['/isletmem/fiyatlar', '/isletmem/calisma-saatleri', '/isletmem/servis-bilgileri'])
  assert.equal(w.r.find(node => /^(latitude|longitude)$/.test(node.props.name)).length, 0)
  const text = w.r.text()
  assert.ok(text.indexOf('Zorunlu adımlar') < text.indexOf('sonra da yapabilirsiniz') && text.indexOf('sonra da yapabilirsiniz') < text.indexOf('zorunlu adımlar tamamlanınca açılır.'))
  assert.equal(w.by('data-panel-hero').length, 0)
  const input = () => w.r.find(node => node.props['aria-label'] === 'İşletme fotoğrafı, Fotoğraf seç')[0]
  const choose = async file => { input().props.onChange({ target: { files: [file], value: 'x' } }); await w.r.settle() }
  await choose({ type: 'image/png', size: 6 * 1024 * 1024 })
  assert.match(w.alert(), /Tamamlanamadı/)
  assert.equal(w.calls.filter(call => call.method !== 'GET').length, 0)
  await w.do(() => w.r.press('Tamam'))
  await choose({ type: 'image/png', size: 5 })
  assert.deepEqual(w.writes, [['PUT', 'services/12', { data: { ProfilePicture: 501 } }]])
  assert.ok(w.has('3 / 4'))
  t.mock.timers.reset()
  assert.ok((await panel(t, { service: { ProfilePicture: null, car_wash_pricing: {}, working_hours: null, phone: '' } })).has('İşletmenizi yayına hazırlayalım. Dört kısa adımdan sonra paneliniz açılır.'))
})

test('E39-17 celebration: the whole screen, confetti that stops for reduced motion, not a second time', async t => {
  const w = await panel(t, { service: { car_wash_pricing: {} } })
  await w.go('/isletmem/fiyatlar')
  w.db.services[12].car_wash_pricing = record(12).car_wash_pricing
  await w.go('/isletmem')
  const dialog = w.r.find(node => node.type === 'dialog')[0]
  assert.match(dialog.props.className, /h-dvh.*w-screen/)
  assert.match(w.r.text(dialog), /KURULUM TAMAMLANDIHazırsınız!Oto 12 artık müşterilerden randevu almaya hazır\. Paneliniz açılıyor\.Paneli aç/)
  assert.equal(w.by('data-confetti').length, 34)
  assert.match(w.r.text(w.r.find(node => node.type === 'style')[0]), /prefers-reduced-motion: reduce\) \{ \[data-confetti\] \{ display: none/)
  await w.go('/isletmem/fiyatlar')
  await w.go('/isletmem')
  assert.equal(w.r.find(node => node.type === 'dialog').length, 0)
})

// ---- E23: earnings ----
const ROWS = [
  { id: 1, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 270, platform_komisyonu: 30, odenen_tutar: 300, createdAt: '2026-12-20T09:00:00.000Z', visit: { id: 40, customerName: 'Ayşe', vehicleBrand: 'Fiat', vehicleModel: 'Egea Cross Plus', vehiclePlate: '34 xy 1', serviceItems: [{ name: 'İç yıkama', price: 300 }] } } },
  { id: 3, attributes: { senaryo: 'gelmedi', durum: 'hesaplandi', servis_payi: 325, platform_komisyonu: 85, odenen_tutar: 650, kullanici_iade: 240, sgate_released_at: new Date(2026, 11, 18, 12).toISOString(), visit: { id: 41 } } },
  { id: 5, attributes: { senaryo: 'free_rebook_credit', durum: 'hesaplandi', servis_payi: 0, platform_komisyonu: 0 } },
]
// The server's result for ROWS: appointment 40 waits for its transfer, 41 was transferred.
const PAID = summaryOf({
  kazanilan: { bugun: 0, hafta: 595, ay: 595, yil: 595, toplam: 595, adet: 2 },
  bekleyen: { toplam: 270, adet: 1, nomupay: 270, iban: 0, incelemede: 0 }, odenen: { toplam: 325, adet: 1 },
  kalemler: [
    { randevuId: 40, sinif: 'bekleyen', tutar: 270, kanal: 'nomupay', asama: 'aktarim_bekliyor', tarih: '2026-12-20T09:00:00.000Z', odemeTarihi: null },
    { randevuId: 41, sinif: 'odendi', tutar: 325, kanal: 'nomupay', asama: 'aktarildi', tarih: '2026-12-17T09:00:00.000Z', odemeTarihi: new Date(2026, 11, 18, 12).toISOString() },
  ],
})
/** summary: the data of business-earnings/12, or a function that replies or throws. */
async function earnings(t, { mode = 'enabled', pending = [], settlements = ROWS, summary = settlements === ROWS ? PAID : summaryOf(), post } = {}) {
  clockAt(t)
  const state = { mode, pending, settlements, summary, fail: null }
  const w = await open('/isletmem/kazanc', {
    stubs: { '../BusinessRecords': null, '../EarningsPending': null, '../profilim/randevular/PaymentStatus': { PaymentDialog: box('payment') } },
    answer: async ({ target, method }) => {
      if (state.fail?.test(target)) throw Error('Sunucu hatası')
      if (target === 'app-config') return { features: { paymentMode: state.mode } }
      if (method === 'POST') return post(target)
      if (target.startsWith('/api/user/appointments')) return { data: target.includes('history') ? [] : state.pending }
      if (target.startsWith('business-settlements')) return { data: state.settlements }
      if (target.startsWith('business-earnings')) return typeof state.summary === 'function' ? state.summary() : { data: state.summary }
    },
  })
  const tools = screenTools(w)
  return Object.assign(w, tools, {
    state,
    tab: name => tools.by('role', 'tab').find(node => w.r.text(node).startsWith(name)),
    panel: key => tools.by('id', 'kazanc-' + key)[0],
    posts: () => w.calls.filter(call => call.method === 'POST').map(call => call.target),
  })
}
const started = near(-30, { id: 7, status: 'İşlem Başladı', commissionRate: 10 })

test('E23-01/04 tabs: counts, one read, arrow keys and the shortcut', async t => {
  const w = await earnings(t, { pending: [near(35), started] })
  assert.deepEqual(w.by('role', 'tab').map(node => [w.r.text(node), node.props['aria-selected']]), [['Özet', true], ['Bekleyen 2', false], ['Geçmiş 2', false]])
  assert.deepEqual(['ozet', 'bekleyen', 'gecmis'].map(key => w.panel(key).props.hidden), [false, true, true])
  const calls = w.calls.length
  const key = async name => { w.by('role', 'tablist')[0].props.onKeyDown({ key: name, preventDefault() {} }); await w.r.settle() }
  await key('ArrowLeft')
  assert.equal(w.tab('Geçmiş').props['aria-selected'], true)
  await key('ArrowRight')
  const shortcut = w.r.find(node => node.type === 'button' && w.r.text(node) === '2 Bekleyen RandevuDetaylar için tıklayın')[0]
  await w.press(shortcut)
  assert.equal(w.tab('Bekleyen').props['aria-selected'], true)
  assert.equal(w.calls.length, calls, 'changing the tab asks for nothing')
  t.mock.timers.reset()
  assert.ok(!(await earnings(t)).has('Bekleyen Randevu'))
})

test('E23-02/03/16 summary: hero, share, four boxes, the sign after the amount', async t => {
  const w = await earnings(t, { pending: [near(35, { commissionRate: 25 }), started] })
  const text = w.r.text(w.panel('ozet'))
  assert.match(text, /Beklenen kazanç495,00 ₺2 onaylı randevudanİptalde en az495,00 ₺Aktarılan 325,00 ₺Bekleyen 270,00 ₺/)
  assert.match(text, /Kazanç ÖzetiToplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺Platform Payı115,00 ₺/)
  assert.equal(w.label('Aktarılan hakediş')[0].props['aria-valuenow'], 55)
  assert.doesNotMatch(w.r.text(), /₺\d+[.,]|Toplam tahsilat|brüt|NaN/)
  assert.doesNotMatch(text, /İade/)
  t.mock.timers.reset()
  const none = await earnings(t, { settlements: [] })
  assert.ok(none.has('Onaylı randevu yok'))
  assert.equal(none.label('Aktarılan hakediş')[0].props['aria-valuenow'], 0)
})

test('E23-05/06 empty texts; a failed list shows its error and Tekrar dene, never the empty text', async t => {
  const w = await earnings(t, { settlements: [] })
  assert.ok(w.r.text(w.panel('bekleyen')).includes('Bekleyen randevu yokOnaylanmış randevularınız burada görünecek'))
  assert.ok(w.r.text(w.panel('gecmis')).includes('Henüz hesaplaşma kaydı yokTamamlanan randevularınız burada görünecek'))
  assert.equal(w.r.find(node => node.type === 'select').length, 0)
  w.state.fail = /appointments\?serviceId|business-settlements/
  await w.press(w.label('Kazançları yenile')[0])
  assert.doesNotMatch(w.r.text(), /Bekleyen randevu yok|Henüz hesaplaşma|yükleniyor/)
  // One error box, right under the title: before the tabs and outside every panel.
  const box = w.by('role', 'alert')
  assert.equal(box.length, 1)
  assert.equal(w.r.text(box[0]), 'Sunucu hatasıTekrar dene')
  assert.ok(w.r.find(node => node.props.role === 'tablist')[0] && w.r.text().indexOf('Sunucu hatası') < w.r.text().indexOf('Özet'), 'above the tabs')
  for (const key of ['ozet', 'bekleyen', 'gecmis']) assert.equal(w.r.text(w.panel(key)), '', key)
  w.state.fail = null
  await w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Tekrar dene' && parents.includes(box[0]))[0])
  assert.ok(w.has('Bekleyen randevu yok'))
})

test('E23-10/17 pending card: red strip, the breakdown, no question, one request for a double click', async t => {
  let free
  const wait = new Promise(done => { free = done })
  const w = await earnings(t, { pending: [started, near(60 * 48, { id: 8, paymentMethod: 'wallet', creditServiceAmount: 250 })], post: async () => { await wait; return { success: true, appointment: { id: 7, status: 'İşlem Başladı', serviceCompletionConfirmed: true, updatedAt: NOON.toISOString() } } } })
  const [card, credit] = w.r.find((node, parents) => node.type === 'article' && parents.some(p => p.props.id === 'kazanc-bekleyen'))
  assert.equal(card.children[0].props['data-tone'], 'red')
  assert.match(w.r.text(card), /İŞLEM BAŞLADI24 Ara Per · 11:30 · Saati geldiAli#7DIŞ YIKAMATR34 ABC 12Müşterinin ödediği300,00 ₺Platform payı− 30,00 ₺Size kalacak270,00 ₺Müşteri artık iptal edemez; hakediş kesinleşti\.KartTamamlaÖdeme durumuRandevuyu açDetayları gör/)
  assert.match(w.r.text(credit), /Kredi farkı− 50,00 ₺Fatura tutarınız \(KDV dahil\)250,00 ₺Randevuya 24 saatten fazla var; müşteri ücretsiz iptal edebilir\.Kredi/)
  const button = w.r.button('Tamamla')
  button.props.onClick()
  button.props.onClick()
  await w.r.settle()
  assert.equal(w.r.button('Tamamlanıyor…').props.disabled, true)
  free()
  await w.r.settle()
  assert.deepEqual(w.posts(), ['appointments/7/confirm-completion'])
  assert.deepEqual(w.asked, [], 'no browser question')
  assert.ok(w.has('Müşteriye hatırlat') && w.has('Otomatik tamamlanmaya'))
  assert.equal(w.status(), 'Tamamlama onayınız kaydedildi.')
})

test('an unconfirmed completion is an error and reads the list again', async t => {
  const w = await earnings(t, { pending: [started], post: async () => ({ success: true }) })
  const reads = w.reads('/api/user/appointments?serviceId')
  await w.do(() => w.r.press('Tamamla'))
  assert.equal(w.status(), 'Tamamlama yanıtı doğrulanamadı. Randevuyu kontrol edin.')
  assert.equal(w.reads('/api/user/appointments?serviceId'), reads + 1)
  assert.equal(w.r.button('Tamamla').props.disabled, false)
})

test('E23-12 reminder: the three lines, the error inside the window, one request, the result', async t => {
  let reply = { success: true }
  const w = await earnings(t, { pending: [{ ...started, completedByService: true }], post: async () => reply })
  await w.do(() => w.r.press('Müşteriye hatırlat'))
  const dialog = () => w.r.text(w.r.find(node => node.type === 'dialog')[0])
  for (const line of ['SMS ile bildirim gönderilecek', 'Push bildirim gönderilecek', 'Müşteri onay verirse randevu hemen tamamlanır; ödemeniz 24 saatlik itiraz süresinden sonra hesabınıza aktarılır.']) assert.ok(dialog().includes(line), line)
  await w.do(() => w.r.press('Gönder'))
  assert.match(dialog(), /Hatırlatma doğrulanamadı/)
  assert.doesNotMatch(dialog(), /Hatırlatma Gönderildi/)
  reply = { success: true, data: { appointmentId: 7, smsSent: true, notificationCreated: true } }
  const send = w.r.button('Gönder')
  send.props.onClick()
  send.props.onClick()
  await w.r.settle()
  assert.equal(w.posts().length, 2)
  assert.match(dialog(), /Hatırlatma GönderildiRandevu #7Müşteriye bildirim ve SMS olarak hatırlatma gönderildi\.Müşteri onaylarsa randevu hemen tamamlanır; ödemeniz 24 saat sonra aktarılır\.Tamam$/)
  await w.do(() => w.r.press('Tamam'))
  // Reminded: the button can still take the focus back; it opens the result and sends nothing.
  const reminded = w.r.button('Hatırlatıldı')
  assert.ok(!reminded.props.disabled, 'not disabled: it can take the focus back')
  assert.equal(reminded.props['aria-disabled'], true)
  await w.do(() => w.r.press('Hatırlatıldı'))
  assert.match(w.r.text(w.r.find(node => node.type === 'dialog')[0]), /Hatırlatma Gönderildi/)
  assert.equal(w.posts().length, 2)
})

test('E23-11 past card: strip, identity, breakdown, details; a record without a visit works', async t => {
  const w = await earnings(t)
  const [open, paid] = w.by('data-settlement')
  assert.match(w.r.text(open), /AKTARIM SIRADATamamlandıAyşe#40Fiat Egea CrossİÇ YIKAMATR34 XY 1Müşterinin ödediği300,00 ₺Platform payı− 30,00 ₺Net hakediş270,00 ₺NomuPay hesabınıza aktarılacak.*20 Ara 2026$/)
  assert.match(w.r.text(paid), /AKTARILDIMüşteri GelmediMüşteri.*Müşteriye iade− 240,00 ₺.*Hesabınıza geçen325,00 ₺NomuPay hesabınıza 18 Ara 12:00 aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer/)
  assert.match(w.r.text(paid), /#41.*Ödeme /)
  await w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Detayları gör' && parents.some(p => p.props['data-settlement'] === 1))[0])
  assert.match(w.r.text(w.by('data-settlement', 1)[0]), /Detayları gizle.*İç yıkama300,00 ₺AraçFiat Egea CrossPlaka34 XY 1/)
  t.mock.timers.reset()
  assert.ok((await earnings(t, { settlements: [{ id: 6, attributes: { senaryo: 'reddedildi', servis_payi: 0 } }] })).has('Bu kayıttan ödemeYok'))
})

test('earnings summary: the documented 408 TL with its two channel rows; no rows when nothing waits', async t => {
  const w = await earnings(t, { settlements: [], summary: DOC })
  const text = w.r.text(w.panel('ozet'))
  assert.match(text, /Aktarılan 0,00 ₺Bekleyen 408,00 ₺/)
  assert.match(text, /Kazanç ÖzetiToplam Hakediş408,00 ₺Aktarım Bekleyen408,00 ₺Aktarılan0,00 ₺Platform Payı0,00 ₺NomuPay hesabınıza aktarılacak192,00 ₺Platformdan IBAN'ınıza ödenecek216,00 ₺$/)
  assert.equal(w.label('Aktarım bekleyen tutarın dağılımı').length, 1)
  assert.equal(w.reads('business-earnings/12'), 1)
  t.mock.timers.reset()
  const none = await earnings(t, { settlements: [] })
  assert.doesNotMatch(none.r.text(), /NomuPay hesabınıza aktarılacak|Platformdan IBAN/)
  assert.equal(none.label('Aktarım bekleyen tutarın dağılımı').length, 0)
  t.mock.timers.reset()
  // Only the IBAN part waits: both rows are still shown, as on mobile.
  const iban = await earnings(t, { settlements: [], summary: summaryOf({ bekleyen: { toplam: 216, adet: 1, nomupay: 0, iban: 216, incelemede: 0 } }) })
  assert.match(iban.r.text(iban.panel('ozet')), /NomuPay hesabınıza aktarılacak0,00 ₺Platformdan IBAN'ınıza ödenecek216,00 ₺$/)
})

test('a cancelled or refunded row with servis_payi is in no total and its card shows nothing; a row without a visit too', async t => {
  const row = (id, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 999, platform_komisyonu: 111, odenen_tutar: 1110, createdAt: '2026-12-20T09:00:00.000Z', ...patch } })
  const settlements = [
    row(1, { durum: 'iptal', senaryo: 'iptal_24plus', visit: { id: 60, customerName: 'Can' } }),
    row(2, { durum: 'servise_odendi', sgate_released_at: new Date(2026, 11, 18, 12).toISOString(), odeme_tarihi: new Date(2026, 11, 18, 12).toISOString(), visit: { id: 61, customerName: 'Ece' } }),
    row(3, { visit: null }),
    row(4, { servis_payi: 192, platform_komisyonu: 21, odenen_tutar: 213, visit: { id: 588, customerName: 'Ali' } }),
  ]
  const w = await earnings(t, { settlements, summary: DOC })
  assert.match(w.r.text(w.panel('ozet')), /Toplam Hakediş408,00 ₺Aktarım Bekleyen408,00 ₺Aktarılan0,00 ₺Platform Payı21,00 ₺/)
  assert.doesNotMatch(w.r.text(), /999|111|1\.110/, 'the amounts of the rows that earned nothing appear nowhere')
  for (const id of [1, 2, 3]) {
    const card = w.by('data-settlement', id)[0]
    assert.match(w.r.text(card), /^ÖDEME YOK.*Bu kayıttan ödemeYokRandevu iptal ya da iade edildi; bu randevudan hakediş doğmadı.*20 Ara 2026$/, 'row ' + id)
    assert.equal(card.children[0].children[0].props['data-tone'], 'gray')
    assert.doesNotMatch(w.r.text(card), /₺|Ödeme \d|AKTARILDI|İPTAL$/)
  }
  assert.deepEqual(w.r.find((node, parents) => node.type === 'button' && node.props.disabled && parents.some(p => p.props['data-settlement'] === 3)).map(node => w.r.text(node)), ['Ödeme durumu', 'Randevuyu aç'])
  assert.match(w.r.text(w.by('data-settlement', 4)[0]), /^İTİRAZ SÜRESİTamamlandıAli#588.*Platform payı− 21,00 ₺Net hakediş192,00 ₺Aktarım 24 Ara 19:09 sonrası/)
})

test('history badges follow the item of the same appointment, whatever the row says', async t => {
  const kinds = [
    ['RANDEVU SÜRÜYOR', 'İş tamamlanınca hakedişinize eklenir', { sinif: 'beklenen', kanal: null, asama: 'is_suruyor' }],
    ['TELAFİ HAKKI AÇIK', 'Müşterinin telafi hakkı sürüyor; sonuca göre belli olacak', { sinif: 'askida', kanal: null, asama: 'telafi_bekliyor' }],
    ['İTİRAZ SÜRESİ', 'Aktarım 21 Ara 12:00 sonrası', { asama: 'itiraz_suresi' }],
    ['AKTARIM SIRADA', 'NomuPay hesabınıza aktarılacak', { asama: 'durduruldu' }],
    ['ÖDEME BEKLİYOR', "Platform tarafından IBAN'ınıza ödenecek", { kanal: 'platform_iban', asama: 'odeme_bekliyor' }],
    ['ÖDEME BEKLİYOR', "Kredi ödemesi: platforma 270,00 ₺ (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır", { kanal: 'platform_iban', asama: 'fatura_bekliyor' }],
    ['AKTARILDI', 'NomuPay hesabınıza 22 Ara 12:00 aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer', { sinif: 'odendi', asama: 'aktarildi', odemeTarihi: new Date(2026, 11, 22, 12).toISOString() }],
    ["IBAN'A ÖDENDİ", "Platform 22 Ara 12:00 tarihinde IBAN'ınıza gönderdi", { sinif: 'odendi', kanal: 'platform_iban', asama: 'odendi', odemeTarihi: new Date(2026, 11, 22, 12).toISOString() }],
  ]
  // Marks of the row that do not decide the badge. (durum 'iptal' does: that row carries no item, see the A1 test.)
  const marks = [{ durum: 'hesaplandi' }, { durum: 'servise_odendi' }, { durum: 'hesaplandi', sgate_released_at: new Date(2026, 11, 18, 12).toISOString() }, { durum: 'odeme_bekliyor', odeme_kanali: 'platform_iban' }]
  const settlements = kinds.map((_, i) => ({ id: i + 1, attributes: { senaryo: 'tamamlandi', ...marks[i % marks.length], servis_payi: 270, platform_komisyonu: 30, odenen_tutar: 300, visit: { id: 70 + i } } }))
  const kalemler = kinds.map(([, , patch], i) => ({ randevuId: 70 + i, sinif: 'bekleyen', tutar: 270, kanal: 'nomupay', asama: null, tarih: new Date(2026, 11, 20, 12).toISOString(), odemeTarihi: null, ...patch }))
  const w = await earnings(t, { settlements, summary: summaryOf({ kalemler }) })
  for (const [i, [label, meta]] of kinds.entries()) {
    const text = w.r.text(w.by('data-settlement', i + 1)[0])
    assert.ok(text.startsWith(label + 'Tamamlandı'), text)
    assert.ok(text.includes(meta), label + ': ' + text)
  }
  assert.deepEqual(w.by('data-settlement').map(card => card.children[0].children[0].props['data-tone']), ['sky', 'gray', 'sky', 'amber', 'amber', 'amber', 'green', 'green'])
  // "Platform Payı": the six rows that earned (waiting or paid), not the running and the suspended one.
  assert.match(w.r.text(w.panel('ozet')), /Platform Payı180,00 ₺/)
})

test('A1 a cancelled row beside the valid row of the same appointment: "Ödeme yok" and no commission; of two valid rows one carries the item', async t => {
  const row = (id, visit, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 192, platform_komisyonu: 21, odenen_tutar: 213, createdAt: '2026-12-20T09:00:00.000Z', visit: { id: visit, customerName: 'Ali' }, ...patch } })
  const settlements = [
    row(1, 588, { durum: 'iptal', senaryo: 'iptal_24plus' }),
    row(2, 588),
    // Appointment 566 (216 TL to the IBAN): the row whose share is 216 carries it, the other one does not count again.
    row(3, 566, { servis_payi: 100, platform_komisyonu: 11, odenen_tutar: 111 }),
    row(4, 566, { servis_payi: 216, platform_komisyonu: 24, odenen_tutar: 240 }),
  ]
  const w = await earnings(t, { settlements, summary: DOC })
  const card = id => w.r.text(w.by('data-settlement', id)[0])
  assert.match(card(1), /^ÖDEME YOK.*Bu kayıttan ödemeYokRandevu iptal ya da iade edildi; bu randevudan hakediş doğmadı/)
  assert.doesNotMatch(card(1), /₺|İTİRAZ/)
  assert.match(card(2), /^İTİRAZ SÜRESİTamamlandıAli#588.*Platform payı− 21,00 ₺Net hakediş192,00 ₺/)
  assert.match(card(3), /^ÖDEME YOK.*Bu kayıttan ödemeYokBu randevunun hakedişi aynı randevunun diğer kaydında gösteriliyor/)
  assert.doesNotMatch(card(3), /₺|ÖDEME BEKLİYOR/)
  assert.match(card(4), /^ÖDEME BEKLİYORTamamlandıAli#566.*Platform payı− 24,00 ₺Net hakediş216,00 ₺/)
  assert.match(w.r.text(w.panel('ozet')), /Platform Payı45,00 ₺/, '21 + 24: neither the cancelled 21 nor the second 11')
})

test('A3 the amount of a card and the amount in its note are the item\'s, also when the row holds another share', async t => {
  const settlements = [{ id: 1, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', platform_kredi_faturasi: true, servis_payi: 250, platform_komisyonu: 24, odenen_tutar: 240, visit: { id: 566, customerName: 'Ece' } } },
    { id: 2, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 200, platform_komisyonu: 21, odenen_tutar: 213, visit: { id: 588, customerName: 'Ali' } } }]
  const w = await earnings(t, { settlements, summary: DOC })
  const credit = w.r.text(w.by('data-settlement', 1)[0])
  assert.match(credit, /Kredi farkı− 24,00 ₺Fatura tutarınız \(KDV dahil\)216,00 ₺Kredi ödemesi: platforma 216,00 ₺ \(KDV dahil\) ayrı fatura kesin; ödeme IBAN'ınıza yapılır/)
  assert.doesNotMatch(credit, /250/)
  const plain = w.r.text(w.by('data-settlement', 2)[0])
  assert.match(plain, /Net hakediş192,00 ₺/)
  assert.doesNotMatch(plain, /200,00/)
})

test('A2 the summary could not be read again but the rows were: a row the old summary has no item for is not judged', async t => {
  const row = (id, visit, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 192, platform_komisyonu: 21, odenen_tutar: 213, createdAt: '2026-12-20T09:00:00.000Z', visit: visit && { id: visit, customerName: 'Ali' }, ...patch } })
  const old = [row(1, 588), row(2, 700, { servis_payi: 500 })]
  let reply = () => ({ data: DOC })
  const w = await earnings(t, { settlements: old, summary: () => reply() })
  const card = id => w.r.text(w.by('data-settlement', id)[0])
  assert.match(card(2), /^ÖDEME YOK.*Bu kayıttan ödemeYokRandevu iptal ya da iade edildi; bu randevudan hakediş doğmadı/, 'fresh summary: the verdict stands')
  // The next round: the summary fails, the rows come fresh with a new one.
  reply = () => { throw Error('Sunucu hatası') }
  w.state.settlements = [...old, row(3, 701, { servis_payi: 350 }), row(4, 702, { durum: 'iptal', senaryo: 'iptal_24plus' }), row(5, null)]
  await w.press(w.label('Kazançları yenile')[0])
  assert.equal(w.r.text(w.by('role', 'alert')[0]), 'Hakediş özeti yenilenemedi; son okunan tutarlar gösteriliyor.Tekrar dene', 'one box, under the title')
  assert.match(card(1), /^İTİRAZ SÜRESİ.*Net hakediş192,00 ₺/, 'a row the old summary knows keeps its item')
  for (const id of [2, 3]) {
    assert.match(card(id), /^DURUM GÜNCELLENEMEDİTamamlandı.*Bu kayıttan ödeme–Hakediş özeti yenilenemedi; bu kaydın ödeme durumu şu an bilinmiyor/, 'row ' + id)
    assert.doesNotMatch(card(id), /₺|doğmadı|ÖDEME YOK|350|500/, 'row ' + id)
    assert.equal(w.by('data-settlement', id)[0].children[0].children[0].props['data-tone'], 'gray')
  }
  assert.match(card(4), /^ÖDEME YOK.*Bu kayıttan ödemeYok/, 'a cancelled row is decided by itself')
  assert.match(card(5), /^ÖDEME YOK.*Bu kayıttan ödemeYok/, 'a row without an appointment never has an item')
  // Both read again: the verdicts are back.
  reply = () => ({ data: DOC })
  await w.press(w.label('Kazançları yenile')[0])
  assert.doesNotMatch(w.r.text(), /yenilenemedi|GÜNCELLENEMEDİ/)
  assert.match(card(3), /^ÖDEME YOK.*hakediş doğmadı/)
})

test('a failed, refused or malformed summary: the old sums over the rows and the old badges, no notice, as on mobile; a summary read before stays', async t => {
  const cases = [
    () => { throw Error('Sunucu hatası') }, () => { throw refused() }, () => ({ data: [] }), () => ({ data: { ...PAID, servisId: 13 } }),
    () => ({ data: { ...PAID, odenen: { toplam: '325 TL' } } }), () => ({ data: { ...PAID, kalemler: [{ ...PAID.kalemler[0], sinif: 'iptal' }] } }), () => ({}),
  ]
  for (const summary of cases) {
    const w = await earnings(t, { pending: [started], summary })
    // OdemeTakibi.tsx:423-432 with sunercuOzet null: 481-489 sums over the rows, 492-520 badges, no notice, no channel rows.
    assert.deepEqual(w.by('role', 'alert'), [])
    assert.match(w.r.text(w.panel('ozet')), /Kazanç ÖzetiToplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺Platform Payı115,00 ₺/)
    assert.doesNotMatch(w.r.text(w.panel('ozet')), /NomuPay hesabınıza aktarılacak|Platformdan IBAN|NaN|Tekrar dene/)
    assert.equal(w.by('data-settlement').length, 2, 'the cards show the old view of their rows')
    assert.match(w.r.text(w.by('data-settlement', 1)[0]), /^AKTARIM SIRADATamamlandı.*Net hakediş270,00 ₺NomuPay hesabınıza aktarılacak/)
    assert.match(w.r.text(w.by('data-settlement', 3)[0]), /^AKTARILDIMüşteri Gelmedi.*Hesabınıza geçen325,00 ₺/)
    assert.equal(w.reads('business-settlements'), 1)
    t.mock.timers.reset()
  }
  let reply = () => { throw Error('Sunucu hatası') }
  const w = await earnings(t, { summary: () => reply() })
  reply = () => ({ data: PAID })
  await w.press(w.label('Kazançları yenile')[0])
  assert.match(w.r.text(w.panel('ozet')), /Toplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺Platform Payı115,00 ₺NomuPay hesabınıza aktarılacak270,00 ₺/, 'the server\'s summary is back with its channel rows')
  assert.equal(w.by('data-settlement').length, 2)
  reply = () => ({ data: { ...PAID, bekleyen: null } })
  await w.press(w.label('Kazançları yenile')[0])
  const STALE = 'Hakediş özeti yenilenemedi; son okunan tutarlar gösteriliyor.Tekrar dene'
  assert.equal(w.r.text(w.by('role', 'alert')[0]), STALE, 'one box under the title')
  assert.match(w.r.text(w.panel('ozet')), /Toplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺/, 'the summary read before stays')
  assert.equal(w.by('data-settlement').length, 2)
  reply = () => ({ data: PAID })
  await w.press(w.label('Kazançları yenile')[0])
  assert.doesNotMatch(w.r.text(), /yenilenemedi/)
})

test('E23-06/15 lead_gen shows only the closed screen; an unknown mode a retry', async t => {
  const w = await earnings(t, { mode: 'lead_gen', pending: [started] })
  assert.ok(w.has('Online ödeme kapalı') && w.has('Ödeme Takibi') && !w.has('Yarın'))
  assert.equal(w.r.find(node => node.type === 'a' && w.r.text(node) === 'Ana Sayfaya Dön')[0].props.href, '/isletmem')
  assert.equal(w.by('role', 'tab').length + w.reads('business-settlements') + w.reads('business-earnings') + w.reads('/api/user/appointments'), 0)
  assert.doesNotMatch(w.r.text(), /₺/)
  w.state.mode = 'other'
  await w.press(w.label('Kazançları yenile')[0])
  assert.match(w.r.text(), /Ödeme ayarları doğrulanamadı/)
  w.state.mode = 'enabled'
  await w.do(() => w.r.press('Tekrar dene'))
  assert.equal(w.by('role', 'tab').length, 3)
})

// ---- E37: reviews ----
async function reviewPage(t, { reviews = [], service = {}, fail } = {}) {
  const state = { fail }
  const w = await open('/isletmem/yorumlar', {
    records: { 12: service },
    stubs: { '../BusinessRecords': null, '../profilim/randevular/PaymentStatus': { PaymentDialog: box('payment') }, '@/components/ReportReview': { default: box('report') } },
    answer: ({ target }) => {
      if (state.fail?.test(target)) throw Error('Sunucu hatası')
      if (target.startsWith('business-reviews')) return { data: reviews }
    },
  })
  return Object.assign(w, screenTools(w), { state })
}

test('E37-02 the business card; without the record only the card is missing', async t => {
  const w = await reviewPage(t, { reviews: [review(1, '2026-12-19T09:00:00.000Z')], service: { location: '' } })
  assert.equal(w.r.text(w.label('Servis')[0]), 'Oto 12Konum Belirtilmemiş')
  const failed = await reviewPage(t, { reviews: [review(1, '2026-12-19T09:00:00.000Z')], fail: /^services/ })
  assert.equal(failed.label('Servis').length, 0)
  assert.ok(failed.has('Yorum 1'))
})

test('E37-03/04/05/07 summary and cards: average, bars, avatar or letter, time, names, no filter', async t => {
  const at = new Date(2026, 11, 19, 14, 5).toISOString()
  const w = await reviewPage(t, { reviews: [
    review(1, at, { value: 5 }), review(2, at, { comment: '', user: null }),
    review(3, at, { user: { data: { id: 5, attributes: { username: 'can', avatar: { data: { attributes: { url: '/me.webp' } } } } } } }),
  ] })
  assert.match(w.r.text(w.label('Puan özeti')[0]), /^4,33 Değerlendirme5\(1\)4\(2\)3\(0\)/)
  assert.match(w.r.find(node => node.props.style?.width)[1].props.style.width, /^66\.6/)
  const cards = w.r.find(node => node.type === 'article')
  assert.match(w.r.text(cards[0]), /^İismail kaya19\.12\.2026 14:055\/5Yorum 1/)
  assert.match(w.r.text(cards[1]), /^KKullanıcı/)
  assert.match(w.r.text(cards[2]), /^can/)
  assert.deepEqual(w.r.find(node => node.type === 'img').map(node => node.props.src).slice(1), ['https://api.tamirhanem.com/me.webp'])
  assert.equal(w.by('data-comment').length, 2, 'no box without a comment')
  assert.equal(w.label('Filtre').length, 0)
  assert.ok(w.r.find(node => node.type === 'h2').some(node => w.r.text(node) === 'Müşteri Yorumları'))
})

test('E37-06 empty keeps the summary; a failed read ends the loading and Tekrar Dene reads again', async t => {
  const w = await reviewPage(t)
  assert.ok(w.has('0,00 Değerlendirme') && w.has('Henüz Değerlendirme YokMüşterilerinizden ilk değerlendirmeyi almak için onaylanmış randevular tamamlanmalıdır.'))
  const failed = await reviewPage(t, { reviews: [review(1, '2026-12-19T09:00:00.000Z')], fail: /^business-reviews/ })
  assert.ok(failed.has('Sunucu hatası') && !failed.has('yükleniyor') && !failed.has('Henüz Değerlendirme Yok'))
  failed.state.fail = null
  const free = failed.hold(/^GET business-reviews/)
  await failed.do(() => failed.r.press('Tekrar Dene'))
  assert.ok(failed.has('Değerlendirmeler yükleniyor...'))
  await free()
  assert.ok(failed.has('Yorum 1'))
})

// ---- P16-3 A2: a failed reread keeps what was read ----
const alerts = w => w.by('role', 'alert').map(node => w.r.text(node))
const visits = w => w.r.find(node => node.type === 'x-visits')[0]

test('A2-1 home: a failed reread keeps the visits and the closed hours; Yeniden dene reads again', async t => {
  const blocks = [{ id: 4, tarih: near(0).appointmentDate, baslangic: '15:00', bitis: '16:00' }]
  const w = await panel(t, { visits: [near(35)], blocks })
  const place = visits(w).place
  w.db.fail = /user\/appointments|saat-kapatmalari/
  await w.do(() => visits(w).props.embedded.refresh())
  assert.equal(visits(w)?.place, place, 'the same list: its open window is not lost')
  assert.equal(visits(w).props.embedded.rows.length, 1)
  assert.ok(w.has('SIRADAKİ · 35 dk sonra') && w.has('1 randevu · 1 kapalı saat'), 'the flow keeps both')
  assert.ok(alerts(w).some(text => /^Randevular .*Yeniden dene$/.test(text)), 'the error is above the list')
  assert.ok(alerts(w).some(text => text.startsWith('İşletme veya kapalı saat bilgileri alınamadı.')))
  w.db.fail = null
  await w.do(() => w.r.press('Yeniden dene'))
  assert.deepEqual(alerts(w), [])
  assert.equal(visits(w).place, place)
  t.mock.timers.reset()
  const never = await panel(t, { visits: [near(35)], fail: /user\/appointments/ })
  assert.equal(visits(never), undefined, 'nothing was read: only the error')
  assert.ok(alerts(never).some(text => /Yeniden dene$/.test(text)))
})

test('A2-4 the Sorular shortcut tells loading from failed', async t => {
  let broken = true
  const w = await panel(t, { fail: { test: target => broken && target.startsWith('questions') } })
  const hint = () => w.r.text(w.r.find(node => node.type === 'a' && node.props.href === '/isletmem/sorular')[0])
  assert.equal(hint(), 'SorularYüklenemedi')
  broken = false
  const free = w.hold(/^GET questions/)
  await w.do(() => { void visits(w).props.embedded.refresh() })
  assert.equal(hint(), 'SorularYükleniyor…')
  await free()
  assert.equal(hint(), 'SorularHepsi yanıtlı')
})

test('A2-2 earnings: a failed setting read keeps the tabs, the window and the reminder; lead_gen still hides all', async t => {
  const waiting = { ...started, completedByService: true }
  const w = await earnings(t, { pending: [waiting, { ...waiting, id: 9 }], post: async () => ({ success: true, data: { appointmentId: 7, smsSent: true, notificationCreated: true } }) })
  const dialogs = () => w.r.find(node => node.type === 'dialog').length
  const remind = () => w.r.find(node => node.type === 'button' && w.r.text(node) === 'Müşteriye hatırlat')
  await w.press(remind()[0])
  await w.do(() => w.r.press('Gönder'), () => w.r.press('Tamam'))
  await w.press(remind()[0])
  w.state.fail = /app-config/
  await w.press(w.label('Kazançları yenile')[0])
  assert.deepEqual([w.by('role', 'tab').length, dialogs()], [3, 1])
  assert.ok(w.has('Hatırlatıldı'))
  assert.ok(alerts(w).includes('Ödeme ayarları doğrulanamadı. Kazançları yenileyin.Tekrar dene'))
  w.state.fail = null
  await w.do(() => w.r.press('Tekrar dene'))
  assert.deepEqual([alerts(w), dialogs()], [[], 1])
  w.state.pending = []
  await w.press(w.label('Kazançları yenile')[0])
  w.state.fail = /appointments\?serviceId/
  await w.press(w.label('Kazançları yenile')[0])
  assert.equal(dialogs(), 1, 'no rows and an error: the open window stays')
  assert.ok(!w.has('Bekleyen randevu yok'), 'an error is not an empty list')
  w.state.fail = null
  w.state.mode = 'lead_gen'
  await w.press(w.label('Kazançları yenile')[0])
  assert.equal(w.by('role', 'tab').length + dialogs(), 0)
  assert.doesNotMatch(w.r.text(), /₺/)
  w.state.fail = /app-config/
  await w.press(w.label('Kazançları yenile')[0])
  assert.equal(w.by('role', 'tab').length, 0, 'only a verified "enabled" is kept')
})

test('A2-3 reminder: closed by the browser it can be opened again; while sending it comes back', async t => {
  let free
  const wait = new Promise(done => { free = done })
  const w = await earnings(t, { pending: [{ ...started, completedByService: true }], post: async () => { await wait; return { success: true } } })
  const dialog = () => w.r.find(node => node.type === 'dialog')[0]
  let shown = 0
  const closed = open => dialog().props.onClose({ currentTarget: { open, showModal() { shown++ } } })
  await w.do(() => w.r.press('Müşteriye hatırlat'), () => closed(true))
  assert.ok(dialog(), 'a late event of an open window changes nothing')
  await w.do(() => closed(false))
  assert.equal(dialog(), undefined)
  await w.do(() => w.r.press('Müşteriye hatırlat'), () => w.r.press('Gönder'), () => closed(false))
  assert.ok(dialog() && shown === 1, 'the running request keeps its window')
  free()
  await w.r.settle()
  assert.match(w.r.text(dialog()), /Hatırlatma doğrulanamadı/)
})

test('E37-08 one Bildir / Engelle: blocking removes every review of the person and reports it on the page', async t => {
  const at = '2026-12-19T09:00:00.000Z'
  const by = id => ({ user: { data: { id, attributes: { name: 'Can', surname: 'Er' } } } })
  const w = await reviewPage(t, { reviews: [review(1, at, by(95)), review(2, at, by(95)), review(3, at, by(96)), review(4, at, { user: null }), review(5, at, by(14))] })
  const menus = () => w.r.find(node => node.type === 'x-report').map(node => node.props)
  assert.deepEqual(menus().map(props => [props.id, props.userId ?? null]), [[1, 95], [2, 95], [3, 96], [4, null]], 'not on the own review; without an author only the report')
  assert.equal(menus()[0].userName, 'Can Er')
  assert.equal(w.r.find(node => node.type === 'button' && /engelle/i.test(w.r.text(node))).length, 0, 'no second button')
  menus()[0].onBlocked(95, 'Kullanıcı engellendi.')
  await w.r.settle()
  assert.deepEqual(w.r.find(node => node.type === 'article').map(node => /Yorum \d/.exec(w.r.text(node))[0]), ['Yorum 3', 'Yorum 4', 'Yorum 5'])
  assert.match(w.alert(), /^Kullanıcı EngellendiKullanıcı engellendi\./)
  assert.equal(w.r.find(node => node.type === 'h2' && node.props.id === 'reviews-title')[0].props.tabIndex, -1, 'the list heading can take the focus')
  assert.ok(w.has('3 Değerlendirme'))
})

test('focus: after a save confirmed in a window it returns to the switch, on success and on error', async t => {
  const w = await panel(t)
  const button = () => w.by('role', 'switch')[0]
  let focused = 0
  const opener = { focus() { focused++ } }
  const inWindow = { closest: () => ({}) }
  w.document.activeElement = opener
  await w.press(button())
  // The error round comes first: it leaves the business open, so the next press asks again.
  w.db.fail = /^PUT/
  w.document.activeElement = inWindow
  await w.do(() => w.r.button('Kapat').props.onClick())
  assert.match(w.alert(), /Kaydedilemedi/)
  w.document.activeElement = w.document.body
  await w.do(() => w.r.press('Tamam'))
  assert.equal(focused, 1, 'error: the same place once the window is closed')
  w.db.fail = null
  w.document.activeElement = opener
  await w.press(button())
  w.document.activeElement = inWindow
  const free = w.hold(/^PUT/)
  await w.do(() => w.r.button('Kapat').props.onClick())
  assert.equal(button().props.disabled, true)
  w.document.activeElement = w.document.body
  await free()
  assert.equal(focused, 2, 'success: the switch, not the window button that is gone')
  w.db.fail = null
  w.document.activeElement = w.document.body
  await w.do(() => void w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.equal(focused, 2, 'a plain reread changes nothing')
})

test('D1 focus: a window opened while the focus is on the body (a mouse click in Safari or Firefox) forgets the element of the save before', async t => {
  const w = await panel(t)
  const button = () => w.by('role', 'switch')[0]
  let jumps = 0
  const earlier = { focus() { jumps++ } }
  const inWindow = { closest: () => ({}) }
  // An earlier save from an element that had the focus: it gets the focus back once, as before.
  w.document.activeElement = earlier
  await w.press(button())
  w.db.fail = /^PUT/
  w.document.activeElement = inWindow
  await w.do(() => w.r.button('Kapat').props.onClick())
  w.document.activeElement = w.document.body
  await w.do(() => w.r.press('Tamam'))
  assert.equal(jumps, 1)
  w.db.fail = null
  // Now the switch is clicked with the mouse: the browser leaves the focus on the body.
  w.document.activeElement = w.document.body
  await w.press(button())
  assert.match(w.alert(), /Kapat/)
  w.document.activeElement = inWindow
  const free = w.hold(/^PUT/)
  await w.do(() => w.r.button('Kapat').props.onClick())
  w.document.activeElement = w.document.body
  await free()
  assert.equal(jumps, 1, 'the focus does not jump back to the element of the earlier save')
  // The same when the window is only closed, without a save.
  t.mock.timers.reset()
  const again = await panel(t)
  again.document.activeElement = earlier
  await again.press(again.by('role', 'switch')[0])
  again.db.fail = /^PUT/
  again.document.activeElement = inWindow
  await again.do(() => again.r.button('Kapat').props.onClick())
  again.document.activeElement = again.document.body
  await again.do(() => again.r.press('Tamam'))
  assert.equal(jumps, 2)
  again.db.fail = null
  await again.press(again.by('role', 'switch')[0])
  const cancel = again.r.find((node, parents) => node.type === 'button' && parents.some(p => p.props.role === 'alertdialog') && again.r.text(node).trim() !== 'Kapat')[0]
  await again.do(() => cancel.props.onClick())
  assert.equal(again.alert(), undefined)
  assert.equal(jumps, 2, 'closing the window leaves the focus where the browser put it')
})
