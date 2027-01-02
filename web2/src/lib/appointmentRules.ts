// Mobile reference: constants/carwashStatus.ts, app/(tabs)/CarWashMyAppointments.tsx
// (calculateCancellationPolicy), components/appointments/AppointmentDetailModals.tsx and
// Strapi src/utils/noShowZamani.js. Strapi re-validates every action.
export type CancelReason = { key: string; label: string; short?: string }
export const SERVICE_CANCEL_REASONS: CancelReason[] = [
  { key: 'wrong_datetime', label: 'Yanlış tarih/saat seçtim' },
  { key: 'service_closed', label: 'O tarihte servisimiz kapalı' },
  { key: 'staff_unavailable', label: 'Personel yetersizliği' },
  { key: 'equipment_issue', label: 'Ekipman arızası/bakımda' },
  { key: 'emergency', label: 'Acil durum' },
  { key: 'customer_request', label: 'Müşteri talebi üzerine' },
  { key: 'other', label: 'Diğer' },
]
// `short` is the word the customer sees in the list (CancelModal.tsx 55-62, compactReasonLabels); the API keeps
// receiving `label`, as the mobile window sends the long text.
export const USER_CANCEL_REASONS: CancelReason[] = [
  { key: 'plans_changed', label: 'Planlarım değişti' },
  { key: 'vehicle_issue', label: 'Aracımla ilgili sorun çıktı', short: 'Araç sorunu' },
  { key: 'wrong_datetime', label: 'Yanlış tarih/saat seçtim', short: 'Yanlış tarih' },
  { key: 'found_alternative', label: 'Alternatif servis buldum', short: 'Alternatif servis' },
  { key: 'financial', label: 'Maddi sebepler' },
  { key: 'other', label: 'Diğer' },
]
export const NO_SHOW_REASONS = [
  { key: 'acil_durum', label: 'Acil bir durum oluştu' },
  { key: 'unuttum', label: 'Randevuyu unuttum' },
  { key: 'ulasim', label: 'Ulaşım sorunu yaşadım' },
  { key: 'other', label: 'Diğer' },
]
export const START_DURATIONS = [15, 30, 45, 60, 90]
export const ISSUE_MIN_LENGTH = 20
export const MAX_DATE_PROPOSALS = 3
const REBOOK_DAYS = 7
const UNCONFIRMED = ['Beklemede', 'Tarih Belirlendi', 'Ön Onaylı']

export type CancelPolicy = { percent: number; choose: boolean; rebookOnly: boolean; message: string }

/** Refund band shown to the customer before cancelling. `minutes` is the time left to the start. */
export function cancelPolicy(status: string, minutes: number | null): CancelPolicy {
  if (UNCONFIRMED.includes(status))
    return {
      percent: 100,
      choose: false,
      rebookOnly: false,
      message:
        'Randevunuz henüz onaylanmadı; ücretsiz iptal edebilirsiniz, ödemeniz tamamen iade edilir.',
    }
  if (minutes === null || !Number.isFinite(minutes))
    return { percent: 0, choose: false, rebookOnly: false, message: 'Randevu saati doğrulanamadı.' }
  const hours = minutes / 60
  const rebook = `${REBOOK_DAYS} gün içinde aynı servisten ücretsiz yeniden randevu alabilirsiniz.`
  if (hours <= 0)
    return {
      percent: 0,
      choose: false,
      rebookOnly: true,
      message: 'Randevu saati geçmiş veya başlamış. İade yapılmayacaktır, ancak ' + rebook,
    }
  if (hours <= 3)
    return {
      percent: 0,
      choose: false,
      rebookOnly: true,
      message: 'Randevuya 3 saatten az kaldı. Ücret iadesi yapılmayacaktır, ancak ' + rebook,
    }
  if (hours < 24)
    return {
      percent: hours < 6 ? 50 : 70,
      choose: true,
      rebookOnly: false,
      message: `Randevuya ${Math.floor(hours)} saat kaldı. İade (ödeme yönteminize) veya ücretsiz yeniden randevu hakkı arasından seçim yapın.`,
    }
  return { percent: 100, choose: false, rebookOnly: false, message: 'Ödemeniz tamamen iade edilir.' }
}

