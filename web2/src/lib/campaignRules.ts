// Campaign rules for /firsatlar, ported from mobile Campaigns.tsx, campaign-detail.tsx and AllDiscounts.tsx.
// No imports: scripts/campaign-rules.test.cjs transpiles this file on its own.
const DAY_MS = 24 * 60 * 60 * 1000
const HOST = 'https://api.tamirhanem.net'
export const CAR_WASH_CATEGORY_ID = 3142
export const CAMPAIGN_POPULATE =
  'populate[campaign_image]=*&populate[service][populate][0]=ProfilePicture&populate[service][populate][1]=categories&populate[services][populate][0]=ProfilePicture&populate[services][populate][1]=categories'

type Raw = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export type CampaignService = { id: number; name?: string; address?: string; ProfilePicture?: { url?: string } | null; categories?: number[] }
export type PlatformCampaign = {
  id: number
  is_active?: boolean
  publishedAt?: string | null
  title?: string
  description?: string
  campaign_code?: string
  campaign_category?: string
  terms_conditions?: string
  discount_percentage?: number | null
  start_date?: string | null
  end_date?: string | null
  createdAt?: string
  service_type_filter?: string
  campaign_image?: { url?: string } | string | null
  service: CampaignService | null
  services: CampaignService[]
}

// ---- Fırsatlar tab (Campaigns.tsx) ----
function flatMedia(m: Raw | string | null | undefined) {
  if (!m || typeof m === 'string') return m || null
  const image = m.data?.attributes ?? m
  const url = image.url || image.formats?.medium?.url
  return typeof url === 'string' ? {url} : null
}
const validId = (id: unknown) => Number.isSafeInteger(id) && Number(id) > 0
function flatService(s: Raw | null | undefined): CampaignService | null {
  const node = s?.data !== undefined ? s.data : s
  if (!validId(node?.id)) return null
  const a = node.attributes ?? node
  const categories = a.service_categories?.data ?? a.service_categories ?? a.categories?.data ?? a.categories
  const picture = flatMedia(a.ProfilePicture)
  return {
    id: node.id, name: a.name, address: a.address,
    ProfilePicture: typeof picture === 'string' ? {url:picture} : picture,
    categories: Array.isArray(categories) ? categories.map(c=>c?.id ?? c).filter(validId) : [],
  }
}
/** Strapi v4 entry (with or without `attributes`) to the flat shape the mobile screens use. */
export function normalizeCampaign(raw: Raw | null | undefined): PlatformCampaign | null {
  if (!raw || !validId(raw.id)) return null
  const a = raw.attributes ?? raw
  const list = a.services?.data || a.services || []
  return {
    id: raw.id, title: a.title || a.name || 'Kampanya', description: a.description,
    campaign_category: a.campaign_category, terms_conditions: a.terms_conditions,
    discount_percentage: a.discount_percentage, start_date: a.start_date, end_date: a.end_date,
    service_type_filter: a.service_type_filter, createdAt: a.createdAt,
    is_active: a.is_active, publishedAt: a.publishedAt,
    campaign_image: flatMedia(a.campaign_image),
    service: flatService(a.service),
    services: (Array.isArray(list) ? list : []).map(flatService).filter(Boolean) as CampaignService[],
  }
}
export const isActiveCampaign = (c: Pick<PlatformCampaign,'is_active'|'publishedAt'|'start_date'|'end_date'>, now = Date.now()) =>
  c.is_active !== false && c.publishedAt !== null &&
  (c.start_date == null || Date.parse(c.start_date) <= now) &&
  (c.end_date == null || Date.parse(c.end_date) > now)

// Mobile service-detail uses the singular service relation and requires a dated offer.
export function serviceCampaigns(list: PlatformCampaign[], id: number, now = Date.now()) {
  return list.filter(c => c.service?.id === id && !!c.end_date && isActiveCampaign(c,now))
}
const hasWashCategory = (s: CampaignService | null) => {
  const cats = (s?.categories as Raw)?.data || s?.categories || []
  return Array.isArray(cats) && cats.some((cat: Raw) => (cat?.id || cat) === CAR_WASH_CATEGORY_ID)
}
export const isCarWashCampaign = (c: PlatformCampaign) =>
  c.service_type_filter === 'car_wash' || hasWashCategory(c.service) || (c.services || []).some(hasWashCategory)
