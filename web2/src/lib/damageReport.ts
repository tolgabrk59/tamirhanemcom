// Vehicle damage report rules, mirroring the Expo client:
// frontend/components/legal/HasarBildirimModal.tsx (limits, upload, payload) and
// frontend/components/appointments/AppointmentDetailModals.tsx 3249-3293 / 4166-4169 (eligibility).
// Pure helpers only so the API route and the profile card share one rule set.
export const DAMAGE_MIN_PHOTOS = 2
export const DAMAGE_MAX_PHOTOS = 10
export const DAMAGE_MIN_DESCRIPTION = 50
// Web-only guards (the app has no upper bound); Strapi `text` and `/upload` accept far more.
export const DAMAGE_MAX_DESCRIPTION = 2000
// Strapi config/middlewares.js caps the aggregate multipart upload at 20 MiB.
export const DAMAGE_MAX_TOTAL_BYTES = 20 * 1024 * 1024
// Boundary lines and part headers for up to ten files plus the text fields; applied to Content-Length only.
export const DAMAGE_MULTIPART_MARGIN = 64 * 1024
export const DAMAGE_WINDOW_MS = 48 * 60 * 60 * 1000
export const DAMAGE_RESPONSE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
export const DAMAGE_TYPE = 'arac_hasar'
// Same JSON keys as the app; only the provenance marker says the report came from the web card.
export const DAMAGE_REPORTED_VIA = 'hasar_bildirim_web_v1'
export const DAMAGE_STORAGE_KEY = 'th_damage_reports'
// Exact backend text (src/api/fault-record/controllers/fault-record.js create), reused for the 409.
export const DUPLICATE_DAMAGE_MESSAGE = 'Bu randevu için hasar bildirimi zaten oluşturulmuş.'

// AppointmentDetailModals 3249-3250: Tamamlandı, or Ödeme Bekliyor without a no-show mark.
const COMPLETED_STATUSES = ['Tamamlandı', 'Ödeme Bekliyor']
const APPOINTMENT_ID = /^[1-9]\d{0,14}$/
const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/
const NUMBER = /^-?\d{1,3}(\.\d+)?$/

export type DamageAppointment = {
  status?: unknown
  noShowMarkedAt?: unknown
  CompletedDate?: unknown
  updatedAt?: unknown
  free_rebook_used?: unknown
  replacedByAppointment?: unknown
}

export type DamageWindow =
  | { open: true; completedAt: string; deadline: number; remainingMs: number }
  | {
      open: false
      reason: 'not_completed' | 'future_completion' | 'transferred' | 'expired'
      completedAt: string | null
      deadline: number | null
    }

// The app's markDamageReportSubmitted stores only timestamps; the web mirror adds the created
// fault-record id so the status can be refreshed through GET /api/user/appointments/damage?id=.
// Notes written before that field exist without it (legacy) and stay valid.
export type DamageReportNote = { reportedAt: string; responseDeadline: string; recordId?: number }
export const DAMAGE_RECORD_ID = /^[1-9]\d{0,14}$/

// Minimal answer of the refresh route: no fault text, location, media or user data.
export type DamageRecordStatus = { id: number; reportedAt: string; status: 'resolved' | 'pending' }

// fault-record.js findOne (owner-only): transformResponse → {data:{id,attributes:{faultinfo,datetime,
// is_complate,createdAt,fault}}} (v5 flat). Only an `arac_hasar` record yields a status; anything else is
// treated as not found so a generic fault record is never exposed as a damage report.
export function damageRecordStatus(
  row: Record<string, unknown> | null | undefined,
): DamageRecordStatus | null {
  if (!row) return null
  const attributes = (row.attributes && typeof row.attributes === 'object' ? row.attributes : row) as Record<string, unknown>
  if (!isDamageRecord(attributes.faultinfo)) return null
  const id = Number(row.id)
  if (!Number.isInteger(id) || id <= 0) return null
  const reportedMs = Date.parse(String(attributes.datetime || attributes.createdAt || ''))
  if (!Number.isFinite(reportedMs)) return null
  return { id, reportedAt: new Date(reportedMs).toISOString(), status: attributes.is_complate === true ? 'resolved' : 'pending' }
}