/** Customer cancel is offered before confirmation (not while pre-approved) or more than 3 hours ahead. */
export function canCustomerCancel(status: string, minutes: number): boolean {
  if (['Beklemede', 'Tarih Belirlendi'].includes(status)) return true
  return status === 'Onaylandı' && (Number.isFinite(minutes) && minutes > 180)
}

/** The business may cancel only a confirmed appointment with at least 30 minutes left. */
export function canServiceCancel(status: string, minutes: number): boolean {
  return status === 'Onaylandı' && Number.isFinite(minutes) && minutes >= 30
}

/** Work may start from 15 minutes before the appointment time. */
export function canStart(minutes: number): boolean {
  return Number.isFinite(minutes) && minutes <= 15
}

/** Earliest moment the business may mark a no-show: start (or a late delay report) + delay + 15 min. */
export function earliestNoShow(start: number, delayMinutes: number, reportedAt?: string | null): number {
  if (!Number.isFinite(start)) return NaN
  const delay = [15, 30, 45, 60].includes(Number(delayMinutes)) ? Number(delayMinutes) : 0
  let reference = start
  if (delay > 0) {
    const reported = reportedAt ? Date.parse(reportedAt) : NaN
    if (Number.isFinite(reported)) reference = Math.max(reference, reported)
    reference += delay * 60000
  }
  return reference + 15 * 60000
}

/** `HH:MM-HH:MM` slot of one day, or null when it cannot close a time range. */
export function slotRange(date: string, timeSlot: string) {
  const match = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(String(timeSlot || '').trim())
  const day = String(date || '').slice(0, 10)
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(day) || match[2] <= match[1]) return null
  return { tarih: day, baslangic: match[1], bitis: match[2] }
}

type TimedVisit = {
  status: string
  appointmentDate?: string
  timeSlot?: string
  delay?: number
  delayReportedAt?: string | null
  telafi?: {deadline: number} | null
  delivered?: boolean
}

export function visitStart(row: TimedVisit) {
  const day = row.appointmentDate?.slice(0, 10)
  const hour = row.timeSlot?.split('-')[0].trim() || '09:00'
  if (!day || !hour || !/^\d{1,2}:\d{2}$/.test(hour)) return NaN
  return Date.parse(day + 'T' + hour.padStart(5, '0') + ':00+03:00')
}

export function visitTiming(row: TimedVisit, now: number) {
  const start = visitStart(row)
  const minutes = (start - now) / 60000
  const noShow = earliestNoShow(start, Number(row.delay || 0), row.delayReportedAt)
  const delayEnd = noShow - 15 * 60000
  const delayLabel = !row.delay || !Number.isFinite(delayEnd) || now < delayEnd ? '' :
    now < noShow ? 'Gecikme süreniz doldu' : 'Ek süreniz doldu'
  return { minutes, noShow, delayEnd, delayLabel, approaching: minutes > 0 && minutes <= 120,
    canReportDelay: !row.delay && minutes <= 120 && minutes >= -30,
    canDecline: minutes <= 180 && minutes >= -30 }
}

type DelayNotice = { title: string; note: string; remaining: number }

/** Mobile CarWashMyAppointments.tsx 4675-4708 (the delay box of the customer card, drawn while the card reads
 *  "Gecikmeli": approved, its time has come, not delivered): "Gecikme bildiriminiz aktif" until the delay ends,
 *  "Gecikme süreniz doldu" during the 15 minute grace (the time left to the no-show moment) and "Ek süreniz doldu"
 *  after it, the last two titles being those of visitTiming's delayLabel. `remaining` is the time left (0 once the
 *  grace ended); `note` is the sentence under the title of each phase (4702-4707). The card draws `remaining` in seconds while
 *  a phase has time left (delayRemainingLabel); the list clock wakes every second meanwhile (nextVisitChange). */
