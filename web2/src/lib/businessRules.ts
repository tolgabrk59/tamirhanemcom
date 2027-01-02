import { formatMoney } from './homeRules'

export const CAMPAIGN_TYPES: [string, string][] = [
  ['first_wash', 'İlk Yıkama'],
  ['loyalty', 'Müdavim'],
  ['happy_hours', 'Fırsat Saati'],
  ['vip_package', 'Genel İndirim'],
]
export const CAMPAIGN_TYPE_INFO: Record<string, { label: string; subtitle: string; icon: string; gradientColors: [string, string] }> = {
  first_wash: { label: 'YENİ', subtitle: 'İlk Yıkama', icon: 'gift', gradientColors: ['#FF6B6B', '#FF8E53'] },
  loyalty: { label: 'SADAKAT', subtitle: 'Müdavim', icon: 'medal', gradientColors: ['#667eea', '#764ba2'] },
  happy_hours: { label: 'SAAT', subtitle: 'Fırsat Saati', icon: 'clock', gradientColors: ['#11998e', '#38ef7d'] },
  vip_package: { label: 'İNDİRİM', subtitle: 'İndirimler', icon: 'tag', gradientColors: ['#F093FB', '#F5576C'] },
}
export const DAY_MS = 86400000
export type VehiclePrice = { price: number; duration: number; active: boolean }
export type Pricing = Record<string, Record<string, VehiclePrice>>
export const upperTr = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase()
export const money = (n: number) => n.toLocaleString('tr-TR') + ' TL'
export function campaignPrices(pricing: Pricing | undefined, keys: string[], discountType: string, value: number, labels: Record<string, string> = {}) {
  return keys.flatMap((key) => {
    const p = pricing?.[key], preferred = p?.otomobil
    const original = Number(preferred?.active && preferred.price ? preferred.price : Object.values(p || {}).find((v) => v.active && Number(v.price) > 0)?.price || 0)
    return original > 0 ? [{ key, name: labels[key] || key, original, discounted: discountType === 'percentage' ? Math.round(original * (1 - value / 100)) : Math.max(0, original - value) }] : []
  })
}
export function campaignStatus(c: {is_active: boolean; end_date?: string}, now = Date.now()) {
  if (!c.is_active) return 'Pasif'
  return Date.parse(c.end_date || '') < now ? 'Süresi Doldu' : 'Aktif'
}

