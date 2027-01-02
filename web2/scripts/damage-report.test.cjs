const { appPath, srcPath } = require('./_paths.cjs')
// Run from web2 with node --test scripts/damage-report.test.cjs
// Covers src/lib/damageReport.ts, appPath('api/user/appointments/damage/route.ts') and the
// completedDate/freeRebookUsed/replacedByAppointment fields of appPath('api/user/appointments/route.ts').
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
    if (k === '@/lib/rate-limit') return { rateLimit: async () => null }
    if (k.startsWith('@/')) return load(srcPath('src/' + k.slice(2) + '.ts'), fetch)
    return require(k)
  }, fetch)
  return out
}

const lib = () => load('src/lib/damageReport.ts')
const HOUR = 3600_000
const MIB = 1024 * 1024
const iso = ms => new Date(ms).toISOString()
const memory = () => {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  }
}

function strapiMock(handler) {
  const calls = []
  const fetch = async (url, init = {}) => {
    const parsed = new URL(url)
    const call = {
      path: parsed.pathname.replace(/^\/api/, '') + parsed.search,
      method: init.method || 'GET',
      auth: init.headers?.Authorization,
      body: init.body,
    }
    calls.push(call)
    const reply = handler(call)
    if (reply instanceof Response) return reply
    return Response.json(reply ? reply[0] : {}, { status: reply ? reply[1] : 200 })
  }
  return { fetch, calls }
}

function damageRequest({
  jwt = 'jwt-secret-XYZ',
  appointmentId = '5',
  description = 'Aracın sol ön çamurluğunda yıkama sırasında oluşan çizik teslim sırasında fark edildi.',
  photos = 2,
  photoBytes = 1024,
  photoType = 'image/jpeg',
  amount,
  latitude,
  longitude,
  contentLength,
} = {}) {
  const form = new FormData()
  form.append('appointmentId', appointmentId)
  form.append('description', description)
  if (amount !== undefined) form.append('requestedAmount', amount)
  if (latitude !== undefined) form.append('latitude', latitude)
  if (longitude !== undefined) form.append('longitude', longitude)
  for (let i = 0; i < photos; i++)
    form.append('files', new Blob([Buffer.alloc(photoBytes, 1)], { type: photoType }), `hasar_${i + 1}.jpg`)
  const headers = {}
  if (jwt) headers.authorization = 'Bearer ' + jwt
  if (contentLength !== undefined) headers['content-length'] = String(contentLength)
  return new Request('https://example.org/api/user/appointments/damage', { method: 'POST', headers, body: form })
}

const completedAgo = ms => iso(Date.now() - ms)
function backend({
  me = { id: 71 },
  detail = {},
  created = { data: { id: 501, attributes: { fault: 'x' } } },
  createStatus = 200,
  uploadIds = null,
  uploadStatus = 200,
  detailStatus = 200,
  meStatus = 200,
} = {}) {
  return call => {
    if (call.path === '/users/me') return [{ id: me.id }, meStatus]
    if (call.path.startsWith('/appointments/5'))
      return [
        {
          id: 5,
          user: { id: 71 },
          status: 'Tamamlandı',
          CompletedDate: completedAgo(HOUR),
          updatedAt: completedAgo(HOUR),
          free_rebook_used: false,
          replacedByAppointment: null,
          service: { id: 11, name: 'Motor Merkezi', is_insured: true },
          fault_records: [],
          ...detail,
        },
        detailStatus,
      ]
    if (call.path === '/upload') {
      const count = call.body.getAll('files').length
      const ids = uploadIds || Array.from({ length: count }, (_, i) => ({ id: 100 + i }))
      return [ids, uploadStatus]
    }
    if (call.path === '/fault-records') return [created, createStatus]
    throw Error('Unexpected Strapi call ' + call.path)
  }
}

const damageRoute = (handler, options) => {
  const mock = strapiMock(handler)
  const { POST } = load(appPath('api/user/appointments/damage/route.ts'), mock.fetch)
  return { ...mock, POST, ...options }
}
const paths = mock => mock.calls.map(call => call.path)
const DETAIL_PATH = '/appointments/5?populate[fault_records][fields][0]=faultinfo'

test('damageWindow mirrors the app: completed statuses, no-show, transfer, 48h window, future dates', () => {
  const { damageWindow } = lib()
  const now = Date.parse('2026-12-21T12:00:00Z')
  const done = { status: 'Tamamlandı', CompletedDate: iso(now - HOUR) }
  const open = damageWindow(done, now)
  assert.equal(open.open, true)
  assert.equal(open.completedAt, iso(now - HOUR))
  assert.equal(open.deadline, now - HOUR + 48 * HOUR)
  assert.equal(open.remainingMs, 47 * HOUR)
  assert.equal(damageWindow({ status: 'Ödeme Bekliyor', CompletedDate: iso(now - 47 * HOUR) }, now).open, true)
  assert.equal(
    damageWindow({ status: 'Ödeme Bekliyor', noShowMarkedAt: iso(now - 2 * HOUR), CompletedDate: iso(now - HOUR) }, now).reason,
    'not_completed',
  )
  assert.equal(damageWindow({ ...done, noShowMarkedAt: iso(now - HOUR) }, now).reason, 'not_completed')
  assert.equal(damageWindow({ ...done, status: 'Kullanıcı Gelmedi', noShowMarkedAt: null }, now).reason, 'not_completed')
  assert.equal(damageWindow({ ...done, status: 'Onaylandı' }, now).reason, 'not_completed')
  assert.equal(damageWindow({ ...done, status: 'İptal' }, now).reason, 'not_completed')
  assert.equal(damageWindow({ status: 'Tamamlandı', updatedAt: iso(now - 1000) }, now).open, true)
  assert.equal(damageWindow({ ...done, CompletedDate: iso(now - 48 * HOUR) }, now).reason, 'expired')
  assert.equal(damageWindow({ ...done, CompletedDate: iso(now - 48 * HOUR + 1) }, now).open, true)
  assert.equal(damageWindow({ ...done, free_rebook_used: true }, now).open, true)
  assert.equal(damageWindow({ ...done, replacedByAppointment: { id: 9 } }, now).open, true)
  for (const replacedByAppointment of [{ id: 9 }, 9, { data: { id: 9 } }])
    assert.equal(
      damageWindow({ ...done, free_rebook_used: true, replacedByAppointment }, now).reason,
      'transferred',
    )
  assert.equal(damageWindow({ ...done, CompletedDate: iso(now + 1000) }, now).reason, 'future_completion')
  assert.equal(damageWindow({ ...done, CompletedDate: iso(now) }, now).open, true)
  assert.equal(damageWindow({ ...done, updatedAt: iso(now + HOUR), CompletedDate: undefined }, now).reason, 'future_completion')
  assert.equal(damageWindow({ status: 'Tamamlandı' }, now).reason, 'not_completed')
  assert.equal(damageWindow({ ...done, CompletedDate: 'not a date', updatedAt: null }, now).reason, 'not_completed')
})

