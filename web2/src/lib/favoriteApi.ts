import { NextResponse } from 'next/server'
import { getJwtFromRequest } from './auth'
import { startingPrice } from './discovery'
import { ornekIsletmeMi } from './serviceAvailability'
import { pointValid, type Favorite } from './favoriteRules'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/+$/, '')
const host = base.replace(/\/api$/, '')
const amenities = [
  ['has_wifi','Wi-Fi'], ['has_waiting_room','Bekleme salonu'], ['has_tea_coffee','Çay/kahve'],
  ['has_parking','Otopark'], ['has_toilet','WC'], ['has_valet_service','Vale'],
]

export const favoriteReply = (body: object, status = 200) =>
  NextResponse.json(body, {status, headers:{'Cache-Control':'private, no-store'}})
// mobile service-detail.tsx:655: the toast of a failed favorite toggle when the error carries no message.
export const favoriteFailure = (status: number, error = 'Favori işlemi başarısız oldu') =>
  favoriteReply({success:false,error}, status)
export function positiveId(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null
}
export function favoriteFetch(jwt: string, path: string, request: Request, init: RequestInit = {}) {
  return fetch(base + path, {
    ...init, headers:{ Authorization:'Bearer ' + jwt, 'Content-Type':'application/json' },
    signal:AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
    cache:'no-store', redirect:'error',
  })
}
type Row = Record<string, unknown>
function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}
}
function flat(value: unknown) {
  const original = record(value)
  const row = 'data' in original ? record(original.data) : original
  return { ...record(row.attributes ?? row), id: row.id } as Row
}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
function photoUrl(value: unknown) {
  const pic = flat(value), formats = record(pic.formats)
  const url = text(record(formats.small).url) || text(record(formats.thumbnail).url) || text(pic.url)
  if (!url) return ''
  try {
    const target = new URL(url, host)
    return target.protocol === 'https:' && !target.username && !target.password ? target.href : ''
  } catch { return '' }
}
export function favoriteRows(raw: unknown): Favorite[] {
  const rows = Array.isArray(raw) ? raw : record(raw).data
  if (!Array.isArray(rows)) throw Error('Favoriler alınamadı.')
  const result: Favorite[] = []
  for (const item of rows) {
    const row = flat(item), s = flat(row.service)
    const id = positiveId(row.id), serviceId = positiveId(s.id)
    if (!id || !serviceId) continue
    const cats = Array.isArray(s.categories) ? s.categories : record(s.categories).data
    const categoryIds = Array.isArray(cats) ? cats.map(c => positiveId(flat(c).id ?? c)).filter((v): v is number => !!v) : []
    const latitude = Number(s.latitude), longitude = Number(s.longitude)
    const price = Number(startingPrice(record(s.car_wash_pricing) as Parameters<typeof startingPrice>[0]))
    result.push({
      id, serviceId, categoryIds, serviceName:text(s.name) || 'Bilinmeyen Servis',
      serviceType:text(s.service_type) || 'industrial', category:text(s.category),
      rating:Number(s.rating ?? s.averageRating) || 0, reviewCount:Number(s.ratingCount ?? s.reviewCount) || 0,
      address:text(s.address) || text(s.adress), location:text(s.location), neighborhood:text(s.neighborhood),
      district:text(s.district), city:text(s.city), photo:photoUrl(s.ProfilePicture),
      point:pointValid(latitude,longitude) ? {latitude,longitude} : null,
      startingPrice:Number.isFinite(price) && price > 0 ? price : null,
      amenities:amenities.filter(([key]) => s[key] === true).slice(0,3).map(([,label]) => label),
      sample:ornekIsletmeMi(s),
    })
  }
  return result
}
export async function readFavorites(jwt: string, request: Request, serviceId?: number) {
  const path = '/favorites?' + (serviceId ? 'filters[service][id][$eq]=' + serviceId + '&' : '') +
    'populate[service][populate][0]=ProfilePicture&populate[service][populate][1]=categories'
  const response = await favoriteFetch(jwt,path,request)
  if (!response.ok) return favoriteFailure(response.status,'Favoriler alınamadı.')
  return favoriteRows(await response.json())
}

export async function deleteFavorite(request: Request) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return favoriteFailure(401,'Giriş gerekli.')
  const params = new URL(request.url).searchParams
  const id = positiveId(params.get('id')), serviceId = positiveId(params.get('serviceId'))
  if (!id || params.getAll('id').length !== 1 || params.getAll('serviceId').length > 1 ||
      (params.has('serviceId') && !serviceId)) return favoriteFailure(400,'Geçersiz favori.')
  try {
    if (serviceId) {
      const rows = await readFavorites(jwt,request,serviceId)
      if (!Array.isArray(rows)) return rows
      if (!rows.some(row => row.id === id && row.serviceId === serviceId))
        return favoriteFailure(409,'Favori listesi değişti. Listeyi yenileyin.')
    }
    const response = await favoriteFetch(jwt, '/favorites/' + id, request, {method:'DELETE'})
    if (!response.ok) return favoriteFailure(response.status)
    if (response.status !== 204) {
      const body = await response.json()
      if (body?.error || body?.success === false || positiveId(body?.data?.id) !== id) return favoriteFailure(502)
    }
    return favoriteReply({success:true,id,message:'Favorilerden çıkarıldı'})
  } catch { return favoriteFailure(502) }
}