/** Not expired; with the car_wash service type also the mobile car-wash filter. */
export function visibleCampaigns(list: PlatformCampaign[], serviceType = 'car_wash', now = Date.now()) {
  const active = list.filter((c) => isActiveCampaign(c, now))
  return serviceType === 'car_wash' ? active.filter(isCarWashCampaign) : active
}
export const CAMPAIGN_CHIPS = [
  { id: 'all', label: 'Tümü' },
  { id: 'ending_soon', label: 'Son Günler' },
  { id: 'highest_discount', label: 'En Yüksek İndirim' },
  { id: 'newest', label: 'En Yeni' },
] as const
export type CampaignChip = (typeof CAMPAIGN_CHIPS)[number]['id']
const time = (d: string | null | undefined, missing: number) => (d ? new Date(d).getTime() : missing)
export function sortCampaigns(list: PlatformCampaign[], chip: CampaignChip): PlatformCampaign[] {
  if (chip === 'ending_soon') return [...list].sort((a, b) => time(a.end_date, Infinity) - time(b.end_date, Infinity))
  if (chip === 'highest_discount') return [...list].sort((a, b) => (b.discount_percentage || 0) - (a.discount_percentage || 0))
  if (chip === 'newest') return [...list].sort((a, b) => time(b.createdAt, 0) - time(a.createdAt, 0))
  return list
}
export const CAMPAIGN_EMPTY = {
  none: { title: 'Aktif Kampanya Bulunmuyor', subtitle: 'Şu anda geçerli kampanya bulunmuyor. Yeni kampanyalar için takipte kalın!' },
  filtered: { title: 'Sonuç Bulunamadı', subtitle: 'Bu filtreye uygun kampanya bulunamadı' },
}
export const daysRemaining = (end: string | null | undefined, now = Date.now()) =>
  end ? Math.ceil((new Date(end).getTime() - now) / DAY_MS) : null
/** Card footer text. */
export function endLabel(end: string | null | undefined, now = Date.now()): string {
  if (!end) return 'Süresiz'
  const days = daysRemaining(end, now) as number
  if (days <= 0) return 'Bugün son gün'
  if (days === 1) return 'Yarın son gün'
  if (days <= 7) return `${days} gün kaldı`
  return new Date(end).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}
/** "Son Günler" badge: ends within three days. */
export function isEndingSoon(end: string | null | undefined, now = Date.now()) {
  if (!end) return false
  const diff = new Date(end).getTime() - now
  return diff > 0 && diff <= 3 * DAY_MS
}
export const percentText = (c: { discount_percentage?: number | null }) => (c.discount_percentage ? `%${c.discount_percentage}` : null)

// ---- Campaign detail (campaign-detail.tsx) ----
/** "N gün kaldı" badge; hidden when there is no end date or it has passed. */
export function detailCountdown(end: string | null | undefined, now = Date.now()) {
  const days = daysRemaining(end, now)
  return days !== null && days > 0 ? { text: `${days} gün kaldı`, urgent: days <= 3 } : null
}
export const longDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' }) : 'Belirtilmemiş'
export const shareText = (c: { title?: string | null; description?: string | null }) =>
  [c.title, c.description, 'TamirHANEm uygulamasından'].filter(Boolean).join('\n\n')
export const NO_SERVICE_ALERT = 'Bu kampanyaya ait servis bilgisi bulunamadı.'
export function mediaUrl(image: unknown): string | null {
  if (!image) return null
  const url = typeof image === 'string' ? image : (image as Raw).url || (image as Raw).data?.attributes?.url
  return url ? (String(url).startsWith('http') ? url : HOST + url) : null
}
/** Lines split into plain and **bold** parts. */
export function termsParts(text: string): { text: string; bold: boolean }[][] {
  return text.split('\n').map((line) =>
    line
      .split(/(\*\*.*?\*\*)/g)
      .filter((p) => p !== '')
      .map((p) => (p.startsWith('**') && p.endsWith('**') ? { text: p.replace(/\*\*/g, ''), bold: true } : { text: p, bold: false })),
  )
}

