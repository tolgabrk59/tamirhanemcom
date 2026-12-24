export interface RegistrationInput {
  firstName: string
  lastName: string
  username: string
  password: string
  passwordRepeat: string
  phone: string
  birthDate: string
  terms: boolean
  kvkk: boolean
}

export type Availability =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available' }
  | { status: 'unavailable' | 'invalid'; reason: string }

/** Fail-closed: telefon/kullanıcı adı müsaitliği doğrulanamayan kayıt ilerlemez, SMS kodu tüketilmez. */
export const CHECK_UNREACHABLE = 'Kayıt şu an doğrulanamıyor. Lütfen birkaç dakika sonra tekrar deneyin.'
export const cleanUsername = (value: string) => value.replace(/\s/g, '').toLowerCase()

export const NAME_PATTERN = /^[a-zA-ZçÇğĞıİöÖşŞüÜ\s]+$/
export const USERNAME_PATTERN = /^[a-z0-9_]+$/
export const NAME_MAX = 30
export const USERNAME_MAX = 20
export const PASSWORD_MAX = 30
/** Mobile's input stops at 10, but Strapi issues codes of up to 11 characters (6 of the username + 5 random). */
export const REFERRAL_MAX = 11
export const REFERRAL_MIN = 3
export const REFERRAL_DEBOUNCE_MS = 500
export const REFERRAL_STORAGE_KEY = 'pending_referral_code'
/** Seconds the sign-up code countdown shows, and when resend unlocks (mobile DogrulamaKoduModal). */
export const OTP_VALIDITY_SECONDS = 120
export const OTP_RESEND_SECONDS = 60
/** Mobile ForgetPassword counts down from 3:00. */
export const RECOVERY_VALIDITY_SECONDS = 180

/** 5XX XXX XX XX while typing; a pasted +90 or a leading 0 is dropped. */
export const formatPhone = (value: string) => {
  const d = value.replace(/\D/g, '').replace(/^90/, '').replace(/^0/, '').slice(0, 10)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)} ${d.slice(3)}`
  if (d.length <= 8) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`
}

/** Mobile password inputs drop whitespace while typing. */
export const cleanPassword = (value: string) => value.replace(/\s/g, '').slice(0, PASSWORD_MAX)

export const cleanReferralCode = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, REFERRAL_MAX)

/** Mobile sends the address typed by the user, else `${username}@temp.com`. */
export const registrationEmail = (email: string, username: string) => email.trim() || `${username.trim()}@temp.com`

