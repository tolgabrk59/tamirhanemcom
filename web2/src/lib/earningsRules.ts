// Mobile reference: app/(user)/OdemeTakibi.tsx and components/payment/OdemeTakibiKartlari.tsx.
// The server stamps commission_rate and commission_amount on each appointment.
// Strapi defaults missing or invalid paid commission rates to 10%.
export const DEFAULT_COMMISSION_RATE = 0.1
export const SERVICE_SHARE = 0.75

function commissionPercent(value: unknown): number {
  const rate = Number(value)
  return Number.isFinite(rate) && rate > 0 && rate <= 100 ? rate : DEFAULT_COMMISSION_RATE * 100
}

export function resolveCommissionRate(value: unknown): number {
  return commissionPercent(value) / 100
}
export const PENDING_STATUSES = ['Onaylandı', 'İşlem Başladı', 'Araç Hazır', 'Tarih Önerildi', 'Tarih Belirlendi']
const STARTED = ['İşlem Başladı', 'Araç Hazır']
export const ANSWER_MAX = 500

export const SCENARIO_LABELS: Record<string, string> = {
  tamamlandi: 'Tamamlandı',
  iptal_24plus: 'İptal (24+ saat)',
  iptal_3_24s: 'İptal (3-24 saat)',
  iptal_6_24s: 'Geç iptal (6–24 saat)',
  iptal_3_6s: 'Geç iptal (3–6 saat)',
  iptal_3s_alti: 'İptal (<3 saat)',
  iptal_telafi_suresi_doldu: 'Telafi hakkı yandı',
  gelmedi: 'Müşteri Gelmedi',
  reddedildi: 'Reddedildi',
}

export type Settlement = {
  id: number
  senaryo?: string
  durum?: string
  servis_payi?: number
  platform_komisyonu?: number
  odeme_kanali?: string | null
  sgate_released_at?: string | null
  odeme_tarihi?: string | null
  tamamlandi_at?: string | null
  platform_kredi_faturasi?: boolean
}

const round = (n: number) => Number(n.toFixed(2))
const money = (n: number) => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })
const when = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Audit-only free_rebook_* rows are hidden from the history list. */
export function visibleSettlements<T extends Settlement>(rows: T[]): T[] {
  return rows.filter((r) => !String(r.senaryo || '').startsWith('free_rebook_'))
}

export const transferred = (r: Settlement) => !!r.sgate_released_at || r.durum === 'servise_odendi'

export function settlementTotals(rows: Settlement[]) {
  const valid = rows.filter((r) => r.durum !== 'iptal' && Number(r.servis_payi) > 0)
  const sum = (list: Settlement[]) => round(list.reduce((n, r) => n + Number(r.servis_payi || 0), 0))
  return {
    total: sum(valid),
    pending: sum(valid.filter((r) => !transferred(r))),
    paid: sum(valid.filter(transferred)),
    commission: round(rows.filter((r) => r.durum !== 'iptal' && Number(r.platform_komisyonu) > 0).reduce((n, r) => n + Number(r.platform_komisyonu || 0), 0)),
  }
}

export function settlementStatus(r: Settlement, now = Date.now()): { label: string; meta: string | null; paid: boolean } {
  if (r.durum === 'iptal') return { label: 'İptal', meta: null, paid: false }
  if (Number(r.servis_payi) <= 0) return { label: 'Ödeme yok', meta: null, paid: false }
  if (r.durum === 'servise_odendi')
    return { label: "IBAN'a ödendi", paid: true, meta: r.odeme_tarihi ? `Platform ${when(r.odeme_tarihi)} tarihinde IBAN'ınıza gönderdi` : null }
  if (r.sgate_released_at)
    return { label: 'Aktarıldı', paid: true, meta: `NomuPay hesabınıza ${when(r.sgate_released_at)} aktarıldı; bankanıza NomuPay tarafından ödenir` }
  if (r.odeme_kanali === 'platform_iban')
    return {
      label: 'Ödeme bekliyor',
      paid: false,
      meta: r.platform_kredi_faturasi
        ? `Kredi ödemesi: platforma ${money(Number(r.servis_payi))} (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır`
        : "Platform tarafından IBAN'ınıza ödenecek",
    }
  const done = r.tamamlandi_at ? Date.parse(r.tamamlandi_at) : NaN
  if (r.senaryo === 'tamamlandi' && Number.isFinite(done) && done + 86400000 > now)
    return { label: 'İtiraz süresi', paid: false, meta: `Aktarım ${when(new Date(done + 86400000).toISOString())} sonrası` }
  return { label: 'Aktarım sırada', paid: false, meta: 'NomuPay hesabınıza aktarılacak' }
}

export type PendingAppointment = {
  status: string
  price: number
  paymentMethod?: string | null
  creditServiceAmount?: number | null
  replacement?: boolean
  transferred?: boolean
  isTelafi?: boolean
  commissionRate?: number | null
  commissionAmount?: number | null
  commission_rate?: number | null
  commission_amount?: number | null
  appointmentDate?: string
  timeSlot?: string
  panelSlot?: { date: string; timeSlot?: string } | null
}
export type Earnings = {
  amount: number
  expected: number
  platform: number
  credit: boolean
  minimum: number
  percent: number
  hoursLeft: number
  level: 'yok' | 'kismi' | 'yuksek' | 'tam'
  label: string
}

