const { appPath, srcPath } = require('./_paths.cjs')
// Run from web2 with node --test scripts/telafi-transfer.test.cjs
// Chain-root credit flow shared by the reminder/quote (appPath('api/user/telafi/route.ts')), the
// appointment list (appPath('api/user/appointments/route.ts')) and the booking POST
// (appPath('api/randevu-talebi/route.ts')). The current Strapi find ignores filters[id], so every caller
// may receive all rows and must resolve the true root from actor-filtered, normalized rows.
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')

process.env.STRAPI_API_URL = 'https://api.example.test/api'
const userId = 71
const KEY = 'dis_yikama'
const recent = new Date(Date.now() - 3600_000).toISOString()

function read(file, fetch) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  const resolve = (k) =>
    k === '@/lib/rate-limit'
      ? { rateLimit: async () => null }
      : k === '@/lib/auth'
        ? { getJwtFromRequest: () => 'fixture-a' }
        : k.startsWith('@/')
          ? read(srcPath('src/' + k.slice(2) + '.ts'), fetch)
          : require(k)
  new Function('exports', 'require', 'fetch', code)(exports, resolve, fetch)
  return exports
}

// Three levels: root (normal, paid, no-show right never consumed on the root itself) → mid (failed,
// total 0) → child (failed, stamped copy). Replacements carry the root's stamped deadline.
const soon = new Date(Date.now() + 20 * 3600_000).toISOString()
const root = {
  id: 10, user: { id: userId }, status: 'Onaylandı', payment_status: 'paid', total_price: 500,
  paymentMethod: 'wallet', noshow_transfer_credit: 350, noshow_chain_id: 'c1', is_guaranteed: false,
  selected_services: [{ serviceKey: KEY, price: 500 }], replacedByAppointment: null,
}
const mid = {
  id: 12, user: { id: userId }, status: 'Reddedildi', isNoShowReplacement: true, cancelledBy: 'service',
  cancelledAt: recent, noshow_transfer_eligible: true, noshow_transfer_credit: 350, noshow_chain_id: 'c1',
  total_price: 0, selected_services: root.selected_services, replacedByAppointment: null, free_rebook_deadline: soon,
  createdFromAppointment: { data: { id: 10, attributes: { paymentMethod: 'wallet', total_price: 500 } } },
}
const child = {
  ...mid, id: 13, noshow_transfer_credit: 999,
  service: { id: 7, name: 'Servis' }, vehicle: { id: 4 },
  createdFromAppointment: { data: { id: 12, attributes: { paymentMethod: 'wallet', total_price: 0 } } },
}
const strapi = (handler) => {
  const calls = []
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.Authorization })
    return Response.json(handler(String(url)))
  }
  return { fetch, calls }
}
const telafiGet = (fetch, suffix) =>
  read(appPath('api/user/telafi/route.ts'), fetch).GET(new Request('https://example.org/api/user/telafi' + suffix))
const quote = async (fetch, suffix) => (await (await telafiGet(fetch, suffix)).json()).data
const listRows = async (fetch) => {
  const { GET } = read(appPath('api/user/appointments/route.ts'), fetch)
  return (await (await GET(new Request('https://example.org/api/user/appointments'))).json()).data
}

test('telafiRoot walks to the true root and rejects mid-chain, foreign, cyclic and broken links', () => {
  const { telafiRoot, telafiRootCredit } = read('src/lib/telafi.ts')
  assert.equal(telafiRoot(child, [child, mid, root]).id, 10)
  assert.equal(telafiRootCredit(telafiRoot(child, [child, mid, root])), 350)
  // Only the partial parent is present → not the root → nothing verifiable.
  assert.equal(telafiRoot(child, [child, mid]), null)
  // Parent or root owned by another actor.
  assert.equal(telafiRoot(child, [child, { ...mid, user: { id: 99 } }, root]), null)
  assert.equal(telafiRoot(child, [child, mid, { ...root, user: { id: 99 } }]), null)
  // Cycle: root points back at the mid row.
  assert.equal(telafiRoot(child, [child, mid, { ...root, createdFromAppointment: { data: { id: 12 } } }]), null)
  // Chain id disagrees with the parent's.
  assert.equal(telafiRoot(child, [child, { ...mid, noshow_chain_id: 'c2' }, root]), null)
  // An older parentless row of the same chain exists → the walked row is not the root.
  assert.equal(telafiRoot(child, [child, mid, root, { id: 9, user: { id: userId }, noshow_chain_id: 'c1', total_price: 0 }]), null)
  // Root formula from the root, never from the partial parent amount.
  assert.equal(telafiRootCredit({ ...root, noshow_transfer_credit: 0, total_price: 500, is_guaranteed: true, depozito_amount: 100 }), 400)
  assert.equal(telafiRootCredit({ ...mid, noshow_transfer_credit: 0 }), 0)
  // appointment.js 1271-1275: only a normal paid root underpins a child transfer.
  for (const bad of [
    { ...root, status: 'Ödeme Bekliyor', noShowMarkedAt: recent },
    { ...root, status: 'Kullanıcı Gelmedi', noShowMarkedAt: recent },
    { ...root, payment_status: 'no_show_pending' },
    { ...root, status: 'İptal', cancelledBy: 'user', cancelChoice: 'free_rebooking', free_rebook_deadline: soon },
  ])
    assert.equal(telafiRoot(child, [child, mid, bad]), null, JSON.stringify(bad))
})