// ---- Tüm İndirimler (AllDiscounts.tsx) ----
export type BusinessCampaign = {
  id: number
  title: string
  campaignType: string
  discountType: string
  discountValue: number
  applicableServices?: string[] | null
  applicableVehicleTypes?: string[] | null
  maxDiscountAmount?: number | null
  minOrderAmount?: number | null
  happyHoursDays?: string[] | null
  happyHoursStart?: string | null
  happyHoursEnd?: string | null
  loyaltyWashCount?: number | null
  endDate?: string | null
  activeNow?: boolean
}
export type DiscountedService = {
  id: number
  name: string
  ornekIsletme: boolean
  district: string
  rating: number
  rawRating: number
  reviewCount: number
  distance?: number
  byRoad?: boolean
  image: string | null
  latitude?: number | null
  longitude?: number | null
  discountId: number
  discountPercentage: number
  discountAmount?: number | null
  discountType: string
  discountTitle: string
  campaignType?: string
  applicableServices?: string[] | null
  allCampaigns: BusinessCampaign[]
  campaignCount: number
  carWashPricing?: unknown
}
/** One row of wash-home-campaigns/services-with-campaigns: a business with its best discount and all campaigns. */
export function mapDiscountedService(item: Raw): DiscountedService {
  return {
    id: item.id,
    name: item.name || 'Bilinmeyen Servis',
    ornekIsletme: item.ornekIsletme === true,
    district: item.location || 'İstanbul',
    rating: parseFloat(item.rating) || 0,
    rawRating: parseFloat(item.rating) || 0,
    reviewCount: parseInt(item.ratingCount) || 0,
    distance: Number.isFinite(item.distance) && item.distance >= 0 ? item.distance : undefined,
    image: mediaUrl(item.profilePicture || item.thumbnailImage),
    latitude: item.latitude == null ? null : Number(item.latitude),
    longitude: item.longitude == null ? null : Number(item.longitude),
    discountId: item.campaignId,
    discountPercentage: item.discountPercentage || item.discountAmount || 0,
    discountAmount: item.discountAmount,
    discountType: item.discountType || 'percentage',
    discountTitle: item.campaignTitle || 'Özel İndirim',
    campaignType: item.campaignType,
    applicableServices: item.applicableServices,
    allCampaigns: Array.isArray(item.allCampaigns) ? item.allCampaigns.filter(c=>validId(c?.id)) : [],
    campaignCount: item.campaignCount || 1,
    carWashPricing: item.carWashPricing,
  }
}
export const TYPE_CHIPS = [
  { id: 'all', label: 'Tümü' },
  { id: 'first_wash', label: 'İlk Yıkama' },
  { id: 'loyalty', label: 'Müdavim' },
  { id: 'happy_hours', label: 'Fırsat Saati' },
  { id: 'vip_package', label: 'Hizmet İndirimi' },
] as const
export const DISCOUNT_RANGES = [
  { id: 'all', label: 'Tüm İndirimler', min: 0, max: 100 },
  { id: '10-25', label: '%10-25', min: 10, max: 25 },
  { id: '25-50', label: '%25-50', min: 25, max: 50 },
  { id: '50+', label: '%50+', min: 50, max: 100 },
] as const
export const DISCOUNT_SORTS = [
  { id: 'discount', label: 'En Yüksek İndirim' },
  { id: 'rating', label: 'En Yüksek Puan' },
  { id: 'distance', label: 'En Yakın' },
] as const
export type DiscountSort = (typeof DISCOUNT_SORTS)[number]['id']
export const DISCOUNT_EMPTY = {
  title: 'İndirim Bulunamadı',
  text: 'Seçtiğiniz filtrelere uygun indirimli servis bulunamadı.',
  reset: 'Filtreleri Temizle',
  errorTitle: 'Yüklenemedi',
  error: 'İndirimli servisler yüklenirken hata oluştu',
}
export function filterDiscounted(services: DiscountedService[], type: string, range: string, sort: DiscountSort): DiscountedService[] {
  let result = [...services]
  if (type !== 'all') result = result.filter((s) => s.allCampaigns.some((c) => c.campaignType === type))
  const r = range === 'all' ? undefined : DISCOUNT_RANGES.find((x) => x.id === range)
  if (r) result = result.filter((s) => s.discountPercentage >= r.min && s.discountPercentage <= r.max)
  if (sort === 'discount') result.sort((a, b) => b.discountPercentage - a.discountPercentage)
  // Mobile AllDiscounts: a service without a rating takes 4.5 as its sort key. The card still shows its own rating.
  else if (sort === 'rating') result.sort((a, b) => (b.rawRating || 4.5) - (a.rawRating || 4.5))
  else result.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
  return result
}
/** Header stats: shown count follows the filters, the other two cover every business. */
export function discountStats(filtered: DiscountedService[], all: DiscountedService[]) {
  return {
    services: filtered.length,
    maxDiscount: all.length > 0 ? Math.max(...all.map((s) => s.discountPercentage || 0)) : 0,
    campaigns: all.reduce((n, s) => n + (s.campaignCount || 1), 0),
  }
}
/** mobile my-status check: the first wash right is gone once flagged or after any wash. */
export const firstWashUsedFromStatus = (data: Raw | null | undefined) => !!data && !!(data.is_first_wash_used || data.total_washes > 0)
/** Campaigns of the per-business sheet; first_wash disappears once used. */
export function businessCampaigns(service: DiscountedService, firstWashUsed: boolean): BusinessCampaign[] {
  const list: BusinessCampaign[] = service.allCampaigns.length
    ? service.allCampaigns
    : [
        {
          id: service.discountId,
          title: service.discountTitle,
          campaignType: service.campaignType || 'discount',
          discountType: service.discountType || 'percentage',
          discountValue: service.discountPercentage || service.discountAmount || 0,
          applicableServices: service.applicableServices,
        },
      ]
  return list.filter((c) => !(firstWashUsed && c.campaignType === 'first_wash'))
}
export const sheetTitle = (service: { campaignCount?: number }) =>
  (service.campaignCount || 1) > 1 ? `${service.campaignCount} Aktif Kampanya` : 'Aktif Kampanya'
