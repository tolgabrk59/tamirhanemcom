// Mobile reference: app/(user)/OdemeTakibi.tsx (published 2026-12-16) and components/payment/OdemeTakibiKartlari.tsx.
// The server stamps commission_rate and commission_amount on each appointment.
// Strapi defaults missing or invalid paid commission rates to 10%.
// User decision of 2026-12-27, "Hakediş/kazanç hesabı ve süzgeci mobildeki gibi olsun": the earnings of the Kazanç screen
// are the sums over the rows of randevu-hesaplasmalari (settlementTotals), as the published app computes them. The app does
// not call randevu-hesaplasmalari/ozet; that summary (parseEarningsSummary) is read by the panel home only.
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
/**
 * One row of the history list, with the fields the app reads of randevu-hesaplasma (OdemeTakibi.tsx:390-410) and the
 * proxy passes on (api/mobil/route.ts, business-settlements). The earnings of the Kazanç screen are the sums over these
 * rows: see settlementTotals.
 */
export type Settlement = {
  id: number
  senaryo?: string
  /** beklemede | hesaplandi | servise_odendi | iptal (randevu-hesaplasma schema.json:99-110). */
  durum?: string
  servis_payi?: number
  platform_komisyonu?: number
  platform_kredi_faturasi?: boolean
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

// HAKEDIS.md §2: the server's summary (randevu-hesaplasmalari/ozet). Read by the panel home (PanelHome, PanelDashboard) only:
// the Kazanç screen sums its rows as the published app does, see settlementTotals.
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

// ── The earnings of the Kazanç screen: the sums over the rows, as in the published app ──────────────────────────────
// User decision of 2026-12-27, "Hakediş/kazanç hesabı ve süzgeci mobildeki gibi olsun". The published app
// (app/(user)/OdemeTakibi.tsx, 2026-12-16) reads randevu-hesaplasmalari and sums the rows; it does not call
// randevu-hesaplasmalari/ozet (the unpublished draft of web-hakedis-degisikligi does). So the web sums the rows too.
// HAKEDIS.md §3 calls these sums wrong (a refunded or unfinished appointment can count); the decision takes the app's side.

/** OdemeTakibi.tsx:392-397: parseFloat(...) || 0. */
const rowAmount = (value: unknown) => parseFloat(String(value ?? '')) || 0
/** OdemeTakibi.tsx:453 aktarildiMi. */
export const transferred = (row: Settlement) => !!row.sgate_released_at || row.durum === 'servise_odendi'

/**
 * OdemeTakibi.tsx:454-460 over the rows the list shows (visibleSettlements; the app's own filter is :413): gecerli,
 * gecmisKazanc, bekleyenOdeme, odenenToplam, toplamKomisyon. "Platform Payı" is read over every row that is not cancelled
 * and has a fee (:458-460), the rows without a share among them.
 */
export function settlementTotals(rows: Settlement[]) {
  const valid = rows.filter(row => row.durum !== 'iptal' && rowAmount(row.servis_payi) > 0)
  const sum = (list: Settlement[]) => round(list.reduce((total, row) => total + rowAmount(row.servis_payi), 0))
  return {
    total: sum(valid),
    pending: sum(valid.filter(row => !transferred(row))),
    paid: sum(valid.filter(transferred)),
    commission: round(rows.filter(row => row.durum !== 'iptal' && rowAmount(row.platform_komisyonu) > 0).reduce((total, row) => total + rowAmount(row.platform_komisyonu), 0)),
  }
}

export type SettlementStatus = { label: string; meta: string | null; paid: boolean; tone: 'green' | 'amber' | 'sky' | 'gray' }

/** OdemeTakibi.tsx:463-487 kayitDurumu: the badge and the note of a history card, from the row's own marks. */
export function settlementStatus(row: Settlement, now = Date.now()): SettlementStatus {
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

/**
 * What a history card shows of its row (GecmisKart, OdemeTakibiKartlari.tsx:331-337): the badge and the row's own share,
 * never below zero.
 */
export function settlementView(row: Settlement, now = Date.now()) {
  return { status: settlementStatus(row, now), share: Math.max(0, rowAmount(row.servis_payi)) }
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