test('damageRecordOf reads v4, v5 and {data} shapes and ignores non-damage records', () => {
  const { damageRecordOf, isDamageRecord } = lib()
  const damage = JSON.stringify({ type: 'arac_hasar', requested_amount: 1500 })
  assert.equal(isDamageRecord(damage), true)
  assert.equal(isDamageRecord('not json but arac_hasar inside'), true)
  assert.equal(isDamageRecord(JSON.stringify({ type: 'other' })), false)
  assert.equal(isDamageRecord(null), false)
  assert.deepEqual(damageRecordOf({ fault_records: [{ id: 3, faultinfo: damage, datetime: '2026-12-20T10:00:00.000Z', is_complate: true }] }), {
    id: 3,
    reportedAt: '2026-12-20T10:00:00.000Z',
    resolved: true,
  })
  assert.deepEqual(
    damageRecordOf({ fault_records: { data: [{ id: 4, attributes: { faultinfo: damage, datetime: 'x' } }] } }).id,
    4,
  )
  assert.equal(
    damageRecordOf({ fault_records: [{ id: 1, faultinfo: '71 id li kullanıcının whatsapp arızası.' }] }),
    null,
  )
  assert.equal(damageRecordOf({ fault_records: 2 }), null)
  assert.equal(damageRecordOf(null), null)
})

test('validateDamageReport enforces the app limits and the 20 MiB aggregate boundary', () => {
  const { validateDamageReport } = lib()
  const photo = (size = 1024, type = 'image/jpeg') => ({ type, size })
  const input = patch => ({
    appointmentId: '5',
    description: 'a'.repeat(50),
    photos: [photo(), photo()],
    ...patch,
  })
  const ok = value => value.value
  assert.deepEqual(ok(validateDamageReport(input({}))), {
    appointmentId: 5,
    description: 'a'.repeat(50),
    requestedAmount: null,
    latitude: null,
    longitude: null,
  })
  assert.equal(validateDamageReport(input({ appointmentId: 5 })).value.appointmentId, 5)
  assert.equal(validateDamageReport(input({ description: '  ' + 'a'.repeat(50) + '  ' })).value.description, 'a'.repeat(50))
  assert.equal(ok(validateDamageReport(input({ requestedAmount: '1500.50' }))).requestedAmount, 1500.5)
  assert.equal(ok(validateDamageReport(input({ requestedAmount: '' }))).requestedAmount, null)
  assert.equal(ok(validateDamageReport(input({ latitude: '41.01', longitude: '29.0' }))).latitude, 41.01)
  assert.equal(validateDamageReport(input({ appointmentId: 'abc' })).code, 'INVALID_APPOINTMENT')
  assert.equal(validateDamageReport(input({ appointmentId: '0' })).code, 'INVALID_APPOINTMENT')
  assert.equal(validateDamageReport(input({ appointmentId: undefined })).code, 'INVALID_APPOINTMENT')
  assert.equal(validateDamageReport(input({ photos: [photo()] })).code, 'TOO_FEW_PHOTOS')
  assert.equal(validateDamageReport(input({ photos: Array.from({ length: 11 }, () => photo()) })).code, 'TOO_MANY_PHOTOS')
  assert.equal(validateDamageReport(input({ photos: [photo(), photo(1024, 'application/pdf')] })).code, 'NOT_IMAGE')
  assert.equal(validateDamageReport(input({ photos: [photo(), photo(0)] })).code, 'PHOTO_SIZE')
  assert.equal(validateDamageReport(input({ description: 'a'.repeat(49) })).code, 'DESCRIPTION_SHORT')
  assert.match(validateDamageReport(input({ description: 'a'.repeat(49) })).message, /Şu an 49 karakter/)
  assert.equal(validateDamageReport(input({ description: 'a'.repeat(2001) })).code, 'DESCRIPTION_LONG')
  assert.equal(validateDamageReport(input({ description: 50 })).code, 'DESCRIPTION')
  for (const amount of ['abc', '1.234', '-5', '12345678', '1,5'])
    assert.equal(validateDamageReport(input({ requestedAmount: amount })).code, 'AMOUNT', amount)
  for (const patch of [{ latitude: '91' }, { longitude: '181' }, { latitude: 'abc' }, { longitude: '-' }])
    assert.equal(validateDamageReport(input(patch)).code, 'LOCATION')
  // Boundary: exactly 20 MiB of photos is accepted; one byte more is refused before any upload.
  const limit = validateDamageReport(input({ photos: [photo(10 * MIB), photo(10 * MIB)] }))
  assert.equal(limit.ok, true)
  assert.equal(validateDamageReport(input({ photos: [photo(10 * MIB + 1), photo(10 * MIB)] })).code, 'PHOTOS_TOTAL_TOO_LARGE')
})

test('damageBodyAllowed applies the multipart margin to Content-Length only', () => {
  const { damageBodyAllowed, DAMAGE_MAX_TOTAL_BYTES, DAMAGE_MULTIPART_MARGIN } = lib()
  const ceiling = DAMAGE_MAX_TOTAL_BYTES + DAMAGE_MULTIPART_MARGIN
  assert.equal(damageBodyAllowed(null), true)
  assert.equal(damageBodyAllowed(''), true)
  assert.equal(damageBodyAllowed('abc'), true)
  assert.equal(damageBodyAllowed('-1'), true)
  assert.equal(damageBodyAllowed(String(ceiling)), true)
  assert.equal(damageBodyAllowed(String(ceiling + 1)), false)
  assert.equal(DAMAGE_MAX_TOTAL_BYTES, 20 * MIB)
})

test('damagePayload matches the app fault-record body key for key', () => {
  const { damagePayload, damageFaultInfo } = lib()
  const payload = damagePayload({
    appointmentId: 5,
    description: 'Çizik',
    requestedAmount: 1500.5,
    latitude: 41.01,
    longitude: 29.03,
    mediaIds: [100, 101],
    reportedAt: '2026-12-21T12:00:00.000Z',
    serviceIsInsured: false,
    businessName: 'Motor Merkezi',
  })
  assert.deepEqual(Object.keys(payload.data), [
    'fault',
    'faultinfo',
    'datetime',
    'appointments',
    'media',
    'latitude',
    'longitude',
    'is_complate',
  ])
  assert.deepEqual(payload.data, {
    fault: 'Çizik',
    faultinfo: payload.data.faultinfo,
    datetime: '2026-12-21T12:00:00.000Z',
    appointments: [5],
    media: [100, 101],
    latitude: 41.01,
    longitude: 29.03,
    is_complate: false,
  })
  const info = JSON.parse(payload.data.faultinfo)
  assert.deepEqual(Object.keys(info), [
    'type',
    'service_is_insured_snapshot',
    'business_name',
    'requested_amount',
    'reported_via',
  ])
  assert.deepEqual(info, {
    type: 'arac_hasar',
    service_is_insured_snapshot: false,
    business_name: 'Motor Merkezi',
    requested_amount: 1500.5,
    reported_via: 'hasar_bildirim_web_v1',
  })
  assert.deepEqual(JSON.parse(damageFaultInfo({ serviceIsInsured: true, businessName: '', requestedAmount: null })), {
    type: 'arac_hasar',
    service_is_insured_snapshot: true,
    business_name: '',
    requested_amount: null,
    reported_via: 'hasar_bildirim_web_v1',
  })
})

