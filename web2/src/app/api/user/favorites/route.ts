import { getJwtFromRequest } from '@/lib/auth'
import { deleteFavorite, favoriteFailure, favoriteReply, readFavorites } from '@/lib/favoriteApi'

export async function GET(request: Request) {
  const jwt = getJwtFromRequest(request)
  if (!jwt) return favoriteFailure(401,'Giriş gerekli.')
  try {
    const result = await readFavorites(jwt, request)
    return Array.isArray(result) ? favoriteReply({success:true,data:result}) : result
  } catch { return favoriteFailure(502,'Favoriler alınamadı.') }
}

export { deleteFavorite as DELETE }
