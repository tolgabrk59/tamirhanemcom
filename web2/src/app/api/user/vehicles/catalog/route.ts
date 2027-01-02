import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/vehicles/catalog — brands; ?brand= models; ?brand=&model= packages (same source as the mobile app)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const brand = (searchParams.get('brand') || '').trim()
    const model = (searchParams.get('model') || '').trim()
    if (brand.length > 80 || model.length > 120 || (model && !brand)) {
      return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 400 })
    }
    const path = !brand
      ? 'unique-brands'
      : !model
        ? `models/${encodeURIComponent(brand)}`
        : `paketler/${encodeURIComponent(brand)}/${encodeURIComponent(model)}`
    const res = await fetch(`${STRAPI_API}/arac-dataveri/${path}`, { cache: 'no-store' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return NextResponse.json({ success: false, error: 'Liste alınamadı' }, { status: res.status })
    const data = (Array.isArray(json?.data) ? json.data : []).filter((x: unknown) => typeof x === 'string' && x)
    return NextResponse.json({ success: true, data })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
