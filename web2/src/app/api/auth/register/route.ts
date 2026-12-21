import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone } from '@/lib/phone'
import { getActiveLegalVersions } from '@/lib/legal'
import {
  buildConsents,
  cleanReferralCode,
  cleanUsername,
  CONSENT_SLUGS,
  OTP_LENGTH_ERROR,
  REFERRAL_MIN,
  registerErrorMessage,
  registrationEmail,
  registrationError,
} from '@/lib/authRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_TOKEN = process.env.STRAPI_API_TOKEN?.trim()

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

function adminHeaders() {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_TOKEN}` }
}

/** Kullanıcının kendi JWT'siyle yazma. API token'ı bu uç noktalarda kayıt oluşturmuyor (200 dönüp yazmıyor). */
function userHeaders(jwt: string) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }
}

async function userExists(filters: string) {
  const res = await fetch(`${STRAPI_API}/users?${filters}&fields[0]=id`, { headers: adminHeaders() })
  if (!res.ok) return false
  const found: unknown = await res.json()
  return Array.isArray(found) && found.length > 0
}

/** Strapi kayıtta kullanıcı adını ve e-postayı çapraz karşılaştırır; aynı kural. */
function identifierTaken(value: string) {
  const v = encodeURIComponent(value)
  return userExists(`filters[$or][0][username][$eqi]=${v}&filters[$or][1][email][$eqi]=${v}`)
}

export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'auth')
  if (limited) return limited

  if (!STRAPI_TOKEN) {
    console.error('[register] STRAPI_API_TOKEN tanımlı değil')
    return fail('Sunucu yapılandırma hatası.', 500)
  }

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

    // 2) Çakışmaları SMS kodu tüketilmeden önce yakala (kod tek kullanımlık)
    const [phoneTaken, usernameTaken, emailTaken] = await Promise.all([
      userExists(`filters[phone][$eq]=${encodeURIComponent(phone)}`),
      identifierTaken(username),
      rawEmail ? identifierTaken(rawEmail) : false,
    ])
    if (phoneTaken) return fail('Bu telefon numarası zaten kayıtlı. Giriş yapmayı deneyin.', 409)
    if (usernameTaken) return fail('Bu kullanıcı adı zaten kullanılıyor', 409)
    if (emailTaken) return fail('Bu e-posta adresi zaten kayıtlı', 409)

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
      const msg = registerErrorMessage(regData?.error?.message)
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
      console.error('[register] profil yazılamadı', e instanceof Error ? e.message : e)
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
    console.error('[register]', error instanceof Error ? error.message : error)
    return fail('Sunucu hatası.', 500)
  }
}
