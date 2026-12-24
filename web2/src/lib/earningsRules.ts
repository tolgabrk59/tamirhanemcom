// Mobile reference: app/(user)/OdemeTakibi.tsx and components/payment/OdemeTakibiKartlari.tsx.
// The server stamps commission_rate and commission_amount on each appointment.
// Strapi defaults missing or invalid paid commission rates to 10%.
import { money } from './paymentStatus'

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
  iptal_free_rebooking: 'İptal (ücretsiz telafi)',
  iptal_telafi_suresi_doldu: 'Telafi hakkı yandı',
  gelmedi: 'Müşteri Gelmedi',
  reddedildi: 'Reddedildi',
  iade_kart: 'Karta iade',
  iade_cuzdan: 'Krediye iade',
}
/** The strip of a history card. No code: a finished appointment. A code without a label is never printed as it is. */
export function scenarioLabel(code?: string | null) {
  if (!code) return 'Tamamlandı'
  return Object.prototype.hasOwnProperty.call(SCENARIO_LABELS, code) ? SCENARIO_LABELS[code] : 'Diğer işlem'
}
/** The scenarios that end an appointment without the work: cancelled, refunded or refused (senaryo enum of randevu-hesaplasma). */
const VOIDED = /^(iptal_|iade_)|^reddedildi$/

/**
 * One row of the history list. With the server's summary its amounts describe that row only and are never added up
 * (HAKEDIS.md §4). Only while the summary cannot be read are they the source, as on mobile: see fallbackTotals.
 */
export type Settlement = {
  id: number
  senaryo?: string
  /** With a summary read for one thing only: an 'iptal' row carries no item. */
  durum?: string
  servis_payi?: number
  platform_komisyonu?: number
  platform_kredi_faturasi?: boolean
  // Read only without a summary (fallbackTotals, fallbackStatus).
  odeme_kanali?: string | null
  sgate_released_at?: string | null
  odeme_tarihi?: string | null
  tamamlandi_at?: string | null
  visit?: { id: number } | null
}

const round = (n: number) => Number(n.toFixed(2))
/** 18 Ara 12:00 */
const when = (iso: string) => {
  const date = new Date(iso)
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' + date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
}

/** Audit-only free_rebook_* rows are hidden from the history list. */
export function visibleSettlements<T extends Settlement>(rows: T[]): T[] {
  return rows.filter((r) => !String(r.senaryo || '').startsWith('free_rebook_'))
}

// HAKEDIS.md §2: the server computes the earnings (randevu-hesaplasmalari/ozet). With a summary nothing here sums servis_payi.
const CLASSES = ['odendi', 'bekleyen', 'beklenen', 'askida'] as const
const CHANNELS = ['nomupay', 'platform_iban'] as const
export type EarningItem = {
  randevuId: number
  sinif: typeof CLASSES[number]
  tutar: number
  kanal: typeof CHANNELS[number] | null
  asama: string | null
  /** The moment the amount was earned; a NomuPay transfer starts 24 hours later. */
  tarih: string | null
  odemeTarihi: string | null
}
/** What the screens show from the summary. */
export type EarningsSummary = {
  servisId: number
  kazanilan: { bugun: number; hafta: number; ay: number; yil: number; toplam: number }
  bekleyen: { toplam: number; nomupay: number; iban: number }
  odenen: { toplam: number }
  kalemler: EarningItem[]
}

/** Strapi returns a decimal column as text ("408.00"): plain decimal text counts as its number, anything else is not an amount. */
const amount = (value: unknown) => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN
  return Number.isFinite(n) && n >= 0 ? n : null
}
const moment = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null

