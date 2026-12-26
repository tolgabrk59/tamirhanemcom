// Pure rules of the car-wash home page (/oto-yikama), ported from the mobile CarWashHome screen
// and its WeatherSection, LiveAppointmentCard, LoyaltyBubble and useActiveCarWashAppointments parts.
import { campaignEligibility as checkCampaign, campaignContext as buildContext, hizmetleriAra, trSade } from './discovery'
import { SERVICE_LABELS } from './washCatalog'

export type LatLng = { latitude: number; longitude: number }
type Price = { price?: number; active?: boolean }
export type Pricing = Record<string, Record<string, Price | undefined> | undefined> | null | undefined
export type HomeService = {
  id: number
  name: string
  rating: number | null
  reviewCount: number
  latitude?: number
  longitude?: number
  distance?: number
  byRoad?: boolean
  district: string
  image: string | null
  available?: boolean | null
  ornekIsletme?: boolean
  pricing?: Pricing
  has_parking?: boolean | null
  has_wifi?: boolean | null
  has_tea_coffee?: boolean | null
  accepts_credit_card?: boolean | null
}

// ---- formatting ----
/** formatCWMoney: "300,00 ₺" */
export function formatMoney(amount: number | null | undefined): string {
  const safe = typeof amount === 'number' && !isNaN(amount) ? amount : 0
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safe) + ' ₺'
}
/** A business without reviews shows "Yeni", never a number; ratings use the Turkish decimal comma. */
export function ratingText(rating?: number | null, reviewCount?: number | null): string {
  if (!(Number(reviewCount ?? 0) > 0)) return 'Yeni'
  if (rating === null || rating === undefined || !Number.isFinite(rating)) return '-'
  return rating.toFixed(1).replace('.', ',')
}
export function formatDistance(km?: number | null): string {
  if (km === null || km === undefined || !Number.isFinite(km) || km < 0) return '-'
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`
  return `${km.toFixed(1).replace('.', ',')} km`
}
export function distanceText(distance?: number | null, byRoad = false): string {
  return distance == null ? '' : (byRoad ? '' : '≈ ') + formatDistance(distance)
}

// ---- service feed ----
export function haversineKm(user: LatLng | null | undefined, lat: unknown, lng: unknown): number | undefined {
  if (!user) return undefined
  const sLat = typeof lat === 'number' ? lat : parseFloat(String(lat))
  const sLng = typeof lng === 'number' ? lng : parseFloat(String(lng))
  if (!isFinite(sLat) || !isFinite(sLng) || sLat === 0 || sLng === 0) return undefined
  const toRad = (v: number) => (v * Math.PI) / 180
  const dLat = toRad(sLat - user.latitude)
  const dLon = toRad(sLng - user.longitude)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(user.latitude)) * Math.cos(toRad(sLat)) * Math.sin(dLon / 2) ** 2
  return 6371 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}
export function withDistances<T extends { id?: number; latitude?: number; longitude?: number; distance?: number }>(
  list: T[], user: LatLng | null, roads?: Map<number,{km:number|null}>,
): T[] {
  return list.map(s => {
    const road = s.id && user ? roads?.get(s.id)?.km : null
    return { ...s, byRoad:road != null, distance:road ?? haversineKm(user, s.latitude, s.longitude) }
  })
}
/** "En Yakın Servisler": nearest first, unknown distance last; without a location the list order is kept. */
export function nearestServices<T extends { distance?: number }>(list: T[], limit = 6): T[] {
  return [...list].sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)).slice(0, limit)
}
/** "En Beğenilenler": rating of at least 4.0, highest first. */
export function topRatedServices<T extends { rating: number | null }>(list: T[], limit = 10): T[] {
  return list.filter((s) => Number(s.rating) >= 4.0).sort((a, b) => Number(b.rating) - Number(a.rating)).slice(0, limit)
}

// ---- categories ("Hizmetler") ----
/** Category ids 3150-3164 in display order with their pricing keys. */
export const HOME_CATEGORIES: { id: number; key: string; name: string }[] = [
  'dis_yikama', 'ic_temizlik', 'ic_dis_yikama', 'detayli_temizlik', 'motor_yikama', 'koltuk_yikama', 'tavan_doseme', 'jant_temizligi',
  'far_parlatma', 'pasta_cila', 'seramik_kaplama', 'boya_koruma', 'cam_filmi', 'koku_giderme', 'antibakteriyel',
].map((key, i) => ({ id: 3150 + i, key, name: SERVICE_LABELS[key] || key }))
/** Lowest price of the category among all businesses and vehicle types; rows switched off are skipped. */
export function categoryStartingPrice(services: { pricing?: Pricing }[], key: string): number | null {
  let min: number | null = null
  for (const service of services) {
    const row = service.pricing?.[key]
    if (!row || typeof row !== 'object') continue
    for (const p of Object.values(row)) {
      if (!p || typeof p.price !== 'number' || !(p.price > 0) || p.active === false) continue
      if (min === null || p.price < min) min = p.price
    }
  }
  return min
}
export type HomeCategory = { id: number; key: string; name: string; icon: string | null; startingPrice: number | null }
/** Only ids with a pricing key are linked (a card without one would open the wrong list); no such id at all: the 15 defaults, as on mobile. */
export function homeCategories(fromApi: { id: number; name?: string; icon?: string | null }[], services: { pricing?: Pricing }[]): HomeCategory[] {
  const known = HOME_CATEGORIES.filter((c) => fromApi.some((a) => a.id === c.id))
  return (known.length ? known : HOME_CATEGORIES).map((c) => {
    const api = fromApi.find((a) => a.id === c.id)
    return { id: c.id, key: c.key, name: api?.name || c.name, icon: api?.icon || null, startingPrice: categoryStartingPrice(services, c.key) }
  })
}

// ---- campaigns ----
export type Campaign = {
  id: number
  campaignType: string
  title: string
  discountType: 'percentage' | 'fixed_amount'
  discountValue: number
  applicableServices: string[]
  applicableVehicleTypes?: string[]
  maxDiscountAmount?: number | null
  minOrderAmount?: number
  happyHoursDays?: string[]
  happyHoursStart?: string | null
  happyHoursEnd?: string | null
  loyaltyWashCount?: number | null
  endDate?: string
  activeNow?: boolean
}
type Raw = Record<string, unknown>
/** Accepts both the camelCase (services-with-campaigns) and the snake_case (grouped, type) payloads. */
export function normalizeCampaign(raw: Raw): Campaign {
  const pick = (a: string, b: string) => (raw[a] !== undefined ? raw[a] : raw[b])
  return {
    id: Number(raw.id),
    campaignType: String(pick('campaignType', 'campaign_type') || 'discount'),
    title: String(raw.title || ''),
    discountType: pick('discountType', 'discount_type') === 'fixed_amount' ? 'fixed_amount' : 'percentage',
    discountValue: Number(pick('discountValue', 'discount_value') ?? 0) || 0,
    applicableServices: (pick('applicableServices', 'applicable_car_wash_services') as string[] | null) || [],
    applicableVehicleTypes: (pick('applicableVehicleTypes', 'applicable_vehicle_types') as string[] | null) || undefined,
    maxDiscountAmount: pick('maxDiscountAmount', 'max_discount_amount') as number | null | undefined,
    minOrderAmount: pick('minOrderAmount', 'min_order_amount') as number | undefined,
    happyHoursDays: (pick('happyHoursDays', 'happy_hours_days') as string[] | null) || undefined,
    happyHoursStart: pick('happyHoursStart', 'happy_hours_start') as string | null | undefined,
    happyHoursEnd: pick('happyHoursEnd', 'happy_hours_end') as string | null | undefined,
    loyaltyWashCount: pick('loyaltyWashCount', 'loyalty_wash_count') as number | null | undefined,
    endDate: pick('endDate', 'end_date') as string | undefined,
    activeNow: raw.activeNow as boolean | undefined,
  }
}
export type CampaignContext = { firstWashUsed: Set<number>; washCounts: Map<number, number>; rewards: Map<number, number> }
/** Built from service-user-wash-counts/my-all-service-stats. */
export function campaignContext(services: Raw[]): CampaignContext {
  return buildContext(services)
}
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
function minutesOf(t: string | null | undefined): number | null {
  if (!t) return null
  const parts = String(t).split(':')
  const h = parseInt(parts[0], 10)
  const m = parts.length >= 2 ? parseInt(parts[1], 10) : 0
  if (isNaN(h) || isNaN(m) || h < 0 || h > 24 || m < 0 || m > 59) return null
  return h * 60 + m
}
export function campaignTimeActive(c: Campaign, at = new Date()): boolean {
  if (c.campaignType !== 'happy_hours') return true
  const days = c.happyHoursDays || []
  if (days.length > 0 && !days.includes(DAY_NAMES[at.getDay()])) return false
  const s = minutesOf(c.happyHoursStart), e = minutesOf(c.happyHoursEnd)
  if (s == null || e == null) return true
  const cur = at.getHours() * 60 + at.getMinutes()
  return e >= s ? cur >= s && cur <= e : cur >= s || cur <= e
}
export type Eligibility = { eligible: boolean; reason: string | null }
export function campaignEligibility(c: Campaign, serviceId: number, ctx: CampaignContext | null, at = new Date()): Eligibility {
  return checkCampaign({campaign_type:c.campaignType,loyalty_wash_count:c.loyaltyWashCount,
    happy_hours_start:c.happyHoursStart,happy_hours_end:c.happyHoursEnd,happy_hours_days:c.happyHoursDays},serviceId,ctx,at)
}
/** Per-service discount: only the applicable services are reduced; cap and minimum order are honoured. */
export function applyCampaign(c: Campaign, keys: string[], pricing: Pricing, vehicleType: string): { original: number; final: number; savings: number } {
  const applicableSet = new Set(c.applicableServices || [])
  const rows: { price: number; applicable: boolean }[] = []
  let original = 0, applicableTotal = 0
  for (const key of keys) {
    const p = pricing?.[key]?.[vehicleType]
    const price = p && p.active && (p.price ?? 0) > 0 ? (p.price as number) : 0
    if (price <= 0) continue
    const applicable = applicableSet.size === 0 || applicableSet.has(key)
    rows.push({ price, applicable })
    original += price
    if (applicable) applicableTotal += price
  }
  let final = 0
  const cap = Math.min(c.discountValue, applicableTotal)
  for (const r of rows) {
    if (!r.applicable) final += r.price
    else if (c.discountType === 'percentage') final += +(r.price * (1 - c.discountValue / 100)).toFixed(2)
    else final += applicableTotal > 0 ? Math.max(0, +(r.price - (r.price / applicableTotal) * cap).toFixed(2)) : r.price
  }
  if (c.maxDiscountAmount && c.maxDiscountAmount > 0 && original - final > c.maxDiscountAmount) final = original - c.maxDiscountAmount
  if (c.minOrderAmount && original < c.minOrderAmount) final = original
  return { original: +original.toFixed(2), final: +final.toFixed(2), savings: +(original - final).toFixed(2) }
}
export type StartingFrom = { original: number; final: number }
/**
 * "₺X'den başlayan" on a discounted card: exterior wash for a car, with the best campaign the user can use.
 * No active exterior-wash price or no campaigns gives no line at all.
 */
export function discountedStartingFrom(pricing: Pricing, campaigns: Campaign[], serviceId: number, ctx: CampaignContext | null, at = new Date()): StartingFrom | null {
  const dis = pricing?.dis_yikama?.otomobil
  if (!dis?.active || !((dis.price ?? 0) > 0) || !campaigns.length) return null
  let best: { original: number; final: number; savings: number } | null = null
  for (const c of campaigns) {
    if (c.applicableVehicleTypes?.length && !c.applicableVehicleTypes.includes('otomobil')) continue
    if (!campaignEligibility(c, serviceId, ctx, at).eligible) continue
    const applied = applyCampaign(c, ['dis_yikama'], pricing, 'otomobil')
    if (applied.savings > 0 && (!best || applied.savings > best.savings)) best = applied
  }
  return best ? { original: best.original, final: best.final } : { original: dis.price as number, final: dis.price as number }
}
export type Discounted = HomeService & {
  discountType?: string
  discountPercentage: number
  discountAmount: number
  campaignCount: number
  campaigns: Campaign[]
  startingFrom?: StartingFrom | null
}
/** "2 fırsat · en çok %20" or "%20 indirim" */
export function discountBadge(item: Pick<Discounted, 'discountType' | 'discountPercentage' | 'discountAmount' | 'campaignCount' | 'campaigns'>): string {
  const count = item.campaignCount || 1
  const bestPercent = Math.max(item.discountType === 'percentage' ? item.discountPercentage || 0 : 0, ...item.campaigns.filter((c) => c.discountType === 'percentage').map((c) => c.discountValue || 0))
  const bestAmount = Math.max(item.discountType === 'fixed_amount' ? item.discountAmount || 0 : 0, ...item.campaigns.filter((c) => c.discountType === 'fixed_amount').map((c) => c.discountValue || 0))
  const best = bestPercent > 0 ? `%${bestPercent}` : formatMoney(bestAmount)
  return count > 1 ? `${count} fırsat · en çok ${best}` : `${best} indirim`
}
export function campaignTypeLabel(type: string): string {
  return type === 'first_wash' ? 'İlk Yıkama Fırsatı' : type === 'loyalty' ? 'Müdavim İndirimi' : type === 'happy_hours' ? 'Fırsat Saati' : type === 'vip_package' ? 'Hizmet İndirimi' : 'Özel İndirim'
}
export function discountText(c: Pick<Campaign, 'discountType' | 'discountValue'>): string {
  return c.discountType === 'percentage' ? `%${c.discountValue}` : formatMoney(c.discountValue)
}
const DAY_LABELS: Record<string, string> = { monday: 'Pzt', tuesday: 'Sal', wednesday: 'Çar', thursday: 'Per', friday: 'Cum', saturday: 'Cmt', sunday: 'Paz' }
/** Happy-hours window line, e.g. "Pzt, Sal 14:00-16:00" or "Her gün 10:00-12:00". */
export function happyWindow(c: Campaign): string | null {
  if (c.campaignType !== 'happy_hours') return null
  const days = c.happyHoursDays || []
  const start = c.happyHoursStart ? String(c.happyHoursStart).slice(0, 5) : null
  const end = c.happyHoursEnd ? String(c.happyHoursEnd).slice(0, 5) : null
  if (!start && days.length === 0) return null
  const daysText = days.length > 0 && days.length < 7 ? days.map((d) => DAY_LABELS[d] || d).join(', ') : 'Her gün'
  return daysText + (start && end ? ` ${start}-${end}` : '')
}
/** Live state of a happy-hours campaign on the Turkish clock: inside today's window, before it, or neither. */
export function happyState(c: Campaign, at = Date.now()): 'active' | 'soon' | null {
  if (c.campaignType !== 'happy_hours' || (c.endDate && !(Date.parse(c.endDate) > at))) return null
  const local = new Date(at + 3 * 3600000)
  const days = c.happyHoursDays || []
  if (days.length > 0 && !days.includes(DAY_NAMES[local.getUTCDay()])) return null
  const s = minutesOf(c.happyHoursStart), e = minutesOf(c.happyHoursEnd)
  if (s == null || e == null) return 'active'
  const cur = local.getUTCHours() * 60 + local.getUTCMinutes()
  if (e >= s ? cur >= s && cur <= e : cur >= s || cur <= e) return 'active'
  return cur < s ? 'soon' : null
}
export function serviceNames(keys: string[] | undefined): string {
  return (keys || []).map((k) => SERVICE_LABELS[k] || k).join(', ')
}
/** Campaign rounds ("Flaş İndirimler"): the four fixed types; texts never come from the server. */
export const ROUND_TYPES = ['first_wash', 'loyalty', 'happy_hours', 'vip_package'] as const
export const ROUND_INFO: Record<string, { label: string; subtitle: string }> = {
  first_wash: { label: 'YENİ', subtitle: 'İlk Yıkama' },
  loyalty: { label: 'SADAKAT', subtitle: 'Müdavim' },
  happy_hours: { label: 'SAAT', subtitle: 'Fırsat Saati' },
  vip_package: { label: 'İNDİRİM', subtitle: 'İndirimler' },
}
export type Round = { id: string; type: string; label: string; subtitle: string; campaignCount: number }
export function displayRounds(rounds: Raw[]): Round[] {
  if (!rounds.length) return ROUND_TYPES.map((type) => ({ id: type, type, ...ROUND_INFO[type], campaignCount: 0 }))
  return rounds.map((r) => {
    const type = String(r.type)
    return { id: String(r.id ?? type), type, label: ROUND_INFO[type]?.label || String(r.label || ''), subtitle: ROUND_INFO[type]?.subtitle || String(r.subtitle || ''), campaignCount: Number(r.campaignCount) || 0 }
  })
}

// ---- weather card ----
export type Weather = {
  temperature: number
  humidity: number
  windSpeed: number
  weatherCode: number
  isGoodForWash: boolean
  precipitationProbability: number
  washMessageTitle?: string
  washMessageSubtitle?: string
  washButtonText?: string
  recommendedServices?: string[]
  lastUpdated?: string
  forecast?: { date: string; isGoodForWash: boolean }[]
}
/** The row the backend pushes as weather:updated (api/weather/services/weather.js:297): one weather row for the whole
 *  platform. Kept in the shape of GET /api/home?kind=weather: the documented fields only, the forecast projected. */
export function weatherFromPush(raw: unknown): Weather | null {
  // Mobile WeatherSection.tsx:173 accepts a row only with a temperature.
  const w = raw as Record<string, any> | null
  if (!w || typeof w !== 'object' || w.temperature === undefined) return null
  const days: Record<string, any>[] = Array.isArray(w.forecast) ? w.forecast : Array.isArray(w.forecast?.data) ? w.forecast.data : []
  return {
    temperature: w.temperature, humidity: w.humidity, windSpeed: w.windSpeed, weatherCode: w.weatherCode,
    isGoodForWash: w.isGoodForWash, precipitationProbability: w.precipitationProbability,
    washMessageTitle: w.washMessageTitle, washMessageSubtitle: w.washMessageSubtitle, washButtonText: w.washButtonText,
    recommendedServices: Array.isArray(w.recommendedServices) ? w.recommendedServices : [],
    lastUpdated: w.lastUpdated,
    forecast: days.map(f => ({ date: typeof f?.date === 'string' ? f.date : '', isGoodForWash: f?.isGoodForWash === true })),
  }
}
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** "YYYY-MM-DD" (or an ISO string) as a local calendar day. */
function localDay(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value))
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value)
}
export type Advice = { title: string; subtitle: string; button: string; services: string[] }
/** Bad wash weather: point to the next good forecast day, or to interior cleaning when there is none. */
export function washAdvice(weather: Weather, now = new Date()): Advice | null {
  if (weather.isGoodForWash) return null
  const nextGood = (weather.forecast || []).filter((f) => !sameDay(localDay(f.date), now)).find((f) => f.isGoodForWash)
  if (nextGood) {
    const date = localDay(nextGood.date)
    const day = sameDay(date, addDays(now, 1)) ? 'Yarın' : WEEKDAYS[date.getDay()]
    return { title: `${day} Yıkama Günü!`, subtitle: `Bugün yağış var, aracını ${day.toLocaleLowerCase('tr-TR')} pırıl pırıl yap`, button: 'Randevu Al', services: ['dis_yikama'] }
  }
  return { title: 'İç Temizlik Zamanı!', subtitle: 'Yağışlı günlerde nem ve çamur iç mekanı yıpratır', button: 'İç Temizlik', services: ['ic_temizlik'] }
}
export function recommendedServices(w: Weather): string[] {
  if (w.recommendedServices && w.recommendedServices.length > 0) return w.recommendedServices
  const precip = w.precipitationProbability || 0
  if (w.temperature < 5) return ['dis_yikama', 'motor_yikama', 'jant_temizligi']
  if (w.weatherCode >= 61 && w.weatherCode <= 67) return ['detayli_temizlik']
  if (precip > 50) return ['pasta_cila', 'dis_yikama']
  if (w.weatherCode >= 71 && w.weatherCode <= 77) return ['dis_yikama', 'motor_yikama', 'jant_temizligi']
  if (w.weatherCode === 45 || w.weatherCode === 48) return ['dis_yikama']
  if (w.temperature > 30) return ['pasta_cila', 'dis_yikama']
  if ((w.humidity || 0) > 70) return ['ic_temizlik', 'koku_giderme']
  return ['dis_yikama']
}
/** Keys the booking page knows, for its `hizmet` parameter; the mobile app spells one of them differently. */
export function bookingKeys(services: string[]): string[] {
  const keys = services.map((key) => key === 'jant_temizlik' ? 'jant_temizligi' : key)
  const known = [...new Set(keys)].filter((key) => HOME_CATEGORIES.some((c) => c.key === key))
  return known.length ? known : ['dis_yikama']
}
export function weatherEmoji(w: Weather): string {
  if (w.temperature < 0) return '❄️'
  if (w.temperature < 8) return '🌡️'
  if (!w.isGoodForWash || w.precipitationProbability > 50) {
    if (w.weatherCode >= 61 && w.weatherCode <= 67) return '🌧️'
    if (w.precipitationProbability > 50) return '🌧️'
    if (w.weatherCode >= 71 && w.weatherCode <= 77) return '❄️'
    if (w.weatherCode === 45 || w.weatherCode === 48) return '🌫️'
    return '📅'
  }
  if (w.temperature > 30) return '☀️'
  if (w.humidity > 70) return '💧'
  return '☀️'
}
export type WeatherCard = { emoji: string; temperature: string; title: string; subtitle: string; button: string; services: string[]; humidity: string; wind: string; precipitation: string | null }
export function weatherCard(w: Weather, now = new Date()): WeatherCard {
  const advice = washAdvice(w, now)
  return {
    emoji: weatherEmoji(w),
    temperature: `${Math.round(w.temperature)}°`,
    title: advice ? advice.title : w.washMessageTitle || '',
    subtitle: advice ? advice.subtitle : w.washMessageSubtitle || '',
    button: advice ? advice.button : w.washButtonText || 'Randevu Al',
    services: advice ? advice.services : recommendedServices(w),
    humidity: `%${w.humidity}`,
    wind: `${Math.round(w.windSpeed)} km/s`,
    precipitation: w.precipitationProbability > 20 ? `%${w.precipitationProbability} yağış` : null,
  }
}

// ---- reviews ----
/** "Ad S.", at most 14 characters then an ellipsis; "Kullanıcı" when the name is empty. */
export function reviewName(name?: string | null, surname?: string | null): string {
  const last = (surname || '').trim()
  const full = `${name || ''} ${last ? last.charAt(0).toLocaleUpperCase('tr-TR') + '.' : ''}`.trim() || 'Kullanıcı'
  return full.length > 14 ? full.substring(0, 14) + '…' : full
}
export function reviewAge(dateString: string, now = Date.now()): string {
  const diffMs = now - new Date(dateString).getTime()
  const mins = Math.floor(diffMs / 60000), hours = Math.floor(diffMs / 3600000), days = Math.floor(diffMs / 86400000)
  if (mins < 60) return `${mins} dk önce`
  if (hours < 24) return `${hours} saat önce`
  if (days === 1) return 'Dün'
  if (days < 7) return `${days} gün önce`
  if (days < 30) return `${Math.floor(days / 7)} hafta önce`
  return `${Math.floor(days / 30)} ay önce`
}

// ---- live appointment card ----
export const ACTIVE_STATUSES = ['Beklemede', 'Tarih Belirlendi', 'Onaylandı', 'İşlem Başladı', 'Araç Hazır']
const STATUS_PRIORITY: Record<string, number> = { 'Araç Hazır': 0, 'İşlem Başladı': 1, 'Onaylandı': 2, 'Tarih Belirlendi': 3, 'Beklemede': 4 }
export type ActiveAppointment = {
  id: number
  ownerId?: number | null
  status: string
  serviceType?: string | null
  carWashCategory?: boolean
  hidden?: boolean
  archived?: boolean
  serviceName: string
  serviceImage?: string | null
  serviceNames: string[]
  vehicleLabel: string | null
  matchedDate: unknown
  estimatedDuration: number | null
  processStartedAt: string | null
  estimatedCompletionTime: string | null
  durationExtendedMinutes: number
  vehicleReceivedAt: string | null
  vehicleReadyAt: string | null
  vehicleDelivered: boolean
  customerClaimedDelivery: boolean
}
/** First matched slot as a local time; the start of "HH:mm-HH:mm", 09:00 when the slot is missing. */
export function appointmentTime(matchedDate: unknown): Date | null {
  let value = matchedDate
  if (typeof value === 'string') { try { value = JSON.parse(value) } catch { return null } }
  const first = (Array.isArray(value) ? value[0] : value) as { date?: string; timeSlot?: string } | null | undefined
  if (!first?.date) return null
  const [h, m] = (first.timeSlot?.split('-')[0] || '09:00').split(':').map(Number)
  const day = localDay(first.date)
  const time = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0)
  return isNaN(time.getTime()) ? null : time
}
/** The user's own running car-wash appointments, most advanced status first, then the earliest slot. */
export function activeAppointments(items: ActiveAppointment[], userId: number | string | null | undefined): ActiveAppointment[] {
  const time = (a: ActiveAppointment) => appointmentTime(a.matchedDate)?.getTime() ?? Number.MAX_SAFE_INTEGER
  return items
    .filter((a) => String(a.ownerId) === String(userId) && !a.hidden && !a.archived && ACTIVE_STATUSES.includes(a.status))
    .filter((a) => a.serviceType === 'car_wash' || a.serviceType === 'all' || a.carWashCategory === true)
    .sort((x, y) => STATUS_PRIORITY[x.status] - STATUS_PRIORITY[y.status] || time(x) - time(y))
}
const pad2 = (n: number) => String(n).padStart(2, '0')
const hhmm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
/** Countdown text: "mm:ss", "h:mm:ss" from an hour on, "N gün hh:mm:ss" from a day on. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400), h = Math.floor((total % 86400) / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60
  const clock = h > 0 || days > 0 ? `${days > 0 ? pad2(h) : h}:${pad2(m)}:${pad2(sec)}` : `${pad2(m)}:${pad2(sec)}`
  return days > 0 ? `${days} gün ${clock}` : clock
}
export function slotLabel(time: Date | null, now: Date): string | null {
  if (!time) return null
  if (sameDay(time, now)) return `Bugün ${hhmm(time)}`
  if (sameDay(time, addDays(now, 1))) return `Yarın ${hhmm(time)}`
  return `${time.getDate()} ${MONTHS_SHORT[time.getMonth()]} ${WEEKDAYS_SHORT[time.getDay()]} ${hhmm(time)}`
}
export type LiveCard = { tone: string; badge: string; timeLabel: string | null; message: string; countdown?: { label: string; value: string }; extendedMinutes?: number }
export function liveCard(apt: ActiveAppointment, nowMs: number): LiveCard {
  const now = new Date(nowMs)
  const slot = appointmentTime(apt.matchedDate)
  const timeLabel = slotLabel(slot, now)
  if (apt.status === 'Beklemede') return { tone: '#E88D2A', badge: 'ONAY BEKLENİYOR', timeLabel, message: 'İşletme onaylayınca haber vereceğiz' }
  if (apt.status === 'Tarih Belirlendi') return { tone: '#3B82F6', badge: 'TARİH ÖNERİSİ', timeLabel, message: 'İşletme yeni bir saat önerdi, yanıtla' }
  if (apt.status === 'Onaylandı') {
    if (apt.vehicleDelivered || apt.customerClaimedDelivery) return { tone: '#00695C', badge: 'ARAÇ İŞLETMEDE', timeLabel, message: 'Aracını bıraktın, işlem başlayınca haber vereceğiz' }
    const diff = slot ? slot.getTime() - nowMs : null
    if (diff !== null && diff > 0) return { tone: '#4B83D1', badge: 'YAKLAŞIYOR', timeLabel, message: 'Randevun yaklaşıyor', countdown: { label: 'Randevuna kalan', value: clockText(diff) } }
    return { tone: '#00695C', badge: 'İŞLEM BEKLİYOR', timeLabel, message: 'Randevu saatin geldi, aracını teslim et' }
  }
  if (apt.status === 'İşlem Başladı') {
    const startMs = apt.processStartedAt ? new Date(apt.processStartedAt).getTime() : 0
    const endMs = apt.estimatedCompletionTime ? new Date(apt.estimatedCompletionTime).getTime() : startMs && apt.estimatedDuration ? startMs + apt.estimatedDuration * 60000 : 0
    const left = endMs ? endMs - nowMs : null
    return {
      tone: '#0EA5A5', badge: 'İŞLEMDE',
      timeLabel: endMs ? `Bitiş ~${hhmm(new Date(endMs))}` : null,
      message: left !== null && left <= 0 ? 'Birazdan hazır' : 'Bitince haber vereceğiz',
      countdown: left !== null && left > 0 ? { label: 'Bitişe kalan', value: clockText(left) } : undefined,
      extendedMinutes: apt.durationExtendedMinutes > 0 ? apt.durationExtendedMinutes : undefined,
    }
  }
  const pickedUp = !!apt.vehicleReceivedAt
  return {
    tone: '#0EA5E9', badge: pickedUp ? 'TESLİM ALDIN' : 'ARAÇ HAZIR',
    timeLabel: pickedUp ? `Teslim ${hhmm(new Date(apt.vehicleReceivedAt as string))}` : apt.vehicleReadyAt ? `Hazır ${hhmm(new Date(apt.vehicleReadyAt))}` : null,
    message: pickedUp ? 'Hizmeti onaylaman bekleniyor' : 'Aracın hazır, teslim alabilirsin',
  }
}

// ---- home search ----
export type SearchItem = { id: string; title: string; subtitle: string; href: string; image?: string | null }
export type SearchResults = { categories: SearchItem[]; services: SearchItem[]; campaigns: SearchItem[] }
export type SearchService = { id: number; name: string; address: string; keys: string[]; image?: string | null }
export type SearchCampaign = { id: number; title: string; description?: string; serviceName?: string; applicable: string[]; serviceId?: number | null }
/**
 * Three groups: wash services matched in the user's own words, businesses (signed-in users only; by name or
 * address, then by an offered matched service; at most 8) and campaigns (by text or matched service; at most 5).
 * Text is compared with Turkish letters folded, so "ışıltı" finds "Işıltı" (plain lowercasing misses it).
 */
export function searchHome(query: string, services: SearchService[], campaigns: SearchCampaign[], signedIn: boolean): SearchResults {
  if (!query.trim()) return { categories: [], services: [], campaigns: [] }
  const folded = trSade(query)
  const hit = (text?: string | null) => !!folded && trSade(text).includes(folded)
  const matched = hizmetleriAra(Object.entries(SERVICE_LABELS) as [string, string][], query)
  const keys = matched.map(([key]) => key)
  const out: SearchResults = {
    categories: matched.map(([key, label]) => ({ id: key, title: label, subtitle: 'Oto Yıkama Hizmeti', href: `/servis-ara?hizmet=${key}` })),
    services: [],
    campaigns: [],
  }
  if (signedIn) {
    const byName = services.filter((s) => hit(s.name) || hit(s.address))
    const byKey = keys.length > 0 ? services.filter((s) => keys.some((k) => (s.keys || []).includes(k))) : []
    const seen = new Set<number>()
    out.services = [...byName, ...byKey]
      .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
      .slice(0, 8)
      .map((s) => ({
        id: String(s.id),
        title: s.name || 'Oto Yıkama Servisi',
        subtitle: !byName.includes(s) ? `${matched.find(([key])=>s.keys.includes(key))?.[1]} hizmeti sunar` : s.address || '',
        href: `/servis-ara/${s.id}`,
        image: s.image,
      }))
  }
  out.campaigns = campaigns
    .filter((c) => {
      const byText = [c.title, c.description, c.serviceName].some(hit)
      const byKey = keys.length > 0 && (c.applicable.length === 0 || keys.some((k) => c.applicable.includes(k)))
      return byText || byKey
    })
    .slice(0, 5)
    .map((c) => ({ id: String(c.id), title: c.title || 'Kampanya', subtitle: c.serviceName || '', href: c.serviceId ? `/servis-ara/${c.serviceId}` : '/firsatlar/indirimler' }))
  return out
}

// ---- gift wash bubble ----
export type Loyalty = { currentWashes: number; targetWashes: number; progress: number; totalWashes: number; availableRewards: number; totalRewardsEarned: number; washesUntilReward: number; hasReward: boolean }
/** platform-loyalty/my-status → the numbers the bubble and its "Nasıl Çalışır?" window show. */
export function loyaltyInfo(data: Raw | null | undefined): Loyalty {
  const totalWashes = Number(data?.totalWashes) || 0
  const targetWashes = Number(data?.targetWashes) || 5
  const currentWashes = Number(data?.currentCycleWashes) || totalWashes % targetWashes
  const availableRewards = Number(data?.availableRewards) || 0
  return {
    currentWashes, targetWashes, totalWashes, availableRewards,
    progress: Number(data?.progress) || Math.round((currentWashes / targetWashes) * 100),
    totalRewardsEarned: Number(data?.rewardsEarned) || 0,
    washesUntilReward: Number(data?.washesUntilNextReward) || targetWashes - currentWashes,
    hasReward: !!data?.hasAvailableReward || availableRewards > 0,
  }
}
/** Bubble texts and the key its dismissal is remembered under (it returns when the numbers change). */
export function loyaltyBubble(l: Pick<Loyalty, 'availableRewards' | 'currentWashes' | 'targetWashes'>): { title: string; subtitle: string; dismissKey: string } {
  const target = Math.max(1, l.targetWashes || 1)
  if (l.availableRewards > 0) return { title: `${l.availableRewards} hediye yıkama`, subtitle: 'Kullanmak için dokun', dismissKey: `reward:${l.availableRewards}` }
  return { title: `Hediyeye ${Math.max(0, target - l.currentWashes)} yıkama`, subtitle: `${l.currentWashes}/${target} tamamlandı`, dismissKey: `progress:${l.currentWashes}/${target}` }
}

// ---- connection error ----
export type ErrorKind = 'network' | 'server' | 'unknown'
export const ERROR_TEXTS: Record<ErrorKind, { title: string; description: string; hint: string }> = {
  network: { title: 'İnternet Bağlantısı Yok', description: 'İnternet bağlantınızı kontrol edip tekrar deneyin.', hint: 'Wi-Fi veya mobil veri bağlantınızın açık olduğundan emin olun.' },
  server: { title: 'Sunucuya Ulaşılamıyor', description: 'Şu anda teknik bir sorun yaşıyoruz. Kısa süre içinde düzelecektir.', hint: 'Sorun devam ederse birkaç dakika sonra tekrar deneyin.' },
  unknown: { title: 'Bir Sorun Oluştu', description: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.', hint: 'Sorun devam ederse sayfayı yenilemeyi deneyin.' },
}
/** Automatic retry waits 4, 8, 15 and then 30 seconds. */
export function retryDelay(attempt: number): number {
  const steps = [4000, 8000, 15000, 30000]
  return steps[Math.min(Math.max(0, attempt), steps.length - 1)]
}
