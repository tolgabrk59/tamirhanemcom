// Mobile reference: frontend/utils/ucretsizHak.ts, ucretsizHakAkisi.ts, telafiHakki.ts.
// Keep the rules here identical to those files; Strapi re-validates every request.
const DAY_MS = 86400000
const CANCELLED = ['\u0130ptal', 'Reddedildi']
// appointment.js 1279: an active free replacement blocks any new no-show/chain request.
const ACTIVE_REPLACEMENT_STATUSES = ['Beklemede', 'Tarih Belirlendi', 'Onaylandı', '\u0130\u015flem Ba\u015flad\u0131', 'Ara\u00e7 Haz\u0131r']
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
/** Customer-owned root of a replacement chain (lowest `noshow_chain_id` row / parent of the child). */
export type TelafiRoot = Record<string, any>

const num = (value: unknown) => Number(value || 0)
const time = (value: unknown) => {
  const parsed = Date.parse(String(value || ''))
  return Number.isFinite(parsed) ? parsed : 0
}
const present = (value: unknown) => value != null && value !== ''
const validTime = (value: unknown) => (present(value) ? time(value) > 0 : true)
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
  const explicit = time(a.free_rebook_deadline) || time(a.noShowPaymentDeadline)
  if (explicit) return explicit
  const marked = time(a.noShowMarkedAt)
  if (marked) return marked + DAY_MS
  // appointment.js 1251-1265: a rejected replacement only has the root's stamped deadlines or
  // noShowMarkedAt + 24h; cancelledAt alone never reopens a replacement right.
  if (a?.isNoShowReplacement || a?.is_no_show_replacement || num(a?.noshow_rebook_generation) > 0) return 0
  const cancelled = time(a.cancelledAt)
  return cancelled ? cancelled + DAY_MS : 0
}

/**
 * appointment.js 1271-1275: a child transfer can only stand on the customer's own full, normal,
 * paid root. A no-show-marked, "Kullanıcı Gelmedi", no_show_pending or late-cancel root grants nothing.
 */
export function telafiRootEligible(root: TelafiRoot | null | undefined): boolean {
  if (!root || typeof root !== 'object') return false
  const replacement = root.isNoShowReplacement || root.is_no_show_replacement || num(root.noshow_rebook_generation) > 0
  if (root.noShowMarkedAt && !replacement) return false
  if (root.status === 'Kullan\u0131c\u0131 Gelmedi') return false
  if (root.payment_status === 'no_show_pending') return false
  if (root.status === '\u0130ptal' && root.cancelChoice === 'free_rebooking') return false
  return true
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
  // A paid root whose chain transfer was reopened (lifecycle no-show-replacement-failure) may carry
  // refund_status 'unavailable'; only verifiable reopening evidence lets it through.
  const reopened =
    !!a.noshow_transfer_eligible &&
    !a.free_rebook_used &&
    !relationId(a.replacedByAppointment) &&
    deadline > now &&
    ['service', 'system'].includes(a.cancelledBy) &&
    !['requested', 'completed'].includes(String(a.refund_status))
  if (a.refund_status != null && a.refund_status !== 'eligible' && !(reopened && a.refund_status === 'unavailable'))
    return false
  if (!['paid', 'refunded'].includes(a.payment_status) || !isOnlineAppointment(a)) return false
  const amount = telafiOrigin(a).amount
  return deadline > now && Number.isFinite(amount) && amount > 0
}

/**
 * True root of `a`'s replacement chain among already loaded, normalized rows (the caller has
 * removed other actors). Fail closed: every parent link must resolve to a row of the same owner,
 * cycles and dead ends are rejected, and a chain id must agree with the oldest parentless row.
 * Mid-chain rows are never returned (their total_price is 0).
 */
export function telafiRoot(a: any, rows: any[]): TelafiRoot | null {
  if (!a || !Array.isArray(rows)) return null
  const ownerId = (row: any) => Number(row?.user?.data?.id ?? row?.user?.id)
  const foreign = (row: any) => ownerId(row) > 0 && ownerId(a) > 0 && ownerId(row) !== ownerId(a)
  const byId = new Map(rows.filter((row) => row && row.id != null).map((row) => [Number(row.id), row]))
  const chainId = a.noshow_chain_id ?? null
  let current = a
  const seen = new Set<number>()
  let link = relationId(a.createdFromAppointment)
  while (link) {
    if (seen.has(link)) return null
    seen.add(link)
    const parent = byId.get(link)
    // Missing link or a parent owned by another actor cannot be verified.
    if (!parent || foreign(parent)) return null
    const parentChain = parent.noshow_chain_id ?? null
    if (chainId != null && parentChain != null && String(parentChain) !== String(chainId)) return null
    current = parent
    link = relationId(parent.createdFromAppointment)
  }
  if (current === a) return null
  const rootChain = current.noshow_chain_id ?? null
  if (chainId == null ? rootChain != null : rootChain != null && String(rootChain) !== String(chainId)) return null
  if (chainId == null) return telafiRootEligible(current) ? current : null
  // The chain must end at the oldest parentless row of the same chain.
  const oldest = rows
    .filter((row) => row?.noshow_chain_id != null && String(row.noshow_chain_id) === String(chainId) && !relationId(row.createdFromAppointment) && !foreign(row))
    .map((row) => Number(row.id))
    .sort((x, y) => x - y)[0]
  if (oldest != null && Number(current.id) !== oldest) return null
  return telafiRootEligible(current) ? current : null
}

