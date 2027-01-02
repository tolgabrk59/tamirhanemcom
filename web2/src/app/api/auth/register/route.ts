import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone } from '@/lib/phone'
import { getActiveLegalVersions } from '@/lib/legal'
import {
  availabilityState,
  buildConsents,
  CHECK_UNREACHABLE,
  cleanReferralCode,
  cleanUsername,
  CONSENT_SLUGS,
  OTP_LENGTH_ERROR,
  REFERRAL_MIN,
  registerErrorMessage,
  registrationEmail,
  registrationError,
  type Availability,
} from '@/lib/authRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')

interface RegisterBody {
  referralCode?: string | null
  firstName?: string
  lastName?: string
  username?: string
  email?: string
  phone?: string
  password?: string
  passwordRepeat?: string
  birthDate?: string
  code?: string
  consents?: { terms?: boolean; kvkk?: boolean; explicit?: boolean; marketing?: boolean }
}

function fail(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status })
}

/** Kullanıcının kendi JWT'siyle yazma. API token'ı bu uç noktalarda kayıt oluşturmuyor (200 dönüp yazmıyor). */
function userHeaders(jwt: string) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }
}

/**
 * Mobil uygulamanın kullandığı kimliksiz müsaitlik ucu (auth/check-phone, auth/check-username); sunucu anahtarı yok.
 * Yanıt alınamazsa ya da biçimi beklenmedikse null: "doğrulanamadı" demektir, kayıt durur (2. adım).
 */
