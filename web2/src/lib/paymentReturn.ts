// Mobile reference: utils/paymentVerification.ts, app/(screens)/PaymentScreen.tsx, app/(screens)/PaymentResult.tsx.
export type PaymentState = { status: string; appointmentId?: number | string | null; error?: string | null; amount?: number | null }
export const POLL_MS = 1000
export const POLL_TRIES = 30
/** Status poll while the bank form is open and no return message has arrived. */
export const FORM_POLL_MS = 4000
export const REFUND_STATES = ['refund_processing', 'refund_submitted', 'refund_review']
export const VERIFYING_TEXT = 'Ödemeniz ve randevunuz doğrulanıyor…'
export const STUCK_TITLE = 'Ödeme Kontrol Ediliyor'
export const STUCK_TEXT =
  'Ödeme durumu henüz doğrulanamadı. Yeni ödeme başlatmadan önce Randevularım veya Ödeme Geçmişi bölümünü kontrol edin.'

/** Final state of a pending payment record, or null while the bank result is still open. */
export function settle(state: PaymentState | null | undefined): PaymentState | null {
  if (!state || typeof state.status !== 'string') return null
  if (state.status === 'consumed' && state.appointmentId) return { ...state, status: 'success' }
  if (REFUND_STATES.includes(state.status)) return state
  if (state.status === 'failed' || state.status === 'expired') return { ...state, status: 'failed' }
  return null
}

/** Polls until the record settles. Network errors are not a refusal; after the tries the result is `pending`. */
export async function waitForPayment(
  fetchStatus: () => Promise<PaymentState>,
  options: { attempts?: number; cancelled?: () => boolean; pause?: () => Promise<void> } = {},
): Promise<PaymentState> {
  const {
    attempts = POLL_TRIES,
    cancelled = () => false,
    pause = () => new Promise<void>((resolve) => setTimeout(resolve, POLL_MS)),
  } = options
  const startedAt = Date.now()
  for (let attempt = 0; attempt < attempts && Date.now() - startedAt < POLL_TRIES * POLL_MS; attempt++) {
    if (cancelled()) return { status: 'cancelled' }
    try {
      const done = settle(await fetchStatus())
      if (cancelled()) return { status: 'cancelled' }
      if (done) return done
    } catch {}
    if (attempt + 1 < attempts) await pause()
  }
  return { status: 'pending' }
}

export function isPaid(paymentStatus: unknown): boolean {
  // PaymentResult checks the owned appointment after the pending payment is consumed.
  return paymentStatus === 'paid' || paymentStatus === 'awaiting_completion'
}

/** Plain short text only: links are removed. */
export function cleanError(text: unknown): string {
  return String(text || '').replace(/https?:\/\/\S+|www\.\S+/gi, '').slice(0, 200).trim()
}

export function payMoney(amount: number | null | undefined): string {
  return amount == null || !Number.isFinite(Number(amount))
    ? '—'
    : Number(amount).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
}

export type PaidCheck = 'checking' | 'paid' | 'unpaid'
export type ResultView = { kind: 'success' | 'recovery' | 'failed'; title: string; message: string }

/** `status` is a settled status; success counts only after the appointment itself is seen as paid. */
export function resultView(status: string, check: PaidCheck, error?: string | null): ResultView {
  if (status === 'success') {
    if (check === 'paid')
      return { kind: 'success', title: 'Ödeme Başarılı!', message: 'Ödemeniz alındı. Randevu talebinizi Randevularım bölümünden takip edebilirsiniz.' }
    if (check === 'checking')
      return { kind: 'recovery', title: 'Ödeme Doğrulanıyor', message: 'Ödeme durumunuz kontrol ediliyor, lütfen bekleyin.' }
    return { kind: 'recovery', title: 'Ödeme Doğrulanamadı', message: 'Ödeme durumu doğrulanamadı. Yeniden ödeme yapmadan önce Randevularım bölümünü kontrol edin.' }
  }
  if (REFUND_STATES.includes(status))
    return {
      kind: 'recovery',
      title: status === 'refund_submitted' ? 'İade Talebi Alındı' : 'Ödeme İnceleniyor',
      message: cleanError(error) || 'Ödemenizin iade durumu kontrol ediliyor. Yeniden ödeme yapmayın.',
    }
  return { kind: 'failed', title: 'Ödeme Başarısız', message: cleanError(error) || 'Ödeme doğrulanamadı.' }
}

export function paymentId(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  return /^[1-9]\d{0,14}$/.test(String(value)) ? Number(value) : null
}

export function bankLink(value: unknown): string | null {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return null
  try {
    const url = new URL(value)
    return url.hostname && !url.username && !url.password ? value : null
  } catch { return null }
}

export const NOMUPAY_ORIGIN = 'https://www.nomupay.com.tr'
export const PAYMENT_RESULT_ORIGIN = 'https://api.tamirhanem.net'
// The backend returns the frame to WEB_URL, which may be the other of these two hosts than the open page.
const WEB_ORIGINS = ['https://tamirhanem.com', 'https://www.tamirhanem.com']

/** The production bank form may only be embedded at the provider host named by ENTEGRASYON.md. */
export function embeddableBankUrl(value: unknown): string | null {
  const link = bankLink(value)
  if (!link) return null
  try { return new URL(link).origin === NOMUPAY_ORIGIN ? link : null } catch { return null }
}

export function paymentSummaryKey(userId: number, id: number) {
  return `th-wash-payment-summary-${userId}-${id}`
}

