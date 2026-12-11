import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone } from '@/lib/phone'
import { getActiveLegalVersions } from '@/lib/legal'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_TOKEN = process.env.STRAPI_API_TOKEN?.trim()

interface RegisterBody {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  password?: string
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

async function deleteUser(id: number) {
  try {
    await fetch(`${STRAPI_API}/users/${id}`, { method: 'DELETE', headers: adminHeaders() })
  } catch (e) {
    console.error('[register] kullanıcı geri alınamadı', id, e instanceof Error ? e.message : e)
  }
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
    const firstName = body.firstName?.trim() ?? ''
    const lastName = body.lastName?.trim() ?? ''
    const rawEmail = body.email?.trim().toLowerCase() ?? ''
    const password = body.password ?? ''
    const code = body.code?.replace(/\D/g, '') ?? ''
    const phone = normalizePhone(body.phone)
    const consents = body.consents ?? {}

    if (!firstName || !lastName) return fail('Ad ve soyad gerekli.')
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) return fail('Geçerli bir e-posta girin.')
    if (!phone) return fail('Geçerli bir cep telefonu numarası girin.')
    if (password.length < 6) return fail('Şifre en az 6 karakter olmalı.')
    if (code.length !== 6) return fail('6 haneli doğrulama kodunu girin.')
    if (!consents.terms || !consents.kvkk) {
      return fail('Kullanıcı Sözleşmesi ve KVKK Aydınlatma Metni onayı zorunludur.')
    }

    // Hesap kimliği telefondur; e-posta isteğe bağlıdır.
    // Strapi auth/local/register e-posta ister → girilmediyse telefona bağlı placeholder kullan.
    const email = rawEmail || `${phone}@sms.tamirhanem.net`
    const username = rawEmail || phone

    // 1) Telefon doğrulama kodunu sunucuda doğrula (istemciye güvenme)
    const otpRes = await fetch(`${STRAPI_API}/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code }),
    })
    const otpResult = await otpRes.json().catch(() => ({}))
    if (!otpRes.ok || otpResult.success === false) {
      return fail(otpResult.message || 'Doğrulama kodu hatalı veya süresi dolmuş.')
    }

    // 2) Bu telefon başka bir hesapta kayıtlı mı?
    const phoneCheck = await fetch(
      `${STRAPI_API}/users?filters[phone][$eq]=${encodeURIComponent(phone)}&fields[0]=id`,
      { headers: adminHeaders() }
    )
    if (phoneCheck.ok) {
      const existing: unknown = await phoneCheck.json()
      if (Array.isArray(existing) && existing.length > 0) {
        return fail('Bu telefon numarası zaten kayıtlı. Giriş yapmayı deneyin.', 409)
      }
    }

    // 3) Hesabı oluştur
    const regRes = await fetch(`${STRAPI_API}/auth/local/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    })
    const regData = await regRes.json()
    if (!regRes.ok) {
      const msg: string = regData?.error?.message || 'Kayıt başarısız'
      return fail(
        msg.includes('already taken') ? 'Bu e-posta adresi zaten kayıtlı.' : msg,
        msg.includes('already taken') ? 409 : 400
      )
    }
    const userId: number = regData.user.id
    const userJwt: string = regData.jwt

    // 4) Profil + onay alanlarını yaz; başarısız olursa hesabı geri al
    const versions = await getActiveLegalVersions([
      'kullanici-sozlesmesi',
      'kvkk',
      'acik-riza',
      'etk',
    ])
    const now = new Date().toISOString()
    const profileRes = await fetch(`${STRAPI_API}/users/${userId}`, {
      method: 'PUT',
      headers: userHeaders(userJwt),
      body: JSON.stringify({
        phone,
        name: firstName,
        surname: lastName,
        displayName: `${firstName} ${lastName}`,
        consent_terms_version: versions['kullanici-sozlesmesi'] ?? null,
        consent_kvkk_version: versions['kvkk'] ?? null,
        consent_explicit_accepted: Boolean(consents.explicit),
        consent_marketing_accepted: Boolean(consents.marketing),
        consent_last_updated_at: now,
      }),
    })
    if (!profileRes.ok) {
      console.error('[register] profil yazılamadı', profileRes.status)
      await deleteUser(userId)
      return fail('Kayıt tamamlanamadı, lütfen tekrar deneyin.', 500)
    }

    // 5) Delil kaydı: user-consents (tür + sürüm + IP + zaman)
    const ip = request.headers.get('cf-connecting-ip')?.trim() || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || null
    const userAgent = request.headers.get('user-agent')
    const records: { type: string; version: string | undefined; accepted: boolean }[] = [
      { type: 'terms', version: versions['kullanici-sozlesmesi'], accepted: true },
      { type: 'kvkk', version: versions['kvkk'], accepted: true },
    ]
    if (consents.explicit) records.push({ type: 'explicit', version: versions['acik-riza'], accepted: true })
    if (consents.marketing) records.push({ type: 'marketing', version: versions['etk'], accepted: true })

    const results = await Promise.all(
      records.map(async (r) => {
        const res = await fetch(`${STRAPI_API}/user-consents`, {
          method: 'POST',
          headers: userHeaders(userJwt),
          body: JSON.stringify({
            data: {
              consent_type: r.type,
              document_version: r.version,
              accepted: r.accepted,
              accepted_at: now,
              ip,
              user_agent: userAgent,
              // `user` ilişkisi REST ile kullanıcı JWT'siyle bağlanamıyor (Strapi tarafı). Delil bağlantısı metadata'da.
              metadata: { source: 'web_register', user_id: userId },
            },
          }),
        })
        // 200 yetmez: kayıt gerçekten oluştu mu (data.id) diye bak
        const saved: { data?: { id?: number } } = await res.json().catch(() => ({}))
        const ok = res.ok && typeof saved.data?.id === 'number'
        if (!ok) console.error('[register] user-consents yazılamadı', r.type, res.status)
        return { type: r.type, ok }
      })
    )
    // Zorunlu sözleşme kayıtları yazılamadıysa hesabı geri al
    if (results.some((r) => (r.type === 'terms' || r.type === 'kvkk') && !r.ok)) {
      await deleteUser(userId)
      return fail('Onay kaydı oluşturulamadı, lütfen tekrar deneyin.', 500)
    }

    return NextResponse.json({
      success: true,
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