/** The summary of this business, or null when the reply is not the documented shape: an amount is never guessed. */
export function parseEarningsSummary(raw: unknown, serviceId: number): EarningsSummary | null {
  const data = raw as { servisId?: unknown; kazanilan?: Record<string, unknown>; bekleyen?: Record<string, unknown>; odenen?: Record<string, unknown>; kalemler?: unknown } | null
  const k = data?.kazanilan, b = data?.bekleyen, o = data?.odenen
  if (!data || Number(data.servisId) !== serviceId || !k || !b || !o || !Array.isArray(data.kalemler)) return null
  const [bugun, hafta, ay, yil, toplam, pending, nomupay, iban, paid] = [k.bugun, k.hafta, k.ay, k.yil, k.toplam, b.toplam, b.nomupay, b.iban, o.toplam].map(amount)
  if (bugun === null || hafta === null || ay === null || yil === null || toplam === null || pending === null || nomupay === null || iban === null || paid === null) return null
  const kalemler: EarningItem[] = []
  for (const item of data.kalemler as Record<string, unknown>[]) {
    const randevuId = item?.randevuId, sinif = CLASSES.find(value => value === item?.sinif), kanal = CHANNELS.find(value => value === item?.kanal) ?? null
    const tutar = amount(item?.tutar)
    if (typeof randevuId !== 'number' || !Number.isSafeInteger(randevuId) || randevuId < 1 || !sinif || tutar === null) return null
    // A missing channel is fine while nothing is owed yet; an unknown one is not.
    if (item.kanal != null ? !kanal : sinif === 'odendi' || sinif === 'bekleyen') return null
    kalemler.push({ randevuId, sinif, tutar, kanal, asama: typeof item.asama === 'string' ? item.asama : null, tarih: moment(item.tarih), odemeTarihi: moment(item.odemeTarihi) })
  }
  return {
    servisId: serviceId,
    kazanilan: { bugun, hafta, ay, yil, toplam },
    bekleyen: { toplam: pending, nomupay, iban },
    odenen: { toplam: paid },
    kalemler,
  }
}

// ── Without the summary ─────────────────────────────────────────────────────────────────────────────────────────────
// Mobile OdemeTakibi.tsx keeps the screen working when randevu-hesaplasmalari/ozet gives no summary (fetchOzet, 423-432:
// a reply that is not ok, a thrown request, a body without data.kazanilan): `sunucuOzet` stays null and the screen falls
// back to its old sums over the rows (481-489) and its old badges (492-520), with no notice. The web does the same.
// HAKEDIS.md §4 forbids these sums and §3.2 calls them wrong (a refunded or unfinished appointment counts): they are
// here by the decision of 2026-12-24 ("tutar mobildeki gibi olsun") and are used for nothing but this case.

/** OdemeTakibi.tsx:395-398: parseFloat(...) || 0. */
const rowAmount = (value: unknown) => parseFloat(String(value ?? '')) || 0
/** OdemeTakibi.tsx:467 aktarildiMi. */
export const transferred = (row: Settlement) => !!row.sgate_released_at || row.durum === 'servise_odendi'

/** OdemeTakibi.tsx:481-489 with sunucuOzet null: gecmisKazanc, bekleyenOdeme, odenenToplam, toplamKomisyon. */
export function fallbackTotals(rows: Settlement[]) {
  const valid = rows.filter(row => row.durum !== 'iptal' && rowAmount(row.servis_payi) > 0)
  const sum = (list: Settlement[]) => round(list.reduce((total, row) => total + rowAmount(row.servis_payi), 0))
  return {
    total: sum(valid),
    pending: sum(valid.filter(row => !transferred(row))),
    paid: sum(valid.filter(transferred)),
    commission: round(valid.filter(row => rowAmount(row.platform_komisyonu) > 0).reduce((total, row) => total + rowAmount(row.platform_komisyonu), 0)),
  }
}

