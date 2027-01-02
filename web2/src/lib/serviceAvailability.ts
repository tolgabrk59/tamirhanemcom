// Mobile reference: frontend/utils/serviceAvailability.ts, utils/campaign.ts,
// components/brand/OrnekIsletmeRozeti.tsx. Being outside opening hours is NOT a
// booking block; only `available === false` and missing working hours are.
export type ServiceBookingState = 'bookable' | 'no_hours' | 'not_accepting'

export type ServiceBookingInfo = {
  state: ServiceBookingState
  bookable: boolean
  badge: string | null
  coverBadge: string | null
  title: string | null
  message: string | null
  shortLabel: string | null
}

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

export function hasWorkingHours(service: any): boolean {
  if (!service) return false
  if (service.is_open_24_7 === true) return true
  const wh = service.working_hours
  if (!wh || typeof wh !== 'object') return false
  return DAY_KEYS.some((k) => wh[k] && typeof wh[k] === 'object')
}

export function hasWorkingHoursInfo(service: any): boolean {
  return !!service && service.working_hours !== undefined
}

export function isAcceptingAppointments(service: any): boolean {
  return service?.available !== false
}

export function getServiceBookingInfo(service: any): ServiceBookingInfo {
  if (!isAcceptingAppointments(service)) {
    return {
      state: 'not_accepting',
      bookable: false,
      badge: 'Randevuya kapal\u0131',
      coverBadge: 'RANDEVUYA KAPALI',
      title: '\u015eu anda randevu al\u0131nam\u0131yor',
      message: 'Bu servis ge\u00e7ici olarak yeni randevu kabul etmiyor.',
      shortLabel: 'Kapal\u0131',
    }
  }
  if (hasWorkingHoursInfo(service) && !hasWorkingHours(service)) {
    return {
      state: 'no_hours',
      bookable: false,
      badge: null,
      coverBadge: '\u00c7ALI\u015eMA SAAT\u0130 YOK',
      title: '\u015eu anda randevu al\u0131nam\u0131yor',
      message: 'Bu servis hen\u00fcz \u00e7al\u0131\u015fma saatlerini tan\u0131mlamam\u0131\u015f.',
      shortLabel: 'Uygun de\u011fil',
    }
  }
  return { state: 'bookable', bookable: true, badge: null, coverBadge: null, title: null, message: null, shortLabel: null }
}

export function isServiceBookable(service: any): boolean {
  return getServiceBookingInfo(service).bookable
}

export const ORNEK_ISLETME_ACIKLAMA =
  'Bu bir \u00f6rnek i\u015fletmedir; uygulamay\u0131 tan\u0131man\u0131z i\u00e7in g\u00f6sterilir. Randevu ve \u00f6deme al\u0131nmaz.'

export function ornekIsletmeMi(service: any): boolean {
  return !!service && (service.ornekIsletme === true || service.ornek_isletme === true || service.attributes?.ornek_isletme === true)
}

/** Strapi media in `data[].attributes.url`, `data[]` flat, or plain object/array form. */
export function galleryUrls(gallery: any, base: string): string[] {
  const items: any[] = Array.isArray(gallery) ? gallery : Array.isArray(gallery?.data) ? gallery.data : gallery?.data ? [gallery.data] : gallery?.url ? [gallery] : []
  return items
    .map((item) => {
      const attrs = item?.attributes || item
      const url = attrs?.url || attrs?.formats?.medium?.url
      return typeof url === 'string' && url ? (url.startsWith('http') ? url : base + url) : null
    })
    .filter((url): url is string => !!url)
}

export type CampaignType = 'first_wash' | 'loyalty' | 'happy_hours' | 'vip_package' | 'discount'

export type CampaignPayload = {
  terms?: string
  id: number
  serviceId: number | null
  campaignType: CampaignType
  title: string
  description: string
  discountType: 'percentage' | 'fixed_amount'
  discountValue: number
  applicableServices: string[]
  happyHoursDays?: string[]
  happyHoursStart?: string | null
  happyHoursEnd?: string | null
  loyaltyWashCount?: number | null
  endDate?: string
}

