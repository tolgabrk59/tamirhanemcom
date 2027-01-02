import { NextResponse } from 'next/server'
import { serviceMainTypes } from '@/lib/serviceCategory'
import { supportedBrands } from '@/lib/serviceCategory'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API_URL = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

export const dynamic = 'force-dynamic'

// working_hours zaman formatını normalize et: "09:00:00.000" → "09:00"
function normalizeTimeStr(t: string | null | undefined): string | null {
  if (!t) return null
  return t.length > 5 ? t.substring(0, 5) : t
}

// working_hours'u normalize et
function normalizeAdminWorkingHours(wh: any, always: boolean): any | null {
  if (!wh || typeof wh !== 'object') return null
  const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
  const hasRealData = DAY_KEYS.some((key) => key in wh && typeof wh[key] === 'object' && wh[key] !== null)
  if (!hasRealData) return null
  const result: Record<string, any> = {}
  for (const day of DAY_KEYS) {
    const d = wh[day]
    // A row with neither time and no holiday mark was never filled in. A 24/7 business keeps its rows as they are.
    if (d && typeof d === 'object' && (always || d.open || d.close || d.closed === true)) {
      result[day] = {
        open: normalizeTimeStr(d.open),
        close: normalizeTimeStr(d.close),
        closed: d.closed ?? false,
        isOpen: !(d.closed ?? false),
      }
    } else {
      // Not entered is not a holiday: the detail page shows "—" and its calendar keeps the day closed.
      result[day] = null
    }
  }
  return result
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id: serviceId } = await props.params
  // The id goes into a request that may carry the visitor's session: digits only, never another path. No such business, so 404.
  if (!/^[1-9]\d{0,14}$/.test(serviceId)) return NextResponse.json({ success: false, error: 'Servis bulunamadı' }, { status: 404 })
  // Mobile parity (service-detail.tsx): Strapi is asked with the visitor's own JWT, a guest with no
  // credential at all. The server token is never used here. The JWT goes to Strapi only.
  const jwt = getJwtFromRequest(request)
  const reply = (body: object, status = 200) =>
    NextResponse.json(body, { status, ...(jwt ? { headers: { 'Cache-Control': 'private, no-store' } } : {}) })
  try {
    const load = (token: string | null) => fetch(
      `${STRAPI_API_URL}/services/${serviceId}?populate[working_hours][populate]=*&populate[ProfilePicture]=*&populate[gallery]=*&populate[categories]=*&populate[discounts]=*`,
      {
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        cache: 'no-store',
        redirect: 'error',
      }
    )

    let response = await load(jwt)
    // An expired or broken session: the mobile app signs the user out; the web page stays up and reads as a guest, once.
    if (jwt && response.status === 401) response = await load(null)

    if (!response.ok) {
      // Strapi refusing the caller is not a server fault: a clean refusal, never a 500.
      if (response.status === 401 || response.status === 403) return reply({ success: false, error: 'Servis yüklenemedi' }, 403)
      return reply(
        { success: false, error: response.status === 404 ? 'Servis bulunamadı' : 'Sunucu hatası' },
        response.status === 404 ? 404 : 500
      )
    }

    const strapiData = await response.json()
    const raw = strapiData.data
    const data = raw ? { id: raw.id, ...(raw.attributes || {}), ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== 'attributes')) } : raw

    if (!data) return reply({ success: false, error: 'Servis bulunamadı' }, 404)

    const workingHours = normalizeAdminWorkingHours(data.working_hours, data.is_open_24_7 === true)

    const service = {
      id: data.id,
      attributes: {
        name: data.name || 'Servis',
        location: data.location || '',
        address: data.address || '',
        neighborhood: data.neighborhood || null,
        service_type: data.service_type || null,
        rating: data.rating || null,
        reviewCount: data.reviewCount || data.ratingCount || 0,
        ProfilePicture: data.ProfilePicture || null,
        pic: data.pic || null,
        image: data.image || null,
        is_official_service: data.is_official_service || data.isOfficialService || false,
        provides_roadside_assistance: data.provides_roadside_assistance || false,
        categories: data.categories?.data?.map((c: any) => c.attributes || c) || data.categories || [],
      // Main types with the search API's rule (explicit service_type, populated category types, wash
      // price list, name-classified categories) so booking links can carry an open type.
      serviceTypes: serviceMainTypes(data),
        description: data.description || '',
        working_hours: workingHours,
        is_open_24_7: data.is_open_24_7 || false,
        supports_all_vehicles: data.supports_all_vehicles || data.supportsAllVehicles || false,
        supported_vehicles: supportedBrands(data.supported_vehicles ?? data.supportedVehicles),
        success_rate: data.success_rate ?? null,
        avg_response_time_minutes: data.avg_response_time_minutes ?? null,
        unique_customer_count: data.unique_customer_count ?? null,
        experience_years: data.experience_years ?? null,
        latitude: data.latitude || null,
        longitude: data.longitude || null,
        gallery: data.gallery || null,
        Gallery: data.Gallery || null,
        verified: data.verified || false,
        discounts: data.discounts || [],
        campaigns: data.campaigns || [],
        car_wash_pricing: data.car_wash_pricing || null,
        has_waiting_room: data.has_waiting_room || false,
        has_tea_coffee: data.has_tea_coffee || false,
        has_wifi: data.has_wifi || false,
        has_tv: data.has_tv || false,
        has_ac: data.has_ac || false,
        has_toilet: data.has_toilet || false,
        has_parking: data.has_parking || false,
        accepts_online_payment: data.accepts_online_payment || false,
        accepts_credit_card: data.accepts_credit_card || false,
        has_valet_service: data.has_valet_service || false,
        accepts_walk_in: data.accepts_walk_in === true,
        available: data.available !== false,
        ornek_isletme: data.ornek_isletme === true,
      },
    }

    return reply({ success: true, data: service })
  } catch (error) {
    console.error('Servis detay hatası:', error instanceof Error ? error.name : 'Hata')
    return reply({ success: false, error: 'Servis yüklenemedi' }, 500)
  }
}