export function delayNotice(row: TimedVisit & { delivered?: boolean }, now: number): DelayNotice | null {
  if (row.status !== 'Onaylandı' || row.delivered || !row.delay) return null
  const { minutes, noShow, delayEnd } = visitTiming(row, now)
  if (!Number.isFinite(delayEnd) || minutes > 0) return null
  if (now < delayEnd) return { title: 'Gecikme bildiriminiz aktif', remaining: delayEnd - now,
    note: 'Bildirdiğiniz gecikme süresi başladı. Bu süre dolmadan servise ulaşmanız bekleniyor.' }
  if (now < noShow) return { title: 'Gecikme süreniz doldu', remaining: noShow - now,
    note: 'Bildirdiğiniz gecikme süreniz doldu. Platformun size tanıdığı ek 15 dakikalık süre başladı. Bu süre sonunda serviste olmazsanız servisin randevuyu iptal etme yetkisi açılacaktır.' }
  return { title: 'Ek süreniz doldu', remaining: 0,
    note: 'Şu an tanınan ek süre içindesiniz. Bu süre içinde servise ulaşmazsanız servis iptal hakkını kullanabilir.' }
}

/** Mobile carwashStatusHelpers.ts 59-78 (getCompletionDeadlineMs): the moment a visit completes by itself —
 *  "Araç Hazır" (else its estimate, else the last update) + 48 h; at most delivery + 24 h once the customer received the
 *  car, or ready + 24 h when only the business confirmed. 0 without a base. */
export function completionDeadlineMs(row: {
  readyAt?: string | null; estimatedCompletion?: string | null; updatedAt?: string; received?: string
  deliveredAt?: string | null; completedByService?: boolean; completedByUser?: boolean
}) {
  const readyMs = Date.parse(row.readyAt || row.estimatedCompletion || row.updatedAt || '')
  if (!Number.isFinite(readyMs)) return 0
  let deadline = readyMs + 48 * 60 * 60 * 1000
  const receivedMs = Date.parse(row.received || row.deliveredAt || '')
  if (Number.isFinite(receivedMs)) deadline = Math.min(deadline, receivedMs + 24 * 60 * 60 * 1000)
  else if (row.completedByService && !row.completedByUser) deadline = Math.min(deadline, readyMs + 24 * 60 * 60 * 1000)
  return deadline
}

/** Mobile AppointmentCountdowns.tsx 73-77 (the compact countdown of the card): "1g 2s 3dk" / "2s 3dk" / "3dk". Minute
 *  steps only — the list clock ticks once a minute — and '' for a moment that has passed. */
export function remainingLabel(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const total = Math.floor(ms / 60000)
  const days = Math.floor(total / 1440), hours = Math.floor((total % 1440) / 60), minutes = total % 60
  return days > 0 ? `${days}g ${hours}s ${minutes}dk` : hours > 0 ? `${hours}s ${minutes}dk` : `${minutes}dk`
}

/** Mobile AppointmentCountdowns.tsx 436-460 and 555-575 (GecikmeCountdown compact_badge, GecikmeGraceCountdown: the badge of
 *  the delay box): "MM:SS" at second steps, the minutes never rolled into hours; '' once the moment has passed (no badge). */
export function delayRemainingLabel(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const total = Math.floor(ms / 1000)
  const part = (n: number) => String(n).padStart(2, '0')
  return part(Math.floor(total / 60)) + ':' + part(total % 60)
}

/** Mobile CarWashMyAppointments.tsx 4172-4174: the star before the first date of a request with several dates (4142: "Beklemede"
 *  or "Tarih Belirlendi") takes the tone of its status, getStatusTone 3041-3069: "Beklemede" #E88D2A, "Tarih Belirlendi" #3B82F6;
 *  a status outside the table reads as "Beklemede" (3067-3068). The web has neither tone as a class, so the card sets it inline. */
export function choiceStarTone(status: string) {
  return status === 'Tarih Belirlendi' ? '#3B82F6' : '#E88D2A'
}