export type UserCampaignContext = {
  firstWashUsedServiceIds: Set<number>
  serviceWashCounts: Map<number, number>
  loyaltyAvailableRewards: Map<number, number>
}

export type EligibilityResult = { eligible: boolean; reason: string | null }

const DEFAULT_TITLES: Record<string, string> = {
  first_wash: '\u0130lk Y\u0131kama \u0130ndirimi',
  loyalty: 'M\u00fcdavim \u0130ndirimi',
  happy_hours: 'Happy Hours',
  vip_package: 'VIP Paket',
}

export function normalizeCampaign(raw: any): CampaignPayload {
  const pick = <T,>(a: T | undefined, b: T | undefined): T | undefined => (a !== undefined ? a : b)
  const type = (pick(raw.campaignType, raw.campaign_type) as CampaignType) || 'discount'
  const service = raw.service?.data ?? raw.service
  const serviceId = Number(service?.id ?? raw.serviceId ?? raw.service_id)
  return {
    id: raw.id,
    serviceId: Number.isFinite(serviceId) && serviceId > 0 ? serviceId : null,
    campaignType: type,
    title: raw.title || DEFAULT_TITLES[type] || '\u0130ndirim',
    description: raw.description || '',
    terms: String(raw.terms_conditions || raw.termsConditions || raw.terms || ''),
    discountType: pick(raw.discountType, raw.discount_type) || 'percentage',
    discountValue: Number(pick(raw.discountValue, raw.discount_value) ?? 0),
    applicableServices: pick(raw.applicableServices, raw.applicable_car_wash_services) || [],
    happyHoursDays: pick(raw.happyHoursDays, raw.happy_hours_days) || undefined,
    happyHoursStart: pick(raw.happyHoursStart, raw.happy_hours_start),
    happyHoursEnd: pick(raw.happyHoursEnd, raw.happy_hours_end),
    loyaltyWashCount: pick(raw.loyaltyWashCount, raw.loyalty_wash_count),
    endDate: pick(raw.endDate, raw.end_date),
  }
}

/** `wash-home-campaigns/grouped` returns rounds `{ campaigns: [...] }`; keep only this service's. */
export function campaignsForService(rounds: any, serviceId: number): CampaignPayload[] {
  const list: any[] = Array.isArray(rounds) ? rounds : Array.isArray(rounds?.data) ? rounds.data : []
  const out: CampaignPayload[] = []
  for (const round of list) for (const raw of round?.campaigns || []) {
    const campaign = normalizeCampaign(raw)
    if (campaign.serviceId === Number(serviceId)) out.push(campaign)
  }
  return out
}

export type DetailPricing = Record<string, {otomobil?:{active?:boolean;price?:number;duration?:number}}>
// Expo service-detail uses automobile prices for this comparison. These are
// previews only. A booking always revalidates the vehicle and campaign.
export function detailPrices(pricing: DetailPricing, campaigns: CampaignPayload[]) {
  return Object.entries(pricing).flatMap(([key, group]) => {
    const item = group?.otomobil
    if (!item?.active || !(Number(item.price)>0) || !Number.isFinite(Number(item.price))) return []
    const price = Number(item.price)
    const offers = campaigns.filter(c => !c.applicableServices.length || c.applicableServices.includes(key))
      .map(c => {
        const value = Math.max(0, c.discountValue || 0)
        const discounted = c.discountType === 'percentage'
          ? Math.round(price * (1 - value / 100)) : price - value
        return {campaign:c, amount:Math.max(0,Math.min(price,discounted))}
      }).sort((a,b) => a.amount-b.amount)
    return [{key, price, duration:Number(item.duration)||0, offers, best:offers[0]?.amount ?? price}]
  })
}

export function detailTotal(rows:ReturnType<typeof detailPrices>, selected:string[]) {
  return rows.filter(row=>selected.includes(row.key)).reduce((total,row)=>({
    price:total.price+row.price, duration:total.duration+row.duration, best:total.best+row.best, count:total.count+1,
  }),{price:0,duration:0,best:0,count:0})
}

