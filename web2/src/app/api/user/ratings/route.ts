import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/ratings
export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)

    if (!jwt) {
      return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    }

    const me=await fetch(STRAPI_API+'/users/me',{headers:{Authorization:'Bearer '+jwt},cache:'no-store',redirect:'error'})
    if(!me.ok)return NextResponse.json({success:false,error:'Unauthorized'},{status:401})
    const user=await me.json()
    if(!Number.isSafeInteger(user.id)||user.id<1)return NextResponse.json({success:false,error:'Invalid user'},{status:401})
    if (request.nextUrl?.searchParams.get('scope') === 'offer') {
      const id=request.nextUrl.searchParams.get('appointmentId') || ''
      const headers={'Cache-Control':'private, no-store'}
      const fail=(status:number)=>NextResponse.json({success:false},{status,headers})
      if(!/^[1-9]\d{0,14}$/.test(id))return fail(400)
      const filter='filters[appointment][id][$eq]='+id+'&filters[user][id][$eq]='+user.id
      const response=await fetch(STRAPI_API+'/ratings?'+filter,{
        headers:{Authorization:'Bearer '+jwt},cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(8000),
      })
      if(!response.ok)return fail(response.status)
      const rows=(await response.json()).data
      if(!Array.isArray(rows))return fail(502)
      let rating:number|null=null
      for(const row of rows){
        const item=row?.attributes ?? row
        if(Number(item?.appointment?.data?.id ?? item?.appointment?.id)!==Number(id) ||
           Number(item?.user?.data?.id ?? item?.user?.id)!==user.id)continue
        const value=Number(item.value)
        if(Number.isInteger(value)&&value>=1&&value<=5){rating=value;break}
      }
      if(rows.length && rating===null)return fail(502)
      return NextResponse.json({success:true,rating},{headers})
    }
    // Older ratings may only have an appointment relation. Restrict lookup to the caller's own visits.
    if (request.nextUrl?.searchParams.get('scope') === 'appointments') {
      const options = { headers: { Authorization: 'Bearer ' + jwt }, cache: 'no-store', redirect: 'error' } as const
      const response = await fetch(STRAPI_API + '/appointments?includeArchived=true&populate[user][fields][0]=id', options)
      if (!response.ok) throw Error('Appointments unavailable')
      const result = await response.json()
      const visits = Array.isArray(result) ? result : result.data
      if (!Array.isArray(visits)) throw Error('Invalid appointment list')
      const ids: number[] = []
      for (const row of visits) {
        const a = row.attributes ?? row
        if (a.status === 'Tamamlandı' && !a.hidden_by_user && Number(a.user?.data?.id ?? a.user?.id) === user.id &&
          Number.isSafeInteger(row.id) && row.id > 0) ids.push(row.id)
      }
      const data: { appointmentId: number; rating: number }[] = []
      for (let start = 0; start < ids.length; start += 20) {
        const batch = ids.slice(start, start + 20)
        const filter = batch.map((id, i) => 'filters[appointment][id][$in][' + i + ']=' + id).join('&')
        const r = await fetch(STRAPI_API + '/ratings?' + filter + '&fields[0]=id&fields[1]=value&populate[appointment][fields][0]=id&pagination[pageSize]=100', options)
        if (!r.ok) throw Error('Ratings unavailable')
        const ratings = (await r.json()).data
        if (!Array.isArray(ratings)) throw Error('Invalid ratings')
        for (const row of ratings) {
          const a = row.attributes ?? row
          const appointmentId = Number(a.appointment?.data?.id ?? a.appointment?.id)
          if (batch.includes(appointmentId)) data.push({ appointmentId, rating: Number(a.value) || 0 })
        }
      }
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    // Strapi returns the page length as total. Use a stable ID cursor instead.
    const raw: { data: { id: number; attributes: Record<string, unknown> }[] } = { data: [] }
    let before = Number.MAX_SAFE_INTEGER
    for (;;) {
      const url = STRAPI_API + '/ratings?filters[user][id][$eq]=' + user.id +
        '&filters[id][$lt]=' + before + '&pagination[pageSize]=100&sort=id:desc'
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + jwt }, cache: 'no-store' })
      if (!res.ok) return NextResponse.json({ success: false, error: 'Değerlendirmeler alınamadı' }, { status: res.status })
      const page = (await res.json()).data
      if (!Array.isArray(page)) throw new Error('Invalid ratings response')
      for (const item of page) {
        if (!Number.isSafeInteger(item.id) || item.id <= 0 || item.id >= before) throw new Error('Invalid rating cursor')
        before = item.id
        raw.data.push(item)
      }
      if (page.length < 100) break
    }

    const data = (raw.data || []).map((item: {
      id: number
      attributes: Record<string, unknown>
    }) => {
      const a = item.attributes || {}
      const service = (a.service as { data?: { id?: number; attributes?: Record<string, unknown> } } | null)?.data
      const sa = service?.attributes || {}

      return {
        id: item.id,
        appointmentId:(a.appointment as {data?:{id?:number}})?.data?.id||null,
        rating: Number(a.value || a.rating || a.score || 0),
        comment: String(a.comment || a.review || ''),
        createdAt: String(a.createdAt || ''),
        serviceId: service?.id || null,
        serviceName: String(sa.name || ''),
        serviceCategory: String(sa.category || a.serviceCategory || ''),
        helpfulCount: Number(a.helpfulCount || 0),
        replyFrom: String(a.replyFrom || ''),
        reply: String(a.reply || ''),
      }
    })

    return NextResponse.json({ success: true, data })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
