import { NextResponse } from 'next/server'
import { countryOptions } from '@/lib/vehicleRules'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/vehicles/countries — countries whose plates can be registered
export async function GET() {
  try {
    const res = await fetch(`${STRAPI_API}/vehicles/supported-countries`, { cache: 'no-store' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return NextResponse.json({ success: false, error: 'Ülke listesi alınamadı' }, { status: res.status })
    return NextResponse.json({ success: true, data: countryOptions(json?.data) })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
