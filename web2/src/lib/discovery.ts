// Discovery rules shared by servis-ara, the search route and firsatlar; ported from the mobile app.

// utils/serviceAvailability.ts getServiceBookingInfo — only `available === false` and missing hours block booking;
// out-of-hours never does, and like the mobile list rows the missing-hours state carries no badge.
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
export type BookingBadge = { state: 'bookable' | 'no_hours' | 'not_accepting'; bookable: boolean; badge: string | null }
export function bookingBadge(service: { available?: boolean | null; working_hours?: unknown; is_open_24_7?: boolean | null }): BookingBadge {
  if (service?.available === false) return { state: 'not_accepting', bookable: false, badge: 'Randevuya kapalı' }
  if (service.working_hours !== undefined && service.is_open_24_7 !== true) {
    const wh = service.working_hours as Record<string, unknown> | null
    const hasHours = !!wh && typeof wh === 'object' && DAY_KEYS.some((k) => wh[k] && typeof wh[k] === 'object')
    if (!hasHours) return { state: 'no_hours', bookable: false, badge: null }
  }
  return { state: 'bookable', bookable: true, badge: null }
}

// CarWashHome.tsx distance: NaN or 0/0 coordinates give no distance.
export type LatLng = { latitude: number; longitude: number }
export function haversineKm(user: LatLng | null | undefined, lat: unknown, lng: unknown): number | undefined {
  const sLat = typeof lat === 'number' ? lat : parseFloat(String(lat))
  const sLng = typeof lng === 'number' ? lng : parseFloat(String(lng))
  if (!user || isNaN(sLat) || isNaN(sLng) || sLat === 0 || sLng === 0) return undefined
  const toRad = (v: number) => (v * Math.PI) / 180
  const dLat = toRad(sLat - user.latitude)
  const dLon = toRad(sLng - user.longitude)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(user.latitude)) * Math.cos(toRad(sLat)) * Math.sin(dLon / 2) ** 2
  return 6371 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}
export function formatDistance(km: number | undefined | null) {
  if (km == null) return ''
  return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'
}

// carwashPriceCalculator.getStartingPrice via servisVitrin.baslangicFiyati
type Pricing = Record<string, Record<string, { price?: number; active?: boolean } | undefined> | undefined> | null | undefined
export function startingPrice(pricing: Pricing, vehicleType = 'otomobil'): number | null {
  if (!pricing || typeof pricing !== 'object') return null
  let min: number | null = null
  for (const row of Object.values(pricing)) {
    const p = row?.[vehicleType]
    if (p?.active && (p.price ?? 0) > 0 && (min === null || (p.price as number) < min)) min = p.price as number
  }
  return min
}

// servisVitrin.adilPuan — Bayesian average, m = 3, C = mean of all rated services
export function adilPuan(ortalama: number, adet: number, genelOrtalama: number, m = 3): number {
  if (!adet || !ortalama) return 0
  return (adet * ortalama + m * genelOrtalama) / (adet + m)
}
// TopRated.tsx: the general mean is weighted by review count and only counts businesses that have reviews.
const isRated = (s: { rating?: number | null; rating_count?: number | null }) => (Number(s.rating_count) || 0) > 0 && (Number(s.rating) || 0) > 0
export function globalMean(list: { rating?: number | null; rating_count?: number | null }[]): number {
  const rated = list.filter(isRated)
  const reviews = rated.reduce((n, s) => n + Number(s.rating_count), 0)
  return reviews ? rated.reduce((n, s) => n + Number(s.rating) * Number(s.rating_count), 0) / reviews : 0
}
/** CarWashHome.tsx: a business without reviews shows "Yeni", never a number. */
export function ratingLabel(rating?: number | null, count?: number | null): string {
  return isRated({ rating, rating_count: count }) ? Number(rating).toFixed(1).replace('.', ',') : 'Yeni'
}
/** CarWashServiceList.tsx: the business offers the wash service (an active price for any vehicle type). */
export function offersWashKey(pricing: unknown, key: string): boolean {
  return !key || activeWashKeys(pricing).includes(key)
}
export const SORT_PARAMS: Record<string, SortKey> = { puan: 'rating', yorum: 'reviews', yakinlik: 'distance', fiyat: 'price', indirim: 'discount' }

