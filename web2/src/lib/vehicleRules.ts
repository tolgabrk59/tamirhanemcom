// Rules of the mobile "Araçlarım" screen (MyVehicles.tsx, RegistrationUploadModal.tsx)

export const START_YEAR = 1985
export const VIN_MAX = 17
export const DEFAULT_FOREIGN_COUNTRY = 'DE'
export const REGISTRATION_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
export const REGISTRATION_MAX_BYTES = 10 * 1024 * 1024
export const VEHICLE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const VEHICLE_IMAGE_MAX_BYTES = 10 * 1024 * 1024

export const TEXT = {
  required: 'Lütfen tüm zorunlu alanları doldurunuz.',
  duplicateOwn: 'Bu plaka zaten araçlarınız arasında kayıtlı.',
  invalidPlate: 'Geçersiz plaka formatı',
  fixPlate: 'Plakayı düzeltiniz',
  invalidMileage: 'Geçerli km girin',
  deleteTitle: 'Aracı Sil?',
  deleteBody: 'Bu işlem geri alınamaz. Devam etmek istiyor musunuz?',
  addedTitle: 'Araç Eklendi',
  addedBody: 'Servis işlemlerine devam etmek için aracınızı doğrulamanız önerilir.',
  washAddedTitle: 'Araç Eklendi!',
  washAddedBody: 'Aracınız başarıyla garajınıza eklendi. Artık randevu alırken bu aracı seçebilirsiniz.',
  plateTakenTitle: 'Plaka Zaten Kayıtlı',
  plateTakenBody: 'Bu plaka başka bir hesapta kayıtlı. Aracı üzerinize almak için doğrulama yapmalısınız.',
  registrationTitle: 'Ruhsat Yükle',
  registrationHint: 'Ruhsat belgenizin tüm bilgilerinin net bir şekilde görüldüğünden emin olun.',
  registrationMissing: 'Lütfen önce bir ruhsat fotoğrafı seçin.',
  registrationDone: 'Ruhsat belgeniz yüklendi. Aracınız doğrulandı.',
  registrationFailed: 'Ruhsat yüklenirken bir hata oluştu.',
  registrationType: 'Ruhsat yalnız JPG, PNG, WEBP veya HEIC olabilir.',
  registrationSize: 'Ruhsat dosyası 10 MB\'dan büyük olamaz.',
  imageInvalid: 'Araç fotoğrafı JPEG, PNG veya WebP olmalı ve 10 MB\'ı geçmemelidir.',
}

export const registrationInfo = (vehicleName: string) =>
  `${vehicleName || 'Araç'} aracınızın randevu ve diğer işlemlerde kullanılabilmesi için ruhsat belgenizi yükleyin.`

/** Newest first; the next model year is offered from October on. */
export function modelYears(now: Date = new Date()): number[] {
  const last = now.getFullYear() + (now.getMonth() >= 9 ? 1 : 0)
  const years: number[] = []
  for (let year = last; year >= START_YEAR; year--) years.push(year)
  return years
}

// Registration and VIN use ordinary uppercase, unlike the garage plate field.
export const plateUpper = (v: unknown) => String(v ?? '').toUpperCase()
export const plateMaxLength = (isForeign: boolean) => (isForeign ? 15 : 12)
export const platePlaceholder = (isForeign: boolean) => (isForeign ? 'AB 1234 CD' : '34 ABC 123')
export const plateCountry = (isForeign: boolean, country: string) => (isForeign ? country : 'TR')
export const isCountryCode = (v: unknown) => /^[A-Z]{2}$/.test(String(v ?? ''))

/** Toggling "Yabancı Plaka" picks DE, switching back returns to TR. */
export function toggleForeign(isForeign: boolean) {
  return { isForeign: !isForeign, country: isForeign ? 'TR' : DEFAULT_FOREIGN_COUNTRY }
}

export function countryOptions(data: unknown): { label: string; value: string }[] {
  if (!data || typeof data !== 'object') return []
  return Object.entries(data as Record<string, { name?: unknown }>)
    .filter(([code]) => isCountryCode(code))
    .map(([code, info]) => ({ label: `${String(info?.name ?? code)} (${code})`, value: code }))
}

