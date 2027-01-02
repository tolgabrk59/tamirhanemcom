// Mobile reference: types/odemeDurumu.ts, components/payment/OdemeIadeKarti.tsx, OdemeParcalari.tsx,
// OdemeDurumuSheet.tsx, utils/carwashStatusHelpers.ts (getCompletionDeadlineMs) and the timers in CarWashMyAppointments.tsx.
export type PaymentStep = { key: string; label: string; durum: 'tamam' | 'aktif' | 'bekliyor' | 'durdu'; zaman: string | null; not: string | null }
export type CancelPreview = {
  dilim: 'onaysiz' | '24+' | '6-24' | '3-6' | '<3' | 'telafi'
  yuzde: number; iade: number; kesinti: number; telafi: boolean; arac: 'kart' | 'kredi'; aciklama: string
}
export type Refund = { tutar: number; yuzde: number | null; arac: 'kart' | 'kredi'; durum: 'tamamlandi' | 'baslatildi' | 'secim_bekliyor' | 'yok'; sure: string; kesinti: number }
export type PaymentStatus = {
  rol: 'servis' | 'musteri'
  odemeAraci: 'kart' | 'kredi' | 'saha'
  kanal: 'nomupay' | 'platform_iban' | null
  asama: string; baslik: string; aciklama: string
  adimlar: PaymentStep[]
  tutarlar: { liste: number; kampanya: number; odenen: number; platformPayi?: number; platformOrani?: number; servisPayi?: number; ozelFiyat?: boolean; kesin?: boolean } | null
  geriSayim: { hedef: string; etiket: string } | null
  iade: Refund | null
  iptalOnizleme: CancelPreview | null
  durduruldu: { neden: string } | null
  kesinti?: { toplam: number; servisPayi: number; platformPayi: number } | null
}
export function matchesPaymentRole(value:unknown,role:PaymentStatus['rol']):value is PaymentStatus {
  if(!value || typeof value!=='object')return false
  const data=value as Partial<PaymentStatus>
  return data.rol===role && ['kart','saha','kredi'].includes(data.odemeAraci || '') &&
    typeof data.baslik==='string' && Array.isArray(data.adimlar) &&
    data.adimlar.every(step=>step && typeof step==='object' && typeof step.label==='string' && typeof step.key==='string')
}
/** Stages the server gives the business when the appointment pays nothing (odemeDurumu.js: cancelled, refunded, moved to a rebooking). */
const NO_PAYMENT_STAGES = ['kapandi', 'iade_baslatildi', 'iade_tamamlandi', 'telafi_kok']
/**
 * Business view: nothing is paid for this appointment, so no amount, channel or breakdown belongs beside its title.
 * tutarlar still carries the estimate then, and tutarlar.kesin says nothing about it. A cut share is a payment.
 * The customer view is never this case: there 'kapandi' is a completed payment.
 */
export function ownerHasNoPayment(d: Pick<PaymentStatus, 'rol' | 'asama' | 'kesinti'>) {
  return d.rol === 'servis' && NO_PAYMENT_STAGES.includes(d.asama) && !(Number(d.kesinti?.servisPayi) > 0)
}
export type PaymentAppointment = {
  id: number; status: string; appointmentDate?: string; timeSlot?: string; price?: number; paymentMethod?: string | null
  commission?: number; guaranteed?: boolean; deposit?: number; createdAt?: string; updatedAt?: string
  started?: string | null; received?: string | null; readyAt?: string | null; deliveredAt?: string | null; completedAt?: string | null
  estimatedCompletion?: string | null; estimated?: number | null; completedByService?: boolean; completedByUser?: boolean
}
export const CARD_REFUND_TEXT = 'İade 10 iş günü içinde başlatılır; bankanıza yansıması 5–15 iş günü sürebilir.'
export const CANCEL_BANDS = [
  { key: '24+', ust: '24 sa+', alt: 'Tam iade' },
  { key: '6-24', ust: '6–24 sa', alt: '%70' },
  { key: '3-6', ust: '3–6 sa', alt: '%50' },
  { key: '<3', ust: '< 3 sa', alt: 'Telafi' },
] as const
export const COMPLETION_STATES = ['Onaylandı', 'İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor']
const HOUR = 3600000

