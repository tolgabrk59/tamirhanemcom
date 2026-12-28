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
async function panel(t, { visits = [], summary = summaryOf(), reviews = [], questions = [], blocks = [], service = {}, fail, services, stubs = {} } = {}) {
  clockAt(t)
  const w = await open('/isletmem', {
    records: { 12: { rating: 4.8, ratingCount: 3, ...service } }, services,
    stubs: { './PanelDashboard': null, './PanelSetup': null, './PanelExtras': null, '../profilim/randevular/AppointmentList': { default: box('visits') }, '@/components/BrowserPush': { BrowserPush: box('push') }, ...stubs },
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

test('E39-01 hero: one h1, the stored rating, open or closed, one bell (in the title)', async t => {
  const w = await panel(t)
  const hero = () => w.r.text(w.by('data-panel-hero')[0])
  assert.deepEqual(w.r.find(node => node.type === 'h1').map(node => w.r.text(node)), ['Oto 12'])
  assert.match(hero(), /SERVİS PANELİOto 124,8 · 3 yorumAçık · 18:00$/)
  assert.deepEqual(w.label('Bildirimler').map(node => w.by('data-panel-hero')[0] === node.parents.find(p => 'data-panel-hero' in p.props)), [true], 'the one bell sits in the title (ServisPaneli.tsx:642-652)')
  for (const [service, text] of [[{ available: false }, /Kapalı$/], [{ is_open_24_7: true }, /Açık$/], [{ ratingCount: 0 }, /Yorum yokAçık/]]) {
    t.mock.timers.reset()
    const other = await panel(t, { service })
    assert.match(other.r.text(other.by('data-panel-hero')[0]), text)
  }
})

// Mobile components/servisPaneli/ServisPaneli.tsx:213-245 (the list and okunmamis), :344 (read again on focus),
// :642-652 (the bell of the title: "Bildirimler, N okunmamış", 9+ over nine, opens the notification window).
test('E39-01b bell: the unread of the panel list in the name and the badge, read again when the panel appears; the window opens over the panel with the account and closes', async t => {
  let unread = 0, refreshed = 0
  const stubs = {
    '@/lib/notification-badge': { useUnreadCount: panel => { assert.equal(panel, true, 'the whole panel list, not the filtered one'); return unread }, refreshBadge: () => { refreshed++ } },
    'react-dom': { createPortal: node => node },
    '@/components/layout/NotificationPanel': { default: box('notifications') },
  }
  const w = await panel(t, { stubs })
  const hero = () => w.by('data-panel-hero')[0]
  const bell = () => hero().children.flatMap(function find(node) { return node.type === 'button' && 'data-panel-bell' in node.props ? [node] : (node.children || []).flatMap(find) })
  const window_ = () => w.r.find(node => node.type === 'x-notifications')
  assert.equal(bell().length, 1)
  assert.equal(refreshed, 1, 'useFocusEffect → bildirimleriCek(false) (:344)')
  assert.equal(bell()[0].props['aria-label'], 'Bildirimler')
  assert.equal(bell()[0].props['aria-haspopup'], 'dialog')
  // While this bell is on the page the phone header and the rail hide theirs (titleBell.ts; ServisPaneli has one bell,
  // :642-652), so it is also the tour target of the panel.
  assert.equal(bell()[0].props['data-tour'], 'notification')
  const { titleBellIsDrawn } = w.r.load(srcPath('src/app/isletmem/titleBell.ts'))
  assert.equal(titleBellIsDrawn(), true, 'the hero tells the header and the rail that a second bell is not needed')
  assert.equal(w.by('data-panel-bell-badge').length, 0, 'no badge without unread')
  assert.equal(window_().length, 0, 'closed')
  for (const [count, name, badge] of [[12, 'Bildirimler, 12 okunmamış', '9+'], [3, 'Bildirimler, 3 okunmamış', '3'], [9, 'Bildirimler, 9 okunmamış', '9'], [1, 'Bildirimler, 1 okunmamış', '1']]) {
    unread = count
    w.r.touch(); await w.r.settle()
    assert.equal(bell()[0].props['aria-label'], name)
    assert.equal(w.r.text(w.by('data-panel-bell-badge')[0]), badge)
  }
  await w.press(bell()[0])
  assert.equal(bell()[0].props['aria-expanded'], true)
  assert.equal(window_().length, 1, 'the window is over the panel (a portal)')
  assert.equal(window_()[0].props.account.id, 14, 'the signed-in account')
  assert.equal(window_()[0].props.account.service.id, 12)
  assert.ok(w.by('data-panel-hero').length, 'the panel stays under it')
  await w.do(() => window_()[0].props.close())
  assert.equal(window_().length, 0, 'closed')
  assert.equal(bell()[0].props['aria-expanded'], false)
  // The hero text carries the badge only; the name stays.
  unread = 0; w.r.touch(); await w.r.settle()
  assert.match(w.r.text(hero()), /Açık · 18:00$/)
  w.r.set(null); await w.r.settle()
  assert.equal(titleBellIsDrawn(), false, 'the hero left (loading, setup, error): the header and the rail get their bell back')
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
  // P20-8: the link is a full row of the two-column grid, and one column while the to-do list says it is idle
  // (data-todo-idle, set by AppointmentList from the rows it draws). Below lg the grid has one column either way.
  const grid = w.r.find(node => (node.props.className || '').split(' ').includes('group/panel'))
  assert.equal(grid.length, 1)
  // P20-11: idle, the grid packs its items (dense) and each card names its column; nothing else changes.
  assert.deepEqual(grid[0].props.className.split(' '), ['group/panel', 'grid', 'gap-5', 'lg:grid-cols-2', 'lg:items-start', 'lg:has-[[data-todo-idle]]:grid-flow-dense'])
  const myPage = w.r.find(node => node.type === 'a' && node.props.href === '/servis-ara/12')
  assert.equal(myPage.length, 1)
  assert.equal(myPage[0].parents.at(-1), grid[0], 'the link is an item of that grid')
  const IDLE = 'lg:group-has-[[data-todo-idle]]/panel:'
  const placing = node => (node.props.className || '').split(' ').filter(name => /(^|:)(col|row|order)-|grid-flow/.test(name))
  assert.deepEqual(placing(myPage[0]), ['lg:col-span-2', IDLE + 'col-[1]'])
  const titled = id => w.r.find(node => node.type === 'section' && node.props['aria-labelledby'] === id)[0]
  const [flowCard, earnings, quick, satisfaction] = ['flow-title', 'earnings-title', 'shortcuts-title', 'satisfaction-title'].map(titled)
  for (const card of [earnings, satisfaction]) assert.deepEqual(placing(card), [IDLE + 'col-start-1'], 'a card of the left column while idle')
  for (const card of [flowCard, quick]) assert.deepEqual(placing(card), [IDLE + 'col-start-2', IDLE + 'row-span-2'], 'a card of the right column, two rows high, while idle')
  // The items of the grid in the order of the phone, and where the browser's dense placement puts them from lg. The
  // rule is worked out for any number of full rows above (warnings, suggestions, an error box) and without the link.
  const items = grid[0].children.filter(node => typeof node !== 'string')
  const cards = [w.r.find(node => node.type === 'x-visits')[0], flowCard, earnings, quick, satisfaction, myPage[0]]
  assert.deepEqual(cards.map(card => items.indexOf(card)), cards.map((_, i) => items.indexOf(cards[0]) + i), 'to-do, flow, earnings, shortcuts, satisfaction, my page: the DOM order is the phone order')
  for (const item of items) assert.ok(placing(item).every(name => !/row-start|row-end|row-\[|order-/.test(name)), 'no numbered row, no CSS order: ' + placing(item))
  const place = (list, idle) => {
    const taken = new Set(), out = new Map()
    let cursor = 0
    for (const item of list) {
      const has = name => placing(item).includes(name)
      const start = idle && (has(IDLE + 'col-start-1') || has(IDLE + 'col-[1]')) ? 0 : idle && has(IDLE + 'col-start-2') ? 1 : null
      const wide = has('lg:col-span-2') && !(idle && has(IDLE + 'col-[1]')) ? 2 : 1, high = idle && has(IDLE + 'row-span-2') ? 2 : 1
      const free = (row, col) => { for (let r = row; r < row + high; r++) for (let c = col; c < col + wide; c++) if (c > 1 || taken.has(r + ':' + c)) return false; return true }
      // Dense: every item is tried from the first row (the grid is dense only while idle; otherwise from the cursor).
      let found
      for (let row = idle ? 0 : Math.floor(cursor / 2); !found; row++) for (const col of start === null ? [0, 1] : [start]) {
        if (!idle && row * 2 + col < cursor) continue
        if (free(row, col)) { found = [row, col]; break }
      }
      for (let r = found[0]; r < found[0] + high; r++) for (let c = found[1]; c < found[1] + wide; c++) taken.add(r + ':' + c)
      if (!idle) cursor = found[0] * 2 + found[1] + wide
      out.set(item, { row: found[0], col: found[1], wide, high })
    }
    return out
  }
  const full = { type: 'a', props: { className: 'lg:col-span-2' } }
  for (const above of [0, 1, 4]) for (const link of [true, false]) {
    const list = [...Array.from({ length: above }, () => full), ...cards.filter(card => link || card !== myPage[0])]
    const at = place(list, true), spot = card => { const p = at.get(card); return p && [p.row - above, p.col, p.high] }
    assert.deepEqual(cards.map(spot), [[0, 0, 1], [0, 1, 2], [1, 0, 1], [2, 1, 2], [2, 0, 1], link ? [3, 0, 1] : undefined],
      'idle, ' + above + ' full rows above' + (link ? '' : ', no link') + ': left to-do, earnings, satisfaction, my page; right flow over rows 1-2, shortcuts over 3-4')
    // With work to do the to-do list is a full row (lg:col-span-2 from AppointmentList) and nothing is packed: the old rows.
    const busyList = list.map(item => item === cards[0] ? full : item), old = place(busyList, false)
    const rest = busyList.slice(above).map(item => { const p = old.get(item); return [p.row - above, p.col, p.wide, p.high] })
    assert.deepEqual(rest, [[0, 0, 2, 1], [1, 0, 1, 1], [1, 1, 1, 1], [2, 0, 1, 1], [2, 1, 1, 1], ...(link ? [[3, 0, 2, 1]] : [])], 'with work: to-do, flow | earnings, shortcuts | satisfaction, my page')
  }
  assert.equal(w.r.find(node => node.type === 'x-visits')[0].parents.at(-1), grid[0], 'the to-do list is an item of the same grid')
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

test('E39-13b flow: the tag of a card (SAATİ GELDİ, ŞİMDİ, SIRADAKİ) reads at 4.5:1 or more on its flat colour', async t => {
  const w = await panel(t, { visits: [near(35), near(-30, { id: 7, status: 'İşlem Başladı' }), near(-10, { id: 8 })] })
  const tags = w.r.find(node => node.type === 'span' && /\bfont-bold\b/.test(node.props.className || '') && /^(SAATİ GELDİ|ŞİMDİ$|SIRADAKİ)/.test(w.r.text(node)))
  assert.deepEqual(tags.map(node => w.r.text(node).split(' · ')[0]).sort(), ['SAATİ GELDİ', 'SIRADAKİ', 'ŞİMDİ'], 'the three states that draw a tag')
  // The colours behind the class names: the fixed mobile ink of tailwind.config.ts and the stock palette.
  const config = fs.readFileSync(path.join(__dirname, '..', 'tailwind.config.ts'), 'utf8')
  const palette = require('tailwindcss/colors')
  const ink = { 'text-mobile-ink': /mobile: \{[^}]*?ink: '(#[0-9A-Fa-f]{6})'/.exec(config)[1], 'text-sky-950': palette.sky[950], 'text-white': '#ffffff' }
  const channel = value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const light = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * channel(n >> 16) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255) }
  const ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)
  for (const node of tags) {
    const classes = node.props.className.split(/\s+/)
    assert.equal(classes.some(name => name.startsWith('dark:')), false, 'one look in both themes: ' + node.props.className)
    const text = classes.filter(name => name in ink)
    assert.equal(text.length, 1, 'one known text colour: ' + node.props.className)
    assert.equal(classes.some(name => /gradient|^from-|^to-/.test(name)), false, 'a flat colour: ' + node.props.className)
    const grounds = classes.map(name => /^bg-\[(#[0-9A-Fa-f]{6})\]$/.exec(name)?.[1]).filter(Boolean)
    assert.equal(grounds.length, 1, 'one flat ground: ' + node.props.className)
    assert.ok(ratio(ink[text[0]], grounds[0]) >= 4.5, `${w.r.text(node)}: ${text[0]} on ${grounds[0]} is ${ratio(ink[text[0]], grounds[0]).toFixed(2)}:1`)
  }
})

test('P21 panel: no gradient or tinted box behind an icon, no decorative icon names', () => {
  const root = path.join(__dirname, '..', 'src')
  const panelDir = path.join(root, 'app', '(panel)', 'isletmem')
  const files = [path.join(root, 'components', 'BrowserPush.tsx'), ...fs.readdirSync(panelDir, { recursive: true }).filter(name => name.endsWith('.tsx')).map(name => path.join(panelDir, name))]
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /\b(Sparkles|Rocket|Wand2|WandSparkles|Brain|Bot)\b/, file)
    assert.doesNotMatch(source, /bg-gradient-to-\w+[^\n]*text-white/, file)
    assert.doesNotMatch(source, /(violet|purple|pink|fuchsia)-\d|#8B5CF6|#EC4899/, file)
    // Yellow reads 1.5:1 on the panel ground; the hero keeps its logo placeholder.
    if (!file.endsWith('PanelHero.tsx')) assert.doesNotMatch(source, /<[A-Z]\w+ aria-hidden[^>]*text-\[#FFC507\]/, file)
    assert.doesNotMatch(source, /rounded-(?:xl|lg)[^"'\n]*bg-mobile-icon text-mobile-ink"><Icon/, file)
  }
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
  // P20-10: the suggestions stand in one box; from lg it is a wrapping flex row, below lg it only repeats the card's gap.
  const box = () => w.by('data-suggestions')[0]
  // The elements of the box (the empty error text is no element).
  const items = () => box().children.filter(node => typeof node !== 'string')
  const rows = () => items().map(node => node.props['data-suggestion'] ?? (node.props.role === 'alert' ? 'alert' : node.type))
  const tokens = box().props.className.split(' ')
  assert.deepEqual(tokens.filter(name => !name.startsWith('lg:')), ['space-y-3', 'empty:hidden'], 'below lg: the same gaps, nothing else')
  // Every suggestion left grows evenly from a 16rem floor, so three, two or one fill the row. No grid: a full-width
  // error would span every auto-fit track, keep the empty ones and leave a hole beside one or two suggestions.
  assert.deepEqual(tokens.filter(name => name.startsWith('lg:')).sort(),
    ['lg:flex', 'lg:flex-wrap', 'lg:items-start', 'lg:gap-x-6', 'lg:gap-y-3', 'lg:space-y-0', 'lg:[&>[data-suggestion]]:flex-1', 'lg:[&>[data-suggestion]]:min-w-64'].sort())
  assert.ok(!/grid|col-span/.test(box().props.className), 'no grid track is left to stay empty')
  // The rows the box widens are the ones marked data-suggestion: the two drawn here and the notification row itself.
  const marked = /<div data-suggestion=\{name\} className="flex flex-wrap items-center gap-3 border-t border-th-border\/10 pt-3">/
  assert.match(read(appPath('isletmem/PanelExtras.tsx')), marked)
  assert.match(read(srcPath('src/components/BrowserPush.tsx')), /if\(onSubscription\)return <div data-suggestion="bildirim" className="flex flex-wrap items-center gap-3 border-t border-th-border\/10 pt-3">/)
  assert.deepEqual(rows(), ['galeri', 'imkan', 'x-push'], 'the same rows in the same order')
  assert.equal(box().parents.at(-1), w.label('Öneriler')[0], 'the box is a row of the card')
  for (const outside of [w.by('data-ladder')[0], w.label('Önerileri gizle')[0], w.r.find(node => node.type === 'h2' && w.r.text(node) === 'İşletmenizi güçlendirin')[0]])
    assert.ok(outside && !outside.parents.includes(box()), 'the title, the hide button and the ladder keep the whole width')
  Object.assign(w.db.services[12], { gallery: [{ id: 71, url: '/a.webp' }] })
  t.mock.timers.tick(1)
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.ok(w.has('1/3 fotoğraf. Bekleme alanı ve yıkama hattından kareler ekleyin.'))
  Object.assign(w.db.services[12], { gallery: [1, 2, 3].map(id => ({ id, url: '/x' })), has_wifi: true, has_tv: true })
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.deepEqual(rows(), ['x-push'], 'one suggestion left: one item, which fills the row')
  push().props.onSubscription(true)
  await w.r.settle()
  assert.deepEqual(rows(), [], 'none left: the box is empty and hidden (empty:hidden)')
  assert.ok(!w.by('role', 'status').some(node => node.parents.includes(box())), 'the celebration is outside the box')
  assert.ok(w.has('Tüm öneriler tamamSayfanız en güçlü haliyle görünüyor.'))
  t.mock.timers.tick(2200)
  await w.r.settle()
  assert.equal(w.label('Öneriler').length, 0)
})

// P20-10: an error with three, two and one suggestion left. It is the last row and takes a whole row of its own
// (basis-full), so the suggestions above it still share theirs; the box itself never changes.
test('P20-10 suggestions with an error: three, two and one suggestion left keep the same box, the error is a full last row', async t => {
  const w = await panel(t, { service: { gallery: [], has_wifi: false } })
  const push = () => w.r.find(node => node.type === 'x-push')[0]
  push().props.onSubscription(false)
  await w.r.settle()
  const box = () => w.by('data-suggestions')[0]
  const items = () => box().children.filter(node => typeof node !== 'string')
  const rows = () => items().map(node => node.props['data-suggestion'] ?? (node.props.role === 'alert' ? 'alert' : node.type))
  const alertRow = () => items().filter(node => node.props.role === 'alert')
  const start = box().props.className
  assert.deepEqual([rows(), alertRow().length], [['galeri', 'imkan', 'x-push'], 0], 'no error: no element for it')
  // Too many photos chosen: said in the box, nothing is sent.
  const input = w.r.find((node, parents) => node.type === 'input' && node.props.type === 'file' && parents.some(parent => parent.props['data-suggestion'] === 'galeri'))[0]
  input.props.onChange({ target: { files: Array.from({ length: 7 }, () => ({ type: 'image/png', size: 5 })), value: 'x' } })
  await w.r.settle()
  const same = left => {
    assert.deepEqual(alertRow().map(node => [w.r.text(node), node.props.className]), [['En fazla 6 fotoğraf seçebilirsiniz', 'lg:order-last lg:basis-full']], left)
    assert.equal(box().props.className, start, left + ': the same box')
  }
  assert.deepEqual(rows(), ['galeri', 'alert', 'imkan', 'x-push'], 'three suggestions and the error, in the reading order of the phone')
  same('three left')
  assert.equal(w.calls.filter(call => call.method !== 'GET').length, 0)
  Object.assign(w.db.services[12], { has_wifi: true, has_tv: true })
  t.mock.timers.tick(1)
  await w.do(() => w.r.find(node => node.type === 'x-visits')[0].props.embedded.refresh())
  assert.deepEqual(rows(), ['galeri', 'alert', 'x-push'], 'two suggestions and the error')
  same('two left')
  push().props.onSubscription(true)
  await w.r.settle()
  assert.deepEqual(rows(), ['galeri', 'alert'], 'one suggestion and the error')
  same('one left')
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
  // P20-10: in the setup the suggestions are rows at every width.
  assert.deepEqual(w.by('data-suggestions').map(node => [node.props.className, node.children.filter(row => typeof row !== 'string').map(row => row.props['data-suggestion'] ?? row.type)]), [['space-y-3 empty:hidden', ['galeri', 'imkan', 'x-push']]])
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
// Mobile app/(user)/OdemeTakibi.tsx (published 2026-12-16). User decision of 2026-12-27, "Hakediş/kazanç hesabı ve süzgeci
// mobildeki gibi olsun": the amounts are the sums over the rows of randevu-hesaplasmalari (:449-460) and the history lists
// every row without a filter (:704-739). The screen never reads randevu-hesaplasmalari/ozet (business-earnings): the panel
// home does (PanelHome.tsx). The web's own, kept: ten cards at a time, the error box with Tekrar dene, a reread on focus.
const ROWS = [
  { id: 1, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 270, platform_komisyonu: 30, odenen_tutar: 300, createdAt: '2026-12-20T09:00:00.000Z', visit: { id: 40, customerName: 'Ayşe', vehicleBrand: 'Fiat', vehicleModel: 'Egea Cross Plus', vehiclePlate: '34 xy 1', serviceItems: [{ name: 'İç yıkama', price: 300 }] } } },
  { id: 3, attributes: { senaryo: 'gelmedi', durum: 'hesaplandi', servis_payi: 325, platform_komisyonu: 85, odenen_tutar: 650, kullanici_iade: 240, sgate_released_at: new Date(2026, 11, 18, 12).toISOString(), visit: { id: 41 } } },
  { id: 5, attributes: { senaryo: 'free_rebook_credit', durum: 'hesaplandi', servis_payi: 0, platform_komisyonu: 0 } },
]
async function earnings(t, { mode = 'enabled', pending = [], settlements = ROWS, post, services } = {}) {
  clockAt(t)
  const state = { mode, pending, settlements, fail: null }
  const w = await open('/isletmem/kazanc', {
    services,
    stubs: { '../BusinessRecords': null, '../EarningsPending': null, '../profilim/randevular/PaymentStatus': { PaymentDialog: box('payment') } },
    answer: async ({ target, method }) => {
      if (state.fail?.test(target)) throw Error('Sunucu hatası')
      if (target === 'app-config') return { features: { paymentMode: state.mode } }
      if (method === 'POST') return post(target)
      if (target.startsWith('/api/user/appointments')) return { data: target.includes('history') ? [] : state.pending }
      if (target.startsWith('business-settlements')) return { data: state.settlements }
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

test('E23-01/04 tabs: counts, one read, arrow keys and the shortcut; the server summary is never read', async t => {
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
  assert.equal(w.reads('business-earnings'), 0, 'OdemeTakibi.tsx:308, 370 reads appointments and randevu-hesaplasmalari only')
  assert.equal(w.reads('business-settlements'), 1)
  t.mock.timers.reset()
  assert.ok(!(await earnings(t)).has('Bekleyen Randevu'))
})

test('E23-02/03/16 summary: hero, share, four boxes, the sign after the amount; no channel rows', async t => {
  const w = await earnings(t, { pending: [near(35, { commissionRate: 25 }), started] })
  const text = w.r.text(w.panel('ozet'))
  assert.match(text, /Beklenen kazanç495,00 ₺2 onaylı randevudanİptalde en az495,00 ₺Aktarılan 325,00 ₺Bekleyen 270,00 ₺/)
  assert.match(text, /Kazanç ÖzetiToplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺Platform Payı115,00 ₺/)
  assert.equal(w.label('Aktarılan hakediş')[0].props['aria-valuenow'], 55)
  assert.doesNotMatch(w.r.text(), /₺\d+[.,]|Toplam tahsilat|brüt|NaN/)
  assert.doesNotMatch(text, /İade|NomuPay hesabınıza|Platformdan IBAN/, 'the app has no channel rows (renderOzetTab, 597-661)')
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
  assert.match(w.r.text(paid), /#41.*Ödeme 18 Ara 12:00$/)
  await w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Detayları gör' && parents.some(p => p.props['data-settlement'] === 1))[0])
  assert.match(w.r.text(w.by('data-settlement', 1)[0]), /Detayları gizle.*İç yıkama300,00 ₺AraçFiat Egea CrossPlaka34 XY 1/)
  t.mock.timers.reset()
  assert.ok((await earnings(t, { settlements: [{ id: 6, attributes: { senaryo: 'reddedildi', servis_payi: 0 } }] })).has('Bu kayıttan ödemeYok'))
})

// OdemeTakibi.tsx:449-460: gecerli, gecmisKazanc, bekleyenOdeme, odenenToplam, toplamKomisyon over the rows of the list.
test('E23-07/08 the four boxes are the sums over the rows (OdemeTakibi.tsx:449-460); no server summary, no channel rows', async t => {
  const row = (id, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', odenen_tutar: 0, platform_komisyonu: 0, servis_payi: 0, createdAt: '2026-12-20T09:00:00.000Z', ...patch } })
  const settlements = [
    row(1, { servis_payi: 270, platform_komisyonu: 30, odenen_tutar: 300 }),
    row(2, { durum: 'servise_odendi', servis_payi: 100, platform_komisyonu: 10, odeme_tarihi: new Date(2026, 11, 18, 12).toISOString() }),
    row(3, { senaryo: 'gelmedi', servis_payi: 225, platform_komisyonu: 75, sgate_released_at: new Date(2026, 11, 18, 12).toISOString() }),
    // Cancelled: in no sum, whatever it holds.
    row(4, { durum: 'iptal', senaryo: 'iptal_24plus', servis_payi: 50, platform_komisyonu: 5 }),
    // No share but a fee: in "Platform Payı" only (:458-460).
    row(5, { senaryo: 'iptal_telafi_suresi_doldu', platform_komisyonu: 12 }),
    // Audit row: hidden by the app (:413), in no sum.
    { id: 6, attributes: { senaryo: 'free_rebook_esit', durum: 'hesaplandi', servis_payi: 500, platform_komisyonu: 50 } },
  ]
  const w = await earnings(t, { settlements })
  // 270 + 100 + 225 = 595; waiting 270; paid 100 + 225 = 325; fees 30 + 10 + 75 + 12 = 127.
  assert.match(w.r.text(w.panel('ozet')), /Kazanç ÖzetiToplam Hakediş595,00 ₺Aktarım Bekleyen270,00 ₺Aktarılan325,00 ₺Platform Payı127,00 ₺/)
  assert.match(w.r.text(w.panel('ozet')), /Aktarılan 325,00 ₺Bekleyen 270,00 ₺/)
  assert.equal(w.label('Aktarılan hakediş')[0].props['aria-valuenow'], 55)
  assert.doesNotMatch(w.r.text(w.panel('ozet')), /NomuPay hesabınıza|Platformdan IBAN|1\.045|50,00/)
  assert.equal(w.r.text(w.tab('Geçmiş')), 'Geçmiş 5')
  assert.deepEqual([w.reads('business-earnings'), w.reads('business-settlements'), w.reads('/api/user/appointments')], [0, 1, 2])
  t.mock.timers.reset()
  const none = await earnings(t, { settlements: [] })
  assert.match(none.r.text(none.panel('ozet')), /Kazanç ÖzetiToplam Hakediş0,00 ₺Aktarım Bekleyen0,00 ₺Aktarılan0,00 ₺Platform Payı0,00 ₺$/)
  assert.equal(none.label('Aktarım bekleyen tutarın dağılımı').length, 0)
})

// GecmisKart (OdemeTakibiKartlari.tsx:334) shows the share that was written; kayitDurumu (:465) calls the row "İptal".
test('a cancelled row keeps the share that was written on its card, under "İptal", and is in no sum; a row without a visit works', async t => {
  const row = (id, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 999, platform_komisyonu: 111, odenen_tutar: 1110, createdAt: '2026-12-20T09:00:00.000Z', ...patch } })
  const at = new Date(2026, 11, 18, 12).toISOString()
  const settlements = [
    row(1, { durum: 'iptal', senaryo: 'iptal_24plus', visit: { id: 60, customerName: 'Can' } }),
    row(2, { durum: 'servise_odendi', sgate_released_at: at, odeme_tarihi: at, visit: { id: 61, customerName: 'Ece' } }),
    row(3, { visit: null, servis_payi: 0, platform_komisyonu: 0, odenen_tutar: 0 }),
    row(4, { servis_payi: 192, platform_komisyonu: 21, odenen_tutar: 213, visit: { id: 588, customerName: 'Ali' } }),
  ]
  const w = await earnings(t, { settlements })
  assert.match(w.r.text(w.panel('ozet')), /Toplam Hakediş1\.191,00 ₺Aktarım Bekleyen192,00 ₺Aktarılan999,00 ₺Platform Payı132,00 ₺/)
  const card = id => w.r.text(w.by('data-settlement', id)[0])
  assert.match(card(1), /^İPTALİptal \(24\+ saat\)Can#60Müşterinin ödediği1\.110,00 ₺Platform payı− 111,00 ₺Net hakediş999,00 ₺.*20 Ara 2026$/)
  assert.equal(w.by('data-settlement', 1)[0].children[0].children[0].props['data-tone'], 'gray')
  assert.match(card(2), /^IBAN'A ÖDENDİTamamlandıEce#61.*Hesabınıza geçen999,00 ₺Platform 18 Ara 12:00 tarihinde IBAN'ınıza gönderdi.*Ödeme 18 Ara 12:00$/)
  assert.match(card(3), /^ÖDEME YOKTamamlandıMüşteri.*Bu kayıttan ödemeYok.*20 Ara 2026$/)
  assert.deepEqual(w.r.find((node, parents) => node.type === 'button' && node.props.disabled && parents.some(p => p.props['data-settlement'] === 3)).map(node => w.r.text(node)), ['Ödeme durumu', 'Randevuyu aç'])
  assert.match(card(4), /^AKTARIM SIRADATamamlandıAli#588.*Platform payı− 21,00 ₺Net hakediş192,00 ₺NomuPay hesabınıza aktarılacak/)
})

test('history badges come from the row\'s own marks, in the order of the app (kayitDurumu, OdemeTakibi.tsx:463-487)', async t => {
  const at = new Date(2026, 11, 22, 12).toISOString()
  // The clock is 24 Ara 12:00: a finished appointment completed now waits for objections until 25 Ara 12:00.
  const done = new Date(2026, 11, 24, 12).toISOString()
  const kinds = [
    ['AKTARIM SIRADA', 'NomuPay hesabınıza aktarılacak', {}],
    ['AKTARIM SIRADA', 'NomuPay hesabınıza aktarılacak', { senaryo: 'gelmedi', tamamlandi_at: done }],
    ['İTİRAZ SÜRESİ', 'Aktarım 25 Ara 12:00 sonrası', { tamamlandi_at: done }],
    ['ÖDEME BEKLİYOR', "Platform tarafından IBAN'ınıza ödenecek", { odeme_kanali: 'platform_iban' }],
    ['ÖDEME BEKLİYOR', "Kredi ödemesi: platforma 270,00 ₺ (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır", { odeme_kanali: 'platform_iban', platform_kredi_faturasi: true }],
    ['AKTARILDI', 'NomuPay hesabınıza 22 Ara 12:00 aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer', { sgate_released_at: at }],
    ["IBAN'A ÖDENDİ", "Platform 22 Ara 12:00 tarihinde IBAN'ınıza gönderdi", { durum: 'servise_odendi', odeme_tarihi: at }],
    ["IBAN'A ÖDENDİ", "IBAN'ınıza gönderildi", { durum: 'servise_odendi' }],
    ['İPTAL', null, { durum: 'iptal', senaryo: 'iptal_24plus' }],
    ['ÖDEME YOK', null, { servis_payi: 0, platform_komisyonu: 0, odenen_tutar: 0 }],
  ]
  const settlements = kinds.map(([, , patch], i) => ({ id: i + 1, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 270, platform_komisyonu: 30, odenen_tutar: 300, visit: { id: 70 + i, customerName: 'M' + i }, ...patch } }))
  const w = await earnings(t, { settlements })
  const tones = []
  for (const [i, [label, meta]] of kinds.entries()) {
    const text = w.r.text(w.by('data-settlement', i + 1)[0])
    assert.ok(text.startsWith(label), text)
    if (meta) assert.ok(text.includes(meta), label + ': ' + text)
    else assert.doesNotMatch(text, /NomuPay|IBAN|₺.*₺.*₺.*₺/, label)
    tones.push(w.by('data-settlement', i + 1)[0].children[0].children[0].props['data-tone'])
  }
  assert.deepEqual(tones, ['amber', 'amber', 'sky', 'amber', 'amber', 'green', 'green', 'green', 'gray', 'gray'])
  // "Platform Payı": every row that is not cancelled and has a fee: 30 × 8; the cancelled one is out, the last one has no fee.
  assert.match(w.r.text(w.panel('ozet')), /Toplam Hakediş2\.160,00 ₺Aktarım Bekleyen1\.350,00 ₺Aktarılan810,00 ₺Platform Payı240,00 ₺/)
})

// Live 2026-12-24: 38 cards were 14.836 px at 588 px; "iade_kart" and "iptal_free_rebooking" stood on the strips.
// The app lists every row (:704-739) and has no filter: the web's chips went by the user's decision of 2026-12-27.
test('history: every row in the order of the server, ten cards at a time and both kept over a reread; no filter; no raw code on a strip', async t => {
  const row = (id, visit, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 100, platform_komisyonu: 10, odenen_tutar: 110, createdAt: '2026-12-20T09:00:00.000Z', visit: { id: visit, customerName: 'M' + id }, ...patch } })
  const none = { servis_payi: 0, platform_komisyonu: 0, odenen_tutar: 0 }
  const settlements = [
    // Appointment 101 has two rows: the app shows each as it is (:717-735), so does the web.
    row(1, 101, { servis_payi: 50 }),
    ...Array.from({ length: 11 }, (_, i) => row(i + 2, 102 + i)),
    row(13, 113), row(14, 101), ...[15, 16, 17, 18].map(id => row(id, 100 + id)),
    row(19, 119, { ...none, senaryo: 'iade_kart' }), row(20, 120, { ...none, senaryo: 'iptal_free_rebooking' }), row(21, 121, none),
    row(22, 122, { ...none, senaryo: 'yeni_senaryo' }),
    row(23, 123, { ...none, senaryo: 'iptal_24plus', durum: 'iptal' }),
    row(24, 124, { ...none, senaryo: 'gelmedi' }), row(25, 125, { ...none, senaryo: 'reddedildi' }),
  ]
  const w = await earnings(t, { settlements })
  const inHistory = parents => parents.some(p => p.props.id === 'kazanc-gecmis')
  const ids = () => w.by('data-settlement').map(node => node.props['data-settlement'])
  const more = () => w.r.find((node, parents) => node.type === 'button' && /^Daha fazla göster/.test(w.r.text(node)) && inHistory(parents))
  const card = id => w.r.text(w.by('data-settlement', id)[0])
  const reread = () => w.press(w.label('Kazançları yenile')[0])
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  // Eighteen rows with a share that is not cancelled: 17 × 100 + 50; none paid; a fee of 10 on each of the eighteen.
  const totals = w.r.text(w.panel('ozet'))
  assert.match(totals, /Toplam Hakediş1\.750,00 ₺Aktarım Bekleyen1\.750,00 ₺Aktarılan0,00 ₺Platform Payı180,00 ₺/)
  // No filter, as in the app.
  assert.equal(w.r.text(w.tab('Geçmiş')), 'Geçmiş 25')
  assert.equal(w.r.find((node, parents) => 'aria-pressed' in node.props && inHistory(parents)).length, 0)
  assert.equal(w.label('Geçmiş süzgeci').length, 0)
  assert.doesNotMatch(w.r.text(w.panel('gecmis')), /Tümü \(|Bekleyen \(|Ödenen \(|Ödeme yok \(/)
  // The first ten of 25, in the server's order; the button says how many are left.
  assert.deepEqual(ids(), range(1, 10))
  assert.deepEqual(more().map(node => [w.r.text(node), node.props.type, node.props['data-more']]), [['Daha fazla göster (15)', 'button', true]])
  assert.match(more()[0].props.className, /(^| )min-h-11( |$)/)
  assert.match(card(1), /^AKTARIM SIRADATamamlandıM1#101Müşterinin ödediği110,00 ₺Platform payı− 10,00 ₺Net hakediş50,00 ₺NomuPay hesabınıza aktarılacak/, 'the row as it is')
  await w.press(more()[0])
  assert.deepEqual(ids(), range(1, 20))
  assert.equal(w.r.text(more()[0]), 'Daha fazla göster (5)')
  await w.press(more()[0])
  assert.deepEqual(ids(), range(1, 25))
  assert.deepEqual(more(), [], 'nothing left to show')
  // An opened detail survives the cards that are added after it and a reread in the background.
  await w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Detayları gör' && parents.some(p => p.props['data-settlement'] === 2))[0])
  assert.match(card(2), /Detayları gizle/)
  const reads = w.reads('business-settlements')
  await reread()
  assert.equal(w.reads('business-settlements'), reads + 1)
  assert.deepEqual(ids(), range(1, 25))
  assert.match(card(2), /Detayları gizle/)
  assert.equal(w.r.text(w.panel('ozet')), totals, 'the page touched no amount')
  // Every strip is a label; a code that has none is "Diğer işlem". A row without a share shows "Yok", a cancelled one "İptal".
  for (const [id, strip] of [[19, 'Karta iade'], [20, 'İptal (ücretsiz telafi)'], [21, 'Tamamlandı'], [22, 'Diğer işlem'], [23, 'İptal (24+ saat)'], [24, 'Müşteri Gelmedi'], [25, 'Reddedildi']]) {
    assert.ok(card(id).startsWith((id === 23 ? 'İPTAL' : 'ÖDEME YOK') + strip + 'M' + id + '#' + (100 + id)), id + ': ' + card(id))
    assert.match(card(id), /Bu kayıttan ödemeYok/, id)
    assert.doesNotMatch(card(id), /₺/, 'row ' + id)
  }
  assert.doesNotMatch(w.r.text(w.panel('gecmis')), /iade_kart|iptal_free_rebooking|yeni_senaryo|iptal_24plus|gelmedi|reddedildi|tamamlandi/, 'no raw code')
  assert.equal(w.reads('business-earnings'), 0)
})

// The window rereads on every focus: what the reader chose in the history must outlive the round.
const historyRow = (id, patch) => ({ id, attributes: { senaryo: 'tamamlandi', durum: 'hesaplandi', servis_payi: 100, platform_komisyonu: 10, odenen_tutar: 110, createdAt: '2026-12-20T09:00:00.000Z', visit: { id: 400 + id, customerName: 'M' + id }, ...patch } })
const span = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
function historyTools(w) {
  const inHistory = parents => parents.some(p => p.props.id === 'kazanc-gecmis')
  const more = () => w.r.find((node, parents) => node.type === 'button' && /^Daha fazla göster/.test(w.r.text(node)) && inHistory(parents))
  return {
    ids: () => w.by('data-settlement').map(node => node.props['data-settlement']),
    card: id => w.r.text(w.by('data-settlement', id)[0]),
    more: () => w.press(more()[0]),
    detail: id => w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Detayları gör' && parents.some(p => p.props['data-settlement'] === id))[0]),
    reread: () => w.press(w.label('Kazançları yenile')[0]),
    waits: () => w.r.find((node, parents) => node.props.role === 'status' && inHistory(parents)).map(node => w.r.text(node)),
  }
}

test('history reread: a round on its way or failed takes nothing down; the cards, the opened pages and an open detail stay; another business starts by waiting', async t => {
  const paid = { sgate_released_at: new Date(2026, 11, 18, 12).toISOString() }
  const settlements = [...span(1, 12).map(id => historyRow(id)), historyRow(13, paid), historyRow(14, paid)]
  const w = await earnings(t, { settlements })
  const h = historyTools(w)
  await h.more()
  await h.detail(2)
  const seen = () => [h.ids(), /Detayları gizle/.test(h.card(2)), h.waits(), w.r.text(w.tab('Geçmiş'))]
  const KEPT = [span(1, 14), true, [], 'Geçmiş 14']
  const sums = () => /Toplam Hakediş(.*?) ₺Aktarım Bekleyen(.*?) ₺Aktarılan(.*?) ₺Platform Payı(.*?) ₺/.exec(w.r.text(w.panel('ozet'))).slice(1)
  assert.deepEqual(seen(), KEPT)
  assert.deepEqual(sums(), ['1.400,00', '1.200,00', '200,00', '140,00'], 'the sums of the rows on the screen')
  // The rows are on their way: nothing moves.
  let free = w.hold(/business-settlements/)
  await h.reread()
  assert.deepEqual(seen(), KEPT, 'the rows are on their way')
  assert.deepEqual(sums(), ['1.400,00', '1.200,00', '200,00', '140,00'])
  await free()
  assert.deepEqual(seen(), KEPT, 'the same rows again')
  // The round fails: the rows read before stay under the error box; the summary hides, as before a first answer.
  w.state.fail = /business-settlements/
  await h.reread()
  assert.deepEqual(seen(), KEPT, 'the rows read before stay')
  assert.equal(w.r.text(w.by('role', 'alert')[0]), 'Sunucu hatasıTekrar dene', 'one box, under the title')
  assert.equal(w.r.text(w.panel('ozet')), '', 'no sum is shown that may be out of date')
  // Read again: the same rows, the error gone.
  w.state.fail = null
  await h.reread()
  assert.deepEqual(w.by('role', 'alert'), [])
  assert.deepEqual(seen(), KEPT)
  assert.deepEqual(sums(), ['1.400,00', '1.200,00', '200,00', '140,00'])
  // New rows come first: the cards on the screen stay, all of them, and the sums follow the rows.
  w.state.settlements = [historyRow(99), ...settlements]
  await h.reread()
  assert.deepEqual([h.ids(), /Detayları gizle/.test(h.card(2)), w.r.text(w.tab('Geçmiş'))], [[99, ...span(1, 14)], true, 'Geçmiş 15'], 'the fourteen that were on the screen, with the new one')
  assert.deepEqual(sums(), ['1.500,00', '1.300,00', '200,00', '150,00'])
  // Another business: nothing of the first one's; it waits for its own first answers.
  t.mock.timers.reset()
  const two = await earnings(t, { services: [12, 13], settlements })
  const other = historyTools(two)
  assert.equal(other.ids().length, 10)
  free = two.hold(/business-settlements\/13/)
  two.session.setSelected(13)
  await two.r.settle()
  assert.deepEqual(other.ids(), [], 'no card of business 12 before the rows of 13 answered')
  assert.doesNotMatch(two.r.text(), /Toplam Hakediş/)
  await free()
  assert.equal(other.ids().length, 10, 'its own rows')
  assert.equal(two.reads('business-settlements/13'), 1)
})

// An independent review, 2026-12-24: a reread that moved a card out of the visible list closed its window and its detail.
test('history: the payment window and the open details belong to the list, by row: a reread that moves the card closes neither; a row that is gone closes the window for good', async t => {
  const old = span(1, 12).map(id => historyRow(id))
  const w = await earnings(t, { settlements: old })
  const h = historyTools(w)
  const windows = () => w.r.find(node => node.type === 'x-payment')
  const pay = id => w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Ödeme durumu' && parents.some(p => p.props['data-settlement'] === id))[0])
  const open = id => /Detayları gizle/.test(h.card(id))
  // A: ten of twelve cards; the tenth has its detail and its window open; a new row comes first in the list.
  await h.detail(10)
  await pay(10)
  assert.deepEqual([h.ids(), windows().map(node => node.props.a.id), open(10)], [span(1, 10), [410], true])
  w.state.settlements = [historyRow(99), ...old]
  await h.reread()
  assert.deepEqual(h.ids(), [99, ...span(1, 10)], 'the last card that was on the screen is still on it: by row, not by count')
  assert.deepEqual(windows().map(node => [node.props.a.id, node.props.role]), [[410, 'servis']], 'the window stayed open')
  assert.ok(!windows()[0].parents.some(p => 'data-settlement' in p.props), 'one window for the list, outside the cards')
  assert.ok(open(10), 'the detail stayed open')
  assert.equal(w.r.text(w.r.find(node => node.type === 'button' && /^Daha fazla göster/.test(w.r.text(node)))[0]), 'Daha fazla göster (2)')
  windows()[0].props.onClose()
  await w.r.settle()
  assert.equal(windows().length, 0)
  assert.ok(open(10))
  // B: the row of the open window is gone from the list: the window closes for good; its detail stays for when it returns.
  t.mock.timers.reset()
  const rows = span(1, 4).map(id => historyRow(id))
  const b = await earnings(t, { settlements: rows })
  const g = historyTools(b)
  const bWindows = () => b.r.find(node => node.type === 'x-payment').map(node => node.props.a.id)
  await g.detail(3)
  await b.press(b.r.find((node, parents) => node.type === 'button' && b.r.text(node) === 'Ödeme durumu' && parents.some(p => p.props['data-settlement'] === 3))[0])
  assert.deepEqual([g.ids(), bWindows()], [[1, 2, 3, 4], [403]])
  b.state.settlements = rows.filter(row => row.id !== 3)
  await g.reread()
  assert.deepEqual([g.ids(), bWindows()], [[1, 2, 4], []])
  b.state.settlements = rows
  await g.reread()
  assert.deepEqual([g.ids(), bWindows(), /Detayları gizle/.test(g.card(3))], [[1, 2, 3, 4], [], true], 'it does not open by itself when the row returns')
})

// The second review, 2026-12-24.
test('history: every card on the screen is kept by row; "Daha fazla göster" adds ten to what is shown; two open details; a row that lost its appointment', async t => {
  const old = span(1, 25).map(id => historyRow(id))
  const fresh = [91, 92, 93].map(id => historyRow(id))
  const w = await earnings(t, { settlements: old })
  const h = historyTools(w)
  const open = id => /Detayları gizle/.test(h.card(id))
  const windows = () => w.r.find(node => node.type === 'x-payment').map(node => node.props.a.id)
  await h.detail(2)
  await h.detail(9)
  assert.deepEqual([h.ids(), open(2), open(9)], [span(1, 10), true, true], 'two details are open at once')
  // Three new rows come first: thirteen cards, the ten that were on the screen among them.
  w.state.settlements = [...fresh, ...old]
  await h.reread()
  assert.deepEqual([h.ids(), open(2), open(9)], [[91, 92, 93, ...span(1, 10)], true, true])
  // The last card on the screen is deleted: the others stay, all twelve of them.
  w.state.settlements = [...fresh, ...old.filter(row => row.id !== 10)]
  await h.reread()
  assert.deepEqual([h.ids(), open(2), open(9)], [[91, 92, 93, ...span(1, 9)], true, true], 'not back to ten')
  // Ten more than what is on the screen, not ten more than the count that was asked for before the list grew.
  await h.more()
  assert.deepEqual(h.ids(), [91, 92, 93, ...span(1, 9), ...span(11, 20)])
  // The row of the open window stays in the list but loses its appointment: the window closes for good.
  await w.press(w.r.find((node, parents) => node.type === 'button' && w.r.text(node) === 'Ödeme durumu' && parents.some(p => p.props['data-settlement'] === 3))[0])
  assert.deepEqual(windows(), [403])
  w.state.settlements = [...fresh, ...old.filter(row => row.id !== 10).map(row => row.id === 3 ? historyRow(3, { visit: null }) : row)]
  await h.reread()
  assert.deepEqual(windows(), [])
  w.state.settlements = [...fresh, ...old.filter(row => row.id !== 10)]
  await h.reread()
  assert.deepEqual(windows(), [], 'it does not open by itself when the appointment is back')
})

test('history: a reply in another shape is an error with Tekrar dene and no card; the next good read shows the rows', async t => {
  const w = await earnings(t, { settlements: 'bozuk' })
  const h = historyTools(w)
  assert.deepEqual(h.ids(), [])
  assert.equal(w.r.text(w.by('role', 'alert')[0]), 'Geçersiz kayıt yanıtı.Tekrar dene')
  w.state.settlements = [historyRow(1), historyRow(2)]
  await h.reread()
  assert.deepEqual(h.ids(), [1, 2])
  assert.deepEqual(w.by('role', 'alert'), [])
})

test('E23-06/15 lead_gen shows only the closed screen; an unknown mode a retry', async t => {
  const w = await earnings(t, { mode: 'lead_gen', pending: [started] })
  assert.ok(w.has('Online ödeme kapalı') && w.has('Ödeme Takibi') && !w.has('Yarın'))
  assert.ok(w.has('Online ödeme şu an kapalı. Randevu başına komisyon alınmıyor; ay sonunda fatura kesilir.'), 'P21-5')
  assert.doesNotMatch(w.r.text(), /Lead-gen|B2B|mutabakat/)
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
/** The five-row distribution list of the rating summary. */
const bars = w => w.r.find((node, parents) => node.type === 'ul' && parents.some(parent => parent.props['aria-label'] === 'Puan özeti'))[0]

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
  assert.equal(bars(w).props.className, 'space-y-2', 'with reviews the bars are shown at every width')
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
  // Five empty bars are hidden from lg only: the phone and the tablet keep the list as the app draws it.
  assert.deepEqual(bars(w).props.className.split(' '), ['space-y-2', 'lg:hidden'])
  assert.match(w.r.text(bars(w)), /^5\(0\)4\(0\)3\(0\)2\(0\)1\(0\)$/)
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
