import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { flat, offerDetails, pastOfferTime, type OfferDetails } from '@/lib/pastOffer'
import { mediaUrl } from '@/lib/vehicleRules'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const origin = (() => { try { return new URL(base).origin } catch { return '' } })()
const headers = {'Cache-Control':'private, no-store'}
const order = (item: { details?: OfferDetails; createdAt: string; updatedAt: string }) =>
  Date.parse(item.details?.completedAt || (item.details?.slot && item.details.matched) || item.updatedAt || item.createdAt) || 0

export async function GET(request: NextRequest) {
  const jwt = getJwtFromRequest(request)
  const fail = (status: number) => NextResponse.json({success:false,error:'Teklifler alınamadı.'},{status,headers})
  if (!jwt) return fail(401)
  const get = (path:string) => fetch(base + path, {
    headers:{Authorization:'Bearer ' + jwt}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000),
  })
  try {
    const me = await get('/users/me')
    if (!me.ok) return fail(me.status)
    const {id} = await me.json()
    if (!Number.isSafeInteger(id) || id < 1) return fail(401)
    const data = []
    const history = request.nextUrl?.searchParams.get('gecmis') === '1'
    // Preserve web requests where the collection exists. Expo PastOffers uses appointments.
    const [legacy, visits] = await Promise.all([
      history ? null : get('/teklifler?filters[user][id][$eq]=' + id + '&populate=user,service,category,vehicle&sort=createdAt:desc'),
      get('/appointments'),
    ])
    if (!visits.ok) return fail(visits.status)
    if (legacy && !legacy.ok && legacy.status !== 404) return fail(legacy.status)
    for (const response of [legacy, visits]) {
      if (!response?.ok) continue
      const body = await response.json()
      const rows = Array.isArray(body) ? body : body.data
      if (!Array.isArray(rows)) return fail(502)
      for (const raw of rows) {
        const a = flat(raw)
        if (Number(flat(a.user).id ?? a.user) !== id) continue
        const mobile = response === visits
        if (mobile && (a.hidden_by_user || a.archived_by_user || !Number(a.offerPrice) ||
          !Number.isFinite(Number(a.offerPrice)) || a.status !== 'Onaylandı' || !(pastOfferTime(a.matchedDate) < Date.now()))) continue
        const service = flat(a.service), vehicle = flat(a.vehicle)
        const details = mobile ? offerDetails(a) : undefined
        const rating = Number(service.rating)
        data.push({
          details, pastnote: mobile && typeof a.pastnote === 'string' ? a.pastnote : undefined,
          id:a.id, city:String(a.city || service.location || ''), district:String(a.district || ''),
          scope:mobile ? 'single' : a.scope || 'all', status:mobile ? 'approved' : a.status || 'bekliyor',
          notes:String(a.notes || a.note || ''), createdAt:String(a.createdAt || ''), updatedAt:String(a.updatedAt || ''),
          serviceName:String(service.name || ''), serviceLocation:String(service.location || ''),
          serviceId:service.id || null, categoryName:String(flat(a.category).name || ''),
          vehicleInfo:[details?.vehicle?.brand || vehicle.brand,details?.vehicle?.model || vehicle.model].filter(Boolean).join(' '),
          vehiclePlate:details?.vehicle?.plate || String(vehicle.plate || ''),
          offerPrice:mobile ? Number(a.offerPrice) : undefined,
          // What the mobile card reads from the service relation; empty when the server did not send it.
          serviceImage:mobile ? mediaUrl(service.ProfilePicture, origin) : undefined,
          serviceRating:mobile && service.rating != null && Number.isFinite(rating) ? rating : null,
        })
      }
    }
    if (history) data.sort((a,b) => order(b) - order(a))
    return NextResponse.json({success:true,data},{headers})
  } catch { return fail(502) }
}
