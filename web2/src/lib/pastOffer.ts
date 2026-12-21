// PastOffers reads both flat Strapi rows and populated v4 relations.
type Row = Record<string, unknown>
export function flat(value: unknown): Row {
  if (!value || typeof value !== 'object') return {}
  const row = value as Row
  if ('data' in row) return flat(row.data)
  return { ...(row.attributes as Row), ...row }
}
function text(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}
function date(value: unknown): string {
  if (typeof value === 'string' && /^[{"]/.test(value.trim())) {
    try { value = JSON.parse(value) } catch { return '' }
  }
  const stamp = text(flat(value).date, value)
  return /^\d{4}-\d\d-\d\d/.test(stamp) && Number.isFinite(Date.parse(stamp)) ? stamp : ''
}
function amount(value: unknown) {
  const valueText = text(value)
  return valueText && Number.isFinite(Number(valueText)) ? Number(valueText) : null
}
export function pastOfferTime(value: unknown) {
  if (!Array.isArray(value)) return Date.parse(date(value))
  const first = value[0]
  const end = text(first?.timeSlot).split('-')[1]?.trim()
  if (!end || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(end)) return NaN
  return Date.parse(date(first.date).slice(0, 10) + 'T' + end.padStart(5, '0') + ':00+03:00')
}

export function offerDetails(row: Row) {
  const car = flat(row.vehicle), service = flat(row.service), category = flat(row.category)
  const matches = Array.isArray(row.matchedDate) ? row.matchedDate : []
  const preferred = date(row.preferredDateTime)
  const preferredDay = preferred && new Date(preferred).toISOString().slice(0, 10)
  const slots = Array.isArray(row.availableDates) ? row.availableDates : []
  const attachments = Array.isArray(row.attachments) ? row.attachments : (row.attachments as { data?: unknown[] })?.data
  const city = text(service.city, service.City, service.il, service.sehir)
  const province = text(service.province, service.Province)
  const address = [text(service.address, service.Address, service.fullAddress),
    text(service.district, service.District, service.ilce), city, city !== province && province].filter(Boolean).join(', ')
  return {
    serviceAddress: text(service.location, address),
    categoryId: Number.isSafeInteger(category.id) ? Number(category.id) : null,
    fault: text(row.faultDescription),
    technician: text(flat(row.technician).name),
    vehicle: row.vehicle && Object.keys(car).length ? {
      brand: text(car.brand, car.Brand), model: text(car.model, car.Model),
      year: text(car.year, car.Year, car.modelYear, car.model_year),
      plate: text(car.plate, car.Plate, car.licensePlate, car.license_plate),
      fuel: text(car.fuelType, car.fuel_type, car.FuelType, car.yakit_turu, car.yakitTuru),
      mileage: text(car.mileage, car.kilometre, car.Kilometre, car.odometer, car.km),
      maintenance: text(car.last_maintenance_mileage, car.lastMaintenanceMileage, car.sonBakimKm),
      inspection: date(text(car.lastInspection, car.son_muayene, car.sonMuayene, car.lastInspectionDate,
        car.last_inspection_date, car.muayeneTarihi, car.muayene_tarihi, car.inspectionDate, car.inspection_date,
        car.LastInspection, car.SonMuayene)),
    } : null,
    created: date(row.createdAt), preferred,
    preferredAllDay: !!preferredDay && slots.filter(slot => date(slot?.date).slice(0, 10) === preferredDay).length >= 3,
    offered: date(row.offerDate),
    matched: date(matches[0]?.date ?? row.matchedDate),
    slot: matches.length === 3 ? 'Tüm Gün' : text(matches[0]?.timeSlot),
    completed: date(row.CompletedDate), completedAt: date(row.completedAt),
    total: amount(row.totalCost), payment: amount(row.PaymentHistory),
    urgent: row.isUrgent === true,
    condition: Array.isArray(row.vehicleCondition) ? row.vehicleCondition.map(v => text(v)).filter(Boolean) : [],
    attachments: Array.isArray(attachments) ? attachments.map((v, i) => text(flat(v).name) || 'Ek ' + (i + 1)) : [],
  }
}
export type OfferDetails = ReturnType<typeof offerDetails>