// OdemeTakibi uses matchedDate, never an unconfirmed service proposal.
export function earningsSlot(a: Pick<PendingAppointment, 'panelSlot' | 'appointmentDate' | 'timeSlot'>) {
  if (a.panelSlot !== undefined) return a.panelSlot
  return a.appointmentDate ? { date: a.appointmentDate, timeSlot: a.timeSlot } : null
}

export function appointmentStart(a: Parameters<typeof earningsSlot>[0]): number {
  const slot = earningsSlot(a)
  if (!slot) return NaN
  const date = slot.date.slice(0, 10)
  const time = String(slot.timeSlot || '09:00').split('-')[0]
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return NaN
  return Date.parse(date + 'T' + time.padStart(5, '0') + ':00+03:00')
}

function expectedAfterCommission(a: PendingAppointment, amount: number): number {
  const raw = a.commissionAmount ?? a.commission_amount
  const fee = Number(raw)
  const rate = a.commissionRate ?? a.commission_rate
  const regularCard = a.paymentMethod === 'card' && !a.replacement && !a.isTelafi && !a.transferred

  if (regularCard && amount > 0 && (raw == null || fee === 0)) {
    // Strapi rounds the commission before subtracting it from the service amount.
    const commission = round(amount * commissionPercent(rate) / 100)
    return round(amount - commission)
  }
  if (raw != null && Number.isFinite(fee)) return round(Math.max(0, amount - fee))
  return round(amount * (1 - resolveCommissionRate(rate)))
}

/** Expected earning and the minimum the business keeps if the customer cancels now. */
export function calcEarnings(a: PendingAppointment, now = Date.now()): Earnings {
  const amount = round(Number(a.price || 0))
  const credit = a.paymentMethod === 'wallet' && a.creditServiceAmount != null
  const expected = credit
    ? round(Math.min(amount, Number(a.creditServiceAmount)))
    : expectedAfterCommission(a, amount)
  const base = { amount, expected, platform: round(amount - expected), credit }
  const pay = (rate: number) => round(amount * rate)
  const start = appointmentStart(a)
  if (!Number.isFinite(start)) return { ...base, minimum: 0, percent: 0, hoursLeft: 999, level: 'yok', label: 'Tarih belirsiz' }
  const hoursLeft = (start - now) / 3600000
  if (STARTED.includes(a.status) || hoursLeft <= 0)
    return { ...base, minimum: expected, percent: 100, hoursLeft: Math.max(0, hoursLeft), level: 'tam', label: 'Müşteri artık iptal edemez' }
  if (hoursLeft > 24) return { ...base, minimum: 0, percent: 0, hoursLeft, level: 'yok', label: 'Müşteri ücretsiz iptal edebilir' }
  if (hoursLeft >= 6) return { ...base, minimum: pay(0.3 * SERVICE_SHARE), percent: 22.5, hoursLeft, level: 'kismi', label: 'İptalde size en az' }
  if (hoursLeft >= 3) return { ...base, minimum: pay(0.5 * SERVICE_SHARE), percent: 37.5, hoursLeft, level: 'kismi', label: 'İptalde size en az' }
  return { ...base, minimum: pay(SERVICE_SHARE), percent: 75, hoursLeft, level: 'yuksek', label: 'İptalde telafi sizde; yanarsa size' }
}

/** Which owner action the pending card offers, as in BekleyenKart. */
export function pendingAction(a: { status: string; completedByService?: boolean; completedByUser?: boolean }, hoursLeft: number): 'complete' | 'remind' | 'status' {
  // Strapi confirmCompletion forbids approval before service starts.
  if (hoursLeft <= 0 && !a.completedByService && ['İşlem Başladı', 'Araç Hazır'].includes(a.status)) return 'complete'
  if (a.completedByService && !a.completedByUser) return 'remind'
  return 'status'
}

export function validateAnswer(text: string): string | null {
  const t = text.trim()
  if (!t) return 'Lütfen yanıtınızı yazın.'
  if (t.length > ANSWER_MAX) return `Yanıt en fazla ${ANSWER_MAX} karakter olabilir.`
  return null
}

export function appointmentTimeLabel(hours: number) {
  if (hours <= 0) return 'Saati geldi'
  if (hours < 1) return Math.round(hours * 60) + ' dk kaldı'
  if (hours < 24) return Math.floor(hours) + ' sa ' + Math.round((hours % 1) * 60) + ' dk kaldı'
  return Math.floor(hours / 24) + ' gün kaldı'
}

// OdemeTakibi uses the last update, unlike the ready-time basis of the detail dialog.
export function pendingDeadline(row: { updatedAt?: string; completedByService?: boolean; completedByUser?: boolean }) {
  if (!row.completedByService || row.completedByUser) return null
  const updated = Date.parse(row.updatedAt || '')
  return Number.isFinite(updated) ? updated + 86400000 : null
}
