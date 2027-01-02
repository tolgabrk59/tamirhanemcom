import { NextResponse } from 'next/server'
import { turkeyLocations } from '@/data/turkey-locations'

// Reads the saved charging stations. The route is public, so it only reads: no paid search, no write, no made-up rows.
const STRAPI_API_URL = 'https://api.tamirhanem.net/api'
const PAGE = 100 // Strapi maxLimit
const MAX_PAGES = 40 // İstanbul, the largest province, holds about 2,700 rows. Rows come by id, so none may be left out.
const ENOUGH = 30
const FIELDS = ['name', 'address', 'operatorName', 'latitude', 'longitude', 'maxPowerKw', 'connectors', 'is24Hours', 'rating', 'reviewCount', 'phone', 'website']

type StationRow = { id: number; attributes?: Record<string, unknown> } & Record<string, unknown>
type Filters = [string, string][]

async function stationPage(filters: Filters, page: number): Promise<{ rows: StationRow[]; pages: number }> {
  const query = new URLSearchParams([
    ...filters.map(([path, value]) => ['filters' + path, value]),
    ...FIELDS.map((field, i) => [`fields[${i}]`, field]),
    ['pagination[page]', String(page)],
    ['pagination[pageSize]', String(PAGE)],
    ['sort', 'id'],
  ])
  // The collection is public (the mobile app reads it the same way).
  const response = await fetch(`${STRAPI_API_URL}/sarj-istasyonlaris?${query}`, { next: { revalidate: 3600 } })
  if (!response.ok) throw new Error(`Strapi ${response.status}`)
  const body = await response.json()
  return { rows: Array.isArray(body.data) ? body.data : [], pages: Number(body.meta?.pagination?.pageCount) || 1 }
}

/** Connectors are saved as JSON text. */
function connectorList(value: unknown): unknown[] {
  try {
    const list = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(list) ? list.filter(Boolean) : []
  } catch {
    return []
  }
}

async function readStations(filters: Filters) {
  const first = await stationPage(filters, 1)
  const rest = await Promise.all(Array.from({ length: Math.min(first.pages, MAX_PAGES) - 1 }, (_, i) => stationPage(filters, i + 2)))
  return [first, ...rest].flatMap(({ rows }) => rows).map((row) => {
    const s = row.attributes || row
    return {
      id: row.id,
      name: s.name || 'Şarj İstasyonu',
      address: s.address || '',
      operatorName: s.operatorName || null,
      latitude: parseFloat(String(s.latitude)) || null,
      longitude: parseFloat(String(s.longitude)) || null,
      maxPowerKw: s.maxPowerKw ?? null,
      connectors: connectorList(s.connectors),
      is24Hours: s.is24Hours ?? null,
      rating: s.rating ?? null,
      reviewCount: s.reviewCount || 0,
      phone: s.phone || null,
      website: s.website || null,
      source: 'strapi',
    }
  })
}

/** Nearest first. The square grows until it holds enough stations, so a dense city does not read every page. */
async function stationsNear(lat: number, lng: number) {
  if (!(lat >= 11 && lat < 89 && lng >= 11 && lng < 99)) return []
  for (const km of [1, 3, 7, 15]) {
    const dLat = km / 110
    const dLng = km / (110 * Math.cos((lat * Math.PI) / 180))
    // Coordinates are text columns: the comparison is alphabetical, right as long as both have two whole digits.
    const rows = await readStations([
      ['[latitude][$gte]', (lat - dLat).toFixed(4)],
      ['[latitude][$lte]', (lat + dLat).toFixed(4)],
      ['[longitude][$gte]', (lng - dLng).toFixed(4)],
      ['[longitude][$lte]', (lng + dLng).toFixed(4)],
    ])
    const stations = rows
      .map((s) => ({ ...s, distance: calculateDistance(lat, lng, s.latitude ?? NaN, s.longitude ?? NaN) }))
      .filter((s) => s.distance <= km)
      .sort((a, b) => a.distance - b.distance)
    if (stations.length >= ENOUGH || km === 15) return stations.slice(0, ENOUGH)
  }
  return []
}

/**
 * Where a row says it is. `city` holds the province and `district` is almost always empty (some early rows have the two
 * swapped); the district is only in the address, which ends "Çorlu / TEKİRDAĞ" or "Çorlu/Tekirdağ, Türkiye".
 */
function placeFilters(city: string, district: string): Filters {
  // The database matches İ with i, but keeps ı apart from I: "Aydın" alone would miss "AYDIN".
  const names = [...new Set([city, city.replace(/ı/g, 'i')])]
  const ends = names.flatMap((name) => ['/ ' + name, '/' + name, '/' + name + ', Türkiye'])
  const any: Filters[] = district
    ? [
        // The leading space keeps "Pamukkale" out of "Kale".
        ...ends.map((end): Filters => [['[address][$endsWithi]', ' ' + district + (end.startsWith('/ ') ? ' ' : '') + end]]),
        ...names.map((name): Filters => [['[city][$eqi]', name], ['[address][$endsWithi]', ', ' + district]]),
      ]
    : [
        ...names.flatMap((name): Filters[] => [[['[city][$eqi]', name]], [['[district][$eqi]', name]]]),
        ...ends.map((end): Filters => [['[address][$endsWithi]', end]]),
      ]
  return any.flatMap((group, i) => group.map(([path, value]): [string, string] => [`[$or][${i}]${path}`, value]))
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const city = searchParams.get('city') || ''
    const district = searchParams.get('district') || ''
    const lat = searchParams.get('lat')
    const lng = searchParams.get('lng')

    if (city) {
      const districts = Object.hasOwn(turkeyLocations, city) ? turkeyLocations[city] : null
      if (!districts || (district && !districts.includes(district))) {
        return NextResponse.json({ success: false, error: 'Geçerli bir il ve ilçe seçin.' }, { status: 400 })
      }
    } else if (!lat || !lng) {
      return NextResponse.json({ success: false, error: 'İl veya konum gerekli.' }, { status: 400 })
    }
    const stations = city
      ? await readStations(placeFilters(city, district))
      : await stationsNear(parseFloat(lat as string), parseFloat(lng as string))
    return NextResponse.json({ success: true, data: { stations, count: stations.length } })
  } catch (error) {
    console.error('EV chargers API hatası:', error instanceof Error ? error.name : 'Hata')
    return NextResponse.json({ success: false, error: 'Şarj istasyonları yüklenemedi' }, { status: 500 })
  }
}

// Haversine formülü ile mesafe hesaplama (km)
function calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371 // Dünya yarıçapı (km)
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}
