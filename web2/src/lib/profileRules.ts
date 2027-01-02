export const GENDERS = ['Kadın', 'Erkek', 'Diğer']
export const FUEL_TYPES = ['Benzin', 'Benzin&LPG', 'Dizel', 'Hibrit', 'Elektrik']
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024

const text = (v: unknown) => String(v ?? '').trim()

export const phoneDigits = (v: unknown) => String(v ?? '').replace(/\D/g, '').slice(-10)
export const isMobilePhone = (v: unknown) => /^5\d{9}$/.test(phoneDigits(v))
export const phoneChanged = (next: unknown, current: unknown) => phoneDigits(next) !== phoneDigits(current)

/** "(5XX) XXX XX XX" while typing or pasting; 0 and +90 prefixes are dropped. The bracket closes with the
 *  fourth digit, so the backspace key can pass it. */
export function formatPhone(v: unknown): string {
  let digits = String(v ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length > 10 && digits.startsWith('90')) digits = digits.slice(2)
  const [, area, ...rest] = /^(\d{0,3})(\d{0,3})(\d{0,2})(\d{0,2})/.exec(digits) ?? []
  if (!area) return ''
  return ['(' + area + (rest[0] ? ')' : ''), ...rest.filter(Boolean)].join(' ')
}
/** A stored number the format would change (a short or foreign one) is shown as it is. */
export function storedPhone(v: unknown): string {
  const shown = formatPhone(v)
  return phoneDigits(shown) === phoneDigits(v) ? shown : String(v ?? '')
}

// Mobile birth date picker: the years 1931-2010.
export const BIRTH_MIN = '1931-01-01'
export const BIRTH_MAX = '2010-12-31'
export function calculateAge(birthDate: unknown, today = new Date()): number | null {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(birthDate ?? '')) ?? []
  if (!year) return null
  const thisMonth = today.getMonth() + 1
  const before = thisMonth < Number(month) || (thisMonth === Number(month) && today.getDate() < Number(day))
  const age = today.getFullYear() - Number(year) - (before ? 1 : 0)
  return age >= 0 ? age : null
}

export interface ProfileInput {
  name?: unknown
  surname?: unknown
  phone?: unknown
  adress?: unknown
  birthDate?: unknown
  gender?: unknown
}

export function profileError(input: ProfileInput, currentPhone?: unknown): string | null {
  if (!text(input.name) || !text(input.surname)) return 'Ad ve soyad alanları zorunludur.'
  if (text(input.gender) && !GENDERS.includes(text(input.gender))) return 'Geçersiz cinsiyet seçimi.'
  if (text(input.birthDate) && !/^\d{4}-\d{2}-\d{2}$/.test(text(input.birthDate))) return 'Geçersiz doğum tarihi.'
  const digits = phoneDigits(input.phone)
  if (digits && currentPhone !== undefined && phoneChanged(digits, currentPhone) && !isMobilePhone(digits)) {
    return 'Lütfen 5XX ile başlayan 10 haneli cep telefonu numaranızı girin.'
  }
  return null
}

export function profilePayload(input: ProfileInput) {
  const name = text(input.name)
  const surname = text(input.surname)
  return {
    fullName: `${name} ${surname}`.trim(),
    name,
    surname,
    phone: text(input.phone),
    adress: text(input.adress),
    birthDate: text(input.birthDate) || null,
    gender: text(input.gender) || null,
  }
}

export function avatarError(file: { type?: string; size?: number } | null | undefined): string | null {
  if (!file || !AVATAR_TYPES.includes(String(file.type)) || !file.size || file.size > AVATAR_MAX_BYTES) {
    return 'Profil fotoğrafı JPEG, PNG veya WebP olmalı ve 5 MB\'ı geçmemelidir.'
  }
  return null
}

/** Stores (file) or removes (null) the user's own photo and returns its new address. */
export async function saveAvatar(jwt: string, file: File | null, signal: AbortSignal): Promise<string> {
  const body = file ? new FormData() : undefined
  if (file) body?.append('files', file)
  const response = await fetch('/api/user/avatar', { signal, method: file ? 'POST' : 'DELETE', headers: { Authorization: 'Bearer ' + jwt }, body })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.success !== true) throw new Error(data.error || (file ? 'Fotoğraf yüklenemedi' : 'Profil fotoğrafı kaldırılamadı'))
  return data.avatar || ''
}

// MyVehicles uses Turkish casing. AddVehiclePostRegister uses ordinary uppercase.
export const garagePlateUpper = (v: unknown) => String(v ?? '').toLocaleUpperCase('tr-TR')
export const canonicalPlate = (v: unknown) => garagePlateUpper(v).replace(/[\s-]/g, '')

export interface VehicleInput {
  brand?: unknown
  model?: unknown
  year?: unknown
  plate?: unknown
  mileage?: unknown
  fuelType?: unknown
  paket?: unknown
  last_maintenance_mileage?: unknown
  inspection_date?: unknown
  countryCode?: unknown
  isForeign?: unknown
  chassisNumber?: unknown
}

const wholeNumber = (v: unknown) => /^\d{1,9}$/.test(text(v))

export function vehicleError(input: VehicleInput): string | null {
  if (!text(input.brand) || !text(input.model) || !text(input.year) || !canonicalPlate(input.plate) || !text(input.mileage) || !FUEL_TYPES.includes(text(input.fuelType))) {
    return 'Lütfen tüm zorunlu alanları doldurunuz.'
  }
  const year = Number(text(input.year))
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return 'Geçerli bir model yılı seçin.'
  if (!wholeNumber(input.mileage)) return 'Kilometre geçerli bir sayı olmalıdır.'
  if (text(input.last_maintenance_mileage) && !wholeNumber(input.last_maintenance_mileage)) return 'Son bakım kilometresi geçerli bir sayı olmalıdır.'
  if (text(input.inspection_date) && !/^\d{4}-\d{2}-\d{2}$/.test(text(input.inspection_date))) return 'Geçersiz muayene tarihi.'
  if (text(input.chassisNumber).length > 17) return 'Şase numarası en fazla 17 karakter olabilir.'
  if (text(input.countryCode) && !/^[A-Z]{2}$/.test(text(input.countryCode))) return 'Geçersiz ülke kodu.'
  return null
}

export function ownPlateDuplicate(plate: unknown, vehicles: { id: number | string; plate?: unknown }[], editingId?: number | string | null): boolean {
  const target = canonicalPlate(plate)
  if (!target) return false
  return vehicles.some(v => String(v.id) !== String(editingId ?? '') && canonicalPlate(v.plate) === target)
}

export function vehiclePayload(input: VehicleInput, editing: boolean) {
  const payload: Record<string, unknown> = {
    brand: text(input.brand),
    model: text(input.model),
    paket: text(input.paket) || null,
    year: Number(text(input.year)),
    plate: text(input.plate).toUpperCase(),
    mileage: parseInt(text(input.mileage), 10),
    last_maintenance_mileage: parseInt(text(input.last_maintenance_mileage), 10) || 0,
    inspection_date: text(input.inspection_date) || null,
    fuelType: text(input.fuelType),
    chassisNumber: text(input.chassisNumber) || null,
  }
  if (!editing) {
    payload.countryCode = text(input.countryCode) || 'TR'
    payload.isForeign = input.isForeign === true
  }
  return payload
}