async function availability(type: 'phone' | 'username', value: string): Promise<Availability | null> {
  try {
    const res = await fetch(`${STRAPI_API}/auth/check-${type}?value=${encodeURIComponent(value)}`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { available?: unknown } | null
    return typeof data?.available === 'boolean' ? availabilityState(data) : null
  } catch {
    return null
  }
}

const STRAPI_TAKEN = 'Email or Username are already taken'
export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'auth')
  if (limited) return limited

  try {
    const body = (await request.json()) as RegisterBody
    // A referral code never blocks registration: anything not a clean code is dropped (sent as null on mobile).
    const typedReferral = typeof body.referralCode === 'string' ? body.referralCode.trim() : ''
    const referralCode =
      typedReferral.length >= REFERRAL_MIN && cleanReferralCode(typedReferral) === typedReferral ? typedReferral : null
    const firstName = body.firstName?.trim() ?? ''
    const lastName = body.lastName?.trim() ?? ''
    const username = cleanUsername(body.username ?? '')
    const rawEmail = body.email?.trim().toLowerCase() ?? ''
    const password = body.password ?? ''
    const birthDate = body.birthDate?.trim() ?? ''
    const code = body.code?.replace(/\D/g, '') ?? ''
    const phone = normalizePhone(body.phone)
    const consents = body.consents ?? {}

    const invalid = registrationError({
      firstName,
      lastName,
      username,
      password,
      passwordRepeat: body.passwordRepeat ?? '',
      phone: phone ?? '',
      birthDate,
      terms: consents.terms === true,
      kvkk: consents.kvkk === true,
    })
    if (invalid || !phone) return fail(invalid || 'Geçerli bir telefon numarası girin')
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) return fail('Geçerli bir e-posta girin.')
    if (code.length !== 6) return fail(OTP_LENGTH_ERROR)

    // Strapi auth/local/register requires an e-mail; like mobile, the placeholder is `${username}@temp.com`.
    const email = registrationEmail(rawEmail, username)

    // 1) Onay sürümleri: Strapi delil kayıtlarını bu sürümlerle yazar
    const versions = await getActiveLegalVersions(CONSENT_SLUGS)
    if (!versions['kullanici-sozlesmesi'] || !versions['kvkk']) {
      console.error('[register] sözleşme sürümleri alınamadı')
      return fail('Kayıt tamamlanamadı, lütfen tekrar deneyin.', 503)
    }

    // 2) Telefon ve kullanıcı adı çakışmasını SMS kodu tüketilmeden önce yakala (kod tek kullanımlık).
    // Form aynı soruyu SMS göndermeden önce sorar; burada yinelenir, çünkü Strapi'de telefon benzersiz alan değil
    // ve kayıt ucu telefonu denetlemiyor (form atlanırsa ya da arada başkası kaydolursa tek engel bu).
    // Fail-closed: yalnız kesin "müsait" yanıtında ilerlenir; kontrol yanıt veremezse (429, 5XX, ağ, beklenmedik
    // biçim) kod tüketilmez ve hesap açılmaz, kullanıcı doğrulanamadığını görür.
    // E-posta için kimliksiz bir uç yok: e-posta çakışmasını Strapi kayıt ucu bildirir (4. adım).
    const [phoneState, nameState] = await Promise.all([availability('phone', phone), availability('username', username)])
    if (phoneState?.status === 'unavailable') return fail(phoneState.reason, 409)
    if (phoneState?.status === 'invalid') return fail(phoneState.reason)
    if (nameState?.status === 'unavailable') return fail(nameState.reason, 409)
    if (nameState?.status === 'invalid') return fail(`Kullanıcı adı: ${nameState.reason}`)
    if (phoneState?.status !== 'available') {
      console.error('[register] telefon müsaitliği doğrulanamadı')
      return fail(CHECK_UNREACHABLE, 503)
    }
    if (nameState?.status !== 'available') {
      console.error('[register] kullanıcı adı müsaitliği doğrulanamadı')
      return fail(CHECK_UNREACHABLE, 503)
    }

    // 3) Telefon doğrulama kodunu sunucuda doğrula (istemciye güvenme); Strapi kayıt için makbuz döner
    const otpRes = await fetch(`${STRAPI_API}/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code }),
    })
    const otpResult = await otpRes.json().catch(() => ({}))
    if (!otpRes.ok || otpResult.success === false) {
      return fail(otpResult.message || 'Doğrulama kodu hatalı')
    }

    // 4) Hesabı oluştur; telefon, profil alanları ve onay kayıtları Strapi kayıt ucunda yazılır
    const fullName = `${firstName} ${lastName}`
    const regRes = await fetch(`${STRAPI_API}/auth/local/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': request.headers.get('user-agent') || '',
      },
      body: JSON.stringify({
        username,
        email,
        password,
        phone,
        fullName,
        name: firstName,
        surname: lastName,
        birthDate,
        ...(referralCode && { referralCode }),
        phone_verification_token: otpResult.verification_token,
        consents: buildConsents(versions, consents, new Date().toISOString()),
      }),
    })
    const regData = await regRes.json().catch(() => ({}))
    if (!regRes.ok || !regData.jwt || !regData.user?.id) {
      const strapiMessage: unknown = regData?.error?.message
      // Strapi kullanıcı adı ve e-posta çakışmasını aynı metinle bildirir. Kullanıcı adı az önce müsait bulunduysa
      // çakışan, yazılan e-postadır; aksi halde mobildeki eşleme (kullanıcı adı metni) geçerli.
      const msg =
        strapiMessage === STRAPI_TAKEN && rawEmail && nameState?.status === 'available'
          ? 'Bu e-posta adresi zaten kayıtlı'
          : registerErrorMessage(strapiMessage)
      return fail(msg, regRes.status === 400 && msg.includes('zaten') ? 409 : 400)
    }
    const userId: number = regData.user.id
    const userJwt: string = regData.jwt

    // 5) Mobildeki gibi profil alanlarını yinele; başarısızlık kaydı geri almaz
    try {
      const profileRes = await fetch(`${STRAPI_API}/users/${userId}`, {
        method: 'PUT',
        headers: userHeaders(userJwt),
        body: JSON.stringify({ name: firstName, surname: lastName, fullName, birthDate }),
      })
      if (!profileRes.ok) console.error('[register] profil yazılamadı', profileRes.status)
    } catch (e) {
      console.error('[register] profil yazılamadı', e instanceof Error ? e.name : 'Hata')
    }

    // Strapi's register accepts `referralCode` but does not act on it (no handler reads it), so the
    // referral is linked here, once, with the new user's own token. A failure never undoes the account.
    let referralApplied: boolean | undefined
    if (referralCode) {
      try {
        const result = await fetch(STRAPI_API+'/referrals/apply', {
          method:'POST', headers:userHeaders(userJwt), redirect:'error', signal:AbortSignal.timeout(8000),
          body:JSON.stringify({referral_code:referralCode}),
        })
        referralApplied = result.ok && (await result.json()).success === true
      } catch { referralApplied = false }
    }
    return NextResponse.json({
      success: true,
      referralApplied,
      jwt: regData.jwt,
      user: {
        id: userId,
        username: regData.user.username,
        email: regData.user.email,
        phone,
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
      },
    })
  } catch (error: unknown) {
    console.error('[register]', error instanceof Error ? error.name : 'Hata')
    return fail('Sunucu hatası.', 500)
  }
}
