import { NextRequest, NextResponse } from 'next/server'

const headers = { 'Cache-Control': 'private, no-store' }
const nominatim = (path: string) => fetch('https://nominatim.openstreetmap.org/' + path, {
  cache: 'no-store',
  headers: { Accept: 'application/json', 'User-Agent': 'TamirHanem-Web2/1.0' },
  signal: AbortSignal.timeout(8000),
})

type Place = { name?: string; address?: Record<string, string | undefined> }

/** Mobile order: street + No, neighbourhood, district, province, postcode, country. short: the business address, without No:, postcode and country. */
function addressText({ name, address: a = {} }: Place, short: boolean): string {
  const street = [a.road, a.house_number && (short ? '' : 'No: ') + a.house_number].filter(Boolean).join(' ') || (short ? '' : name)
  const parts = [
    street,
    a.suburb ?? a.quarter ?? a.neighbourhood ?? a.village,
    a.town ?? a.city_district ?? a.district ?? a.county ?? a.municipality,
    a.province ?? a.state ?? a.city,
    ...(short ? [] : [a.postcode, a.country]),
  ]
  return Array.from(new Set(parts.filter(Boolean))).join(', ')
}

async function reverse(lat: string, lon: string, short: boolean) {
  const latitude = Number(lat), longitude = Number(lon)
  if (!lat.trim() || !lon.trim() || !(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    return NextResponse.json({ message: 'Geçerli bir konum seçin.' }, { status: 400, headers })
  }
  try {
    const response = await nominatim(`reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=tr&lat=${latitude}&lon=${longitude}`)
    if (!response.ok) return NextResponse.json({ message: 'Adres bulunamadı.' }, { status: 502, headers })
    return NextResponse.json({ latitude, longitude, address: addressText(await response.json(), short) }, { headers })
  } catch {
    return NextResponse.json({ message: 'Adres alınamadı.' }, { status: 502, headers })
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  if (params.has('lat') || params.has('lon')) return reverse(params.get('lat') ?? '', params.get('lon') ?? '', params.get('format') === 'short')
  const q = (params.get('q') || '').trim()
  if (q.length < 5 || q.length > 240) return NextResponse.json({ message: 'Geçerli bir adres girin.' }, { status: 400, headers })
  try {
    const response = await nominatim('search?format=jsonv2&limit=1&countrycodes=tr&q=' + encodeURIComponent(q))
    if (!response.ok) return NextResponse.json({ message: 'Adres bulunamadı.' }, { status: 502, headers })
    const rows = await response.json() as Array<{ lat?: string; lon?: string; display_name?: string }>
    const first = rows[0]
    const latitude = Number(first?.lat), longitude = Number(first?.lon)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return NextResponse.json({ message: 'Adres bulunamadı.' }, { status: 404, headers })
    return NextResponse.json({ latitude, longitude, displayName: first?.display_name || q }, { headers })
  } catch {
    return NextResponse.json({ message: 'Adres konumu alınamadı.' }, { status: 502, headers })
  }
}
