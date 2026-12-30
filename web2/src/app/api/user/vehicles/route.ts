import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { vehicleError, vehiclePayload } from '@/lib/profileRules'
import { isCountryCode, mediaUrl, serverVehicleError } from '@/lib/vehicleRules'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()
const STRAPI_ORIGIN = STRAPI_API.replace(/\/api\/?$/, '')

// GET /api/user/vehicles — vehicle list
// GET /api/user/vehicles?check=PLATE&countryCode=TR — plate check
export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })

    const { searchParams } = new URL(request.url)
    const check = searchParams.get('check')
    if (check !== null) {
      const requested = searchParams.get('countryCode') || ''
      const countryCode = isCountryCode(requested) ? requested : 'TR'
      const checkRes = await fetch(
        `${STRAPI_API}/vehicles/check-plate?plate=${encodeURIComponent(check)}&countryCode=${countryCode}`,
        { headers: { Authorization: `Bearer ${jwt}` }, cache: 'no-store' }
      )
      const result = await checkRes.json().catch(() => ({}))
      if (!checkRes.ok) {
        return NextResponse.json(
          { success: false, error: result?.error?.message || 'Plaka kontrol edilemedi' },
          { status: checkRes.status }
        )
      }
      return NextResponse.json({
        success: true,
        valid: result.valid !== false,
        exists: result.exists === true,
        message: result.message || '',
        plate: result.plate || check,
      })
    }

    const res = await fetch(`${STRAPI_API}/vehicles?populate=*`, {
      headers: { Authorization: `Bearer ${jwt}` },
      cache: 'no-store',
    })

    if (!res.ok) return NextResponse.json({ success: false, error: 'Araçlar alınamadı' }, { status: res.status })

    const raw = await res.json()
    const data = (raw.data || []).map((v: { id: number; attributes?: Record<string, unknown> } & Record<string, unknown>) => {
      const a = v.attributes || v
      return {
        id: v.id,
        package: a.paket || '',
        brand: a.brand || '',
        model: a.model || '',
        vehicle_type: typeof a.vehicle_type === 'string' ? a.vehicle_type : undefined,
        year: a.year || 0,
        plate: a.plate || '',
        fuelType: a.fuelType || '',
        mileage: a.mileage || 0,
        chassisNumber: a.chassisNumber || '',
        lastMaintenanceMileage: a.last_maintenance_mileage || 0,
        // The number above reads 0 for an empty field too; the app shows a saved 0 as "0 km" and an empty one as "-".
        lastMaintenanceKnown: a.last_maintenance_mileage != null && a.last_maintenance_mileage !== '',
        inspectionDate: a.inspection_date || '',
        countryCode: a.countryCode || 'TR',
        isForeign: a.isForeign === true,
        isVerified: a.isVerified === true,
        image: mediaUrl(a.vehicleImage, STRAPI_ORIGIN),
      }
    })

    return NextResponse.json({ success: true, data, maxVehicles: raw.meta?.maxVehiclesPerUser ?? null })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

// POST /api/user/vehicles — add vehicle
export async function POST(request: NextRequest) {
  try {
    const { jwt: bodyJwt, ...vehicleData } = await request.json()
    const jwt = getJwtFromRequest(request) || bodyJwt
    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })

    const invalid = vehicleError(vehicleData)
    if (invalid) return NextResponse.json({ success: false, error: invalid }, { status: 400 })

    const res = await fetch(`${STRAPI_API}/vehicles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ data: vehiclePayload(vehicleData, false) }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const code = data?.error?.details?.code
      return NextResponse.json(
        { success: false, error: serverVehicleError(data?.error?.message, code, 'Hata'), code },
        { status: res.status }
      )
    }
    return NextResponse.json({ success: true, id: data?.data?.id ?? null, data })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
