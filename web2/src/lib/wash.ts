import { PACKAGE_CONTENTS } from '@/lib/washCatalog'

export const MAX_PENDING_APPOINTMENTS = 3
export const PENDING_LIMIT_MESSAGE = `Aynı anda en fazla ${MAX_PENDING_APPOINTMENTS} bekleyen randevunuz olabilir. Lütfen mevcut randevularınızın yanıtlanmasını bekleyin veya birini iptal edin.`

type AppointmentState = {
  status?: string
  campaign?: string
  campaign_type_applied?: string
  serviceId?: number
  service?: number | {id?: number; data?: {id?: number}}
  attributes?: AppointmentState
}

export function pendingSummary(rows: AppointmentState[]) {
  let count = 0
  const firstWashServices = new Set<number>()
  for (const row of rows) {
    const a = row.attributes ?? row
    if (a.status === 'Beklemede') count++
    if (a.status !== 'Beklemede' && a.status !== 'Onaylandı') continue
    if ((a.campaign_type_applied ?? a.campaign) !== 'first_wash') continue
    const service = a.service
    const id = a.serviceId ?? (typeof service === 'object' ? service?.data?.id ?? service?.id : service)
    if (Number(id) > 0) firstWashServices.add(Number(id))
  }
  return { count, firstWashServices }
}

export type Campaign = {
  id: number
  title: string
  campaign_type: string
  service?: { id: number; name: string }
  discount_value: number
  discount_type: string
  applicable_car_wash_services?: string[]
  applicable_vehicle_types?: string[]
  max_discount_amount?: number
  min_order_amount?: number
  happy_hours_start?: string
  happy_hours_end?: string
  happy_hours_days?: string[]
}
type WashOffer = Partial<Campaign> & { id: number; applicable_services?: string[]; loyalty_wash_count?: number }
export type WashStatus = {
  is_first_wash_used?: boolean
  firstWashCampaigns?: WashOffer[]
  loyaltyCampaign?: WashOffer | null
  loyalty_rewards_earned?: number
  loyalty_rewards_used?: number
  total_washes?: number
}

export function eligibleCampaign(c: Campaign, status?: WashStatus, pendingFirst?: boolean): Campaign | undefined {
  let offer: WashOffer | undefined
  if (c.campaign_type === 'first_wash') {
    if (!status || status.is_first_wash_used || Number(status.total_washes) > 0 || pendingFirst !== false) return
    offer = status.firstWashCampaigns?.find(item => item.id === c.id)
  } else if (c.campaign_type === 'loyalty') {
    if (!status || status.loyaltyCampaign?.id !== c.id) return
    offer = status.loyaltyCampaign
    const rewards = Number(status.loyalty_rewards_earned || 0) - Number(status.loyalty_rewards_used || 0)
    if (!(rewards > 0)) return
  } else return c
  if (!offer) return
  return {
    ...c,
    discount_value: offer.discount_value ?? c.discount_value,
    discount_type: offer.discount_type || c.discount_type,
    applicable_car_wash_services: offer.applicable_car_wash_services ?? offer.applicable_services ?? c.applicable_car_wash_services,
  }
}

export type Item = { serviceKey: string; serviceName: string; price: number; duration: number }
export function giftCampaign(exterior?: { active?: boolean; price?: string | number | null } | null): Campaign | undefined {
  const value = Number(exterior?.price)
  if (!exterior?.active || !Number.isFinite(value) || value <= 0) return undefined
  return {
    id: -1,
    title: 'TamirHanem Hediye · Dış Yıkama bedeli ' + value.toLocaleString('tr-TR') + ' ₺ düşülür',
    campaign_type: 'platform_loyalty',
    discount_value: value,
    discount_type: 'fixed_amount',
  }
}
export function happy(c: Campaign | undefined, date: string, time: string) {
  if (c?.campaign_type !== 'happy_hours') return true
  const day = DAYS[new Date(date + 'T12:00:00Z').getUTCDay()]
  if (c.happy_hours_days?.length && !c.happy_hours_days.includes(day)) return false
  const start = clock(c.happy_hours_start, NaN)
  const end = clock(c.happy_hours_end, NaN)
  const current = clock(time, NaN)
  if (![start, end, current].every(Number.isFinite)) return true
  return end >= start ? current >= start && current <= end : current >= start || current <= end
}

