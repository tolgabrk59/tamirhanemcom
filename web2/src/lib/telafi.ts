// Mobile reference: frontend/utils/ucretsizHak.ts, ucretsizHakAkisi.ts, telafiHakki.ts.
// Keep the rules here identical to those files; Strapi re-validates every request.
const DAY_MS = 86400000
const CANCELLED = ['\u0130ptal', 'Reddedildi']
const NO_SHOW_STATUSES = ['\u00d6deme Bekliyor', 'Tamamland\u0131', 'Kullan\u0131c\u0131 Gelmedi']
const PAY_DIFF_MESSAGE =
  'Se\u00e7ti\u011finiz servis orijinal randevunuzdan daha y\u00fcksek fiyatl\u0131. Fark \u00f6demesi \u00e7evrimi\u00e7i olarak yak\u0131nda al\u0131nabilecek; \u015fimdilik ayn\u0131 veya daha uygun fiyatl\u0131 bir servis se\u00e7ebilirsiniz.'

export type TelafiSource = 'noshow' | 'telafi_red' | 'gec_iptal' | 'servis_iptal'
export type TelafiScenario = 'noshow' | 'noshow_service_free' | 'late_cancel' | 'other'
export type TelafiRight = {
  deadline: number
  all: boolean
  amount: number
  credit: number
  value: number
  source: TelafiSource
  serviceId: number | null
  keys: string[]
  services: string[]
}
export type TelafiPick = {
  serviceId: number
  vehicleId: number
  keys: string[]
  net: number
  campaign: boolean
  /** Current server configuration, independent of the original appointment's payment mode. */
  paymentMode?: 'enabled' | 'lead_gen'
}
export type TelafiPlan = {
  scenario: TelafiScenario
  locked: boolean
  sameSet: boolean
  free: boolean
  credit: number
  diff: number
  payable: number
  paymentMethod: 'card' | 'wallet'
  payload: Record<string, unknown>
}

const num = (value: unknown) => Number(value || 0)
const time = (value: unknown) => {
  const parsed = Date.parse(String(value || ''))
  return Number.isFinite(parsed) ? parsed : 0
}
const round = (value: number) => Number(value.toFixed(2))
const relation = (value: any) => {
  const row = value?.data !== undefined ? value.data : value
  return row && typeof row === 'object' ? { id: row.id, ...row.attributes, ...row } : row || null
}
const relationId = (value: any) => {
  const row = relation(value)
  const id = Number(typeof row === 'object' && row ? row.id : row)
  return Number.isFinite(id) && id > 0 ? id : null
}
const selected = (a: any): any[] => (Array.isArray(a?.selected_services) ? a.selected_services : [])
const serviceKeys = (a: any): string[] => selected(a).map((s) => s?.serviceKey).filter(Boolean)
const listValue = (a: any) => {
  const sum = selected(a).reduce((n, s) => n + Number(s?.originalPrice ?? s?.price ?? 0), 0)
  return sum > 0 ? sum : num(a?.total_price)
}
const sameKeys = (first: string[], second: string[]) => {
  const a = new Set(first)
  const b = new Set(second)
  return a.size > 0 && a.size === b.size && [...a].every((key) => b.has(key))
}

export function telafiPreview(
  right: { source?: string; scenario: string | null; credit: number; keys: string[] },
  keys: string[],
  net: number,
) {
  const serviceCancel = right.source === 'servis_iptal' && right.scenario === 'other'
  if (!serviceCancel && right.scenario !== 'noshow' && right.scenario !== 'noshow_service_free') return null
  const free = right.scenario === 'noshow' && sameKeys(right.keys, keys)
  const payable = free ? 0 : Math.max(0, round(net - right.credit))
  return { free, payable, savings: round(net - payable) }
}

export function telafiDeadline(a: any): number {
  const explicit = time(a.free_rebook_deadline || a.noShowPaymentDeadline)
  if (explicit) return explicit
  const marked = time(a.noShowMarkedAt)
  if (marked) return marked + DAY_MS
  const cancelled = time(a.cancelledAt)
  return cancelled ? cancelled + DAY_MS : 0
}

/** Replacement appointment cancelled or rejected by the business or the system. */
export function telafiServiceFailure(a: any): boolean {
  return (
    !!a?.isNoShowReplacement &&
    CANCELLED.includes(a.status) &&
    ['system', 'service'].includes(a.cancelledBy)
  )
}

const sameServiceOnly = (a: any) =>
  !!(a?.noshow_service_only || a?.noShowMarkedAt || a?.noshow_refund_status)