export interface PlateCheck {
  valid?: boolean
  exists?: boolean
  message?: string
}

/** Error shown under the plate after blur; in car-wash mode a wrong format does not block. */
export function plateFormatError(check: PlateCheck | null | undefined, carWash: boolean): string {
  if (!check || check.valid !== false || carWash) return ''
  return check.message || TEXT.invalidPlate
}

/** What the add button does after the plate check (skipped entirely in car-wash mode). */
export function addDecision(check: PlateCheck | null | undefined, carWash: boolean): { action: 'create' | 'reject' | 'claim'; message?: string } {
  if (carWash || !check) return { action: 'create' }
  if (!check.valid) return { action: 'reject', message: check.message || TEXT.invalidPlate }
  if (check.exists) return { action: 'claim' }
  return { action: 'create' }
}

/** Step after a vehicle is created. */
export function afterCreate(requireVerification: boolean, carWash: boolean): 'success' | 'registration' | 'verifyPrompt' {
  if (carWash) return 'success'
  return requireVerification ? 'registration' : 'verifyPrompt'
}

/** "Kişiselleştirilmiş Deneyim" is asked after the first vehicle, never in car-wash mode. */
export const asksPreference = (vehicleCount: number, carWash: boolean) => vehicleCount === 1 && !carWash

export const digitsOnly = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '')
export const mileageHint = (v: unknown) => (/^\d+$/.test(String(v ?? '')) && parseInt(String(v), 10) === 0 ? TEXT.invalidMileage : '')
export const cleanVin = (v: unknown) => plateUpper(v).slice(0, VIN_MAX)

export interface PostRegisterInput {
  brand?: unknown
  model?: unknown
  year?: unknown
  plate?: unknown
  mileage?: unknown
  fuelType?: unknown
}

/** Field messages of the mobile post-register vehicle form (AddVehiclePostRegister.tsx). */
export function postRegisterError(input: PostRegisterInput): string | null {
  const text = (v: unknown) => String(v ?? '').trim()
  if (!text(input.brand) || !text(input.model) || !text(input.year)) return 'Lütfen marka, model ve yıl seçin.'
  if (!text(input.plate)) return 'Lütfen aracınızın plakasını girin.'
  if (!text(input.mileage)) return 'Lütfen aracınızın kilometresini girin.'
  if (!text(input.fuelType)) return 'Lütfen yakıt türü seçin.'
  if (Number.isNaN(parseInt(text(input.mileage), 10))) return 'Kilometre alanı sadece rakamlardan oluşmalıdır.'
  return null
}

type Picked = { type?: string; size?: number } | null | undefined

export function registrationFileError(file: Picked): string | null {
  if (!file) return TEXT.registrationMissing
  if (!REGISTRATION_TYPES.includes(String(file.type).toLowerCase())) return TEXT.registrationType
  if (!file.size || file.size > REGISTRATION_MAX_BYTES) return TEXT.registrationSize
  return null
}

export function vehicleImageError(file: Picked): string | null {
  if (!file || !VEHICLE_IMAGE_TYPES.includes(String(file.type)) || !file.size || file.size > VEHICLE_IMAGE_MAX_BYTES) return TEXT.imageInvalid
  return null
}

/** Strapi returns the media either flat or under data.attributes; relative urls get the API origin. */
export function mediaUrl(media: unknown, origin: string): string {
  const m = media as { url?: unknown; data?: { attributes?: { url?: unknown } } } | null | undefined
  const url = String(m?.data?.attributes?.url ?? m?.url ?? '')
  if (!url) return ''
  return url.startsWith('http') ? url : `${origin}${url}`
}

/** Strapi answers the own-duplicate case with an ASCII message; the code is mapped to the mobile text. */
export const serverVehicleError = (message: unknown, code: unknown, fallback: string) =>
  code === 'DUPLICATE_PLATE_OWN' ? TEXT.duplicateOwn : String(message || fallback)