test('reminder, list, quote and POST all refuse a no-show or late-cancel root and cancelledAt-only deadlines', async () => {
  // The root is part of the chain here; the stamp on the child grants nothing without an eligible root.
  const { telafiRight } = read('src/lib/telafi.ts')
  const cancelledOnly = { ...child, free_rebook_deadline: null }
  assert.equal(telafiRight(cancelledOnly, Date.now(), root), null, 'cancelledAt alone is no deadline')
  for (const badRoot of [
    { ...root, status: 'Ödeme Bekliyor', noShowMarkedAt: recent },
    { ...root, status: 'İptal', cancelledBy: 'user', cancelChoice: 'free_rebooking', free_rebook_deadline: soon },
    null, // missing root
  ]) {
    const chainRows = badRoot ? [child, mid, badRoot] : [child, mid]
    const telafi = strapi(url => url.endsWith('/users/me') ? { id: userId } : { data: chainRows })
    const reminder = await quote(telafi.fetch, '')
    assert.notEqual(reminder && reminder.id, 13, 'no reminder right for the child')
    assert.equal(await quote(telafi.fetch, '?id=13&serviceId=8&vehicleId=9&keys=' + KEY + '&net=300'), null)
    const data = await listRows(strapi(() => ({ data: chainRows })).fetch)
    const row = data.find(a => a.id === 13)
    assert.equal(row.telafi, null)
    assert.equal(row.telafiNoteKind, 'right')
    assert.equal(row.telafiNoteValid, false)
    sent = null
    const { POST } = read(appPath('api/randevu-talebi/route.ts'), bookingMock)
    rows = { data: chainRows }
    const refused = await (await POST({ json: async () => ({ ...input, rebook: 13 }) })).json()
    assert.equal(refused.success, false)
    assert.equal(sent, null)
  }
})

test('refund request and an active replacement close list, reminder, quote and POST', async () => {
  const { POST } = read(appPath('api/randevu-talebi/route.ts'), bookingMock)
  const active = { id: 500, user: { id: userId }, isNoShowReplacement: true, status: 'Onaylandı', selected_services: root.selected_services }
  const cases = [
    { name: 'refund requested', rows: [child, mid, root], patch: { refund_status: 'requested' } },
    { name: 'refund completed', rows: [child, mid, root], patch: { refund_status: 'completed' } },
    { name: 'active replacement', rows: [child, mid, root, active] },
  ]
  for (const c of cases) {
    const childRow = { ...child, ...c.patch }
    const chainRows = c.rows.map(r => (r.id === child.id ? childRow : r))
    const telafi = strapi(url => url.endsWith('/users/me') ? { id: userId } : { data: chainRows })
    assert.notEqual((await quote(telafi.fetch, ''))?.id, child.id, c.name + ': reminder')
    assert.equal(await quote(telafi.fetch, '?id=13&serviceId=8&vehicleId=9&keys=' + KEY + '&net=300'), null, c.name + ': quote')
    const row = (await listRows(strapi(() => ({ data: chainRows })).fetch)).find(a => a.id === child.id)
    assert.equal(row.telafi, null, c.name + ': list')
    assert.equal(row.telafiNoteValid, false, c.name + ': note')
    sent = null
    rows = { data: chainRows }
    assert.equal((await (await POST({ json: async () => ({ ...input, rebook: 13 }) })).json()).success, false, c.name + ': POST')
    assert.equal(sent, null)
  }
  // Another customer's active replacement and inactive replacements never block.
  for (const other of [{ ...active, user: { id: 99 } }, { ...active, status: 'Tamamlandı' }, { ...active, status: 'İptal' }, { ...active, isNoShowReplacement: false }]) {
    const chainRows = [child, mid, root, other]
    const telafi = strapi(url => url.endsWith('/users/me') ? { id: userId } : { data: chainRows })
    assert.equal((await quote(telafi.fetch, '?id=13&serviceId=8&vehicleId=9&keys=' + KEY + '&net=300')).quote.credit, 350)
    sent = null
    rows = { data: chainRows }
    assert.equal((await (await POST({ json: async () => ({ ...input, rebook: 13 }) })).json()).success, true)
    assert.equal(sent.body.data.freeRebookFromId, 13)
  }
})

