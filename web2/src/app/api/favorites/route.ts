import { getJwtFromRequest } from '@/lib/auth'
import { deleteFavorite, favoriteFailure, favoriteFetch, favoriteReply, positiveId, readFavorites } from '@/lib/favoriteApi'

export async function GET(request: Request) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return favoriteFailure(401,'Giriş gerekli.')
  const params = new URL(request.url).searchParams
  const serviceId = positiveId(params.get('serviceId'))
  if (!serviceId || params.getAll('serviceId').length !== 1) return favoriteFailure(400,'Geçersiz servis.')
  try {
    const rows = await readFavorites(jwt,request,serviceId)
    if (!Array.isArray(rows)) return rows
    const match = rows.find(f => f.serviceId === serviceId)
    return favoriteReply({success:true,isFavorited:!!match,favoriteId:match?.id ?? null})
  } catch { return favoriteFailure(502,'Favori durumu alınamadı.') }
}

export async function POST(request: Request) {
  const input = await request.json().catch(() => null)
  const jwt = getJwtFromRequest(request) || (typeof input?.jwt === 'string' ? input.jwt.trim() : '')
  if (!jwt) return favoriteFailure(401,'Giriş gerekli.')
  const service = positiveId(input?.serviceId)
  if (!service) return favoriteFailure(400,'Geçersiz servis.')
  try {
    const response = await favoriteFetch(jwt,'/favorites',request,{method:'POST',body:JSON.stringify({data:{service}})})
    if (!response.ok) return favoriteFailure(response.status)
    const result = await response.json()
    const favoriteId = positiveId(result?.data?.id)
    if (!favoriteId || result.error || result.success === false) return favoriteFailure(502)
    const alreadyExists = result.meta?.reused === true
    return favoriteReply({success:true, favoriteId, alreadyExists, message:alreadyExists ? 'Zaten favorilerde' : 'Favorilere eklendi'})
  } catch { return favoriteFailure(502) }
}

export { deleteFavorite as DELETE }
