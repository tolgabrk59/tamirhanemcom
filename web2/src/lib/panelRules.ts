// Mobile reference: components/servisPaneli/kurulum.ts, components/servisPaneli/ServisPaneli.tsx,
// app/(user)/SaatKapatma.tsx and app/(user)/TechnicianManagement.tsx. Strapi re-validates every write.
export const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
export type DayHours = { open?: string | null; close?: string | null; closed?: boolean | null; isOpen?: boolean | null }
export type Service = {
  service_type?: string
  id?: number
  name?: string
  phone?: string | number | null
  location?: string | null
  latitude?: number | string | null
  longitude?: number | string | null
  rating?: number
  ratingCount?: number
  is_open_24_7?: boolean | null
  working_hours?: Partial<Record<string, DayHours | null>> | null
  car_wash_pricing?: Record<string, Record<string, { price?: number | string; active?: boolean }> | null> | null
  ProfilePicture?: { url?: string; data?: { attributes?: { url?: string } } | null } | null
}
export type SetupStep = { key: 'foto' | 'fiyat' | 'saat' | 'iletisim'; title: string; text: string; button: string; done: boolean }
export type Block = { id: number; tarih: string; baslangic: string; bitis: string; aciklama?: string | null; randevuId?: number | null }
export type Appointment = {
  serviceId?: number
  hiddenByUser?: boolean
  archivedByUser?: boolean
  rebookActionUntil?: number | null
  noShowMarked?: boolean
  id: number
  status: string
  appointmentDate: string
  timeSlot?: string
  preferredDateTime?: string | null
  estimated?: number | null
  createdAt?: string
  panelSlot?: { date: string; timeSlot: string } | null
  customerName?: string
  vehiclePlate?: string
  services?: string[]
  price?: number
  duration?: number
  readyAt?: string | null
  deliveredAt?: string | null
  completedAt?: string | null
  autoCompletedAt?: string | null
  processStartedAt?: string | null
  completedByService?: boolean
  completedByUser?: boolean
  started?: string | null
  received?: string | null
  hiddenByService?: boolean
  archivedByService?: boolean
}
export type Settlement = {
  durum?: string
  servis_payi?: number | string | null
  senaryo?: string | null
  sgate_released_at?: string | null
  tamamlandi_at?: string | null
  createdAt?: string
}
export type Reviewer = { name?: string | null; surname?: string | null; username?: string | null }
export type Rating = { id: number; value?: number; comment?: string | null; createdAt?: string; user?: { data?: { id: number; attributes?: Reviewer } | null } | null }
export type Period = 'gun' | 'hafta' | 'ay' | 'yil'
export const PERIODS: { key: Period; label: string }[] = [
  { key: 'gun', label: 'Bugün' },
  { key: 'hafta', label: 'Bu hafta' },
  { key: 'ay', label: 'Bu ay' },
  { key: 'yil', label: 'Bu yıl' },
]
const ACTIVE = ['Beklemede', 'Tarih Belirlendi', 'Onaylandı', 'İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor']
const ONGOING = ['İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor']

const pad = (n: number) => String(n).padStart(2, '0')
export const localDate = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const minutes = (s: string) => {
  const [h, m] = s.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const clock = (d: number) => pad(Math.floor(d / 60)) + ':' + pad(d % 60)
export const photoUrl = (s?: Service | null) => s?.ProfilePicture?.url || s?.ProfilePicture?.data?.attributes?.url || ''

export function hasPrice(s?: Service | null) {
  const pricing = s?.car_wash_pricing
  if (!pricing || typeof pricing !== 'object') return false
  return Object.values(pricing).some(
    (group) => !!group && typeof group === 'object' && Object.values(group).some((x) => !!x && x.active !== false && Number(x.price) > 0),
  )
}
export const dayClosed = (d?: DayHours | null) => !d || typeof d !== 'object' || d.isOpen === false || d.closed === true
export function hasHours(s?: Service | null) {
  if (s?.is_open_24_7 === true) return true
  const wh = s?.working_hours
  // Expo kurulum.ts checks isOpen only. Booking availability separately respects closed.
  return !!wh && typeof wh === 'object' && DAY_KEYS.some(k => {
    const day = wh[k]
    return day != null && typeof day === 'object' && day.isOpen !== false
  })
}
export const hasContact = (s?: Service | null) =>
  !!s?.phone && !!String(s.location || '').trim() && s.latitude != null && s.longitude != null
export function setupSteps(s?: Service | null): SetupStep[] {
  if (!s) return []
  return [
    { key: 'foto', done: !!photoUrl(s), title: 'İşletme fotoğrafı', text: 'Müşterinin ilk gördüğü kapak fotoğrafı. Temiz ve aydınlık bir kare seçin.', button: 'Fotoğraf seç' },
    { key: 'fiyat', done: hasPrice(s), title: 'Hizmetler ve fiyatlar', text: 'Sunduğunuz yıkama hizmetlerini ve fiyatlarını girin.', button: 'Fiyatları gir' },
    { key: 'saat', done: hasHours(s), title: 'Çalışma saatleri', text: 'Hangi gün ve saatlerde randevu alacağınızı belirleyin.', button: 'Saatleri belirle' },
    { key: 'iletisim', done: hasContact(s), title: 'Adres ve telefon', text: 'Müşterinin sizi bulabilmesi için konumunuzu ve telefonunuzu doğrulayın.', button: 'Bilgileri doğrula' },
  ]
}
export const setupMissing = (s?: Service | null) => setupSteps(s).filter((a) => !a.done)

export const nextDays = (now: Date, count = 30) =>
  Array.from({ length: count }, (_, i) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)))
