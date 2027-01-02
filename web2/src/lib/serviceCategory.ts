// Shared per-category classifier for /servis-ara (dropdown + category collection) and
// /api/services/search. Strapi leaves category_type null on most Oto Servis categories
// (3126 Yağ Değişimi, 3135 Süspansiyon ve Direksiyon, 3143 Aksesuar ve Modifikasyon,
// 3146 Turbo ve Performans), so both sides must read a null the same way.
export const SERVICE_CATEGORY_TYPES = ['car_wash', 'roadside', 'car_rental', 'insurance', 'industrial'] as const
export type ServiceCategoryType = typeof SERVICE_CATEGORY_TYPES[number]

export function isServiceCategoryType(value: unknown): value is ServiceCategoryType {
  return typeof value === 'string' && (SERVICE_CATEGORY_TYPES as readonly string[]).includes(value)
}

export function sadeTr(value: string): string {
  if (!value) return ''
  return value
    .replace(/İ/g, 'i').replace(/ı/g, 'i').replace(/I/g, 'i')
    .replace(/Ş/g, 's').replace(/ş/g, 's')
    .replace(/Ğ/g, 'g').replace(/ğ/g, 'g')
    .replace(/Ç/g, 'c').replace(/ç/g, 'c')
    .replace(/Ö/g, 'o').replace(/ö/g, 'o')
    .replace(/Ü/g, 'u').replace(/ü/g, 'u')
    .toLowerCase()
}

// Names that move a category OUT of the default Oto Servis bucket. There is deliberately no
// keyword list for industrial: a category that is clearly nothing else is an Oto Servis
// category (same as /api/categories and the mobile app reading a null category_type).
const OTHER_TYPE_NAMES: Record<Exclude<ServiceCategoryType, 'industrial'>, string[]> = {
  car_wash: ['yikama', 'cila', 'kaplama', 'detay', 'temizlik', 'pasta', 'seramik', 'boya koruma', 'wash'],
  roadside: ['yol yardim', 'cekici', 'kurtarma'],
  car_rental: ['kiralama', 'rent'],
  insurance: ['sigorta', 'kasko'],
}
const ROADSIDE_CATEGORY_IDS = [3144] // "Çekici ve Yol Yardımı": null type, name-only in the live list

export function classifyCategoryType(type: unknown, name = '', id?: number): ServiceCategoryType | 'all' {
  if (type === 'all') return 'all'
  if (isServiceCategoryType(type)) return type
  if (typeof id === 'number' && ROADSIDE_CATEGORY_IDS.includes(id)) return 'roadside'
  const key = sadeTr(name)
  const hit = (Object.entries(OTHER_TYPE_NAMES) as [Exclude<ServiceCategoryType, 'industrial'>, string[]][])
    .find(([, words]) => words.some((word) => key.includes(sadeTr(word))))
  return hit ? hit[0] : 'industrial'
}

export function categoryMatchesType(
  cat: { category_type?: unknown; name?: string; id?: number },
  type: string,
): boolean {
  const key = classifyCategoryType(cat.category_type, cat.name ?? '', cat.id)
  return key === type || key === 'all'
}

/** Brand names of the `supported_vehicles` JSON ({ brands: [{ brand }] }, or a plain list). */
export function supportedBrands(input: unknown): string[] {
  const brands = Array.isArray(input) ? input : (input as { brands?: unknown[] } | null)?.brands
  if (!Array.isArray(brands)) return []
  return [...new Set(brands.map(v => typeof v === 'string' ? v : v?.brand ?? v?.name)
    .filter((name): name is string => typeof name === 'string' && !!name.trim()))]
}

// ─── Home links under the shared service flags ────────────────────────────────────────
import { serviceModes, type ServiceMode } from '@/lib/serviceMode'

// A category may be shown only when ITS type is enabled. The "all" flag alone (the unfiltered
// Tüm Hizmetler entry) never shows categories of a closed mode; a category typed "all" needs any
// open mode.
export function categoryMatchesEnabled(
  cat: { category_type?: unknown; name?: string; id?: number },
  enabled: ServiceMode[],
): boolean {
  const key = classifyCategoryType(cat.category_type, cat.name ?? '', cat.id)
  return key === 'all' ? enabled.length > 0 : enabled.includes(key as ServiceMode)
}