export type DamagePhoto = { type: string; size: number }

export type DamageReportInput = {
  appointmentId: unknown
  description: unknown
  photos: DamagePhoto[]
  requestedAmount?: unknown
  latitude?: unknown
  longitude?: unknown
}

export type DamageReportValue = {
  appointmentId: number
  description: string
  requestedAmount: number | null
  latitude: number | null
  longitude: number | null
}

export type DamageValidation =
  | { ok: true; value: DamageReportValue }
  | { ok: false; message: string; code: string }

type NotesStore = Record<string, Record<string, DamageReportNote>>
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function relationId(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 ? value : null
  if (!value || typeof value !== 'object') return null
  const record = value as { id?: unknown; data?: { id?: unknown } | null }
  if (typeof record.id === 'number') return record.id
  if (record.data && typeof record.data.id === 'number') return record.data.id
  return null
}

// fault-record.js isDamageReport: structured reports carry JSON with type "arac_hasar".
export function isDamageRecord(faultinfo: unknown): boolean {
  if (typeof faultinfo !== 'string') return false
  try {
    return JSON.parse(faultinfo)?.type === DAMAGE_TYPE
  } catch {
    return faultinfo.includes(DAMAGE_TYPE)
  }
}

// Strapi v4 nests attributes, v5 returns flat rows; fault_records arrives as an array or {data: []}.
export function damageRecordOf(
  row: Record<string, unknown> | null | undefined,
): { id: number; reportedAt: string; resolved: boolean } | null {
  const raw = row?.fault_records
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { data?: unknown } | null)?.data)
      ? (raw as { data: unknown[] }).data
      : []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    const record = ((entry as { attributes?: Record<string, unknown> }).attributes ?? entry) as Record<string, unknown>
    if (!isDamageRecord(record.faultinfo)) continue
    return {
      id: Number(record.id ?? (entry as { id?: unknown }).id),
      reportedAt: String(record.datetime || ''),
      resolved: record.is_complate === true,
    }
  }
  return null
}

// AppointmentDetailModals 3250-3251 and 4166-4169: completed, not transferred
// (free_rebook_used + replacedByAppointment), and CompletedDate (else updatedAt) within 48 hours.
// A completion stamped in the future is treated as unverifiable rather than as an open window.
export function damageWindow(appointment: DamageAppointment, now = Date.now()): DamageWindow {
  const status = String(appointment.status ?? '')
  const noShow = status === 'Kullanıcı Gelmedi' || Boolean(appointment.noShowMarkedAt)
  const completed = !noShow && COMPLETED_STATUSES.includes(status)
  const base = appointment.CompletedDate || appointment.updatedAt
  const completedMs = base ? Date.parse(String(base)) : NaN
  if (!completed || !Number.isFinite(completedMs))
    return { open: false, reason: 'not_completed', completedAt: null, deadline: null }
  const completedAt = new Date(completedMs).toISOString()
  const deadline = completedMs + DAMAGE_WINDOW_MS
  if (completedMs > now) return { open: false, reason: 'future_completion', completedAt, deadline }
  const transferred =
    appointment.free_rebook_used === true && relationId(appointment.replacedByAppointment) !== null
  if (transferred) return { open: false, reason: 'transferred', completedAt, deadline }
  if (now >= deadline) return { open: false, reason: 'expired', completedAt, deadline }
  return { open: true, completedAt, deadline, remainingMs: deadline - now }
}

// Cheap precheck on the declared body size so an oversized request is refused before formData().
// Unknown or unparsable lengths fall through to the exact field-level check.
export function damageBodyAllowed(contentLength: unknown): boolean {
  if (contentLength == null || contentLength === '') return true
  const bytes = Number(String(contentLength).trim())
  if (!Number.isFinite(bytes) || bytes <= 0) return true
  return bytes <= DAMAGE_MAX_TOTAL_BYTES + DAMAGE_MULTIPART_MARGIN
}