export function dayRange(s: Service | null | undefined, date: string) {
  const day = s?.working_hours?.[DAY_KEYS[new Date(date + 'T00:00:00').getDay()]]
  if (s?.is_open_24_7) return { open: 0, close: 1440, closed: false }
  if (day && (day.isOpen === false || day.closed === true)) return { open: 480, close: 1200, closed: true }
  const open = day?.open ? minutes(String(day.open).slice(0, 5)) : 480
  let close = day?.close ? minutes(String(day.close).slice(0, 5)) : 1200
  if (close <= open) close = 1440
  return { open, close, closed: false }
}
export function startOptions(range: { open: number; close: number }) {
  const l: string[] = []
  for (let d = range.open; d < range.close; d += 30) l.push(clock(d))
  return l
}
export function endOptions(range: { close: number }, start: string) {
  if (!start) return []
  const l: string[] = []
  for (let d = minutes(start) + 30; d <= range.close; d += 30) l.push(clock(d))
  return l
}
export function groupBlocks<T extends Block>(list: T[]) {
  const m: Record<string, T[]> = {}
  for (const k of list) (m[k.tarih] = m[k.tarih] || []).push(k)
  return Object.keys(m).sort().map((tarih) => ({ tarih, rows: m[tarih] }))
}
export const blockLabel = (b: Block) => (b.randevuId ? '#' + b.randevuId + ' numaralı randevu için' : b.aciklama || 'Elle kapatıldı')
export const dayLabel = (date: string) =>
  new Date(date + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })

export const digitsOnly = (phone?: string | null) => String(phone || '').replace(/\D/g, '')
type StaffInput = { name: string; specialization?: string; phone?: string | null; age?: string; experience?: string }
export function staffPayload(input: StaffInput, service: number, wash: boolean) {
  const name = input.name.trim()
  if (!name) throw Error((wash ? 'Personel' : 'Teknisyen') + ' adı gereklidir.')
  const phone = digitsOnly(input.phone)
  const data = { name, service, specialization: (input.specialization || '').trim(), ...(phone ? { phone } : {}) }
  if (wash) return data
  if (!input.age?.trim()) throw Error('Yaş gereklidir.')
  if (!input.experience?.trim()) throw Error('Tecrübe bilgisi gereklidir.')
  const age = parseInt(input.age, 10)
  const experience = parseInt(input.experience, 10)
  if (isNaN(age) || age < 18 || age > 80) throw Error('Geçerli bir yaş girin (18-80 arası).')
  if (isNaN(experience) || experience < 0 || experience > 50) throw Error('Geçerli bir tecrübe yılı girin (0-50 arası).')
  return { ...data, age, experience }
}
export const staffSummary = (count?: { ay: number; toplam: number } | null) =>
  count?.toplam ? 'Bu ay ' + count.ay + ' iş · toplam ' + count.toplam : 'Henüz tamamlanan iş yok'
export const deleteWarning = (name: string, wash = true) =>
  '"' + name + '" adlı ' + (wash ? 'personeli' : 'teknisyeni') + ' silmek istediğinize emin misiniz? Geçmiş randevulardaki adı korunur.'