export const formatTimer = (seconds: number) => {
  const left = Math.max(0, Math.floor(seconds))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

export function otpClock(sentAt: number | null, now: number, validity = OTP_VALIDITY_SECONDS) {
  if (sentAt === null) return { left: validity, text: formatTimer(validity), expired: false, canResend: false }
  const elapsed = Math.max(0, Math.floor((now - sentAt) / 1000))
  const left = Math.max(0, validity - elapsed)
  return { left, text: formatTimer(left), expired: left <= 0, canResend: elapsed >= OTP_RESEND_SECONDS }
}

export interface ReferralState {
  /** true: accepted, false: rejected, null: unknown (never blocks registration). */
  valid: boolean | null
  referrerName: string | null
  error: string | null
}

export const REFERRAL_IDLE: ReferralState = { valid: null, referrerName: null, error: null }

/** Maps the validation answer like mobile SignUp.validateReferralCode; `status` 0 means no answer. */
export function referralState(status: number, data: { valid?: unknown; referrer_name?: unknown; message?: unknown } | null): ReferralState {
  if (status >= 200 && status < 300) {
    if (data?.valid) return { valid: true, referrerName: typeof data.referrer_name === 'string' && data.referrer_name ? data.referrer_name : null, error: null }
    return { valid: false, referrerName: null, error: (typeof data?.message === 'string' && data.message) || 'Geçersiz referans kodu' }
  }
  if (status === 404) return { valid: false, referrerName: null, error: 'Bu referans kodu bulunamadı' }
  return { valid: null, referrerName: null, error: 'Kod doğrulanamadı, daha sonra tekrar deneyin' }
}

/** Only a code the validation accepted is sent; anything else registers without a referral. */
export const referralToSend = (code: string, state: ReferralState) => (state.valid === true && code ? code : null)

export function loginInputError(identifier: string, password: string): string | null {
  if (!identifier.trim()) return 'Lütfen kullanıcı adınızı girin'
  if (!password) return 'Lütfen şifrenizi girin'
  return null
}

export const LOGIN_NETWORK_ERROR = 'İnternet bağlantınızı kontrol edip tekrar deneyin.'
export const LOGIN_UNEXPECTED_ERROR = 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.'

type ApiMessage = { message?: unknown; error?: unknown } | null
const backendMessage = (data: ApiMessage, errorFirst: boolean) => {
  const nested = data?.error && typeof data.error === 'object' ? (data.error as { message?: unknown }).message : undefined
  const order = errorFirst ? [nested, data?.message] : [data?.message, nested]
  return order.find((m): m is string => typeof m === 'string' && m !== '') || ''
}

export function recoveryInputError(username: string, phone: string): string | null {
  if (!username.trim()) return 'Lütfen kullanıcı adınızı girin'
  if (phone.replace(/\D/g, '').length !== 10) return 'Geçerli bir telefon numarası girin'
  return null
}

export function recoveryPasswordError(password: string, repeat: string): string | null {
  if (password.length < 6) return 'Şifre en az 6 karakter olmalı'
  if (password !== repeat) return 'Şifreler eşleşmiyor'
  return null
}

/** Forgot-password messages of mobile ForgetPassword; `status` 0 means the server could not be reached. */
export function recoveryErrorMessage(step: 'send' | 'resend' | 'reset', status: number, data: ApiMessage): string {
  if (status >= 200 && status < 300) return backendMessage(data, false) || (step === 'reset' ? 'Şifre değiştirilemedi.' : 'SMS gönderilemedi')
  if (step === 'resend') return backendMessage(data, true) || 'SMS servisi şu an kullanılamıyor'
  if (step === 'reset') {
    if (!status) return 'Sunucuya bağlanılamadı.'
    return backendMessage(data, false) || 'Şifre değiştirme sırasında bir hata oluştu.'
  }
  if (!status) return 'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin.'
  if (status === 404) return 'Servis bulunamadı. Lütfen daha sonra tekrar deneyin.'
  if (status === 403) return 'Erişim engellendi. Lütfen daha sonra tekrar deneyin.'
  return backendMessage(data, true) || 'Beklenmeyen bir hata oluştu.'
}

/** Checks of mobile CompleteGoogleProfile, plus the username characters the social register endpoint accepts. */
export function socialRegistrationError(input: { username: string; phone: string; terms: boolean; kvkk: boolean }): string | null {
  const username = input.username.trim()
  if (username.length < 5) return 'Kullanıcı adı en az 5 karakter olmalıdır.'
  if (!USERNAME_PATTERN.test(username)) return USERNAME_FORMAT_ERROR
  if (!/^5\d{9}$/.test(input.phone.replace(/\D/g, ''))) return 'Geçerli bir telefon numarası girin.'
  if (!input.terms) return 'Kullanıcı sözleşmesini onaylamanız zorunludur.'
  if (!input.kvkk) return 'KVKK aydınlatma metnini onaylamanız zorunludur.'
  return null
}

export const USERNAME_FORMAT_ERROR = 'Kullanıcı adı sadece küçük harf, rakam ve alt çizgi içerebilir.'
export const OTP_LENGTH_ERROR = 'Lütfen 6 haneli doğrulama kodunu girin.'

/** Full years between a YYYY-MM-DD birth date and `now`; null when the date is not a real calendar day. */
export function ageOn(birthDate: string, now: Date = new Date()): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate)
  if (!parts) return null
  const year = Number(parts[1])
  const month = Number(parts[2]) - 1
  const day = Number(parts[3])
  const date = new Date(year, month, day)
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null
  let age = now.getFullYear() - year
  const months = now.getMonth() - month
  if (months < 0 || (months === 0 && now.getDate() < day)) age--
  return age
}

