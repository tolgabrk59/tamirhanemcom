import { visibleNotification } from '@/lib/notification-actions'
import { readInbox } from '@/lib/inbox-request'
import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/notifications-full
export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)

    if (!jwt) {
      return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    }

    // Expo's two home panels show the recipient's full list. The shared store
    // and the web inbox use preferences, even when the panel is open.
    const panel = request.nextUrl?.searchParams.get('view') === 'panel'
    const [res, me, preferences] = await Promise.all([
      readInbox('notifications', jwt),
      readInbox('users/me', jwt),
      panel ? null : readInbox('notifications/preferences', jwt),
    ])
    for (const result of [me, res]) {
      if (result.status >= 400) return NextResponse.json({success:false}, {status: result.status})
    }
    const userId = Number(me.body?.id)
    if (!Number.isSafeInteger(userId) || userId < 1) return NextResponse.json({success:false},{status:401})
    const list = Array.isArray(res.body) ? res.body : res.body?.data
    if (!Array.isArray(list)) return NextResponse.json({success:false},{status:502})
    const prefs = typeof preferences?.body?.data?.masterEnabled === 'boolean' ? preferences.body.data : null
    const data = []
    let panelCount = 0
    const seen = new Set<number>()
    for (const row of list) {
      if (!row || typeof row !== 'object') continue
      if (typeof row.id !== 'number' && !(typeof row.id === 'string' && /^[1-9]\d*$/.test(row.id))) continue
      const id = Number(row.id)
      if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) continue
      const n = row.attributes || row
      const recipient = n.user?.data?.id ?? n.user?.id ?? n.user
      if (recipient != null && Number(recipient) !== userId) continue
      if (seen.size >= 100) break
      seen.add(id)
      if (!n.read) panelCount++
      const title = String(n.title || 'Bildirim').trim(), type = String(n.type || 'system').trim()
      if (!visibleNotification({title,type}, prefs)) continue
      data.push({id, title, type, description:String(n.description || n.message || '').trim(),
        date:n.date || n.createdAt, read:!!n.read, relatedId:n.relatedId})
    }
    data.sort((a,b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
    return NextResponse.json({success:true, data, userId, panelCount, preferencesUnavailable: !panel && !prefs, count:data.filter(n=>!n.read).length},
      {headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

async function update(request:NextRequest, remove:boolean){
  const jwt=getJwtFromRequest(request)
  if(!jwt)return NextResponse.json({success:false},{status:401})
  const body=await request.json().catch(()=>null)
  const id=body?.id
  // An empty notificationId would mark the entire account as read.
  if(!Number.isSafeInteger(id)||id<1)return NextResponse.json({success:false},{status:400})
  try{
    const response=await fetch(STRAPI_API+'/notifications/'+(remove?id:'mark-as-read'),{
      method:remove?'DELETE':'PUT',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
      body:remove?undefined:JSON.stringify({notificationId:id})
    })
    const data=await response.json().catch(()=>null)
    if(!response.ok||(remove?Number(data?.data?.id)!==id:data?.success!==true)){
      return NextResponse.json({success:false},{status:response.ok?422:response.status})
    }
    return NextResponse.json({success:true,id})
  }catch{return NextResponse.json({success:false},{status:502})}
}
export function PUT(request:NextRequest){return update(request,false)}
export function DELETE(request:NextRequest){return update(request,true)}
