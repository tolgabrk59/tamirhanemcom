import { NextRequest, NextResponse } from 'next/server'
import { normalizePhone } from '@/lib/phone'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.com/api').trim()

export async function POST(request: NextRequest) {
  try {
    const { identifier, password } = await request.json()

    if (!identifier || !password) {
      return NextResponse.json({ success: false, error: 'Kullanıcı adı ve şifre gerekli' }, { status: 400 })
    }

    // Telefonla giriş: kayıtta username=telefon (5XXXXXXXXX) olarak yazılır.
    // Kullanıcı 0'lı/boşluklu/+90'lı yazarsa aynı forma normalize et.
    let ident = String(identifier).trim()
    if (!ident.includes('@')) {
      const asPhone = normalizePhone(ident)
      if (asPhone) ident = asPhone
    }

    const res = await fetch(`${STRAPI_API}/auth/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: ident, password }),
    })

    const data = await res.json()

    if (!res.ok) {
      const msg = data?.error?.message || 'Giriş başarısız'
      const friendly = msg.includes('Invalid identifier') ? 'Kullanıcı adı veya şifre hatalı' : msg
      return NextResponse.json({ success: false, error: friendly }, { status: 401 })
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