test('list, reminder and quote keep the URL contract and use the root credit', async () => {
  const telafi = strapi(url => url.endsWith('/users/me') ? { id: userId } : { data: [child, mid, root, { ...root, id: 50, user: { id: 99 } }] })
  const reminder = await quote(telafi.fetch, '')
  assert.equal(reminder.id, 13)
  assert.equal(reminder.credit, 350)
  const q = await quote(telafi.fetch, '?id=13&serviceId=8&vehicleId=9&keys=' + KEY + '&net=300')
  assert.equal(q.quote.credit, 350)
  assert.equal(q.quote.diff, 50)
  assert.equal(q.scenario, 'noshow_service_free')
  assert.equal(q.locked, false)
  const [reminderCall, detailCall] = telafi.calls.filter(c => c.url.includes('/appointments?'))
  assert.equal(telafi.calls.filter(c => c.url.includes('/appointments?')).length, 2)
  assert.match(reminderCall.url, /pagination\[pageSize\]=40$/)
  assert.equal(reminderCall.url.includes('filters[id]'), false)
  assert.match(detailCall.url, /filters\[id\]\[\$eq\]=13&includeArchived=true$/)
  assert.equal(detailCall.url.includes('pagination'), false)
  for (const c of [reminderCall, detailCall]) assert.equal((c.url.match(/populate\[user\]/g) || []).length, 1)
  const data = await listRows(strapi(() => ({ data: [child, mid, root] })).fetch)
  assert.equal(data.find(a => a.id === 13).telafi.credit, 350)
})

test('a foreign actor anywhere in the chain removes the right from reminder, quote and list', async () => {
  const rows = [child, { ...mid, user: { id: 99 } }, root]
  const telafi = strapi(url => url.endsWith('/users/me') ? { id: userId } : { data: rows })
  // Unverifiable root: no stamped credit, no right, no quote at all.
  assert.equal(await quote(telafi.fetch, ''), null)
  assert.equal(await quote(telafi.fetch, '?id=13&serviceId=8&vehicleId=9&keys=' + KEY + '&net=300'), null)
  const data = await listRows(strapi(() => ({ data: rows })).fetch)
  assert.equal(data.find(a => a.id === 13).telafi, null)
  assert.equal(data.find(a => a.id === 13).telafiNoteValid, false)
})