/** `service-user-wash-counts/my-all-service-stats` → eligibility context (mobile CarWashHome.fetchUserCampaignContext). */
export function buildUserCampaignContext(stats: any): UserCampaignContext {
  const services: any[] = stats?.data?.services || stats?.services || []
  const ctx: UserCampaignContext = { firstWashUsedServiceIds: new Set(), serviceWashCounts: new Map(), loyaltyAvailableRewards: new Map() }
  for (const s of services) {
    const sid = Number(s.serviceId ?? s.id)
    if (!Number.isFinite(sid)) continue
    const totalWashes = Number(s.totalWashes ?? s.total_washes ?? 0)
    ctx.serviceWashCounts.set(sid, totalWashes)
    if (s.isFirstWashUsed || s.is_first_wash_used || totalWashes > 0) ctx.firstWashUsedServiceIds.add(sid)
    const rewards = Number(s.availableRewards ?? s.available_rewards ?? 0)
    if (rewards > 0) ctx.loyaltyAvailableRewards.set(sid, rewards)
  }
  return ctx
}

export function parseTimeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null
  const parts = String(t).split(':')
  const h = parseInt(parts[0], 10)
  const m = parts.length >= 2 ? parseInt(parts[1], 10) : 0
  if (isNaN(h) || isNaN(m) || h < 0 || h > 24 || m < 0 || m > 59) return null
  return h * 60 + m
}

export function isCampaignTimeActive(campaign: CampaignPayload, at: Date = new Date()): boolean {
  if (campaign.campaignType !== 'happy_hours') return true
  const days = campaign.happyHoursDays || []
  if (days.length > 0 && !days.includes(DAY_NAMES[at.getDay()])) return false
  const s = parseTimeToMinutes(campaign.happyHoursStart)
  const e = parseTimeToMinutes(campaign.happyHoursEnd)
  if (s == null || e == null) return true
  const cur = at.getHours() * 60 + at.getMinutes()
  return e >= s ? cur >= s && cur <= e : cur >= s || cur <= e
}

export function isUserEligibleForCampaign(
  campaign: CampaignPayload,
  serviceId: number,
  userContext: UserCampaignContext | null,
  at: Date = new Date(),
): EligibilityResult {
  if (campaign.campaignType === 'happy_hours' && !isCampaignTimeActive(campaign, at)) {
    const s = campaign.happyHoursStart ? String(campaign.happyHoursStart).slice(0, 5) : ''
    const e = campaign.happyHoursEnd ? String(campaign.happyHoursEnd).slice(0, 5) : ''
    return { eligible: false, reason: `Kampanya ${s}-${e} saatleri aras\u0131 ge\u00e7erli` }
  }
  if (!userContext) {
    if (campaign.campaignType === 'loyalty') return { eligible: false, reason: 'Giri\u015f yapman\u0131z gerekli' }
    return { eligible: true, reason: null }
  }
  if (campaign.campaignType === 'first_wash' && userContext.firstWashUsedServiceIds.has(serviceId)) {
    return { eligible: false, reason: 'Bu serviste ilk y\u0131kama hakk\u0131n\u0131 kulland\u0131n' }
  }
  if (campaign.campaignType === 'loyalty') {
    const washCount = userContext.serviceWashCounts.get(serviceId) || 0
    const target = campaign.loyaltyWashCount || 0
    if ((userContext.loyaltyAvailableRewards.get(serviceId) || 0) > 0) return { eligible: true, reason: null }
    const remaining = target > 0 ? target - washCount % target : 0
    return { eligible:false, reason:remaining > 0 ? `${remaining} yıkama sonra kullanabilirsin` : 'Kullanılabilir müdavim ödülün yok.' }
  }
  return { eligible: true, reason: null }
}

// ---- Service detail screen (mobile service-detail.tsx) ----
export type DetailTab = 'overview' | 'services' | 'reviews' | 'photos'
/** A link that carries wash keys (hizmet=) opens on the price list, every other link on the overview. */
export const initialDetailTab = (wanted: string | null | undefined): DetailTab => wanted ? 'services' : 'overview'

