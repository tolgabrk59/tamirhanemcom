import { NextRequest, NextResponse } from 'next/server'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') || '').trim()
  if (q.length < 5 || q.length > 240) return NextResponse.json({ message: 'Geçerli bir adres girin.' }, { status: 400, headers })
  try {
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tr&q=' + encodeURIComponent(q)
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'TamirHanem-Web2/1.0' },
      signal: AbortSignal.timeout(8000),
    })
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