/** Checks, order and messages of mobile SignUp, with the character rules of mobile Onboarding. */
export function registrationError(input: RegistrationInput, now: Date = new Date()): string | null {
  if (input.firstName.trim().length < 2) return 'Ad en az 2 karakter olmalı'
  if (!NAME_PATTERN.test(input.firstName)) return 'Ad en az 2 karakter olmalı ve özel karakter içermemelidir.'
  if (input.lastName.trim().length < 2) return 'Soyad en az 2 karakter olmalı'
  if (!NAME_PATTERN.test(input.lastName)) return 'Soyad en az 2 karakter olmalı ve özel karakter içermemelidir.'
  if (input.username.length < 5) return 'Kullanıcı adı en az 5 karakter olmalı'
  if (input.password.length < 6) return 'Şifre en az 6 karakter olmalı'
  if (input.password !== input.passwordRepeat) return 'Şifreler eşleşmiyor'
  if (!USERNAME_PATTERN.test(input.username)) return USERNAME_FORMAT_ERROR
  if (!/^5\d{9}$/.test(input.phone.replace(/\D/g, ''))) return 'Geçerli bir telefon numarası girin'
  const age = ageOn(input.birthDate, now)
  if (age === null) return 'Doğum tarihinizi girmelisiniz'
  if (age < 18) return "TamirHanem'e kayıt için 18 yaşını doldurmuş olmanız gerekir"
  if (!input.terms) return "Kullanıcı Sözleşmesi'ni onaylamalısınız"
  if (!input.kvkk) return "KVKK Aydınlatma Metni'ni onaylamalısınız"
  return null
}

export function loginErrorMessage(apiError: unknown): string {
  const error = typeof apiError === 'string' ? apiError.toLowerCase() : ''
  if (error.includes('invalid identifier') || error.includes('invalid password') || error.includes('wrong password')) {
    return 'Kullanıcı adı veya şifre hatalı.'
  }
  if (error.includes('blocked') || error.includes('disabled')) return 'Hesabınız engellenmiş. Lütfen destek ile iletişime geçin.'
  if (error.includes('not confirmed') || error.includes('confirm')) return 'E-posta adresiniz henüz doğrulanmamış.'
  if (error.includes('too many') || error.includes('rate limit')) return 'Çok fazla deneme yaptınız. Lütfen biraz bekleyin.'
  if (error.includes('not found') || error.includes('does not exist')) return 'Bu kullanıcı adı ile kayıtlı hesap bulunamadı.'
  return error ? 'Giriş yapılamadı. Lütfen bilgilerinizi kontrol edin.' : 'Kullanıcı adı veya şifre hatalı.'
}

export function registerErrorMessage(apiError: unknown): string {
  if (typeof apiError !== 'string' || !apiError) return 'Kayıt başarısız oldu'
  if (apiError.includes('username') || apiError.includes('taken')) return 'Bu kullanıcı adı zaten kullanılıyor'
  if (apiError.includes('email')) return 'Bu e-posta adresi zaten kayıtlı'
  return apiError
}

const CONSENT_DOCUMENTS = [
  ['terms', 'kullanici-sozlesmesi'],
  ['kvkk', 'kvkk'],
  ['privacy', 'gizlilik-politikasi'],
  ['refund_policy', 'iptal-iade'],
  ['explicit', 'acik-riza'],
  ['marketing', 'etk'],
] as const

export const CONSENT_SLUGS = CONSENT_DOCUMENTS.map(([, slug]) => slug)

/** Consent rows in the shape Strapi's register extension stores; rows without a known version are left out. */
export function buildConsents(
  versions: Record<string, string | undefined>,
  optional: { explicit?: boolean; marketing?: boolean },
  acceptedAt: string
) {
  return CONSENT_DOCUMENTS.flatMap(([type, slug]) => {
    const version = versions[slug]
    if (!version) return []
    const accepted = type === 'explicit' || type === 'marketing' ? optional[type] === true : true
    return [{ type, version, accepted, accepted_at: accepted ? acceptedAt : null }]
  })
}

export function availabilityState(data: { available?: unknown; format_valid?: unknown; reason?: unknown } | null): Availability {
  if (data?.available === true) return { status: 'available' }
  const reason = typeof data?.reason === 'string' ? data.reason : ''
  if (data?.format_valid === false) return { status: 'invalid', reason: reason || 'Geçersiz format' }
  return { status: 'unavailable', reason: reason || 'Kullanılamaz' }
}