/** OdemeTakibi.tsx:492-520 kayitDurumu with kalemSinifi null ("özet alınamadı: eski görünüm"). */
export function fallbackStatus(row: Settlement, now = Date.now()): ReturnType<typeof settlementStatus> {
  const share = rowAmount(row.servis_payi)
  if (row.durum === 'iptal') return { label: 'İptal', paid: false, tone: 'gray', meta: null }
  if (share <= 0) return { label: 'Ödeme yok', paid: false, tone: 'gray', meta: null }
  if (row.durum === 'servise_odendi')
    return { label: "IBAN'a ödendi", paid: true, tone: 'green', meta: row.odeme_tarihi ? `Platform ${when(row.odeme_tarihi)} tarihinde IBAN'ınıza gönderdi` : "IBAN'ınıza gönderildi" }
  if (row.sgate_released_at)
    return { label: 'Aktarıldı', paid: true, tone: 'green', meta: `NomuPay hesabınıza ${when(row.sgate_released_at)} aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer` }
  if (row.odeme_kanali === 'platform_iban')
    return {
      label: 'Ödeme bekliyor', paid: false, tone: 'amber',
      meta: row.platform_kredi_faturasi
        ? `Kredi ödemesi: platforma ${money(share)} (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır`
        : "Platform tarafından IBAN'ınıza ödenecek",
    }
  const done = row.tamamlandi_at ? new Date(row.tamamlandi_at).getTime() : NaN
  if (row.senaryo === 'tamamlandi' && done && done + 86400000 > now)
    return { label: 'İtiraz süresi', paid: false, tone: 'sky', meta: `Aktarım ${when(new Date(done + 86400000).toISOString())} sonrası` }
  return { label: 'Aktarım sırada', paid: false, tone: 'amber', meta: 'NomuPay hesabınıza aktarılacak' }
}

export const earningItems = (summary: EarningsSummary) => new Map(summary.kalemler.map(item => [item.randevuId, item]))
const earned = (item?: EarningItem) => item?.sinif === 'odendi' || item?.sinif === 'bekleyen'

/**
 * What a history row shows of its appointment's item.
 * item: this row carries it. elsewhere: another row of the same appointment carries it.
 * unknown: the summary is stale and has no item for the appointment, so nothing can be said about the row.
 * Neither: nothing was earned from the row (cancelled, refunded, free or unpaid).
 */
export type RowEarning = { item?: EarningItem; why?: 'elsewhere' | 'unknown' }
/**
 * One item per appointment, so one row carries it (mobile OdemeTakibi.tsx reads durum first: a cancelled row never does).
 * Of several valid rows of one appointment the carrier is the one whose own share equals the item's amount: that is the
 * row the server's amount describes. Without such a row, or with several, it is the newest record (highest id), the one
 * that replaced the others. No amount is added up here; the shares are only compared with the item.
 */
export function rowEarnings(rows: Settlement[], items: Map<number, EarningItem>, stale = false): Map<number, RowEarning> {
  const out = new Map<number, RowEarning>()
  const carriers = new Map<number, Settlement>()
  const matches = (row: Settlement, item: EarningItem) => round(Number(row.servis_payi) || 0) === round(item.tutar)
  for (const row of rows) {
    const item = row.durum === 'iptal' || !row.visit ? undefined : items.get(row.visit.id)
    if (!item) {
      out.set(row.id, stale && row.durum !== 'iptal' && row.visit ? { why: 'unknown' } : {})
      continue
    }
    const held = carriers.get(item.randevuId)
    const better = !held || (matches(row, item) !== matches(held, item) ? matches(row, item) : row.id > held.id)
    if (better) carriers.set(item.randevuId, row)
    out.set(row.id, { why: 'elsewhere' })
  }
  for (const [visit, row] of carriers) out.set(row.id, { item: items.get(visit) })
  return out
}

/** "Platform Payı": only the rows that carry an earned item; a cancelled row and a second row of one appointment add nothing. */
export function earnedCommission(rows: Settlement[], items: Map<number, EarningItem>) {
  const earnings = rowEarnings(rows, items)
  return round(rows.reduce((sum, row) => {
    const fee = Number(row.platform_komisyonu)
    return earned(earnings.get(row.id)?.item) && fee > 0 ? sum + fee : sum
  }, 0))
}

