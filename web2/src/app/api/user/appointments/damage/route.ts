import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import {
  DUPLICATE_DAMAGE_MESSAGE,
  DAMAGE_RESPONSE_WINDOW_MS,
  DAMAGE_RECORD_ID,
  damageBodyAllowed,
  damagePayload,
  damageRecordOf,
  damageRecordStatus,
  damageWindow,
  validateDamageReport,
} from '@/lib/damageReport'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const HEADERS = { 'Cache-Control': 'private, no-store' }

// Every closed-window answer, in the wording the app card uses.
const CLOSED: Record<string, readonly [string, string]> = {
  not_completed: ['Hasar bildirimi yalnız tamamlanan randevular için yapılabilir.', 'NOT_COMPLETED'],
  future_completion: [
    'Randevu tamamlanma tarihi doğrulanamadı. Lütfen randevu kartını yenileyip tekrar deneyin.',
    'INVALID_COMPLETION',
  ],
  transferred: ['Bu randevu yeni bir randevuya aktarıldı; hasar bildirimi yapılamaz.', 'TRANSFERRED'],
  expired: [
    'Mesafeli Hizmet Sözleşmesi m.4.2 gereği hasar bildirimi, hizmet tamamlandıktan sonra 48 saat içinde yapılmalıdır.',
    'EXPIRED',
  ],
}

function fail(status: number, error: string, code: string) {
  return NextResponse.json({ success: false, error, code }, { status, headers: HEADERS })
}

// Only the customer's own token ever leaves this process; no service token is involved.
function strapi(
  path: string,
  jwt: string,
  init: { method?: string; body?: BodyInit; headers?: Record<string, string>; timeout: number },
) {
  return fetch(STRAPI_API + path, {
    method: init.method || 'GET',
    headers: { Authorization: `Bearer ${jwt}`, ...(init.headers || {}) },
    body: init.body,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(init.timeout),
  })
}

// Strapi v4 wraps rows as {data:{id,attributes}}, v5 returns flat rows.
function unwrap(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null
  const outer = value as Record<string, unknown>
  const inner: Record<string, unknown> =
    outer.data && typeof outer.data === 'object' ? (outer.data as Record<string, unknown>) : outer
  const attributes =
    inner.attributes && typeof inner.attributes === 'object'
      ? (inner.attributes as Record<string, unknown>)
      : null
  return attributes ? { ...attributes, id: inner.id } : inner
}

function unauthorized(status: number) {
  return status === 401 || status === 403
}

// Only the duplicate decision reads the backend text; customers always get a localized message.
function isDuplicate(payload: unknown): boolean {
  const message = (payload as { error?: { message?: unknown } } | null)?.error?.message
  return typeof message === 'string' && message.includes('zaten oluşturulmuş')
}

// GET /api/user/appointments/damage?id=<fault-record id> — status refresh for a report created here.
// The appointments find/findOne populate nothing damage related, so the only live source is the record
// itself. fault-record.js findOne is owner-only (where users_permissions_user = ctx.state.user) and the
// customer's own JWT is the only credential sent; the answer carries timestamps and one status word.
export async function GET(request: NextRequest) {
  try {
    const limited = await rateLimit(request, 'public')
    if (limited) return limited
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail(401, 'Giriş yapın.', 'UNAUTHORIZED')
    const id = (new URL(request.url).searchParams.get('id') || '').trim()
    if (!DAMAGE_RECORD_ID.test(id)) return fail(400, 'Geçersiz hasar kaydı.', 'INVALID_RECORD')

    const response = await strapi(`/fault-records/${id}`, jwt, { timeout: 6000 }).catch(() => null)
    if (!response) return fail(502, 'Hasar kaydı okunamadı.', 'RECORD_UNAVAILABLE')
    if (!response.ok)
      return response.status === 404
        ? fail(404, 'Hasar kaydı bulunamadı.', 'NOT_FOUND')
        : unauthorized(response.status)
          ? fail(401, 'Oturum doğrulanamadı. Lütfen yeniden giriş yapın.', 'UNAUTHORIZED')
          : fail(502, 'Hasar kaydı okunamadı.', 'RECORD_UNAVAILABLE')
    const status = damageRecordStatus(unwrap(await response.json().catch(() => null)))
    if (!status || status.id !== Number(id))
      return fail(404, 'Hasar kaydı bulunamadı.', 'NOT_FOUND')
    return NextResponse.json(
      { success: true, data: { id: status.id, reportedAt: status.reportedAt, status: status.status } },
      { headers: HEADERS },
    )
  } catch {
    return fail(500, 'Sunucu hatası', 'SERVER')
  }
}