test('local notes are actor scoped, hold only timestamps and never throw', () => {
  const { markDamageReported, readDamageNotes, DAMAGE_STORAGE_KEY } = lib()
  const storage = memory()
  const note = { reportedAt: '2026-12-21T12:00:00.000Z', responseDeadline: '2026-12-28T12:00:00.000Z' }
  assert.deepEqual(markDamageReported(storage, 71, 5, note), note)
  assert.deepEqual(readDamageNotes(storage, 71), { 5: note })
  assert.deepEqual(readDamageNotes(storage, 72), {})
  markDamageReported(storage, 72, 5, { ...note, reportedAt: '2026-12-22T12:00:00.000Z' })
  assert.deepEqual(readDamageNotes(storage, 71)[5].reportedAt, note.reportedAt)
  assert.equal(readDamageNotes(storage, 72)[5].reportedAt, '2026-12-22T12:00:00.000Z')
  const stored = JSON.parse(storage.getItem(DAMAGE_STORAGE_KEY))
  assert.deepEqual(Object.keys(stored['71']['5']), ['reportedAt', 'responseDeadline'])
  assert.equal(markDamageReported(storage, 0, 5, note), null)
  assert.equal(markDamageReported(storage, 71, 0, note), null)
  assert.equal(markDamageReported(storage, 71, 5, { reportedAt: 1 }), null)
  assert.equal(markDamageReported(undefined, 71, 5, note), null)
  const broken = { getItem: () => '{not json', setItem() {} }
  assert.deepEqual(readDamageNotes(broken, 71), {})
  assert.equal(markDamageReported(broken, 71, 5, note).reportedAt, note.reportedAt)
  const throwing = { getItem: () => '{', setItem() { throw Error('QuotaExceeded') } }
  assert.equal(markDamageReported(throwing, 71, 5, note), null)
  const junk = memory()
  junk.setItem(DAMAGE_STORAGE_KEY, JSON.stringify({ 71: { abc: note, 7: { reportedAt: 'x' }, 8: note }, x: 1 }))
  assert.deepEqual(Object.keys(readDamageNotes(junk, 71)), ['8'])
  assert.deepEqual(readDamageNotes(junk, 9), {})
})

test('appointments GET exposes the raw window inputs for v4 nested and v5 flat rows', async () => {
  for (const nested of [false, true]) {
    const rel = (id, attributes) => (nested ? { data: { id, attributes } } : { id, ...attributes })
    const raw = {
      id: 5,
      status: 'Tamamlandı',
      CompletedDate: '2026-12-20',
      updatedAt: '2026-12-20T10:00:00.000Z',
      free_rebook_used: true,
      replacedByAppointment: nested ? { data: { id: 9 } } : { id: 9 },
      service: rel(11, { name: 'Motor Merkezi', service_type: 'car_wash' }),
      user: rel(71, {}),
    }
    const { fetch, calls } = strapiMock(() => [{ data: nested ? [{ id: 5, attributes: raw }] : [raw] }, 200])
    const { GET } = load(appPath('api/user/appointments/route.ts'), fetch)
    const response = await GET(new Request('https://example.org/api/user/appointments?history=1', {
      headers: { authorization: 'Bearer jwt-secret-XYZ' },
    }))
    assert.equal(response.status, 200)
    assert.equal(calls.length, 1)
    const { data } = await response.json()
    assert.equal(data[0].completedDate, '2026-12-20')
    assert.equal(data[0].freeRebookUsed, true)
    assert.equal(data[0].replacedByAppointment, 9)
    const { damageWindow } = lib()
    assert.equal(
      damageWindow(
        {
          status: data[0].status,
          noShowMarkedAt: data[0].noShowMarked,
          CompletedDate: data[0].completedDate,
          updatedAt: data[0].updatedAt,
          free_rebook_used: data[0].freeRebookUsed,
          replacedByAppointment: data[0].replacedByAppointment,
        },
        Date.parse('2026-12-21T12:00:00Z'),
      ).reason,
      'transferred',
    )
  }
})

test('damage POST refuses unauthenticated, oversized and invalid requests before touching Strapi', async () => {
  const { DAMAGE_MAX_TOTAL_BYTES, DAMAGE_MULTIPART_MARGIN } = lib()
  const unauthenticated = damageRoute(backend())
  const anonymous = await unauthenticated.POST(damageRequest({ jwt: '' }))
  assert.equal(anonymous.status, 401)
  assert.deepEqual(await anonymous.json(), { success: false, error: 'Giriş yapın.', code: 'UNAUTHORIZED' })
  assert.equal(unauthenticated.calls.length, 0)

  const oversized = damageRoute(backend())
  const tooBig = await oversized.POST(
    damageRequest({ contentLength: DAMAGE_MAX_TOTAL_BYTES + DAMAGE_MULTIPART_MARGIN + 1 }),
  )
  assert.equal(tooBig.status, 413)
  assert.equal((await tooBig.json()).code, 'PHOTOS_TOTAL_TOO_LARGE')
  assert.equal(oversized.calls.length, 0)
  const edge = damageRoute(backend())
  assert.equal((await edge.POST(damageRequest({ contentLength: DAMAGE_MAX_TOTAL_BYTES + DAMAGE_MULTIPART_MARGIN }))).status, 201)

  for (const [options, code] of [
    [{ photos: 1 }, 'TOO_FEW_PHOTOS'],
    [{ photos: 11 }, 'TOO_MANY_PHOTOS'],
    [{ photoType: 'application/pdf' }, 'NOT_IMAGE'],
    [{ description: 'kısa' }, 'DESCRIPTION_SHORT'],
    [{ appointmentId: 'abc' }, 'INVALID_APPOINTMENT'],
    [{ appointmentId: '0' }, 'INVALID_APPOINTMENT'],
    [{ amount: '1,5' }, 'AMOUNT'],
    [{ latitude: '95' }, 'LOCATION'],
    [{ photoBytes: 10 * MIB + 1, photos: 2 }, 'PHOTOS_TOTAL_TOO_LARGE'],
  ]) {
    const run = damageRoute(backend())
    const response = await run.POST(damageRequest(options))
    assert.equal(response.status, 400, code)
    assert.equal((await response.json()).code, code)
    assert.equal(run.calls.length, 0, code + ' must not reach Strapi')
  }
  const boundary = damageRoute(backend())
  const accepted = await boundary.POST(damageRequest({ photoBytes: 10 * MIB, photos: 2 }))
  assert.equal(accepted.status, 201)
})

