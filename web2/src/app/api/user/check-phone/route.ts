import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizePhone } from '@/lib/phone'
import { availabilityState } from '@/lib/authRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')

/**
 * "Is this number registered?" while it is typed, before any SMS. The route is open (no session), so it holds no
 * server key: like /api/auth/availability it asks Strapi's anonymous auth/check-phone, which answers yes or no and
 * nothing else. The former customer lookup with the server key returned the user's id, name, username and
 * car records to anyone who typed a number; that is gone (2026-12-24).
 */
export async function GET(request: NextRequest) {
  const limited = await rateLimit(request, 'public')
  if (limited) return limited

  const phone = normalizePhone(request.nextUrl.searchParams.get('phone') ?? '')
  if (!phone) return NextResponse.json({ success: false, error: 'Telefon numarasi gerekli' }, { status: 400 })

  try {
    const res = await fetch(`${STRAPI_API}/auth/check-phone?value=${encodeURIComponent(phone)}`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    console.log('[check-phone] Strapi status:', res.status)
    if (!res.ok) return NextResponse.json({ success: false, error: 'Telefon kontrolu su an kullanilamiyor' }, { status: res.status === 429 ? 429 : 502 })
    const data = (await res.json()) as { available?: unknown; format_valid?: unknown; reason?: unknown } | null
    const state = typeof data?.available === 'boolean' ? availabilityState(data) : null
    if (!state) return NextResponse.json({ success: false, error: 'Telefon kontrolu doğrulanamadı' }, { status: 502 })
    const taken = state.status === 'unavailable' || state.status === 'invalid'
    return NextResponse.json(
      { success: true, exists: taken, available: state.status === 'available', ...(taken ? { reason: state.reason } : {}) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error: unknown) {
    console.error('[check-phone] Telefon kontrol hatasi:', error instanceof Error ? error.name : 'Hata')
    return NextResponse.json({ success: false, error: 'Telefon kontrolu sirasinda bir hata olustu' }, { status: 502 })
  }
}