export type PaymentSummaryLine = { label: string; amount: number }
export type PaymentSummary = {
  business?: string
  businessImage?: string
  businessNote?: string
  businessRating?: number | null
  date?: string
  time?: string
  vehicle?: string
  services?: PaymentSummaryLine[]
  discountLabel?: string
  discountAmount?: number
}

/** '2026-12-23', '11:00' -> '23 Aralık Çar · 11:00' */
export function summaryDate(summary: PaymentSummary | null | undefined): string {
  if (!summary?.date) return ''
  const day = new Date(summary.date + 'T00:00:00Z')
  const text = Number.isNaN(day.getTime()) ? summary.date
    : day.toLocaleDateString('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long' }) + ' ' +
      day.toLocaleDateString('tr-TR', { timeZone: 'UTC', weekday: 'short' })
  return [text, summary.time].filter(Boolean).join(' · ')
}

export function storePaymentSummary(userId: number, id: number, summary: PaymentSummary) {
  try { sessionStorage.setItem(paymentSummaryKey(userId, id), JSON.stringify(summary)) } catch {}
}

export function loadPaymentSummary(userId: number, id: number): PaymentSummary | null {
  try {
    const summary = JSON.parse(sessionStorage.getItem(paymentSummaryKey(userId, id)) || 'null')
    return summary && typeof summary === 'object' ? summary : null
  } catch { return null }
}

/** A provider message can trigger a query, but it can never decide the payment result. */
export type PaymentMessageKind = 'web-return' | 'provider'
export function paymentMessageSignal(
  data: unknown,
  origin: string,
  expectedId: number,
  ownOrigin: string,
  source: unknown,
  expectedSource: unknown,
): PaymentMessageKind | null {
  if (!source || !expectedSource || source !== expectedSource) return null
  const message = data && typeof data === 'object' ? data as Record<string, unknown> : null
  if (!message) return null
  if (message.kaynak === 'tamirhanem-web-odeme' && paymentId(message.odeme) === expectedId)
    return paymentFrameTargets(ownOrigin).includes(origin) ? 'web-return' : null
  if (
    message.kaynak === 'tamirhanem-odeme' && origin === PAYMENT_RESULT_ORIGIN &&
    typeof message.durum === 'string' && ['basarili', 'basarisiz', 'iade'].includes(message.durum)
  ) return 'provider'
  return null
}

/** Reads only our own frame URL; the id still has to match the user's stored pending payment. */
export function iframeReturnPaymentId(currentWindow: Pick<Window, 'parent'> = window): number | null {
  if (currentWindow.parent === currentWindow) return null
  try { return paymentId(new URLSearchParams(window.location.search).get('odeme')) } catch { return null }
}

export function paymentFrameTargets(ownOrigin: string): string[] {
  return [...new Set([ownOrigin, ...WEB_ORIGINS])]
}

/** Only for the ?id= query: 404 means the record does not exist or belongs to another account. */
export function isMissingPayment(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { status?: unknown }).status === 404
}

/** Removes ?odeme=<id> from the address; another payment's parameter stays. */
export function dropReturnParam(id: number) {
  const url = new URL(window.location.href)
  if (paymentId(url.searchParams.get('odeme')) !== id) return
  url.searchParams.delete('odeme')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

export function iframeIsExpanded(loadCount: number): boolean {
  return loadCount > 1
}

export function pendingFor(userId: number) {
  try { return paymentId(sessionStorage.getItem('th-wash-pending-' + userId)) }
  catch { return null }
}

// Banka dönüşü ?odeme=<pendingPaymentId> ile siteye yönlendirir; sessionStorage kayıpsa bunu kullan.
export function returnedPending(userId: number) {
  if (typeof window === 'undefined') return null
  return pendingFor(userId) ?? paymentId(new URLSearchParams(window.location.search).get('odeme'))
}

export function storePending(userId: number, id: number, action: 'save' | 'clear') {
  try {
    const key = 'th-wash-pending-' + userId
    if (action === 'save') sessionStorage.setItem(key, String(id))
    else {
      sessionStorage.removeItem(paymentSummaryKey(userId, id))
      if (pendingFor(userId) !== id) return
      sessionStorage.removeItem(key)
      sessionStorage.removeItem('th-wash-selection-' + userId)
      sessionStorage.removeItem('th-wash-opened-' + userId)
    }
  } catch { /* In-memory verification still works when storage is disabled. */ }
}

type Selection = {
  business: string
  vehicle: string
  keys: string[]
  slots: { date: string; time: string }[]
}

// Use the same identity as initialize-card. Price and payment method are not part of it.
export function bookingKey(selection: Selection) {
  return JSON.stringify([
    selection.business, selection.vehicle, [...selection.keys].sort(),
    selection.slots.map(slot => slot.date + '|' + slot.time).sort(),
  ])
}

export function rememberSelection(userId: number, id: number, selection: Selection) {
  try {
    sessionStorage.setItem('th-wash-selection-' + userId, JSON.stringify({id, key:bookingKey(selection)}))
  } catch {}
}

export function matchingPending(userId: number, selection: Selection) {
  const id = pendingFor(userId)
  if (!id) return null
  try {
    const record = JSON.parse(sessionStorage.getItem('th-wash-selection-' + userId) || 'null')
    return record?.id === id && record.key === bookingKey(selection) ? id : null
  } catch { return null }
}


export function markBankOpened(userId: number, id: number) {
  try { sessionStorage.setItem('th-wash-opened-' + userId, String(id)) } catch {}
}

export function bankWasOpened(userId: number, id: number) {
  try { return paymentId(sessionStorage.getItem('th-wash-opened-' + userId)) === id }
  catch { return false }
}