/** Credit may move to another business only after the business failed the replacement. */
export function telafiTransferOpen(a: any): boolean {
  return !sameServiceOnly(a) && !!a?.noshow_transfer_eligible
}

// Mobile appointment detail offers ordinary paid cancellations separately from replacement chains.
export function isOnlineAppointment(a: any): boolean {
  const mode = String(a.payment_mode || a.paymentMode || '').trim().toLowerCase()
  if (['lead_gen', 'leadgen', 'offline', 'service_collection', 'service-collection'].includes(mode)) return false
  if (['online', 'paid', 'nomupay', 'wallet', 'card', 'credit_card'].includes(mode)) return true
  if (a.is_lead_gen === true || a.isLeadGen === true) return false
  if (a.is_lead_gen === false || a.isLeadGen === false) return true
  return !(a.paymentMethod === null && num(a.commission_amount) === 0)
}

function eligibleServiceCancel(a: any, deadline: number, now: number): boolean {
  if (a.is_no_show_replacement || num(a.noshow_rebook_generation) > 0 || sameServiceOnly(a)) return false
  const explicit = a.free_rebook_deadline || a.noShowPaymentDeadline
  if (explicit && !time(explicit)) return false
  if (a.refund_status != null && a.refund_status !== 'eligible') return false
  if (!['paid', 'refunded'].includes(a.payment_status) || !isOnlineAppointment(a)) return false
  const amount = telafiOrigin(a).amount
  return deadline > now && Number.isFinite(amount) && amount > 0
}

export function telafiRight(a: any, now = Date.now()): TelafiRight | null {
  const deadline = telafiDeadline(a)
  const cancelled = CANCELLED.includes(a.status)
  if (
    a.hidden_by_user ||
    a.free_rebook_used ||
    relationId(a.replacedByAppointment) ||
    a.noshow_refund_status ||
    (deadline > 0 && deadline <= now) ||
    (!!a.free_rebook_deadline && !time(a.free_rebook_deadline)) ||
    (a.noshow_service_only && a.isNoShowReplacement && cancelled)
  )
    return null
  const noShow = a.status === '\u00d6deme Bekliyor' && !!a.noShowMarkedAt
  const rejected = telafiServiceFailure(a)
  const serviceCancel = !a.isNoShowReplacement && (
    (a.status === 'Reddedildi' && a.cancelledBy !== 'user') ||
    (a.status === '\u0130ptal' && ['service', 'system'].includes(a.cancelledBy))
  )
  if (serviceCancel && !eligibleServiceCancel(a, deadline, now)) return null
  const late =
    !!a.free_rebook_deadline &&
    a.status === '\u0130ptal' &&
    a.cancelledBy === 'user' && a.cancelChoice === 'free_rebooking' &&
    num(a.refundPercentage) === 0 && !['completed', 'requested'].includes(a.refund_status) &&
    !a.isNoShowReplacement && !a.is_no_show_replacement && !(num(a.noshow_rebook_generation) > 0)
  if (!noShow && !rejected && !late && !serviceCancel) return null
  const value = listValue(a)
  const stamped = num(a.noshow_transfer_credit)
  const credit = noShow
    ? telafiOrigin(a).amount
    : rejected
      ? stamped
      : serviceCancel ? telafiOrigin(a).amount : 0
  return {
    deadline,
    all: serviceCancel || (rejected && telafiTransferOpen(a)),
    amount: credit || value,
    credit,
    value,
    source: noShow ? 'noshow' : rejected ? 'telafi_red' : serviceCancel ? 'servis_iptal' : 'gec_iptal',
    serviceId: relationId(a.service),
    keys: serviceKeys(a),
    services: selected(a)
      .map((s) => s?.serviceName || s?.serviceKey)
      .filter(Boolean),
  }
}

/** Net service amount paid for the origin; a refunded guarantee fee is excluded. */
export function telafiOrigin(a: any): { amount: number; guaranteeRefunded: boolean } {
  if (a?.noshow_service_only && a?.noshow_service_failure && a?.noShowMarkedAt)
    return { amount: Math.max(0, num(a.noshow_transfer_credit)), guaranteeRefunded: false }
  const guaranteeRefunded = !!a?.is_guaranteed && ['service', 'system'].includes(a?.cancelledBy)
  const noShow = isNoShow(a)
  if (noShow && num(a.noshow_transfer_credit) > 0)
    return { amount: round(num(a.noshow_transfer_credit)), guaranteeRefunded: false }
  const fee = a?.is_guaranteed && (noShow || guaranteeRefunded || a.cancelChoice === 'free_rebooking')
    ? Number(a.depozito_amount || (noShow ? 0 : 100)) : 0
  return { amount: Math.max(0, round(num(a?.total_price) - fee)), guaranteeRefunded }
}