/** Badge and note of a history row, from the item it carries (HAKEDIS.md §3.2). */
export function settlementStatus(row: Settlement, item?: EarningItem, why?: RowEarning['why']): { label: string; meta: string | null; paid: boolean; tone: 'green' | 'amber' | 'sky' | 'gray' } {
  if (!item && why === 'unknown')
    return { label: 'Durum güncellenemedi', paid: false, tone: 'gray', meta: 'Hakediş özeti yenilenemedi; bu kaydın ödeme durumu şu an bilinmiyor' }
  if (!item && why === 'elsewhere')
    return { label: 'Ödeme yok', paid: false, tone: 'gray', meta: 'Bu randevunun hakedişi aynı randevunun diğer kaydında gösteriliyor' }
  if (!item) {
    // §3.2 gives every row without an item its note. A finished or missed appointment that earned nothing was not cancelled.
    const voided = Number(row.servis_payi) > 0 || row.durum === 'iptal' || VOIDED.test(row.senaryo || '')
    return { label: 'Ödeme yok', paid: false, tone: 'gray', meta: voided ? 'Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı' : 'Bu randevudan hakediş doğmadı' }
  }
  if (item.sinif === 'beklenen') return { label: 'Randevu sürüyor', paid: false, tone: 'sky', meta: 'İş tamamlanınca hakedişinize eklenir' }
  if (item.sinif === 'askida') return { label: 'Telafi hakkı açık', paid: false, tone: 'gray', meta: 'Müşterinin telafi hakkı sürüyor; sonuca göre belli olacak' }
  const iban = item.kanal === 'platform_iban'
  if (item.sinif === 'odendi')
    return iban
      ? { label: "IBAN'a ödendi", paid: true, tone: 'green', meta: item.odemeTarihi ? `Platform ${when(item.odemeTarihi)} tarihinde IBAN'ınıza gönderdi` : "IBAN'ınıza gönderildi" }
      : { label: 'Aktarıldı', paid: true, tone: 'green', meta: `NomuPay hesabınıza ${item.odemeTarihi ? when(item.odemeTarihi) + ' ' : ''}aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer` }
  if (iban)
    return {
      label: 'Ödeme bekliyor', paid: false, tone: 'amber',
      meta: item.asama === 'fatura_bekliyor'
        ? `Kredi ödemesi: platforma ${money(item.tutar)} (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır`
        : "Platform tarafından IBAN'ınıza ödenecek",
    }
  if (item.asama === 'itiraz_suresi')
    return { label: 'İtiraz süresi', paid: false, tone: 'sky', meta: item.tarih ? `Aktarım ${when(new Date(Date.parse(item.tarih) + 86400000).toISOString())} sonrası` : 'İtiraz süresi bitince NomuPay hesabınıza aktarılacak' }
  return { label: 'Aktarım sırada', paid: false, tone: 'amber', meta: 'NomuPay hesabınıza aktarılacak' }
}

/**
 * What a history card shows of its row: the badge and the one amount. The filters of the list read the same answer.
 * earning null: no summary, so the row as it is (the old view, as on mobile).
 */
export function settlementView(row: Settlement, earning: RowEarning | null) {
  const status = earning ? settlementStatus(row, earning.item, earning.why) : fallbackStatus(row)
  // With a summary the amount is the item's and a row without one shows none, whatever it holds.
  const share = earning ? earning.item ? earning.item.tutar : 0 : Math.max(0, rowAmount(row.servis_payi))
  return { status, share }
}
export type SettlementGroup = 'bekleyen' | 'odenen' | 'yok'
/**
 * The filter a card is listed under, from what the card shows. null: the row is not judged ('unknown'), so it is under no filter.
 * An item that is not paid waits, whatever its amount: "Randevu sürüyor" with 0 TL is not a row without a payment.
 * A cancelled row never waits: without a summary its old card still shows the share that was written.
 */
export function settlementGroup(row: Settlement, view: ReturnType<typeof settlementView>, earning: RowEarning | null): SettlementGroup | null {
  if (view.status.paid) return 'odenen'
  if (earning?.why === 'unknown') return null
  if (earning?.item) return 'bekleyen'
  return view.share <= 0 || row.durum === 'iptal' ? 'yok' : 'bekleyen'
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
  const total = Math.round(hours * 60)
  if (total < 60) return total + ' dk kaldı'
  if (total < 1440) return Math.floor(total / 60) + ' sa ' + total % 60 + ' dk kaldı'
  return Math.floor(total / 1440) + ' gün kaldı'
}

// OdemeTakibi uses the last update, unlike the ready-time basis of the detail dialog.
export function pendingDeadline(row: { updatedAt?: string; completedByService?: boolean; completedByUser?: boolean }) {
  if (!row.completedByService || row.completedByUser) return null
  const updated = Date.parse(row.updatedAt || '')
  return Number.isFinite(updated) ? updated + 86400000 : null
}
