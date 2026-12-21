import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')

/** Kullanıcı adı / telefon müsaitlik sorgusu; mobil uygulamanın kullandığı Strapi uçlarına aktarır. */
export async function GET(request: NextRequest) {
  const limited = await rateLimit(request, 'public')
  if (limited) return limited

  const type = request.nextUrl.searchParams.get('type')
  const value = (request.nextUrl.searchParams.get('value') || '').trim().toLowerCase()
  if ((type !== 'username' && type !== 'phone') || !value || value.length > 64) {
    return NextResponse.json({ error: 'Geçersiz istek.' }, { status: 400 })
  }

  try {
    const res = await fetch(`${STRAPI_API}/auth/check-${type}?value=${encodeURIComponent(value)}`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return NextResponse.json({ error: 'Müsaitlik kontrol edilemedi.' }, { status: res.status === 429 ? 429 : 502 })
    const data = await res.json()
    return NextResponse.json(
      {
        available: data.available === true,
        format_valid: data.format_valid !== false,
        reason: typeof data.reason === 'string' ? data.reason : undefined,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return NextResponse.json({ error: 'Müsaitlik kontrol edilemedi.' }, { status: 502 })
  }
}