/** Credit carried by a failed replacement; the stamped chain credit wins over row totals. */
export function telafiCredit(a: any): { amount: number; guaranteeRefunded: boolean } {
  const parent = relation(a?.createdFromAppointment)
  const origin = telafiOrigin(parent && typeof parent === 'object' ? parent : a)
  const stamped = num(a?.noshow_transfer_credit)
  const parentTotal = parent && typeof parent === 'object' ? num(parent.total_price) : 0
  return {
    amount: stamped > 0 ? stamped : parentTotal || origin.amount,
    guaranteeRefunded: origin.guaranteeRefunded,
  }
}

function isNoShow(a: any): boolean {
  if (a?.status === 'Kullan\u0131c\u0131 Gelmedi') return true
  return !!a?.noShowMarkedAt && NO_SHOW_STATUSES.includes(a.status)
}

function isLateCancel(a: any): boolean {
  if (a?.status !== '\u0130ptal' || a.cancelledBy !== 'user' || !a.cancelledAt) return false
  const matched = Array.isArray(a.matchedDate) ? a.matchedDate[0] : null
  const start = String(matched?.timeSlot || '').split('-')[0]
  if (!matched?.date || !start) return false
  const startsAt = time(matched.date + 'T' + start + ':00+03:00')
  const cancelledAt = time(a.cancelledAt)
  return !!startsAt && !!cancelledAt && startsAt - cancelledAt < 3 * 3600000
}

/** Customer-facing status of a telafi appointment, as in the mobile appointment detail. */
export function telafiNote(a: any): { title: string; text: string } | null {
  const rejected = a?.status === 'Reddedildi'
  if (a?.status !== '\u0130ptal' && !rejected && !isNoShow(a)) return null
  if (a.noshow_refund_status)
    return a.noshow_refund_status === 'completed'
      ? {
          title: 'Telafi \u00d6demeniz \u0130ade Edildi',
          text: 'Servis telafi randevunuzu sonu\u00e7land\u0131ramad\u0131. \u00d6demeniz iade edildi; telafi hakk\u0131n\u0131z kapand\u0131.',
        }
      : {
          title: 'Telafi \u0130adeniz Kontrol Ediliyor',
          text: '\u0130adeniz kontrol ediliyor. \u00d6deme i\u015fletmeye aktar\u0131lmayacak; telafi hakk\u0131 ba\u015fka serviste kullan\u0131lamaz.',
        }
  if (a.noshow_service_only && a.noshow_service_failure)
    return {
      title: 'Telafi Hakk\u0131n\u0131z Geri A\u00e7\u0131ld\u0131',
      text: 'Kalan s\u00fcreniz i\u00e7inde ayn\u0131 servisten yeniden randevu talep edebilirsiniz. S\u00fcre sonunda kullan\u0131lamazsa \u00f6demeniz iade edilir.',
    }
  if (!telafiServiceFailure(a)) return null
  const reason = rejected
    ? 'reddetti'
    : a.cancelledBy === 'system'
      ? 's\u00fcresi i\u00e7inde yan\u0131tlayamad\u0131'
      : 'iptal etti'
  return {
    title: 'Yeni \u00dccretsiz Randevu Hakk\u0131n\u0131z Var',
    text:
      'Servis \u00fccretsiz telafi randevunuzu ' +
      reason +
      (telafiTransferOpen(a)
        ? '. \u00d6dedi\u011finiz tutar krediniz olarak duruyor \u2014 24 saat i\u00e7inde diledi\u011finiz ba\u015fka bir serviste kullanabilirsiniz.'
        : '. Hakk\u0131n\u0131z iade edildi \u2014 24 saat i\u00e7inde ayn\u0131 servisten \u00fccretsiz randevu alabilirsiniz.'),
  }
}

export function telafiPaymentMethod(a: any): 'card' | 'wallet' {
  const parent = relation(a?.createdFromAppointment)
  if (parent?.payment_provider === 'NOMUPAY_SGATE' || (!parent?.paymentMethod && a?.payment_provider === 'NOMUPAY_SGATE')) return 'card'
  const method = (parent && typeof parent === 'object' && parent.paymentMethod) || a?.paymentMethod
  return method === 'wallet' ? 'wallet' : 'card'
}