export type SortKey = 'rating' | 'reviews' | 'distance' | 'price' | 'discount'
type Sortable = { rating?: number | null; rating_count?: number | null; distance?: number | null; car_wash_pricing?: unknown; discountPercent?: number | null }
export function sortServices<T extends Sortable>(list: T[], sortBy: SortKey, vehicleType = 'otomobil'): T[] {
  const mean = globalMean(list)
  const copy = [...list]
  copy.sort((a, b) => {
    // Rated businesses by fair score, then review count; businesses without reviews ("Yeni") come last.
    if (sortBy === 'rating')
      return (
        adilPuan(isRated(b) ? Number(b.rating) : 0, Number(b.rating_count) || 0, mean) - adilPuan(isRated(a) ? Number(a.rating) : 0, Number(a.rating_count) || 0, mean) ||
        (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0)
      )
    // Discounted first, larger discount first; the rest keep their order.
    if (sortBy === 'discount') return (Number(b.discountPercent) || 0) - (Number(a.discountPercent) || 0)
    if (sortBy === 'reviews') return (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0)
    if (sortBy === 'distance') return (a.distance ?? Infinity) - (b.distance ?? Infinity)
    return (startingPrice(a.car_wash_pricing as Pricing, vehicleType) ?? Infinity) - (startingPrice(b.car_wash_pricing as Pricing, vehicleType) ?? Infinity)
  })
  return copy
}

// The /servis-ara view of a link. The bare page opens on the nearby list like the mobile wash home's
// "Yakındaki Oto Yıkamalar" (CarWashHome.tsx:2222 → nearbyservices, which asks for the location and loads the
// list on mount). The wash lists (mobile CarWashServiceList, nearbyservices, TopRated) open only from a plain
// wash link; a query, a place, a category or any other type is the filter search.
export type ListView = 'search' | 'wash' | 'near' | 'top'
const LINK_KEYS = ['tip', 'hizmet', 'sirala', 'q', 'konum', 'kategori']
export function listView(params: { get(key: string): string | null }): ListView {
  const tip = params.get('tip'), sort = params.get('sirala')
  const wash = tip ? tip === 'car_wash' : !!params.get('hizmet')
  if (LINK_KEYS.every((key) => !params.get(key))) return 'near'
  if (!wash || params.get('q') || params.get('konum') || params.get('kategori')) return 'search'
  return sort === 'yakinlik' ? 'near' : sort === 'puan' ? 'top' : 'wash'
}

// TopRated.tsx: fair ranking plus the star distribution and the latest written review of the loaded ratings (newest first).
export type WashReview = { serviceId: number; value: number; comment: string; createdAt: string; person: string; verified: boolean }
type Rated = { id: number; rating: number | null; rating_count: number | null; distance?: number }
export type TopRow<T> = T & { rank: number | null; bars: number[]; latest: WashReview | null }
export type TopFilter = 'all' | 'four' | 'reviews' | 'near'
export function topRated<T extends Rated>(services: T[], reviews: WashReview[]): { rated: TopRow<T>[]; fresh: TopRow<T>[] } {
  const rows = services.map((s): TopRow<T> => {
    const own = reviews.filter((r) => r.serviceId === s.id)
    const bars = [1, 2, 3, 4, 5].map((star) => own.filter((r) => Math.round(r.value) === star).length)
    return { ...s, rating_count: Number(s.rating_count) || own.length, rank: null, bars, latest: own.find((r) => r.comment) ?? null }
  })
  // The rank is the fair score over every rated business; no filter changes it.
  const rated = sortServices(rows.filter(isRated), 'rating').map((s, i) => ({ ...s, rank: i + 1 }))
  return { rated, fresh: rows.filter((s) => !isRated(s)) }
}
export function topFilter<T extends Rated>({ rated, fresh }: { rated: TopRow<T>[]; fresh: TopRow<T>[] }, filter: TopFilter): TopRow<T>[] {
  if (filter === 'all') return [...rated, ...fresh]
  if (filter === 'four') return rated.filter((s) => Number(s.rating) >= 4)
  return sortServices(rated, filter === 'near' ? 'distance' : 'reviews')
}
export function relativeDate(iso: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000)
  if (!Number.isFinite(days)) return ''
  if (days < 1) return 'bugün'
  if (days < 7) return days + ' gün önce'
  if (days < 30) return Math.floor(days / 7) + ' hafta önce'
  if (days < 365) return Math.floor(days / 30) + ' ay önce'
  return Math.floor(days / 365) + ' yıl önce'
}