export function appointmentTime(a: Appointment) {
  if (a.panelSlot === null) return null
  const date = String(a.panelSlot?.date ?? a.appointmentDate ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const t = new Date(date + 'T' + ((a.panelSlot?.timeSlot ?? a.timeSlot ?? '').split('-')[0].trim() || '09:00') + ':00')
  return isNaN(t.getTime()) ? null : t
}
type FlowState = 'done' | 'ongoing' | 'due' | 'next' | 'future'
type FlowItem = { at: Date } & (
  | { block: Block }
  | { appointment: Appointment; original: Date; otherDay: boolean; state: FlowState }
)

// Expo appointmentBadgeStore uses Turkey time, independent of the dashboard's local day.
function requiresOwnerAction(a: Appointment, now: Date) {
  if (a.status === 'Beklemede') return true
  if (a.completedByService) return false
  const approved = a.status === 'Onaylandı'
  if (!approved && a.status !== 'İşlem Başladı' && a.status !== 'Araç Hazır') return false
  if (a.status === 'İşlem Başladı' && a.estimated && (a.started || a.processStartedAt)) return false

  return actionStart(a) <= now.getTime() + (approved ? 15 * 60_000 : 0)
}

function actionStart(a: Appointment) {
  const slot = a.panelSlot
  return slot
    ? Date.parse(slot.date + 'T' + (slot.timeSlot.split('-')[0] || '00:00') + ':00+03:00')
    : Date.parse(a.preferredDateTime || '')
}

function requiresCustomerAction(a: Appointment, now: Date) {
  if (a.status === 'Tarih Belirlendi') return true
  if (a.status === 'Ödeme Bekliyor') return (a.rebookActionUntil ?? 0) > now.getTime()
  return !!a.completedByService && !a.completedByUser &&
    ['Onaylandı', 'İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor'].includes(a.status) &&
    actionStart(a) <= now.getTime()
}

export function appointmentBadge(rows: Appointment[], serviceId: number | undefined, now: Date) {
  return rows.filter(a => serviceId
    ? a.serviceId === serviceId && !a.hiddenByService && !a.archivedByService && requiresOwnerAction(a, now)
    : !a.hiddenByUser && !a.archivedByUser && requiresCustomerAction(a, now)).length
}

export const ownerFilters = ['Aksiyon Bekleyen', 'Yanıt Bekleyen', 'Yaklaşanlar', 'Onaylanan', 'İşlemde', 'Tamamlama/Telafi', 'Tamamlanan', 'İptal/Red']
export const customerFilters = ['Yaklaşan', 'Onaylı', 'Red/İptal', 'Tamamlanan']

function cancelledVisit(a: Appointment, now: Date) {
  return ['İptal', 'Reddedildi', 'Kullanıcı Gelmedi'].includes(a.status) ||
    (!!a.noShowMarked && (a.status === 'Tamamlandı' ||
      (a.status === 'Ödeme Bekliyor' && (a.rebookActionUntil ?? 0) <= now.getTime())))
}

export function matchesVisitFilter(a: Appointment, filter: string, now: Date) {
  const status = a.status
  const rebook = status === 'Ödeme Bekliyor' && (a.rebookActionUntil ?? 0) > now.getTime()
  switch (filter) {
    case 'Aksiyon Bekleyen': return requiresOwnerAction(a, now)
    case 'Yanıt Bekleyen': return status === 'Tarih Belirlendi'
    case 'Yaklaşanlar':
    case 'Onaylanan': {
      if (status !== 'Onaylandı') return false
      const remaining = a.panelSlot?.timeSlot ? actionStart(a) - now.getTime() : NaN
      return filter === 'Yaklaşanlar' ? remaining > 0 && remaining <= 86400000 : !Number.isFinite(remaining) || remaining > 86400000
    }
    case 'İşlemde': return status === 'İşlem Başladı' || (status === 'Araç Hazır' && !a.completedByService)
    case 'Tamamlama/Telafi': return rebook || status === 'Tamamlama Bekleniyor' ||
      (['Onaylandı', 'İşlem Başladı', 'Araç Hazır'].includes(status) && !!a.completedByService && !a.completedByUser)
    case 'Yaklaşan': return rebook || ['Beklemede', 'Tarih Belirlendi', 'Onaylandı', 'İşlem Başladı', 'Araç Hazır', 'Tamamlama Bekleniyor'].includes(status)
    case 'Onaylı': return status === 'Onaylandı'
    case 'Tamamlanan': return status === 'Tamamlandı' && !a.noShowMarked
    case 'Red/İptal':
    case 'İptal/Red': return cancelledVisit(a, now)
    default: return false
  }
}

export function visitPriority(a: Appointment, owner: boolean, now: Date) {
  if (!owner) return requiresCustomerAction(a, now) ? 0 : 1
  if (a.status === 'Beklemede') return 0
  if (cancelledVisit(a, now)) return 3
  return requiresOwnerAction(a, now) ? 1 : 2
}

export function flowCounts(list: Appointment[], now: Date, blocks: Block[] = []) {
  const today = localDate(now)
  const tomorrow = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
  const visible = list.filter((a) => !a.hiddenByService && !a.archivedByService)
  const timed = visible.map((a) => ({ a, t: appointmentTime(a) })).filter((x): x is { a: Appointment; t: Date } => !!x.t && ACTIVE.concat('Tamamlandı').includes(x.a.status))
  const nextWeek = new Date(weekStart)
  nextWeek.setDate(nextWeek.getDate() + 7)
  const items: FlowItem[] = []
  for (const { a, t } of timed) {
    const otherDay = localDate(t) !== today
    let at = t
    if (otherDay) {
      const times = [a.deliveredAt, a.completedAt, a.autoCompletedAt, a.readyAt, a.started, a.processStartedAt, a.received]
        .map(value => value ? new Date(value) : null)
        .filter((date): date is Date => !!date && localDate(date) === today)
      if (!times.length && !ONGOING.includes(a.status)) continue
      if (times.length) at = new Date(Math.max(...times.map(date => date.getTime())))
    }
    const done = a.status === 'Tamamlandı' || (a.completedByService && !a.completedByUser)
    const state = done ? 'done' : ONGOING.includes(a.status) ? 'ongoing' : otherDay || at <= now ? 'due' : 'future'
    items.push({ appointment: a, at, original: t, otherDay, state })
  }
  // CarWashMyAppointments.gomuluListe reports the length after taking five.
  const actionIds = visible.filter(a => requiresOwnerAction(a, now))
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, 5)
    .map(a => a.id)
  const todayCount = items.length
  for (const block of blocks) {
    if (block.tarih !== today || block.randevuId) continue
    const at = new Date(today + 'T' + block.baslangic.slice(0, 5))
    if (Number.isFinite(at.getTime())) items.push({ at, block })
  }
  items.sort((x, y) => x.at.getTime() - y.at.getTime())
  const visits = items.filter(item => 'appointment' in item)
  const next = visits.find(item => item.state === 'future' && item.appointment.status === 'Onaylandı')
  if (next) next.state = 'next'
  const priority = visits.find(item => item.state === 'due') ?? visits.find(item => item.state === 'ongoing') ?? next
  const finished = visits.filter(item => item.state === 'done').length
  const underway = visits.filter(item => item.state === 'due' || item.state === 'ongoing').length
  return {
    items, priorityId: priority?.appointment.id, finished, underway, waiting: todayCount - finished - underway,
    today: todayCount,
    weekRemaining: timed.filter(x => x.t > now && x.t < nextWeek && x.a.status !== 'Tamamlandı').length,
    tomorrow: timed.filter((x) => localDate(x.t) === tomorrow && x.a.status !== 'Tamamlandı').length,
    weekCompleted: timed.filter((x) => x.a.status === 'Tamamlandı' && x.t >= weekStart).length,
    actionIds, pending: actionIds.length,
  }
}
export function periodStart(period: Period, now: Date) {
  if (period === 'gun') return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'hafta') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
  if (period === 'ay') return new Date(now.getFullYear(), now.getMonth(), 1)
  return new Date(now.getFullYear(), 0, 1)
}
export function earnings(list: Settlement[], period: Period, now: Date) {
  const valid = list.filter((h) => h.durum !== 'iptal' && Number(h.servis_payi) > 0 && !String(h.senaryo || '').startsWith('free_rebook_'))
  const released = (h: Settlement) => !!h.sgate_released_at || h.durum === 'servise_odendi'
  const start = periodStart(period, now).getTime()
  const sum = (rows: Settlement[]) => rows.reduce((t, h) => t + Number(h.servis_payi), 0)
  return {
    period: sum(valid.filter((h) => Date.parse(String(h.tamamlandi_at || h.createdAt || '')) >= start)),
    pendingTransfer: sum(valid.filter((h) => !released(h))),
  }
}
export const ratingValues = (list: Rating[]) => list.map((x) => Math.min(5, Math.max(1, Math.round(Number(x.value) || 0))))
export const ratingDistribution = (values: number[]) =>
  [5, 4, 3, 2, 1].map((n) => ({ n, ratio: values.length ? values.filter((p) => p === n).length / values.length : 0 }))