// POST /api/user/appointments/damage — multipart: files (2–10 images), appointmentId, description,
// optional requestedAmount, latitude, longitude. Mirrors HasarBildirimModal: validate, upload, create.
export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, 'write')
    if (limited) return limited
    const jwt = getJwtFromRequest(request)
    if (!jwt) return fail(401, 'Giriş yapın.', 'UNAUTHORIZED')
    // Refuse an oversized body before parsing it; the exact total is checked again per field.
    if (!damageBodyAllowed(request.headers.get('content-length')))
      return fail(
        413,
        'Fotoğrafların toplam boyutu en fazla 20 MB olabilir.',
        'PHOTOS_TOTAL_TOO_LARGE',
      )

    let form: FormData | null = null
    try {
      form = await request.formData()
    } catch {
      form = null
    }
    if (!form) return fail(400, 'Form okunamadı.', 'BAD_FORM')
    const photos = form.getAll('files').filter(
      (entry): entry is File =>
        typeof entry === 'object' && entry !== null && typeof entry.arrayBuffer === 'function',
    )
    const checked = validateDamageReport({
      appointmentId: form.get('appointmentId'),
      description: form.get('description'),
      photos: photos.map(photo => ({ type: photo.type, size: photo.size })),
      requestedAmount: form.get('requestedAmount'),
      latitude: form.get('latitude'),
      longitude: form.get('longitude'),
    })
    if (!checked.ok) return fail(400, checked.message, checked.code)
    const { appointmentId, description, requestedAmount, latitude, longitude } = checked.value

    // Eligibility and ownership are verified with the customer's token before anything is uploaded.
    const meResponse = await strapi('/users/me', jwt, { timeout: 4000 })
    if (!meResponse.ok)
      return unauthorized(meResponse.status)
        ? fail(401, 'Oturum doğrulanamadı. Lütfen yeniden giriş yapın.', 'UNAUTHORIZED')
        : fail(502, 'Kullanıcı bilgisi alınamadı.', 'USER_UNAVAILABLE')
    const userId = Number(unwrap(await meResponse.json().catch(() => null))?.id)
    if (!Number.isInteger(userId) || userId <= 0)
      return fail(502, 'Kullanıcı bilgisi alınamadı.', 'USER_UNAVAILABLE')

    // findOne (appointment.js:615) populates user, service and replacedByAppointment, but may return a
    // business-owned row, so the owner id is compared explicitly; fault_records is a best-effort precheck.
    const detailResponse = await strapi(
      `/appointments/${appointmentId}?populate[fault_records][fields][0]=faultinfo`,
      jwt,
      { timeout: 6000 },
    )
    if (!detailResponse.ok)
      return detailResponse.status === 404
        ? fail(404, 'Randevu bulunamadı.', 'NOT_FOUND')
        : unauthorized(detailResponse.status)
          ? fail(401, 'Oturum doğrulanamadı. Lütfen yeniden giriş yapın.', 'UNAUTHORIZED')
          : fail(502, 'Randevu bilgisi alınamadı.', 'APPOINTMENT_UNAVAILABLE')
    const detail = unwrap(await detailResponse.json().catch(() => null))
    if (!detail || Number(detail.id) !== appointmentId)
      return fail(404, 'Randevu bulunamadı.', 'NOT_FOUND')
    const ownerId = typeof detail.user === 'number' ? detail.user : Number(unwrap(detail.user)?.id)
    if (ownerId !== userId)
      return fail(403, 'Hasar bildirimi yalnız kendi randevunuz için yapılabilir.', 'FORBIDDEN')

    // Completion and transfer are judged on the verified detail row.
    const window = damageWindow(detail, Date.now())
    if (!window.open) return fail(409, ...CLOSED[window.reason])
    // Best effort when the backend honours the populate; the controller rejects duplicates regardless.
    if (damageRecordOf(detail)) return fail(409, DUPLICATE_DAMAGE_MESSAGE, 'DUPLICATE')
    const service = unwrap(detail.service)
    const serviceIsInsured = detail.service_is_insured_snapshot === true || service?.is_insured === true
    const businessName = String(service?.name || '')

    // Step 1 of the app flow: POST /upload with the same field name, using the customer's token.
    const upload = new FormData()
    photos.forEach((photo, index) =>
      upload.append(
        'files',
        photo,
        photo.name && photo.name !== 'blob' ? photo.name : `hasar_${appointmentId}_${index + 1}.jpg`,
      ),
    )
    const uploadResponse = await strapi('/upload', jwt, { method: 'POST', body: upload, timeout: 60000 })
    const uploaded = uploadResponse.ok ? await uploadResponse.json().catch(() => null) : null
    const mediaIds = Array.isArray(uploaded)
      ? uploaded.map(file => Number((file as { id?: unknown } | null)?.id))
      : []
    if (
      !uploadResponse.ok ||
      mediaIds.length !== photos.length ||
      mediaIds.some(id => !Number.isInteger(id) || id <= 0)
    )
      return fail(
        502,
        'Fotoğraflar yüklenemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.',
        'UPLOAD_FAILED',
      )

    // Step 2: fault-record with the app payload (is_complate false, datetime = now, appointments [id]).
    const reportedAt = new Date().toISOString()
    const createResponse = await strapi('/fault-records', jwt, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        damagePayload({
          appointmentId,
          description,
          requestedAmount,
          latitude,
          longitude,
          mediaIds,
          reportedAt,
          serviceIsInsured,
          businessName,
        }),
      ),
      timeout: 15000,
    })
    const created = await createResponse.json().catch(() => null)
    if (!createResponse.ok) {
      if (createResponse.status === 400 && isDuplicate(created))
        return fail(409, DUPLICATE_DAMAGE_MESSAGE, 'DUPLICATE')
      if (createResponse.status === 403)
        return fail(403, 'Hasar bildirimi kaydedilemedi.', 'FORBIDDEN')
      if (unauthorized(createResponse.status))
        return fail(401, 'Oturum doğrulanamadı. Lütfen yeniden giriş yapın.', 'UNAUTHORIZED')
      return fail(
        502,
        'Hasar bildirimi gönderilemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.',
        'CREATE_FAILED',
      )
    }
    const recordId = Number(unwrap(created)?.id)
    if (!Number.isInteger(recordId) || recordId <= 0)
      return fail(
        502,
        'Hasar bildirimi doğrulanamadı. Lütfen randevu kartını kontrol edin.',
        'CREATE_UNVERIFIED',
      )
    const responseDeadline = new Date(Date.parse(reportedAt) + DAMAGE_RESPONSE_WINDOW_MS).toISOString()
    return NextResponse.json(
      {
        success: true,
        data: { id: recordId, appointmentId, reportedAt, responseDeadline, mediaCount: mediaIds.length },
      },
      { status: 201, headers: HEADERS },
    )
  } catch {
    return fail(500, 'Sunucu hatası', 'SERVER')
  }
}