test('damage POST verifies the actor and the owner before any upload', async () => {
  const foreign = damageRoute(backend({ detail: { user: { id: 72 } } }))
  const response = await foreign.POST(damageRequest())
  assert.equal(response.status, 403)
  assert.deepEqual(await response.json(), {
    success: false,
    error: 'Hasar bildirimi yalnız kendi randevunuz için yapılabilir.',
    code: 'FORBIDDEN',
  })
  assert.deepEqual(paths(foreign), ['/users/me', DETAIL_PATH])
  for (const call of foreign.calls) assert.equal(call.auth, 'Bearer jwt-secret-XYZ')

  const unpopulated = damageRoute(backend({ detail: { user: 71, service: { name: 'Motor Merkezi', is_insured: false } } }))
  assert.equal((await unpopulated.POST(damageRequest())).status, 201)

  const expired = damageRoute(backend({ meStatus: 401 }))
  assert.equal((await expired.POST(damageRequest())).status, 401)
  assert.deepEqual(paths(expired), ['/users/me'])

  const missing = damageRoute(backend({ detailStatus: 404 }))
  const notFound = await missing.POST(damageRequest())
  assert.equal(notFound.status, 404)
  assert.equal((await notFound.json()).code, 'NOT_FOUND')
  assert.deepEqual(paths(missing), ['/users/me', DETAIL_PATH])
})

test('damage POST closes the window for unfinished, transferred, expired and future-stamped appointments', async () => {
  const cases = [
    [{ detail: { status: 'Onaylandı' } }, 'NOT_COMPLETED'],
    [{ detail: { status: 'Ödeme Bekliyor', noShowMarkedAt: completedAgo(HOUR) } }, 'NOT_COMPLETED'],
    [{ detail: { free_rebook_used: true, replacedByAppointment: { id: 9 } } }, 'TRANSFERRED'],
    [{ detail: { CompletedDate: completedAgo(49 * HOUR), updatedAt: completedAgo(49 * HOUR) } }, 'EXPIRED'],
    [{ detail: { CompletedDate: iso(Date.now() + HOUR), updatedAt: iso(Date.now() + HOUR) } }, 'INVALID_COMPLETION'],
    [{ detail: { CompletedDate: null, updatedAt: null } }, 'NOT_COMPLETED'],
    [
      { detail: { fault_records: [{ id: 1, faultinfo: JSON.stringify({ type: 'arac_hasar' }) }] } },
      'DUPLICATE',
    ],
  ]
  for (const [options, code] of cases) {
    const run = damageRoute(backend(options))
    const response = await run.POST(damageRequest())
    assert.equal(response.status, 409, code)
    const body = await response.json()
    assert.equal(body.code, code)
    assert.equal(typeof body.error, 'string')
    assert.deepEqual(paths(run), ['/users/me', DETAIL_PATH], code + ' must stop before upload')
  }
  const unrelated = damageRoute(
    backend({ detail: { fault_records: [{ id: 1, faultinfo: '71 id li kullanıcının whatsapp arızası.' }] } }),
  )
  assert.equal((await unrelated.POST(damageRequest())).status, 201)
})

test('damage POST uploads with the customer token then creates the app payload and returns the 7-day deadline', async () => {
  const before = Date.now()
  const run = damageRoute(backend())
  const response = await run.POST(damageRequest({ amount: '1500.50', latitude: '41.01', longitude: '29.03' }))
  const after = Date.now()
  assert.equal(response.status, 201)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const body = await response.json()
  assert.equal(body.success, true)
  assert.equal(body.data.id, 501)
  assert.equal(body.data.appointmentId, 5)
  assert.equal(body.data.mediaCount, 2)
  assert.ok(Date.parse(body.data.reportedAt) >= before && Date.parse(body.data.reportedAt) <= after)
  assert.equal(
    Date.parse(body.data.responseDeadline) - Date.parse(body.data.reportedAt),
    7 * 24 * HOUR,
  )
  assert.equal(JSON.stringify(body).includes('jwt-secret-XYZ'), false)
  assert.deepEqual(paths(run), ['/users/me', DETAIL_PATH, '/upload', '/fault-records'])

  const upload = run.calls[2]
  assert.equal(upload.method, 'POST')
  assert.equal(upload.auth, 'Bearer jwt-secret-XYZ')
  const files = upload.body.getAll('files')
  assert.equal(files.length, 2)
  assert.deepEqual(files.map(file => file.name), ['hasar_1.jpg', 'hasar_2.jpg'])
  assert.equal(files[0].type, 'image/jpeg')

  const create = run.calls[3]
  assert.equal(create.method, 'POST')
  assert.equal(create.auth, 'Bearer jwt-secret-XYZ')
  assert.deepEqual(JSON.parse(create.body), {
    data: {
      fault: 'Aracın sol ön çamurluğunda yıkama sırasında oluşan çizik teslim sırasında fark edildi.',
      faultinfo: JSON.stringify({
        type: 'arac_hasar',
        service_is_insured_snapshot: true,
        business_name: 'Motor Merkezi',
        requested_amount: 1500.5,
        reported_via: 'hasar_bildirim_web_v1',
      }),
      datetime: body.data.reportedAt,
      appointments: [5],
      media: [100, 101],
      latitude: 41.01,
      longitude: 29.03,
      is_complate: false,
    },
  })
})

test('damage POST leaves optional fields null and reads the insured snapshot from the appointment', async () => {
  const run = damageRoute(
    backend({
      detail: { service_is_insured_snapshot: true, service: { name: 'Motor Merkezi', is_insured: false } },
      created: { data: { id: 77 } },
    }),
  )
  const response = await run.POST(damageRequest({ description: '  ' + 'a'.repeat(60) + '  ' }))
  assert.equal(response.status, 201)
  const data = JSON.parse(run.calls[3].body).data
  assert.equal(data.fault, 'a'.repeat(60))
  assert.equal(JSON.parse(data.faultinfo).service_is_insured_snapshot, true)
  assert.equal('requestedAmount' in data, false)
  assert.equal(JSON.parse(data.faultinfo).requested_amount, null)
  assert.equal(data.latitude, null)
  assert.equal(data.longitude, null)
  const plain = damageRoute(backend({ detail: { service_is_insured_snapshot: undefined, service: { name: 'X', is_insured: false } } }))
  await plain.POST(damageRequest())
  assert.equal(JSON.parse(JSON.parse(plain.calls[3].body).data.faultinfo).service_is_insured_snapshot, false)
})

test('damage POST maps backend duplicate rejection to 409 and never echoes raw Strapi messages', async () => {
  const duplicate = damageRoute(
    backend({
      createStatus: 400,
      created: { error: { message: 'Bu randevu için hasar bildirimi zaten oluşturulmuş.' } },
    }),
  )
  const response = await duplicate.POST(damageRequest())
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), {
    success: false,
    error: 'Bu randevu için hasar bildirimi zaten oluşturulmuş.',
    code: 'DUPLICATE',
  })
  assert.deepEqual(paths(duplicate), ['/users/me', DETAIL_PATH, '/upload', '/fault-records'])

  for (const [createStatus, created, expected, code] of [
    [400, { error: { message: 'Invalid password' } }, 502, 'CREATE_FAILED'],
    [403, { error: { message: 'Forbidden secret detail' } }, 403, 'FORBIDDEN'],
    [401, { error: { message: 'Invalid token' } }, 401, 'UNAUTHORIZED'],
    [200, { data: { attributes: { fault: 'no id' } } }, 502, 'CREATE_UNVERIFIED'],
  ]) {
    const run = damageRoute(backend({ createStatus, created }))
    const reply = await run.POST(damageRequest())
    assert.equal(reply.status, expected, code)
    const text = JSON.stringify(await reply.json())
    assert.equal(text.includes('secret detail'), false)
    assert.equal(text.includes('Invalid'), false)
  }
})