export type CampaignInput = {
  id: number
  campaign_type: string
  title: string
  description: string
  terms_conditions: string
  discount_type: string
  discount_value: number
  from: string
  to: string
  services: string[]
  loyalty_count: string
  happy_days: string[]
  happy_start: string
  happy_end: string
  hasStory: boolean
  savedStart?: string
  savedEnd?: string
}
const localDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const minutes = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}
export function campaignDay(value?: string | number) {
  if (value == null) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function campaignInstant(day: string, saved?: string) {
  return saved && saved.includes('T') && campaignDay(saved) === day ? new Date(saved) : localDay(day)
}

export const defaultCampaignDates = (now = Date.now()) => ({
  from: campaignDay(now), to: campaignDay(now + 30 * DAY_MS),
})
// Mobile limits new selections, preserving services carried across a type change.
export function canAddCampaignService(type: string | undefined, selectedCount: number) {
  return type === 'vip_package' || selectedCount < 3
}

export function campaignTime(value: string | undefined, fallback: string) {
  const match = /^(\d{1,2}):(\d{1,2})(?::|$)/.exec(value || '')
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return fallback
  return match[1].padStart(2, '0') + ':' + match[2].padStart(2, '0')
}

export function validateCampaign(c: CampaignInput, pricing: Pricing | undefined, now = Date.now()) {
  const title = upperTr(c.title.trim())
  if (!title) return 'İndirim başlığı gerekli'
  if (title.length > 35) return 'İndirim başlığı en fazla 35 karakter olabilir'
  if (c.description.length > 80) return 'Açıklama en fazla 80 karakter olabilir'
  if (!c.services.length) return 'İndirimin geçerli olacağı en az bir hizmet seçin'
  if (!(c.discount_value > 0)) return 'Geçerli bir indirim değeri girin'
  if (c.discount_type === 'percentage' && c.discount_value > 100) return "Yüzde indirim 100'den büyük olamaz"
  if (c.discount_type === 'fixed_amount') {
    const total = campaignPrices(pricing, c.services, c.discount_type, c.discount_value).reduce((n, r) => n + r.original, 0)
    if (total <= 0) return 'Sabit tutar indirimi için seçili hizmetlerde fiyat tanımlı olmalı'
    if (c.discount_value >= total) return `Sabit indirim tutarı seçili hizmetlerin toplam fiyatından (${formatMoney(total)}) düşük olmalı`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.from) || !/^\d{4}-\d{2}-\d{2}$/.test(c.to)) return 'Tarihleri kontrol edin'
  const today = new Date(now)
  if (c.from !== campaignDay(c.savedStart) && localDay(c.from) < new Date(today.getFullYear(), today.getMonth(), today.getDate())) return 'Başlangıç tarihi bugünden önce olamaz'
  if (campaignInstant(c.to, c.savedEnd) <= campaignInstant(c.from, c.savedStart)) return 'Bitiş tarihi başlangıç tarihinden sonra olmalı'
  // The backend schema: an integer from 2 to 10.
  if (c.campaign_type === 'loyalty' && !/^\d+$/.test(c.loyalty_count.trim())) return 'Müdavim yıkama sayısı 2 ile 10 arasında tam sayı olmalı'
  if (c.campaign_type === 'loyalty' && !(Number(c.loyalty_count) >= 2 && Number(c.loyalty_count) <= 10)) return 'Müdavim yıkama sayısı 2 ile 10 arasında tam sayı olmalı'
  if (c.campaign_type === 'happy_hours') {
    if (!c.happy_days.length) return 'Mutlu saatler için en az bir gün seçin'
    const s = minutes(c.happy_start), e = minutes(c.happy_end)
    if (!Number.isFinite(s) || !Number.isFinite(e) || s >= e) return 'Fırsat saati bitiş zamanı başlangıçtan sonra olmalı'
  }
  if (!c.hasStory) return 'Story görünümü oluşturun veya görsel yükleyin'
  return ''
}
/** Strapi `time` fields reject the mobile's HH:MM and require HH:mm:ss.SSS. */
export const strapiTime = (t: string) => t.slice(0, 5) + ':00.000'