/** appointment.js free-rebook credit: stamped chain credit, else root total minus guarantee deposit. */
export function telafiRootCredit(root: TelafiRoot | null | undefined): number {
  if (!root || typeof root !== 'object') return 0
  const stamped = num(root.noshow_transfer_credit)
  if ((root.noshow_service_only && root.noshow_service_failure) || stamped > 0) return round(stamped)
  const guarantee = root.is_guaranteed ? num(root.depozito_amount) : 0
  return Math.max(0, round(num(root.total_price) - guarantee))
}

/** True when the same customer already has an active free replacement (other actors never count). */
export function activeReplacementBlock(a: any, rows: any[] | undefined): boolean {
  if (!Array.isArray(rows)) return false
  const ownerId = (row: any) => Number(row?.user?.data?.id ?? row?.user?.id)
  return rows.some(
    (row) =>
      Number(row?.id) !== Number(a?.id) &&
      !(ownerId(row) > 0 && ownerId(a) > 0 && ownerId(row) !== ownerId(a)) &&
      !!row?.isNoShowReplacement &&
      ACTIVE_REPLACEMENT_STATUSES.includes(String(row?.status)),
  )
}

export function telafiRight(
  a: any,
  now = Date.now(),
  root?: TelafiRoot | null,
  rows?: any[],
): TelafiRight | null {
  const deadline = telafiDeadline(a)
  const cancelled = CANCELLED.includes(a.status)
  const activeReplacement = activeReplacementBlock(a, rows)
  // Strapi (appointment.js) refuses without a usable deadline; an unparseable explicit value
  // never falls back to cancelledAt/noShowMarkedAt + 24h.
  // Primary wins when valid (Strapi order); the secondary only matters when the primary is absent.
  const invalidExplicit = present(a.free_rebook_deadline)
    ? !validTime(a.free_rebook_deadline)
    : !validTime(a.noShowPaymentDeadline)
  if (
    a.hidden_by_user ||
    a.free_rebook_used ||
    relationId(a.replacedByAppointment) ||
    a.noshow_refund_status ||
    // appointment.js 1244: a refund request closes the right in every scenario.
    ['requested', 'completed'].includes(String(a.refund_status)) ||
    !(deadline > 0) ||
    deadline <= now ||
    invalidExplicit ||
    (a.noshow_service_only && a.isNoShowReplacement && cancelled)
  )
    return null
  const noShow = a.status === '\u00d6deme Bekliyor' && !!a.noShowMarkedAt
  const rejected = telafiServiceFailure(a)
  // A rejected replacement has no right at all without its normal paid customer root: no stamp,
  // no reminder, no quote, no submission.
  if (rejected && !telafiRootEligible(root)) return null
  // appointment.js 1277-1285: no new no-show/chain request while a free replacement is active.
  if ((noShow || rejected) && activeReplacement) return null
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
      ? telafiRootCredit(root)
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

/**
 * Credit carried by a failed replacement, read from the verified customer-owned root. Without a root
 * nothing is verifiable (mid-chain rows have total_price 0), so the amount is 0 and submission fails.
 */
export function telafiCredit(a: any, root?: TelafiRoot | null): { amount: number; guaranteeRefunded: boolean } {
  const parent = relation(a?.createdFromAppointment)
  const origin = telafiOrigin(parent && typeof parent === 'object' ? parent : a)
  return { amount: telafiRootCredit(root), guaranteeRefunded: origin.guaranteeRefunded }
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
  root?: TelafiRoot | null,
  rows?: any[],
): { error: string } | TelafiPlan {
  const right = telafiRight(a, now, root, rows)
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
  // appointment.js 1297-1324: once the chain transfer is open the service set and vehicle are free
  // (same set → credit, changed set → credit); non-transfer no-show stays locked to the origin.
  const locked = !serviceCancel && !otherService && scenario !== 'noshow' && scenario !== 'noshow_service_free'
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
  const credit = failed ? telafiCredit(a, root).amount : telafiOrigin(a).amount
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
