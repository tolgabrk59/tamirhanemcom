import { NextRequest, NextResponse } from 'next/server'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const host = base.replace(/\/api$/, '')
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

type Entity = { id?: number; attributes?: Record<string, unknown> } & Record<string, unknown>
const attrs = (e: Entity | null | undefined): Record<string, unknown> => (e?.attributes as Record<string, unknown>) ?? e ?? {}
const related = (v: unknown): Entity | null => ((v as { data?: Entity | null })?.data ?? (v as Entity | null)) || null

function imageUrl(image: unknown): string | null {
  const url = typeof image === 'string' ? image : attrs(related(image)).url
  if (typeof url !== 'string' || !url) return null
  return url.startsWith('http') ? url : host + url
}

// GET /api/user/likes?kind=likes|ratings[&tip=car_wash]: the signed-in user's own likes or ratings, same query as the
// mobile "Yorum ve Beğenilerim" screen: every service type, only car-wash services with tip=car_wash.
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization') || ''
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return reply({ success: false, error: 'Giriş yapın' }, 401)
  const kind = req.nextUrl.searchParams.get('kind') ?? 'likes'
  if (kind !== 'likes' && kind !== 'ratings') return reply({ success: false, error: 'Geçersiz istek.' }, 400)
  const type = req.nextUrl.searchParams.get('tip')
  if (type !== null && type !== 'car_wash') return reply({ success: false, error: 'Geçersiz istek.' }, 400)
  const get = (path: string) =>
    fetch(base + path, { headers: { Authorization: auth }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) })
  try {
    const me = await get('/users/me')
    if (!me.ok) return reply({ success: false, error: 'Giriş yapın' }, 401)
    const id = Number((await me.json())?.id)
    if (!Number.isSafeInteger(id) || id <= 0) return reply({ success: false, error: 'Giriş yapın' }, 401)
    const res = await get(
      `/${kind}?filters[user][id][$eq]=${id}${type ? '&filters[service][service_type][$eq]=' + type : ''}` +
        `&populate=service,service.ProfilePicture${kind === 'ratings' ? ',appointment' : ''}&sort=createdAt:desc&pagination[pageSize]=100`,
    )
    // Strapi has no likes collection today; mobile shows an empty list in that case.
    if (kind === 'likes' && res.status === 404) return reply({ success: true, data: [], available: false })
    if (!res.ok) return reply({ success: false, error: 'Veriler yüklenirken hata oluştu' }, res.status === 401 ? 401 : 502)
    const raw = await res.json()
    const rows: Entity[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
    const data = []
    for (const item of rows) {
      const a = attrs(item)
      const owner = related(a.user)
      // Never pass on a record that names another user, one whose owner is unknown (the backend always fills
      // user: rating.js), or, when one is asked for, another service type.
      if (Number(owner?.id ?? attrs(owner).id) !== id) continue
      const service = related(a.service)
      const sa = attrs(service)
      if (type && typeof sa.service_type === 'string' && sa.service_type !== type) continue
      const appointment = Number(related(a.appointment)?.id)
      data.push({
        id: Number(item.id),
        createdAt: String(a.createdAt || ''),
        serviceId: Number(service?.id) || null,
        serviceName: String(sa.name || ''),
        serviceLocation: String(sa.location || ''),
        serviceImage: imageUrl(sa.ProfilePicture),
        ...(kind === 'ratings'
          ? {
              rating: Number(a.value || 0),
              comment: String(a.comment || ''),
              appointmentId: Number.isSafeInteger(appointment) && appointment > 0 ? appointment : null,
            }
          : {}),
      })
    }
    return reply({ success: true, data })
  } catch {
    return reply({ success: false, error: 'Veriler yüklenirken hata oluştu' }, 502)
  }
}