test('note validity is explicit: refund unconditional, right and same-service need a live unused unreplaced right', async () => {
  const soon = new Date(Date.now() + 3600_000).toISOString()
  const past = new Date(Date.now() - 25 * 3600_000).toISOString()
  const serviceOnly = { noshow_service_only: true, noshow_service_failure: true }
  const rows = [
    mid, root,
    { ...child, id: 201 }, // active right → right note, valid, until = right deadline
    { ...child, id: 202, free_rebook_used: true }, // used → hidden
    { ...child, id: 203, cancelledAt: past, free_rebook_deadline: null }, // expired → hidden
    { ...child, id: 204, replacedByAppointment: { id: 300 } }, // replaced → hidden
    { ...child, id: 205, noshow_transfer_eligible: false }, // closed transfer: right still valid (same service)
    { ...child, id: 206, ...serviceOnly, free_rebook_deadline: soon }, // same-service restored, valid
    { ...child, id: 207, ...serviceOnly, free_rebook_used: true, free_rebook_deadline: soon }, // used → hidden
    { ...child, id: 208, ...serviceOnly, cancelledAt: past, free_rebook_deadline: null }, // expired → hidden
    { ...child, id: 214, ...serviceOnly, free_rebook_deadline: 'broken' }, // invalid explicit deadline → hidden
    { ...child, id: 215, ...serviceOnly, free_rebook_deadline: soon, refund_status: 'requested' }, // refund requested → hidden
    { ...child, id: 216, ...serviceOnly, free_rebook_deadline: soon, refund_status: 'completed' }, // refund completed → hidden
    { ...child, id: 219, ...serviceOnly, free_rebook_deadline: soon, noshow_refund_status: 'processing' }, // genuine refund notice stays
    { ...child, id: 220, ...serviceOnly, free_rebook_deadline: soon, user: { id: 99} }, // note validity ignores the actor; chain root does
    { ...child, id: 209, ...serviceOnly, replacedByAppointment: { id: 300 }, free_rebook_deadline: soon }, // replaced → hidden
    { ...child, id: 210, ...serviceOnly, cancelledAt: past, free_rebook_used: true, noshow_refund_status: 'processing' }, // refund stays
    { ...child, id: 211, cancelledAt: past, noshow_refund_status: 'completed' }, // refund stays, even expired
    { ...child, id: 212, cancelledBy: 'user' }, // no note at all
    { ...child, id: 213, noshow_service_only: true, noshow_service_failure: false }, // service-only flag alone: right closed → note invalid
  ]
  const data = await listRows(strapi(() => ({ data: rows })).fetch)
  const byId = Object.fromEntries(data.map(a => [a.id, a]))
  const pick = id => (({ telafiNote, telafiNoteKind, telafiNoteValid, telafiNoteUntil }) => ({ telafiNote, telafiNoteKind, telafiNoteValid, telafiNoteUntil }))(byId[id])
  assert.deepEqual([pick(201).telafiNoteKind, pick(201).telafiNoteValid], ['right', true])
  assert.equal(pick(201).telafiNoteUntil, byId[201].telafi.deadline)
  for (const id of [202, 203, 204]) assert.deepEqual([pick(id).telafiNoteKind, pick(id).telafiNoteValid], ['right', false], String(id))
  assert.deepEqual([pick(205).telafiNoteKind, pick(205).telafiNoteValid], ['right', true])
  assert.deepEqual([pick(206).telafiNoteKind, pick(206).telafiNoteValid, pick(206).telafiNoteUntil], ['same_service', true, Date.parse(soon)])
  assert.equal(byId[206].telafi, null)
  for (const id of [207, 208, 209]) assert.deepEqual([pick(id).telafiNoteKind, pick(id).telafiNoteValid], ['same_service', false], String(id))
  assert.deepEqual([pick(214).telafiNoteKind, pick(214).telafiNoteValid], ['same_service', false])
  for (const id of [215, 216]) assert.deepEqual([pick(id).telafiNoteKind, pick(id).telafiNoteValid], ['same_service', false], String(id))
  assert.deepEqual([pick(219).telafiNoteKind, pick(219).telafiNoteValid], ['refund', true])
  assert.deepEqual([pick(220).telafiNoteKind, pick(220).telafiNoteValid], ['same_service', true])
  // Same customer's active free replacement closes the restored notice; another customer's does not.
  const noteOf = async list => Object.fromEntries((await listRows(strapi(() => ({ data: list })).fetch)).map(a => [a.id, [a.telafiNoteKind, a.telafiNoteValid]]))
  const own = await noteOf([
    { ...child, id: 217, ...serviceOnly, free_rebook_deadline: soon },
    { ...child, id: 218, isNoShowReplacement: true, status: 'Onaylandı' },
  ])
  assert.deepEqual(own[217], ['same_service', false])
  const foreign = await noteOf([
    { ...child, id: 221, ...serviceOnly, free_rebook_deadline: soon },
    { ...child, id: 222, isNoShowReplacement: true, status: 'Onaylandı', user: { id: 99 } },
  ])
  assert.deepEqual(foreign[221], ['same_service', true])
  for (const id of [210, 211]) assert.deepEqual([pick(id).telafiNoteKind, pick(id).telafiNoteValid, pick(id).telafiNoteUntil], ['refund', true, null], String(id))
  assert.equal(pick(212).telafiNote, null)
  assert.deepEqual([pick(213).telafiNoteKind, pick(213).telafiNoteValid], ['right', false])
})