export function campaignPayload(c: CampaignInput, pricing: Pricing | undefined, serviceId: number) {
  const info = CAMPAIGN_TYPE_INFO[c.campaign_type]
  const prices = campaignPrices(pricing, c.services, c.discount_type, c.discount_value)
  const original = prices.reduce((n, r) => n + r.original, 0), discounted = prices.reduce((n, r) => n + r.discounted, 0)
  const data: Record<string, unknown> = {
    service_id: serviceId,
    campaign_type: c.campaign_type,
    title: upperTr(c.title.trim()),
    description: c.description.trim() || null,
    terms_conditions: c.terms_conditions.trim() || null,
    label: info?.label || '%',
    subtitle: info?.subtitle || 'İndirim',
    icon: info?.icon || 'percent',
    gradient_start_color: info?.gradientColors[0] || '#FF6B6B',
    gradient_end_color: info?.gradientColors[1] || '#FF8E53',
    discount_type: c.discount_type,
    discount_value: c.discount_value,
    start_date: campaignInstant(c.from, c.savedStart).toISOString(),
    end_date: campaignInstant(c.to, c.savedEnd).toISOString(),
    is_active: true,
    applicable_car_wash_services: c.services,
    package_original_price: original > 0 ? original : null,
    package_discount_price: discounted > 0 ? discounted : null,
  }
  if (c.campaign_type === 'loyalty') data.loyalty_wash_count = parseInt(c.loyalty_count, 10)
  if (c.campaign_type === 'happy_hours') Object.assign(data, { happy_hours_days: c.happy_days, happy_hours_start: strapiTime(c.happy_start), happy_hours_end: strapiTime(c.happy_end) })
  return data
}
export function normalizePhone(phone: string) {
  const d = phone.replace(/[^\d]/g, '')
  if (d.length === 10) return '90' + d
  if (d.length === 11 && d.startsWith('0')) return '90' + d.slice(1)
  if (d.length === 12 && d.startsWith('90')) return d
  return null
}
/** Like mobile: +90 532 123 45 67; any other value is shown as it is saved. */
export function formatPhoneDisplay(phone: string | number | null | undefined) {
  const text = String(phone ?? '')
  const d = text.replace(/[^\d]/g, '')
  if (d.length !== 12 || !d.startsWith('90')) return text
  return `+90 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`
}
export type ProfileInput = {
  name?: string | null
  location?: string | null
  phone?: string | number | null
  latitude?: string | number | null
  longitude?: string | number | null
}
/** Both numbers or neither: 0 is a place, an empty text is not. */
function coordinates(input: ProfileInput) {
  const read = (value: ProfileInput['latitude'], limit: number) => {
    const n = value == null || String(value).trim() === '' ? NaN : Number(value)
    return Math.abs(n) <= limit ? n : null
  }
  const latitude = read(input.latitude, 90), longitude = read(input.longitude, 180)
  return latitude === null || longitude === null ? { latitude: null, longitude: null } : { latitude, longitude }
}
/** One edit window, with its strict rule: only that field is sent. */
export function profileFieldPayload(field: 'name' | 'phone' | 'location', input: ProfileInput): Record<string, unknown> {
  if (field === 'name') {
    const name = (input.name ?? '').trim()
    if (!name) throw Error('Servis adı boş olamaz.')
    return { name }
  }
  if (field === 'phone') {
    const phone = normalizePhone(String(input.phone ?? ''))
    if (!phone) throw Error('Geçerli bir telefon numarası giriniz. (Örnek: 532 123 45 67)')
    return { phone: Number(phone) }
  }
  const location = (input.location ?? '').trim()
  if (!location) throw Error('Adres boş olamaz.')
  const place = coordinates(input)
  if (place.latitude === null) throw Error('Müşterilerin sizi haritada bulabilmesi için "Mevcut Konum" ya da "Haritadan Seç" ile işletmenizin yerini belirleyin.')
  return { location, ...place }
}
/** The general Kaydet, like mobile: only the name is required. `_current` is no longer read; callers may drop it.
 * Price and rating are left out on purpose: the backend owner filter (api/service/controllers/service.js:6-13 SAHIP_DUZENLEYEBILIR) has neither. */
export function profilePayload(input: ProfileInput, _current?: unknown): Record<string, unknown> {
  return {
    ...profileFieldPayload('name', input),
    location: (input.location ?? '').trim(),
    phone: null,
    ...(String(input.phone ?? '').trim() ? profileFieldPayload('phone', input) : {}),
    ...coordinates(input),
  }
}
export function workingHoursPayload(entries: { key: string; label: string; open: string; close: string; closed: boolean }[]) {
  const open = entries.filter((e) => !e.closed)
  if (!open.length) throw Error('En az bir gün açık olmalı — aksi halde hiç randevu alamazsınız.')
  for (const e of open) {
    const o = minutes(e.open), c = minutes(e.close)
    if (!Number.isFinite(o) || !Number.isFinite(c)) throw Error(`${e.label} için saat biçimi geçersiz.`)
    if (o === c) throw Error(`${e.label}: açılış ve kapanış aynı olamaz.`)
  }
  return Object.fromEntries(entries.map((e) => [e.key, e.closed ? { open: null, close: null, closed: true } : { open: e.open.slice(0, 5) + ':00.000', close: e.close.slice(0, 5) + ':00.000', closed: false }]))
}
export function pricingPayload(current: Pricing | undefined, edits: { type: string; key: string; price: string; duration: string }[], labels: Record<string, string> = {}) {
  const out: Pricing = JSON.parse(JSON.stringify(current || {}))
  for (const e of edits) {
    const saved = current?.[e.key]?.[e.type]
    const price = Number(e.price)
    const duration = e.duration.trim() === '' ? saved?.duration || 30 : Number(e.duration)
    const name = labels[e.key] || e.key
    if (!Number.isFinite(price)) throw Error(`${name}: Geçerli bir fiyat girin`)
    if (price < 0) throw Error(`${name}: Fiyat negatif olamaz`)
    if (!Number.isInteger(duration) || duration <= 0) throw Error(`${name}: Süre 1 dk veya daha fazla olmalı`)
    if (price > 0 || saved) out[e.key] = { ...out[e.key], [e.type]: { price, duration, active: price > 0 } }
  }
  return out
}
export type PricingDraft = Record<string, { price?: string; duration?: string }>

