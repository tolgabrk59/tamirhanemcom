import { NextRequest, NextResponse } from 'next/server'
import { loginErrorMessage, loginInputError } from '@/lib/authRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const identifier: unknown = body?.identifier
    const password: unknown = body?.password
    if (typeof identifier !== 'string' || typeof password !== 'string' || identifier.length > 256 || password.length > 256) {
      return NextResponse.json({ success: false, error: 'Lütfen kullanıcı adınızı girin' }, { status: 400 })
    }
    const invalid = loginInputError(identifier, password)
    if (invalid) return NextResponse.json({ success: false, error: invalid }, { status: 400 })

    // Like mobile: the identifier goes to Strapi trimmed, otherwise exactly as typed.
    const ident = identifier.trim()

    const res = await fetch(`${STRAPI_API}/auth/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: ident, password }),
    })

    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: loginErrorMessage(data?.error?.message) },
        { status: res.status === 429 ? 429 : 401 }
      )
    }

    // Genişletilmiş kullanıcı bilgisini çek
    let fullUser = data.user
    try {
      const meRes = await fetch(`${STRAPI_API}/users/me`, {
        headers: { Authorization: `Bearer ${data.jwt}` },
      })
      if (meRes.ok) fullUser = await meRes.json()
    } catch {}

    // Strapi'de name + surname alanları var
    const name = fullUser.name || ''
    const surname = fullUser.surname || ''
    const displayName = [name, surname].filter(Boolean).join(' ') || fullUser.username

    return NextResponse.json({
      success: true,
      jwt: data.jwt,
      user: {
        id: fullUser.id,
        username: fullUser.username,
        email: fullUser.email,
        name: displayName,
        firstName: name,
        lastName: surname,
        phone: fullUser.phone || '',
        adress: fullUser.adress || '',
      },
    })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