export function reviewerName(u?: Reviewer | null) {
  const name = (u?.name || '').trim(), surname = (u?.surname || '').trim()
  if (!name) return 'Müşteri'
  return surname ? name + ' ' + surname.charAt(0).toLocaleUpperCase('tr-TR') + '.' : name
}
export const unansweredCount = (list: { status?: string; attributes?: { status?: string } }[]) =>
  list.filter((q) => (q.status || q.attributes?.status) !== 'answered').length
export function panelWarnings(s?: Service | null) {
  if (!s) return []
  const l: { title: string; text: string; critical: boolean; step: SetupStep['key'] }[] = []
  const wh = s.working_hours
  if (!(s.is_open_24_7 === true || (!!wh && typeof wh === 'object' && DAY_KEYS.some((k) => wh[k] && typeof wh[k] === 'object'))))
    l.push({ step: 'saat', title: 'Çalışma saatleriniz tanımlı değil', text: 'Tanımlanana kadar randevu alınamaz.', critical: true })
  if (!s.car_wash_pricing || Object.keys(s.car_wash_pricing).length === 0)
    l.push({ step: 'fiyat', title: 'Hizmet ve fiyat girilmemiş', text: 'Müşteri seçebileceği bir hizmet göremez.', critical: true })
  if (!photoUrl(s)) l.push({ step: 'foto', title: 'Profil fotoğrafınız yok', text: 'Fotoğrafı olan işletmeler daha çok tercih edilir.', critical: false })
  return l
}
export function todayHours(s: Service | null | undefined, now: Date) {
  if (s?.is_open_24_7) return '7/24 açık'
  const g = s?.working_hours?.[DAY_KEYS[now.getDay()]]
  if (!g) return 'Tanımlı değil'
  if (g.isOpen === false || g.closed === true) return 'Bugün kapalı'
  return g.open && g.close ? String(g.open).slice(0, 5) + '–' + String(g.close).slice(0, 5) : 'Tanımlı değil'
}