// The `tip` a category link carries. With every mode open the legacy link is kept (explicit type only,
// a null type stays blank). Once any mode is off the link names the category's own open type (the
// explicit one, else the classified one). A closed category is never remapped to an unrelated open
// mode: it returns '' (the caller hides it). Only a category typed "all" may take any open mode.
export function categoryLinkType(
  cat: { category_type?: unknown; name?: string; id?: number },
  enabled: ServiceMode[],
): string {
  if (enabled.length === serviceModes.length) return typeof cat.category_type === 'string' && cat.category_type ? cat.category_type : ''
  const explicit = typeof cat.category_type === 'string' && cat.category_type ? cat.category_type : ''
  const key = classifyCategoryType(cat.category_type, cat.name ?? '', cat.id)
  if (key === 'all') return enabled.includes('all') ? 'all' : (enabled.find((mode) => mode !== 'all') ?? '')
  if (explicit && enabled.includes(explicit as ServiceMode)) return explicit
  return enabled.includes(key) ? key : ''
}

// ─── Free results and booking links under the flags ──────────────────────────────────
type ServiceLike = { service_type?: unknown; categories?: unknown; car_wash_pricing?: unknown; carWashPricing?: unknown; Car_wash_pricing?: unknown }

// Main types a service matches, with the search API's rule: explicit service_type ('all' = every
// type), else the populated category types, else a wash price list, else the name-classified
// categories (each on its own); a service with no category at all is an uncategorized Oto Servis.
export function serviceMainTypes(attr: ServiceLike): string[] {
  if (attr.service_type === 'all') return [...SERVICE_CATEGORY_TYPES]
  if (isServiceCategoryType(attr.service_type)) return [attr.service_type]
  const raw = attr.categories
  const entries: { id?: unknown; name?: unknown; category_type?: unknown; attributes?: { name?: unknown; category_type?: unknown } }[] =
    Array.isArray((raw as { data?: unknown[] } | null)?.data) ? (raw as { data: unknown[] }).data as never[] : Array.isArray(raw) ? raw as never[] : []
  const hasWashPrice = !!(attr.car_wash_pricing || attr.carWashPricing || attr.Car_wash_pricing)
  if (!entries.length) return hasWashPrice ? ['car_wash'] : ['industrial']
  const explicit = entries
    .map((e) => e.attributes?.category_type ?? e.category_type)
    .filter((t) => t === 'all' || isServiceCategoryType(t))
  if (explicit.length) return [...new Set(explicit.flatMap((t) => (t === 'all' ? [...SERVICE_CATEGORY_TYPES] : [t as string])))]
  if (hasWashPrice) return ['car_wash']
  return [...new Set(entries.map((e) => classifyCategoryType(e.attributes?.category_type ?? e.category_type, String(e.attributes?.name ?? e.name ?? ''), Number(e.id))))]
}

// A free-text (no main type) result stays only when one of its concrete types is open. Every mode
// open, or only the "all" mode open, keeps the general list untouched.
export function keepFreeResult(serviceTypes: readonly string[], enabled: readonly string[]): boolean {
  if (enabled.length === serviceModes.length) return true
  if (!enabled.some((mode) => mode !== 'all')) return true
  const concrete = serviceTypes.filter((type) => type !== 'all')
  if (!concrete.length) return enabled.includes('all')
  return concrete.some((type) => enabled.includes(type))
}

// The tip a booking link carries for a service: the selected main type when it is open, else the
// service's first open main type (in flag order, never the "all" entry). Unresolved flags or an
// "all"-only service give no tip; a closed type is never carried. A wash service key that the link
// carries (hizmet=) books as wash: the tip is then the wash type whatever type the visitor came with.
// Mobile CarWashServiceList / service-detail never consult the wash flag, so the key is honoured
// unconditionally. Callers that pass no key keep the rule above unchanged.
export function bookingTipFor(serviceTypes: readonly string[] | undefined, enabled: readonly string[] | undefined, selected?: string | null, washKey?: string | null): string {
  if (!enabled) return ''
  if (washKey) return 'car_wash'
  if (selected && enabled.includes(selected) && selected !== 'all') return selected
  const types = serviceTypes || []
  return enabled.find((mode) => mode !== 'all' && types.includes(mode)) ?? ''
}