// utils/campaign.ts isUserEligibleForCampaign; context from service-user-wash-counts/my-all-service-stats
export type CampaignLike = {
  campaign_type: string
  happy_hours_start?: string | null
  happy_hours_end?: string | null
  happy_hours_days?: string[] | null
  loyalty_wash_count?: number | null
}
export type CampaignContext = { firstWashUsed: Set<number>; washCounts: Map<number, number>; rewards: Map<number, number> }
export type Eligibility = { eligible: boolean; reason: string | null }
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
function minutes(t: string | null | undefined): number | null {
  if (!t) return null
  const [h, m = '0'] = String(t).split(':')
  const hh = parseInt(h, 10), mm = parseInt(m, 10)
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 24 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}
export function campaignTimeActive(c: CampaignLike, at = new Date()): boolean {
  if (c.campaign_type !== 'happy_hours') return true
  const days = c.happy_hours_days || []
  if (days.length > 0 && !days.includes(DAY_NAMES[at.getDay()])) return false
  const s = minutes(c.happy_hours_start), e = minutes(c.happy_hours_end)
  if (s == null || e == null) return true
  const cur = at.getHours() * 60 + at.getMinutes()
  return e >= s ? cur >= s && cur <= e : cur >= s || cur <= e
}
export function campaignContext(services: Array<Record<string, unknown>>): CampaignContext {
  const ctx: CampaignContext = { firstWashUsed: new Set(), washCounts: new Map(), rewards: new Map() }
  for (const s of services) {
    const sid = Number(s.serviceId ?? s.id)
    if (!Number.isFinite(sid)) continue
    const total = Number(s.totalWashes ?? s.total_washes ?? 0)
    ctx.washCounts.set(sid, total)
    if (s.isFirstWashUsed || s.is_first_wash_used || total > 0) ctx.firstWashUsed.add(sid)
    const rewards = Number(s.availableRewards ?? s.available_rewards ?? 0)
    if (rewards > 0) ctx.rewards.set(sid, rewards)
  }
  return ctx
}
export function campaignEligibility(c: CampaignLike, serviceId: number, ctx: CampaignContext | null, at = new Date()): Eligibility {
  if (c.campaign_type === 'happy_hours' && !campaignTimeActive(c, at)) {
    const s = c.happy_hours_start ? String(c.happy_hours_start).slice(0, 5) : ''
    const e = c.happy_hours_end ? String(c.happy_hours_end).slice(0, 5) : ''
    return { eligible: false, reason: `Kampanya ${s}-${e} saatleri arası geçerli` }
  }
  if (!ctx) return c.campaign_type === 'loyalty' ? { eligible: false, reason: 'Giriş yapmanız gerekli' } : { eligible: true, reason: null }
  if (c.campaign_type === 'first_wash' && ctx.firstWashUsed.has(serviceId))
    return { eligible: false, reason: 'Bu serviste ilk yıkama hakkını kullandın' }
  if (c.campaign_type === 'loyalty') {
    const washCount = ctx.washCounts.get(serviceId) || 0
    const target = c.loyalty_wash_count || 0
    if ((ctx.rewards.get(serviceId) || 0) > 0) return { eligible: true, reason: null }
    // Progress alone cannot pay for a loyalty discount. Strapi requires an unused reward.
    const remaining = target > 0 ? target - washCount % target : 0
    return { eligible:false, reason:remaining > 0 ? `${remaining} yıkama sonra kullanabilirsin` : 'Kullanılabilir müdavim ödülün yok.' }
  }
  return { eligible: true, reason: null }
}