const historyStatuses = new Set(['Onaylandı', 'Tamamlandı', 'İşlem Başladı', 'Araç Hazır',
  'Tamamlama Bekleniyor', 'Kullanıcı Gelmedi', 'Ödeme Bekliyor', 'İptal', 'Reddedildi'])

// PastOffers uses the first agreed slot's end, never the proposed date or the archive flag.
type OfferVisit = Appointment & {
  offerPrice?: number
  primary?: { date: string; timeSlot: string } | null
  offerMatchedAt?: string
  updatedAt?: string
}
export function pastServiceOffers<T extends OfferVisit>(rows: T[], serviceId: number, now: number): T[] {
  const order = (row: T) => Date.parse(row.completedAt || row.primary?.date || row.updatedAt || row.createdAt || '') || 0
  return rows.filter(row => {
    if (row.serviceId !== serviceId || row.hiddenByService || row.archivedByService ||
        row.status !== 'Onaylandı' || !row.offerPrice || !Number.isFinite(row.offerPrice)) return false
    if (!row.primary) return Date.parse(row.offerMatchedAt || '') < now
    const end = row.primary.timeSlot.split('-')[1]?.trim()
    if (!end || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(end)) return false
    return Date.parse(row.primary.date.slice(0, 10) + 'T' + end.padStart(5, '0') + ':00+03:00') < now
  }).sort((a, b) => order(b) - order(a))
}

export function inVisitHistory(a: Appointment, now: number) {
  if (!historyStatuses.has(a.status) || !a.panelSlot?.date) return false
  if (a.archivedByService || a.archivedByUser) return true
  const end = a.panelSlot.timeSlot?.split('-')[1]?.trim()
  if (!end || !/^\d{2}:\d{2}$/.test(end)) return false
  return Date.parse(a.panelSlot.date.slice(0, 10) + 'T' + end + ':00+03:00') < now
}