test('damage POST stops before fault-records when the upload fails or returns too few ids', async () => {
  for (const options of [{ uploadStatus: 500 }, { uploadIds: [{ id: 100 }] }, { uploadIds: [{ id: 100 }, { nope: 1 }] }]) {
    const run = damageRoute(backend(options))
    const response = await run.POST(damageRequest())
    assert.equal(response.status, 502)
    assert.equal((await response.json()).code, 'UPLOAD_FAILED')
    assert.deepEqual(paths(run), ['/users/me', DETAIL_PATH, '/upload'])
  }
})

test('DamageReport form skips native validation and a duplicate leaves one alert with the submit locked', () => {
  const file = appPath('profilim/randevular/DamageReport.tsx')
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  const out = {}
  new Function('exports', 'require', code)(out, k => {
    // Class-name helpers only; the real module pulls the business-selection store.
    if (k === '@/lib/mobil') return { field: '', token: () => '', mobileButton: '' }
    return k.startsWith('@/') ? load(srcPath('src/' + k.slice(2) + '.ts')) : require(k)
  })
  const React = require('react')
  const html = require('react-dom/server').renderToString(
    React.createElement(out.default, {
      appointment: {
        id: 5,
        status: 'Tamamlandı',
        noShowMarked: false,
        completedDate: completedAgo(HOUR),
        updatedAt: completedAgo(HOUR),
      },
      userId: 71,
      busy: false,
      notify() {},
    }),
  )
  // Chrome blocks the submit on minlength before React sees it; the card validates in code like the app.
  assert.match(html, /<form[^>]*\snovalidate=""[^>]*>/i)
  assert.match(html, /<textarea[^>]*\sminlength="50"/i)
  assert.doesNotMatch(html, /<form[^>]*\sdisabled/)
  // Duplicate: the notice replaces the generic failure (single role=alert) and the card stays locked.
  assert.match(source, /if \(code === 'DUPLICATE'\) \{[^}]*setDuplicate\(true\)[^}]*setFeedback\(null\)[^}]*return[^}]*\}/)
  assert.match(source, /const locked = busy \|\| sending \|\| duplicate/)
  assert.match(source, /<fieldset disabled=\{locked\}/)
  assert.match(source, /<button type="submit" className=\{btn\} disabled=\{locked\}>/)
})

test('damageReportStatus mirrors the app: local pending at once, server row wins, resolved, dispute, expiry', () => {
  const { damageReportStatus, DAMAGE_RESPONSE_WINDOW_MS } = lib()
  const now = Date.parse('2026-12-22T09:00:00Z')
  const reportedAt = iso(now - 2 * HOUR)
  // Nothing reported on either side: no status card, the 48h form decides.
  assert.equal(damageReportStatus({}, null, now), null)
  // Just confirmed on this device (markDamageReportSubmitted): pending immediately, deadline from the note.
  const local = damageReportStatus({}, { reportedAt, responseDeadline: iso(now + 6 * 24 * HOUR) }, now)
  assert.equal(local.status, 'pending')
  assert.equal(local.label, 'Servis yanıtı bekleniyor')
  assert.equal(local.remainingLabel, '6 gün kaldı')
  assert.equal(local.isResolved, false)
  // Server row (appointments GET aliases) takes precedence over the local note, for every field.
  const server = damageReportStatus(
    { damageReportedAt: reportedAt, damageReportResponseDeadline: iso(now + 3 * HOUR), damageReportStatus: 'pending' },
    { reportedAt, responseDeadline: iso(now + 6 * 24 * HOUR) },
    now,
  )
  assert.equal(server.remainingLabel, '3 saat kaldı')
  assert.equal(server.responseDeadline, iso(now + 3 * HOUR))
  const resolved = damageReportStatus(
    { damageReportedAt: reportedAt, damageReportResponseDeadline: iso(now + HOUR), damageReportStatus: 'resolved' },
    { reportedAt, responseDeadline: iso(now + 6 * 24 * HOUR) },
    now,
  )
  assert.equal(resolved.isResolved, true)
  assert.equal(resolved.label, 'Sonuçlandı')
  // Rejected by the shop → platform review (AppointmentDetailModals 116-117).
  for (const status of ['rejected', 'red', 'REDDEDILDI', 'dispute', 'Disputed']) {
    const disputed = damageReportStatus({ damageReportedAt: reportedAt, damageReportStatus: status }, null, now)
    assert.equal(disputed.isDisputed, true)
    assert.equal(disputed.label, 'İtiraz incelemede')
    assert.equal(disputed.isResolved, false)
  }
  // Past the response deadline without a decision → expired, like the "Yanıt Süresi Doldu" action.
  const expired = damageReportStatus(
    { damageReportedAt: iso(now - 8 * 24 * HOUR), damageReportResponseDeadline: iso(now - HOUR), damageReportStatus: 'pending' },
    null,
    now,
  )
  assert.equal(expired.isExpired, true)
  assert.equal(expired.remainingMs, 0)
  assert.equal(expired.label, 'Yanıt süresi doldu')
  // No explicit deadline on the row → reportedAt + 7 days (carwashStatusHelpers 110-112); unknown words stay pending.
  const fallback = damageReportStatus({ damageReportedAt: reportedAt, damageReportStatus: null }, null, now)
  assert.equal(fallback.responseDeadline, iso(now - 2 * HOUR + DAMAGE_RESPONSE_WINDOW_MS))
  assert.equal(fallback.status, 'pending')
  // Empty strings and unparsable timestamps are treated like the app: unknown, not a crash.
  assert.equal(damageReportStatus({ damageReportedAt: '', damageReportStatus: 'resolved' }, null, now), null)
  const broken = damageReportStatus({ damageReportedAt: 'yes', damageReportResponseDeadline: 'no' }, null, now)
  assert.equal(broken.isExpired, true)
  assert.equal(broken.responseDeadline, iso(now))
})

