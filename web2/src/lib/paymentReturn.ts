// Mobile reference: utils/paymentVerification.ts, app/(screens)/PaymentScreen.tsx, app/(screens)/PaymentResult.tsx.
export type PaymentState = { status: string; appointmentId?: number | string | null; error?: string | null; amount?: number | null }
export const POLL_MS = 1000
export const POLL_TRIES = 30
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
    else if (pendingFor(userId) === id) {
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