const DAY_LABELS: Record<typeof DAY_KEYS[number], string> = {
  monday: 'Pazartesi', tuesday: 'Salı', wednesday: 'Çarşamba', thursday: 'Perşembe', friday: 'Cuma', saturday: 'Cumartesi', sunday: 'Pazar',
}
const hourText = (time: unknown) => String(time).slice(0, 5)
const dayClosed = (day: any) => day.closed === true || day.isOpen === false

/** What the business says about today. Unknown hours give null: nothing is invented. */
export function openStatus(service: any, now: Date = new Date()): { text: string; open: boolean } | null {
  if (service?.is_open_24_7 === true) return { text: '7/24 açık', open: true }
  const day = service?.working_hours?.[DAY_NAMES[now.getDay()]]
  if (!day || typeof day !== 'object') return null
  if (dayClosed(day)) return { text: 'Bugün tatil', open: false }
  const from = parseTimeToMinutes(day.open)
  let to = parseTimeToMinutes(day.close)
  if (from == null || to == null) return null
  if (to <= from) to += 1440 // closes at or after midnight
  const minute = now.getHours() * 60 + now.getMinutes()
  if (minute < from) return { text: `Bugün ${hourText(day.open)}'da açılıyor`, open: false }
  return minute < to ? { text: `Şu an açık · ${hourText(day.close)}'e kadar`, open: true } : { text: 'Bugünkü mesai bitti', open: false }
}

/** Rows of "Çalışma saatleri"; empty when the business has entered none. */
export function weekHours(service: any, now: Date = new Date()): { key: string; label: string; text: string; today: boolean }[] {
  if (!hasWorkingHours(service)) return []
  if (service.is_open_24_7 === true) return [{ key: 'all', label: 'Her gün', text: '7/24 açık', today: false }]
  return DAY_KEYS.map(key => {
    const day = service.working_hours[key]
    const text = !day ? '—' : dayClosed(day) ? 'Tatil' : day.open && day.close ? `${hourText(day.open)} – ${hourText(day.close)}` : '—'
    return { key, label: DAY_LABELS[key], text, today: DAY_NAMES[now.getDay()] === key }
  })
}

/** At most three performance figures, from real data only. */
export function serviceMetrics(service: any): { label: string; value: string }[] {
  const read = (value: unknown) => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value)
  const success = read(service?.success_rate), reply = read(service?.avg_response_time_minutes)
  const customers = read(service?.unique_customer_count), years = read(service?.experience_years)
  const out: { label: string; value: string }[] = []
  if (success != null) out.push({ label: 'Tamamlanma', value: `%${Math.round(success)}` })
  if (reply != null) out.push({ label: 'Yanıt süresi', value: reply < 60 ? `${Math.round(reply)} dk` : `${Math.round(reply / 60)} sa` })
  if (customers != null && customers > 0) out.push({ label: 'Müşteri', value: customers > 100 ? `${customers}+` : String(customers) })
  if (years != null) out.push({ label: 'Deneyim', value: `${years} yıl` })
  return out.slice(0, 3)
}

const POPULAR = ['dis_yikama', 'ic_dis_yikama', 'ic_temizlik']
/** "Popüler hizmetler": the three common washes first, then the cheapest. */
export function popularServices<T extends { key: string; price: number }>(rows: T[]): T[] {
  const rank = (key: string) => POPULAR.includes(key) ? POPULAR.indexOf(key) : POPULAR.length
  return [...rows].sort((a, b) => rank(a.key) - rank(b.key) || a.price - b.price).slice(0, 3)
}

/** Share of each star among the loaded reviews (mobile draws random widths; not copied). */
export function ratingBars(reviews: { value?: unknown }[]): { average: number | null; total: number; bars: { star: number; count: number; percent: number }[] } {
  const values = reviews.map(review => Math.round(Number(review.value))).filter(value => value >= 1 && value <= 5)
  return {
    average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    total: values.length,
    bars: [5, 4, 3, 2, 1].map(star => {
      const count = values.filter(value => value === star).length
      return { star, count, percent: values.length ? Math.round(count / values.length * 100) : 0 }
    }),
  }
}