test('damage status fields follow the mobile mapper: aliases, then the arac_hasar fault record', async () => {
  const done = { ...child, id: 400, status: 'Tamamlandı', noshow_service_only: false, noshow_service_failure: false, isNoShowReplacement: false }
  const record = (patch) => ({ id: 900, faultinfo: '{"type":"arac_hasar"}', datetime: '2026-12-20T10:00:00.000Z', createdAt: '2026-12-20T10:05:00.000Z', is_complate: false, ...patch })
  const rows = [
    done, // nothing reported
    { ...done, id: 401, fault_records: [record({})] }, // pending from the record
    { ...done, id: 402, fault_records: { data: [{ attributes: record({ is_complate: true, datetime: '2026-12-21T09:00:00.000Z' }) }] } }, // resolved, v4 shape
    { ...done, id: 403, hasar_durumu: 'dispute', hasar_bildirildi_at: '2026-12-19T08:00:00.000Z', hasar_yanit_son_tarihi: '2026-12-26T08:00:00.000Z' }, // alias status
    { ...done, id: 404, fault_records: [{ id: 5, faultinfo: 'other' }, record({ datetime: '2026-12-22T12:00:00.000Z', faultinfo: '{"type":"arac_hasar"}', private_note: 'x', requested_amount: 1500 })] },
    { ...done, id: 405, damageReportStatus: 'resolved', fault_records: [record({})] }, // explicit status wins over the record
  ]
  const data = await listRows(strapi(() => ({ data: rows })).fetch)
  const byId = Object.fromEntries(data.map(a => [a.id, a]))
  assert.deepEqual([byId[400].damageReportedAt, byId[400].damageReportResponseDeadline, byId[400].damageReportStatus], [null, null, null])
  assert.deepEqual([byId[401].damageReportedAt, byId[401].damageReportResponseDeadline, byId[401].damageReportStatus], ['2026-12-20T10:00:00.000Z', null, 'pending'])
  assert.deepEqual([byId[402].damageReportedAt, byId[402].damageReportStatus], ['2026-12-21T09:00:00.000Z', 'resolved'])
  assert.deepEqual([byId[403].damageReportedAt, byId[403].damageReportResponseDeadline, byId[403].damageReportStatus], ['2026-12-19T08:00:00.000Z', '2026-12-26T08:00:00.000Z', 'dispute'])
  assert.deepEqual([byId[404].damageReportedAt, byId[404].damageReportStatus], ['2026-12-22T12:00:00.000Z', 'pending'])
  assert.equal(JSON.stringify(byId[404]).includes('private_note'), false)
  assert.equal(JSON.stringify(byId[404]).includes('requested_amount'), false)
  assert.equal(JSON.stringify(byId[404]).includes('fault_records'), false)
  assert.equal(byId[405].damageReportStatus, 'resolved')
})

// Booking POST harness (same shape as scripts/mobile-booking.test.cjs).
let rows, sent
async function bookingMock(url, options) {
  const p = new URL(url).pathname.replace(/^\/api\//, '')
  const replies = {
    'users/me': { id: userId },
    'platform-loyalty/my-status': { data: { availableRewards: 1 } },
    vehicles: { data: [{ id: 4 }, { id: 6 }] },
    'services/7': { data: { attributes: {
      is_insured: true, yalniz_cuzdan: false, is_platform_loyalty_eligible: true,
      car_wash_pricing: { [KEY]: { otomobil: { active: true, price: 300, duration: 30 } } },
    } } },
    'app-config': { features: { paymentMode: 'enabled' } },
    'service-user-wash-counts/my-status/7': { data: null },
    'wash-home-campaigns/grouped': { data: [] },
    'saat-kapatmalari/servis/7': { data: [] },
    appointments: rows,
  }
  if (options.body) {
    sent = { path: p, body: JSON.parse(options.body) }
    return Response.json({ id: 123 })
  }
  if (!Object.hasOwn(replies, p)) throw Error('Unexpected request ' + p)
  return Response.json(replies[p])
}
const input = {
  userId, jwt: 'mock', phone: 'demo', vehicle_id: 4, service_id: 7, wash: true, contract: true,
  appointment_date: '2099-03-10', appointment_time: '11:00', keys: [KEY], vehicle_body_type: 'otomobil',
  total_price: 300, method: 'card', mode: 'enabled',
}

test('POST uses the resolved root credit and refuses an unresolvable or foreign chain', async () => {
  const { POST } = read(appPath('api/randevu-talebi/route.ts'), bookingMock)
  sent = null
  rows = { data: [child, mid, root] }
  const ok = await (await POST({ json: async () => ({ ...input, rebook: 13 }) })).json()
  assert.equal(ok.success, true, JSON.stringify(ok))
  assert.equal(sent.body.data.freeRebookFromId, 13)
  assert.equal(sent.body.data.noshow_discount, 300)
  assert.equal(sent.body.data.priceDiffAction, 'refund_wallet')

  for (const brokenRows of [[child, mid], [child, { ...mid, user: { id: 99 } }, root]]) {
    sent = null
    rows = { data: brokenRows }
    const refused = await (await POST({ json: async () => ({ ...input, rebook: 13 }) })).json()
    assert.equal(refused.success, false)
    assert.equal(sent, null)
  }
})
