import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { profileError, profilePayload } from '@/lib/profileRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_ORIGIN = STRAPI_API.replace(/\/api\/?$/, '')

function avatarUrl(avatar: { url?: string } | null | undefined): string {
  const url = avatar?.url || ''
  return url && !url.startsWith('http') ? `${STRAPI_ORIGIN}${url}` : url
}

export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return NextResponse.json({ success: false, error: 'JWT gerekli' }, { status: 400 })

    const res = await fetch(`${STRAPI_API}/users/me?populate=avatar`, {
      headers: { Authorization: `Bearer ${jwt}` },
      cache: 'no-store',
    })
    if (!res.ok) return NextResponse.json({ success: false, error: 'Kullanıcı bilgisi alınamadı' }, { status: res.status })

    const data = await res.json()
    const fullName = [data.name || '', data.surname || ''].filter(Boolean).join(' ') || data.username

    return NextResponse.json({
      success: true,
      user: {
        id: data.id,
        username: data.username,
        email: data.email,
        name: fullName,
        firstName: data.name || '',
        lastName: data.surname || '',
        phone: data.phone || '',
        adress: data.adress || '',
        birthDate: data.birthDate || '',
        gender: data.gender || '',
        avatar: avatarUrl(data.avatar),
      },
    })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const {
      jwt: bodyJwt, id, name, surname, phone, adress, birthDate, gender,
      phoneVerificationToken, currentPassword, oldPhoneVerificationToken,
    } = await request.json()
    const jwt = getJwtFromRequest(request) || bodyJwt

    if (!jwt || !id) {
      return NextResponse.json({ success: false, error: 'JWT ve ID gerekli' }, { status: 400 })
    }

    const input = { name, surname, phone, adress, birthDate, gender }
    const invalid = profileError(input)
    if (invalid) return NextResponse.json({ success: false, error: invalid }, { status: 400 })

    const body: Record<string, unknown> = profilePayload(input)
    // Mobile sends the address under both spellings.
    body.address = body.adress
    if (typeof phoneVerificationToken === 'string' && phoneVerificationToken) body.phone_verification_token = phoneVerificationToken
    if (typeof currentPassword === 'string' && currentPassword) body.current_password = currentPassword
    if (typeof oldPhoneVerificationToken === 'string' && oldPhoneVerificationToken) body.old_phone_verification_token = oldPhoneVerificationToken

    const res = await fetch(`${STRAPI_API}/users/${encodeURIComponent(String(id))}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify(body),
    })

    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      const details = data?.error?.details || {}
      return NextResponse.json({
        success: false,
        error: data?.error?.message || 'Profil güncellenirken bir hata oluştu.',
        code: details.code,
        methods: details.yontemler,
        oldPhoneLast4: details.eskiTelefonSon4,
      }, { status: res.status })
    }

    const updatedName = [data.name || '', data.surname || ''].filter(Boolean).join(' ') || data.username

    return NextResponse.json({
      success: true,
      user: {
        id: data.id,
        username: data.username,
        email: data.email,
        name: updatedName,
        firstName: data.name || '',
        lastName: data.surname || '',
        phone: data.phone || '',
        adress: data.adress || '',
        birthDate: data.birthDate || '',
        gender: data.gender || '',
      },
    })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