export const typeLabel = (type: string) =>
  type === 'first_wash' ? 'İlk Yıkama Fırsatı' : type === 'loyalty' ? 'Müdavim İndirimi' : type === 'happy_hours' ? 'Fırsat Saati' : type === 'vip_package' ? 'Hizmet İndirimi' : 'Özel İndirim'
/** "Kullanım Koşulları" text per campaign type. */
export const termsText = (type: string) =>
  type === 'first_wash'
    ? 'Bu serviste ilk kez yıkama yaptıran müşterilere özel indirimdir. Sadece bir kez kullanılabilir.'
    : type === 'loyalty'
      ? 'Düzenli müşterilerimize özel müdavim indirimidir. Belirli sayıda yıkama sonrası otomatik uygulanır.'
      : type === 'happy_hours'
        ? 'Belirli saat aralıklarında geçerli indirimdir. Kampanya saatlerinde randevu alınmalıdır.'
        : type === 'vip_package'
          ? 'Belirli hizmetlerde geçerli özel indirimdir. İndirim kapsamındaki hizmetler için aşağıya bakın.'
          : 'Kampanya koşulları için servisle iletişime geçin.'
const SERVICE_NAMES: Record<string, string> = {
  dis_yikama: 'Dış Yıkama',
  ic_temizlik: 'İç Temizlik',
  ic_dis_yikama: 'İç+Dış Yıkama',
  detayli_temizlik: 'Detaylı Temizlik',
  motor_yikama: 'Motor Yıkama',
  koltuk_yikama: 'Koltuk Yıkama',
  pasta_cila: 'Pasta/Cila',
  seramik_kaplama: 'Seramik Kaplama',
}
const upperTr = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase()
export const serviceName = (key: string) =>
  SERVICE_NAMES[key] || key.split('_').map((w) => upperTr(w.charAt(0)) + w.slice(1)).join(' ')
export const serviceNames = (keys?: string[] | null) => (keys || []).map(serviceName).join(', ')
export const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
export const discountBadge = (type: string | undefined, value: number | null | undefined) =>
  type === 'percentage' ? `%${value}` : money(Number(value) || 0)
/** snake_case view for discovery.campaignEligibility. */
export const eligibilityInput = (c: BusinessCampaign) => ({
  campaign_type: c.campaignType,
  happy_hours_start: c.happyHoursStart,
  happy_hours_end: c.happyHoursEnd,
  happy_hours_days: c.happyHoursDays,
  loyalty_wash_count: c.loyaltyWashCount,
})
export function loyaltyProgress(c: BusinessCampaign, washCount: number | undefined) {
  const target = c.loyaltyWashCount || 0
  return c.campaignType === 'loyalty' && target > 0 ? { current: (washCount || 0) % target, target } : null
}
/** Line under a campaign that cannot be used right now. */
export function ineligibleHint(reason: string | null, progress: { current: number; target: number } | null): string | null {
  if (progress) return `${progress.current}/${progress.target} yıkama tamamlandı · ${reason || 'kullanmak için yetersiz'}`
  return reason
}
export const INELIGIBLE_FALLBACK = 'Bu kampanya şu anda kullanılamıyor.'
export const untilText = (end: string) => `${new Date(end).toLocaleDateString('tr-TR')} tarihine kadar`
export const lastValidText = (end: string) =>
  `Son Geçerlilik: ${new Date(end).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}`