export type ClosedPeriod = { tarih: string; baslangic: string; bitis: string }

export function isClosureList(value: unknown): value is ClosedPeriod[] {
  return Array.isArray(value) && value.every(row =>
    typeof row?.tarih === 'string' && Number.isFinite(Date.parse(row.tarih + 'T00:00:00Z')) &&
    typeof row.baslangic === 'string' && Number.isFinite(clock(row.baslangic, NaN)) &&
    typeof row.bitis === 'string' && Number.isFinite(clock(row.bitis, NaN)))
}

export function overlapsClosure(blocks: ClosedPeriod[], date: string, time: string, duration: number) {
  const start = clock(time, NaN)
  const end = start + duration
  const day = Date.parse(date + 'T00:00:00Z')
  return blocks.some(block => {
    const offset = (Date.parse(block.tarih + 'T00:00:00Z') - day) / 60000
    const from = clock(block.baslangic, NaN)
    const to = clock(block.bitis, NaN)
    return offset + from < end && offset + to + (to < from ? 1440 : 0) > start
  })
}
const DAY_LABELS: Record<string, string> = {
  monday: 'Pazartesi',
  tuesday: 'Salı',
  wednesday: 'Çarşamba',
  thursday: 'Perşembe',
  friday: 'Cuma',
  saturday: 'Cumartesi',
  sunday: 'Pazar',
}
const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const sameDays = (a: string[], b: string[]) => a.length === b.length && a.every(day => b.includes(day))
/** The clock is written as the mobile app shows it: 16.30, not 16:30. */
const shownClock = (time: string) => time.slice(0, 5).replace(':', '.')
/** True only when the Strapi record defines a whole, consistent hour window: at least one day, a start and an end
  * the clock can read. A record without them keeps the current behaviour everywhere (no guiding, no marking). */
export function hasHappyHours(c: Campaign | undefined) {
  if (c?.campaign_type !== 'happy_hours') return false
  return !!c.happy_hours_days?.length && Number.isFinite(clock(c.happy_hours_start, NaN)) && Number.isFinite(clock(c.happy_hours_end, NaN))
}
/** "Her gün 16.30 - 19.00 arası geçerli" / "Hafta içi 16.30 - 19.00 arası geçerli" / "Pazartesi, Çarşamba 10.00 - 12.00 arası geçerli".
  * Only an hour campaign with a full window has it; "tüm gün" or a record without hours gives an empty string
  * (deliberate web difference, MOBIL-FARKLAR). */
export function happyLabel(c: Campaign | undefined) {
  if (!hasHappyHours(c)) return ''
  const { days, hours } = happyWindow(c)
  if (!hours || hours === 'tüm gün') return ''
  const [start, end] = hours.split(' - ')
  return `${days.charAt(0).toLocaleUpperCase('tr-TR')}${days.slice(1)} ${shownClock(start)} - ${shownClock(end)} arası geçerli`
}
/** "Her gün geçerli": an hour campaign without a real clock limit (the record has no window, or the whole day). */
export function happyAllDay(c: Campaign | undefined) {
  if (c?.campaign_type !== 'happy_hours') return ''
  if (hasHappyHours(c)) return happyWindow(c).hours === 'tüm gün' ? 'Her gün geçerli' : ''
  return 'Her gün geçerli'
}
/** The one question of the hour guidance: is this slot inside the campaign's window? False without a full window. */
export function inHappyWindow(c: Campaign | undefined, date: string, time: string) {
  return hasHappyHours(c) && !!date && happy(c, date, time)
}
/** The slot mark: a chosen campaign marks every slot it is valid for. With a real hour window only the slots inside
  * it; a whole-day campaign (no window, or 00:00-23:59) marks every slot the date offers. Nothing without a campaign. */
export function discountedSlot(c: Campaign | undefined, date: string, time: string) {
  if (!c || !date) return false
  if (c.campaign_type !== 'happy_hours') return true
  return !!date && happy(c, date, time)
}
/** The line under the slot grid that explains the yellow dots: "Kampanyalı saat — 16.30 - 19.00 arası %15 indirim uygulanır"
  * with a real hour window, "— %15 indirim uygulanır (tüm saatler)" for a whole-day campaign. A fixed amount reads
  * "X TL". Empty without a chosen campaign. */
