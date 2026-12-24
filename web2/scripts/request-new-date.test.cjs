const { appPath, srcPath } = require('./_paths.cjs')
// Run from web2 with node --test scripts/request-new-date.test.cjs
// Covers src/lib/dateProposal.ts and the requestSlots field of appPath('api/user/appointments/route.ts').
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')

process.env.STRAPI_API_URL = 'https://api.example.test/api'

function load(file, fetch) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const out = {}
  new Function('exports', 'require', 'fetch', code)(out, k => {
    if (k === 'next/server') return { NextResponse: Response }
    if (k === '@/lib/auth')
      return {
        getJwtFromRequest: request => {
          const header = request.headers.get('authorization')
          return header && header.startsWith('Bearer ') ? header.slice(7).trim() : null
        },
      }
    if (k.startsWith('@/')) return load(srcPath('src/' + k.slice(2) + '.ts'), fetch)
    return require(k)
  }, fetch)
  return out
}

const { distinctProposalDays, multiDayRequestBlock, MULTI_DAY_REQUEST_BLOCK, slotArray, slotDay } =
  load('src/lib/dateProposal.ts')
const day = (date, timeSlot) => ({ date, timeSlot })

test('a day is the date string before T, as in lifecycles.js', () => {
  assert.equal(slotDay(day('2026-12-01T10:00:00.000Z', '10:00')), '2026-12-01')
  assert.equal(slotDay(day('2026-12-01', '10:00')), '2026-12-01')
  assert.equal(slotDay(null), '')
  assert.equal(slotDay({ timeSlot: '10:00' }), '')
})

test('slots arrive as an array or a JSON string', () => {
  assert.deepEqual(slotArray('[{"date":"2026-12-01","timeSlot":"10:00"}]'), [day('2026-12-01', '10:00')])
  assert.deepEqual(slotArray(day('2026-12-01', '10:00')), [])
  assert.deepEqual(slotArray('not json'), [])
  assert.deepEqual(slotArray(null), [])
  assert.deepEqual(slotArray(7), [])
})

test('only complete slots on different days are blocked', () => {
  assert.deepEqual(distinctProposalDays([day('2026-12-01', 'a'), day('2026-12-01T09:00Z', 'b')]), ['2026-12-01'])
  assert.equal(multiDayRequestBlock([day('2026-12-01', 'a'), day('2026-12-01', 'b')]), null)
  assert.equal(multiDayRequestBlock([day('2026-12-01', 'a')]), null)
  assert.equal(multiDayRequestBlock([]), null)
  assert.equal(multiDayRequestBlock(undefined), null)
  assert.equal(multiDayRequestBlock(''), null)
  // lifecycles.js counts the day of every restored slot, with or without a time.
  assert.equal(multiDayRequestBlock([day('2026-12-01', 'a'), { date: '2026-12-02' }]), MULTI_DAY_REQUEST_BLOCK)
  assert.equal(multiDayRequestBlock([day('2026-12-01', 'a'), { date: '2026-12-01' }]), null)
  assert.equal(multiDayRequestBlock([{ timeSlot: 'a' }]), null)
  assert.equal(
    multiDayRequestBlock('[{"date":"2026-12-01","timeSlot":"a"},{"date":"2026-12-03","timeSlot":"b"}]'),
    MULTI_DAY_REQUEST_BLOCK,
  )
  assert.equal(distinctProposalDays([day('2026-12-01', 'a'), day('2026-12-02', 'b'), day('2026-12-01', 'c')]).length, 2)
})

test('message explains the cause, the way forward and that nothing changed', () => {
  for (const part of ['birden fazla gün', 'onaylayabilir', 'reddedebilirsiniz', 'servisinizle görüşün', 'değişmedi'])
    assert.ok(MULTI_DAY_REQUEST_BLOCK.includes(part), part)
})

const shop = { id: 11, name: 'Motor Merkezi', service_type: 'car_wash' }
const base = id => ({
  id, user: { id: 71 }, service: shop, status: 'Tarih Belirlendi', createdAt: '2026-12-10T10:00:00.000Z',
  matchedDate: [{ date: '2026-12-20', timeSlot: '10:00-11:00' }], selected_services: [], total_price: 0,
})
const rows = [
  { ...base(31), customer_preferred_slots: '[{"date":"2026-12-18","timeSlot":"10:00-11:00"},{"date":"2026-12-19","timeSlot":"12:00"}]' },
  { ...base(32), customer_preferred_slots: [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-18', timeSlot: '12:00' }] },
  { ...base(33), customer_preferred_slots: '' },
  { ...base(34), customer_preferred_slots: [{ date: '2026-12-18' }], matchedDate: [{ date: '2026-12-20T10:00:00.000Z', timeSlot: '10:00-11:00' }] },
  { ...base(35), status: 'Onaylandı', matchedDate: [{ date: '2026-12-20', timeSlot: '10:00-11:00' }] },
]

test('GET exposes the exact slots requestNewDate restores (preferred, else matchedDate)', async () => {
  const calls = []
  const fetch = async (url, init = {}) => {
    calls.push(url)
    return Response.json(rows, { headers: { Authorization: init.headers?.Authorization } })
  }
  const { GET } = load(appPath('api/user/appointments/route.ts'), fetch)
  const response = await GET(
    new Request('https://example.org/api/user/appointments', { headers: { authorization: 'Bearer fixture-a' } }),
  )
  assert.equal(response.status, 200)
  assert.match(calls[0], /\/api\/appointments\?/)
  const { data } = await response.json()
  const byId = Object.fromEntries(data.map(row => [row.id, row]))
  assert.deepEqual(byId[31].requestSlots, [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-19', timeSlot: '12:00' }])
  assert.equal(multiDayRequestBlock(byId[31].requestSlots), MULTI_DAY_REQUEST_BLOCK)
  assert.deepEqual(byId[32].requestSlots, [{ date: '2026-12-18', timeSlot: '10:00-11:00' }, { date: '2026-12-18', timeSlot: '12:00' }])
  assert.equal(multiDayRequestBlock(byId[32].requestSlots), null)
  // Tarih Belirlendi without stored preferences: the matched proposal is the fallback the list drops.
  assert.deepEqual(byId[33].requestSlots, [{ date: '2026-12-20', timeSlot: '10:00-11:00' }])
  assert.equal(multiDayRequestBlock(byId[33].requestSlots), null)
  assert.deepEqual(byId[34].requestSlots, [{ date: '2026-12-18', timeSlot: '' }])
  assert.equal(multiDayRequestBlock(byId[34].requestSlots), null)
  assert.deepEqual(byId[35].requestSlots, [{ date: '2026-12-20', timeSlot: '10:00-11:00' }])
  // Existing list fields are unchanged.
  assert.deepEqual(byId[33].slots, [])
  assert.equal(byId[31].status, 'Tarih Belirlendi')
  assert.equal(byId[33].appointmentDate, '2026-12-20')
})