export function editedPricing(current: Pricing | undefined, draft: PricingDraft, labels: Record<string, string>, only?: string) {
  const edits = Object.entries(draft).filter(([ref]) => !only || ref === only).map(([ref, d]) => {
    const [type, key] = ref.split('.')
    const saved = current?.[key]?.[type]
    return { type, key, price: d.price ?? String(saved?.price ?? ''), duration: d.duration ?? String(saved?.duration ?? '') }
  })
  return pricingPayload(current, edits, labels)
}

export function withoutServiceDraft(draft: PricingDraft, key: string) {
  return Object.fromEntries(Object.entries(draft).filter(([ref]) => ref.split('.')[1] !== key))
}

export function pricingForAll(current: Pricing | undefined, key: string, types: string[]) {
  const template = current?.[key]?.otomobil
  if (!template || !(template.price > 0)) throw Error('Önce otomobil fiyatını girin')
  const out: Pricing = JSON.parse(JSON.stringify(current || {}))
  out[key] = { ...out[key] }
  for (const t of types) out[key][t] = { price: template.price, duration: template.duration || 30, active: true }
  return out
}
export function pricingWithout(current: Pricing | undefined, key: string) {
  const out: Pricing = { ...(current || {}) }
  delete out[key]
  return out
}
export type Media = { id: number; url?: string; attributes?: { url?: string } }
export function mediaList(v: unknown): Media[] {
  const raw = (v as { data?: unknown })?.data !== undefined ? (v as { data: unknown }).data : v
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((m): m is Media => !!m && typeof m === 'object' && 'id' in m)
}
export const mediaUrl = (m: Media) => {
  const u = m.url || m.attributes?.url || ''
  return u.startsWith('http') ? u : 'https://api.tamirhanem.com' + u
}
export function galleryAfterAdd(existing: Media[], added: number[]) {
  const ids = [...existing.map((m) => m.id), ...added]
  if (ids.length > 30) throw Error('Galeri en fazla 30 fotoğraf olabilir.')
  return ids
}

/**
 * What an amount field keeps while a person types: their own text, without letters, spaces and currency signs.
 * It is never rewritten into a number here, so typing key by key and pasting end in the same text.
 * The minus sign stays: parseAmount refuses it, it must not vanish and leave a positive amount behind.
 */
export const amountText = (text: string) => text.replace(/[^0-9.,-]/g, '')

const GROUPED = /^[1-9]\d{0,2}(\.\d{3})+$/
/**
 * The one reading of a typed amount (prices, service discounts, campaigns); null: not an amount, nothing may be saved.
 * A comma is the decimal mark. Dots are thousands only as full groups of three after a first group of 1-3 digits
 * that does not start with 0 ("1.500" is 1500, "1.234.567,89" is 1234567.89); one other dot is a decimal mark
 * ("250.5", "0.5", "12.50"). A dot after the comma, two commas, a minus sign and an empty text are not amounts.
 */
export function parseAmount(text: string): number | null {
  const raw = text.trim()
  if (!/^[0-9.,]+$/.test(raw)) return null
  const parts = raw.split(',')
  if (parts.length > 2) return null
  const [whole, fraction] = parts
  let digits: string
  if (GROUPED.test(whole)) digits = whole.replace(/\./g, '')
  else if (/^\d+$/.test(whole)) digits = whole
  // Without a comma one dot between digits is the decimal mark.
  else if (fraction === undefined && /^\d+\.\d+$/.test(whole)) digits = whole
  else return null
  if (fraction !== undefined && !/^\d*$/.test(fraction)) return null
  const value = Number(fraction ? digits + '.' + fraction : digits)
  return Number.isFinite(value) ? value : null
}
/** A saved amount as the text of its field: the comma keeps a saved 1.234 from being read back as 1234. */
export const amountInput = (value: number | string | null | undefined) => {
  const n = value == null || value === '' ? NaN : Number(value)
  return Number.isFinite(n) && n >= 0 ? String(n).replace('.', ',') : ''
}