function optionalNumber(value: unknown): number | null | 'invalid' {
  if (value == null || value === '') return null
  const text = String(value).trim()
  if (!NUMBER.test(text)) return 'invalid'
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : 'invalid'
}

export function validateDamageReport(input: DamageReportInput): DamageValidation {
  const rawId = typeof input.appointmentId === 'number' ? String(input.appointmentId) : input.appointmentId
  if (typeof rawId !== 'string' || !APPOINTMENT_ID.test(rawId))
    return { ok: false, message: 'Geçersiz randevu bilgisi.', code: 'INVALID_APPOINTMENT' }
  if (input.photos.length < DAMAGE_MIN_PHOTOS)
    return {
      ok: false,
      message: `Hasarın net göründüğü en az ${DAMAGE_MIN_PHOTOS} fotoğraf eklemelisiniz.`,
      code: 'TOO_FEW_PHOTOS',
    }
  if (input.photos.length > DAMAGE_MAX_PHOTOS)
    return {
      ok: false,
      message: `En fazla ${DAMAGE_MAX_PHOTOS} fotoğraf ekleyebilirsiniz.`,
      code: 'TOO_MANY_PHOTOS',
    }
  if (input.photos.some(photo => !photo || typeof photo.type !== 'string' || !photo.type.startsWith('image/')))
    return { ok: false, message: 'Yalnızca fotoğraf yükleyebilirsiniz.', code: 'NOT_IMAGE' }
  if (
    input.photos.some(photo => !photo || !Number.isFinite(photo.size) || photo.size <= 0)
  )
    return {
      ok: false,
      message: 'Fotoğraf boyutları okunamadı. Lütfen fotoğrafları yeniden seçin.',
      code: 'PHOTO_SIZE',
    }
  // The backend's 20 MiB aggregate cap counts the files themselves; exactly 20 MiB is still accepted.
  const totalBytes = input.photos.reduce((sum, photo) => sum + (photo?.size || 0), 0)
  if (totalBytes > DAMAGE_MAX_TOTAL_BYTES)
    return {
      ok: false,
      message: `Fotoğrafların toplam boyutu en fazla ${DAMAGE_MAX_TOTAL_BYTES / 1048576} MB olabilir.`,
      code: 'PHOTOS_TOTAL_TOO_LARGE',
    }
  if (typeof input.description !== 'string')
    return { ok: false, message: 'Hasar açıklaması gerekli.', code: 'DESCRIPTION' }
  const description = input.description.trim()
  if (description.length < DAMAGE_MIN_DESCRIPTION)
    return {
      ok: false,
      message: `Hasar açıklaması en az ${DAMAGE_MIN_DESCRIPTION} karakter olmalıdır. Şu an ${description.length} karakter girdiniz.`,
      code: 'DESCRIPTION_SHORT',
    }
  if (description.length > DAMAGE_MAX_DESCRIPTION)
    return {
      ok: false,
      message: `Hasar açıklaması en fazla ${DAMAGE_MAX_DESCRIPTION} karakter olabilir.`,
      code: 'DESCRIPTION_LONG',
    }
  let requestedAmount: number | null = null
  if (input.requestedAmount != null && String(input.requestedAmount).trim() !== '') {
    const text = String(input.requestedAmount).trim()
    if (!AMOUNT.test(text)) return { ok: false, message: 'Talep edilen tutar geçersiz.', code: 'AMOUNT' }
    requestedAmount = Number(text)
  }
  const latitude = optionalNumber(input.latitude)
  const longitude = optionalNumber(input.longitude)
  if (
    latitude === 'invalid' ||
    longitude === 'invalid' ||
    Math.abs(latitude as number) > 90 ||
    Math.abs(longitude as number) > 180
  )
    return { ok: false, message: 'Konum bilgisi geçersiz.', code: 'LOCATION' }
  return { ok: true, value: { appointmentId: Number(rawId), description, requestedAmount, latitude, longitude } }
}