export function money(n: number | null | undefined) {
  return (Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
}
export function startMs(a: { appointmentDate?: string; timeSlot?: string }) {
  if (!a.appointmentDate) return NaN
  return Date.parse(String(a.appointmentDate).slice(0, 10) + 'T' + (a.timeSlot || '00:00').split('-')[0].slice(0, 5) + ':00+03:00')
}
/** Lead-gen (pay at the business): no in-app payment method and no commission. */
export function isLeadGen(a: PaymentAppointment) {
  return a.paymentMethod == null && Number(a.commission || 0) === 0
}
export type OwnerPriceFields = {
  originalPrice?: number | null
  campaignDiscount?: number
  walletDiscount?: number
  replacement?: boolean
  transferred?: boolean
  creditServiceAmount?: number | null
}

// CarWashMyAppointments uses the recorded amounts, independently of settlement history.
export function ownerCardPrice(a: PaymentAppointment & OwnerPriceFields) {
  const cancelled = a.status === 'İptal' || a.status === 'Reddedildi'
  const wallet = a.paymentMethod === 'wallet'
  const gross = a.replacement || a.originalPrice == null
    ? Number(a.price ?? 0)
    : Number((Math.max(0, a.originalPrice - (a.campaignDiscount || 0))
      - (wallet ? a.walletDiscount || 0 : 0) + (a.guaranteed ? 100 : 0)).toFixed(2))
  const free = !!a.replacement && gross === 0 && !cancelled
  const lead = isLeadGen(a)
  let net = Math.max(0, Number((gross - (a.commission || 0)).toFixed(2)))
  if (lead) net = gross
  else if (wallet && a.creditServiceAmount != null && !free) net = a.creditServiceAmount
  if (a.transferred || (a.replacement && cancelled)) net = 0
  return { label: lead ? 'Anlaşılan Fiyat' : 'Net Tutar', net, free, cancelled }
}

export function shortStatus(d: PaymentStatus) {
  if (d.durduruldu) return d.durduruldu.neden
  const p = d.iptalOnizleme
  if (p) {
    if (p.dilim === 'onaysiz' || p.dilim === '24+') return 'şimdi iptal ederseniz tam iade'
    if (p.dilim === '<3') return 'iptalde iade yok, telafi hakkı var'
    if (p.dilim === 'telafi') return 'telafi randevusu; iptalde hak yanar'
    return 'iptalde %' + p.yuzde + ' iade ya da telafi'
  }
  if (d.asama === 'itiraz_suresi') return 'süre dolunca ödeme işletmeye aktarılır'
  if (d.asama === 'kapandi') return 'işletmeye aktarıldı'
  if (d.asama === 'telafi_kok') return 'ek ödeme yok'
  return 'ödeme hizmet bitene kadar güvende'
}
/** Customer strip: only while the money's state changes with time (under 24 h to an approved appointment, or objection period). */
export function stripVisible(a: PaymentAppointment, d: PaymentStatus | null, now = Date.now()) {
  if (['İptal', 'Reddedildi', 'Kullanıcı Gelmedi'].includes(a.status)) return false
  if (d ? d.odemeAraci === 'saha' : isLeadGen(a)) return false
  if (d) return (d.asama === 'itiraz_suresi' && !d.durduruldu) || (!!d.iptalOnizleme && ['6-24', '3-6', '<3'].includes(d.iptalOnizleme.dilim))
  const hours = (startMs(a) - now) / HOUR
  return a.status === 'Onaylandı' && Number.isFinite(hours) && hours < 24 && hours > -0.5
}
export function stripText(a: PaymentAppointment, d: PaymentStatus | null) {
  const credit = d ? d.odemeAraci === 'kredi' : a.paymentMethod === 'wallet'
  const local = Math.max(0, Number(a.price || 0) - (a.guaranteed ? Number(a.deposit || 0) : 0))
  const paid = d?.tutarlar ? d.tutarlar.odenen : local
  return [paid > 0 ? 'Ödenen ' + money(paid) : null, credit ? 'Platform kredisi' : 'Kart', d ? shortStatus(d) : 'ödeme bilgisi alınıyor'].filter(Boolean).join(' · ')
}
export function stripTone(d: PaymentStatus | null) {
  return d?.durduruldu ? 'stop' : d?.iptalOnizleme?.dilim === '<3' ? 'warn' : 'default'
}
export function stripBadge(d: PaymentStatus | null, countdown: string | null) {
  if (!d) return null
  if (d.geriSayim && countdown) return { label: d.asama === 'itiraz_suresi' ? 'SÜRE' : 'KALAN', value: countdown }
  const p = d.iptalOnizleme
  if (p) return { label: 'ŞİMDİ İPTAL', value: p.yuzde === 100 ? 'Tam iade' : p.iade > 0 ? money(p.iade) : 'İade yok' }
  return null
}
export function remainingText(ms: number) {
  if (ms <= 0) return 'Süre doldu'
  const s = Math.floor(ms / 1000), day = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  if (day > 0) return day + ' gün ' + h + ' sa'
  const p = (n: number) => String(n).padStart(2, '0')
  return p(h) + ':' + p(m) + ':' + p(s % 60)
}
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
/** Istanbul wall clock, like the app (fixed +03:00). */
export function stepTime(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return null
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const local = (ms: number) => new Date(ms + 3 * HOUR)
  const d = local(t), day = (x: Date) => Math.floor(x.getTime() / 86400000)
  const hm = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0')
  const diff = day(d) - day(local(now))
  if (diff === 0) return 'Bugün ' + hm
  if (diff === 1) return 'Yarın ' + hm
  if (diff === -1) return 'Dün ' + hm
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + hm
}
export function stepState(durum: PaymentStep['durum']) {
  return durum === 'tamam' ? 'tamamlandı' : durum === 'aktif' ? 'şu anki adım' : durum === 'durdu' ? 'durduruldu' : 'bekliyor'
}
export function refundState(durum: Refund['durum']) {
  return durum === 'tamamlandi' ? 'İade edildi' : durum === 'baslatildi' ? 'İade başlatıldı' : durum === 'secim_bekliyor' ? 'Seçiminiz bekleniyor' : 'İade yok'
}
/** Same rule as the backend auto-complete job: ready + 48 h; received + 24 h; only the business confirmed: ready + 24 h. */
export function completionDeadline(a: PaymentAppointment) {
  const received = a.received ? Date.parse(a.received) : 0
  const ready = Date.parse(a.readyAt || a.estimatedCompletion || a.updatedAt || '')
  if (!ready || Number.isNaN(ready)) return 0
  let deadline = ready + 48 * HOUR
  if (received && !Number.isNaN(received)) deadline = Math.min(deadline, received + 24 * HOUR)
  else if (a.completedByService && !a.completedByUser) deadline = Math.min(deadline, ready + 24 * HOUR)
  return deadline
}
/** Business view: the appointment's own steps with their times. */
export function appointmentSteps(a: PaymentAppointment): PaymentStep[] {
  const s = a.status, cancelled = ['İptal', 'Reddedildi'].includes(s)
  const approved = !['Beklemede', 'Tarih Belirlendi', 'Ön Onaylı'].includes(s) && !cancelled
  const begin = a.received || a.started || null
  const started = !!begin || ['İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor', 'Tamamlandı'].includes(s)
  const ready = !!a.readyAt || ['Araç Hazır', 'Tamamlama Bekleniyor', 'Tamamlandı'].includes(s)
  const handed = !!a.completedByService || s === 'Tamamlandı'
  const done = s === 'Tamamlandı'
  const raw = [
    { key: 'talep', label: 'Randevu talebi alındı', ok: true, zaman: a.createdAt || null, not: null as string | null },
    { key: 'onay', label: approved ? 'Randevu onaylandı' : 'Randevunun onaylanması', ok: approved, zaman: null, not: null },
    { key: 'basla', label: started ? 'Araç teslim alındı, işlem başladı' : 'Aracın teslim alınması', ok: started, zaman: begin, not: null },
    { key: 'hazir', label: ready ? 'Araç hazır' : 'Aracın hazır olması', ok: ready, zaman: a.readyAt || null, not: null },
    { key: 'teslim', label: handed ? 'Aracı teslim ettiniz' : 'Aracın müşteriye teslimi', ok: handed, zaman: a.deliveredAt || null, not: !handed && ready ? 'Teslim edince "Teslim Ettim"e basın' : null },
    { key: 'tamam', label: done ? 'Randevu tamamlandı' : 'Randevunun tamamlanması', ok: done, zaman: a.completedAt || null, not: !done && handed && !a.completedByUser ? 'Müşteri onaylayınca ya da süre dolunca tamamlanır' : null },
  ]
  let active = false
  return raw.map((r) => {
    let durum: PaymentStep['durum'] = r.ok ? 'tamam' : 'bekliyor'
    if (!r.ok && !active && !cancelled) { durum = 'aktif'; active = true }
    return { key: r.key, label: r.label, durum, zaman: r.zaman, not: r.not }
  })
}
export function completionRules(a: PaymentAppointment) {
  const both = !!a.completedByService && !!a.completedByUser, onlyService = !!a.completedByService && !a.completedByUser
  const active = both ? 0 : onlyService ? 1 : 2
  return [
    { title: 'İki taraf onaylarsa', time: 'Hemen' },
    { title: 'Yalnız siz onaylarsanız', time: 'En geç 24 saat' },
    { title: 'Kimse onaylamazsa', time: a.received ? 'Teslimden 24 saat sonra' : 'Araç hazırdan 48 saat sonra' },
  ].map((r, i) => ({ ...r, now: i === active }))
}
export function rate(n?: number) {
  if (n == null) return '10'
  return Number.isInteger(n) ? String(n) : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
}
/** Business: when the automatic "process is late" report is due (30 min after an approved appointment's time). null = never. */
export function delayReportAt(a: PaymentAppointment) {
  if (a.status !== 'Onaylandı' || a.completedByService) return null
  const t = startMs({...a, timeSlot: a.timeSlot || '09:00'})
  return Number.isFinite(t) ? t + 30 * 60000 : null
}
/** Business: when a started job with an estimated duration turns into "Araç Hazır" automatically. null = never. */
export function autoReadyAt(a: PaymentAppointment) {
  if (a.status !== 'İşlem Başladı' || a.completedByService || !a.estimated || !a.started) return null
  const t = Date.parse(a.started)
  const minutes=Number(a.estimated)
  if(!Number.isFinite(t) || !Number.isFinite(minutes) || minutes<=0)return null
  const end=a.estimatedCompletion ? Date.parse(a.estimatedCompletion) : t+minutes*60000
  return Number.isFinite(end) && end>t ? end : null
}

export function extensionPlan(a: PaymentAppointment, extra:number, now:number){
  const end=autoReadyAt(a)
  if(end===null || !a.started)return null
  const start=Date.parse(a.started)
  const base=Math.max(end,now)
  const max=Math.max(0,Math.floor((start+480*60000-base)/60000))
  const valid=Number.isInteger(extra) && extra>=5 && extra<=max
  return {end,max,valid,next:valid?base+extra*60000:null}
}
/** Ids to preload in one request (mobile primeOdemeDurumu): at most 40, customers skip cancelled/rejected/no-show. */
export function primeIds(rows: { id: number; status: string }[], owner: boolean) {
  return rows.filter((a) => owner || !['İptal', 'Reddedildi', 'Kullanıcı Gelmedi'].includes(a.status)).slice(0, 40).map((a) => a.id)
}