export function slotMarkNote(c: Campaign | undefined) {
  if (!c) return ''
  const value = c.discount_type === 'fixed_amount'
    ? `${Number(c.discount_value).toLocaleString('tr-TR')} TL`
    : `%${Math.min(100, Number(c.discount_value))}`
  if (c.campaign_type !== 'happy_hours') return `Kampanyalı saat: ${value} indirim uygulanır`
  if (!hasHappyHours(c)) return `Kampanyalı saat: ${value} indirim uygulanır (tüm saatler)`
  const { hours } = happyWindow(c)
  if (hours === 'tüm gün') return `Kampanyalı saat: ${value} indirim uygulanır (tüm saatler)`
  const [start, end] = hours.split(' - ')
  return `Kampanyalı saat: ${shownClock(start)} - ${shownClock(end)} arası ${value} indirim uygulanır`
}
/** Mobile formatHappyHoursWindow (CarWashAppointment.tsx:6227-6247): a full week or the whole day is said in one word. */
export function happyWindow(c: Campaign | undefined) {
  const list = c?.happy_hours_days ?? []
  const days = !list.length ? 'kampanya günlerinde'
    : list.length === 7 ? 'her gün'
    : sameDays(list, WEEKDAYS) ? 'hafta içi her gün'
    : sameDays(list, ['saturday', 'sunday']) ? 'hafta sonu'
    : list.map(day => DAY_LABELS[day] || day).join(', ')
  const start = c?.happy_hours_start?.slice(0, 5)
  const end = c?.happy_hours_end?.slice(0, 5)
  if (!start || !end) return { days, hours: '' }
  return { days, hours: start === '00:00' && (end === '23:59' || end === '24:00') ? 'tüm gün' : `${start} - ${end}` }
}
export function happyNotice(c: Campaign) {
  const { days, hours } = happyWindow(c)
  const prefix = 'Fırsat Saati indirimini seçtiniz. Bu indirim '
  if (!hours) return `${prefix}${days} belirlenen saatlerde geçerlidir.`
  if (hours === 'tüm gün') return `${prefix}${days}, tüm gün geçerlidir.`
  return `${prefix}${days} ${hours} saatleri arasında geçerlidir.`
}
/** Mobile writes the day as dayjs "D MMMM dddd" with the time beside it (CarWashAppointment.tsx:5510, :7363). */
export function appointmentLabel(date: string, time?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  const day = new Date(date + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' })
  return time ? `${day}, ${time}` : day
}
const cents = (value: number) => Number(value.toFixed(2))

export function campaignPricing(
  c: Campaign | undefined,
  items: Item[],
  type: string,
  date: string,
  time: string,
) {
  const unchanged = { services: items, savings: 0 }
  if (!c || !date || !time || !Number.isFinite(Date.parse(date))) return unchanged
  if (!happy(c, date, time)) return unchanged
  return priceOffer(c, items, type)
}

/** The one scope question, shared by the price and the selector (measured on the store app 2.3.0: İç + Dış 600 ₺
  * with the scope [Dış Yıkama, İç Temizlik] is selected and costs 480 ₺). A key is covered when the scope is empty,
  * names it, or it is a package whose every content service is in the scope; one content outside leaves it out.
  * A package is one price line, so the discount formula runs on the package price. */
function keyCovered(keys: string[], key: string) {
  if (!keys.length || keys.includes(key)) return true
  const contents = PACKAGE_CONTENTS[key]
  return !!contents?.length && contents.every(part => keys.includes(part))
}

// Mobile CarWashAppointment.tsx:1298-1318 (service by service) and :1366-1370 (the limit): only the services the
// campaign covers are discounted, the others keep their price. Percentage: price × value/100 per covered service
// (2 decimals). Fixed amount: min(value, covered total), shared by price and the remainder to the last covered
// service. Then max_discount_amount caps the total discount; the service lines keep their own discount
// (:1366-1370). The same keys as the payment quote (cardBookingQuote.js:100-105) reads, so the web never sends
// more than the server allows.
function priceOffer(c: Campaign, items: Item[], type: string) {
  const unchanged = { services: items, savings: 0 }
  if (c.campaign_type === 'platform_loyalty' && !items.some(item => item.serviceKey === 'dis_yikama')) return unchanged
  if (c.applicable_vehicle_types?.length && !c.applicable_vehicle_types.includes(type)) return unchanged
  if (items.reduce((n, i) => n + i.price, 0) < Number(c.min_order_amount || 0)) return unchanged
  const value = Number(c.discount_value)
  if (!Number.isFinite(value) || value <= 0) return unchanged
  const keys = c.applicable_car_wash_services || []
  // An empty scope covers every service, as on mobile (:767) and in the payment quote (:101).
  const covered = items.filter(item => keyCovered(keys, item.serviceKey) && item.price > 0)
  // No covered service: nothing is discounted (the selector shows the campaign as not valid for this selection).
  if (!covered.length) return unchanged
  const coveredTotal = covered.reduce((sum, item) => sum + item.price, 0)
  const amounts = items.map(() => 0)
  const limit = Number(c.max_discount_amount)
  if (c.discount_type === 'fixed_amount') {
    let pool = Math.min(value, coveredTotal)
    let given = 0
    covered.forEach((item, index) => {
      const part = index === covered.length - 1 ? cents(pool - given) : cents((item.price / coveredTotal) * pool)
      given = cents(given + part)
      amounts[items.indexOf(item)] = part
    })
  } else {
    covered.forEach(item => { amounts[items.indexOf(item)] = cents(item.price * (Math.min(value, 100) / 100)) })
  }
  const services = items.map((item, i) => amounts[i] > 0
    ? { ...item, originalPrice: item.price, discount: amounts[i], price: cents(item.price - amounts[i]) }
    : item)
  const savings = cents(amounts.reduce((sum, amount) => sum + amount, 0))
  return { services, savings: limit > 0 ? Math.min(savings, cents(limit)) : savings }
}

export function discount(...args: Parameters<typeof campaignPricing>) {
  return campaignPricing(...args).savings
}
export type Business = {
  working_hours?: Record<
    string,
    { open?: string | null; close?: string | null; closed?: boolean } | null | undefined
  > | null
  is_open_24_7?: boolean | null
}
export type Preference = { date: string; time: string }
export const MAX_PREFERENCES = 3
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
function clock(value: string | null | undefined, fallback: number) {
  if (!value) return fallback
  const parts = String(value).split(':')
  const hours = parseInt(parts[0], 10)
  const minutes = parts.length >= 2 ? parseInt(parts[1], 10) : 0
  if (!(hours >= 0 && hours <= 24) || !(minutes >= 0 && minutes <= 59)) return fallback
  return hours * 60 + minutes
}
const label = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
export function grid(
  business: Business | null | undefined,
  date: string,
  duration: number,
  now = Date.now(),
  campaign?: Campaign,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay()
  if (!Number.isFinite(weekday)) return []
  const hours = business?.working_hours?.[DAYS[weekday]]
  const known = !!hours && typeof hours === 'object'
  if (known && hours.closed === true) return []
  let open = 540,
    close = 1080
  if (known) {
    open = clock(hours.open, 540)
    close = clock(hours.close, 1080)
  } else if (business?.is_open_24_7) {
    open = 0
    close = 1440
  }
  if (close === 0) close = 1440
  else if (close < open) close += 1440
  const length = duration || 30
  const local = new Date(now + 3 * 3600 * 1000).toISOString()
  const earliest =
    date === local.slice(0, 10)
      ? Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)) + 60
      : 0
  const times: string[] = []
  const addRange = (from: number, to: number) => {
    for (let t = Math.max(open, from); t + length <= Math.min(close, to) && times.length < 48; t += 30) {
      const minute = t % 1440
      if (minute >= earliest) times.push(label(minute))
    }
  }
  if (campaign?.campaign_type === 'happy_hours') {
    if (campaign.happy_hours_days?.length && !campaign.happy_hours_days.includes(DAYS[weekday])) return []
    const from = clock(campaign.happy_hours_start, 0)
    const to = clock(campaign.happy_hours_end, 1440)
    const until = to < from ? to + 1440 : to
    for (const offset of [-1440, 0, 1440]) addRange(from + offset, until + offset)
  } else addRange(open, close)
  return times
}
export function slot(
  date: string,
  time: string,
  duration: number,
  business?: Business | null,
  now = Date.now(),
  campaign?: Campaign,
) {
  const start = date + 'T' + time + ':00+03:00'
  const end = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + duration
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 1440 ||
    !(Date.parse(start) > now)
  )
    throw new Error('Geçerli bir ileri tarih ve hizmet süresine uygun saat seçin.')
  if (campaign?.campaign_type !== 'happy_hours' && !grid(business, date, duration, now).includes(time))
    throw new Error('Seçilen saat servisin çalışma saatlerine uygun değil. Lütfen listeden bir saat seçin.')
  if (campaign?.campaign_type === 'happy_hours' && !grid(business, date, duration, now, campaign).includes(time))
    throw new Error(happyNotice(campaign))
  return { date, time, start, end: label(end % 1440) }
}
export function preferences(
  list: unknown,
  duration: number,
  business?: Business | null,
  now = Date.now(),
  campaign?: Campaign,
) {
  if (!Array.isArray(list) || !list.length) throw new Error('Lütfen en az bir tarih ve saat seçin.')
  if (list.length > MAX_PREFERENCES) throw new Error('En fazla 3 farklı tarih/saat seçebilirsiniz.')
  const seen = new Set<string>()
  return list.map((p: Preference) => {
    const date = String(p?.date ?? ''),
      time = String(p?.time ?? '')
    if (seen.has(date + ' ' + time)) throw new Error('Bu tarih ve saat zaten seçili.')
    seen.add(date + ' ' + time)
    return slot(date, time, duration, business, now, campaign)
  })
}

