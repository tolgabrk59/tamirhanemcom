import { getJwtFromRequest } from '@/lib/auth'
import { favoriteFailure, favoriteFetch, favoriteReply, positiveId, readFavorites } from '@/lib/favoriteApi'
import { pointValid } from '@/lib/favoriteRules'

// Keep the device location out of Web2 URLs and derive the destinations from
// the caller's own favorites. Only Strapi talks to the routing provider.
export async function POST(request: Request) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return favoriteFailure(401, 'Giriş gerekli.')
  const { latitude, longitude, ids } = (await request.json().catch(() => null)) ?? {}
  if (!pointValid(latitude, longitude) || !Array.isArray(ids) || !ids.length || ids.length > 25 ||
      new Set(ids).size !== ids.length || !ids.every(id => !!positiveId(id) && positiveId(id) === id))
    return favoriteFailure(400, 'Geçersiz konum veya favori.')
  try {
    const rows = await readFavorites(jwt, request)
    if (!Array.isArray(rows)) return rows
    const targets = ids.map(id => rows.find(row => row.id === id)?.point)
    if (targets.some(point => !point)) return favoriteFailure(409, 'Favori listesi değişti.')
    const query = new URLSearchParams({
      origins: latitude.toFixed(4) + ',' + longitude.toFixed(4),
      destinations: targets.map(p => p!.latitude.toFixed(5) + ',' + p!.longitude.toFixed(5)).join('|'),
    })
    const response = await favoriteFetch(jwt, '/distance-matrix?' + query, request)
    if (!response.ok) return favoriteFailure(response.status, 'Yol mesafesi hesaplanamadı.')
    const { durations } = await response.json()
    if (!Array.isArray(durations) || durations.length !== ids.length) return favoriteFailure(502)
    return favoriteReply({ success: true, data: ids.map((id, i) => {
      const raw = durations[i]?.km
      const km = raw != null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : null
      return {id, km}
    }) })
  } catch { return favoriteFailure(502, 'Yol mesafesi hesaplanamadı.') }
}