// HasarBildirimModal handleSubmit: the same faultinfo keys, in the same order.
export function damageFaultInfo(input: {
  serviceIsInsured: boolean
  businessName: string
  requestedAmount: number | null
}): string {
  return JSON.stringify({
    type: DAMAGE_TYPE,
    service_is_insured_snapshot: !!input.serviceIsInsured,
    business_name: input.businessName,
    requested_amount: input.requestedAmount ?? null,
    reported_via: DAMAGE_REPORTED_VIA,
  })
}

export function damagePayload(
  input: DamageReportValue & {
    mediaIds: number[]
    reportedAt: string
    serviceIsInsured: boolean
    businessName: string
  },
) {
  return {
    data: {
      fault: input.description,
      faultinfo: damageFaultInfo(input),
      datetime: input.reportedAt,
      appointments: [input.appointmentId],
      media: input.mediaIds,
      latitude: input.latitude,
      longitude: input.longitude,
      is_complate: false,
    },
  }
}

function readStore(storage: StorageLike | undefined | null): NotesStore {
  if (!storage) return {}
  try {
    const parsed: unknown = JSON.parse(storage.getItem(DAMAGE_STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? (parsed as NotesStore) : {}
  } catch {
    return {}
  }
}

// Device-local "already reported" state, scoped to the signed-in account (no cross-account leakage).
export function readDamageNotes(
  storage: StorageLike | undefined | null,
  userId: number,
): Record<number, DamageReportNote> {
  const mine = readStore(storage)[String(userId)]
  if (!mine || typeof mine !== 'object') return {}
  const notes: Record<number, DamageReportNote> = {}
  for (const [key, value] of Object.entries(mine)) {
    if (!APPOINTMENT_ID.test(key) || !value || typeof value !== 'object') continue
    const note = value as Record<string, unknown>
    if (typeof note.reportedAt !== 'string' || typeof note.responseDeadline !== 'string') continue
    notes[Number(key)] = {
      reportedAt: note.reportedAt,
      responseDeadline: note.responseDeadline,
      ...(DAMAGE_RECORD_ID.test(String(note.recordId)) ? { recordId: Number(note.recordId) } : {}),
    }
  }
  return notes
}

// Called only after the backend confirmed the record; keeps status/timestamps, never content or tokens.
// Storage failures return null so a confirmed report is never reported as failed.
export function markDamageReported(
  storage: StorageLike | undefined | null,
  userId: number,
  appointmentId: number,
  note: DamageReportNote,
): DamageReportNote | null {
  if (!storage || !Number.isInteger(userId) || userId <= 0) return null
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) return null
  if (typeof note.reportedAt !== 'string' || typeof note.responseDeadline !== 'string') return null
  const key = String(userId)
  const recordId = note.recordId
  const clean: DamageReportNote = {
    reportedAt: note.reportedAt,
    responseDeadline: note.responseDeadline,
    ...(typeof recordId === 'number' && Number.isInteger(recordId) && recordId > 0 ? { recordId } : {}),
  }
  try {
    const all = readStore(storage)
    storage.setItem(
      DAMAGE_STORAGE_KEY,
      JSON.stringify({ ...all, [key]: { ...(all[key] ?? {}), [appointmentId]: clean } }),
    )
    return clean
  } catch {
    return null
  }
}

// Server fields of the appointment row (src/app/api/user/appointments/route.ts damageStatusOf), which
// follow frontend/utils/appointmentMapper.ts 125-127: mobile aliases, then the arac_hasar fault record.
export type DamageStatusFields = {
  damageReportedAt?: unknown
  damageReportResponseDeadline?: unknown
  damageReportStatus?: unknown
}

// Row aliases first (when the appointments GET exposes them), then the refreshed record status, then the
// device-local note (deadline only). Every consumer (card, İnceleme/Tekrar Al) builds its fields this way.
export function damageStatusFields(
  row: DamageStatusFields,
  local: DamageReportNote | null | undefined,
  fetched: DamageRecordStatus | null | undefined,
): DamageStatusFields {
  const text = (value: unknown) => (typeof value === 'string' && value ? value : null)
  return {
    damageReportedAt: text(row.damageReportedAt) ?? fetched?.reportedAt ?? null,
    damageReportResponseDeadline: text(row.damageReportResponseDeadline) ?? local?.responseDeadline ?? null,
    damageReportStatus: text(row.damageReportStatus) ?? fetched?.status ?? null,
  }
}

export type DamageReportStatus = {
  reportedAt: string
  responseDeadline: string
  status: string
  remainingMs: number
  isExpired: boolean
  isResolved: boolean
  isDisputed: boolean
  label: 'Sonuçlandı' | 'İtiraz incelemede' | 'Yanıt süresi doldu' | 'Servis yanıtı bekleniyor'
  remainingLabel: string
}

// AppointmentDetailModals 106-118 and carwashStatusHelpers getDamageReportCardStatus.
const DAMAGE_RESOLVED = ['accepted', 'approved', 'resolved', 'completed', 'tamamlandi', 'kabul']
const DAMAGE_DISPUTED = ['rejected', 'red', 'reddedildi', 'dispute', 'disputed']
const HOUR_MS = 60 * 60 * 1000

// Status card of one appointment. The server row wins over the device-local note (CarWashMyAppointments
// mergeLocalDamageReports: local only when the row has no damageReportedAt); the local note exists so a
// just-confirmed report shows "pending" immediately and survives a reload before the row catches up.
export function damageReportStatus(
  server: DamageStatusFields,
  local: DamageReportNote | null | undefined,
  now = Date.now(),
): DamageReportStatus | null {
  const text = (value: unknown) => (typeof value === 'string' && value ? value : null)
  const serverReportedAt = text(server.damageReportedAt)
  const source = serverReportedAt
    ? {
        reportedAt: serverReportedAt,
        responseDeadline: text(server.damageReportResponseDeadline),
        status: text(server.damageReportStatus) ?? 'pending',
      }
    : local
      ? { reportedAt: local.reportedAt, responseDeadline: text(local.responseDeadline), status: 'pending' }
      : null
  if (!source) return null
  const reportedMs = Date.parse(source.reportedAt)
  // Same fallbacks as the app: explicit deadline, else reportedAt + 7 days; unparsable values become "now".
  const deadlineMs = source.responseDeadline
    ? Date.parse(source.responseDeadline)
    : Number.isFinite(reportedMs)
      ? reportedMs + DAMAGE_RESPONSE_WINDOW_MS
      : now
  const safeDeadlineMs = Number.isFinite(deadlineMs) ? deadlineMs : now
  const remainingMs = Math.max(0, safeDeadlineMs - now)
  const status = source.status.toLowerCase()
  const isResolved = DAMAGE_RESOLVED.includes(status)
  const isDisputed = !isResolved && DAMAGE_DISPUTED.includes(status)
  const isExpired = remainingMs <= 0
  const label = isResolved
    ? 'Sonuçlandı'
    : isDisputed
      ? 'İtiraz incelemede'
      : isExpired
        ? 'Yanıt süresi doldu'
        : 'Servis yanıtı bekleniyor'
  const hours = Math.ceil(remainingMs / HOUR_MS)
  const remainingLabel = isExpired
    ? 'Yanıt süresi doldu'
    : hours >= 24
      ? `${Math.ceil(hours / 24)} gün kaldı`
      : `${hours} saat kaldı`
  return {
    reportedAt: source.reportedAt,
    responseDeadline: new Date(safeDeadlineMs).toISOString(),
    status,
    remainingMs,
    isExpired,
    isResolved,
    isDisputed,
    label,
    remainingLabel,
  }
}

export function damageRemaining(deadline: number, now = Date.now()) {
  const remainingMs = Math.max(0, deadline - now)
  return {
    remainingMs,
    hours: Math.floor(remainingMs / 3600000),
    minutes: Math.floor((remainingMs % 3600000) / 60000),
  }
}
