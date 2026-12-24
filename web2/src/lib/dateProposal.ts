// "Başka tarih iste" (POST appointments/:id/request-new-date) guard.
// Strapi requestNewDate (appointment.js) restores customer_preferred_slots, else matchedDate, and
// lifecycles.js rejects the record when those slots carry more than one distinct day (HTTP 500).
// Slots come back from the API as an array or a JSON string; a day is the date string before "T".
export type ProposalSlotLike = { date?: unknown; timeSlot?: unknown } | null | undefined

export function slotDay(slot: ProposalSlotLike): string {
  return typeof slot?.date === 'string' ? slot.date.split('T')[0].slice(0, 10) : ''
}

export function slotArray(raw: unknown): ProposalSlotLike[] {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }
  return Array.isArray(raw) ? (raw as ProposalSlotLike[]) : []
}

export function distinctProposalDays(slots: unknown): string[] {
  const days = new Set<string>()
  for (const slot of slotArray(slots)) {
    // lifecycles.js compares only the day of every restored slot, timeSlot is irrelevant there.
    if (slotDay(slot)) days.add(slotDay(slot))
  }
  return [...days]
}

export const MULTI_DAY_REQUEST_BLOCK =
  'Yeni tarih talebi gönderilemedi: kayıtlı tarih tercihleriniz birden fazla günü içeriyor ve ' +
  'servis bu talebi işleyemiyor. Önerilen tarihi onaylayabilir ya da reddedebilirsiniz; ' +
  'farklı bir gün için servisinizle görüşün. Randevunuz ve mevcut öneri değişmedi.'

// Exact slots the backend will restore for the request; null when a same-day request is valid.
export function multiDayRequestBlock(slots: unknown): string | null {
  return distinctProposalDays(slots).length > 1 ? MULTI_DAY_REQUEST_BLOCK : null
}