// utils/hizmetArama.ts — diacritic folding, word-prefix matching and everyday synonyms
export const trSade = (metin?: string | null): string =>
  String(metin ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g')
    .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export const HIZMET_ES_ANLAMLILARI: Record<string, string[]> = {
  dis_yikama: ['dış yıkama', 'dıştan yıkama', 'dış temizlik', 'kaporta yıkama', 'köpüklü yıkama', 'oto yıkama', 'araba yıkama', 'araç yıkama', 'yıkatma'],
  ic_temizlik: ['iç yıkama', 'iç temizlik', 'iç mekan temizliği', 'iç süpürme', 'vakum', 'süpürge', 'torpido silme', 'kabin temizliği'],
  ic_dis_yikama: ['iç dış yıkama', 'komple yıkama', 'tam yıkama', 'full yıkama', 'iç ve dış', 'içten dıştan'],
  detayli_temizlik: ['detaylı temizlik', 'detaylı yıkama', 'detailing', 'derin temizlik', 'ince temizlik'],
  motor_yikama: ['motor yıkama', 'motor temizliği', 'motor temizleme'],
  koltuk_yikama: ['koltuk yıkama', 'koltuk temizliği', 'döşeme yıkama', 'kumaş temizliği', 'leke çıkarma'],
  tavan_doseme: ['tavan temizliği', 'döşeme temizliği', 'tavan yıkama'],
  jant_temizligi: ['jant temizliği', 'jant yıkama', 'jant parlatma', 'lastik parlatma'],
  far_parlatma: ['far parlatma', 'far temizliği', 'far temizleme', 'matlaşan far'],
  pasta_cila: ['pasta cila', 'pasta', 'cila', 'boya parlatma', 'çizik giderme', 'polisaj'],
  seramik_kaplama: ['seramik kaplama', 'seramik', 'nano kaplama', 'boya kaplama'],
  boya_koruma: ['boya koruma filmi', 'ppf', 'koruma filmi', 'şeffaf kaplama'],
  cam_filmi: ['cam filmi', 'cam film', 'film kaplama', 'cam karartma'],
  koku_giderme: ['koku giderme', 'kötü koku', 'ozon', 'koku'],
  antibakteriyel: ['antibakteriyel temizlik', 'dezenfekte', 'dezenfeksiyon', 'ozonla temizlik', 'bakteri'],
}
const kelimeler = (metin: string): string[] => trSade(metin).split(' ').filter(Boolean)
const hepsiEslesir = (sorguKelimeleri: string[], aday: string): boolean => {
  const adayKelimeleri = kelimeler(aday)
  return sorguKelimeleri.every((s) => adayKelimeleri.some((a) => a.startsWith(s)))
}
/** 3 = label itself, 2 = synonym, 1 = key only, 0 = no match. Single-letter queries only match the label. */
export function hizmetEslesmePuani(anahtar: string, etiket: string, sorgu: string): number {
  const sk = kelimeler(sorgu)
  if (sk.length === 0) return 0
  if (trSade(etiket).includes(trSade(sorgu)) || hepsiEslesir(sk, etiket)) return 3
  if (trSade(sorgu).length < 2) return 0
  const esler = HIZMET_ES_ANLAMLILARI[anahtar] || []
  if (esler.some((e) => trSade(e).includes(trSade(sorgu)) || hepsiEslesir(sk, e))) return 2
  if (hepsiEslesir(sk, anahtar.replace(/_/g, ' '))) return 1
  return 0
}
export function hizmetleriAra<T extends string>(girdiler: [T, string][], sorgu: string): [T, string][] {
  return girdiler
    .map((g) => ({ g, p: hizmetEslesmePuani(g[0], g[1], sorgu) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p)
    .map((x) => x.g)
}
/** Search-route match: plain folded substring on texts, or a synonym hit on one of the business's wash services. */
export function matchesQuery(sorgu: string, texts: Array<string | null | undefined>, hizmetler: [string, string][]): boolean {
  const q = trSade(sorgu)
  if (!q) return true
  if (texts.some((t) => trSade(t).includes(q))) return true
  return hizmetler.some(([key, label]) => hizmetEslesmePuani(key, label, sorgu) > 0)
}
/** Pricing keys the business actively offers for at least one vehicle type. */
export function activeWashKeys(pricing: unknown): string[] {
  if (!pricing || typeof pricing !== 'object') return []
  return Object.entries(pricing as Record<string, Record<string, { active?: boolean } | undefined> | undefined>)
    .filter(([, row]) => !!row && typeof row === 'object' && Object.values(row).some((v) => v?.active))
    .map(([key]) => key)
}