// Schedule only the next change. Strict cutoffs move one millisecond past the inclusive boundary.
// With `seconds` (a visible page) the delay box of a started, undelivered visit counts in seconds like the mobile badge
// (AppointmentCountdowns.tsx 436-460, 555-575): until the no-show moment of that visit the next wake is the next whole second.
export function nextVisitChange(rows: TimedVisit[], now: number, seconds = false) {
  let next = Infinity
  const include = (at: number) => { if (at > now && at < next) next = at }
  for (const row of rows) {
    if (row.telafi) include(row.telafi.deadline)
    if (row.status !== 'Onaylandı') continue
    const start = visitStart(row)
    if (!Number.isFinite(start)) continue
    const hour = 3600000
    include(start - 24 * hour)
    const hours = (start - now) / hour
    if (hours > 3 && hours <= 24) include(start - Math.floor(hours) * hour + 1)
    for (const minutes of [360, 180, 120, 15, 0]) include(start - minutes * 60000)
    include(start - 30 * 60000 + 1)
    include(start + 30 * 60000 + 1)
    const noShow = earliestNoShow(start, Number(row.delay || 0), row.delayReportedAt)
    if (row.delay) include(noShow - 15 * 60000)
    include(noShow)
    if (seconds && row.delay && !row.delivered && start <= now && now < noShow) include(Math.floor(now / 1000) * 1000 + 1000)
  }
  return Number.isFinite(next) ? next : null
}


// The separate customer-no-show action owns the inclusive final three hours.
export function refundBand(minutes: number) {
  if (!Number.isFinite(minutes)) return 'unknown'
  if (minutes <= 0) return 'started'
  if (minutes <= 180) return 'late'
  if (minutes < 360) return 'half'
  if (minutes < 1440) return 'partial'
  return 'full'
}

export function canStillSubmit(action: string, before: number, current: number) {
  switch (action) {
    case 'cancel': return current > 180 && refundBand(before) === refundBand(current)
    case 'service-cancel': return current >= 30
    case 'confirm-attendance': return current > 0 && current <= 120
    case 'report-delay': return current <= 120 && current >= -30
    case 'customer-no-show': return current <= 180 && current >= -30
    default: return true
  }
}

export type ProposalSlot = { date: string; timeSlot: string }
export type ProposalHours = Record<string, { open?: string; close?: string; closed?: boolean } | null>
const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']

// Expo DateSelectionModal uses the next 14 calendar days, including today.
export function proposalDays(hours: ProposalHours | null, now = Date.now()) {
  const local = now + 3 * 3600000
  return Array.from({length:14}, (_, index) => {
    const day = new Date(local + index * 86400000)
    const schedule = hours?.[weekdays[day.getUTCDay()]]
    return {date:day.toISOString().slice(0,10), closed:schedule?.closed === true, schedule}
  })
}

export function proposalTimes(date: string, duration: number, hours: ProposalHours | null, now = Date.now()) {
  const days = proposalDays(hours, now)
  const day = days.find(d => d.date === date)
  if (!day || day.closed) return []
  const minutes = (time:string) => {
    const [h,m] = time.split(':').map(Number)
    return h * 60 + m
  }
  const label = (n:number) => String(Math.floor(n / 60)).padStart(2,'0') + ':' + String(n % 60).padStart(2,'0')
  const open = minutes(day.schedule?.open || '09:00')
  const close = minutes(day.schedule?.close || '18:00')
  const length = Number(duration || 30)
  if (!Number.isInteger(length) || length < 1 || open < 0 || close > 1440) return []
  const local = new Date(now + 3 * 3600000)
  const current = local.getUTCHours()*60 + local.getUTCMinutes()
  const slots:string[] = []
  for (let t=open; t+length<=close; t+=30) {
    if (day === days[0] && t<=current) continue
    slots.push(label(t)+'-'+label(t+length))
  }
  return slots
}

export function datePayload(slot: ProposalSlot, suggest: boolean) {
  const matchedDate = [{date:slot.date.slice(0,10), timeSlot:slot.timeSlot}]
  return {data:{matchedDate, ...(suggest ? {isSuggestion:true} : {})}}
}