test('DamageReport card shows server status over a stale local note and the list passes the server fields', () => {
  const file = appPath('profilim/randevular/DamageReport.tsx')
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
  const out = {}
  new Function('exports', 'require', code)(out, k => {
    if (k === '@/lib/mobil') return { field: '', token: () => '', mobileButton: '' }
    return k.startsWith('@/') ? load(srcPath('src/' + k.slice(2) + '.ts')) : require(k)
  })
  const React = require('react')
  const render = (extra, note) => {
    global.localStorage = note ? memory() : undefined
    if (note) global.localStorage.setItem('th_damage_reports', JSON.stringify({ 71: { 5: note } }))
    try {
      return require('react-dom/server').renderToString(
        React.createElement(out.default, {
          appointment: {
            id: 5,
            status: 'Tamamlandı',
            noShowMarked: false,
            completedDate: completedAgo(HOUR),
            updatedAt: completedAgo(HOUR),
            ...extra,
          },
          userId: 71,
          busy: false,
          notify() {},
        }),
      )
    } finally {
      delete global.localStorage
    }
  }
  const stale = { reportedAt: completedAgo(HOUR), responseDeadline: completedAgo(-7 * 24 * HOUR) }
  // Server says resolved, the device still holds "pending": the row wins and no second form is offered.
  const resolved = render({ damageReportedAt: completedAgo(HOUR), damageReportStatus: 'resolved' }, stale)
  assert.match(resolved, /Hasar bildirimi alındı · (<!-- -->)?Sonuçlandı/)
  assert.doesNotMatch(resolved, /Servis yanıtı bekleniyor/)
  assert.doesNotMatch(resolved, /<form/)
  // Server pending with a shorter deadline than the local note: deadline and label come from the row.
  const pending = render({ damageReportedAt: completedAgo(HOUR), damageReportResponseDeadline: completedAgo(-3 * HOUR), damageReportStatus: 'pending' }, stale)
  assert.match(pending, /Hasar bildirimi alındı · (<!-- -->)?Servis yanıtı bekleniyor/)
  assert.match(pending, /3 saat kaldı/)
  // Dispute and expiry labels, straight from the row.
  assert.match(render({ damageReportedAt: completedAgo(HOUR), damageReportStatus: 'rejected' }, null), /· (<!-- -->)?İtiraz incelemede/)
  assert.match(
    render({ damageReportedAt: completedAgo(8 * 24 * HOUR), damageReportResponseDeadline: completedAgo(HOUR) }, null),
    /· (<!-- -->)?Yanıt süresi doldu/,
  )
  // Only the local note (report just sent, row not reloaded yet): pending at once.
  assert.match(render({}, stale), /Hasar bildirimi alındı · (<!-- -->)?Servis yanıtı bekleniyor/)
  // A different account has no note for this appointment: the 48h form is back, nothing leaks across accounts.
  // Mobile AppointmentDetailModals.tsx 4195: "Araçta Hasar Bildir".
  assert.match(render({}, null), /Araçta Hasar Bildir/)
  assert.doesNotMatch(render({}, null), /Hasar bildirimi alındı/)
  // The list hands the three GET fields to the card.
  const list = fs.readFileSync(appPath('profilim/randevular/AppointmentList.tsx'), 'utf8').replace(/\r\n/g, '\n')
  assert.match(list, /damageReportedAt\?: string\|null; damageReportResponseDeadline\?: string\|null; damageReportStatus\?: string\|null/)
  assert.match(
    list,
    /damageReportedAt: a\.damageReportedAt, damageReportResponseDeadline: a\.damageReportResponseDeadline, damageReportStatus: a\.damageReportStatus \}\}/,
  )
  // While unresolved the list swaps Yeniden Al for a functional İnceleme button; resolved gives Yeniden Al back.
  assert.match(list, /if \(damage && !damage\.isResolved\) return <DamageReview/)
  // Phone parity: the link is a card button too (DUGME, its Ion refresh icon below lg); the href and the word are unchanged.
  assert.match(list, /return <Link[^\n]*href=\{'\/randevu\?serviceId=' \+ a\.serviceId[^\n]*\n[^\n]*\n\s+\{pastView \? <IonRefresh[^\n]*Yeniden Al\n/)
  const review = list.slice(list.indexOf('function DamageReview('), list.indexOf('const terminal ='))
  // Phone parity: the same toggle as a card button (DUGME, blue tone) with its Ion shield icon below lg.
  assert.match(review, /<button type="button" className=\{\(plain \? btn \+ plainLg : btn\) \+ DUGME \+ RENK\.mavi\} aria-expanded=\{open\} onClick=\{\(\) => setOpen\(value => !value\)\}>/)
  assert.match(review, /Kalan süre: \$\{status\.remainingLabel\}/)
  assert.match(review, /status\.isDisputed \? 'İtiraz İncelemede' : expired \? 'Yanıt Süresi Doldu' : 'İnceleme Süreci'/)
  assert.match(review, /Servisin maksimum yanıt süresi doldu\./)
  // The report confirmed in this session reaches the list at once (even if storage is unavailable),
  // the stored notes are read per account, and the action is gated like the mobile damageReportForActions.
  assert.match(list, /onSubmitted=\{note => \{[\s\S]*?setLocalDamage\(next\)[\s\S]*?void refreshDamage\(next\)[\s\S]*?void reload\(\)/)
  assert.match(list, /const notes = account \? readDamageNotes\([^)]*localStorage[^)]*, account\.id\) : \{\}\s*setLocalDamage\(notes\)\s*void refreshDamage\(notes\)/)
  assert.match(list, /localDamage\[a\.id\],\s*now,/)
  // Live status refresh: owner-only GET with the session token, applied to both consumers, account guarded.
  assert.match(list, /fetch\('\/api\/user\/appointments\/damage\?id=' \+ note\.recordId, \{\s*headers: \{ Authorization: 'Bearer ' \+ jwt \}/)
  assert.match(list, /if \(!response\.ok \|\| result\?\.success !== true \|\| \(status !== 'pending' && status !== 'resolved'\)\) return/)
  // Account/generation guard: dropped before fetch, after the body and before the state write.
  assert.match(list, /const startedAccount = signedInAccount\(\)\s*damageAccount\.current = startedAccount\s*const stale = \(\) => damageGen\.current !== generation \|\| signedInAccount\(\) !== startedAccount/)
  assert.equal((list.match(/if \(stale\(\)\) return/g) || []).length, 3)
  assert.doesNotMatch(list, /if \(damageGen\.current !== generation\) return/)
  assert.match(list, /damageGen\.current\+\+\s*setRecordStatus\(\{\}\)/)
  assert.match(list, /window\.addEventListener\('focus', onFocus\)/)
  assert.match(list, /recordStatus=\{recordStatus\[a\.id\] \?\? null\}/)
  assert.match(list, /damageStatusFields\([\s\S]*?localDamage\[a\.id\],\s*recordStatus\[a\.id\],/)
  assert.match(source, /recordId: Number\(result\.data\.id\)/)
  assert.match(list, /!\(a\.freeRebookUsed === true && typeof replaced === 'number'\)/)
  // DamageReport always reports the confirmed note upward, regardless of the storage result.
  assert.match(source, /setSubmitted\(markDamageReported\(storage\(\), userId, appointment\.id, saved\) \?\? saved\)\n\s+onSubmitted\?\.\(saved\)/)
})

test('damageRecordStatus and damageStatusFields read the real fault-record shape and keep legacy notes', () => {
  const { damageRecordStatus, damageStatusFields, markDamageReported, readDamageNotes } = lib()
  const info = JSON.stringify({ type: 'arac_hasar', reported_via: 'hasar_bildirim_web_v1' })
  // fault-record.js findOne → transformResponse → {data:{id,attributes:{...}}}; only the status comes out.
  const nested = damageRecordStatus({
    id: 501,
    attributes: { fault: 'özel metin', faultinfo: info, datetime: '2026-12-21T10:00:00.000Z', is_complate: false, createdAt: '2026-12-21T10:00:00.000Z' },
  })
  assert.deepEqual(nested, { id: 501, reportedAt: '2026-12-21T10:00:00.000Z', status: 'pending' })
  assert.equal(JSON.stringify(nested).includes('özel metin'), false)
  const flat = damageRecordStatus({ id: 502, faultinfo: info, datetime: '2026-12-21T10:00:00.000Z', is_complate: true })
  assert.deepEqual(flat, { id: 502, reportedAt: '2026-12-21T10:00:00.000Z', status: 'resolved' })
  assert.equal(damageRecordStatus({ id: 503, faultinfo: info, createdAt: '2026-12-21T09:00:00.000Z' }).reportedAt, '2026-12-21T09:00:00.000Z')
  // Not a damage record, unparseable date, bad id, or nothing: no status (never a false "resolved").
  assert.equal(damageRecordStatus({ id: 504, faultinfo: 'genel arıza', is_complate: true }), null)
  assert.equal(damageRecordStatus({ id: 505, faultinfo: info, is_complate: true }), null)
  assert.equal(damageRecordStatus({ id: 'x', faultinfo: info, datetime: '2026-12-21T10:00:00.000Z' }), null)
  assert.equal(damageRecordStatus(null), null)
  // Field merge: row aliases, then refreshed record, then the local note's deadline.
  const note = { reportedAt: '2026-12-21T10:00:00.000Z', responseDeadline: '2026-12-28T10:00:00.000Z' }
  assert.deepEqual(damageStatusFields({}, note, nested), {
    damageReportedAt: '2026-12-21T10:00:00.000Z',
    damageReportResponseDeadline: '2026-12-28T10:00:00.000Z',
    damageReportStatus: 'pending',
  })
  assert.equal(damageStatusFields({ damageReportStatus: 'resolved' }, note, nested).damageReportStatus, 'resolved')
  assert.equal(damageStatusFields({}, note, null).damageReportStatus, null)
  // The created record id is persisted with the timestamps, account + appointment scoped; legacy notes
  // without it are read unchanged and junk ids are dropped.
  const storage = memory()
  assert.deepEqual(markDamageReported(storage, 71, 5, { ...note, recordId: 501 }), { ...note, recordId: 501 })
  assert.deepEqual(readDamageNotes(storage, 71)[5], { ...note, recordId: 501 })
  assert.deepEqual(readDamageNotes(storage, 72), {})
  storage.setItem('th_damage_reports', JSON.stringify({ 71: { 5: note, 6: { ...note, recordId: 0 }, 7: { ...note, recordId: 'abc' } } }))
  assert.deepEqual(readDamageNotes(storage, 71)[5], note)
  assert.equal(readDamageNotes(storage, 71)[6].recordId, undefined)
  assert.equal(readDamageNotes(storage, 71)[7].recordId, undefined)
  assert.equal(markDamageReported(storage, 71, 5, { ...note, recordId: -3 }).recordId, undefined)
})

const recordRoute = handler => {
  const mock = strapiMock(handler)
  const { GET } = load(appPath('api/user/appointments/damage/route.ts'), mock.fetch)
  return { ...mock, GET }
}
const recordRequest = (query, jwt = 'jwt-secret-XYZ') =>
  new Request('https://example.org/api/user/appointments/damage' + (query == null ? '' : '?' + query), {
    headers: jwt ? { authorization: 'Bearer ' + jwt } : {},
  })
const RECORD = {
  data: {
    id: 501,
    attributes: {
      fault: 'Sol ön çamurlukta çizik',
      faultinfo: JSON.stringify({ type: 'arac_hasar', business_name: 'Motor Merkezi', requested_amount: 1500 }),
      datetime: '2026-12-21T10:00:00.000Z',
      is_complate: false,
      createdAt: '2026-12-21T10:00:00.000Z',
    },
  },
}

test('damage GET refreshes a record through the owner-only fault-record read with the user JWT only', async () => {
  for (const nested of [true, false]) {
    const body = nested ? RECORD : { data: { id: 501, ...RECORD.data.attributes } }
    const { GET, calls } = recordRoute(call => (call.path === '/fault-records/501' ? [body, 200] : [{}, 500]))
    const response = await GET(recordRequest('id=501'))
    assert.equal(response.status, 200)
    assert.deepEqual(paths({ calls }), ['/fault-records/501'])
    assert.equal(calls[0].method, 'GET')
    assert.equal(calls[0].auth, 'Bearer jwt-secret-XYZ')
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const { data } = await response.json()
    // Minimal answer: id, timestamp, status word; never the fault text, payload or any other field.
    assert.deepEqual(Object.keys(data).sort(), ['id', 'reportedAt', 'status'])
    assert.deepEqual(data, { id: 501, reportedAt: '2026-12-21T10:00:00.000Z', status: 'pending' })
    const text = JSON.stringify(data)
    for (const secret of ['çizik', 'Motor Merkezi', '1500', 'fault', 'attributes']) assert.equal(text.includes(secret), false)
  }
  const done = recordRoute(() => [{ data: { id: 501, attributes: { ...RECORD.data.attributes, is_complate: true } } }, 200])
  assert.equal((await (await done.GET(recordRequest('id=501'))).json()).data.status, 'resolved')
})

test('damage GET refuses missing JWT and bad ids before Strapi, and never resolves on failure', async () => {
  // No JWT: 401 without any backend call.
  const anon = recordRoute(() => [{}, 200])
  assert.equal((await anon.GET(recordRequest('id=501', null))).status, 401)
  assert.equal(anon.calls.length, 0)
  // id must be a positive integer string; nothing else reaches the backend.
  for (const query of [null, 'id=', 'id=abc', 'id=0', 'id=-5', 'id=1.5', 'id=1e3', 'id=' + '1'.repeat(16), 'id=501abc']) {
    const bad = recordRoute(() => [{}, 200])
    const response = await bad.GET(recordRequest(query))
    assert.equal(response.status, 400, String(query))
    assert.equal((await response.json()).code, 'INVALID_RECORD')
    assert.equal(bad.calls.length, 0, String(query))
  }
  // Backend 404 (someone else's record or deleted): NOT_FOUND, never a status.
  const missing = recordRoute(() => [{ error: { message: 'Kayıt bulunamadı.' } }, 404])
  assert.equal((await missing.GET(recordRequest('id=501'))).status, 404)
  assert.equal(missing.calls.length, 1)
  // 401/403 → session; 5xx/network → 502. In every failure the answer carries no status at all.
  for (const [status, expected, code] of [[403, 401, 'UNAUTHORIZED'], [401, 401, 'UNAUTHORIZED'], [500, 502, 'RECORD_UNAVAILABLE'], [503, 502, 'RECORD_UNAVAILABLE']]) {
    const failing = recordRoute(() => [{}, status])
    const response = await failing.GET(recordRequest('id=501'))
    assert.equal(response.status, expected)
    const payload = await response.json()
    assert.equal(payload.code, code)
    assert.equal(payload.success, false)
    assert.equal('data' in payload, false)
  }
  const crashed = recordRoute(() => { throw Error('ECONNRESET') })
  assert.equal((await crashed.GET(recordRequest('id=501'))).status, 502)
  // A generic fault record, a mismatched id or an unparsable date is "not found", not "pending"/"resolved".
  for (const body of [
    { data: { id: 501, attributes: { ...RECORD.data.attributes, faultinfo: 'genel arıza', is_complate: true } } },
    { data: { id: 502, attributes: RECORD.data.attributes } },
    { data: { id: 501, attributes: { ...RECORD.data.attributes, datetime: '', createdAt: '' } } },
    { data: null },
  ]) {
    const wrong = recordRoute(() => [body, 200])
    const response = await wrong.GET(recordRequest('id=501'))
    assert.equal(response.status, 404)
    assert.equal('data' in (await response.json()), false)
  }
})

test('damage submission and status refresh are owned by one account+generation (A->B->A, logout, unmount)', () => {
  const source = fs.readFileSync(appPath('profilim/randevular/DamageReport.tsx'), 'utf8').replace(/\r\n/g, '\n')
  const list = fs.readFileSync(appPath('profilim/randevular/AppointmentList.tsx'), 'utf8').replace(/\r\n/g, '\n')
  // DamageReport: generation bumped on scope change during render (before effects), on reset, on unmount and
  // on session events; the submit captures it with the token and re-checks after every await.
  assert.match(source, /const generation = useRef\(0\)\s*const scopeKey = userId \+ '\/' \+ appointment\.id\s*const scopeRef = useRef\(scopeKey\)\s*const userIdRef = useRef\(userId\)\s*userIdRef\.current = userId\s*if \(scopeRef\.current !== scopeKey\) \{\s*scopeRef\.current = scopeKey\s*generation\.current\+\+\s*\}/)
  assert.match(source, /const isAuthEvent = \(event: StorageEvent\) => !event\.key \|\| event\.key === 'th_user'/)
  // Only an account change invalidates: th-auth when th_user.id differs from the card's user, storage only
  // for th_user/clear. Preference writes and a same-account token refresh keep the in-flight request.
  assert.match(source, /const abandon = \(\) => \{ if \(signedInAccount\(\) !== String\(userIdRef\.current\)\) owned\.current\+\+ \}\s*const onStorage = \(event: StorageEvent\) => \{ if \(isAuthEvent\(event\)\) abandon\(\) \}/)
  assert.match(source, /window\.addEventListener\('th-auth', abandon\)\s*window\.addEventListener\('storage', onStorage\)\s*return \(\) => \{\s*owned\.current\+\+\s*window\.removeEventListener\('th-auth', abandon\)\s*window\.removeEventListener\('storage', onStorage\)/)
  assert.doesNotMatch(source, /addEventListener\('storage', abandon\)/)
  assert.match(source, /useEffect\(\(\) => \{\s*generation\.current\+\+\s*setSubmitted\(null\)/)
  const submit = source.slice(source.indexOf('async function submit('), source.indexOf('const clock ='))
  assert.match(submit, /const started = generation\.current\s*(?:\/\/[^\n]*\n\s*)*const startedAccount = signedInAccount\(\)\s*const stale = \(\) => generation\.current !== started \|\| signedInAccount\(\) !== startedAccount/)
  // The raw token is not part of the ownership: a same-account token refresh must not drop the answer
  // nor leave the form locked (the finally below still runs because the generation is unchanged).
  assert.doesNotMatch(submit, /token\(\) !== jwt/)
  // after location, after fetch, after json, in catch: stale answers never reach state, storage, notify or the list
  assert.match(submit, /const location = await currentLocation\(\)\s*if \(stale\(\)\) return/)
  assert.match(submit, /signal: AbortSignal\.timeout\(90000\),\s*\}\)\s*if \(stale\(\)\) return\s*const result = \(await response\.json/)
  assert.match(submit, /\}\s*if \(stale\(\)\) return\s*if \(!response\.ok/)
  assert.match(submit, /\} catch \(error\) \{\s*if \(stale\(\)\) return\s*const code/)
  assert.match(submit, /finally \{\s*if \(generation\.current === started\) setSending\(false\)/)
  // The last stale check precedes every side effect: storage write, onSubmitted and notify.
  // Last guard on the success path: the one right before the response check (the catch guard comes later).
  const lastGuard = submit.lastIndexOf('if (stale()) return', submit.indexOf('if (!response.ok'))
  for (const effect of ['markDamageReported(storage()', 'onSubmitted?.(saved)', "notify(\n        'Hasar bildiriminiz"])
    assert.ok(submit.indexOf(effect) > lastGuard, effect + ' after the last stale check')
  // Legitimate success path is unchanged.
  assert.match(submit, /setSubmitted\(markDamageReported\(storage\(\), userId, appointment\.id, saved\) \?\? saved\)\s*onSubmitted\?\.\(saved\)/)
  // AppointmentList: session events drop pending refreshes synchronously; onSubmitted re-checks before reload.
  assert.match(list, /const signedInAccount = \(\) => \{[\s\S]{0,200}?String\(id\)/)
  assert.match(list, /const abandon = \(\) => \{\s*const currentAccount = signedInAccount\(\)\s*if \(currentAccount === damageAccount\.current\) return\s*damageAccount\.current = currentAccount\s*owned\.current\+\+; setRecordStatus\(\{\}\)\s*\}\s*const onStorage = \(event: StorageEvent\) => \{ if \(!event\.key \|\| event\.key === 'th_user'\) abandon\(\) \}\s*window\.addEventListener\('th-auth', abandon\)\s*window\.addEventListener\('storage', onStorage\)/)
  assert.doesNotMatch(list, /addEventListener\('storage', abandon\)/)
  assert.doesNotMatch(list, /token\(\) !== jwt/)
  assert.match(list, /onSubmitted=\{note => \{[\s\S]*?setLocalDamage\(next\)\s*const started = damageGen\.current\s*void refreshDamage\(next\)\s*if \(damageGen\.current !== started\) return\s*void reload\(\)/)
  // Neither file carries mojibake; Turkish labels are intact UTF-8.
  for (const [name, text] of [['DamageReport', source], ['AppointmentList', list]]) {
    assert.doesNotMatch(text, /Ã.|Ä°|ÅŸ|Ã¼|ÄŸ/, name + ' mojibake')
  }
  assert.match(list, /Kalan süre: \$\{status\.remainingLabel\}/)
  assert.match(source, /Kalan süre: \{clock\}/)
})
