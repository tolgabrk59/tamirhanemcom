import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { readInbox } from '@/lib/inbox-request'
import { flat } from '@/lib/pastOffer'

const headers = { 'Cache-Control': 'private, no-store' }

// Web offer replies are separate from the notification bell. Strapi's appointment
// controller may also return visits at a business owned by this customer.
export async function GET(request: NextRequest) {
  const fail = (status: number) => NextResponse.json({ success: false, count: 0 }, { status, headers })
  const jwt = getJwtFromRequest(request)
  if (!jwt) return fail(401)
  const me = await readInbox('users/me', jwt)
  if (me.status >= 400) return fail(me.status)
  const userId = me.body?.id
  if (!Number.isSafeInteger(userId) || userId < 1) return fail(401)
  const result = await readInbox('appointments', jwt)
  if (result.status >= 400) return fail(result.status)
  const rows = Array.isArray(result.body) ? result.body : result.body?.data
  if (!Array.isArray(rows)) return fail(502)
  const replies = new Map()
  for (const row of rows) {
    const item = flat(row)
    if (Number(flat(item.user).id ?? item.user) !== userId || item.hidden_by_user || item.archived_by_user ||
        item.isOfferRequest !== true || !Number.isSafeInteger(row.id) || row.id < 1 ||
        typeof item.offerStatus !== 'string' || !item.offerStatus.trim() || item.offerStatus === 'Teklif Bekliyor') continue
    const service = flat(item.service)
    replies.set(row.id, {
      id: row.id, offerStatus: item.offerStatus, offerPrice: item.offerPrice ?? null,
      offerDate: item.offerDate ?? null, createdAt: item.createdAt || '',
      serviceName: service.name || 'Bilinmiyor',
    })
  }
  return NextResponse.json({ success: true, count: replies.size, notifications: [...replies.values()].slice(0, 50) }, { headers })
}