/** An incoming campaign fixes the business. Only one applicable service skips selection. */
export function campaignEntry(offers: Campaign[], id: number, business: number) {
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(business) || business < 1) return null
  const offer = offers.find(c => c.id === id && c.service?.id === business)
  if (!offer) return null
  const keys = offer.applicable_car_wash_services || []
  return {offer, keys, single: keys.length === 1 ? keys[0] : null}
}

/** Mobile :772, :826: a campaign is valid for a selection when every selected service is in its scope
  * (an empty scope covers all); one service outside makes the card disabled. A package counts as in the scope
  * when all its content services are (keyCovered). */
export function coversSelection(keys: string[], selected: string[]) {
  return selected.length > 0 && selected.every(key => keyCovered(keys, key))
}


export type ServiceStats = {
  serviceId: number
  totalWashes?: number
  total_washes?: number
  isFirstWashUsed?: boolean
  is_first_wash_used?: boolean
  availableRewards?: number
  available_rewards?: number
  washesUntilReward?: number | null
  washes_until_reward?: number | null
}

export function listOfferEligible(c: Campaign, stat: ServiceStats | undefined, pendingFirst?: boolean) {
  if (c.campaign_type === 'first_wash')
    return pendingFirst === false && !stat?.isFirstWashUsed && !stat?.is_first_wash_used &&
      Number(stat?.totalWashes ?? stat?.total_washes ?? 0) === 0
  if (c.campaign_type === 'loyalty')
    return Number(stat?.availableRewards ?? stat?.available_rewards ?? 0) > 0
  return c.campaign_type === 'happy_hours'
}

// Before date selection, compare potential savings. Checkout still validates the exact day and time.
export function bestWashOffer(offers: Campaign[], items: Item[], type: string) {
  let best: Campaign | undefined
  let savings = 0
  let effective = 0
  const gross = items.reduce((sum, item) => sum + item.price, 0)
  for (const offer of offers) {
    const amount = priceOffer(offer, items, type).savings
    if (!(amount > 0)) continue
    const value = Number(offer.discount_value) * (offer.discount_type === 'fixed_amount' ? 100 / gross : 1)
    if (amount > savings || (amount === savings && value > effective)) {
      best = offer
      savings = amount
      effective = value
    }
  }
  return { best, savings }
}

// Expo's provider list rounds percentage prices to lira. Payment uses the line-level quote.
export function washListPrice(gross: number, offer: Campaign | undefined, savings: number) {
  const exact = cents(gross - savings)
  if (!offer || offer.discount_type !== 'percentage' || savings <= 0) return exact
  const value = Math.min(100, Number(offer.discount_value))
  const rounded = Math.round(gross * (1 - value / 100))
  const limit = Number(offer.max_discount_amount)
  if (limit > 0 && gross - rounded > limit) return exact
  return rounded > 0 && rounded < gross ? rounded : exact
}