/**
 * Validates a replacement booking against the origin and builds the Strapi payload fields.
 * `pick.net` is the list price of the selected services after any campaign discount.
 */
export function telafiPlan(
  a: any,
  pick: TelafiPick,
  now = Date.now(),
): { error: string } | TelafiPlan {
  const right = telafiRight(a, now)
  if (!right || (right.deadline > 0 && right.deadline <= now))
    return { error: '\u00dccretsiz randevu hakk\u0131n\u0131z\u0131n s\u00fcresi dolmu\u015f veya hak kullan\u0131lm\u0131\u015f.' }
  const originId = Number(a.id)
  const serviceCancel = right.source === 'servis_iptal'
  if (!Number.isFinite(pick.net) || pick.net < 0)
    return { error: 'Hizmet tutarı geçersiz.' }
  const failed = telafiServiceFailure(a)
  const otherService = right.serviceId !== Number(pick.serviceId)
  if (otherService && !right.all)
    return {
      error:
        right.source === 'gec_iptal'
          ? '\u00dccretsiz randevu hakk\u0131n\u0131z\u0131 \u00f6nce ayn\u0131 serviste kullanabilirsiniz.'
          : 'No-show telafi hakk\u0131 yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste kullan\u0131labilir.',
    }

  const scenario: TelafiScenario = failed
    ? right.all
      ? 'noshow_service_free'
      : 'noshow'
    : isNoShow(a)
      ? 'noshow'
      : isLateCancel(a)
        ? 'late_cancel'
        : 'other'
  const locked = !serviceCancel && scenario !== 'noshow' && !otherService
  const sameSet = sameKeys(right.keys, pick.keys)
  const creditFlow = scenario === 'noshow' || scenario === 'noshow_service_free'
  if (locked && !sameSet)
    return { error: 'Bu \u00fccretsiz telafi randevusunda hizmetler \u00f6nceki randevunuzla ayn\u0131 kal\u0131r.' }
  const originVehicle = relationId(a.vehicle)
  if (locked && originVehicle && originVehicle !== Number(pick.vehicleId))
    return { error: 'Bu telafi randevusu \u00f6nceki randevunuzdaki ara\u00e7 i\u00e7in ge\u00e7erlidir.' }
  if (pick.campaign && (creditFlow || locked))
    return { error: 'Telafi randevusunda kampanya veya \u00f6d\u00fcl kullan\u0131lamaz.' }

  const paymentMethod = serviceCancel && a.createdFromPaymentMethod
    ? (a.createdFromPaymentMethod === 'wallet' ? 'wallet' : 'card')
    : telafiPaymentMethod(a)
  const credit = failed ? telafiCredit(a).amount : telafiOrigin(a).amount
  const net = round(num(pick.net))
  const free = scenario === 'noshow' ? sameSet : locked && !creditFlow
  const payload: Record<string, unknown> = { freeRebookFromId: originId }
  let diff = 0
  let payable = 0

  if (free) {
    payload.noshow_free_services = right.keys
    // Strapi compares prices on customer cancellations even when the service set is locked.
    if (right.source === 'gec_iptal' && pick.paymentMode !== 'lead_gen') {
      if (!Number.isFinite(credit) || credit <= 0) return { error: 'Önceki ödeme doğrulanamadı.' }
      diff = round(credit - net)
      if (diff < -0.01) return { error: PAY_DIFF_MESSAGE }
      if (diff > 0.01) payload.priceDiffAction = paymentMethod === 'card' ? 'refund_card' : 'refund_wallet'
    }
    payload.noShowAppointmentId = originId
  } else {
    if (!Number.isFinite(credit) || !(credit > 0)) return { error: 'Telafi kredisi do\u011frulanamad\u0131.' }
    diff = round(credit - net)
    if (diff < -0.01) return { error: PAY_DIFF_MESSAGE }
    const used = Math.min(net, round(credit))
    payable = Math.max(0, round(net - used))
    if (used > 0) payload.noshow_discount = used
    // Ordinary cancellations return the difference to the original payment method.
    if (!locked && !(serviceCancel && pick.paymentMode === 'lead_gen')) {
      const refund = serviceCancel && paymentMethod === 'card' ? 'refund_card' : 'refund_wallet'
      payload.priceDiffAction = diff > 0.01 ? refund : 'none'
    }
  }
  payload.total_price = payable
  return { scenario, locked, sameSet, free, credit, diff, payable, paymentMethod, payload }
}
