import { haversineKm, type LatLng } from './discovery'
import type { ServiceMode } from './serviceMode'

export type Favorite = {
  id: number
  serviceId: number
  serviceName: string
  serviceType: string
  categoryIds: number[]
  category: string
  rating: number
  reviewCount: number
  address: string
  location: string
  neighborhood: string
  district: string
  city: string
  photo: string
  point: LatLng | null
  startingPrice: number | null
  amenities: string[]
  sample: boolean
}
export type FavoriteSort = 'yakin' | 'puan' | 'fiyat'
export const pointValid = (latitude: number, longitude: number) =>
  Number.isFinite(latitude) && Number.isFinite(longitude) && latitude !== 0 && longitude !== 0 &&
  Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180

export function favoritesForMode(rows: Favorite[], mode?: ServiceMode) {
  if (!mode) return []
  const matched = rows.filter(f => mode === 'all' || f.serviceType === 'all' || f.serviceType === mode ||
    (mode === 'car_wash' && f.categoryIds.includes(3142)))
  return matched
}

export function favoriteView(rows: Favorite[], query: string, sort: FavoriteSort, origin: LatLng | null, roads: Map<number, number>) {
  const all = rows.map(f => {
    const km = roads.get(f.id)
    const distance = km ?? (f.point && haversineKm(origin, f.point.latitude, f.point.longitude)) ?? null
    return { ...f, distance, approximate: km == null && distance != null }
  })
  const rated = rows.filter(f => f.rating > 0)
  const average = rated.length ? rated.reduce((sum, f) => sum + f.rating, 0) / rated.length : null
  const nearest = all.reduce<typeof all[number] | null>((best, f) =>
    f.distance != null && f.distance < (best?.distance ?? Infinity) ? f : best, null)
  const q = query.trim().toLocaleLowerCase('tr-TR')
  const items = all.filter(f => !q || [f.serviceName, f.address, f.location].some(v => v.toLocaleLowerCase('tr-TR').includes(q)))
  if (sort === 'puan') items.sort((a,b) => b.rating - a.rating)
  if (sort === 'fiyat') items.sort((a,b) => (a.startingPrice ?? Infinity) - (b.startingPrice ?? Infinity))
  if (sort === 'yakin' && origin) items.sort((a,b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
  return { items, nearest, average, total: rows.length }
}

export function serviceBookingLink(f: Pick<Favorite,'serviceId'|'categoryIds'>) {
  const params = new URLSearchParams({serviceId: String(f.serviceId), fromServiceDetail:'true'})
  if (f.categoryIds.length) {
    params.set('categoryId', String(f.categoryIds[0]))
    params.set('serviceCategoryIds', f.categoryIds.join(','))
  }
  return '/randevu?' + params
}
export const favoriteBookingLink = serviceBookingLink
