import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone } from '@/lib/phone'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.com/api').trim()

/** Kayıt öncesi telefon doğrulama kodu (SMS) gönderir. Kodu Strapi üretir ve saklar. */
export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'otp')
  if (limited) return limited

  try {
    const { phone } = (await request.json()) as { phone?: string }
    const cleanPhone = normalizePhone(phone)

    if (!cleanPhone) {
      return NextResponse.json(
        { success: false, error: 'Geçerli bir cep telefonu numarası girin (5XX XXX XX XX).' },
        { status: 400 }
      )
    }

    const res = await fetch(`${STRAPI_API}/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: cleanPhone }),
    })
    const result = await res.json().catch(() => ({}))

    if (!res.ok || result.success === false) {
      return NextResponse.json(
        { success: false, error: result.message || 'Doğrulama kodu gönderilemedi.' },
        { status: res.ok ? 400 : res.status }
      )
    }

    return NextResponse.json({ success: true, message: 'Doğrulama kodu SMS ile gönderildi.' })
  } catch (error: unknown) {
    console.error('[auth/otp/send]', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { success: false, error: 'SMS gönderilirken bir hata oluştu.' },
      { status: 500 }
    )
  }
}
